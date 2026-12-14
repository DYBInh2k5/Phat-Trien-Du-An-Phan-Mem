import { z } from 'zod';
import { isManager } from '../../common/auth/permissions.js';
import { Errors } from '../../common/errors/app-error.js';
import { buildMeta, pagedQuery, paginationShape, toOffset } from '../../common/http/pagination.js';
import { dateStringSchema, idParamSchema, uuidSchema } from '../../common/http/schemas.js';
import { NO_MEDIA } from '../../common/media/cloudinary.js';
import { actorContext, withTransaction } from '../../db/transaction.js';
import { suggestConduct, summarizeAttendance } from '../academic/domain/index.js';
import { assertRosterMembers } from '../academic/roster.js';
import { assertYearOpen } from '../academic/year-guard.js';
import { NO_NOTIFIER } from '../notifications/notifications.module.js';

const STATUS = ['PRESENT', 'ABSENT_EXCUSED', 'ABSENT_UNEXCUSED', 'LATE'];
const SESSION = ['SANG', 'CHIEU'];

const toRecord = (r) => ({
  id: r.id,
  enrollmentId: r.enrollment_id,
  classId: r.class_id,
  studentId: r.student_id,
  studentCode: r.student_code,
  fullName: r.full_name,
  date: r.attendance_date,
  session: r.session,
  status: r.status,
  leaveRequestId: r.leave_request_id,
  note: r.note,
});

export function createAttendanceRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    async list({ studentIds, classId, studentId, from, to, limit, offset }, client) {
      const { rows, total } = await pagedQuery(exec(client), {
        sql: `SELECT ar.*, e.student_id, s.student_code, s.full_name
         FROM attendance_records ar
         JOIN enrollments e ON e.id = ar.enrollment_id
         JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL
         WHERE ar.deleted_at IS NULL
           AND ($1::uuid[] IS NULL OR e.student_id = ANY($1))
           AND ($2::uuid IS NULL OR ar.class_id = $2)
           AND ($3::uuid IS NULL OR e.student_id = $3)
           AND ($4::date IS NULL OR ar.attendance_date >= $4)
           AND ($5::date IS NULL OR ar.attendance_date <= $5)`,
        params: [studentIds, classId ?? null, studentId ?? null, from ?? null, to ?? null],
        orderBy: 'ar.attendance_date DESC, ar.session, s.student_code, ar.id',
        limit,
        offset,
      });
      return { items: rows.map(toRecord), total };
    },

    async upsert({ classId, date, session, record, actorId }, client) {
      await exec(client).query(
        `INSERT INTO attendance_records (enrollment_id, class_id, attendance_date, session, status,
                                         leave_request_id, note, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (enrollment_id, attendance_date, session) WHERE deleted_at IS NULL
         DO UPDATE SET status = EXCLUDED.status, leave_request_id = EXCLUDED.leave_request_id,
                       note = EXCLUDED.note, recorded_by = EXCLUDED.recorded_by`,
        [
          record.enrollmentId,
          classId,
          date,
          session,
          record.status,
          record.leaveRequestId ?? null,
          record.note ?? null,
          actorId,
        ],
      );
    },

    async classYearRange(classId, client) {
      const { rows } = await exec(client).query(
        `SELECT sy.start_date, sy.end_date
         FROM classes c JOIN school_years sy ON sy.id = c.school_year_id
         WHERE c.id = $1 AND c.deleted_at IS NULL`,
        [classId],
      );
      return rows[0] ?? null;
    },

    /** Đơn nghỉ được gắn vào từng dòng điểm danh, chỉ khớp khi đơn thuộc ĐÚNG học sinh của dòng đó. */
    async leavesForRecords(pairs, client) {
      const { rows } = await exec(client).query(
        `SELECT t.enrollment_id, t.leave_id, lr.status, lr.from_date, lr.to_date
         FROM unnest($1::uuid[], $2::uuid[]) AS t(enrollment_id, leave_id)
         JOIN enrollments e ON e.id = t.enrollment_id
         LEFT JOIN leave_requests lr ON lr.id = t.leave_id AND lr.student_id = e.student_id
                                    AND lr.deleted_at IS NULL`,
        [pairs.map((p) => p.enrollmentId), pairs.map((p) => p.leaveRequestId)],
      );
      return rows;
    },

    async countByStatus(studentId, { from, to }, client) {
      const { rows } = await exec(client).query(
        `SELECT ar.status, count(*)::int AS total
         FROM attendance_records ar JOIN enrollments e ON e.id = ar.enrollment_id
         WHERE e.student_id = $1 AND ar.deleted_at IS NULL
           AND ($2::date IS NULL OR ar.attendance_date >= $2)
           AND ($3::date IS NULL OR ar.attendance_date <= $3)
         GROUP BY ar.status`,
        [studentId, from ?? null, to ?? null],
      );
      return rows;
    },
  };
}

export function createAttendanceService({
  pool,
  attendanceRepository: repo,
  scope,
  studentsService,
  audit,
  notifier = NO_NOTIFIER,
}) {
  /**
   * Vắng có phép gắn đơn nghỉ: đơn phải của đúng học sinh đó, đã được DUYỆT và phủ ngày điểm danh.
   * (Trước đây gắn được đơn của học sinh khác / đơn đang chờ / đơn ngày khác.)
   */
  async function assertLeaveLinks(input, client) {
    const pairs = input.records.filter((r) => r.leaveRequestId);
    if (pairs.length === 0) {
      return;
    }
    const rows = await repo.leavesForRecords(pairs, client);
    const issues = [];
    for (const row of rows) {
      const index = input.records.findIndex((r) => r.enrollmentId === row.enrollment_id);
      const field = `records[${index}].leaveRequestId`;
      if (!row.status) {
        issues.push({
          in: 'body',
          field,
          message: 'Đơn xin nghỉ không tồn tại hoặc không thuộc học sinh này',
        });
      } else if (row.status !== 'APPROVED') {
        issues.push({
          in: 'body',
          field,
          message: `Đơn xin nghỉ đang ở trạng thái ${row.status}, cần APPROVED`,
        });
      } else if (input.date < row.from_date || input.date > row.to_date) {
        issues.push({ in: 'body', field, message: 'Đơn xin nghỉ không bao gồm ngày điểm danh' });
      }
    }
    if (issues.length > 0) {
      throw Errors.validation(issues);
    }
  }

  return {
    /** PBI-40: HS/PH chỉ thấy điểm danh của mình/con mình. */
    async list(actor, query) {
      if (query.from && query.to && query.from > query.to) {
        throw Errors.validation([{ in: 'query', field: 'from', message: 'from phải <= to' }]);
      }
      const { items, total } = await repo.list({
        ...query,
        studentIds: await scope.studentIds(actor),
        offset: toOffset(query),
      });
      return { items, meta: buildMeta(query, total) };
    },

    /** Điểm danh cả lớp một buổi: ADMIN/BGH hoặc GV chủ nhiệm/dạy lớp. */
    record: (actor, input) =>
      withTransaction(
        pool,
        async (client) => {
          const classIds = await scope.classIds(actor, client);
          if (classIds !== null && !classIds.includes(input.classId)) {
            throw Errors.forbidden('Bạn không phụ trách lớp này');
          }
          const year = await repo.classYearRange(input.classId, client);
          if (!year) {
            throw Errors.notFound('Lớp');
          }
          await assertYearOpen(client, { classId: input.classId });
          if (input.date < year.start_date || input.date > year.end_date) {
            throw Errors.validation([
              {
                in: 'body',
                field: 'date',
                message: `Ngày điểm danh phải trong năm học của lớp (${year.start_date} → ${year.end_date})`,
              },
            ]);
          }
          await assertRosterMembers(
            client,
            input.classId,
            input.records.map((r, i) => ({
              enrollmentId: r.enrollmentId,
              field: `records[${i}].enrollmentId`,
            })),
          );
          await assertLeaveLinks(input, client);
          for (const record of input.records) {
            await repo.upsert(
              {
                classId: input.classId,
                date: input.date,
                session: input.session,
                record,
                actorId: actor.id,
              },
              client,
            );
          }
          await notifier.attendanceAbsent(
            actor,
            {
              classId: input.classId,
              date: input.date,
              session: input.session,
              enrollmentIds: input.records
                .filter((r) => r.status === 'ABSENT_UNEXCUSED')
                .map((r) => r.enrollmentId),
            },
            client,
          );
          await audit.record(
            actor,
            'ATTENDANCE_RECORD',
            {
              entity: 'classes',
              entityId: input.classId,
              after: { date: input.date, session: input.session, count: input.records.length },
            },
            client,
          );
          return { saved: input.records.length };
        },
        actorContext(actor),
      ),

    /** GỢI Ý mức rèn luyện từ chuyên cần; kết quả chính thức do GVCN quyết định. */
    async conductSuggestion(actor, studentId, { from, to }) {
      if (from && to && from > to) {
        throw Errors.validation([{ in: 'query', field: 'from', message: 'from phải <= to' }]);
      }
      await studentsService.requireAccessible(actor, studentId);
      const stats = summarizeAttendance(await repo.countByStatus(studentId, { from, to }));
      return {
        studentId,
        from: from ?? null,
        to: to ?? null,
        attendance: stats,
        suggestedConduct: suggestConduct(stats),
        note: 'Chỉ là gợi ý từ dữ liệu chuyên cần. Kết quả rèn luyện chính thức do GVCN quyết định.',
      };
    },
  };
}

// ---------------------------------------------------------------- Leave requests

const toLeave = (r) => ({
  id: r.id,
  studentId: r.student_id,
  studentCode: r.student_code,
  studentName: r.student_name,
  submittedBy: r.submitted_by,
  fromDate: r.from_date,
  toDate: r.to_date,
  fromSession: r.from_session,
  toSession: r.to_session,
  reason: r.reason,
  attachmentUrl: r.attachment_url,
  status: r.status,
  reviewedBy: r.reviewed_by,
  reviewedAt: r.reviewed_at,
  reviewNote: r.review_note,
  createdAt: r.created_at,
});

const LEAVE_SELECT = `
  SELECT lr.*, s.student_code, s.full_name AS student_name
  FROM leave_requests lr JOIN students s ON s.id = lr.student_id AND s.deleted_at IS NULL
  WHERE lr.deleted_at IS NULL`;

export function createLeaveRequestsRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    async list({ studentIds, studentId, status, limit, offset }, client) {
      const { rows, total } = await pagedQuery(exec(client), {
        sql: `${LEAVE_SELECT}
           AND ($1::uuid[] IS NULL OR lr.student_id = ANY($1))
           AND ($2::uuid IS NULL OR lr.student_id = $2)
           AND ($3::text IS NULL OR lr.status = $3)`,
        params: [studentIds, studentId ?? null, status ?? null],
        orderBy: 'lr.created_at DESC, lr.id DESC',
        limit,
        offset,
      });
      return { items: rows.map(toLeave), total };
    },
    async findById(id, client) {
      const { rows } = await exec(client).query(`${LEAVE_SELECT} AND lr.id = $1 FOR UPDATE OF lr`, [
        id,
      ]);
      return rows[0] ? toLeave(rows[0]) : null;
    },
    async create(input, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO leave_requests (student_id, submitted_by, from_date, to_date, from_session,
                                     to_session, reason, attachment_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          input.studentId,
          input.submittedBy,
          input.fromDate,
          input.toDate,
          input.fromSession ?? null,
          input.toSession ?? null,
          input.reason,
          input.attachmentUrl ?? null,
        ],
      );
      return rows[0].id;
    },
    async review(id, { status, reviewedBy, note }, client) {
      await exec(client).query(
        `UPDATE leave_requests SET status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4
         WHERE id = $1`,
        [id, status, reviewedBy, note ?? null],
      );
    },
    async cancel(id, client) {
      await exec(client).query(`UPDATE leave_requests SET status = 'CANCELLED' WHERE id = $1`, [
        id,
      ]);
    },
    async currentClassId(studentId, client) {
      const { rows } = await exec(client).query(
        'SELECT class_id FROM v_student_current_class WHERE student_id = $1',
        [studentId],
      );
      return rows[0]?.class_id ?? null;
    },
  };
}

export function createLeaveRequestsService({
  pool,
  leaveRequestsRepository: repo,
  scope,
  studentsService,
  audit,
  media = NO_MEDIA,
  notifier = NO_NOTIFIER,
}) {
  async function requireLeave(id, client) {
    const leave = await repo.findById(id, client);
    if (!leave) {
      throw Errors.notFound('Đơn xin nghỉ');
    }
    return leave;
  }

  /** Tầng 2 RBAC: đơn của học sinh ngoài phạm vi => 404 (không lộ là đơn có tồn tại). */
  async function requireVisibleLeave(actor, id, client) {
    const leave = await requireLeave(id, client);
    const allowed = await scope.studentIds(actor, client);
    if (allowed !== null && !allowed.includes(leave.studentId)) {
      throw Errors.notFound('Đơn xin nghỉ');
    }
    return leave;
  }

  return {
    /** PBI-40: HS/PH chỉ thấy đơn của mình/con mình; GV thấy HS lớp mình. */
    async list(actor, query) {
      const { items, total } = await repo.list({
        ...query,
        studentIds: await scope.studentIds(actor),
        offset: toOffset(query),
      });
      return { items, meta: buildMeta(query, total) };
    },

    create: (actor, input) =>
      withTransaction(
        pool,
        async (client) => {
          if (input.fromDate > input.toDate) {
            throw Errors.validation([
              { in: 'body', field: 'fromDate', message: 'fromDate phải <= toDate' },
            ]);
          }
          media.assertOwnedUrl('leave-attachment', input.attachmentUrl, 'attachmentUrl');
          await studentsService.requireAccessible(actor, input.studentId, client);
          await assertYearOpen(client, { date: input.fromDate });
          const id = await repo.create({ ...input, submittedBy: actor.id }, client);
          await audit.record(
            actor,
            'LEAVE_REQUEST_CREATE',
            { entity: 'leave_requests', entityId: id },
            client,
          );
          const created = await requireLeave(id, client);
          await notifier.leaveCreated(actor, created, client);
          return created;
        },
        actorContext(actor),
      ),

    /** Duyệt đơn: ADMIN/BGH hoặc GVCN lớp hiện tại của học sinh (PBI-45). */
    review: (actor, id, { decision, note }) =>
      withTransaction(
        pool,
        async (client) => {
          const leave = await requireVisibleLeave(actor, id, client);
          if (!isManager(actor)) {
            const classId = await repo.currentClassId(leave.studentId, client);
            if (!classId || !(await scope.isHomeroomTeacher(actor, classId, client))) {
              throw Errors.forbidden('Chỉ BGH hoặc GVCN của học sinh được duyệt đơn');
            }
          }
          if (leave.status !== 'PENDING') {
            throw Errors.invalidState(`Đơn đang ở trạng thái ${leave.status}`);
          }
          await assertYearOpen(client, { date: leave.fromDate });
          if (decision === 'REJECTED' && !note) {
            throw Errors.reasonRequired(1);
          }
          await repo.review(id, { status: decision, reviewedBy: actor.id, note }, client);
          await audit.record(
            actor,
            'LEAVE_REQUEST_REVIEW',
            {
              entity: 'leave_requests',
              entityId: id,
              before: { status: leave.status },
              after: { status: decision },
              reason: note,
            },
            client,
          );
          const reviewed = await requireLeave(id, client);
          await notifier.leaveReviewed(actor, reviewed, client);
          return reviewed;
        },
        actorContext(actor),
      ),

    cancel: (actor, id) =>
      withTransaction(
        pool,
        async (client) => {
          const leave = await requireVisibleLeave(actor, id, client);
          if (leave.submittedBy !== actor.id) {
            throw Errors.forbidden('Chỉ người gửi mới được hủy đơn');
          }
          if (leave.status !== 'PENDING') {
            throw Errors.invalidState(`Đơn đang ở trạng thái ${leave.status}`);
          }
          await repo.cancel(id, client);
          await audit.record(
            actor,
            'LEAVE_REQUEST_CANCEL',
            { entity: 'leave_requests', entityId: id },
            client,
          );
          return requireLeave(id, client);
        },
        actorContext(actor),
      ),
  };
}

// ---------------------------------------------------------------- Routes

const recordBody = z.strictObject({
  classId: uuidSchema,
  date: dateStringSchema,
  session: z.enum(SESSION).default('SANG'),
  records: z
    .array(
      z.strictObject({
        enrollmentId: uuidSchema,
        status: z.enum(STATUS),
        leaveRequestId: uuidSchema.optional(),
        note: z.string().trim().max(500).optional(),
      }),
    )
    .min(1)
    .max(100)
    .refine((records) => new Set(records.map((r) => r.enrollmentId)).size === records.length, {
      message: 'Mỗi học sinh chỉ xuất hiện một lần trong một buổi điểm danh',
    }),
});

const rangeQuery = { from: dateStringSchema.optional(), to: dateStringSchema.optional() };

const leaveBody = z.strictObject({
  studentId: uuidSchema,
  fromDate: dateStringSchema,
  toDate: dateStringSchema,
  fromSession: z.enum(SESSION).optional(),
  toSession: z.enum(SESSION).optional(),
  reason: z.string().trim().min(5).max(2000),
  attachmentUrl: z
    .url({ protocol: /^https$/ })
    .max(2048)
    .optional(),
});

export function attendanceModule({ attendanceService: svc }) {
  return {
    prefix: '',
    tag: 'Attendance',
    routes: [
      {
        method: 'get',
        path: '/attendance',
        summary: 'Điểm danh (lọc theo phạm vi quyền — PBI-40)',
        permission: 'attendance:read',
        list: true,
        schemas: {
          query: z.strictObject({
            ...paginationShape,
            classId: uuidSchema.optional(),
            studentId: uuidSchema.optional(),
            ...rangeQuery,
          }),
        },
        handler: (req) => svc.list(req.user, req.valid.query),
      },
      {
        method: 'post',
        path: '/attendance',
        summary: 'Điểm danh một buổi cho lớp',
        permission: 'attendance:write',
        schemas: { body: recordBody },
        handler: (req) => svc.record(req.user, req.valid.body),
      },
      {
        method: 'get',
        path: '/students/:id/conduct-suggestion',
        summary: 'Gợi ý mức rèn luyện từ chuyên cần',
        permission: 'conduct:read',
        schemas: { params: idParamSchema, query: z.strictObject(rangeQuery) },
        handler: (req) => svc.conductSuggestion(req.user, req.valid.params.id, req.valid.query),
      },
    ],
  };
}

export function leaveRequestsModule({ leaveRequestsService: svc }) {
  return {
    prefix: '/leave-requests',
    tag: 'Leave requests',
    routes: [
      {
        method: 'get',
        path: '/',
        summary: 'Đơn xin nghỉ (lọc theo phạm vi quyền — PBI-40)',
        permission: 'leave:read',
        list: true,
        schemas: {
          query: z.strictObject({
            ...paginationShape,
            studentId: uuidSchema.optional(),
            status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
          }),
        },
        handler: (req) => svc.list(req.user, req.valid.query),
      },
      {
        method: 'post',
        path: '/',
        rateLimit: { limit: 20, windowMs: 3_600_000 },
        summary: 'HS/PH gửi đơn xin nghỉ (attachmentUrl https)',
        permission: 'leave:create',
        status: 201,
        schemas: { body: leaveBody },
        handler: (req) => svc.create(req.user, req.valid.body),
      },
      {
        method: 'post',
        path: '/:id/review',
        summary: 'Duyệt / từ chối đơn — BGH hoặc GVCN',
        permission: 'leave:review',
        schemas: {
          params: idParamSchema,
          body: z.strictObject({
            decision: z.enum(['APPROVED', 'REJECTED']),
            note: z.string().trim().min(1).max(1000).optional(),
          }),
        },
        handler: (req) => svc.review(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'post',
        path: '/:id/cancel',
        summary: 'Người gửi hủy đơn đang chờ duyệt',
        permission: 'leave:create',
        schemas: { params: idParamSchema },
        handler: (req) => svc.cancel(req.user, req.valid.params.id),
      },
    ],
  };
}

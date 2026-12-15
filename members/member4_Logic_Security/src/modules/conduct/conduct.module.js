import { z } from 'zod';
import { isManager } from '../../common/auth/permissions.js';
import { Errors } from '../../common/errors/app-error.js';
import { buildMeta, pagedQuery, paginationShape, toOffset } from '../../common/http/pagination.js';
import { dateStringSchema, idParamSchema, uuidSchema } from '../../common/http/schemas.js';
import { actorContext, withTransaction } from '../../db/transaction.js';
import { assertYearOpen } from '../academic/year-guard.js';

/**
 * KAN-208 (PBI-91): nhật ký rèn luyện (khen thưởng / vi phạm / nhận xét).
 *   Xem : theo phạm vi học sinh (HS: mình; PH: con; GV: HS lớp mình dạy/chủ nhiệm; ADMIN/BGH: tất cả).
 *   Ghi : chỉ GVCN hiện tại của lớp và ADMIN/BGH (GV bộ môn KHÔNG được tạo/sửa/xóa).
 */
export const CONDUCT_KINDS = Object.freeze(['KHEN_THUONG', 'VI_PHAM', 'NHAN_XET']);

const SELECT = `
  SELECT cr.id, cr.enrollment_id, cr.semester_id, cr.record_date, cr.kind, cr.title, cr.description,
         cr.recorded_by, ru.full_name AS recorded_by_name, cr.updated_by, cr.created_at, cr.updated_at,
         e.student_id, s.student_code, s.full_name AS student_name,
         e.class_id, c.name AS class_name, sm.code AS semester_code
  FROM conduct_records cr
  JOIN enrollments e ON e.id = cr.enrollment_id
  JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL
  JOIN classes c ON c.id = e.class_id
  JOIN semesters sm ON sm.id = cr.semester_id
  JOIN users ru ON ru.id = cr.recorded_by
  WHERE cr.deleted_at IS NULL`;

const toRecord = (r) =>
  r && {
    id: r.id,
    student: { id: r.student_id, studentCode: r.student_code, fullName: r.student_name },
    class: { id: r.class_id, name: r.class_name },
    semester: { id: r.semester_id, code: r.semester_code },
    enrollmentId: r.enrollment_id,
    recordDate: r.record_date,
    kind: r.kind,
    title: r.title,
    description: r.description,
    recordedBy: { id: r.recorded_by, fullName: r.recorded_by_name },
    updatedBy: r.updated_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };

export function createConductRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    async list({ studentIds, studentId, classId, semesterId, kind, limit, offset }, client) {
      const { rows, total } = await pagedQuery(exec(client), {
        sql: `${SELECT}
           AND ($1::uuid[] IS NULL OR e.student_id = ANY($1))
           AND ($2::uuid IS NULL OR e.student_id = $2)
           AND ($3::uuid IS NULL OR e.class_id = $3)
           AND ($4::uuid IS NULL OR cr.semester_id = $4)
           AND ($5::text IS NULL OR cr.kind = $5)`,
        params: [studentIds, studentId ?? null, classId ?? null, semesterId ?? null, kind ?? null],
        orderBy: 'cr.record_date DESC, cr.id DESC',
        limit,
        offset,
      });
      return { items: rows.map(toRecord), total };
    },

    async findById(id, client, { forUpdate = false } = {}) {
      const { rows } = await exec(client).query(
        `${SELECT} AND cr.id = $1 ${forUpdate ? 'FOR UPDATE OF cr' : ''}`,
        [id],
      );
      return toRecord(rows[0]);
    },

    /** Lớp của học sinh trong năm học của học kỳ (ưu tiên lần xếp lớp đang ACTIVE, mới nhất). */
    async findEnrollment(studentId, semesterId, client) {
      const { rows } = await exec(client).query(
        `SELECT e.id AS enrollment_id, e.class_id, sm.start_date, sm.end_date
         FROM semesters sm
         JOIN enrollments e ON e.school_year_id = sm.school_year_id
                           AND e.student_id = $1 AND e.deleted_at IS NULL
         WHERE sm.id = $2 AND sm.deleted_at IS NULL
         ORDER BY (e.status = 'ACTIVE') DESC, e.enrolled_on DESC, e.id DESC
         LIMIT 1`,
        [studentId, semesterId],
      );
      const row = rows[0];
      return (
        row && {
          enrollmentId: row.enrollment_id,
          classId: row.class_id,
          startDate: row.start_date,
          endDate: row.end_date,
        }
      );
    },

    /** null = học kỳ không tồn tại (hoặc đã xóa). */
    async semesterRange(semesterId, client) {
      const { rows } = await exec(client).query(
        'SELECT start_date, end_date FROM semesters WHERE id = $1 AND deleted_at IS NULL',
        [semesterId],
      );
      return rows[0] ? { startDate: rows[0].start_date, endDate: rows[0].end_date } : null;
    },

    async studentExists(studentId, client) {
      const { rows } = await exec(client).query(
        'SELECT 1 FROM students WHERE id = $1 AND deleted_at IS NULL',
        [studentId],
      );
      return rows.length > 0;
    },

    async create(input, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO conduct_records (enrollment_id, semester_id, record_date, kind, title, description,
                                      recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [
          input.enrollmentId,
          input.semesterId,
          input.recordDate,
          input.kind,
          input.title,
          input.description ?? null,
          input.recordedBy,
        ],
      );
      return rows[0].id;
    },

    async update(id, patch, actorId, client) {
      await exec(client).query(
        `UPDATE conduct_records
         SET record_date = coalesce($2, record_date),
             kind        = coalesce($3, kind),
             title       = coalesce($4, title),
             description = CASE WHEN $5::boolean THEN $6 ELSE description END,
             updated_by  = $7
         WHERE id = $1 AND deleted_at IS NULL`,
        [
          id,
          patch.recordDate ?? null,
          patch.kind ?? null,
          patch.title ?? null,
          patch.description !== undefined,
          patch.description ?? null,
          actorId,
        ],
      );
    },

    async softDelete(id, actorId, client) {
      await exec(client).query(
        `UPDATE conduct_records SET deleted_at = now(), updated_by = $2
         WHERE id = $1 AND deleted_at IS NULL`,
        [id, actorId],
      );
    },
  };
}

export function createConductService({ pool, conductRepository: repo, scope, audit }) {
  /** Ngày ghi nhận phải nằm trong học kỳ (nếu học kỳ đã có ngày bắt đầu/kết thúc). */
  function assertDateInSemester(recordDate, { startDate, endDate }) {
    if ((startDate && recordDate < startDate) || (endDate && recordDate > endDate)) {
      throw Errors.validation([
        { in: 'body', field: 'recordDate', message: 'recordDate phải nằm trong học kỳ' },
      ]);
    }
  }

  /** Chỉ GVCN hiện tại của lớp hoặc ADMIN/BGH được ghi (GVBM dạy lớp cũng KHÔNG được). */
  async function assertCanWrite(actor, classId, client) {
    if (isManager(actor) || (await scope.isHomeroomTeacher(actor, classId, client))) {
      return;
    }
    throw Errors.forbidden('Chỉ GVCN của lớp hoặc BGH được ghi nhật ký rèn luyện');
  }

  /** Bản ghi của học sinh ngoài phạm vi xem => 404 (không lộ là có tồn tại). */
  async function requireVisible(actor, id, client, options) {
    const record = await repo.findById(id, client, options);
    const allowed = record && (await scope.studentIds(actor, client));
    if (!record || (allowed !== null && !allowed.includes(record.student.id))) {
      throw Errors.notFound('Bản ghi rèn luyện');
    }
    return record;
  }

  return {
    async list(actor, query) {
      const { items, total } = await repo.list({
        ...query,
        studentIds: await scope.studentIds(actor),
        offset: toOffset(query),
      });
      return { items, meta: buildMeta(query, total) };
    },

    get: (actor, id) => requireVisible(actor, id),

    create: (actor, input) =>
      withTransaction(
        pool,
        async (client) => {
          if (
            !(await repo.studentExists(input.studentId, client)) ||
            !(await scope.canAccessStudent(actor, input.studentId, client))
          ) {
            throw Errors.notFound('Học sinh');
          }
          if (!(await repo.semesterRange(input.semesterId, client))) {
            throw Errors.notFound('Học kỳ');
          }
          await assertYearOpen(client, { semesterId: input.semesterId });
          const enrollment = await repo.findEnrollment(input.studentId, input.semesterId, client);
          if (!enrollment) {
            throw Errors.validation([
              {
                in: 'body',
                field: 'semesterId',
                message: 'Học sinh chưa được xếp lớp trong năm học của học kỳ này',
              },
            ]);
          }
          await assertCanWrite(actor, enrollment.classId, client);
          assertDateInSemester(input.recordDate, enrollment);
          const id = await repo.create(
            { ...input, enrollmentId: enrollment.enrollmentId, recordedBy: actor.id },
            client,
          );
          await audit.record(
            actor,
            'CONDUCT_RECORD_CREATE',
            {
              entity: 'conduct_records',
              entityId: id,
              after: { studentId: input.studentId, kind: input.kind, recordDate: input.recordDate },
            },
            client,
          );
          return repo.findById(id, client);
        },
        actorContext(actor),
      ),

    update: (actor, id, patch) =>
      withTransaction(
        pool,
        async (client) => {
          const before = await requireVisible(actor, id, client, { forUpdate: true });
          await assertCanWrite(actor, before.class.id, client);
          await assertYearOpen(client, { semesterId: before.semester.id });
          if (patch.recordDate) {
            assertDateInSemester(
              patch.recordDate,
              (await repo.semesterRange(before.semester.id, client)) ?? {},
            );
          }
          await repo.update(id, patch, actor.id, client);
          await audit.record(
            actor,
            'CONDUCT_RECORD_UPDATE',
            {
              entity: 'conduct_records',
              entityId: id,
              before: { kind: before.kind, title: before.title, recordDate: before.recordDate },
              after: patch,
            },
            client,
          );
          return repo.findById(id, client);
        },
        actorContext(actor),
      ),

    remove: (actor, id) =>
      withTransaction(
        pool,
        async (client) => {
          const before = await requireVisible(actor, id, client, { forUpdate: true });
          await assertCanWrite(actor, before.class.id, client);
          await assertYearOpen(client, { semesterId: before.semester.id });
          await repo.softDelete(id, actor.id, client);
          await audit.record(
            actor,
            'CONDUCT_RECORD_DELETE',
            {
              entity: 'conduct_records',
              entityId: id,
              before: { studentId: before.student.id, kind: before.kind, title: before.title },
            },
            client,
          );
          return null;
        },
        actorContext(actor),
      ),
  };
}

const title = z.string().trim().min(3).max(200);
const description = z.string().trim().max(2000);

const createBody = z.strictObject({
  studentId: uuidSchema,
  semesterId: uuidSchema,
  recordDate: dateStringSchema,
  kind: z.enum(CONDUCT_KINDS),
  title,
  description: description.optional(),
});

const updateBody = z
  .strictObject({
    recordDate: dateStringSchema.optional(),
    kind: z.enum(CONDUCT_KINDS).optional(),
    title: title.optional(),
    description: description.nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Cần gửi ít nhất một field' });

const listQuery = z.strictObject({
  ...paginationShape,
  studentId: uuidSchema.optional(),
  classId: uuidSchema.optional(),
  semesterId: uuidSchema.optional(),
  kind: z.enum(CONDUCT_KINDS).optional(),
});

export function conductModule({ conductService: svc }) {
  return {
    prefix: '/conduct-records',
    tag: 'Conduct records',
    routes: [
      {
        method: 'get',
        path: '/',
        summary: 'Nhật ký rèn luyện (lọc theo phạm vi quyền)',
        permission: 'conduct:read',
        list: true,
        schemas: { query: listQuery },
        handler: (req) => svc.list(req.user, req.valid.query),
      },
      {
        method: 'get',
        path: '/:id',
        summary: 'Chi tiết một bản ghi rèn luyện',
        permission: 'conduct:read',
        schemas: { params: idParamSchema },
        handler: (req) => svc.get(req.user, req.valid.params.id),
      },
      {
        method: 'post',
        path: '/',
        summary: 'Ghi nhật ký rèn luyện (chỉ GVCN của lớp hoặc ADMIN/BGH)',
        permission: 'conduct:write',
        status: 201,
        schemas: { body: createBody },
        handler: (req) => svc.create(req.user, req.valid.body),
      },
      {
        method: 'patch',
        path: '/:id',
        summary: 'Sửa bản ghi rèn luyện (chỉ GVCN của lớp hoặc ADMIN/BGH)',
        permission: 'conduct:write',
        schemas: { params: idParamSchema, body: updateBody },
        handler: (req) => svc.update(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'delete',
        path: '/:id',
        summary: 'Xóa mềm bản ghi rèn luyện (chỉ GVCN của lớp hoặc ADMIN/BGH)',
        permission: 'conduct:write',
        schemas: { params: idParamSchema },
        handler: (req) => svc.remove(req.user, req.valid.params.id),
      },
    ],
  };
}

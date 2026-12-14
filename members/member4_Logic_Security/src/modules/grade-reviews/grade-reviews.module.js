import { z } from 'zod';
import { hasRole, isManager, ROLES } from '../../common/auth/permissions.js';
import { Errors } from '../../common/errors/app-error.js';
import { buildMeta, pagedQuery, paginationShape, toOffset } from '../../common/http/pagination.js';
import { idParamSchema, scoreSchema, uuidSchema } from '../../common/http/schemas.js';
import { actorContext, withTransaction } from '../../db/transaction.js';
import { assertYearOpen } from '../academic/year-guard.js';
import { NO_NOTIFIER } from '../notifications/notifications.module.js';

/**
 * KAN-219 (PBI-102) + KAN-211 (PBI-94): đơn phúc khảo một đầu điểm, lưu ở bảng grade_review_requests.
 *   Gửi  : HS (chính mình) / PH (con có can_view_records) — kiểm sở hữu, ngoài phạm vi => 404.
 *          Chỉ điểm đã công bố (sổ APPROVED/LOCKED), chỉ môn cho điểm, mỗi đầu điểm 1 đơn đang chờ.
 *   Xem  : HS/PH đang có quyền xem học sinh (PH bị tắt quyền thì mất cả đơn mình đã gửi); GVBM đúng lớp + môn + HK; GVCN của lớp; ADMIN/BGH.
 *   Duyệt: GVBM được phân công hoặc ADMIN/BGH. Chấp nhận => sửa điểm (sổ APPROVED, có lý do + audit);
 *          sổ LOCKED thì phải nhờ BGH mở khóa trước (KAN-227: không ghi đè điểm khi sổ đã khóa).
 */
export const REVIEW_STATUSES = Object.freeze(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']);
const PUBLISHED = new Set(['APPROVED', 'LOCKED']);

const SELECT = `
  SELECT r.*, se.gradebook_id, se.component_code, se.sequence_no, se.score AS current_score,
         se.deleted_at AS entry_deleted_at,
         e.student_id, st.student_code, st.full_name AS student_name,
         g.class_id, c.name AS class_name, g.subject_id, sj.name AS subject_name,
         g.semester_id, sm.code AS semester_code, g.status AS gradebook_status
  FROM grade_review_requests r
  JOIN score_entries se ON se.id = r.score_entry_id
  JOIN enrollments e ON e.id = se.enrollment_id
  JOIN students st ON st.id = e.student_id AND st.deleted_at IS NULL
  JOIN gradebooks g ON g.id = se.gradebook_id
  JOIN classes c ON c.id = g.class_id
  JOIN subjects sj ON sj.id = g.subject_id
  JOIN semesters sm ON sm.id = g.semester_id
  WHERE r.deleted_at IS NULL`;

/**
 * Phạm vi xem ($1 = user, $2 = có role GV). Dữ liệu quan hệ, không so tên.
 * HS/PH: v_user_accessible_students; GV: lớp chủ nhiệm hoặc đúng lớp + môn + HK được phân công.
 */
const VISIBLE = `
  ($1::uuid IS NULL
   OR e.student_id IN (SELECT student_id FROM v_user_accessible_students WHERE user_id = $1)
   OR ($2::boolean AND (
        g.class_id IN (SELECT h.class_id FROM v_current_homerooms h WHERE h.teacher_user_id = $1)
        OR EXISTS (SELECT 1 FROM teaching_assignments ta
                   JOIN teachers t ON t.id = ta.teacher_id
                   WHERE t.user_id = $1 AND t.deleted_at IS NULL AND ta.deleted_at IS NULL
                     AND ta.class_id = g.class_id AND ta.subject_id = g.subject_id
                     AND ta.semester_id = g.semester_id))))`;

const toReview = (r) =>
  r && {
    id: r.id,
    student: { id: r.student_id, studentCode: r.student_code, fullName: r.student_name },
    gradebookId: r.gradebook_id,
    gradebookStatus: r.gradebook_status,
    scoreEntryId: r.score_entry_id,
    class: { id: r.class_id, name: r.class_name },
    subject: { id: r.subject_id, name: r.subject_name },
    semester: { id: r.semester_id, code: r.semester_code },
    componentCode: r.component_code,
    sequenceNo: r.sequence_no,
    originalScore: r.original_score,
    currentScore: r.entry_deleted_at ? null : r.current_score,
    entryRemoved: r.entry_deleted_at !== null,
    newScore: r.new_score,
    reason: r.reason,
    status: r.status,
    submittedBy: r.submitted_by,
    reviewedBy: r.reviewed_by,
    reviewedAt: r.reviewed_at,
    reviewNote: r.review_note,
    createdAt: r.created_at,
  };

export function createGradeReviewsRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    async list({ viewer, studentId, gradebookId, status, limit, offset }, client) {
      const { rows, total } = await pagedQuery(exec(client), {
        sql: `${SELECT} AND ${VISIBLE}
           AND ($3::uuid IS NULL OR e.student_id = $3)
           AND ($4::uuid IS NULL OR se.gradebook_id = $4)
           AND ($5::text IS NULL OR r.status = $5)`,
        params: [
          viewer.userId,
          viewer.asTeacher,
          studentId ?? null,
          gradebookId ?? null,
          status ?? null,
        ],
        orderBy: 'r.created_at DESC, r.id DESC',
        limit,
        offset,
      });
      return { items: rows.map(toReview), total };
    },

    async findVisible(id, viewer, client, { forUpdate = false } = {}) {
      const { rows } = await exec(client).query(
        `${SELECT} AND ${VISIBLE} AND r.id = $3 ${forUpdate ? 'FOR UPDATE OF r' : ''}`,
        [viewer.userId, viewer.asTeacher, id],
      );
      return toReview(rows[0]);
    },

    /** Đầu điểm cần phúc khảo, tìm theo (sổ điểm, học sinh, thành phần, lần). */
    async findEntry({ gradebookId, studentId, componentCode, sequenceNo }, client) {
      const { rows } = await exec(client).query(
        `SELECT se.id, se.score, g.status AS gradebook_status, s.evaluation_mode
         FROM score_entries se
         JOIN enrollments e ON e.id = se.enrollment_id
         JOIN gradebooks g ON g.id = se.gradebook_id AND g.deleted_at IS NULL
         JOIN subjects s ON s.id = g.subject_id
         WHERE se.gradebook_id = $1 AND e.student_id = $2 AND se.component_code = $3
           AND se.sequence_no = $4 AND se.deleted_at IS NULL`,
        [gradebookId, studentId, componentCode, sequenceNo],
      );
      const row = rows[0];
      return (
        row && {
          id: row.id,
          score: row.score,
          gradebookStatus: row.gradebook_status,
          evaluationMode: row.evaluation_mode,
        }
      );
    },

    async create({ scoreEntryId, submittedBy, reason, originalScore }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO grade_review_requests (score_entry_id, submitted_by, reason, original_score)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [scoreEntryId, submittedBy, reason, originalScore],
      );
      return rows[0].id;
    },

    async review(id, { status, newScore, reviewedBy, note }, client) {
      await exec(client).query(
        `UPDATE grade_review_requests
         SET status = $2, new_score = $3, reviewed_by = $4, reviewed_at = now(), review_note = $5
         WHERE id = $1`,
        [id, status, newScore ?? null, reviewedBy, note ?? null],
      );
    },

    async cancel(id, client) {
      await exec(client).query(
        `UPDATE grade_review_requests SET status = 'CANCELLED' WHERE id = $1`,
        [id],
      );
    },

    /** Sửa điểm theo kết quả phúc khảo; trigger score_entries_guard chặn sổ SUBMITTED/LOCKED. */
    async updateScore(scoreEntryId, score, client) {
      const { rowCount } = await exec(client).query(
        'UPDATE score_entries SET score = $2 WHERE id = $1 AND deleted_at IS NULL',
        [scoreEntryId, score],
      );
      if (rowCount !== 1) {
        throw Errors.invalidState('Đầu điểm đã bị xóa khỏi sổ');
      }
    },

    async assignedTeacherUserIds({ classId, subjectId, semesterId }, client) {
      const { rows } = await exec(client).query(
        `SELECT DISTINCT t.user_id FROM teaching_assignments ta
         JOIN teachers t ON t.id = ta.teacher_id
         WHERE ta.class_id = $1 AND ta.subject_id = $2 AND ta.semester_id = $3
           AND ta.deleted_at IS NULL AND t.deleted_at IS NULL`,
        [classId, subjectId, semesterId],
      );
      return rows.map((row) => row.user_id);
    },
  };
}

export function createGradeReviewsService({
  pool,
  gradeReviewsRepository: repo,
  scope,
  audit,
  notifier = NO_NOTIFIER,
}) {
  const viewerOf = (actor) => ({
    userId: isManager(actor) ? null : actor.id,
    asTeacher: hasRole(actor, ROLES.GV),
  });

  const keyOf = (review) => ({
    classId: review.class.id,
    subjectId: review.subject.id,
    semesterId: review.semester.id,
  });

  /** Ngoài phạm vi xem => 404 (không lộ là đơn có tồn tại). */
  async function requireVisible(actor, id, client, options) {
    const review = await repo.findVisible(id, viewerOf(actor), client, options);
    if (!review) {
      throw Errors.notFound('Đơn phúc khảo');
    }
    return review;
  }

  return {
    async list(actor, query) {
      const { items, total } = await repo.list({
        ...query,
        viewer: viewerOf(actor),
        offset: toOffset(query),
      });
      return { items, meta: buildMeta(query, total) };
    },

    get: (actor, id) => requireVisible(actor, id),

    create: (actor, input) =>
      withTransaction(
        pool,
        async (client) => {
          // KAN-211: chỉ học sinh gắn TRỰC TIẾP với tài khoản (HS: mình; PH: con). GV dạy lớp không gửi hộ.
          const linked = await scope.linkedStudentIds(actor, client);
          if (!linked.includes(input.studentId)) {
            throw Errors.notFound('Học sinh');
          }
          const entry = await repo.findEntry(input, client);
          if (!entry) {
            throw Errors.notFound('Đầu điểm');
          }
          await assertYearOpen(client, { gradebookId: input.gradebookId });
          if (!PUBLISHED.has(entry.gradebookStatus)) {
            throw Errors.invalidState('Điểm chưa được công bố, chưa thể phúc khảo');
          }
          if (entry.evaluationMode !== 'SCORE') {
            throw Errors.validation([
              {
                in: 'body',
                field: 'gradebookId',
                message: 'Chỉ phúc khảo được môn cho điểm số',
              },
            ]);
          }
          const id = await repo.create(
            {
              scoreEntryId: entry.id,
              submittedBy: actor.id,
              reason: input.reason,
              originalScore: entry.score,
            },
            client,
          );
          await audit.record(
            actor,
            'GRADE_REVIEW_CREATE',
            { entity: 'grade_review_requests', entityId: id },
            client,
          );
          const created = await repo.findVisible(id, viewerOf(actor), client);
          await notifier.gradeReviewCreated(
            actor,
            created,
            await repo.assignedTeacherUserIds(keyOf(created), client),
            client,
          );
          return created;
        },
        actorContext(actor),
      ),

    review: (actor, id, { decision, newScore, note }) => {
      if (decision === 'APPROVED' && newScore === undefined) {
        throw Errors.validation([
          { in: 'body', field: 'newScore', message: 'Chấp nhận phúc khảo cần newScore' },
        ]);
      }
      if (decision === 'REJECTED' && !note) {
        throw Errors.reasonRequired(1);
      }
      // Lý do ghi vào audit của score_entries (trigger yêu cầu >= 20 ký tự khi sổ đã duyệt).
      const reason = `Phúc khảo theo đơn ${id}${note ? `: ${note}` : ''}`;
      return withTransaction(
        pool,
        async (client) => {
          const review = await requireVisible(actor, id, client, { forUpdate: true });
          if (!isManager(actor) && !(await scope.isAssignedTeacher(actor, keyOf(review), client))) {
            throw Errors.forbidden('Chỉ GV bộ môn được phân công hoặc BGH được duyệt phúc khảo');
          }
          if (review.status !== 'PENDING') {
            throw Errors.invalidState(`Đơn đang ở trạng thái ${review.status}`);
          }
          await assertYearOpen(client, { gradebookId: review.gradebookId });
          if (decision === 'APPROVED') {
            if (review.entryRemoved) {
              throw Errors.invalidState('Đầu điểm đã bị xóa khỏi sổ, chỉ có thể từ chối đơn');
            }
            if (review.gradebookStatus === 'LOCKED') {
              throw Errors.invalidState(
                'Sổ điểm đã khóa: cần BGH mở khóa sổ trước khi sửa điểm phúc khảo',
              );
            }
            if (review.gradebookStatus !== 'APPROVED') {
              throw Errors.invalidState(
                `Sổ điểm đang ở trạng thái ${review.gradebookStatus}, không sửa được điểm`,
              );
            }
            await repo.updateScore(review.scoreEntryId, newScore, client);
          }
          await repo.review(
            id,
            {
              status: decision,
              newScore: decision === 'APPROVED' ? newScore : null,
              reviewedBy: actor.id,
              note,
            },
            client,
          );
          await audit.record(
            actor,
            'GRADE_REVIEW_REVIEW',
            {
              entity: 'grade_review_requests',
              entityId: id,
              before: { status: review.status, score: review.currentScore },
              after: { status: decision, score: decision === 'APPROVED' ? newScore : undefined },
              reason: note,
            },
            client,
          );
          const reviewed = await repo.findVisible(id, viewerOf(actor), client);
          await notifier.gradeReviewReviewed(actor, reviewed, client);
          return reviewed;
        },
        actorContext(actor, reason),
      );
    },

    cancel: (actor, id) =>
      withTransaction(
        pool,
        async (client) => {
          const review = await requireVisible(actor, id, client, { forUpdate: true });
          if (review.submittedBy !== actor.id) {
            throw Errors.forbidden('Chỉ người gửi mới được hủy đơn');
          }
          if (review.status !== 'PENDING') {
            throw Errors.invalidState(`Đơn đang ở trạng thái ${review.status}`);
          }
          await repo.cancel(id, client);
          await audit.record(
            actor,
            'GRADE_REVIEW_CANCEL',
            { entity: 'grade_review_requests', entityId: id },
            client,
          );
          return repo.findVisible(id, viewerOf(actor), client);
        },
        actorContext(actor),
      ),
  };
}

const createBody = z.strictObject({
  studentId: uuidSchema,
  gradebookId: uuidSchema,
  componentCode: z.enum(['TX', 'GK', 'CK']),
  sequenceNo: z.number().int().min(1).max(9).default(1),
  reason: z.string().trim().min(10).max(2000),
});

const reviewBody = z.strictObject({
  decision: z.enum(['APPROVED', 'REJECTED']),
  newScore: scoreSchema.optional(),
  note: z.string().trim().min(1).max(2000).optional(),
});

const listQuery = z.strictObject({
  ...paginationShape,
  studentId: uuidSchema.optional(),
  gradebookId: uuidSchema.optional(),
  status: z.enum(REVIEW_STATUSES).optional(),
});

export function gradeReviewsModule({ gradeReviewsService: svc }) {
  return {
    prefix: '/grade-review-requests',
    tag: 'Grade review requests',
    routes: [
      {
        method: 'get',
        path: '/',
        summary: 'Đơn phúc khảo điểm (lọc theo phạm vi quyền)',
        permission: 'grade-review:read',
        list: true,
        schemas: { query: listQuery },
        handler: (req) => svc.list(req.user, req.valid.query),
      },
      {
        method: 'get',
        path: '/:id',
        summary: 'Chi tiết đơn phúc khảo',
        permission: 'grade-review:read',
        schemas: { params: idParamSchema },
        handler: (req) => svc.get(req.user, req.valid.params.id),
      },
      {
        method: 'post',
        path: '/',
        rateLimit: { limit: 20, windowMs: 3_600_000 },
        summary: 'HS/PH gửi đơn phúc khảo một đầu điểm đã công bố',
        permission: 'grade-review:create',
        status: 201,
        schemas: { body: createBody },
        handler: (req) => svc.create(req.user, req.valid.body),
      },
      {
        method: 'post',
        path: '/:id/review',
        summary: 'Duyệt đơn phúc khảo (GVBM được phân công hoặc ADMIN/BGH)',
        permission: 'grade-review:review',
        schemas: { params: idParamSchema, body: reviewBody },
        handler: (req) => svc.review(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'post',
        path: '/:id/cancel',
        summary: 'Người gửi hủy đơn đang chờ',
        permission: 'grade-review:create',
        schemas: { params: idParamSchema },
        handler: (req) => svc.cancel(req.user, req.valid.params.id),
      },
    ],
  };
}

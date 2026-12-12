import { pagedQuery } from '../../common/http/pagination.js';

const HEADER = `
  SELECT g.id, g.status, g.class_id, c.name AS class_name, c.grade_level, g.subject_id,
         s.code AS subject_code, s.name AS subject_name, s.evaluation_mode, g.school_year_id,
         sy.code AS school_year_code, g.semester_id, sm.code AS semester_code,
         g.submitted_at, g.submitted_by, g.approved_at, g.approved_by, g.locked_at, g.locked_by,
         g.created_at, g.updated_at
  FROM gradebooks g
  JOIN classes c ON c.id = g.class_id
  JOIN subjects s ON s.id = g.subject_id
  JOIN school_years sy ON sy.id = g.school_year_id
  JOIN semesters sm ON sm.id = g.semester_id
  WHERE g.deleted_at IS NULL`;

export const toGradebook = (r) =>
  r && {
    id: r.id,
    status: r.status,
    class: { id: r.class_id, name: r.class_name, gradeLevel: r.grade_level },
    subject: {
      id: r.subject_id,
      code: r.subject_code,
      name: r.subject_name,
      evaluationMode: r.evaluation_mode,
    },
    schoolYear: { id: r.school_year_id, code: r.school_year_code },
    semester: { id: r.semester_id, code: r.semester_code },
    submittedAt: r.submitted_at,
    submittedBy: r.submitted_by,
    approvedAt: r.approved_at,
    approvedBy: r.approved_by,
    lockedAt: r.locked_at,
    lockedBy: r.locked_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };

const toEntry = (r) => ({
  id: r.id,
  enrollmentId: r.enrollment_id,
  componentCode: r.component_code,
  sequenceNo: r.sequence_no,
  score: r.score,
  commentResult: r.comment_result,
  isMakeup: r.is_makeup,
  note: r.note,
  updatedAt: r.updated_at,
});

export function createGradebooksRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    async list({ classIds, classId, semesterId, status, limit, offset }, client) {
      const { rows, total } = await pagedQuery(exec(client), {
        sql: `${HEADER}
           AND ($1::uuid[] IS NULL OR g.class_id = ANY($1))
           AND ($2::uuid IS NULL OR g.class_id = $2)
           AND ($3::uuid IS NULL OR g.semester_id = $3)
           AND ($4::text IS NULL OR g.status = $4)`,
        params: [classIds, classId ?? null, semesterId ?? null, status ?? null],
        orderBy: 'sy.code DESC, sm.code, c.name COLLATE natural_vi, s.code, g.id',
        limit,
        offset,
      });
      return { items: rows.map(toGradebook), total };
    },

    async findById(id, client, { forUpdate = false } = {}) {
      const { rows } = await exec(client).query(
        `${HEADER} AND g.id = $1 ${forUpdate ? 'FOR UPDATE OF g' : ''}`,
        [id],
      );
      return toGradebook(rows[0]);
    },

    async create({ classId, subjectId, semesterId }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO gradebooks (class_id, subject_id, school_year_id, semester_id)
         SELECT c.id, $2, c.school_year_id, $3 FROM classes c WHERE c.id = $1 AND c.deleted_at IS NULL
         RETURNING id`,
        [classId, subjectId, semesterId],
      );
      return rows[0]?.id ?? null;
    },

    /** Chuyển trạng thái có điều kiện (optimistic). Trigger DB kiểm luồng, điền *_at/*_by và ghi audit. */
    async transition(id, from, to, client) {
      const { rowCount } = await exec(client).query(
        'UPDATE gradebooks SET status = $3 WHERE id = $1 AND status = $2 AND deleted_at IS NULL',
        [id, from, to],
      );
      return rowCount === 1;
    },

    /**
     * Khóa toàn bộ sổ điểm đang ở trạng thái APPROVED của một học kỳ (PBI-45).
     * Trigger DB tự điền locked_at/locked_by, chụp ĐTBmhk vào subject_term_results và ghi audit từng sổ.
     * @param {string} semesterId - UUID học kỳ cần khóa sổ hàng loạt
     * @param {import('pg').PoolClient} [client]
     * @returns {Promise<string[]>} Danh sách UUID các sổ điểm vừa được khóa
     */
    async lockAllApprovedBySemester(semesterId, client) {
      const { rows } = await exec(client).query(
        `UPDATE gradebooks
         SET status = 'LOCKED'
         WHERE semester_id = $1 AND status = 'APPROVED' AND deleted_at IS NULL
         RETURNING id`,
        [semesterId],
      );
      return rows.map((r) => r.id);
    },

    async listEntries(gradebookId, client) {
      const { rows } = await exec(client).query(
        `SELECT * FROM score_entries WHERE gradebook_id = $1 AND deleted_at IS NULL
         ORDER BY enrollment_id, component_code, sequence_no`,
        [gradebookId],
      );
      return rows.map(toEntry);
    },

    async listRoster(classId, client) {
      const { rows } = await exec(client).query(
        `SELECT e.id AS enrollment_id, s.id AS student_id, s.student_code, s.full_name
         FROM enrollments e JOIN students s ON s.id = e.student_id
         WHERE e.class_id = $1 AND e.deleted_at IS NULL AND s.deleted_at IS NULL
         ORDER BY s.student_code`,
        [classId],
      );
      return rows.map((r) => ({
        enrollmentId: r.enrollment_id,
        studentId: r.student_id,
        studentCode: r.student_code,
        fullName: r.full_name,
      }));
    },

    async listAverages(gradebookId, client) {
      const { rows } = await exec(client).query(
        `SELECT enrollment_id, tx_count, required_tx_count, average_score, comment_result
         FROM v_subject_semester_averages WHERE gradebook_id = $1`,
        [gradebookId],
      );
      return new Map(
        rows.map((r) => [
          r.enrollment_id,
          {
            txCount: Number(r.tx_count),
            requiredTxCount: r.required_tx_count,
            averageScore: r.average_score,
            commentResult: r.comment_result,
          },
        ]),
      );
    },

    /** UPDATE trước rồi mới INSERT (tránh trigger chạy 2 lần như ON CONFLICT). */
    async upsertEntry({ gradebookId, classId, actorId, entry }, client) {
      const { rowCount } = await exec(client).query(
        `UPDATE score_entries
         SET score = $5, comment_result = $6, is_makeup = $7, note = $8
         WHERE gradebook_id = $1 AND enrollment_id = $2 AND component_code = $3 AND sequence_no = $4
           AND deleted_at IS NULL`,
        [
          gradebookId,
          entry.enrollmentId,
          entry.componentCode,
          entry.sequenceNo,
          entry.score ?? null,
          entry.commentResult ?? null,
          entry.isMakeup,
          entry.note ?? null,
        ],
      );
      if (rowCount === 1) {
        return;
      }
      await exec(client).query(
        `INSERT INTO score_entries (gradebook_id, enrollment_id, class_id, component_code, sequence_no,
                                    score, comment_result, is_makeup, note, entered_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          gradebookId,
          entry.enrollmentId,
          classId,
          entry.componentCode,
          entry.sequenceNo,
          entry.score ?? null,
          entry.commentResult ?? null,
          entry.isMakeup,
          entry.note ?? null,
          actorId,
        ],
      );
    },

    async removeEntry({ gradebookId, entry }, client) {
      await exec(client).query(
        `UPDATE score_entries SET deleted_at = now()
         WHERE gradebook_id = $1 AND enrollment_id = $2 AND component_code = $3 AND sequence_no = $4
           AND deleted_at IS NULL`,
        [gradebookId, entry.enrollmentId, entry.componentCode, entry.sequenceNo],
      );
    },

    async assignedTeacherUserIds({ classId, subjectId, semesterId }, client) {
      const { rows } = await exec(client).query(
        `SELECT DISTINCT t.user_id FROM teaching_assignments ta JOIN teachers t ON t.id = ta.teacher_id
         WHERE ta.class_id = $1 AND ta.subject_id = $2 AND ta.semester_id = $3
           AND ta.deleted_at IS NULL AND t.deleted_at IS NULL`,
        [classId, subjectId, semesterId],
      );
      return rows.map((r) => r.user_id);
    },

    async history(gradebookId, client) {
      const { rows } = await exec(client).query(
        `SELECT a.id, a.created_at, a.action, a.actor_user_id, u.full_name AS actor_name,
                a.before_data, a.after_data, a.reason
         FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
         WHERE (a.entity_table = 'gradebooks' AND a.entity_id = $1)
            OR (a.entity_table = 'score_entries'
                AND a.entity_id IN (SELECT id FROM score_entries WHERE gradebook_id = $1))
         ORDER BY a.created_at, a.id`,
        [gradebookId],
      );
      return rows.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        action: r.action,
        actor: r.actor_user_id ? { id: r.actor_user_id, fullName: r.actor_name } : null,
        before: r.before_data,
        after: r.after_data,
        reason: r.reason,
      }));
    },

    /** Bảng điểm của 1 học sinh trong 1 học kỳ (mọi môn). */
    async studentSemesterGrades(studentId, semesterId, client) {
      const { rows } = await exec(client).query(
        `SELECT g.id AS gradebook_id, g.status, s.id AS subject_id, s.code AS subject_code,
                s.name AS subject_name, s.evaluation_mode, e.id AS enrollment_id,
                v.average_score, v.comment_result, v.tx_count, v.required_tx_count,
                coalesce(json_agg(json_build_object(
                  'componentCode', se.component_code, 'sequenceNo', se.sequence_no,
                  'score', se.score, 'commentResult', se.comment_result)
                  ORDER BY se.component_code DESC, se.sequence_no)
                  FILTER (WHERE se.id IS NOT NULL), '[]') AS entries
         FROM enrollments e
         JOIN gradebooks g ON g.class_id = e.class_id AND g.semester_id = $2 AND g.deleted_at IS NULL
         JOIN subjects s ON s.id = g.subject_id
         LEFT JOIN score_entries se ON se.gradebook_id = g.id AND se.enrollment_id = e.id AND se.deleted_at IS NULL
         LEFT JOIN v_subject_semester_averages v ON v.gradebook_id = g.id AND v.enrollment_id = e.id
         WHERE e.student_id = $1 AND e.deleted_at IS NULL
         GROUP BY g.id, s.id, e.id, v.average_score, v.comment_result, v.tx_count, v.required_tx_count
         ORDER BY s.code`,
        [studentId, semesterId],
      );
      return rows.map((r) => ({
        gradebookId: r.gradebook_id,
        gradebookStatus: r.status,
        subject: {
          id: r.subject_id,
          code: r.subject_code,
          name: r.subject_name,
          evaluationMode: r.evaluation_mode,
        },
        entries: r.entries.map((item) => ({
          ...item,
          score: item.score === null ? null : Number(item.score),
        })),
        averageScore: r.average_score,
        commentResult: r.comment_result,
      }));
    },
  };
}

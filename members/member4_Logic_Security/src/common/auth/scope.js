import { hasRole, isManager, ROLES } from './permissions.js';

/**
 * Tầng 2 RBAC (ownership / chống BOLA — PBI-40), dựa trên dữ liệu quan hệ (không so tên/username):
 *   - ADMIN/BGH : toàn trường
 *   - GV        : học sinh đang học các lớp mình chủ nhiệm (homeroom) hoặc được phân công dạy
 *   - HS        : chính mình (students.user_id)
 *   - PH        : các con (student_guardians.can_view_records)
 */
export function createScope(pool) {
  const exec = (client) => client ?? pool;

  const TEACHER_CLASSES = `
    SELECT h.class_id FROM homeroom_assignments h
    JOIN teachers t ON t.id = h.teacher_id
    WHERE t.user_id = $1 AND t.deleted_at IS NULL AND h.deleted_at IS NULL AND h.end_date IS NULL
    UNION
    SELECT ta.class_id FROM teaching_assignments ta
    JOIN teachers t ON t.id = ta.teacher_id
    WHERE t.user_id = $1 AND t.deleted_at IS NULL AND ta.deleted_at IS NULL`;

  return {
    /** @returns {Promise<string[] | null>} null = không giới hạn */
    async studentIds(actor, client) {
      if (isManager(actor)) {
        return null;
      }
      const parts = [];
      if (hasRole(actor, ROLES.HS, ROLES.PH)) {
        parts.push('SELECT student_id FROM v_user_accessible_students WHERE user_id = $1');
      }
      if (hasRole(actor, ROLES.GV)) {
        parts.push(`SELECT e.student_id FROM enrollments e
                    WHERE e.deleted_at IS NULL AND e.status = 'ACTIVE'
                      AND e.class_id IN (${TEACHER_CLASSES})`);
      }
      if (parts.length === 0) {
        return [];
      }
      const { rows } = await exec(client).query(parts.join(' UNION '), [actor.id]);
      return rows.map((row) => row.student_id);
    },

    /** @returns {Promise<string[] | null>} null = không giới hạn */
    async classIds(actor, client) {
      if (isManager(actor)) {
        return null;
      }
      if (!hasRole(actor, ROLES.GV)) {
        return [];
      }
      const { rows } = await exec(client).query(TEACHER_CLASSES, [actor.id]);
      return rows.map((row) => row.class_id);
    },

    /** Học sinh gắn trực tiếp với tài khoản (HS: chính mình; PH: các con). */
    async linkedStudentIds(actor, client) {
      const { rows } = await exec(client).query(
        'SELECT student_id FROM v_user_accessible_students WHERE user_id = $1 ORDER BY student_code',
        [actor.id],
      );
      return rows.map((row) => row.student_id);
    },

    /** Lớp mà tài khoản đang là GVCN. */
    async homeroomClassIds(actor, client) {
      const { rows } = await exec(client).query(
        'SELECT class_id FROM v_current_homerooms WHERE teacher_user_id = $1 ORDER BY class_name COLLATE natural_vi',
        [actor.id],
      );
      return rows.map((row) => row.class_id);
    },

    async canAccessStudent(actor, studentId, client) {
      const ids = await this.studentIds(actor, client);
      return ids === null || ids.includes(studentId);
    },

    /** GVCN hiện tại của lớp? */
    async isHomeroomTeacher(actor, classId, client) {
      const { rows } = await exec(client).query(
        `SELECT 1 FROM v_current_homerooms WHERE class_id = $1 AND teacher_user_id = $2`,
        [classId, actor.id],
      );
      return rows.length > 0;
    },

    /** GV được phân công dạy đúng lớp + môn + học kỳ? (PBI-56) */
    async isAssignedTeacher(actor, { classId, subjectId, semesterId }, client) {
      const { rows } = await exec(client).query(
        `SELECT 1 FROM teaching_assignments ta
         JOIN teachers t ON t.id = ta.teacher_id
         WHERE t.user_id = $1 AND t.deleted_at IS NULL AND ta.deleted_at IS NULL
           AND ta.class_id = $2 AND ta.subject_id = $3 AND ta.semester_id = $4`,
        [actor.id, classId, subjectId, semesterId],
      );
      return rows.length > 0;
    },

    /**
     * KAN-233: xem sổ điểm. ADMIN/BGH: mọi sổ; GVCN: mọi môn của lớp mình chủ nhiệm;
     * GVBM: chỉ đúng lớp + môn + học kỳ được phân công (dạy lớp không có nghĩa là xem được môn khác).
     */
    async canViewGradebook(actor, key, client) {
      if (isManager(actor)) {
        return true;
      }
      if (!hasRole(actor, ROLES.GV)) {
        return false;
      }
      return (
        (await this.isHomeroomTeacher(actor, key.classId, client)) ||
        this.isAssignedTeacher(actor, key, client)
      );
    },

    /**
     * Môn nào của học sinh trong học kỳ actor được xem như CÁN BỘ (thấy cả điểm chưa công bố)?
     * null = mọi môn (ADMIN/BGH, GVCN lớp của em); mảng = các môn GV được phân công dạy em.
     */
    async staffSubjectIds(actor, { studentId, semesterId }, client) {
      if (isManager(actor)) {
        return null;
      }
      if (!hasRole(actor, ROLES.GV)) {
        return [];
      }
      const { rows } = await exec(client).query(
        `SELECT ta.subject_id, false AS homeroom
         FROM teaching_assignments ta
         JOIN teachers t ON t.id = ta.teacher_id
         JOIN enrollments e ON e.class_id = ta.class_id AND e.student_id = $2 AND e.deleted_at IS NULL
         WHERE t.user_id = $1 AND t.deleted_at IS NULL AND ta.deleted_at IS NULL AND ta.semester_id = $3
         UNION ALL
         SELECT NULL, true
         FROM v_current_homerooms h
         JOIN enrollments e ON e.class_id = h.class_id AND e.student_id = $2 AND e.deleted_at IS NULL
         WHERE h.teacher_user_id = $1`,
        [actor.id, studentId, semesterId],
      );
      return rows.some((row) => row.homeroom) ? null : rows.map((row) => row.subject_id);
    },
  };
}

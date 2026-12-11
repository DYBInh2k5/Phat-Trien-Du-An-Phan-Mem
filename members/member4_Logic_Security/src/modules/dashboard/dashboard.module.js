/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member4_Logic_Security/src/modules/dashboard/dashboard.module.js
 * Vai trò: Phân hệ Dashboard BGH/GVCN, Báo cáo Tổng hợp BGH (PBI-40) & Nhật ký Kiểm toán
 * Kiến trúc: Clean Architecture - Repository / Service / Routes
 * Tác giả: Trần Quang Vinh (Member 4 - Logic & Security)
 * Ngày cập nhật: 07/12/2026
 * ==============================================================================
 */
import { z } from 'zod';
import { buildMeta, paginationShape, toOffset } from '../../common/http/pagination.js';
import { uuidSchema } from '../../common/http/schemas.js';

const toActivity = (r) => ({
  id: r.id,
  createdAt: r.created_at,
  action: r.action,
  actor: r.actor_user_id ? { id: r.actor_user_id, fullName: r.actor_name } : null,
  impersonatedBy: r.impersonated_by_user_id,
  entityTable: r.entity_table,
  entityId: r.entity_id,
  before: r.before_data,
  after: r.after_data,
  reason: r.reason,
  requestId: r.request_id,
});

export function createDashboardRepository(pool) {
  return {
    async schoolOverview() {
      const { rows } = await pool.query(
        `SELECT
           (SELECT count(*)::int FROM students WHERE deleted_at IS NULL AND status = 'ACTIVE') AS active_students,
           (SELECT count(*)::int FROM classes c JOIN school_years sy ON sy.id = c.school_year_id
             WHERE c.deleted_at IS NULL AND sy.status = 'ACTIVE') AS current_classes,
           (SELECT count(*)::int FROM teachers WHERE deleted_at IS NULL) AS teachers,
           (SELECT count(*)::int FROM leave_requests WHERE deleted_at IS NULL AND status = 'PENDING') AS pending_leave_requests,
           (SELECT coalesce(jsonb_object_agg(status, total), '{}') FROM
              (SELECT status, count(*)::int AS total FROM gradebooks WHERE deleted_at IS NULL GROUP BY status) x
           ) AS gradebooks_by_status`,
      );
      const r = rows[0];
      return {
        activeStudents: r.active_students,
        currentClasses: r.current_classes,
        teachers: r.teachers,
        pendingLeaveRequests: r.pending_leave_requests,
        gradebooksByStatus: r.gradebooks_by_status,
      };
    },

    async openAlertCount(userId) {
      const { rows } = await pool.query(
        `SELECT count(*)::int AS total FROM alert_recipients ar JOIN system_alerts a ON a.id = ar.alert_id
         WHERE ar.user_id = $1 AND ar.status = 'OPEN' AND a.deleted_at IS NULL`,
        [userId],
      );
      return rows[0].total;
    },

    async homeroomOverview(userId) {
      const { rows } = await pool.query(
        `SELECT h.class_id, h.class_name,
           (SELECT count(*)::int FROM enrollments e
             WHERE e.class_id = h.class_id AND e.status = 'ACTIVE' AND e.deleted_at IS NULL) AS students,
           (SELECT count(*)::int FROM attendance_records ar
             WHERE ar.class_id = h.class_id AND ar.attendance_date = current_date
               AND ar.status IN ('ABSENT_EXCUSED', 'ABSENT_UNEXCUSED') AND ar.deleted_at IS NULL) AS absent_today,
           (SELECT count(*)::int FROM leave_requests lr
             JOIN enrollments e ON e.student_id = lr.student_id AND e.class_id = h.class_id
               AND e.status = 'ACTIVE' AND e.deleted_at IS NULL
             WHERE lr.status = 'PENDING' AND lr.deleted_at IS NULL) AS pending_leave_requests,
           (SELECT coalesce(jsonb_object_agg(status, total), '{}') FROM
              (SELECT status, count(*)::int AS total FROM gradebooks
                WHERE class_id = h.class_id AND deleted_at IS NULL GROUP BY status) x) AS gradebooks_by_status
         FROM v_current_homerooms h
         WHERE h.teacher_user_id = $1
         ORDER BY h.class_name COLLATE natural_vi`,
        [userId],
      );
      return rows.map((r) => ({
        classId: r.class_id,
        className: r.class_name,
        students: r.students,
        absentToday: r.absent_today,
        pendingLeaveRequests: r.pending_leave_requests,
        gradebooksByStatus: r.gradebooks_by_status,
      }));
    },

    async auditLogs({ action, entityTable, entityId, actorUserId, limit, offset }) {
      const params = [action ?? null, entityTable ?? null, entityId ?? null, actorUserId ?? null];
      const where = `
        WHERE ($1::text IS NULL OR a.action = $1)
          AND ($2::text IS NULL OR a.entity_table = $2)
          AND ($3::uuid IS NULL OR a.entity_id = $3)
          AND ($4::uuid IS NULL OR a.actor_user_id = $4)`;
      const { rows } = await pool.query(
        `SELECT a.*, u.full_name AS actor_name
         FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
         ${where}
         ORDER BY a.created_at DESC, a.id DESC LIMIT $5 OFFSET $6`,
        [...params, limit, offset],
      );
      const { rows: count } = await pool.query(
        `SELECT count(*)::int AS total FROM audit_logs a ${where}`,
        params,
      );
      return { items: rows.map(toActivity), total: count[0].total };
    },

    /**
     * Tổng hợp dữ liệu báo cáo toàn trường cho Ban Giám Hiệu (PBI-40).
     * Lọc theo học kỳ cụ thể nếu truyền semesterId, ngược lại tổng hợp toàn bộ năm học ACTIVE.
     * @param {{ semesterId?: string }} filters
     */
    async bghReport({ semesterId }) {
      const semParam = [semesterId ?? null];
      const scopeWhere = `
        g.deleted_at IS NULL
        AND (($1::uuid IS NOT NULL AND g.semester_id = $1)
          OR ($1::uuid IS NULL AND sy.status = 'ACTIVE'))`;

      const [statusRes, classRes, subjectRes] = await Promise.all([
        pool.query(
          `SELECT g.status, count(*)::int AS total
           FROM gradebooks g
           JOIN school_years sy ON sy.id = g.school_year_id
           WHERE ${scopeWhere}
           GROUP BY g.status`,
          semParam,
        ),
        pool.query(
          `SELECT c.id AS class_id, c.name AS class_name, c.grade_level,
                  count(g.id)::int AS total,
                  count(*) FILTER (WHERE g.status = 'DRAFT')::int AS draft,
                  count(*) FILTER (WHERE g.status = 'SUBMITTED')::int AS submitted,
                  count(*) FILTER (WHERE g.status = 'APPROVED')::int AS approved,
                  count(*) FILTER (WHERE g.status = 'LOCKED')::int AS locked
           FROM gradebooks g
           JOIN classes c ON c.id = g.class_id AND c.deleted_at IS NULL
           JOIN school_years sy ON sy.id = g.school_year_id
           WHERE ${scopeWhere}
           GROUP BY c.id, c.name, c.grade_level
           ORDER BY c.name COLLATE natural_vi`,
          semParam,
        ),
        pool.query(
          `SELECT s.id AS subject_id, s.code AS subject_code, s.name AS subject_name,
                  count(DISTINCT g.id)::int AS gradebook_count,
                  round(avg(v.average_score)::numeric, 2) AS avg_score
           FROM gradebooks g
           JOIN subjects s ON s.id = g.subject_id
           JOIN school_years sy ON sy.id = g.school_year_id
           LEFT JOIN v_subject_semester_averages v ON v.gradebook_id = g.id
           WHERE ${scopeWhere}
           GROUP BY s.id, s.code, s.name
           ORDER BY s.code`,
          semParam,
        ),
      ]);

      const byStatus = { DRAFT: 0, SUBMITTED: 0, APPROVED: 0, LOCKED: 0 };
      for (const row of statusRes.rows) {
        byStatus[row.status] = row.total;
      }
      const total = byStatus.DRAFT + byStatus.SUBMITTED + byStatus.APPROVED + byStatus.LOCKED;
      const submittedOrBeyond = byStatus.SUBMITTED + byStatus.APPROVED + byStatus.LOCKED;
      return {
        semesterId: semesterId ?? null,
        gradebooksByStatus: byStatus,
        submissionRate: {
          total,
          submittedOrBeyond,
          locked: byStatus.LOCKED,
          percentSubmitted: total > 0 ? Math.round((submittedOrBeyond / total) * 1000) / 10 : 0,
          percentLocked: total > 0 ? Math.round((byStatus.LOCKED / total) * 1000) / 10 : 0,
        },
        byClass: classRes.rows.map((r) => ({
          classId: r.class_id,
          className: r.class_name,
          gradeLevel: r.grade_level,
          total: r.total,
          draft: r.draft,
          submitted: r.submitted,
          approved: r.approved,
          locked: r.locked,
        })),
        bySubject: subjectRes.rows.map((r) => ({
          subjectId: r.subject_id,
          subjectCode: r.subject_code,
          subjectName: r.subject_name,
          gradebookCount: r.gradebook_count,
          avgScore: r.avg_score === null ? null : Number(r.avg_score),
        })),
      };
    },
  };
}

export function createDashboardService({ dashboardRepository: repo }) {
  return {
    async bgh(actor) {
      const [overview, openAlerts, recent] = await Promise.all([
        repo.schoolOverview(),
        repo.openAlertCount(actor.id),
        repo.auditLogs({ limit: 10, offset: 0 }),
      ]);
      return { ...overview, openAlerts, recentActivity: recent.items };
    },
    async gvcn(actor) {
      const [classes, openAlerts] = await Promise.all([
        repo.homeroomOverview(actor.id),
        repo.openAlertCount(actor.id),
      ]);
      return { homeroomClasses: classes, openAlerts };
    },
    async auditLogs(query) {
      const { items, total } = await repo.auditLogs({ ...query, offset: toOffset(query) });
      return { items, meta: buildMeta(query, total) };
    },
    /** Lấy báo cáo tổng hợp BGH theo học kỳ hoặc năm học hiện hành (PBI-40). */
    bghReport: (query) => repo.bghReport(query),
  };
}

/** PBI-40: dashboard BGH chỉ ADMIN/BGH; dashboard GVCN chặn HS/PH. */
export function dashboardModule({ dashboardService: svc }) {
  return {
    prefix: '',
    tag: 'Dashboard',
    routes: [
      {
        method: 'get',
        path: '/dashboard/bgh',
        summary: 'Tổng quan toàn trường + hoạt động gần đây',
        permission: 'dashboard:bgh',
        handler: (req) => svc.bgh(req.user),
      },
      {
        method: 'get',
        path: '/dashboard/gvcn',
        summary: 'Tổng quan các lớp tôi chủ nhiệm',
        permission: 'dashboard:gvcn',
        handler: (req) => svc.gvcn(req.user),
      },
      {
        method: 'get',
        path: '/reports/bgh',
        summary: 'Báo cáo tổng hợp sổ điểm toàn trường (chỉ ADMIN/BGH — PBI-40)',
        permission: 'report:bgh',
        schemas: { query: z.strictObject({ semesterId: uuidSchema.optional() }) },
        handler: (req) => svc.bghReport(req.valid.query),
      },
      {
        method: 'get',
        path: '/audit-logs',
        summary: 'Nhật ký kiểm toán (chỉ đọc, append-only)',
        permission: 'audit:read',
        list: true,
        schemas: {
          query: z.strictObject({
            ...paginationShape,
            action: z
              .string()
              .regex(/^[A-Z][A-Z0-9_]{2,63}$/)
              .optional(),
            entityTable: z
              .string()
              .regex(/^[a-z][a-z0-9_]{1,62}$/)
              .optional(),
            entityId: uuidSchema.optional(),
            actorUserId: uuidSchema.optional(),
          }),
        },
        handler: (req) => svc.auditLogs(req.valid.query),
      },
    ],
  };
}

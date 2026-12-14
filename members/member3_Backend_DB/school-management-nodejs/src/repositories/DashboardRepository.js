/** Tầng truy cập dữ liệu PostgreSQL. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/DashboardRepository.js
 * Vai trò: Kho Dữ Liệu Thống Kê Dashboard BGH & GVCN (Dashboard Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class)
 * Cập nhật 12/12/2026 (Codex): dùng danh sách lớp chung với sổ điểm.
 * ==============================================================================
 */

import { querySafe as query } from '../config/db.js';

/**
 * DashboardRepository — Tầng truy cập dữ liệu cho Dashboard BGH.
 * Chỉ chứa các câu lệnh SQL thuần, không có business logic.
 */
export class DashboardRepository {
  /**
   * Tổng hợp xu hướng tám tuần và dữ liệu gần đây theo phạm vi đã xác thực.
   * @param {Object} scope - Vai trò, tài khoản, lớp và kỳ học được chọn.
   * @returns {Promise<Object>} Các chuỗi thống kê và danh sách hoạt động.
   */
  async getAnalytics({ role, username, userId, classes, schoolYear, semester }) {
    const finance = role === 'BGH';
    const [attendance, fees, notifications, activities, ranks] = await Promise.all([
      query(`WITH bounds AS (
        SELECT start_date, LEAST(end_date, CURRENT_DATE) AS end_date FROM academic_terms
        WHERE CASE WHEN $2::text IS NULL OR $3::text IS NULL THEN is_current
                   ELSE school_year=$2 AND semester=$3 END
      ), weeks AS (
        SELECT generate_series(date_trunc('week', end_date)-interval '7 weeks',
          date_trunc('week',end_date),interval '1 week')::date AS day, start_date, end_date FROM bounds
      )
      SELECT to_char(w.day,'DD/MM') AS week,
        round(100.0 * count(a.id) FILTER (WHERE a.status IN ('PRESENT','LATE')) / NULLIF(count(a.id),0))::int AS rate
      FROM weeks w LEFT JOIN attendances a ON a.att_date BETWEEN greatest(w.day,w.start_date)::text
         AND least(w.day+6,w.end_date)::text AND ($1::text[] IS NULL OR a.class_name=ANY($1))
         AND (CASE WHEN $4='GV' THEN a.period>0 ELSE a.period=0 END)
      GROUP BY w.day ORDER BY w.day`, [classes, schoolYear ?? null, semester ?? null, role]),
      finance ? query(`WITH bounds AS (
        SELECT start_date, end_date FROM academic_terms WHERE CASE WHEN $1::text IS NULL OR $2::text IS NULL
          THEN is_current ELSE school_year=$1 AND semester=$2 END
      ), months AS (
        SELECT generate_series(date_trunc('month', start_date::timestamp),date_trunc('month',end_date::timestamp),interval '1 month') AS month,
          start_date, end_date FROM bounds
      )
      SELECT to_char(m.month,'MM/YYYY') AS month, coalesce(sum(p.amount),0)::float8 AS amount
      FROM months m LEFT JOIN payments p ON p.status='PAID'
        AND p.paid_at >= (greatest(m.month,m.start_date) AT TIME ZONE 'Asia/Ho_Chi_Minh')
        AND p.paid_at < (least(m.month+interval '1 month',m.end_date+1) AT TIME ZONE 'Asia/Ho_Chi_Minh')
      GROUP BY m.month ORDER BY m.month`, [schoolYear ?? null, semester ?? null]) : null,
      query(`SELECT id, title, sent_at AS time FROM notifications
        WHERE $1 = ANY(recipients) OR $2 = ANY(recipients) OR $3 = sender_id
        ORDER BY sent_at DESC,id DESC LIMIT 5`, [username, role, String(userId)]),
      query(`SELECT id, action, entity, timestamp AS time FROM audit_logs WHERE $2::boolean OR username=$1
        ORDER BY timestamp DESC,id DESC LIMIT 5`, [username, finance]),
      // Chỉ BGH xem phân bố toàn trường. Chọn tối đa ba kỳ kết thúc ở kỳ đang xem.
      // Mỗi học sinh có điểm đóng góp một lần mỗi kỳ, theo ngưỡng của báo cáo học lực.
      finance ? query(`WITH terms AS (
        SELECT school_year, semester, start_date FROM academic_terms
        WHERE start_date <= (SELECT start_date FROM academic_terms WHERE
          CASE WHEN $1::text IS NULL OR $2::text IS NULL THEN is_current
               ELSE school_year=$1 AND semester=$2 END)
        ORDER BY start_date DESC LIMIT 3
      ), scores AS (
        SELECT t.start_date, t.school_year, t.semester, g.student_code, avg(g.average_score) AS gpa
        FROM terms t JOIN grade_books g USING (school_year, semester)
        JOIN students s ON s.student_code=g.student_code AND s.deleted_at IS NULL AND s.status='ACTIVE'
        WHERE g.deleted_at IS NULL AND g.average_score IS NOT NULL
        GROUP BY t.start_date,t.school_year,t.semester,g.student_code
      )
      SELECT semester || ' ' || school_year AS name,
        count(*) FILTER (WHERE gpa >= 9)::int AS "Xuất sắc",
        count(*) FILTER (WHERE gpa >= 8 AND gpa < 9)::int AS "Giỏi",
        count(*) FILTER (WHERE gpa >= 6.5 AND gpa < 8)::int AS "Khá",
        count(*) FILTER (WHERE gpa >= 5 AND gpa < 6.5)::int AS "Trung bình",
        count(*) FILTER (WHERE gpa >= 3.5 AND gpa < 5)::int AS "Yếu",
        count(*) FILTER (WHERE gpa < 3.5)::int AS "Kém"
      FROM scores GROUP BY start_date,school_year,semester ORDER BY start_date`,
      [schoolYear ?? null, semester ?? null]) : null,
    ]);
    return {
      ...(finance && { academicDistribution: ranks?.rows ?? [] }),
      attendanceTrend: attendance?.rows ?? [], feeCollectionTrend: fees?.rows ?? [],
      recentNotifications: notifications?.rows ?? [], recentActivities: activities?.rows ?? [],
    };
  }

  /**
   * Nhận kho hồ sơ học sinh để dashboard và sổ điểm dùng cùng phạm vi danh sách lớp.
   * @param {Object} deps - Các phụ thuộc của repository.
   * @param {Object} deps.studentRepo - Kho học sinh hỗ trợ tra cứu theo lớp.
   */
  constructor({ studentRepo }) {
    this.studentRepo = studentRepo;
  }

  /** Đếm tổng học sinh đang học. */
  async countActiveStudents() {
    const res = await query(
      `SELECT COUNT(*) AS total FROM students WHERE status = 'ACTIVE'`
    );
    return res ? parseInt(res.rows[0]?.total ?? 0, 10) : 0;
  }

  /** Đếm tổng giáo viên (GV + GVCN). */
  async countTeachers() {
    const res = await query(
      `SELECT COUNT(*) AS total FROM users WHERE role IN ('GV', 'GVCN')`
    );
    return res ? parseInt(res.rows[0]?.total ?? 0, 10) : 0;
  }

  /**
   * Tổng hợp điểm danh toàn trường.
   * @returns {{ total: number, present: number } | null}
   */
  async getOverallAttendanceSummary() {
    const res = await query(
      `SELECT
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE status = 'PRESENT') AS present
       FROM attendances`
    );
    if (!res || !res.rows[0]) return null;
    return {
      total: parseInt(res.rows[0].total, 10),
      present: parseInt(res.rows[0].present, 10),
    };
  }

  /**
   * Tổng hợp học lực toàn trường (chỉ HS có GPA).
   * @returns {{ total: number, passing: number } | null}
   */
  async getOverallPassingSummary() {
    const res = await query(
      `SELECT
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE gpa >= 5.0) AS passing
       FROM students
       WHERE status = 'ACTIVE' AND gpa IS NOT NULL`
    );
    if (!res || !res.rows[0]) return null;
    return {
      total: parseInt(res.rows[0].total, 10),
      passing: parseInt(res.rows[0].passing, 10),
    };
  }

  /**
   * Tổng hợp tỉ lệ chuyên cần theo từng lớp.
   * @returns {Array<{ className, gvcnName, total, present }>}
   */
  async getAttendanceSummaryByClass() {
    const res = await query(
      `SELECT
         a.class_name,
         sc.gvcn_name,
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE a.status = 'PRESENT') AS present
       FROM attendances a
       LEFT JOIN school_classes sc ON sc.class_name = a.class_name
       GROUP BY a.class_name, sc.gvcn_name
       HAVING COUNT(*) > 0`
    );
    if (!res) return [];
    return res.rows.map((row) => ({
      className: row.class_name,
      gvcnName: row.gvcn_name || 'Chưa phân công',
      total: parseInt(row.total, 10),
      present: parseInt(row.present, 10),
    }));
  }

  /**
   * Danh sách học sinh có GPA thấp.
   * @param {number} threshold - Ngưỡng GPA (mặc định 5.0)
   * @param {number} limit - Số lượng tối đa trả về
   * @returns {Array}
   */
  async findStudentsBelowGpa(threshold = 5.0, limit = 20) {
    const res = await query(
      `SELECT id, student_code, full_name, class_name, gpa, academic_rank
       FROM students
       WHERE gpa < $1 AND status = 'ACTIVE'
       ORDER BY gpa ASC
       LIMIT $2`,
      [threshold, limit]
    );
    if (!res) return [];
    return res.rows;
  }

  /**
   * Xu hướng chuyên cần theo tuần, lấy N tuần gần nhất.
   */
  async getAttendanceTrendByWeek(weeks = 5) {
    const res = await query(
      `SELECT
         TO_CHAR(DATE_TRUNC('week', att_date::date), 'DD/MM') AS week_start,
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE status = 'PRESENT') AS present
       FROM attendances
       WHERE att_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       GROUP BY DATE_TRUNC('week', att_date::date)
       ORDER BY DATE_TRUNC('week', att_date::date) DESC
       LIMIT $1`,
      [weeks]
    );
    if (!res) return [];
    return res.rows.map((row) => ({
      weekStart: row.week_start,
      total: parseInt(row.total, 10),
      present: parseInt(row.present, 10),
    }));
  }

  /**
   * Thống kê phân bố học lực thật toàn trường theo từng khối (10, 11, 12) từ bảng students (PBI-107).
   * Dùng cả academic_rank (nếu có) và ngưỡng GPA Thông tư 22/2021 khi học sinh chỉ có điểm GPA.
   * @async
   * @returns {Promise<Array<{ name: string, excellent: number, good: number, fair: number, average: number, weak: number }>>}
   */
  async getAcademicDistributionByGrade() {
    const res = await query(
      `SELECT
         COALESCE(sc.grade_level, NULLIF(substring(s.class_name from '^[0-9]+'), '')::int, 10) AS grade_level,
         COUNT(*) FILTER (WHERE LOWER(COALESCE(s.academic_rank, '')) LIKE '%xuất sắc%' OR (COALESCE(s.academic_rank, '') = '' AND s.gpa >= 9.0)) AS excellent,
         COUNT(*) FILTER (WHERE LOWER(COALESCE(s.academic_rank, '')) LIKE '%giỏi%' OR (COALESCE(s.academic_rank, '') = '' AND s.gpa >= 8.0 AND s.gpa < 9.0)) AS good,
         COUNT(*) FILTER (WHERE LOWER(COALESCE(s.academic_rank, '')) LIKE '%khá%' OR (COALESCE(s.academic_rank, '') = '' AND s.gpa >= 6.5 AND s.gpa < 8.0)) AS fair,
         COUNT(*) FILTER (WHERE LOWER(COALESCE(s.academic_rank, '')) LIKE '%trung bình%' OR LOWER(COALESCE(s.academic_rank, '')) = 'tb' OR (COALESCE(s.academic_rank, '') = '' AND s.gpa >= 5.0 AND s.gpa < 6.5)) AS average,
         COUNT(*) FILTER (WHERE LOWER(COALESCE(s.academic_rank, '')) LIKE '%yếu%' OR LOWER(COALESCE(s.academic_rank, '')) LIKE '%chưa đạt%' OR (s.gpa IS NOT NULL AND s.gpa < 5.0)) AS weak
       FROM students s
       LEFT JOIN school_classes sc ON sc.class_name = s.class_name
       WHERE s.status = 'ACTIVE' AND s.deleted_at IS NULL
       GROUP BY 1
       ORDER BY 1 ASC`
    );
    if (!res || !res.rows) return [];
    return res.rows.map((row) => ({
      name: `Khối ${row.grade_level}`,
      'Xuất sắc': parseInt(row.excellent, 10) || 0,
      'Giỏi': parseInt(row.good, 10) || 0,
      'Khá': parseInt(row.fair, 10) || 0,
      'Trung bình': parseInt(row.average, 10) || 0,
      'Yếu': parseInt(row.weak, 10) || 0,
    }));
  }

  /**
   * Chuỗi số liệu GPA trung bình theo lớp (dùng làm sparkline thật cho KPI học lực — PBI-107).
   * @async
   * @returns {Promise<Array<{ label: string, rate: number }>>}
   */
  async getPassingRateByClass() {
    const res = await query(
      `SELECT
         class_name,
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE gpa >= 5.0) AS passing
       FROM students
       WHERE status = 'ACTIVE' AND deleted_at IS NULL AND gpa IS NOT NULL
       GROUP BY class_name
       ORDER BY class_name ASC`
    );
    if (!res || !res.rows) return [];
    return res.rows.map((row) => {
      const total = parseInt(row.total, 10) || 0;
      const passing = parseInt(row.passing, 10) || 0;
      return {
        label: row.class_name,
        rate: total > 0 ? Math.round((passing / total) * 100) : 0,
        count: total,
      };
    });
  }

  // ── GVCN Dashboard ────────────────────────────────────────────────────────

  /**
   * Thông tin lớp chủ nhiệm theo user ID (homeroom_teacher_id FK).
   * Đây là cách tra cứu an toàn — dùng user.id từ JWT, không dùng chuỗi tên.
   * @param {number} gvcnUserId - req.user.id từ JWT đã xác thực
   */
  async getHomeroomClassByGvcnId(gvcnUserId) {
    // Tìm lớp qua homeroom_teacher_id FK
    const classRes = await query(
      `SELECT * FROM school_classes WHERE homeroom_teacher_id = $1 LIMIT 1`,
      [gvcnUserId]
    );
    const classRow = classRes?.rows[0] ?? null;
    if (!classRow) return { classInfo: null, students: [] };

    return this.buildHomeroomRoster(classRow);
  }

  /**
   * @deprecated Dùng getHomeroomClassByGvcnId thay thế — method này dùng full_name string
   * matching không đáng tin cậy. Giữ lại để backward compat trong trường hợp cần.
   */
  async getHomeroomClassByGvcn(gvcnUsername) {
    const userRes = await query(
      `SELECT full_name FROM users WHERE username = $1`,
      [gvcnUsername]
    );
    const gvcnName = userRes?.rows[0]?.full_name ?? null;
    const classRes = await query(
      `SELECT * FROM school_classes WHERE gvcn_name = $1 LIMIT 1`,
      [gvcnName]
    );
    const classRow = classRes?.rows[0] ?? null;
    if (!classRow) return { classInfo: null, students: [] };
    return this.buildHomeroomRoster(classRow);
  }

  /**
   * Lấy hồ sơ thuộc lớp chưa bị xóa mềm và chuẩn hóa dữ liệu cho dashboard GVCN.
   * @param {Object} classRow - Bản ghi lớp chủ nhiệm đã được xác định.
   * @returns {Promise<{classInfo: Object, students: Array<Object>}>} Lớp và danh sách học sinh.
   * @throws {Error} Nếu kho hồ sơ không thể lấy danh sách lớp.
   */
  async buildHomeroomRoster(classRow) {
    const students = await this.studentRepo.findByClassName(classRow.class_name);
    return {
      classInfo: {
        id:         classRow.class_name,
        name:       classRow.class_name,
        gradeLevel: classRow.grade_level,
        gvcnName:   classRow.gvcn_name,
      },
      students: students.map((s) => ({
        id:           s.id,
        code:         s.student_code,
        name:         s.full_name,
        gender:       s.gender,
        gpa:          s.gpa != null ? parseFloat(s.gpa) : null,
        academicRank: s.academic_rank || '',
        conductRank:  s.conduct_rank || '',
        status:       s.status,
      })),
    };
  }

  /**
   * Điểm danh hôm nay của một lớp.
   * @param {string} className
   * @param {string} todayStr  — YYYY-MM-DD
   */
  async getTodayAttendance(className, todayStr) {
    const res = await query(
      `SELECT
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE status = 'PRESENT')          AS present,
         COUNT(*) FILTER (WHERE status = 'ABSENT_NO_PERMIT') AS absent_no_permit,
         COUNT(*) FILTER (WHERE status = 'ABSENT_WITH_PERMIT') AS absent_with_permit
       FROM attendances
       WHERE class_name = $1 AND att_date = $2`,
      [className, todayStr]
    );
    if (!res || !res.rows[0]) return null;
    const row = res.rows[0];
    return {
      total:           parseInt(row.total,            10),
      present:         parseInt(row.present,          10),
      absentNoPermit:  parseInt(row.absent_no_permit, 10),
      absentWithPermit:parseInt(row.absent_with_permit,10),
    };
  }

  /**
   * Đơn xin nghỉ chờ duyệt của một lớp.
   */
  async getPendingLeaveRequests(className) {
    const res = await query(
      `SELECT id, student_code, student_name, from_date, to_date, reason, status, created_at, attachment_url
       FROM leave_requests
       WHERE class_name = $1 AND status = 'PENDING'
       ORDER BY created_at DESC`,
      [className]
    );
    if (!res) return [];
    return res.rows.map((r) => ({
      id:          r.id,
      studentCode: r.student_code,
      studentName: r.student_name,
      fromDate:    r.from_date,
      toDate:      r.to_date,
      reason:      r.reason,
      attachmentUrl: r.attachment_url,
      status:      r.status.toLowerCase(),
      createdAt:   r.created_at,
    }));
  }

  /**
   * Phân bố hạnh kiểm của một lớp học theo chuẩn Thông tư 22 (Tốt, Khá, Đạt, Chưa đạt).
   */
  async getConductSummary(className) {
    // Tổng hợp hạnh kiểm trên cùng phạm vi hồ sơ chưa xóa như sĩ số.
    const res = await query(
      `SELECT COALESCE(conduct_rank, 'Tốt') AS rank, COUNT(*) AS cnt
       FROM students
       WHERE class_name = $1 AND deleted_at IS NULL
       GROUP BY COALESCE(conduct_rank, 'Tốt')`,
      [className]
    );
    if (!res) return [];
    return res.rows.map((r) => ({
      rank:  r.rank || 'Tốt',
      count: parseInt(r.cnt, 10),
    }));
  }
}

/** Tầng truy cập dữ liệu PostgreSQL. Cập nhật lưu điểm danh theo giao dịch, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: AttendanceRepository.js
 * Vai trò: Kho Dữ Liệu Điểm Danh Chuyên Cần (Attendance Data Access Repository)
 * UAT-06: Nâng cấp điểm danh 2 cấp theo tiết học
 *   - period 0 = GVCN điểm danh đầu giờ
 *   - period 1..10 = GVBM điểm danh theo tiết
 *   - UNIQUE (student_code, class_name, att_date, period) — 2 cấp không ghi đè nhau
 *   - Thêm: subject_name, recorded_by, late_minutes
 *   - Ghi điểm danh qua PostgreSQL, trả lỗi nếu giao dịch không được lưu.
 * ==============================================================================
 */

import { query, querySafe, withTransaction } from '../config/db.js';

/**
 * Truy cập bản ghi chuyên cần, phân biệt lượt đầu giờ và lượt theo tiết.
 */
export class AttendanceRepository {
  /**
   * Đếm buổi vắng theo ngày/buổi trong năm học hiện hành hoặc được chọn.
   * @param {Object} filter - Năm học, lớp và mã học sinh đã xác minh.
   * @returns {Promise<Object[]>} Học sinh vượt 45 buổi.
   */
  async findAnnualWarnings({ schoolYear, className, studentCode }) {
    const result = await querySafe(`WITH year_bounds AS (
      SELECT min(start_date)::text AS first_day, max(end_date)::text AS last_day
      FROM academic_terms WHERE school_year = COALESCE($1, (SELECT school_year FROM academic_terms WHERE is_current))
    )
    , records AS (
      -- Chuẩn hóa mã vắng của các phiên bản cũ trước khi gộp tiết thành buổi.
      SELECT student_code, att_date, period, status IN ('EXCUSED','UNEXCUSED','ABSENT',
        'ABSENT_PERMISSION','ABSENT_NO_PERMISSION','ABSENT_EXCUSED','ABSENT_UNEXCUSED') AS absent
      FROM attendances
    ), sessions AS (
      SELECT a.student_code, s.full_name, s.class_name, a.att_date, a.period > 5 AS afternoon
      FROM records a JOIN students s ON s.student_code = a.student_code AND s.deleted_at IS NULL
      CROSS JOIN year_bounds b WHERE a.att_date BETWEEN b.first_day AND b.last_day
        AND ($2::text IS NULL OR s.class_name=$2) AND ($3::text IS NULL OR a.student_code=$3)
      GROUP BY a.student_code, s.full_name, s.class_name, a.att_date, a.period > 5
      HAVING coalesce(bool_or(a.absent) FILTER (WHERE a.period=0),
        bool_and(a.absent))
    )
    SELECT student_code AS "studentCode", full_name AS "studentName", class_name AS "className",
      count(*)::int AS "absentSessions"
    FROM sessions GROUP BY student_code, full_name, class_name
    HAVING count(*) > 45 ORDER BY "absentSessions" DESC, student_code`,
    [schoolYear ?? null, className ?? null, studentCode ?? null]);
    return result?.rows ?? [];
  }

  /**
   * Kết hợp bộ lọc và danh sách lớp đã được cấp quyền.
   * @param {Object} filter - Lớp, ngày, tiết, học sinh và phạm vi tùy chọn.
   * @returns {Promise<Object[]>} Bản ghi khớp mọi điều kiện.
   */
  async findFiltered({ className, attDate, studentCode, period, classes }) {
    // Tham số hóa danh sách lớp. Một mảng rỗng sẽ loại mọi bản ghi.
    const values = [className ?? null, attDate ?? null, studentCode ?? null,
      period == null || period === '' ? null : Number(period), classes ?? null];
    const result = await query(
      `SELECT * FROM attendances
       WHERE ($1::text IS NULL OR class_name = $1) AND ($2::text IS NULL OR att_date = $2)
         AND ($3::text IS NULL OR student_code = $3) AND ($4::int IS NULL OR period = $4)
         AND ($5::text[] IS NULL OR class_name = ANY($5))
       ORDER BY att_date DESC, period, student_code`, values,
    );
    return result.rows;
  }

  async findAll() {
    const res = await query('SELECT * FROM attendances');
    return res.rows;
  }

  async findByStudentCode(studentCode) {
    const res = await query('SELECT * FROM attendances WHERE student_code = $1', [studentCode]);
    return res.rows;
  }

  /**
   * Lấy điểm danh theo lớp + ngày (tương thích ngược, không lọc period).
   */
  async findByClassNameAndDate(className, attDate) {
    const res = await query(
      'SELECT * FROM attendances WHERE class_name = $1 AND att_date = $2 ORDER BY period ASC, student_code ASC',
      [className, attDate]
    );
    return res.rows;
  }

  /**
   * Lấy điểm danh theo lớp + ngày + period cụ thể (UAT-06).
   * period=0: đầu giờ GVCN; period=1..10: tiết học GVBM.
   *
   * @param {string} className
   * @param {string} attDate - YYYY-MM-DD
   * @param {number} period  - 0..10
   * @returns {Promise<Array>}
   */
  async findByClassDatePeriod(className, attDate, period) {
    const res = await query(
      `SELECT * FROM attendances
       WHERE class_name = $1 AND att_date = $2 AND period = $3
       ORDER BY student_code ASC`,
      [className, attDate, Number(period)]
    );
    return res.rows;
  }

  /**
   * Tổng hợp điểm danh theo lớp trong khoảng ngày.
   * Chỉ tính period=0 (đầu giờ GVCN) để không đếm trùng nhiều tiết.
   */
  async getSummaryByClass(dateFrom, dateTo, className) {
    const conditions = [
      `a.att_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
      `a.period = 0`,   // chỉ tính điểm danh đầu giờ
    ];
    const params = [];

    if (dateFrom) { params.push(dateFrom); conditions.push(`a.att_date::date >= $${params.length}::date`); }
    if (dateTo)   { params.push(dateTo);   conditions.push(`a.att_date::date <= $${params.length}::date`); }
    if (className) { params.push(className); conditions.push(`a.class_name = $${params.length}`); }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    // Tính thêm số học sinh thực tế dưới ngưỡng 80% chuyên cần theo từng lớp (tránh đếm nhầm số lượt)
    const res = await querySafe(
      `WITH per_student AS (
         SELECT
           a.class_name,
           a.student_code,
           COUNT(*) AS st_total,
           COUNT(*) FILTER (WHERE a.status = 'PRESENT') AS st_present
         FROM attendances a
         ${whereClause}
         GROUP BY a.class_name, a.student_code
       ),
       below_counts AS (
         SELECT
           class_name,
           COUNT(*) FILTER (WHERE st_total > 0 AND (st_present::float / st_total) < 0.8) AS below_threshold_students
         FROM per_student
         GROUP BY class_name
       )
       SELECT
         a.class_name,
         sc.gvcn_name,
         COUNT(DISTINCT a.student_code)                        AS total_students,
         COUNT(*)                                              AS total_records,
         COUNT(*) FILTER (WHERE a.status = 'PRESENT')         AS present_count,
         COUNT(*) FILTER (WHERE a.status = 'LATE')            AS late_count,
         COALESCE(bc.below_threshold_students, 0)              AS below_threshold_students
       FROM attendances a
       LEFT JOIN school_classes sc ON sc.class_name = a.class_name
       LEFT JOIN below_counts bc ON bc.class_name = a.class_name
       ${whereClause}
       GROUP BY a.class_name, sc.gvcn_name, bc.below_threshold_students
       HAVING COUNT(*) > 0
       ORDER BY a.class_name ASC`,
      params
    );
    if (!res) return [];
    return res.rows;
  }

  async getDistinctClassNames() {
    const res = await querySafe(`SELECT DISTINCT class_name FROM attendances ORDER BY class_name ASC`);
    if (!res) return [];
    return res.rows.map(r => r.class_name);
  }

  /**
   * Upsert điểm danh theo UNIQUE key (student_code, class_name, att_date, period).
   * period=0: GVCN đầu giờ; period=1..10: GVBM theo tiết — không ghi đè nhau.
   * Lưu thêm: subject_name, recorded_by, late_minutes.
   *
   * @param {Object} att
   * @param {string}  att.studentCode
   * @param {string}  att.studentName
   * @param {string}  att.className
   * @param {string}  att.attDate       - YYYY-MM-DD
   * @param {number}  [att.period=0]    - 0=GVCN, 1..10=GVBM
   * @param {string}  [att.subjectName] - tên môn (khi period>0)
   * @param {string}  [att.recordedBy]  - username người điểm danh
   * @param {number}  [att.lateMinutes=0]
   * @param {string}  att.status        - PRESENT|LATE|ABSENT
   * @param {string}  [att.note]
   * @param {Function} [run=query] - Truy vấn trên cùng kết nối khi lưu cả lớp.
   * @returns {Promise<Object>}
   * @throws {Error} Khi PostgreSQL từ chối ghi bản ghi.
   */
  async upsert(att, run = query) {
    const period      = att.period      != null ? Number(att.period) : 0;
    const lateMinutes = att.lateMinutes != null ? Number(att.lateMinutes) : 0;
    const subjectName = att.subjectName || att.subject_name || null;
    const recordedBy  = att.recordedBy  || att.recorded_by  || null;

    // Tìm student_id nếu chưa có
    let studentId = att.studentId ?? null;
    if (!studentId && att.studentCode) {
      const stRes = await run('SELECT id FROM students WHERE student_code = $1 LIMIT 1', [att.studentCode]);
      studentId = stRes?.rows[0]?.id ?? null;
    }

    // ── PostgreSQL upsert với UNIQUE (student_code, class_name, att_date, period) ──
    const { rows } = await run(
      `INSERT INTO attendances
         (student_id, student_code, student_name, class_name, att_date,
          period, subject_name, recorded_by, late_minutes, status, note)
       VALUES ($1,$2::varchar,$3,$4::varchar,$5::varchar,$6,$7,$8,$9,
         CASE WHEN $10::varchar IN ('UNEXCUSED','ABSENT') AND EXISTS (
           SELECT 1 FROM leave_requests WHERE student_code=$2::varchar AND class_name=$4::varchar
             AND $5::varchar BETWEEN from_date AND to_date AND status='APPROVED'
         ) THEN 'EXCUSED' ELSE $10::varchar END,$11)
       ON CONFLICT (student_code, class_name, att_date, period)
       DO UPDATE SET
         status       = CASE WHEN attendances.status IN ('EXCUSED','ABSENT_PERMISSION','ABSENT_EXCUSED')
                             AND EXCLUDED.status IN ('ABSENT','UNEXCUSED')
                             THEN 'EXCUSED' ELSE EXCLUDED.status END,
         note         = EXCLUDED.note,
         student_name = EXCLUDED.student_name,
         subject_name = EXCLUDED.subject_name,
         recorded_by  = EXCLUDED.recorded_by,
         late_minutes = EXCLUDED.late_minutes
       RETURNING *`,
      [studentId, att.studentCode, att.studentName, att.className, att.attDate,
       period, subjectName, recordedBy, lateMinutes, att.status, att.note ?? null]
    );
    return rows[0];
  }

  /**
   * Lưu cả lớp trong một giao dịch, hoàn tác toàn bộ nếu một bản ghi thất bại.
   * @param {Object[]} records - Danh sách điểm danh đã chuẩn hóa.
   * @returns {Promise<Object[]>} Bản ghi đã được PostgreSQL xác nhận.
   * @throws {Error} Khi giao dịch bị hoàn tác.
   */
  async upsertAll(records) {
    return withTransaction(async (client) => {
      const run = client.query.bind(client);
      const saved = [];
      for (const record of records) saved.push(await this.upsert(record, run));
      return saved;
    });
  }

  /** Legacy save (giữ tương thích ngược) */
  async save(att) {
    if (att.id) {
      const res = await query(
        'UPDATE attendances SET status = $1, note = $2 WHERE id = $3 RETURNING *',
        [att.status, att.note, att.id]
      );
      return res.rows[0];
    }
    return this.upsert(att);
  }
}

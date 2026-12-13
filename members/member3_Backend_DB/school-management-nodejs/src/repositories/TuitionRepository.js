/** Kho học phí giữ kỳ do dịch vụ xác định khi lưu vào bộ nhớ.
 * Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/TuitionRepository.js
 * Vai trò: Kho Dữ Liệu Khoản Thu Học Phí (Tuition Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class & ánh xạ Domain Entity Tuition)
 * Mô tả:
 *   - Quản lý truy vấn SQL tham số hóa ($1, $2) trên bảng tuitions.
 *   - Ánh xạ dữ liệu bản ghi thành thực thể miền Tuition phục vụ nghiệp vụ cốt lõi.
 *   - Tích hợp kho dữ liệu In-Memory Fallback khi mất kết nối PostgreSQL.
 * ==============================================================================
 */

// Cập nhật 12/12/2026 (Codex): lọc theo hạn và lưu lượt gửi nhắc phí.
import { querySafe as query, query as queryStrict } from '../config/db.js';
import { Tuition } from '../entities/Tuition.js';

// Khoản thu cũ có thể lưu dấu gạch thay cho lớp trống. Lọc và hiển thị theo cùng một lớp.
const resolvedClass = "COALESCE(NULLIF(NULLIF(TRIM(t.class_name), ''), '—'), s.class_name)";

// Dữ liệu học phí mẫu dự phòng (In-Memory Fallback khi CSDL chưa khởi tạo học phí)
const inMemoryTuitions = [
  {
    id: 1,
    student_code: 'HS001',
    studentCode: 'HS001',
    student_name: 'Nguyễn Thị Ánh',
    studentName: 'Nguyễn Thị Ánh',
    class_name: '10A1',
    className: '10A1',
    semester: 'HK1',
    school_year: '2024-2025',
    amount_due: 1500000,
    amountDue: 1500000,
    amount_paid: 0,
    amountPaid: 0,
    status: 'UNPAID',
    receipt_no: null
  },
  {
    id: 2,
    student_code: 'HS001',
    studentCode: 'HS001',
    student_name: 'Nguyễn Thị Ánh',
    studentName: 'Nguyễn Thị Ánh',
    class_name: '10A1',
    className: '10A1',
    semester: 'HK1',
    school_year: '2024-2025',
    amount_due: 800000,
    amountDue: 800000,
    amount_paid: 0,
    amountPaid: 0,
    status: 'UNPAID',
    receipt_no: null
  },
  {
    id: 3,
    student_code: 'HS002',
    studentCode: 'HS002',
    student_name: 'Trần Văn Bảo',
    studentName: 'Trần Văn Bảo',
    class_name: '10A1',
    className: '10A1',
    semester: 'HK1',
    school_year: '2024-2025',
    amount_due: 1500000,
    amountDue: 1500000,
    amount_paid: 0,
    amountPaid: 0,
    status: 'UNPAID',
    receipt_no: null
  }
];

/**
 * Lớp TuitionRepository - Quản lý lưu trữ và truy xuất các khoản thu học phí
 */
export class TuitionRepository {
  /**
   * Lấy toàn bộ danh sách các khoản thu học phí trong hệ thống (kèm full_name từ bảng students)
   * @async
   * @returns {Promise<Array<Tuition>>}
   */
  async findAll() {
    const res = await query(
      `SELECT t.*,
              COALESCE(NULLIF(TRIM(s.full_name), ''), NULLIF(TRIM(t.student_name), '')) AS full_name,
              ${resolvedClass} AS resolved_class_name
       FROM tuitions t
       LEFT JOIN students s ON s.student_code = t.student_code
       ORDER BY t.id ASC`
    );
    if (res && res.rows && res.rows.length > 0) {
      return res.rows.map((r) => new Tuition(r));
    }
    return inMemoryTuitions.map((r) => new Tuition(r));
  }

  /**
   * Truy vấn danh sách khoản thu học phí có phân trang Server-side (LIMIT / OFFSET),
   * tìm kiếm toàn cục trên CSDL theo tên học sinh (full_name / student_name) hoặc mã học sinh (student_code),
   * đồng thời tính tổng hợp KPI (Tổng thu, Đã thu, Còn nợ, Tỷ lệ) trên toàn tập kết quả lọc.
   *
   * @async
   * @param {Object} [opts={}] - Tham số phân trang và bộ lọc tìm kiếm
   * @param {number} [opts.page=1] - Trang hiện tại (bắt đầu từ 1)
   * @param {number} [opts.limit=20] - Số khoản thu mỗi trang (limit = 0 để lấy toàn bộ phục vụ Xuất Excel)
   * @param {string} [opts.search=''] - Từ khóa tìm theo họ tên (students.full_name / tuitions.student_name) hoặc mã HS
   * @param {string} [opts.className=''] - Lọc theo lớp học ('' hoặc 'all' = tất cả lớp)
   * @param {string} [opts.status=''] - Lọc theo trạng thái ('paid' | 'unpaid' | 'partial' | '' = tất cả)
   * @param {string} [opts.studentCode=''] - Giới hạn cứng theo mã học sinh (dùng cho phân quyền BOLA của PH/HS)
   * @returns {Promise<{
   *   data: Array<Tuition>,
   *   total: number,
   *   page: number,
   *   limit: number,
   *   totalPages: number,
   *   summary: { totalDue: number, totalPaid: number, totalDebt: number, rate: number, paidCount: number, unpaidCount: number },
   *   classes: Array<string>
   * }>}
   */
  async findPaginated({ page = 1, limit = 20, search = '', className = '', status = '', studentCode = '' } = {}) {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = limit !== undefined && limit !== null ? Math.max(0, parseInt(limit, 10) || 0) : 20;

    // ── 1. Xây dựng mệnh đề WHERE động bằng tham số hóa ($1, $2, ...) chống SQL Injection ──
    const params = [];
    const conditions = [];

    // Giới hạn cứng theo mã học sinh khi người gọi là Phụ huynh / Học sinh
    if (studentCode && String(studentCode).trim()) {
      params.push(String(studentCode).trim().toUpperCase());
      conditions.push(`UPPER(t.student_code) = $${params.length}`);
    }

    // Lọc theo tên lớp học (đối chiếu cả cột class_name trên tuitions và hồ sơ gốc students)
    if (className && className !== 'all' && String(className).trim()) {
      params.push(String(className).trim());
      conditions.push(`LOWER(COALESCE(${resolvedClass}, '')) = LOWER($${params.length})`);
    }

    // Dùng ngày Việt Nam để lọc trước phân trang và tổng hợp KPI đúng kết quả.
    const normalizedStatus = String(status || '').trim().toLowerCase();
    const isPaidSql = `((t.due_date IS NULL AND UPPER(COALESCE(t.status, '')) = 'PAID')
      OR (COALESCE(t.amount_due, 0) > 0 AND COALESCE(t.amount_paid, 0) >= t.amount_due))`;
    const isOverdueSql = `(NOT ${isPaidSql} AND t.due_date IS NOT NULL
      AND t.due_date <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)`;
    const filters = {
      paid: isPaidSql,
      unpaid: `(NOT ${isPaidSql} AND NOT ${isOverdueSql} AND COALESCE(t.amount_paid, 0) <= 0)`,
      partial: `(NOT ${isPaidSql} AND NOT ${isOverdueSql} AND COALESCE(t.amount_paid, 0) > 0)`,
      overdue: isOverdueSql,
    };
    if (Object.hasOwn(filters, normalizedStatus)) conditions.push(filters[normalizedStatus]);

    // Tìm kiếm toàn cục trong DB theo Họ tên học sinh (full_name trong students hoặc student_name trong tuitions) hoặc Mã HS
    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      const p = params.length;
      conditions.push(`(COALESCE(s.full_name, '') ILIKE $${p} OR COALESCE(t.student_name, '') ILIKE $${p} OR t.student_code ILIKE $${p})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // ── 2. Truy vấn thống kê tổng số bản ghi & 4 chỉ số KPI trên toàn bộ tập kết quả thỏa điều kiện ──
    const summarySql = `
      SELECT
        COUNT(*)::INT AS total,
        COALESCE(SUM(t.amount_due), 0) AS total_due,
        COALESCE(SUM(t.amount_paid), 0) AS total_paid,
        COUNT(*) FILTER (WHERE ${isPaidSql})::INT AS paid_count,
        COUNT(*) FILTER (WHERE NOT ${isPaidSql})::INT AS unpaid_count
      FROM tuitions t
      LEFT JOIN students s ON s.student_code = t.student_code
      ${whereClause}
    `;
    const summaryRes = await query(summarySql, params);

    if (summaryRes && summaryRes.rows && summaryRes.rows[0]) {
      const agg = summaryRes.rows[0];
      const total = parseInt(agg.total, 10) || 0;
      const totalDue = parseFloat(agg.total_due) || 0;
      const totalPaid = parseFloat(agg.total_paid) || 0;
      const totalDebt = Math.max(0, totalDue - totalPaid);
      const rate = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;

      // Truy vấn dữ liệu trang hiện tại với LEFT JOIN lấy full_name từ bảng students
      let dataSql = `
        SELECT
          t.*,
          COALESCE(NULLIF(TRIM(s.full_name), ''), NULLIF(TRIM(t.student_name), '')) AS full_name,
          ${resolvedClass} AS resolved_class_name
        FROM tuitions t
        LEFT JOIN students s ON s.student_code = t.student_code
        ${whereClause}
        ORDER BY t.id DESC
      `;
      const dataParams = [...params];
      if (safeLimit > 0) {
        dataParams.push(safeLimit);
        dataSql += ` LIMIT $${dataParams.length}`;
        dataParams.push((safePage - 1) * safeLimit);
        dataSql += ` OFFSET $${dataParams.length}`;
      }

      // Lấy danh sách tất cả các lớp hiện có khoản thu để hiển thị đầy đủ trên dropdown lọc Lớp
      const classesRes = await query(`
        SELECT DISTINCT ${resolvedClass} AS class_name
        FROM tuitions t
        LEFT JOIN students s ON s.student_code = t.student_code
        WHERE ${resolvedClass} IS NOT NULL
        ORDER BY class_name ASC
      `);

      const dataRes = await query(dataSql, dataParams);
      if (dataRes && dataRes.rows) {
        const totalPages = safeLimit > 0 ? Math.max(1, Math.ceil(total / safeLimit)) : 1;
        const classes = classesRes?.rows
          ? classesRes.rows.map((r) => r.class_name).filter(Boolean)
          : [];

        return {
          data: dataRes.rows.map((r) => new Tuition(r)),
          total,
          page: safePage,
          limit: safeLimit,
          totalPages,
          summary: {
            totalDue,
            totalPaid,
            totalDebt,
            rate,
            paidCount: parseInt(agg.paid_count, 10) || 0,
            unpaidCount: parseInt(agg.unpaid_count, 10) || 0,
          },
          classes,
        };
      }
    }

    // ── 3. In-Memory Fallback khi mất kết nối PostgreSQL ──
    const allClasses = [
      ...new Set(inMemoryTuitions.map((t) => t.class_name || t.className).filter(Boolean)),
    ].sort();

    let filtered = [...inMemoryTuitions];
    if (studentCode && String(studentCode).trim()) {
      const codeUpper = String(studentCode).trim().toUpperCase();
      filtered = filtered.filter((t) => String(t.student_code || t.studentCode || '').toUpperCase() === codeUpper);
    }
    if (className && className !== 'all' && String(className).trim()) {
      const clsLower = String(className).trim().toLowerCase();
      filtered = filtered.filter((t) => String(t.class_name || t.className || '').toLowerCase() === clsLower);
    }
    if (Object.hasOwn(filters, normalizedStatus)) {
      filtered = filtered.filter((row) => new Tuition(row).status.toLowerCase() === normalizedStatus);
    }

    filtered.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));

    const total = filtered.length;
    const totalDue = filtered.reduce((sum, r) => sum + (parseFloat(r.amount_due ?? r.amountDue ?? 0) || 0), 0);
    const totalPaid = filtered.reduce((sum, r) => sum + (parseFloat(r.amount_paid ?? r.amountPaid ?? 0) || 0), 0);
    const totalDebt = Math.max(0, totalDue - totalPaid);
    const rate = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;
    const paidCount = filtered.filter((r) => {
      const due = parseFloat(r.amount_due ?? r.amountDue ?? 0);
      const paid = parseFloat(r.amount_paid ?? r.amountPaid ?? 0);
      return String(r.status || '').toUpperCase() === 'PAID' || (due > 0 && paid >= due);
    }).length;
    const unpaidCount = total - paidCount;

    const totalPages = safeLimit > 0 ? Math.max(1, Math.ceil(total / safeLimit)) : 1;
    const sliced = safeLimit > 0
      ? filtered.slice((safePage - 1) * safeLimit, safePage * safeLimit)
      : filtered;

    return {
      data: sliced.map((r) => new Tuition(r)),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages,
      summary: { totalDue, totalPaid, totalDebt, rate, paidCount, unpaidCount },
      classes: allClasses,
    };
  }

  /**
   * Tìm khoản thu học phí theo khóa chính ID và trả về thực thể miền Tuition
   * @async
   * @param {number|string} id - ID khoản thu học phí
   * @returns {Promise<Tuition|null>}
   */
  async findById(id) {
    const res = await query('SELECT * FROM tuitions WHERE id = $1', [id]);
    if (res && res.rows && res.rows[0]) {
      return new Tuition(res.rows[0]);
    }
    const found = inMemoryTuitions.find((t) => String(t.id) === String(id));
    return found ? new Tuition(found) : null;
  }

  /**
   * Lấy danh sách khoản thu học phí theo mã học sinh
   * @async
   * @param {string} studentCode - Mã định danh học sinh (ví dụ: 'HS001')
   * @returns {Promise<Array<Tuition>>}
   */
  async findByStudentCode(studentCode) {
    const res = await query(
      `SELECT t.*,
              COALESCE(NULLIF(TRIM(s.full_name), ''), NULLIF(TRIM(t.student_name), '')) AS full_name,
              ${resolvedClass} AS resolved_class_name
       FROM tuitions t
       LEFT JOIN students s ON s.student_code = t.student_code
       WHERE t.student_code = $1
       ORDER BY t.id ASC`,
      [studentCode]
    );
    if (res && res.rows && res.rows.length > 0) {
      return res.rows.map((r) => new Tuition(r));
    }
    return inMemoryTuitions
      .filter((t) => (t.student_code || t.studentCode) === studentCode)
      .map((r) => new Tuition(r));
  }

  /**
   * Lấy danh sách khoản thu học phí theo tên lớp học
   * @async
   * @param {string} className - Tên lớp (ví dụ: '10A1')
   * @returns {Promise<Array<Tuition>>}
   */
  async findByClassName(className) {
    const res = await query(
      `SELECT t.*,
              COALESCE(NULLIF(TRIM(s.full_name), ''), NULLIF(TRIM(t.student_name), '')) AS full_name,
              ${resolvedClass} AS resolved_class_name
       FROM tuitions t
       LEFT JOIN students s ON s.student_code = t.student_code
       WHERE ${resolvedClass} = $1
       ORDER BY t.id ASC`,
      [className]
    );
    if (res && res.rows && res.rows.length > 0) {
      return res.rows.map((r) => new Tuition(r));
    }
    return inMemoryTuitions
      .filter((t) => (t.class_name || t.className) === className)
      .map((r) => new Tuition(r));
  }

  /**
   * Lưu hoặc cập nhật khoản thu học phí (hỗ trợ client của giao dịch UnitOfWork)
   * @async
   * @param {Tuition|Object} t - Thực thể hoặc dữ liệu khoản thu học phí
   * @param {Object|null} [client=null] - Kết nối giao dịch PostgreSQL từ UnitOfWork
   * @returns {Promise<Tuition>}
   */
  async save(t, client = null) {
    if (t.id) {
      const sql = `UPDATE tuitions SET amount_paid = $1, status = $2, receipt_no = $3 WHERE id = $4 RETURNING *`;
      const params = [t.amountPaid, t.status, t.receiptNo, t.id];
      if (client) {
        const res = await client.query(sql, params);
        if (res && res.rows && res.rows[0]) return new Tuition(res.rows[0]);
      } else {
        const res = await query(sql, params);
        if (res && res.rows && res.rows[0]) return new Tuition(res.rows[0]);
      }

      // Cập nhật In-Memory Fallback khi DB offline
      const found = inMemoryTuitions.find((item) => String(item.id) === String(t.id));
      if (found) {
        found.amount_paid = t.amountPaid;
        found.amountPaid = t.amountPaid;
        found.status = t.status;
        found.receipt_no = t.receiptNo;
        found.receiptNo = t.receiptNo;
        return new Tuition(found);
      }
      return t instanceof Tuition ? t : new Tuition(t);
    } else {
      const sql = `INSERT INTO tuitions (student_code, student_name, class_name, semester, school_year, item_name, amount_due, amount_paid, status, receipt_no, due_date)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`;
      const params = [
        t.studentCode,
        t.studentName,
        t.className,
        t.semester,
        t.schoolYear,
        t.itemName || t.item_name || null,
        t.amountDue,
        t.amountPaid || 0,
        t.status || 'UNPAID',
        t.receiptNo,
        t.dueDate ?? null,
      ];
      if (client) {
        const res = await client.query(sql, params);
        if (res && res.rows && res.rows[0]) return new Tuition(res.rows[0]);
      } else {
        const res = await (t.dueDate ? queryStrict : query)(sql, params);
        if (res && res.rows && res.rows[0]) return new Tuition(res.rows[0]);
      }

      // Khởi tạo bản ghi mới trong In-Memory Fallback khi DB offline (chuẩn hóa cả snake_case và camelCase)
      const newId = inMemoryTuitions.length > 0
        ? Math.max(...inMemoryTuitions.map((item) => Number(item.id) || 0)) + 1
        : 1;
      const newRec = {
        id: newId,
        student_code: t.studentCode,
        studentCode: t.studentCode,
        student_name: t.studentName,
        studentName: t.studentName,
        class_name: t.className,
        className: t.className,
        semester: t.semester,
        school_year: t.schoolYear,
        schoolYear: t.schoolYear,
        item_name: t.itemName || t.item_name || null,
        itemName: t.itemName || t.item_name || null,
        amount_due: Number(t.amountDue) || 0,
        amountDue: Number(t.amountDue) || 0,
        amount_paid: Number(t.amountPaid) || 0,
        amountPaid: Number(t.amountPaid) || 0,
        status: t.status || 'UNPAID',
        due_date: t.dueDate ?? null,
        receipt_no: t.receiptNo || null,
        receiptNo: t.receiptNo || null,
      };
      inMemoryTuitions.push(newRec);
      return new Tuition(newRec);
    }
  }

  /**
   * Cập nhật đầy đủ thông tin khoản thu học phí (dành cho BGH/Kế toán chỉnh sửa khoản thu)
   * @async
   * @param {number|string} id - ID khoản thu học phí cần cập nhật
   * @param {Object} fields - Tập trường dữ liệu cần cập nhật
   * @returns {Promise<Tuition|null>} Thực thể Tuition sau khi cập nhật hoặc null nếu không tìm thấy
   */
  async updateDetails(id, fields) {
    // Câu truy vấn SQL tham số hóa ($1..$12) cập nhật thông tin khoản thu
    const sql = `UPDATE tuitions
                 SET student_code = $1,
                     student_name = $2,
                     class_name   = $3,
                     semester     = $4,
                     school_year  = $5,
                     item_name    = $6,
                     amount_due   = $7,
                     amount_paid  = $8,
                     status       = $9,
                     receipt_no   = $10,
                     due_date     = $11
                 WHERE id = $12
                 RETURNING *`;
    const params = [
      fields.studentCode,
      fields.studentName,
      fields.className,
      fields.semester,
      fields.schoolYear,
      fields.itemName,
      fields.amountDue,
      fields.amountPaid,
      fields.status,
      fields.receiptNo,
      fields.dueDate ?? null,
      id,
    ];

    const res = await (fields.dueDate ? queryStrict : query)(sql, params);
    if (res && res.rows) return res.rows[0] ? new Tuition(res.rows[0]) : null;

    // Cập nhật trên In-Memory Fallback khi DB không khả dụng
    const found = inMemoryTuitions.find((item) => String(item.id) === String(id));
    if (!found) return null;

    Object.assign(found, {
      student_code: fields.studentCode,
      studentCode: fields.studentCode,
      student_name: fields.studentName,
      studentName: fields.studentName,
      class_name: fields.className,
      className: fields.className,
      semester: fields.semester,
      school_year: fields.schoolYear,
      schoolYear: fields.schoolYear,
      item_name: fields.itemName,
      itemName: fields.itemName,
      amount_due: fields.amountDue,
      amountDue: fields.amountDue,
      amount_paid: fields.amountPaid,
      amountPaid: fields.amountPaid,
      status: fields.status,
      due_date: fields.dueDate ?? null,
      receipt_no: fields.receiptNo,
      receiptNo: fields.receiptNo,
    });
    return new Tuition(found);
  }

  /**
   * Xóa khoản thu học phí theo khóa chính ID
   * @async
   * @param {number|string} id - ID khoản thu học phí cần xóa
   * @returns {Promise<boolean>} true nếu xóa thành công, false nếu không tồn tại
   */
  async deleteById(id) {
    // Câu truy vấn SQL tham số hóa ($1) xóa bản ghi khỏi bảng tuitions
    const res = await query('DELETE FROM tuitions WHERE id = $1 RETURNING id', [id]);
    if (res && res.rows && res.rows.length > 0) {
      return true;
    }

    // Xóa trên In-Memory Fallback khi DB offline
    const idx = inMemoryTuitions.findIndex((item) => String(item.id) === String(id));
    if (idx !== -1) {
      inMemoryTuitions.splice(idx, 1);
      return true;
    }
    return false;
  }
  /**
   * Lấy các khoản còn nợ đến hạn trong đúng ba ngày sau ngày gửi.
   * @param {string} day - Ngày quy chiếu theo giờ Việt Nam.
   * @param {number|null} [parentId=null] - Giới hạn vào một phụ huynh khi kiểm tra lại trước gửi.
   * @returns {Promise<Array<Object>>} Khoản thu và tài khoản phụ huynh đang hoạt động.
   * @throws {Error} Nếu không thể đọc dữ liệu PostgreSQL.
   */
  async findDueReminders(day, parentId = null) {
    const { rows } = await queryStrict(
      `SELECT u.id AS parent_id, trim(u.email) AS email, u.full_name AS parent_name,
              t.id, t.item_name, s.full_name AS student_name, t.student_code,
              t.due_date::text AS due_date, t.amount_due - COALESCE(t.amount_paid, 0) AS outstanding
       FROM tuitions t JOIN students s ON s.student_code = t.student_code AND s.deleted_at IS NULL
       JOIN parent_students ps ON ps.student_code = t.student_code AND ps.deleted_at IS NULL AND ps.can_view_records
       JOIN users u ON u.id = ps.parent_user_id
       WHERE ($2::int IS NULL OR u.id = $2) AND u.role = 'PH' AND u.is_active = TRUE
         AND trim(u.email) ~ '^[^[:space:]@,;]+@[^[:space:]@,;]+$'
         AND t.due_date > $1::date AND t.due_date <= $1::date + 3
         AND COALESCE(t.amount_paid, 0) < t.amount_due
       ORDER BY u.id, t.due_date, t.id`, [day, parentId],
    );
    return rows;
  }

  /**
   * Giữ một lượt gửi cho mỗi tài khoản/ngày trước khi gọi SMTP.
   * @param {number} parentId - Tài khoản phụ huynh.
   * @param {string} day - Ngày gửi tại Việt Nam.
   * @returns {Promise<boolean>} Tiến trình này giữ được lượt gửi.
   */
  async claimReminder(parentId, day) {
    const result = await queryStrict(
      `INSERT INTO tuition_reminder_deliveries (parent_user_id, reminder_date)
       VALUES ($1,$2::date) ON CONFLICT DO NOTHING RETURNING parent_user_id`, [parentId, day],
    );
    return result.rowCount === 1;
  }

  /**
   * Ghi kết quả của lượt gửi đã giữ để theo dõi khi SMTP có lỗi.
   * @param {number} parentId - Tài khoản phụ huynh.
   * @param {string} day - Ngày gửi tại Việt Nam.
   * @param {string} status - SENT, FAILED hoặc SKIPPED.
   * @returns {Promise<void>}
   */
  async finishReminder(parentId, day, status) {
    await queryStrict(
      `UPDATE tuition_reminder_deliveries SET status = $3, updated_at = NOW()
       WHERE parent_user_id = $1 AND reminder_date = $2::date`, [parentId, day, status],
    );
  }

}

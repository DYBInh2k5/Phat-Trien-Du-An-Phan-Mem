/** Tầng truy cập dữ liệu PostgreSQL. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/StudentRepository.js
 * Vai trò: Kho Lưu Trữ Dữ Liệu Học Sinh (Student Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Mô tả:
 *   - Thực thi các câu lệnh SQL CRUD tác động lên bảng 'students' trong cơ sở dữ liệu PostgreSQL.
 *   - Sử dụng kỹ thuật truy vấn tham số hóa ($1, $2, ...) phòng chống triệt để SQL Injection.
 *   - Tích hợp kho nhớ tạm thời (In-Memory Fallback) khi chưa kết nối được CSDL Docker.
 *   - Hỗ trợ tra cứu theo Mã số học sinh (student_code), ID và Tên lớp (class_name).
 * ==============================================================================
 */

import { querySafe as query } from '../config/db.js';

/**
 * Kho dữ liệu bộ nhớ dự phòng (In-Memory Store).
 * Đảm bảo hệ thống vẫn chạy thử nghiệm bình thường ngay cả khi chưa khởi động Docker PostgreSQL.
 */
let memStudents = [
  { id: 1, student_code: 'HS001', studentCode: 'HS001', full_name: 'Nguyễn Thị Ánh', fullName: 'Nguyễn Thị Ánh', gender: 'Nữ', dob: '2008-05-12', class_name: '10A1', className: '10A1', parent_name: 'Nguyễn Thị Hương', parentName: 'Nguyễn Thị Hương', parent_phone: '0901234567', parentPhone: '0901234567', gpa: 8.7, academic_rank: 'Giỏi', academicRank: 'Giỏi', conduct_rank: 'Tốt', conductRank: 'Tốt', status: 'ACTIVE', deleted_at: null, version: 1, avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80' },
  { id: 2, student_code: 'HS002', studentCode: 'HS002', full_name: 'Trần Văn Bảo', fullName: 'Trần Văn Bảo', gender: 'Nam', dob: '2008-03-22', class_name: '10A1', className: '10A1', parent_name: 'Trần Văn Hùng', parentName: 'Trần Văn Hùng', parent_phone: '0907654321', parentPhone: '0907654321', gpa: 6.8, academic_rank: 'Khá', academicRank: 'Khá', conduct_rank: 'Tốt', conductRank: 'Tốt', status: 'ACTIVE', deleted_at: null, version: 1, avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=256&q=80' },
  { id: 3, student_code: 'HS003', studentCode: 'HS003', full_name: 'Lê Thị Cẩm', fullName: 'Lê Thị Cẩm', gender: 'Nữ', dob: '2008-11-10', class_name: '10A1', className: '10A1', parent_name: 'Lê Văn Tâm', parentName: 'Lê Văn Tâm', parent_phone: '0912345678', parentPhone: '0912345678', gpa: 4.5, academic_rank: 'Yếu', academicRank: 'Yếu', conduct_rank: 'Khá', conductRank: 'Khá', status: 'ACTIVE', deleted_at: null, version: 1, avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=256&q=80' },
  { id: 4, student_code: 'HS004', studentCode: 'HS004', full_name: 'Phạm Hữu Dũng', fullName: 'Phạm Hữu Dũng', gender: 'Nam', dob: '2008-01-15', class_name: '10A1', className: '10A1', parent_name: 'Phạm Thị Lan', parentName: 'Phạm Thị Lan', parent_phone: '0922334455', parentPhone: '0922334455', gpa: 8.5, academic_rank: 'Giỏi', academicRank: 'Giỏi', conduct_rank: 'Tốt', conductRank: 'Tốt', status: 'ACTIVE', deleted_at: null, version: 1, avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80' },
  { id: 5, student_code: 'HS005', studentCode: 'HS005', full_name: 'Đặng Thị Giang', fullName: 'Đặng Thị Giang', gender: 'Nữ', dob: '2008-07-08', class_name: '10A2', className: '10A2', parent_name: 'Đặng Văn Nam', parentName: 'Đặng Văn Nam', parent_phone: '0933445566', parentPhone: '0933445566', gpa: 7.2, academic_rank: 'Khá', academicRank: 'Khá', conduct_rank: 'Tốt', conductRank: 'Tốt', status: 'ACTIVE', deleted_at: null, version: 1, avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=256&q=80' }
];

/**
 * Chuẩn hóa mã trạng thái học tập của học sinh về chữ IN HOA thống nhất trong CSDL ('ACTIVE' | 'INACTIVE').
 * Nhận diện linh hoạt cả giá trị từ form Frontend ('active'/'inactive') lẫn file Excel ('DangHoc'/'NghiHoc').
 * @param {string|undefined|null} rawStatus - Giá trị trạng thái đầu vào
 * @returns {'ACTIVE'|'INACTIVE'} Trạng thái chuẩn lưu CSDL
 */
export function normalizeStudentStatus(rawStatus) {
  const s = String(rawStatus ?? '').trim().toLowerCase();
  if (s === 'inactive' || s === 'nghihoc' || s === 'nghi_hoc' || s === 'nghỉ học') {
    return 'INACTIVE';
  }
  return 'ACTIVE';
}

/**
 * Lớp StudentRepository - Thao tác dữ liệu bảng học sinh
 */
export class StudentRepository {
  /**
   * Lấy toàn bộ danh sách học sinh có trong hệ thống
   * @async
   * @returns {Promise<Array<Object>>} Mảng các bản ghi học sinh
   */
  async findAll() {
    // PBI-36: Chỉ lấy các học sinh chưa bị xóa mềm (deleted_at IS NULL)
    const res = await query('SELECT * FROM students WHERE deleted_at IS NULL ORDER BY id ASC');
    if (res && res.rows) return res.rows;
    return memStudents.filter(s => !s.deleted_at);
  }

  /**
   * Lấy danh sách học sinh có phân trang và tìm kiếm server-side.
   * Tương thích ngược: nếu không truyền page/limit → trả toàn bộ dưới dạng { data, total, page:1, totalPages:1 }.
   *
   * @async
   * @param {Object} opts - Tùy chọn phân trang và lọc
   * @param {number}  [opts.page=1]      - Trang hiện tại (bắt đầu từ 1)
   * @param {number}  [opts.limit=0]     - Số bản ghi mỗi trang (0 = không phân trang)
   * @param {string}  [opts.search='']   - Từ khóa tìm kiếm theo tên hoặc mã học sinh
   * @param {string}  [opts.className=''] - Lọc theo lớp ('' = tất cả)
   * @param {string}  [opts.status='']   - Lọc theo trạng thái ACTIVE/INACTIVE ('' = tất cả)
   * @returns {Promise<{ data: Array, total: number, page: number, totalPages: number }>}
   */
  async findPaginated({ page = 1, limit = 0, search = '', className = '', status = '', allowedClasses } = {}) {
    // ── Thử truy vấn PostgreSQL ──────────────────────────────────────────────
    const params = [];
    // PBI-36: Luôn loại trừ các bản ghi đã xóa mềm
    const conditions = ['deleted_at IS NULL'];

    if (allowedClasses) {
      params.push(allowedClasses);
      conditions.push(`class_name = ANY($${params.length}::text[])`);
    }
    // Điều kiện lọc theo lớp
    if (className) {
      params.push(className);
      conditions.push(`class_name = $${params.length}`);
    }
    // Điều kiện lọc theo trạng thái (dùng UPPER để khớp an toàn cả dữ liệu cũ chữ thường lẫn chuẩn IN HOA)
    if (status) {
      params.push(normalizeStudentStatus(status));
      conditions.push(`UPPER(COALESCE(status, 'ACTIVE')) = $${params.length}`);
    }
    // Điều kiện tìm kiếm full-text (họ tên ILIKE hoặc mã HS ILIKE)
    if (search) {
      params.push(`%${search}%`);
      const p = params.length;
      conditions.push(`(full_name ILIKE $${p} OR student_code ILIKE $${p})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Đếm tổng số bản ghi thỏa điều kiện
    const countRes = await query(
      `SELECT COUNT(*) AS total FROM students ${whereClause}`,
      params
    );

    if (countRes && countRes.rows) {
      const total = parseInt(countRes.rows[0].total, 10);

      // Xây câu lệnh lấy dữ liệu với LIMIT / OFFSET
      let dataQuery = `SELECT * FROM students ${whereClause} ORDER BY full_name ASC`;
      const dataParams = [...params];
      if (limit > 0) {
        dataParams.push(limit);
        dataQuery += ` LIMIT $${dataParams.length}`;
        dataParams.push((page - 1) * limit);
        dataQuery += ` OFFSET $${dataParams.length}`;
      }

      const dataRes = await query(dataQuery, dataParams);
      if (dataRes && dataRes.rows) {
        const totalPages = limit > 0 ? Math.ceil(total / limit) : 1;
        return { data: dataRes.rows, total, page, totalPages };
      }
    }

    // ── Fallback in-memory khi DB chưa sẵn sàng ─────────────────────────────
    let filtered = memStudents.filter(s => !s.deleted_at);
    if (allowedClasses) filtered = filtered.filter(s => allowedClasses.includes(s.class_name ?? s.className));
    if (className) filtered = filtered.filter(s => s.class_name === className || s.className === className);
    if (status)    filtered = filtered.filter(s => normalizeStudentStatus(s.status) === normalizeStudentStatus(status));
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(s =>
        (s.full_name  || s.fullName  || '').toLowerCase().includes(q) ||
        (s.student_code || s.studentCode || '').toLowerCase().includes(q)
      );
    }
    // Sắp xếp theo họ tên
    filtered.sort((a, b) => (a.full_name || a.fullName || '').localeCompare(b.full_name || b.fullName || '', 'vi'));

    const total = filtered.length;
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 1;
    const data = limit > 0 ? filtered.slice((page - 1) * limit, page * limit) : filtered;
    return { data, total, page, totalPages };
  }

  /**
   * Tìm kiếm thông tin học sinh theo khóa chính ID
   * @async
   * @param {number|string} id - Khóa chính học sinh
   * @returns {Promise<Object|null>} Bản ghi học sinh hoặc null nếu không thấy
   */
  /**
   * Tìm học sinh theo ID số nguyên hoặc student_code (mã HS dạng "HS001").
   * Frontend truyền student.id = student_code, nên cần hỗ trợ cả hai dạng.
   * @param {number|string} id - Số nguyên id hoặc chuỗi student_code
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    const isNumeric = /^\d+$/.test(String(id));
    if (isNumeric) {
      const res = await query('SELECT * FROM students WHERE id = $1 AND deleted_at IS NULL', [id]);
      if (res && res.rows) return res.rows[0] || null;
      return memStudents.find(s => s.id === parseInt(id, 10) && !s.deleted_at) || null;
    } else {
      const res = await query('SELECT * FROM students WHERE student_code = $1 AND deleted_at IS NULL', [id]);
      if (res && res.rows) return res.rows[0] || null;
      return memStudents.find(s => (s.student_code === id || s.studentCode === id) && !s.deleted_at) || null;
    }
  }

  /**
   * Tìm kiếm thông tin học sinh theo Mã số định danh (student_code)
   * @async
   * @param {string} studentCode - Mã học sinh (ví dụ: 'HS001')
   * @returns {Promise<Object|null>} Bản ghi học sinh hoặc null
   */
  async findByStudentCode(studentCode) {
    const res = await query('SELECT * FROM students WHERE student_code = $1 AND deleted_at IS NULL', [studentCode]);
    if (res && res.rows) return res.rows[0] || null;
    return memStudents.find(s => (s.student_code === studentCode || s.studentCode === studentCode) && !s.deleted_at) || null;
  }

  /**
   * Tra hồ sơ học sinh theo họ tên của tài khoản trong CSDL.
   * @param {number} userId ID tài khoản đã xác thực.
   * @returns {Promise<object|null>} Hồ sơ phù hợp hoặc null nếu không tra được.
   */
  async findByAccountFullName(userId) {
    // Ưu tiên mã hồ sơ chính thức. Với dữ liệu cũ chỉ nhận họ tên khớp duy nhất.
    const result = await query(
      `WITH candidates AS (
        SELECT s.* FROM students s JOIN users u ON u.id=$1 AND u.role='HS'
        WHERE s.deleted_at IS NULL AND
         (s.student_code = u.student_profile_code OR
           (u.student_profile_code IS NULL AND lower(s.full_name)=lower(u.full_name) AND u.full_name<>''))
       ) SELECT * FROM candidates WHERE (SELECT count(*) FROM candidates)=1`,
      [userId]
    );
    return result?.rows?.[0] ?? null;
  }

  /**
   * Tìm kiếm học sinh theo họ tên không phân biệt chữ hoa/thường (phục vụ ánh xạ tài khoản HS sang student_code)
   * @async
   * @param {string} fullName - Họ và tên học sinh
   * @returns {Promise<Object|null>} Bản ghi học sinh hoặc null
   */
  async findByFullNameInsensitive(fullName) {
    if (!fullName) return null;
    const res = await query('SELECT * FROM students WHERE LOWER(full_name) = LOWER($1) AND deleted_at IS NULL LIMIT 1', [fullName]);
    if (res && res.rows) return res.rows[0] || null;
    const target = String(fullName).toLowerCase();
    return memStudents.find(s => String(s.full_name || s.fullName || '').toLowerCase() === target && !s.deleted_at) || null;
  }

  /**
   * Lấy danh sách học sinh theo Tên lớp học, sắp xếp theo họ tên bảng chữ cái
   * @async
   * @param {string} className - Tên lớp học (ví dụ: '10A1', '10A2')
   * @returns {Promise<Array<Object>>} Danh sách học sinh của lớp
   */
  async findByClassName(className) {
    const res = await query('SELECT * FROM students WHERE class_name = $1 AND deleted_at IS NULL ORDER BY full_name ASC', [className]);
    if (res && res.rows) return res.rows;
    return memStudents.filter(s => (s.class_name === className || s.className === className) && !s.deleted_at);
  }

  /**
   * Thêm mới một hồ sơ học sinh vào cơ sở dữ liệu
   * Áp dụng mệnh đề RETURNING * của PostgreSQL để lấy lại bản ghi vừa tạo kèm ID tự tăng.
   * @async
   * @param {Object} s - Dữ liệu học sinh mới
   * @returns {Promise<Object>} Bản ghi học sinh sau khi lưu
   */
  async create(s, db = null) {
    const normalizedStatus = normalizeStudentStatus(s.status);
    // Giao dịch tạo học sinh kèm liên kết dùng cùng client và không fallback.
    const res = await (db ? db.query.bind(db) : query)(
      `INSERT INTO students (student_code, full_name, gender, dob, class_name, parent_name, parent_phone, gpa, academic_rank, conduct_rank, status, avatar, email, phone, address, citizen_id, admission_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING *`,
      [
        s.studentCode, s.fullName, s.gender, s.dob || s.dateOfBirth, s.className,
        s.parentName, s.parentPhone, s.gpa, s.academicRank, s.conductRank || s.conduct_rank || 'Tốt',
        normalizedStatus, s.avatar || null,
        s.email || null,
        s.phone || null,
        s.address || null,
        s.citizenId || s.citizen_id || null,
        s.admissionDate || s.admission_date || null,
      ]
    );
    if (res && res.rows && res.rows.length > 0) return res.rows[0];

    // Xử lý lưu vào kho nhớ tạm khi không có CSDL
    const newObj = {
      id: memStudents.length + 1,
      student_code: s.studentCode,
      studentCode: s.studentCode,
      full_name: s.fullName,
      fullName: s.fullName,
      gender: s.gender,
      dob: s.dob || s.dateOfBirth,
      class_name: s.className,
      className: s.className,
      parent_name: s.parentName,
      parentName: s.parentName,
      parent_phone: s.parentPhone,
      parentPhone: s.parentPhone,
      gpa: s.gpa,
      academic_rank: s.academicRank,
      academicRank: s.academicRank,
      conduct_rank: s.conductRank || s.conduct_rank || 'Tốt',
      conductRank: s.conductRank || s.conduct_rank || 'Tốt',
      status: normalizedStatus,
      deleted_at: null,
      version: 1,
      avatar: s.avatar || null,
      email: s.email || null,
      phone: s.phone || null,
      address: s.address || null,
      citizen_id: s.citizenId || s.citizen_id || null,
      citizenId: s.citizenId || s.citizen_id || null,
      admission_date: s.admissionDate || s.admission_date || null,
      admissionDate: s.admissionDate || s.admission_date || null,
    };
    memStudents.push(newObj);
    return newObj;
  }

  /**
   * Import hàng loạt học sinh từ mảng JSON (POST /api/students/import).
   * Duyệt từng phần tử, bỏ qua dòng lỗi (mã trùng / thiếu trường), ghi nhận kết quả.
   * Dùng INSERT ... ON CONFLICT DO NOTHING để tránh crash khi mã HS đã tồn tại trong DB.
   * Fallback in-memory: kiểm tra trùng student_code trong mảng memStudents.
   *
   * @async
   * @param {Array<{ studentCode, fullName, gender, dob, className, parentName, parentPhone, status }>} rows
   * @returns {{ inserted: number, skipped: Array<{ row: number, studentCode: string, reason: string }> }}
   */
  async bulkCreate(rows) {
    let inserted = 0;
    const skipped = [];

    for (let i = 0; i < rows.length; i++) {
      const s = rows[i];
      // Kiểm tra trường bắt buộc
      if (!s.studentCode || !s.fullName || !s.className) {
        skipped.push({ row: i + 2, studentCode: s.studentCode || '', reason: 'Thiếu mã học sinh, họ tên hoặc lớp' });
        continue;
      }

      try {
        // INSERT ... ON CONFLICT (student_code) DO NOTHING → không crash khi trùng mã
        const res = await query(
          `INSERT INTO students (student_code, full_name, gender, dob, class_name, parent_name, parent_phone, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (student_code) DO NOTHING
           RETURNING id`,
          [
            s.studentCode,
            s.fullName,
            s.gender || '',
            s.dob || null,
            s.className,
            s.parentName || '',
            s.parentPhone || '',
            s.status === 'NghiHoc' || s.status === 'inactive' ? 'INACTIVE' : 'ACTIVE',
          ]
        );

        if (res && res.rows) {
          // rows rỗng = ON CONFLICT bỏ qua (trùng mã)
          if (res.rows.length === 0) {
            skipped.push({ row: i + 2, studentCode: s.studentCode, reason: 'Mã học sinh đã tồn tại trong hệ thống' });
          } else {
            inserted++;
          }
        } else {
          // ── Fallback in-memory ──
          const exists = memStudents.some(m => m.student_code === s.studentCode);
          if (exists) {
            skipped.push({ row: i + 2, studentCode: s.studentCode, reason: 'Mã học sinh đã tồn tại trong hệ thống' });
          } else {
            const newId = memStudents.length > 0 ? Math.max(...memStudents.map(m => m.id)) + 1 : 1;
            memStudents.push({
              id: newId,
              student_code: s.studentCode, studentCode: s.studentCode,
              full_name: s.fullName,       fullName: s.fullName,
              gender: s.gender || '',
              dob: s.dob || '',
              class_name: s.className,     className: s.className,
              parent_name: s.parentName || '',  parentName: s.parentName || '',
              parent_phone: s.parentPhone || '', parentPhone: s.parentPhone || '',
              gpa: null, academic_rank: '', academicRank: '',
              conduct_rank: 'Tốt', conductRank: 'Tốt',
              status: s.status === 'NghiHoc' || s.status === 'inactive' ? 'INACTIVE' : 'ACTIVE',
              avatar: null,
            });
            inserted++;
          }
        }
      } catch (rowErr) {
        // Lỗi FK (lớp không tồn tại), unique violation, hoặc lỗi DB khác cho dòng này
        skipped.push({ row: i + 2, studentCode: s.studentCode, reason: rowErr.message || 'Lỗi khi thêm dòng này' });
      }
    }

    return { inserted, skipped };
  }

  /**
   * Xóa một học sinh khỏi cơ sở dữ liệu theo ID.
   * Nếu bảng có ràng buộc khóa ngoại (attendance, gradebook, tuition, leave_requests),
   * PostgreSQL sẽ ném lỗi FK violation — tầng Service bắt và chuyển thành thông báo rõ ràng.
   * Fallback: xóa khỏi kho nhớ tạm khi không có CSDL thật.
   *
   * @async
   * @param {number|string} id - Khóa chính (id) của học sinh cần xóa
   * @returns {Promise<Object|null>} Bản ghi học sinh vừa bị xóa (RETURNING *), hoặc null nếu không tìm thấy
   * @throws {Error} PostgreSQL FK violation khi còn dữ liệu liên quan (điểm danh, điểm số, học phí...)
   */
  /**
   * Xóa mềm (Soft Delete) một học sinh theo ID hoặc student_code (PBI-36).
   * Bảo tồn toàn bộ lịch sử học bạ, điểm danh, học phí và đơn xin nghỉ thay vì DELETE vật lý.
   *
   * @async
   * @param {number|string} id - Khóa chính (id) hoặc mã học sinh (student_code)
   * @returns {Promise<Object|null>} Bản ghi học sinh vừa được đánh dấu xóa mềm, hoặc null nếu không tìm thấy
   */
  async deleteById(id) {
    const isNumeric = /^\d+$/.test(String(id));
    const whereCol = isNumeric ? 'id' : 'student_code';
    const sql = `UPDATE students SET deleted_at = NOW(), status = 'INACTIVE', version = version + 1 WHERE ${whereCol} = $1 AND deleted_at IS NULL RETURNING *`;

    const res = await query(sql, [id]);
    if (res && res.rows) return res.rows[0] || null;

    // Fallback In-Memory: đánh dấu deleted_at thay vì splice xóa vĩnh viễn
    const idx = isNumeric
      ? memStudents.findIndex(s => s.id === parseInt(id, 10) && !s.deleted_at)
      : memStudents.findIndex(s => (s.student_code === id || s.studentCode === id) && !s.deleted_at);
    if (idx === -1) return null;
    memStudents[idx] = {
      ...memStudents[idx],
      deleted_at: new Date().toISOString(),
      status: 'INACTIVE',
      version: (memStudents[idx].version || 1) + 1,
    };
    return memStudents[idx];
  }

  /**
   * Lấy danh sách học sinh đã bị xóa mềm (Thùng rác) (PBI-106)
   * @async
   * @returns {Promise<Array<Object>>} Danh sách học sinh có `deleted_at IS NOT NULL`
   */
  async findDeleted() {
    const res = await query(
      `SELECT * FROM students WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`
    );
    if (res && res.rows) return res.rows;
    return memStudents.filter((s) => Boolean(s.deleted_at));
  }

  /**
   * Khôi phục học sinh đã bị xóa mềm (PBI-36 / PBI-106)
   * @async
   * @param {number|string} id - ID hoặc student_code
   * @returns {Promise<Object|null>} Bản ghi sau khi khôi phục
   */
  async restoreById(id) {
    const isNumeric = /^\d+$/.test(String(id));
    const whereCol = isNumeric ? 'id' : 'student_code';
    const res = await query(
      `UPDATE students SET deleted_at = NULL, status = 'ACTIVE', version = version + 1 WHERE ${whereCol} = $1 AND deleted_at IS NOT NULL RETURNING *`,
      [id]
    );
    if (res && res.rows) return res.rows[0] || null;

    const idx = isNumeric
      ? memStudents.findIndex(s => s.id === parseInt(id, 10) && s.deleted_at)
      : memStudents.findIndex(s => (s.student_code === id || s.studentCode === id) && s.deleted_at);
    if (idx === -1) return null;
    memStudents[idx] = {
      ...memStudents[idx],
      deleted_at: null,
      status: 'ACTIVE',
      version: (memStudents[idx].version || 1) + 1,
    };
    return memStudents[idx];
  }

  /**
   * Cập nhật thông tin hồ sơ học sinh theo ID kèm kiểm tra Optimistic Locking (PBI-36).
   * Nếu client truyền `s.version`, chỉ cập nhật khi version khớp và tăng `version = version + 1`.
   *
   * @async
   * @param {number|string} id - Khóa chính học sinh cần sửa
   * @param {Object} s - Dữ liệu cần cập nhật (có thể kèm `version`)
   * @returns {Promise<Object>} Bản ghi học sinh sau khi cập nhật
   * @throws {Error} Lỗi `OPTIMISTIC_LOCK_CONFLICT` (HTTP 409) khi phiên bản không khớp
   */
  async update(id, s) {
    const isNumeric = /^\d+$/.test(String(id));
    const whereCol = isNumeric ? 'id' : 'student_code';
    const hasExpectedVersion = s.version !== undefined && s.version !== null;

    const normalizedStatus = normalizeStudentStatus(s.status);
    const params = [
      s.fullName || s.full_name,
      s.gender,
      s.dob || s.dateOfBirth,
      s.className || s.class_name,
      s.parentName || s.parent_name,
      s.parentPhone || s.parent_phone,
      s.gpa,
      s.academicRank || s.academic_rank,
      s.conductRank || s.conduct_rank || 'Tốt',
      normalizedStatus,
      s.avatar || null,
      s.email ?? null,
      s.phone ?? null,
      s.address ?? null,
      s.citizenId ?? s.citizen_id ?? null,
      s.admissionDate ?? s.admission_date ?? null,
      id,
    ];
    let sql = `UPDATE students SET full_name = $1, gender = $2, dob = $3, class_name = $4, parent_name = $5, parent_phone = $6, gpa = $7, academic_rank = $8, conduct_rank = $9, status = $10, avatar = $11, email = $12, phone = $13, address = $14, citizen_id = $15, admission_date = $16, version = version + 1
       WHERE ${whereCol} = $17 AND deleted_at IS NULL`;
    if (hasExpectedVersion) {
      params.push(parseInt(s.version, 10));
      sql += ` AND version = $${params.length}`;
    }
    sql += ' RETURNING *';

    const res = await query(sql, params);
    if (res && res.rows) {
      if (res.rows.length > 0) return res.rows[0];
      if (hasExpectedVersion) {
        const conflictErr = new Error('Dữ liệu học sinh đã được người khác cập nhật trước đó (xung đột phiên bản). Vui lòng tải lại trang.');
        conflictErr.code = 'OPTIMISTIC_LOCK_CONFLICT';
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
    }

    const idx = isNumeric
      ? memStudents.findIndex(item => item.id === parseInt(id, 10) && !item.deleted_at)
      : memStudents.findIndex(item => (item.student_code === id || item.studentCode === id) && !item.deleted_at);
    if (idx !== -1) {
      const currentVersion = memStudents[idx].version || 1;
      if (hasExpectedVersion && currentVersion !== parseInt(s.version, 10)) {
        const conflictErr = new Error('Dữ liệu học sinh đã được người khác cập nhật trước đó (xung đột phiên bản). Vui lòng tải lại trang.');
        conflictErr.code = 'OPTIMISTIC_LOCK_CONFLICT';
        conflictErr.statusCode = 409;
        throw conflictErr;
      }
      memStudents[idx] = { ...memStudents[idx], ...s, status: normalizedStatus, version: currentVersion + 1 };
      return memStudents[idx];
    }
    return s;
  }
}

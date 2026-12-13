/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/TeachingAssignmentService.js
 * Vai trò: Tầng Nghiệp Vụ Phân Công Giảng Dạy & Kiểm Soát Phạm Vi GVBM (Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026 (PBI-95)
 * Mô tả:
 *   - Quản lý vòng đời phân công giảng dạy (CRUD cho BGH).
 *   - Cung cấp các hàm kiểm tra phạm vi dữ liệu liên thông cho Sổ điểm, Điểm danh theo tiết
 *     và Lịch giảng dạy GVBM.
 * ==============================================================================
 */

/**
 * Chuẩn hóa chuỗi để so sánh tên lớp/môn học không phân biệt hoa thường và khoảng trắng thừa.
 * @param {string} val - Giá trị chuỗi cần chuẩn hóa
 * @returns {string}
 */
function normalizeText(val) {
  return String(val || '').trim().toLowerCase();
}

/**
 * Chuẩn hóa tên giáo viên (bỏ ghi chú trong ngoặc như "(GV Toán)") với độ phức tạp O(n).
 * Dùng vòng lặp tuyến tính thay cho regex để phòng chống tấn công ReDoS (CodeQL js/polynomial-redos).
 * @param {string} val - Họ tên giáo viên
 * @returns {string}
 */
function normalizeTeacherName(val) {
  const input = String(val || '');
  let result = '';
  let depth = 0;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '(') {
      depth += 1;
    } else if (ch === ')' && depth > 0) {
      depth -= 1;
    } else if (depth === 0) {
      result += ch;
    }
  }

  // Gộp các khoảng trắng liên tiếp bằng thao tác tuyến tính an toàn
  return result.split(/\s+/).filter(Boolean).join(' ').trim();
}

/**
 * Ánh xạ bản ghi DB sang DTO thống nhất cả snake_case và camelCase cho Frontend.
 * @param {Object} row - Bản ghi từ PostgreSQL
 * @returns {Object} DTO phân công giảng dạy
 */
function toDto(row) {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    teacher_id: row.teacher_id,
    teacherName: row.teacher_name,
    teacher_name: row.teacher_name,
    className: row.class_name,
    class_name: row.class_name,
    subjectName: row.subject_name,
    subject_name: row.subject_name,
    semester: row.semester,
    schoolYear: row.school_year,
    school_year: row.school_year,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Lớp TeachingAssignmentService — Điều phối nghiệp vụ phân công giảng dạy.
 */
export class TeachingAssignmentService {
  /**
   * Khởi tạo TeachingAssignmentService với các phụ thuộc được tiêm qua Constructor DI.
   * @param {Object} deps - Các phụ thuộc nghiệp vụ
   * @param {Object} deps.teachingAssignmentRepo - Kho dữ liệu phân công giảng dạy
   * @param {Object} [deps.userRepo] - Kho dữ liệu người dùng (để tra cứu tên & vai trò GV)
   */
  constructor({ teachingAssignmentRepo, userRepo = null }) {
    this.teachingAssignmentRepo = teachingAssignmentRepo;
    this.userRepo = userRepo;
  }

  /**
   * Lấy danh sách toàn bộ phân công giảng dạy theo bộ lọc.
   * @async
   * @param {Object} [filters={}] - Bộ lọc (teacherId, className, subjectName, semester, schoolYear)
   * @returns {Promise<Array<Object>>}
   */
  async listAssignments(filters = {}) {
    const rows = await this.teachingAssignmentRepo.findAll(filters);
    return rows.map(toDto);
  }

  /**
   * Lấy phân công giảng dạy của một giáo viên kèm danh sách lớp & môn đã nhóm theo lớp.
   * @async
   * @param {number|string} teacherId - ID tài khoản giáo viên
   * @param {Object} [filters={}] - Lọc theo học kỳ / năm học
   * @returns {Promise<{assignments: Array<Object>, classNames: Array<string>, subjectsByClass: Record<string, Array<string>>}>}
   */
  async getTeacherScope(teacherId, filters = {}) {
    const rows = await this.teachingAssignmentRepo.findByTeacher(teacherId, filters);
    const assignments = rows.map(toDto);
    const classSet = new Set();
    const subjectsByClass = {};

    for (const a of assignments) {
      classSet.add(a.className);
      if (!subjectsByClass[a.className]) {
        subjectsByClass[a.className] = [];
      }
      if (!subjectsByClass[a.className].includes(a.subjectName)) {
        subjectsByClass[a.className].push(a.subjectName);
      }
    }

    return {
      assignments,
      classNames: Array.from(classSet).sort(),
      subjectsByClass,
    };
  }

  /**
   * Phân công (hoặc thay đổi giáo viên phụ trách) một cặp Lớp — Môn học.
   * @async
   * @param {Object} payload - Dữ liệu phân công từ HTTP body
   * @param {number|string} payload.teacherId - ID tài khoản giáo viên
   * @param {string} [payload.teacherName] - Họ tên giáo viên (tự tra từ DB nếu bỏ trống)
   * @param {string} payload.className - Tên lớp học
   * @param {string} payload.subjectName - Tên môn học
   * @param {string} [payload.semester='HK1'] - Học kỳ
   * @param {string} [payload.schoolYear='2024-2025'] - Năm học
   * @returns {Promise<Object>} DTO phân công đã lưu
   * @throws {Error} Kèm statusCode=400 nếu thiếu dữ liệu hoặc vai trò không hợp lệ
   */
  async assignTeacher(payload = {}) {
    const teacherId = payload.teacherId ?? payload.teacher_id;
    const className = String(payload.className ?? payload.class_name ?? '').trim();
    const subjectName = String(payload.subjectName ?? payload.subject_name ?? '').trim();
    const semester = String(payload.semester || 'HK1').trim();
    const schoolYear = String(payload.schoolYear ?? payload.school_year ?? '2024-2025').trim();

    if (!teacherId || !className || !subjectName) {
      const err = new Error('Thiếu thông tin bắt buộc: teacherId, className, subjectName.');
      err.statusCode = 400;
      throw err;
    }

    // Tự động xác thực và lấy họ tên chuẩn từ bảng users nếu có userRepo
    let teacherName = String(payload.teacherName ?? payload.teacher_name ?? '').trim();
    if (this.userRepo && typeof this.userRepo.findById === 'function') {
      const user = await this.userRepo.findById(Number(teacherId));
      if (!user) {
        const err = new Error('Không tìm thấy tài khoản giáo viên.');
        err.statusCode = 404;
        throw err;
      }
      if (!['GV', 'GVCN'].includes(user.role)) {
        const err = new Error('Chỉ có thể phân công giảng dạy cho vai trò GV hoặc GVCN.');
        err.statusCode = 400;
        throw err;
      }
      teacherName = user.full_name || user.fullName || user.username || teacherName;
    }

    if (!teacherName) {
      teacherName = `GV #${teacherId}`;
    }

    const saved = await this.teachingAssignmentRepo.upsert({
      teacherId: Number(teacherId),
      teacherName: normalizeTeacherName(teacherName) || teacherName,
      className,
      subjectName,
      semester,
      schoolYear,
    });
    return toDto(saved);
  }

  /**
   * Hủy một phân công giảng dạy theo ID.
   * @async
   * @param {number|string} id - ID phân công cần hủy
   * @returns {Promise<boolean>} true nếu xóa thành công
   * @throws {Error} Kèm statusCode=404 nếu không tìm thấy bản ghi
   */
  async removeAssignment(id) {
    const deletedCount = await this.teachingAssignmentRepo.deleteById(id);
    if (deletedCount === 0) {
      const err = new Error('Không tìm thấy phân công giảng dạy để xóa.');
      err.statusCode = 404;
      throw err;
    }
    return true;
  }

  /**
   * Kiểm tra xem giáo viên có được phân công dạy lớp (và môn nếu truyền) hay không.
   * @async
   * @param {number|string} teacherId - ID tài khoản giáo viên
   * @param {string} className - Tên lớp cần kiểm tra
   * @param {string|null} [subjectName=null] - Tên môn học cần kiểm tra (tùy chọn)
   * @param {Object} [filters={}] - Bộ lọc học kỳ / năm học
   * @returns {Promise<boolean>}
   */
  async isTeacherAssigned(teacherId, className, subjectName = null, filters = {}) {
    if (!teacherId || !className) return false;
    const rows = await this.teachingAssignmentRepo.findByTeacher(teacherId, filters);
    const targetClass = normalizeText(className);
    const targetSubject = subjectName ? normalizeText(subjectName) : null;

    return rows.some((row) => {
      if (normalizeText(row.class_name) !== targetClass) return false;
      if (targetSubject && normalizeText(row.subject_name) !== targetSubject) return false;
      return true;
    });
  }
}

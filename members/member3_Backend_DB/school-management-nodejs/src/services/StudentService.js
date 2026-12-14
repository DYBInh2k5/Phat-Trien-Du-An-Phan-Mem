/** StudentService.js — Cập nhật sổ điểm học kỳ, nhóm HTQLLH / Codex, 10/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/StudentService.js
 * Vai trò: Tầng Nghiệp Vụ Hồ Sơ & Học Lực Học Sinh (Student Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Quy chuẩn giáo dục: Quy chế đánh giá xếp loại học sinh theo Thông tư 22/2021/TT-BGDĐT
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Constructor DI & tiếp nhận ghi vết AuditLogger từ Controller)
 * Mô tả:
 *   - Quản lý hồ sơ học sinh, import { GradeBookService } from './GradeBookService.js';
import hàng loạt, xóa an toàn có bắt lỗi ràng buộc khóa ngoại (FK).
 *   - Tự động tính điểm GPA tổng hợp và xếp loại học lực theo Thông tư 22.
 *   - Không import trực tiếp Repository hay AuditLogger; toàn bộ nhận qua Constructor DI.
 * ==============================================================================
 */

/**
 * Lớp StudentService - Điều phối logic nghiệp vụ hồ sơ học sinh
 */
export class StudentService {
  /**
   * Khởi tạo StudentService qua Constructor DI
   * @param {Object} deps - Các phụ thuộc nghiệp vụ
   * @param {Object} deps.studentRepo - Kho dữ liệu học sinh
   * @param {Object} [deps.parentStudentRepo] - Kho liên kết phụ huynh và học sinh
   * @param {Object} [deps.gradeBookRepo] - Kho dữ liệu sổ điểm (phục vụ tính GPA tổng hợp)
   * @param {Object} [deps.auditLogger] - Bộ ghi nhật ký kiểm toán hệ thống
   */
  constructor({ studentRepo, parentStudentRepo = null, gradeBookRepo = null, auditLogger = null } = {}) {
    this.studentRepo = studentRepo;
    this.parentStudentRepo = parentStudentRepo;
    this.gradeBookRepo = gradeBookRepo;
    this.auditLogger = auditLogger;
  }

  /**
   * Suy ra hồ sơ học sinh từ tài khoản đã xác thực.
   * @param {object} [user] Ngữ cảnh người dùng do middleware xác thực cung cấp.
   * @returns {Promise<object|null>} Hồ sơ học sinh hoặc null.
   * @throws {Error} Khi thao tác tra cứu trong repository thất bại.
   */
  async resolveAuthenticatedStudent(user) {
    if (user?.id) {
      const student = await this.studentRepo.findByAccountFullName(user.id);
      if (student) return student;
    }

    // Giữ đường tra theo mã học sinh, kể cả khi CSDL dùng kho nhớ dự phòng.
    const studentCode = String(user?.username ?? '').trim().toUpperCase();
    return studentCode ? this.studentRepo.findByStudentCode(studentCode) : null;
  }

  /**
   * Lấy danh sách học sinh đã liên kết với tài khoản phụ huynh.
   * @param {number|undefined} userId ID tài khoản phụ huynh đã xác thực.
   * @returns {Promise<object[]>} Danh sách học sinh có thể xem.
   * @throws {Error} Khi kho liên kết không thể tra cứu.
   */
  async getLinkedStudents(userId) {
    return userId ? this.parentStudentRepo.findStudentsByParentUserId(userId) : [];
  }

  /**
   * So khớp lớp của học sinh với lớp chủ nhiệm lấy từ middleware.
   * @param {string} studentCode Mã học sinh cần kiểm tra.
   * @param {string} className Lớp chủ nhiệm đã xác định.
   * @returns {Promise<boolean>} Học sinh có thuộc lớp hay không.
   * @throws {Error} Khi kho học sinh không thể tra cứu.
   */
  async isStudentInClass(studentCode, className) {
    const student = await this.studentRepo.findByStudentCode(studentCode);
    return Boolean(student) && (student.class_name || student.className || null) === className;
  }

  /**
   * Import hàng loạt học sinh từ mảng JSON kèm ghi nhật ký kiểm toán
   * @async
   * @param {Array<Object>} rows - Danh sách học sinh cần import
   * @param {Object|null} [userContext=null] - Ngữ cảnh người dùng thực hiện ({ username, role })
   * @returns {Promise<{ inserted: number, skipped: Array }>}
   */
  async importStudents(rows, userContext = null) {
    if (!Array.isArray(rows) || rows.length === 0) {
      const err = new Error('Dữ liệu import không hợp lệ: cần mảng học sinh không rỗng.');
      err.code = 'INVALID_INPUT';
      throw err;
    }
    if (rows.length > 500) {
      const err = new Error('Mỗi lần import tối đa 500 học sinh. Vui lòng chia nhỏ file và thử lại.');
      err.code = 'INVALID_INPUT';
      throw err;
    }

    const result = await this.studentRepo.bulkCreate(rows);

    if (this.auditLogger) {
      this.auditLogger.log({
        action:   'IMPORT_STUDENTS',
        user:     userContext?.username ?? 'unknown',
        role:     userContext?.role     ?? 'BGH',
        entity:   'students',
        entityId: 'bulk',
        newValue: { inserted: result.inserted, skippedCount: result.skipped.length },
      });
    }

    return result;
  }

  /**
   * Xóa học sinh khỏi hệ thống theo ID kèm xử lý lỗi ràng buộc khóa ngoại 23503 và ghi AuditLog
   * @async
   * @param {number|string} id - ID hoặc mã học sinh
   * @param {Object|null} [userContext=null] - Ngữ cảnh người thực hiện xóa
   * @returns {Promise<Object>} Bản ghi học sinh đã xóa
   */
  async deleteStudent(id, userContext = null) {
    const existing = await this.studentRepo.findById(id);
    if (!existing) {
      const err = new Error(`Không tìm thấy học sinh với ID: ${id}`);
      err.code = 'NOT_FOUND';
      throw err;
    }

    try {
      const deleted = await this.studentRepo.deleteById(id);
      const finalRecord = deleted ?? existing;

      if (this.auditLogger) {
        this.auditLogger.log({
          action:        'DELETE_STUDENT',
          user:          userContext?.username ?? 'unknown',
          role:          userContext?.role     ?? 'BGH',
          entity:        'students',
          entityId:      id,
          newValue:      null,
          previousValue: { id: finalRecord.id, name: finalRecord.full_name || finalRecord.fullName },
        });
      }

      return finalRecord;
    } catch (dbErr) {
      if (dbErr.code === '23503') {
        const fkErr = new Error(
          `Không thể xóa học sinh "${existing.full_name || existing.fullName}" vì còn dữ liệu liên quan ` +
          `(điểm danh, điểm số, học phí hoặc đơn xin nghỉ). Vui lòng xóa dữ liệu liên quan trước.`
        );
        fkErr.code = 'FK_VIOLATION';
        throw fkErr;
      }
      throw dbErr;
    }
  }

  /**
   * Lấy danh sách học sinh có phân trang server-side kèm bảo vệ phạm vi GVCN
   * @async
   * @param {Object} [opts={}] - Tham số phân trang, lọc và giới hạn lớp GVCN
   * @returns {Promise<{ data: Array, total: number, page: number, totalPages: number }>}
   */
  async getAllStudentsPaginated({
    page = 1, limit = 0, search = '', className = '', status = '',
    restrictClassName = null, allowedClasses,
  } = {}) {
    if (restrictClassName === '__NO_CLASS__') {
      const err = new Error('GVCN chưa được phân công lớp chủ nhiệm.');
      err.code = 'GVCN_NOT_ASSIGNED';
      throw err;
    }
    const effectiveClass = restrictClassName ?? className;
    return this.studentRepo.findPaginated({ page, limit, search, className: effectiveClass, status, ...(allowedClasses && { allowedClasses }) });
  }

  /**
   * Lấy danh sách học sinh (lọc theo lớp và ưu tiên lớp bắt buộc của GVCN)
   * @async
   * @param {string} [className] - Tên lớp từ query string
   * @param {string|null} [restrictClassName=null] - Tên lớp bắt buộc của GVCN
   * @returns {Promise<Array<Object>>}
   */
  async getAllStudents(className, restrictClassName = null) {
    if (restrictClassName === '__NO_CLASS__') {
      const err = new Error('GVCN chưa được phân công lớp chủ nhiệm.');
      err.code = 'GVCN_NOT_ASSIGNED';
      throw err;
    }
    const effectiveClass = restrictClassName ?? className ?? null;
    if (effectiveClass) {
      return await this.studentRepo.findByClassName(effectiveClass);
    }
    return await this.studentRepo.findAll();
  }

  /**
   * Lấy thông tin chi tiết một học sinh theo ID hoặc mã học sinh
   * @async
   * @param {number|string} id - ID hoặc student_code
   * @returns {Promise<Object>}
   */
  async getStudentById(id) {
    const s = await this.studentRepo.findById(id);
    if (!s) throw new Error(`Không tìm thấy hồ sơ học sinh với mã định danh ID: ${id}`);
    return s;
  }

  /**
   * Tạo mới một học sinh kèm tự động xếp loại học lực theo GPA và ghi nhật ký kiểm toán
   * @async
   * @param {Object} data - Thông tin học sinh mới
   * @param {Object|null} [userContext=null] - Tài khoản người thực hiện
   * @returns {Promise<Object>}
   */
  async createStudent(data, userContext = null) {
    const payload = { ...data };
    if (payload.gpa != null) {
      payload.academicRank = this.evaluateAcademicRank(payload.gpa);
    }
    const created = await this.studentRepo.create(payload);

    if (this.auditLogger?.log) {
      this.auditLogger.log({
        action: 'CREATE_STUDENT',
        user: userContext?.username ?? 'bgh',
        role: userContext?.role ?? 'BGH',
        entity: 'students',
        entityId: created?.student_code || created?.studentCode || payload.studentCode,
        newValue: {
          studentCode: created?.student_code || payload.studentCode,
          fullName: created?.full_name || payload.fullName,
          className: created?.class_name || payload.className,
          status: created?.status || payload.status,
        },
      });
    }

    return created;
  }

  /**
   * Cập nhật thông tin học sinh, tự động tính lại học lực nếu GPA thay đổi và ghi nhật ký kiểm toán
   * @async
   * @param {number|string} id - ID hoặc student_code
   * @param {Object} data - Trường cập nhật
   * @param {Object|null} [userContext=null] - Tài khoản người thực hiện
   * @returns {Promise<Object>}
   */
  async updateStudent(id, data, userContext = null) {
    const existing = await this.getStudentById(id);
    const updatedData = { ...existing, ...data };
    // Không ép kiểm tra version cũ của bản ghi DB nếu client không chủ động gửi version lên
    if (data.version === undefined) {
      delete updatedData.version;
    }
    if (updatedData.gpa != null) {
      updatedData.academicRank = this.evaluateAcademicRank(updatedData.gpa);
    }
    const updated = await this.studentRepo.update(id, updatedData);

    if (this.auditLogger?.log) {
      this.auditLogger.log({
        action: 'UPDATE_STUDENT',
        user: userContext?.username ?? 'bgh',
        role: userContext?.role ?? 'BGH',
        entity: 'students',
        entityId: existing?.student_code || existing?.studentCode || String(id),
        previousValue: {
          fullName: existing?.full_name || existing?.fullName,
          className: existing?.class_name || existing?.className,
          status: existing?.status,
        },
        newValue: {
          fullName: updated?.full_name || updated?.fullName,
          className: updated?.class_name || updated?.className,
          status: updated?.status,
        },
      });
    }

    return updated;
  }

  /**
   * Tính toán điểm GPA tổng hợp từ bảng điểm các môn học và cập nhật danh hiệu học lực
   * @async
   * @param {number|string} studentId - ID hoặc mã học sinh
   * @returns {Promise<Object>}
   */
  async calculateAcademicPerformance(studentId) {
    const student = await this.getStudentById(studentId);
    if (!this.gradeBookRepo) return student;

    const grades = await this.gradeBookRepo.findByStudentCode(student.student_code || student.studentCode);
    if (!grades || grades.length === 0) return student;

    let sum = 0;
    let count = 0;
    for (const row of grades) {
      // Tính GPA từ điểm số của từng môn; bỏ qua ô trống và kết quả nhận xét.
      const gb = GradeBookService.recalculateStoredGrade(row);
      const average = gb.average_score ?? gb.averageScore;
      if (average != null && Number.isFinite(parseFloat(average)) && !['Đ', 'CĐ'].includes(gb.grade_letter ?? gb.gradeLetter)) {
        sum += parseFloat(average);
        count++;
      }
    }

    if (count > 0) {
      const gpa = Math.round((sum / count) * 10) / 10;
      const academicRank = StudentService.evaluateAcademicRank(gpa);
      return await this.studentRepo.update(studentId, { ...student, gpa, academicRank });
    }

    return student;
  }

  /**
   * Quy tắc xếp loại học lực theo Quy chế Đánh giá học sinh THPT (Thông tư 22/2021/TT-BGDĐT)
   * @param {number} gpa - Điểm trung bình các môn
   * @returns {'Xuất sắc'|'Giỏi'|'Khá'|'Trung bình'|'Yếu'|'Kém'}
   */
  static evaluateAcademicRank(gpa) {
    if (gpa >= 9.0) return 'Xuất sắc';
    if (gpa >= 8.0) return 'Giỏi';
    if (gpa >= 6.5) return 'Khá';
    if (gpa >= 5.0) return 'Trung bình';
    if (gpa >= 3.5) return 'Yếu';
    return 'Kém';
  }

  /**
   * Phương thức cá thể ủy quyền sang quy tắc xếp loại tĩnh
   * @param {number} gpa - Điểm trung bình các môn
   * @returns {string}
   */
  evaluateAcademicRank(gpa) {
    return StudentService.evaluateAcademicRank(gpa);
  }

  /**
   * Chuyển lớp hoặc Kết chuyển lên lớp hàng loạt cuối năm học (PBI-58 / KAN-175)
   * @async
   * @param {Object} params
   * @param {Array<string>} params.studentCodes - Danh sách mã học sinh cần chuyển/lên lớp
   * @param {string} params.targetClassName - Tên lớp đích (ví dụ: '11A1')
   * @param {Object} [params.actor] - Thông tin người thực hiện để ghi Audit Log
   * @returns {Promise<{ updatedCount: number, targetClassName: string, updated: Array<Object> }>}
   */
  async promoteStudents({ studentCodes, targetClassName, actor = {} }) {
    if (!Array.isArray(studentCodes) || studentCodes.length === 0) {
      const err = new Error('Vui lòng chọn ít nhất 1 học sinh để chuyển hoặc lên lớp.');
      err.status = 400;
      throw err;
    }
    const normalizedTarget = String(targetClassName || '').trim();
    if (!normalizedTarget) {
      const err = new Error('Thiếu tên lớp đích (targetClassName).');
      err.status = 400;
      throw err;
    }

    const updated = [];
    for (const code of studentCodes) {
      const existing = await this.getStudentById(code);
      const prevClass = existing.class_name || existing.className;
      const saved = await this.studentRepo.update(code, {
        ...existing,
        className: normalizedTarget,
      });
      updated.push(saved);

      if (this.auditLogger?.log) {
        this.auditLogger.log({
          action: 'PROMOTE_STUDENT',
          user: actor.username || 'bgh',
          role: actor.role || 'BGH',
          entity: 'students',
          entityId: code,
          previousValue: { className: prevClass },
          newValue: { className: normalizedTarget },
          ipAddress: actor.ipAddress || '127.0.0.1',
        });
      }
    }

    return {
      updatedCount: updated.length,
      targetClassName: normalizedTarget,
      updated,
    };
  }

  /**
   * Lấy danh sách học sinh đã xóa mềm trong Thùng rác (PBI-106)
   * @async
   * @returns {Promise<Array<Object>>}
   */
  async getDeletedStudents() {
    return this.studentRepo.findDeleted();
  }

  /**
   * Khôi phục học sinh đã xóa mềm và ghi nhận Audit Log (PBI-106)
   * @async
   * @param {number|string} id - ID hoặc mã học sinh
   * @param {Object} [actor] - Thông tin người thực hiện
   * @returns {Promise<Object>} Hồ sơ học sinh sau khi khôi phục
   * @throws {Error} Khi không tìm thấy học sinh trong thùng rác
   */
  async restoreStudent(id, actor = {}) {
    const restored = await this.studentRepo.restoreById(id);
    if (!restored) {
      const err = new Error('Không tìm thấy học sinh đã xóa để khôi phục.');
      err.code = 'NOT_FOUND';
      throw err;
    }
    if (this.auditLogger?.log) {
      this.auditLogger.log({
        action: 'RESTORE_STUDENT',
        user: actor.username || 'bgh',
        role: actor.role || 'BGH',
        entity: 'students',
        entityId: String(id),
        previousValue: { status: 'INACTIVE' },
        newValue: { status: 'ACTIVE', deleted_at: null },
        ipAddress: actor.ipAddress || '127.0.0.1',
      });
    }
    return restored;
  }
}

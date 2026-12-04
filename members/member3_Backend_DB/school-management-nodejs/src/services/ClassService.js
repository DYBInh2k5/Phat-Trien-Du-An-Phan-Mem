/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/ClassService.js
 * Vai trò: Tầng Nghiệp Vụ Quản Lý Lớp Học & Phân Công Chủ Nhiệm (Class Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày tạo: 02/12/2026 (PBI-75: Tách nghiệp vụ khỏi ClassController & áp dụng Constructor DI)
 * Mô tả:
 *   - Quản lý danh sách lớp học, tạo mới lớp học và phân công/gỡ phân công GVCN chủ nhiệm.
 *   - Kiểm tra ràng buộc vai trò GVCN trước khi gán chủ nhiệm nguyên tử.
 * ==============================================================================
 */

/**
 * Lớp ClassService - Điều phối nghiệp vụ quản lý lớp học và GVCN
 */
export class ClassService {
  /**
   * Khởi tạo ClassService với các Repository được tiêm qua Constructor DI
   * @param {Object} deps - Các phụ thuộc nghiệp vụ
   * @param {Object} deps.classRepo - Kho dữ liệu lớp học
   * @param {Object} deps.userRepo - Kho dữ liệu người dùng
   */
  constructor({ classRepo, userRepo }) {
    this.classRepo = classRepo;
    this.userRepo = userRepo;
  }

  /**
   * Lấy toàn bộ danh sách lớp học trong trường
   * @async
   * @returns {Promise<Array<Object>>}
   */
  async getClasses() {
    return this.classRepo.findAll();
  }

  /**
   * Tạo mới một lớp học
   * @async
   * @param {{ className: string, gradeLevel: number, gvcnName?: string }} data
   * @returns {Promise<Object>}
   */
  async createClass(data) {
    if (!data?.className) {
      const err = new Error('Thiếu tên lớp học (className).');
      err.status = 400;
      throw err;
    }
    return this.classRepo.create({
      className: String(data.className).trim(),
      gradeLevel: Number(data.gradeLevel) || 10,
      gvcnName: data.gvcnName || null,
    });
  }

  /**
   * Cập nhật thông tin lớp học theo ID hoặc tên lớp (PBI-44)
   * @async
   * @param {number|string} id - ID hoặc tên lớp
   * @param {{ className?: string, gradeLevel?: number, gvcnName?: string|null }} data
   * @returns {Promise<Object>}
   * @throws {Error} 404 nếu không tìm thấy lớp
   */
  async updateClass(id, data) {
    const updated = await this.classRepo.update(id, data ?? {});
    if (!updated) {
      const err = new Error(`Không tìm thấy lớp học: ${id}`);
      err.status = 404;
      throw err;
    }
    return updated;
  }

  /**
   * Xóa lớp học theo ID hoặc tên lớp (PBI-44)
   * @async
   * @param {number|string} id - ID hoặc tên lớp
   * @returns {Promise<Object>}
   * @throws {Error} 404 nếu không tìm thấy lớp
   */
  async deleteClass(id) {
    const deleted = await this.classRepo.deleteById(id);
    if (!deleted) {
      const err = new Error(`Không tìm thấy lớp học: ${id}`);
      err.status = 404;
      throw err;
    }
    return deleted;
  }

  /**
   * Phân công giáo viên chủ nhiệm (GVCN) cho một lớp học
   * @async
   * @param {string} className - Tên lớp cần gán chủ nhiệm (ví dụ: '10A1')
   * @param {number} userId - ID tài khoản giáo viên chủ nhiệm
   * @returns {Promise<{ className: string, gvcnName: string, homeroom_teacher_id: number }>}
   * @throws {Error} Kèm thuộc tính status (400 / 404) khi dữ liệu không hợp lệ
   */
  async assignHomeroom(className, userId) {
    if (!userId) {
      const err = new Error('Thiếu userId');
      err.status = 400;
      throw err;
    }

    const user = await this.userRepo.findById(userId);
    if (!user) {
      const err = new Error('Không tìm thấy tài khoản');
      err.status = 404;
      throw err;
    }
    if (user.role !== 'GVCN') {
      const err = new Error('Tài khoản không có vai trò GVCN');
      err.status = 400;
      throw err;
    }

    // Thực thi gán mới và dọn phân công cũ nguyên tử bên trong Repository
    const updated = await this.classRepo.assignHomeroom(className, userId, user.full_name);
    if (!updated) {
      const err = new Error(`Không tìm thấy lớp ${className}`);
      err.status = 404;
      throw err;
    }

    return {
      className,
      gvcnName: user.full_name,
      homeroom_teacher_id: userId,
    };
  }

  /**
   * Hủy phân công giáo viên chủ nhiệm của một lớp (Idempotent nếu lớp chưa có GVCN)
   * @async
   * @param {string} className - Tên lớp cần gỡ chủ nhiệm
   * @returns {Promise<{ className: string }>}
   * @throws {Error} Kèm status=404 nếu lớp học không tồn tại
   */
  async removeHomeroom(className) {
    const exists = await this.classRepo.classExists(className);
    if (!exists) {
      const err = new Error(`Không tìm thấy lớp ${className}`);
      err.status = 404;
      throw err;
    }

    await this.classRepo.removeHomeroomByClass(className);
    return { className };
  }
}

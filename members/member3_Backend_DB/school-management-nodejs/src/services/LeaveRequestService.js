/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/LeaveRequestService.js
 * Vai trò: Tầng Nghiệp Vụ Đơn Xin Nghỉ Phép Học Sinh (LeaveRequest Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Xóa querySafe rò rỉ, chuyển sang Constructor DI)
 * Mô tả:
 *   - Tra cứu danh sách đơn xin nghỉ phép theo học sinh / lớp học.
 *   - Tự động ánh xạ học sinh thật từ tài khoản Phụ huynh qua parentStudentRepo.
 *   - Phê duyệt hoặc từ chối đơn xin nghỉ phép.
 * ==============================================================================
 */

/**
 * Lớp LeaveRequestService - Điều phối nghiệp vụ đơn xin nghỉ học
 */
export class LeaveRequestService {
  /**
   * Khởi tạo LeaveRequestService với các Repository tiêm qua Constructor DI
   * @param {Object} deps - Các phụ thuộc nghiệp vụ
   * @param {Object} deps.leaveRequestRepo - Kho dữ liệu đơn xin nghỉ phép
   * @param {Object} deps.studentRepo - Kho dữ liệu hồ sơ học sinh
   * @param {Object} deps.parentStudentRepo - Kho dữ liệu liên kết Phụ huynh - Học sinh
   */
  constructor({ leaveRequestRepo, studentRepo, parentStudentRepo }) {
    this.leaveRequestRepo = leaveRequestRepo;
    this.studentRepo = studentRepo;
    this.parentStudentRepo = parentStudentRepo;
  }

  /**
   * Lấy danh sách đơn xin nghỉ phép theo mã học sinh hoặc tên lớp
   * @async
   * @param {{ className?: string, studentCode?: string }} filter
   * @returns {Promise<Array<Object>>}
   */
  async getLeaveRequests({ className, studentCode }) {
    if (studentCode) {
      return await this.leaveRequestRepo.findByStudentCode(studentCode);
    }
    if (className) {
      return await this.leaveRequestRepo.findByClassName(className);
    }
    return await this.leaveRequestRepo.findAll();
  }

  /**
   * Tra cứu hồ sơ học sinh thực sự từ ID tài khoản Phụ huynh qua bảng parent_students
   * @async
   * @param {number} parentUserId - ID người dùng phụ huynh
   * @returns {Promise<Object|null>}
   */
  async _resolveStudentForParent(parentUserId) {
    if (!parentUserId || !this.parentStudentRepo) return null;
    return await this.parentStudentRepo.findPrimaryStudentByParentUserId(parentUserId);
  }

  /**
   * Gửi mới một đơn xin nghỉ phép (tự động điền thông tin học sinh chuẩn xác cho Phụ huynh/Học sinh)
   * @async
   * @param {Object} data - Thông tin đơn xin nghỉ phép
   * @returns {Promise<Object>}
   */
  async submitLeaveRequest(data) {
    const payload = { ...data };

    // Bước 1: Nếu người gửi là Phụ huynh (có parentUserId), tự động lấy thông tin con em liên kết
    if (payload.parentUserId) {
      const student = await this._resolveStudentForParent(payload.parentUserId);
      if (student) {
        payload.studentCode = student.student_code;
        payload.studentName = student.full_name;
        payload.className   = student.class_name;
        payload.studentId   = student.id;
      }
    }

    // Bước 2: Nếu vẫn thiếu className/studentName (gọi trực tiếp từ Học sinh), tra cứu qua studentCode
    if (payload.studentCode && (!payload.className || !payload.studentName)) {
      const student = await this.studentRepo.findByStudentCode(payload.studentCode);
      if (student) {
        payload.studentName = payload.studentName || student.full_name;
        payload.className   = payload.className   || student.class_name;
        payload.studentId   = payload.studentId   || student.id;
      }
    }

    payload.status = 'PENDING';
    return await this.leaveRequestRepo.create(payload);
  }

  /**
   * Phê duyệt hoặc từ chối đơn xin nghỉ phép
   * @async
   * @param {number|string} id - ID đơn xin nghỉ phép
   * @param {'APPROVED'|'REJECTED'} status - Trạng thái phê duyệt
   * @returns {Promise<Object|null>}
   */
  async reviewLeaveRequest(id, status) {
    return await this.leaveRequestRepo.updateStatus(id, status);
  }

  /**
   * Bí danh tương thích cho phê duyệt/từ chối đơn xin nghỉ phép từ Controller
   * @async
   * @param {number|string} id - ID đơn xin nghỉ phép
   * @param {'APPROVED'|'REJECTED'|string} status - Trạng thái phê duyệt
   * @returns {Promise<Object|null>}
   */
  async approveLeaveRequest(id, status) {
    return await this.reviewLeaveRequest(id, status);
  }
}

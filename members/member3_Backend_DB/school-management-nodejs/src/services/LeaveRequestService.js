/** Tầng nghiệp vụ ứng dụng. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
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
  async _resolveStudentForParent(parentUserId, studentCode) {
    if (!parentUserId || !this.parentStudentRepo) return null;
    return await this.parentStudentRepo.findPrimaryStudentByParentUserId(parentUserId, studentCode);
  }

  /**
   * Gửi mới một đơn xin nghỉ phép (tự động điền thông tin học sinh chuẩn xác cho Phụ huynh/Học sinh)
   * @async
   * @param {Object} data - Thông tin đơn xin nghỉ phép
   * @returns {Promise<Object>}
   */
  async submitLeaveRequest(data) {
    const payload = { ...data };
    const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
    if (![payload.fromDate, payload.toDate].every((date) => typeof date === 'string' && dayPattern.test(date)) ||
        payload.fromDate > payload.toDate || Date.parse(payload.toDate) - Date.parse(payload.fromDate) > 366 * 86400000 ||
        typeof payload.reason !== 'string' || !payload.reason.trim() || payload.reason.length > 2000) {
      throw new Error('Kiểm tra khoảng ngày nghỉ và lý do.');
    }
    if (payload.attachmentUrl) {
      // Chỉ nhận ảnh nhị phân có chữ ký phù hợp; dữ liệu ảnh chỉ được trả qua API đã kiểm tra phạm vi đơn.
      const match = typeof payload.attachmentUrl === 'string' &&
        /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(payload.attachmentUrl);
      if (!match || match[2].length > 1398104) throw new Error('Ảnh minh chứng phải là PNG, JPEG hoặc WebP tối đa 1 MB.');
      const image = Buffer.from(match[2], 'base64');
      const signatures = {
        png: image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
        jpeg: image.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')),
        webp: image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP',
      };
      if (!signatures[match[1]]) throw new Error('Nội dung ảnh minh chứng không hợp lệ.');
    }

    // Bước 1: Nếu người gửi là Phụ huynh (có parentUserId), tự động lấy thông tin con em liên kết
    if (payload.parentUserId) {
      const student = await this._resolveStudentForParent(payload.parentUserId, payload.studentCode);
      // Từ chối ngay nếu quan hệ đã bị thu hồi sau bước xác thực.
      if (!student) throw new Error('Phụ huynh không có quyền gửi đơn cho học sinh này.');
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
  async reviewLeaveRequest(id, status, review = {}) {
    const note = typeof review.reviewNote === 'string' ? review.reviewNote.trim() : '';
    if (!['APPROVED', 'REJECTED'].includes(status) || note.length > 2000)
      throw Object.assign(new Error('Trạng thái hoặc ghi chú duyệt không hợp lệ.'), { statusCode: 400 });
    return this.leaveRequestRepo.updateStatus(id, status, { ...review, reviewNote: note || null });
  }

  /**
   * Bí danh tương thích cho phê duyệt/từ chối đơn xin nghỉ phép từ Controller
   * @async
   * @param {number|string} id - ID đơn xin nghỉ phép
   * @param {'APPROVED'|'REJECTED'|string} status - Trạng thái phê duyệt
   * @returns {Promise<Object|null>}
   */
  async approveLeaveRequest(id, status, review) {
    return this.reviewLeaveRequest(id, status, review);
  }
}

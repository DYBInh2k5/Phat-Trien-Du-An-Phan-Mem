/** Tầng HTTP và lắp ráp Express. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/LeaveRequestController.js
 * Vai trò: Bộ Điều Khiển HTTP Đơn Xin Nghỉ Phép Học Sinh (LeaveRequest Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class + Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp LeaveRequestController - Xử lý yêu cầu HTTP nộp và phê duyệt đơn xin nghỉ học
 */
export class LeaveRequestController {
  /**
   * Khởi tạo LeaveRequestController với LeaveRequestService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.leaveRequestService - Dịch vụ nghiệp vụ đơn xin nghỉ học
   */
  constructor({ leaveRequestService }) {
    this.leaveRequestService = leaveRequestService;
  }

  /**
   * GET /api/leave-requests - Lấy danh sách đơn xin nghỉ phép
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getLeaveRequests(req, res) {
    try {
      const studentCode = req.ownStudent?.student_code ?? req.parentStudent?.studentCode;
      const requests = await this.leaveRequestService.getLeaveRequests(studentCode ? { studentCode } :
        req.gvcnClassName ? { className: req.gvcnClassName } : req.query);
      return res.json(requests);
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/leave-requests - Gửi mới đơn xin nghỉ học
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async submitLeaveRequest(req, res) {
    try {
      const data = { ...(req.body ?? {}) };

      if (req.ownStudent) {
        delete data.parentUserId;
        Object.assign(data, { studentId: req.ownStudent.id, studentCode: req.ownStudent.student_code, studentName: req.ownStudent.full_name, className: req.ownStudent.class_name });
      }
      if (req.user?.id && req.user?.role === 'PH') {
        data.parentUserId = req.user.id;
      }

      const created = await this.leaveRequestService.submitLeaveRequest(data);
      return res.status(201).json({
        success: true,
        message: 'Đã nộp đơn xin nghỉ học thành công!',
        data: created,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/leave-requests/:id/approve - Phê duyệt hoặc từ chối đơn xin nghỉ học
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async approveLeaveRequest(req, res) {
    try {
      const { status } = req.query;
      const updated = await this.leaveRequestService.approveLeaveRequest(req.params.id, status || 'APPROVED', {
        username: req.user.username, reviewNote: req.body?.reviewNote,
      });
      if (!updated) return res.status(404).json({ message: 'Không tìm thấy đơn nghỉ.' });
      return res.json({
        success: true,
        message: 'Đã cập nhật trạng thái đơn xin nghỉ học thành công!',
        data: updated,
      });
    } catch (err) {
      return res.status(err.statusCode ?? 400).json({ success: false, message: err.message });
    }
  }
}

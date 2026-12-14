/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/AuditLogController.js
 * Vai trò: Bộ Điều Khiển HTTP Nhật Ký Kiểm Toán Tập Trung (AuditLog Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày tạo: 02/12/2026 (PBI-75: Tách route inline /api/audit-logs khỏi server.js)
 * Mô tả:
 *   - Cung cấp API GET /api/audit-logs dành riêng cho Ban Giám Hiệu giám sát nhật ký hệ thống.
 * ==============================================================================
 */

/**
 * Lớp AuditLogController - Xử lý yêu cầu HTTP tra cứu nhật ký kiểm toán
 */
export class AuditLogController {
  /**
   * Khởi tạo AuditLogController với AuditLogService được tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.auditLogService - Dịch vụ nghiệp vụ nhật ký kiểm toán
   */
  constructor({ auditLogService }) {
    this.auditLogService = auditLogService;
  }

  /**
   * GET /api/audit-logs
   * Trả về danh sách nhật ký kiểm toán có lọc theo query string
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getAuditLogs(req, res) {
    try {
      const logs = await this.auditLogService.getAuditLogs(req.query);
      if (req.query.page) return res.json({ success: true, count: logs.data.length, ...logs });
      return res.json({ success: true, count: logs.length, data: logs });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

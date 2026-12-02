/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/SettingsController.js
 * Vai trò: Bộ Điều Khiển HTTP Cấu Hình Hệ Thống & Phân Quyền (Settings Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuẩn hóa từ Object Literal sang Instance Class + Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp SettingsController - Xử lý yêu cầu HTTP đọc/ghi ma trận phân quyền hệ thống
 */
export class SettingsController {
  /**
   * Khởi tạo SettingsController với SettingsService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.settingsService - Dịch vụ cấu hình hệ thống
   */
  constructor({ settingsService }) {
    this.settingsService = settingsService;
  }

  /**
   * GET /api/settings/permissions - Đọc ma trận phân quyền hiện hành
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getPermissions(req, res) {
    try {
      const permissions = await this.settingsService.getPermissions();
      return res.json({ success: true, data: permissions });
    } catch (err) {
      console.error('[SettingsController] getPermissions error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Lỗi server' });
    }
  }

  /**
   * PUT /api/settings/permissions - Lưu ma trận phân quyền mới (chỉ BGH)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async savePermissions(req, res) {
    try {
      const { matrix } = req.body ?? {};
      if (!matrix) {
        return res.status(400).json({ success: false, message: 'Thiếu trường matrix' });
      }
      const saved = await this.settingsService.savePermissions(matrix);
      return res.json({ success: true, data: saved });
    } catch (err) {
      console.error('[SettingsController] savePermissions error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Lỗi server' });
    }
  }
}

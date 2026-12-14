/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/NotificationController.js
 * Vai trò: Bộ Điều Khiển HTTP Thông Báo Nhà Trường (Notification Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class + Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp NotificationController - Xử lý các điểm cuối HTTP đọc và phát sóng thông báo
 */
export class NotificationController {
  /**
   * Khởi tạo NotificationController với NotificationService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.notificationService - Dịch vụ nghiệp vụ thông báo
   */
  constructor({ notificationService }) {
    this.notificationService = notificationService;
  }

  /**
   * PATCH /api/notifications/read-all - Đánh dấu tất cả thông báo chưa đọc là đã đọc
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async markAllRead(req, res) {
    try {
      const username = req.user?.username;
      const role     = req.user?.role;
      const count    = await this.notificationService.markAllRead(username, role);
      return res.json({ success: true, updatedCount: count });
    } catch (err) {
      console.error('[NotificationController] markAllRead error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/notifications/broadcast - BGH phát sóng thông báo theo Khối/Lớp/Vai trò
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async broadcast(req, res) {
    try {
      const { title, content, targetGrade, targetRole, specificClass, relatedSemester } = req.body ?? {};
      const notification = await this.notificationService.broadcast({
        title,
        content,
        senderId:   req.user?.id,
        senderRole: req.user?.role ?? 'BGH',
        targetGrade,
        targetRole,
        specificClass,
        relatedSemester,
      });
      return res.status(201).json({ success: true, data: notification });
    } catch (err) {
      if (err.code === 'INVALID_INPUT') {
        return res.status(400).json({ success: false, message: err.message, code: err.code });
      }
      console.error('[NotificationController] broadcast error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/notifications - Lấy danh sách thông báo của người dùng đang đăng nhập
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getNotifications(req, res) {
    try {
      const username = req.user?.username;
      const role     = req.user?.role;
      const data = await this.notificationService.getForUser(username, role);
      return res.json({ success: true, data });
    } catch (err) {
      console.error('[NotificationController] getNotifications error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PATCH /api/notifications/:id/read - Đánh dấu một thông báo cụ thể đã đọc
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async markRead(req, res) {
    try {
      const { id } = req.params;
      const updated = await this.notificationService.markRead(id, req.user);
      if (!updated) return res.status(404).json({ success: false, message: 'Không tìm thấy thông báo.' });
      return res.json({ success: true });
    } catch (err) {
      console.error('[NotificationController] markRead error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/notifications/unread-count - Lấy số lượng thông báo chưa đọc
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getUnreadCount(req, res) {
    try {
      const username = req.user?.username;
      const role     = req.user?.role;
      const count = await this.notificationService.getUnreadCount(username, role);
      return res.json({ success: true, count });
    } catch (err) {
      console.error('[NotificationController] getUnreadCount error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/CommunicationController.js
 * Vai trò: Bộ Điều Khiển HTTP Sổ Liên Lạc Điện Tử (Communication Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class + Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp CommunicationController - Xử lý các điểm cuối HTTP trao đổi Phụ huynh - GVCN - BGH
 */
export class CommunicationController {
  /**
   * Khởi tạo CommunicationController với CommunicationService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.communicationService - Dịch vụ sổ liên lạc điện tử
   */
  constructor({ communicationService }) {
    this.communicationService = communicationService;
  }

  /**
   * GET /api/communication/contacts - Lấy danh bạ liên hệ theo vai trò người dùng
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getContacts(req, res) {
    try {
      const data = await this.communicationService.getContacts(req.user);
      return res.json({ success: true, data });
    } catch (err) {
      console.error('[CommunicationController] getContacts error:', err);
      const status = err.status || 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/communication/page-data - Lấy dữ liệu lớp và thông báo được phép xem
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getPageData(req, res) {
    try {
      const { className } = req.query;
      const data = await this.communicationService.getPageData(className || null, req.user);
      return res.json({ success: true, ...data });
    } catch (err) {
      console.error('[CommunicationController] getPageData error:', err);
      const status = err.status || 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/communication/students - Lấy danh sách học sinh/phụ huynh của lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getStudents(req, res) {
    try {
      const { className } = req.query;
      if (!className) {
        return res.status(400).json({ success: false, message: 'Thiếu tham số className' });
      }
      const students = await this.communicationService.getStudentsByClass(className, req.user);
      return res.json({ success: true, data: students });
    } catch (err) {
      console.error('[CommunicationController] getStudents error:', err);
      const status = err.status || 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/communication/notifications - Gửi thông báo lớp học mới (chỉ BGH/GVCN)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async sendNotification(req, res) {
    try {
      const { title, content, type, senderId, recipients } = req.body ?? {};
      const notif = await this.communicationService.sendNotification({
        title, content, type, senderId, recipients, user: req.user,
      });
      return res.status(201).json({ success: true, data: notif });
    } catch (err) {
      console.error('[CommunicationController] sendNotification error:', err);
      const status = err.status || (err.message.startsWith('Thiếu') ? 400 : 500);
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/communication/messages - Lấy luồng tin nhắn trao đổi của một học sinh
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getThread(req, res) {
    try {
      const { studentId, conversationType } = req.query;
      if (!studentId) {
        return res.status(400).json({ success: false, message: 'Thiếu tham số studentId' });
      }
      const messages = await this.communicationService.getThread(
        studentId,
        conversationType || 'GVCN',
        req.user
      );
      return res.json({ success: true, data: messages });
    } catch (err) {
      console.error('[CommunicationController] getThread error:', err);
      const status = err.status || 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/communication/messages - Gửi tin nhắn mới vào luồng trao đổi
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async sendMessage(req, res) {
    try {
      const { studentId, className, fromRole, message, conversationType } = req.body ?? {};
      const msg = await this.communicationService.sendMessage({
        studentId,
        className,
        fromRole,
        message,
        conversationType: conversationType || 'GVCN',
        user: req.user,
      });
      return res.status(201).json({ success: true, data: msg });
    } catch (err) {
      console.error('[CommunicationController] sendMessage error:', err);
      const status = err.status || (err.message.startsWith('Thiếu') ? 400 : 500);
      return res.status(status).json({ success: false, message: err.message });
    }
  }
}

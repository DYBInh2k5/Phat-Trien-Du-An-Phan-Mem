/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/NotificationService.js
 * Vai trò: Tầng Nghiệp Vụ Thông Báo Toàn Trường & Đọc Tin Nhắn (Notification Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, gỡ import cứng NotificationRepository)
 * Mô tả:
 *   - Xử lý phát sóng thông báo nhóm đối tượng (BGH Broadcast), gửi thông báo đơn lẻ,
 *     đánh dấu đã đọc / đọc tất cả và đếm số thông báo chưa đọc.
 * ==============================================================================
 */

/**
 * Lớp NotificationService - Điều phối nghiệp vụ thông báo nội bộ nhà trường
 */
export class NotificationService {
  /**
   * Khởi tạo NotificationService với NotificationRepository tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc nghiệp vụ
   * @param {Object} deps.notificationRepo - Kho dữ liệu thông báo
   */
  constructor({ notificationRepo }) {
    this.notificationRepo = notificationRepo;
  }

  /**
   * Đánh dấu toàn bộ thông báo chưa đọc của người dùng là đã đọc
   * @async
   * @param {string} username - Tên đăng nhập
   * @param {string} role - Vai trò người dùng
   * @returns {Promise<number>} Số lượng thông báo được cập nhật
   */
  async markAllRead(username, role) {
    return this.notificationRepo.markAllRead(username, role);
  }

  /**
   * Ban Giám Hiệu phát sóng (Broadcast) thông báo theo Khối / Lớp / Vai trò
   * @async
   * @param {Object} opts - Nội dung và phạm vi người nhận thông báo
   * @returns {Promise<Object>}
   * @throws {Error} Kèm mã 'INVALID_INPUT' khi thiếu tiêu đề hoặc nhóm người nhận
   */
  async broadcast({ title, content, senderId, senderRole, targetGrade, targetRole, specificClass, relatedSemester }) {
    if (!title?.trim()) {
      const err = new Error('Tiêu đề thông báo không được để trống.');
      err.code = 'INVALID_INPUT';
      throw err;
    }

    const recipients = new Set(['BGH']);

    if (targetRole && targetRole !== 'ALL') {
      recipients.add(targetRole);
    } else if (targetRole === 'ALL') {
      ['GV', 'GVCN', 'HS', 'PH', 'BGH'].forEach((r) => recipients.add(r));
    }

    if (targetGrade) {
      recipients.add(`grade_${targetGrade}`);
    }

    if (specificClass && specificClass.trim()) {
      recipients.add(specificClass.trim());
    }

    if (recipients.size === 1 && recipients.has('BGH') && !targetRole && !targetGrade && !specificClass) {
      const err = new Error('Vui lòng chọn ít nhất một nhóm nhận thông báo (Khối/Lớp/Vai trò).');
      err.code = 'INVALID_INPUT';
      throw err;
    }

    return this.notificationRepo.insertBroadcast({
      title:           title.trim(),
      content:         content?.trim() ?? null,
      type:            'broadcast',
      senderId,
      senderRole,
      recipients:      [...recipients],
      relatedClass:    specificClass?.trim() ?? null,
      relatedSemester: relatedSemester ?? null,
      targetGrade:     targetGrade ?? null,
      targetRole:      targetRole  ?? null,
    });
  }

  /**
   * Tạo và gửi một thông báo đơn lẻ
   * @async
   * @param {Object} opts - Thông tin thông báo
   * @returns {Promise<Object>}
   */
  async notify({ title, content, type, senderId, senderRole, recipients, relatedClass, relatedSemester }) {
    return this.notificationRepo.insert({
      title,
      content,
      type,
      senderId,
      senderRole,
      recipients,
      relatedClass,
      relatedSemester,
    });
  }

  /**
   * Lấy danh sách thông báo của người dùng theo username hoặc vai trò
   * @async
   * @param {string} username - Tên đăng nhập
   * @param {string} role - Vai trò
   * @returns {Promise<Array<Object>>}
   */
  async getForUser(username, role) {
    const rows = await this.notificationRepo.findByRecipient(username, role);
    return rows.map((row) => ({
      id:              row.id,
      title:           row.title,
      content:         row.content,
      type:            row.type,
      senderId:        row.sender_id,
      senderRole:      row.sender_role,
      relatedClass:    row.related_class,
      relatedSemester: row.related_semester,
      sentAt:          row.sent_at,
      readAt:          row.read_at,
    }));
  }

  /**
   * Đánh dấu đã đọc một thông báo cụ thể theo ID
   * @async
   * @param {number|string} id - ID thông báo
   * @returns {Promise<Object|null>}
   */
  async markRead(id, recipient = null) {
    return this.notificationRepo.markRead(id, recipient);
  }

  /**
   * Đếm số lượng thông báo chưa đọc của người dùng
   * @async
   * @param {string} username - Tên đăng nhập
   * @param {string} role - Vai trò
   * @returns {Promise<number>}
   */
  async getUnreadCount(username, role) {
    const raw = await this.notificationRepo.findUnreadCount(username, role);
    return parseInt(raw, 10) || 0;
  }
}

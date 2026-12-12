/**
 * Điều phối email nhắc học phí, tầng nghiệp vụ.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 12/12/2026.
 */
import { tuitionLocalDay } from '../entities/Tuition.js';

/** Gửi bản tổng hợp một lần mỗi ngày theo tài khoản phụ huynh. */
export class TuitionReminderService {
  /**
   * Nhận kho học phí và cổng gửi thư hiện có của hệ thống.
   * @param {Object} deps - Kho học phí và dịch vụ email.
   */
  constructor({ tuitionRepo, emailGateway }) {
    this.tuitionRepo = tuitionRepo;
    this.emailGateway = emailGateway;
  }

  /**
   * Đọc danh sách đến hạn sớm, giữ lượt gửi và tổng hợp các khoản theo phụ huynh.
   * @param {Date} [now] - Đồng hồ dùng để xác định ngày Việt Nam.
   * @returns {Promise<{day: string, sent: number, failed: number, skipped: number}>} Kết quả chạy tác vụ.
   * @throws {Error} Khi kho dữ liệu không khả dụng.
   */
  async run(now = new Date()) {
    const day = tuitionLocalDay(now);
    const candidates = await this.tuitionRepo.findDueReminders(day);
    const parents = [...new Set(candidates.map((row) => row.parent_id))];
    const report = { day, sent: 0, failed: 0, skipped: 0 };

    // Giới hạn số kết nối SMTP song song, mỗi lượt có khóa duy nhất ở PostgreSQL.
    for (let i = 0; i < parents.length; i += 5) {
      const results = await Promise.all(parents.slice(i, i + 5).map((id) => this.sendForParent(id, day)));
      for (const result of results) report[result]++;
    }
    return report;
  }

  /**
   * Kiểm tra lại công nợ trước gửi và ghi kết quả bền vững.
   * @param {number} parentId - Tài khoản nhận.
   * @param {string} day - Ngày giữ lượt gửi.
   * @returns {Promise<'sent'|'failed'|'skipped'>} Kết quả lượt gửi.
   */
  async sendForParent(parentId, day) {
    if (!(await this.tuitionRepo.claimReminder(parentId, day))) return 'skipped';
    let result = 'skipped';
    try {
      const items = await this.tuitionRepo.findDueReminders(day, parentId);
      if (items.length) {
        const { email, parent_name: parentName } = items[0];
        const message = await this.emailGateway.sendTuitionReminderEmail({ to: email, parentName, items });
        if (message?.rejected?.length) throw new Error('SMTP từ chối email.');
        result = 'sent';
      }
    } catch {
      // SMTP có thể nhận thư rồi mất kết nối; không gửi lại cùng ngày để tránh thư trùng.
      result = 'failed';
    }
    await this.tuitionRepo.finishReminder(parentId, day, result.toUpperCase());
    return result;
  }
}

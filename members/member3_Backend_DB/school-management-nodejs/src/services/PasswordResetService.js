/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/PasswordResetService.js
 * Vai trò: Tầng Nghiệp Vụ Khôi Phục & Đặt Lại Mật Khẩu (Password Reset Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Gỡ withTransaction từ config/db.js, chuyển sang Constructor DI + UnitOfWork)
 * Mô tả:
 *   - Phát hành token khôi phục mật khẩu 256-bit băm SHA-256 kèm giới hạn tần suất theo tài khoản.
 *   - Tiêu thụ token nguyên tử và tăng token_version để vô hiệu hóa mọi phiên JWT cũ trong giao dịch ACID.
 *   - Hoàn toàn độc lập khỏi tầng CSDL và thư viện gửi thư.
 * ==============================================================================
 */

import crypto from 'crypto';
import bcrypt from 'bcryptjs';

export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 24;

const TOKEN_TTL_MINUTES = 15;
const COOLDOWN_SECONDS = 60;      // tối thiểu 60 giây giữa 2 lần yêu cầu của cùng một tài khoản
const MAX_REQUESTS_PER_HOUR = 5;  // tối đa 5 yêu cầu/giờ cho mỗi tài khoản
const BCRYPT_ROUNDS = 10;         // khớp với hash hiện có ($2a$10$...)

/**
 * Băm token ngẫu nhiên 256-bit bằng SHA-256 để lưu trữ và tra cứu an toàn
 * @param {string} token - Chuỗi token thô 64 ký tự hex
 * @returns {string} Chuỗi băm SHA-256
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Lớp PasswordResetService - Điều phối luồng quên mật khẩu và đặt lại mật khẩu
 */
export class PasswordResetService {
  /**
   * Khởi tạo PasswordResetService qua Constructor DI
   * @param {Object} deps - Các phụ thuộc được tiêm vào
   * @param {Object} deps.userRepo - Kho dữ liệu người dùng
   * @param {Object} deps.tokenRepo - Kho dữ liệu token khôi phục mật khẩu
   * @param {Function} deps.unitOfWorkFactory - Hàm khởi tạo cá thể UnitOfWork mới cho mỗi giao dịch
   * @param {Object} deps.emailGateway - Dịch vụ gửi email hướng dẫn đặt lại mật khẩu
   */
  constructor({ userRepo, tokenRepo, unitOfWorkFactory, emailGateway }) {
    this.userRepo = userRepo;
    this.tokenRepo = tokenRepo;
    this.unitOfWorkFactory = unitOfWorkFactory;
    this.emailGateway = emailGateway;
  }

  /**
   * Xử lý yêu cầu quên mật khẩu. Không tiết lộ việc email có tồn tại trong hệ thống hay không
   * nhằm phòng chống tấn công dò quét danh tính (User Enumeration).
   * @async
   * @param {string} email - Địa chỉ email người dùng nhập
   * @returns {Promise<void>}
   */
  async requestReset(email) {
    const user = await this.userRepo.findByEmail(email);
    if (!user) return;

    // Kiểm tra giới hạn tần suất theo từng tài khoản (bổ trợ cho Rate Limiter theo IP)
    if ((await this.tokenRepo.countCreatedSince(user.id, COOLDOWN_SECONDS)) > 0) return;
    if ((await this.tokenRepo.countCreatedSince(user.id, 3600)) >= MAX_REQUESTS_PER_HOUR) return;

    const rawToken = crypto.randomBytes(32).toString('hex'); // 64 ký tự hex
    const tokenHash = hashToken(rawToken);

    // Thực thi thu hồi token cũ và tạo token mới trong một giao dịch nguyên tử UnitOfWork
    const uow = this.unitOfWorkFactory();
    await uow.execute(async (client) => {
      await this.tokenRepo.invalidateActiveByUser(user.id, client);
      await this.tokenRepo.create(
        { userId: user.id, tokenHash, ttlMinutes: TOKEN_TTL_MINUTES },
        client
      );
    });

    // Dọn dẹp bất đồng bộ các token quá hạn lâu ngày
    this.tokenRepo.deleteStale().catch(() => {});

    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
    const resetLink = `${frontendUrl}/reset-password?token=${rawToken}`;

    // Gửi email bất đồng bộ để tránh chênh lệch thời gian phản hồi (Timing Side-Channel)
    if (this.emailGateway) {
      this.emailGateway.sendPasswordResetEmail({
        to: user.email,
        fullName: user.full_name,
        resetLink,
        expiresInMinutes: TOKEN_TTL_MINUTES,
      }).catch((err) => {
        console.error('[PasswordReset] Gửi email thất bại:', err.message);
      });
    }
  }

  /**
   * Tiêu thụ token hợp lệ, cập nhật mật khẩu mới và thu hồi mọi phiên JWT cũ trong cùng giao dịch ACID
   * @async
   * @param {string} rawToken - Chuỗi token thô người dùng nhận qua email
   * @param {string} newPassword - Mật khẩu mới hợp lệ
   * @returns {Promise<boolean>} true nếu đặt lại thành công, false nếu token không hợp lệ/đã hết hạn
   */
  async resetPassword(rawToken, newPassword) {
    const tokenHash = hashToken(rawToken);
    // Băm mật khẩu trước khi mở giao dịch để không giữ kết nối CSDL trong lúc chạy bcrypt
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    const uow = this.unitOfWorkFactory();
    return uow.execute(async (client) => {
      const userId = await this.tokenRepo.consume(tokenHash, client);
      if (!userId) return false;

      const updated = await this.userRepo.updatePasswordAndRevokeSessions(userId, passwordHash, client);
      if (!updated) {
        throw new Error('User referenced by reset token no longer exists');
      }
      return true;
    });
  }
}

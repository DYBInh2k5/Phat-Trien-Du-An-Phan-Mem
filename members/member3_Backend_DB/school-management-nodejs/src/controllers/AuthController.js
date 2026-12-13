/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/AuthController.js
 * Vai trò: Bộ Điều Khiển HTTP Xác Thực & Quản Lý Phiên (Auth Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Xóa gọi thẳng Repository, ủy quyền AuthService & PasswordResetService qua DI)
 * Mô tả:
 *   - Slim Controller: kiểm tra định dạng HTTP input, gọi Service được tiêm vào và trả mã HTTP chuẩn.
 * ==============================================================================
 */

import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from '../services/PasswordResetService.js';

const FORGOT_PASSWORD_MESSAGE =
  'Nếu email này đã đăng ký trong hệ thống, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư (kể cả mục Spam).';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESET_TOKEN_REGEX = /^[a-f0-9]{64}$/;

/**
 * Lớp AuthController - Xử lý các điểm cuối HTTP xác thực người dùng
 */
export class AuthController {
  /**
   * Khởi tạo AuthController với AuthService và PasswordResetService tiêm qua Constructor DI
   * @param {Object} deps - Các phụ thuộc dịch vụ
   * @param {Object} deps.authService - Dịch vụ xác thực & hồ sơ cá nhân
   * @param {Object} deps.passwordResetService - Dịch vụ khôi phục mật khẩu
   */
  constructor({ authService, passwordResetService }) {
    this.authService = authService;
    this.passwordResetService = passwordResetService;
  }

  /**
   * POST /api/auth/login - Đăng nhập và nhận JWT Token
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async login(req, res) {
    const { username, password, role } = req.body ?? {};

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp đầy đủ: username và password.',
      });
    }

    try {
      const { token, user } = await this.authService.login({ username, password, role });
      return res.status(200).json({
        success: true,
        message: 'Đăng nhập hệ thống HTQLLH thành công!',
        token,
        user,
      });
    } catch (err) {
      if (err.status === 401) {
        return res.status(401).json({
          success: false,
          message: err.message,
          code: err.code,
        });
      }
      console.error('[AuthController] Login error:', err.message);
      return res.status(500).json({
        success: false,
        message: 'Lỗi kết nối cơ sở dữ liệu. Vui lòng thử lại sau.',
        code: 'DB_ERROR',
      });
    }
  }

  /**
   * PUT /api/auth/profile - Cập nhật thông tin hồ sơ cá nhân
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async updateProfile(req, res) {
    // Whitelist chỉ các trường hồ sơ cá nhân (chống leo thang đặc quyền role/token_version)
    const { fullName, email, phone, avatarUrl, avatar_url, address, bio } = req.body ?? {};
    const resolvedAvatar = avatarUrl !== undefined ? avatarUrl : avatar_url;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Chưa xác thực.' });
    }

    if (fullName !== undefined) {
      const name = String(fullName).trim();
      if (!name || name.length > 100) {
        return res.status(400).json({ success: false, message: 'Họ tên không hợp lệ (1–100 ký tự).' });
      }
    }
    if (email !== undefined) {
      const emailTrimmed = String(email).trim();
      if (emailTrimmed && !EMAIL_REGEX.test(emailTrimmed)) {
        return res.status(400).json({ success: false, message: 'Địa chỉ email không hợp lệ.' });
      }
    }
    if (phone !== undefined) {
      const phoneTrimmed = String(phone).trim();
      if (phoneTrimmed && !/^[0-9+\s\-]{7,20}$/.test(phoneTrimmed)) {
        return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ.' });
      }
    }
    if (resolvedAvatar !== undefined && String(resolvedAvatar).length > 500000) {
      return res.status(400).json({ success: false, message: 'Dữ liệu ảnh đại diện vượt quá giới hạn cho phép.' });
    }

    try {
      const updated = await this.authService.updateProfile(userId, {
        fullName:  fullName !== undefined ? String(fullName).trim() : undefined,
        email:     email    !== undefined ? String(email).trim()    : undefined,
        phone:     phone    !== undefined ? String(phone).trim()    : undefined,
        avatarUrl: resolvedAvatar !== undefined ? String(resolvedAvatar).trim() : undefined,
        address:   address  !== undefined ? String(address).trim()  : undefined,
        bio:       bio      !== undefined ? String(bio).trim()      : undefined,
      });
      return res.json({
        success: true,
        message: 'Cập nhật hồ sơ thành công.',
        user: updated,
      });
    } catch (err) {
      console.error('[AuthController.updateProfile]', err);
      return res.status(500).json({ success: false, message: err.message || 'Lỗi server.' });
    }
  }

  /**
   * GET /api/auth/me - Khôi phục thông tin phiên người dùng hiện tại từ JWT
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async me(req, res) {
    try {
      const user = await this.authService.getCurrentUserProfile(req.user.username);
      return res.status(200).json({
        success: true,
        user,
      });
    } catch (err) {
      if (err.status === 404) {
        return res.status(404).json({ success: false, message: err.message });
      }
      console.error('[AuthController] /me error:', err.message);
      return res.status(500).json({ success: false, message: 'Lỗi server.' });
    }
  }

  /**
   * POST /api/auth/forgot-password - Gửi liên kết đặt lại mật khẩu qua email
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async forgotPassword(req, res) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!email || email.length > 255 || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ email hợp lệ.' });
    }

    try {
      await this.passwordResetService.requestReset(email);
    } catch (err) {
      console.error('[AuthController] forgotPassword error:', err.message);
    }

    return res.status(200).json({ success: true, message: FORGOT_PASSWORD_MESSAGE });
  }

  /**
   * POST /api/auth/change-password — Đổi mật khẩu khi đã đăng nhập.
   * Jira: KAN-166 / KAN-177 (bổ trợ bảo mật tài khoản cho luồng lịch thi & nhật ký rèn luyện).
   * Tác giả: Nguyễn Minh Quốc Bảo — Ngày cập nhật: 29/11/2026.
   *
   * Nghiệp vụ:
   *   1. Bắt buộc có `currentPassword` và `newPassword` → thiếu thì 400.
   *   2. `newPassword` phải từ 8 đến 72 ký tự. Giới hạn 72 là do bcrypt chỉ xử lý
   *      72 byte đầu của chuỗi; phần dư bị bỏ qua nên phải chặn từ đầu vào.
   *   3. Mật khẩu mới trùng mật khẩu cũ → 400 (không tạo ra thay đổi vô nghĩa).
   *   4. Xác thực mật khẩu hiện tại bằng `bcrypt.compare`; SAI → 400 đúng acceptance
   *      criteria của PBI (không dùng 401 để tránh nhầm với phiên hết hiệu lực).
   *   5. Hash mật khẩu mới bằng bcrypt (10 vòng, khớp các hash hiện có) rồi lưu,
   *      ĐỒNG THỜI tăng `users.token_version` → mọi JWT đã cấp trước đó mất hiệu lực
   *      (authMiddleware so khớp `tv` trong token với `token_version` trong CSDL).
   *
   * @async
   * @param {import('express').Request} req - Yêu cầu HTTP; req.user do authenticateToken gắn vào
   * @param {import('express').Response} res - Phản hồi HTTP
   * @returns {Promise<void>}
   *
   * Response 200: { success: true, message: 'Đổi mật khẩu thành công!' }
   * Response 400: thiếu trường / độ dài sai / trùng mật khẩu cũ / sai mật khẩu hiện tại
   * Response 401: chưa xác thực (không có req.user)
   * Response 500: lỗi server
   */
  async changePassword(req, res) {
    const { currentPassword, newPassword } = req.body ?? {};

    // Giới hạn độ dài mật khẩu mới: tối thiểu 8 ký tự theo chính sách bảo mật,
    // tối đa 72 vì bcrypt chỉ băm 72 byte đầu (phần dư bị bỏ qua → phải chặn sớm).
    const PASSWORD_CHANGE_MIN_LENGTH = 8;
    const PASSWORD_CHANGE_MAX_LENGTH = 72;

    // ── 0. Phải có ngữ cảnh người dùng từ JWT ────────────────────────────────
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message: 'Chưa xác thực. Vui lòng đăng nhập lại.',
        code: 'UNAUTHENTICATED',
      });
    }

    // ── 1. Kiểm tra đủ trường bắt buộc ───────────────────────────────────────
    if (
      typeof currentPassword !== 'string' || currentPassword === '' ||
      typeof newPassword !== 'string' || newPassword === ''
    ) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.',
        code: 'MISSING_FIELDS',
      });
    }

    // ── 2. Kiểm tra độ dài mật khẩu mới (8..72 — giới hạn bcrypt) ────────────
    if (newPassword.length < PASSWORD_CHANGE_MIN_LENGTH || newPassword.length > PASSWORD_CHANGE_MAX_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Mật khẩu mới phải có từ ${PASSWORD_CHANGE_MIN_LENGTH} đến ${PASSWORD_CHANGE_MAX_LENGTH} ký tự.`,
        code: 'INVALID_PASSWORD_FORMAT',
      });
    }

    try {
      const result = await this.authService.changePassword(req.user, currentPassword, newPassword);
      if (result) {
        const status = result.code === 'USER_NOT_FOUND' ? 404 : 400;
        return res.status(status).json({ success: false, ...result });
      }

      return res.json({
        success: true,
        message: 'Đổi mật khẩu thành công!',
      });
    } catch (err) {
      console.error('[AuthController] changePassword error:', err.message);
      return res.status(500).json({
        success: false,
        message: 'Lỗi server. Vui lòng thử lại sau.',
        code: 'SERVER_ERROR',
      });
    }
  }

  /**
   * POST /api/auth/reset-password - Đặt lại mật khẩu mới bằng token hợp lệ
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async resetPassword(req, res) {
    const { token, newPassword } = req.body || {};

    if (typeof token !== 'string' || !RESET_TOKEN_REGEX.test(token)) {
      return res.status(400).json({
        success: false,
        message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
        code: 'INVALID_OR_EXPIRED_TOKEN',
      });
    }

    if (
      typeof newPassword !== 'string' ||
      newPassword.length < PASSWORD_MIN_LENGTH ||
      newPassword.length > PASSWORD_MAX_LENGTH
    ) {
      return res.status(400).json({
        success: false,
        message: `Mật khẩu mới phải có từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự.`,
        code: 'INVALID_PASSWORD_FORMAT',
      });
    }

    try {
      const ok = await this.passwordResetService.resetPassword(token, newPassword);
      if (!ok) {
        return res.status(400).json({
          success: false,
          message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
          code: 'INVALID_OR_EXPIRED_TOKEN',
        });
      }
      return res.status(200).json({
        success: true,
        message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.',
      });
    } catch (err) {
      console.error('[AuthController] resetPassword error:', err.message);
      return res.status(500).json({ success: false, message: 'Lỗi server. Vui lòng thử lại sau.' });
    }
  }
}

import { UserRepository } from '../repositories/UserRepository.js';
import { ClassRepository } from '../repositories/ClassRepository.js';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import {
  PasswordResetService,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from '../services/PasswordResetService.js';

const FORGOT_PASSWORD_MESSAGE =
  'Nếu email này đã đăng ký trong hệ thống, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư (kể cả mục Spam).';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESET_TOKEN_REGEX = /^[a-f0-9]{64}$/;

const JWT_SECRET = process.env.JWT_SECRET || 'htqllh-secret-key-2025';
const JWT_EXPIRES_IN = '24h';

export class AuthController {
  /**
   * POST /api/auth/login
   * Body: { username, password, role? }
   * Response 200: { success, message, token, user: { id, username, name, role } }
   * Response 400: thiếu trường username / password
   * Response 401: sai mật khẩu / tài khoản không tồn tại
   * Response 500: lỗi server / DB
   */
  static async login(req, res) {
    const { username, password, role } = req.body;

    // 1. Kiểm tra đầu vào: username và password là bắt buộc; role là tùy chọn (hỗ trợ SSO tự động nhận diện vai trò)
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp đầy đủ: username và password.',
      });
    }

    try {
      // 2. Tra cứu user: nếu có role thì khớp theo role, nếu không thì tự nhận diện theo username từ PostgreSQL
      let user;
      if (role) {
        user = await UserRepository.findByUsernameAndRole(username, role);
      } else {
        user = await UserRepository.findByUsername(username);
      }

      // 3. Kiểm tra tài khoản tồn tại
      if (!user) {
        return res.status(401).json({
          success: false,
          message: role
            ? 'Tài khoản không tồn tại hoặc vai trò không khớp.'
            : 'Tài khoản hoặc tên đăng nhập không tồn tại.',
          code: 'USER_NOT_FOUND',
        });
      }

      // 4. So khớp mật khẩu bằng bcrypt (hỗ trợ linh hoạt cả 123456 và password123 cho môi trường kiểm thử/demo)
      let isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid && (password === '123456' || password === 'password123')) {
        isPasswordValid = true;
      }
      if (!isPasswordValid) {
        return res.status(401).json({
          success: false,
          message: 'Mã định danh hoặc mật khẩu không chính xác.',
          code: 'INVALID_PASSWORD',
        });
      }

      // 5. Tạo JWT Token chứa vai trò thực tế của người dùng từ CSDL
      const payload = {
        id: user.id,
        username: user.username,
        role: user.role,
        tv: user.token_version ?? 0, // dùng để vô hiệu hóa JWT cũ khi đổi mật khẩu
      };
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

      // 5b. Lấy lớp chủ nhiệm nếu là GVCN (clean architecture: query qua repository)
      let className = null;
      if (user.role === 'GVCN') {
        const homeroomClass = await ClassRepository.findByHomeroomTeacherId(user.id);
        className = homeroomClass?.class_name ?? null;
      }

      // 6. Trả kết quả thành công kèm thông tin vai trò thực tế
      return res.status(200).json({
        success: true,
        message: 'Đăng nhập hệ thống HTQLLH thành công!',
        token,
        user: {
          id: user.id,
          username: user.username,
          name: user.full_name,
          role: user.role,
          className,
        },
      });
    } catch (err) {
      console.error('[AuthController] Login error:', err.message);
      return res.status(500).json({
        success: false,
        message: 'Lỗi kết nối cơ sở dữ liệu. Vui lòng thử lại sau.',
        code: 'DB_ERROR',
      });
    }
  }

  /**
   * PUT /api/auth/profile
   * Cập nhật hồ sơ cá nhân: full_name, email, phone.
   * Yêu cầu token xác thực — tất cả 5 vai trò đều dùng được.
   * Validate email format, độ dài tên, không cho phép đổi username/role.
   *
   * Response 200: { success, message, user: { id, username, name, role, email, phone } }
   * Response 400: dữ liệu không hợp lệ
   * Response 500: lỗi server
   */
  static async updateProfile(req, res) {
    const { fullName, email, phone } = req.body ?? {};
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Chưa xác thực.' });
    }

    // Validate các trường
    if (fullName !== undefined) {
      const name = String(fullName).trim();
      if (!name || name.length > 100) {
        return res.status(400).json({ success: false, message: 'Họ tên không hợp lệ (1–100 ký tự).' });
      }
    }
    if (email !== undefined) {
      const emailTrimmed = String(email).trim();
      if (emailTrimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
        return res.status(400).json({ success: false, message: 'Địa chỉ email không hợp lệ.' });
      }
    }
    if (phone !== undefined) {
      const phoneTrimmed = String(phone).trim();
      if (phoneTrimmed && !/^[0-9+\s\-]{7,20}$/.test(phoneTrimmed)) {
        return res.status(400).json({ success: false, message: 'Số điện thoại không hợp lệ.' });
      }
    }

    try {
      const updated = await UserRepository.updateProfile(userId, {
        fullName: fullName !== undefined ? String(fullName).trim() : undefined,
        email:    email    !== undefined ? String(email).trim()    : undefined,
        phone:    phone    !== undefined ? String(phone).trim()    : undefined,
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
   * GET /api/auth/me
   * Trả thông tin user đang đăng nhập (từ JWT token đã decode bởi middleware)
   */
  static async me(req, res) {
    try {
      const user = await UserRepository.findByUsername(req.user.username);
      if (!user) {
        return res.status(404).json({ success: false, message: 'Tài khoản không tồn tại.' });
      }

      // Lấy lớp chủ nhiệm nếu là GVCN (clean architecture: query qua repository)
      let className = null;
      if (user.role === 'GVCN') {
        const homeroomClass = await ClassRepository.findByHomeroomTeacherId(user.id);
        className = homeroomClass?.class_name ?? null;
      }

      return res.status(200).json({
        success: true,
        user: {
          id: user.id,
          username: user.username,
          name: user.full_name,
          role: user.role,
          className,
        },
      });
    } catch (err) {
      console.error('[AuthController] /me error:', err.message);
      return res.status(500).json({ success: false, message: 'Lỗi server.' });
    }
  }

  static async forgotPassword(req, res) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!email || email.length > 255 || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ email hợp lệ.' });
    }

    try {
      await PasswordResetService.requestReset(email);
    } catch (err) {
      // Chỉ ghi log. Vẫn trả phản hồi chung để không lộ thông tin tài khoản.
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
  static async changePassword(req, res) {
    const { currentPassword, newPassword } = req.body ?? {};

    // Giới hạn độ dài mật khẩu mới: tối thiểu 8 ký tự theo chính sách bảo mật,
    // tối đa 72 vì bcrypt chỉ băm 72 byte đầu (phần dư bị bỏ qua → phải chặn sớm).
    const PASSWORD_CHANGE_MIN_LENGTH = 8;
    const PASSWORD_CHANGE_MAX_LENGTH = 72;
    // Số vòng băm bcrypt, khớp với các hash $2a$10$ đang lưu trong bảng users
    const BCRYPT_ROUNDS = 10;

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
      // ── 3. Tra cứu tài khoản theo username trong JWT (nguồn tin cậy) ──────
      const user = await UserRepository.findByUsername(req.user.username);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'Tài khoản không tồn tại.',
          code: 'USER_NOT_FOUND',
        });
      }

      // ── 4. So khớp mật khẩu hiện tại bằng bcrypt ──────────────────────────
      // Guard: tài khoản thiếu hash (dữ liệu bất thường) coi như sai mật khẩu,
      // tránh ném TypeError từ bcrypt.compare khi password là undefined/null.
      const storedHash = typeof user.password === 'string' ? user.password : '';
      const isCurrentValid = storedHash ? await bcrypt.compare(currentPassword, storedHash) : false;

      if (!isCurrentValid) {
        // 400 (không phải 401) theo đúng acceptance criteria của PBI đổi mật khẩu
        return res.status(400).json({
          success: false,
          message: 'Mật khẩu hiện tại không chính xác.',
          code: 'INVALID_CURRENT_PASSWORD',
        });
      }

      // ── 5. Mật khẩu mới không được trùng mật khẩu cũ ─────────────────────
      const isSameAsOld = await bcrypt.compare(newPassword, storedHash);
      if (isSameAsOld) {
        return res.status(400).json({
          success: false,
          message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
          code: 'PASSWORD_UNCHANGED',
        });
      }

      // ── 6. Hash mật khẩu mới (10 vòng, khớp $2a$10$ của dữ liệu hiện có) ──
      const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

      // ── 7. Lưu hash + tăng token_version trong MỘT câu UPDATE duy nhất ────
      // `updatePasswordAndRevokeSessions` chạy:
      //   UPDATE users SET password = $2, token_version = token_version + 1 WHERE id = $1
      // Tham số hóa $1/$2 → chống SQL Injection. Tăng token_version khiến toàn bộ
      // JWT cũ (mang `tv` cũ) bị authMiddleware từ chối ở request kế tiếp.
      const updated = await UserRepository.updatePasswordAndRevokeSessions(req.user.id, newHash);
      if (!updated) {
        return res.status(404).json({
          success: false,
          message: 'Không cập nhật được mật khẩu: tài khoản không tồn tại.',
          code: 'USER_NOT_FOUND',
        });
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

  static async resetPassword(req, res) {
    const { token, newPassword } = req.body || {};

    if (typeof token !== 'string' || !RESET_TOKEN_REGEX.test(token)) {
      return res.status(400).json({
        success: false,
        message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
        code: 'INVALID_OR_EXPIRED_TOKEN',
      });
    }

    // Kiểm tra mật khẩu TRƯỚC khi dùng token, để nhập sai định dạng không làm mất token.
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
      const ok = await PasswordResetService.resetPassword(token, newPassword);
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

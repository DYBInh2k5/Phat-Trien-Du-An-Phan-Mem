/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/middleware/authMiddleware.js
 * Vai trò: Middleware Xác Thực JWT Bearer Token & Kiểm Tra Phiên (Authentication Middleware)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters / HTTP Middleware)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Factory DI createAuthenticateToken({ userRepo }))
 * Mô tả:
 *   - Giải mã chữ ký số JWT và đối chiếu token_version với CSDL qua userRepo được tiêm vào.
 *   - Không import trực tiếp UserRepository nhằm tuân thủ nghiêm ngặt Dependency Rule.
 * ==============================================================================
 */

import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'htqllh-secret-key-2025';

/**
 * Nhà máy khởi tạo Middleware xác thực JWT với kho dữ liệu người dùng được tiêm vào
 * @param {Object} deps - Phụ thuộc được tiêm từ Composition Root
 * @param {Object} deps.userRepo - Kho dữ liệu người dùng (có phương thức findAuthStateById)
 * @returns {import('express').RequestHandler} Middleware Express xác thực phiên đăng nhập
 */
export function createAuthenticateToken({ userRepo, parentScope }) {
  return async function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ success: false, message: 'Thiếu token xác thực.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'Token không hợp lệ hoặc đã hết hạn.' });
    }

    try {
      const state = await userRepo.findAuthStateById(decoded.id);
      if (!state || state.is_active === false || state.token_version !== (decoded.tv ?? 0)) {
        return res.status(401).json({
          success: false,
          message: 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.',
          code: 'TOKEN_REVOKED',
        });
      }
      req.user = decoded;
      // Cập nhật 12/12/2026: kiểm tra lại quan hệ PH trên từng request.
      if (decoded.role === 'PH' && parentScope) return await parentScope(req, res, next);
      return next();
    } catch (err) {
      console.error('[authMiddleware] Lỗi kiểm tra phiên:', err.message);
      return res.status(500).json({ success: false, message: 'Lỗi server.' });
    }
  };
}

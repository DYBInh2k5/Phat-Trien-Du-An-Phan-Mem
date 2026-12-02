/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/PasswordResetTokenRepository.js
 * Vai trò: Kho Dữ Liệu Token Khôi Phục Mật Khẩu (Password Reset Token Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class & hỗ trợ UnitOfWork client)
 * Mô tả:
 *   - Quản lý vòng đời token khôi phục mật khẩu với truy vấn SQL tham số hóa ($1, $2).
 *   - Cột `used_at` được dùng cho cả token đã sử dụng lẫn token bị thu hồi khi phát hành token mới.
 * ==============================================================================
 */

import { query } from '../config/db.js';

// Bộ thực thi mặc định chạy trực tiếp trên pool khi không truyền client của UnitOfWork
const defaultDb = { query };

/**
 * Trả về đối tượng thực thi truy vấn hợp lệ (ưu tiên client từ UnitOfWork nếu có)
 * @param {Object|null} [db] - Đối tượng client giao dịch hoặc null
 * @returns {{ query: Function }}
 */
function resolveExecutor(db) {
  return db && typeof db.query === 'function' ? db : defaultDb;
}

/**
 * Lớp PasswordResetTokenRepository - Quản lý bảng password_reset_tokens
 */
export class PasswordResetTokenRepository {
  /**
   * Tạo bản ghi token đặt lại mật khẩu mới (dùng đồng hồ PostgreSQL để tránh lệch múi giờ)
   * @async
   * @param {{ userId: number, tokenHash: string, ttlMinutes: number }} params - Thông tin token
   * @param {Object|null} [db=null] - Client giao dịch UnitOfWork (nếu có)
   * @returns {Promise<{ id: number, expires_at: string }>}
   */
  async create({ userId, tokenHash, ttlMinutes }, db = null) {
    const executor = resolveExecutor(db);
    const res = await executor.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + ($3::int * INTERVAL '1 minute'))
       RETURNING id, expires_at`,
      [userId, tokenHash, ttlMinutes]
    );
    return res.rows[0];
  }

  /**
   * Kiểm tra và đánh dấu token đã dùng trong cùng một câu lệnh nguyên tử (chống Race Condition).
   * @async
   * @param {string} tokenHash - Chuỗi băm SHA-256 của token
   * @param {Object|null} [db=null] - Client giao dịch UnitOfWork (nếu có)
   * @returns {Promise<number|null>} user_id nếu token hợp lệ, ngược lại trả về null
   */
  async consume(tokenHash, db = null) {
    const executor = resolveExecutor(db);
    const res = await executor.query(
      `UPDATE password_reset_tokens
          SET used_at = NOW()
        WHERE token_hash = $1
          AND used_at IS NULL
          AND expires_at > NOW()
        RETURNING user_id`,
      [tokenHash]
    );
    return res.rows[0]?.user_id ?? null;
  }

  /**
   * Vô hiệu hóa mọi token còn hiệu lực của một tài khoản người dùng
   * @async
   * @param {number} userId - ID người dùng
   * @param {Object|null} [db=null] - Client giao dịch UnitOfWork (nếu có)
   * @returns {Promise<void>}
   */
  async invalidateActiveByUser(userId, db = null) {
    const executor = resolveExecutor(db);
    await executor.query(
      `UPDATE password_reset_tokens
          SET used_at = NOW()
        WHERE user_id = $1 AND used_at IS NULL`,
      [userId]
    );
  }

  /**
   * Đếm số lượng token đã phát hành cho tài khoản trong khoảng `seconds` giây gần nhất
   * @async
   * @param {number} userId - ID người dùng
   * @param {number} seconds - Cửa sổ thời gian tính bằng giây
   * @param {Object|null} [db=null] - Client giao dịch UnitOfWork (nếu có)
   * @returns {Promise<number>}
   */
  async countCreatedSince(userId, seconds, db = null) {
    const executor = resolveExecutor(db);
    const res = await executor.query(
      `SELECT COUNT(*)::int AS total
         FROM password_reset_tokens
        WHERE user_id = $1
          AND created_at > NOW() - ($2::int * INTERVAL '1 second')`,
      [userId, seconds]
    );
    return res.rows[0].total;
  }

  /**
   * Dọn dẹp các token đã hết hạn trên 7 ngày để tối ưu dung lượng bảng
   * @async
   * @param {Object|null} [db=null] - Client giao dịch UnitOfWork (nếu có)
   * @returns {Promise<void>}
   */
  async deleteStale(db = null) {
    const executor = resolveExecutor(db);
    await executor.query(`DELETE FROM password_reset_tokens WHERE expires_at < NOW() - INTERVAL '7 days'`);
  }
}

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/SettingsRepository.js
 * Vai trò: Kho Dữ Liệu Cấu Hình Hệ Thống & Ma Trận Phân Quyền RBAC (Settings Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuẩn hóa từ Object Literal sang Instance Class)
 * Mô tả:
 *   - Thực thi truy vấn tham số hóa ($1, $2) đọc/ghi cấu hình JSONB trên bảng system_settings.
 * ==============================================================================
 */

import { query } from '../config/db.js';

/**
 * Lớp SettingsRepository - Quản lý cấu hình hệ thống trong PostgreSQL
 */
export class SettingsRepository {
  /**
   * Lấy giá trị cấu hình theo khóa (key)
   * @async
   * @param {string} key - Khóa cấu hình (ví dụ: 'permissions')
   * @returns {Promise<any|null>} Giá trị cấu hình JSON hoặc null nếu chưa tồn tại
   */
  async getByKey(key) {
    const result = await query(
      'SELECT value FROM system_settings WHERE key = $1',
      [key]
    );
    return result.rows[0]?.value ?? null;
  }

  /**
   * Thêm mới hoặc cập nhật giá trị cấu hình theo khóa (key)
   * @async
   * @param {string} key - Khóa cấu hình
   * @param {any} value - Đối tượng dữ liệu cấu hình cần lưu dạng JSON
   * @returns {Promise<void>}
   */
  async upsert(key, value) {
    await query(
      `INSERT INTO system_settings (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
      [key, JSON.stringify(value)]
    );
  }
}

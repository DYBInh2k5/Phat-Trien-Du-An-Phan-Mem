/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/SettingsService.js
 * Vai trò: Tầng Nghiệp Vụ Cấu Hình Hệ Thống & Phân Quyền Động (Settings Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuẩn hóa từ Object Literal sang Instance Class + Constructor DI)
 * Mô tả:
 *   - Đọc/lưu ma trận phân quyền RBAC 5 vai trò (GV, GVCN, BGH, PH, HS).
 *   - Trả về bản sao sâu (deep clone) của DEFAULT_PERMISSIONS để chống đột biến trạng thái (immutability).
 *   - Đảm bảo vai trò BGH luôn giữ quyền truy cập trang cài đặt hệ thống (settings.BGH = true).
 * ==============================================================================
 */

const DEFAULT_PERMISSIONS = {
  gradebook:  { GV: true,  GVCN: true,  BGH: true,  PH: false, HS: false },
  attendance: { GV: true,  GVCN: true,  BGH: true,  PH: false, HS: false },
  schedule:   { GV: true,  GVCN: true,  BGH: true,  PH: true,  HS: true  },
  reports:    { GV: false, GVCN: false, BGH: true,  PH: false, HS: false },
  settings:   { GV: false, GVCN: false, BGH: true,  PH: false, HS: false },
};

/**
 * Tạo bản sao sâu của ma trận phân quyền mặc định để tránh bị chỉnh sửa ngoài ý muốn
 * @returns {Object} Bản sao độc lập của DEFAULT_PERMISSIONS
 */
function cloneDefaultPermissions() {
  return JSON.parse(JSON.stringify(DEFAULT_PERMISSIONS));
}

/**
 * Lớp SettingsService - Quản lý cấu hình phân quyền hệ thống
 */
export class SettingsService {
  /**
   * Khởi tạo SettingsService với SettingsRepository tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc nghiệp vụ
   * @param {Object} deps.settingsRepo - Kho dữ liệu cấu hình hệ thống
   */
  constructor({ settingsRepo }) {
    this.settingsRepo = settingsRepo;
  }

  /**
   * Lấy ma trận phân quyền hiện hành (tự động fallback về mặc định nếu DB chưa có hoặc lỗi)
   * @async
   * @returns {Promise<Object>} Ma trận phân quyền 5 phân hệ × 5 vai trò
   */
  async getPermissions() {
    try {
      const stored = await this.settingsRepo.getByKey('permissions');
      if (stored && typeof stored === 'object') return stored;
    } catch (err) {
      console.warn('[SettingsService] Could not load permissions from DB, using defaults:', err.message);
    }
    return cloneDefaultPermissions();
  }

  /**
   * Kiểm tra và lưu ma trận phân quyền mới (luôn cưỡng chế quyền BGH tại phân hệ settings)
   * @async
   * @param {Object} matrix - Ma trận phân quyền cần lưu
   * @returns {Promise<Object>} Ma trận sau khi chuẩn hóa và lưu
   * @throws {Error} Khi tham số matrix không phải đối tượng hợp lệ
   */
  async savePermissions(matrix) {
    if (!matrix || typeof matrix !== 'object' || Array.isArray(matrix)) {
      throw new Error('Invalid permissions matrix');
    }
    // Quy tắc bảo toàn quyền tối cao: BGH không bao giờ tự khóa quyền truy cập cài đặt của mình
    if (matrix.settings) {
      matrix.settings.BGH = true;
    }
    await this.settingsRepo.upsert('permissions', matrix);
    return matrix;
  }
}

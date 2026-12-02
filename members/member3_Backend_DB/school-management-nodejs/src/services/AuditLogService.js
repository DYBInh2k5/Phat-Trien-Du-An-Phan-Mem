/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/AuditLogService.js
 * Vai trò: Tầng Nghiệp Vụ Truy Vết Nhật Ký Kiểm Toán Tập Trung (AuditLog Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày tạo: 02/12/2026 (PBI-75: Tách route inline /api/audit-logs khỏi server.js)
 * Mô tả:
 *   - Phục vụ Ban Giám Hiệu tra cứu và thanh tra lịch sử thao tác nhạy cảm (sửa điểm, khóa sổ, học phí).
 *   - Nhận auditLogger qua Constructor DI, không import trực tiếp AuditLogger hay CSDL.
 * ==============================================================================
 */

/**
 * Lớp AuditLogService - Điều phối tra cứu nhật ký kiểm toán hệ thống
 */
export class AuditLogService {
  /**
   * Khởi tạo AuditLogService với auditLogger được tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.auditLogger - Bộ ghi và truy xuất nhật ký kiểm toán
   */
  constructor({ auditLogger }) {
    this.auditLogger = auditLogger;
  }

  /**
   * Truy xuất danh sách nhật ký kiểm toán theo bộ lọc truy vấn
   * @async
   * @param {Object} [filter={}] - Bộ lọc ({ action, user, entity, limit })
   * @returns {Promise<Array<Object>>}
   */
  async getAuditLogs(filter = {}) {
    return await this.auditLogger.getAuditLogsFromDB(filter);
  }
}

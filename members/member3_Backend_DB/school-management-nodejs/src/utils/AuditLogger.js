/** Tầng hạ tầng kiểm toán. Ghi sự kiện và truy vấn nhật ký với bộ lọc và phân trang.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/utils/AuditLogger.js
 * Vai trò: Dịch Vụ Ghi Vết Kiểm Toán Học Vụ Tập Trung (Centralized Audit Logger)
 * Tiêu chuẩn bảo mật: Tính toàn vẹn và trách nhiệm giải trình (Accountability & Non-repudiation)
 * Nghiệp vụ quan trọng:
 *   - Ghi lại lịch sử mỗi khi có hành vi chỉnh sửa điểm số học sinh (ai sửa, lúc mấy giờ, từ điểm nào sang điểm nào).
 *   - Ghi lại các sự kiện phê duyệt đơn xin phép của Giáo viên Chủ nhiệm hoặc Ban Giám Hiệu.
 *   - Lưu trữ địa chỉ IP máy trạm thực hiện thao tác để phục vụ đối soát, thanh tra học vụ.
 * ==============================================================================
 */

import { querySafe } from '../config/db.js';

// Bộ nhớ nhật ký kiểm toán trong phiên làm việc
const auditLogs = [];

/**
 * Lớp AuditLogger - Ghi nhận và truy vấn nhật ký kiểm toán hệ thống
 */
export class AuditLogger {
  /**
   * Ghi nhận một sự kiện kiểm toán mới (Hỗ trợ cả định dạng Object hoặc các tham số rời)
   * @param {Object|string} entryOrUser - Dữ liệu sự kiện dạng Object hoặc đối tượng người dùng
   * @param {string} [actionArg] - Hành động thực hiện (nếu truyền dạng tham số rời)
   * @param {string} [entityArg] - Tên thực thể bị tác động (nếu truyền dạng tham số rời)
   * @param {number|string} [entityIdArg] - ID thực thể bị tác động
   * @param {Object} [extraArg={}] - Thông tin bổ sung / giá trị mới
   * @returns {Object} Bản ghi kiểm toán vừa tạo
   */
  static log(entryOrUser, actionArg, entityArg, entityIdArg, extraArg = {}) {
    let action, user, role, entity, entityId, previousValue, newValue, ipAddress;

    if (entryOrUser && typeof entryOrUser === 'object' && entryOrUser.action) {
      // Kiểu 1: Truyền đối tượng cấu hình { action, user, role, entity, entityId, previousValue, newValue, ipAddress }
      ({ action, user, role, entity, entityId, previousValue, newValue, ipAddress } = entryOrUser);
    } else {
      // Kiểu 2: Truyền tham số rời (userObj, action, entity, entityId, extra)
      const userObj = entryOrUser || {};
      user = userObj.username || userObj.user || userObj.name || 'system';
      role = userObj.role || 'SYSTEM';
      action = actionArg || 'UNKNOWN_ACTION';
      entity = entityArg || 'general';
      entityId = entityIdArg ?? 'N/A';
      newValue = extraArg.newValue !== undefined ? extraArg.newValue : extraArg;
      previousValue = extraArg.previousValue || null;
      ipAddress = extraArg.ipAddress || userObj.ipAddress || '127.0.0.1';
    }

    const logEntry = {
      id: auditLogs.length + 1,
      timestamp: new Date().toISOString(), // Dấu thời gian ISO 8601 chuẩn quốc tế
      action,
      user,
      role,
      entity,
      entityId,
      previousValue: previousValue || null,
      newValue: newValue || null,
      ipAddress: ipAddress || '127.0.0.1'
    };

    auditLogs.push(logEntry);
    console.log(`[AUDIT LOG] [${logEntry.timestamp}] Người dùng "${user}" (${role}) thực hiện "${action}" trên ${entity} #${entityId}`);

    // Bất đồng bộ ghi nhận vào bảng audit_logs trong PostgreSQL để lưu trữ vĩnh viễn (Append-Only)
    querySafe(`
      INSERT INTO audit_logs (timestamp, action, username, role, entity, entity_id, previous_value, new_value, ip_address)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    `, [
      logEntry.timestamp,
      action,
      user,
      role,
      entity,
      String(entityId),
      previousValue !== null ? JSON.stringify(previousValue) : null,
      newValue !== null ? JSON.stringify(newValue) : null,
      ipAddress
    ]).catch(() => {
      // Bỏ qua lỗi kết nối khi DB ở chế độ in-memory offline
    });

    return logEntry;
  }

  /**
   * Truy vấn danh sách lịch sử kiểm toán có lọc theo thực thể hoặc người thực hiện
   * @param {Object} [filter={}] - Bộ lọc
   * @param {string} [filter.entity] - Lọc theo tên bảng thực thể
   * @param {string} [filter.user] - Lọc theo tài khoản người dùng
   * @returns {Array<Object>}
   */
  static getAuditLogs(filter = {}) {
    let result = [...auditLogs];
    if (filter.entity) result = result.filter(l => l.entity === filter.entity);
    if (filter.user) result = result.filter(l => l.user === filter.user);
    return result;
  }

  /**
   * Truy vấn nhật ký kiểm toán từ PostgreSQL (Table 18) có fallback sang mảng bộ nhớ
   * @param {Object} [filter={}] - Bộ lọc
   * @returns {Promise<Array<Object>>}
   */
  static async getAuditLogsFromDB(filter = {}) {
    const page = Math.max(1, Number.parseInt(filter.page, 10) || 1);
    const size = filter.page ? 20 : 100;
    const offset = (page - 1) * size;
    const { action = '', user = '', entity = '', dateFrom = '', dateTo = '' } = filter;
    // Áp dụng bộ lọc trước khi đếm và cắt trang; id ổn định thứ tự khi trùng thời điểm.
    const result = await querySafe(`SELECT *, count(*) OVER () AS total,
        entity_id AS "entityId", previous_value AS "previousValue", new_value AS "newValue", ip_address AS "ipAddress"
      FROM audit_logs WHERE ($1 = '' OR action = $1)
        AND strpos(lower(coalesce(username,'')), lower($2)) > 0 AND strpos(lower(coalesce(entity,'')), lower($3)) > 0
        AND (NULLIF($4,'') IS NULL OR timestamp >= NULLIF($4,'')::date)
        AND (NULLIF($5,'') IS NULL OR timestamp < NULLIF($5,'')::date + interval '1 day')
      ORDER BY timestamp DESC, id DESC LIMIT $6 OFFSET $7`,
      [action, user, entity, dateFrom, dateTo, size, offset]);
    if (result) {
      if (!filter.page) return result.rows;
      return { data: result.rows, total: Number(result.rows[0]?.total || 0) };
    }
    const matches = this.getAuditLogs().reverse().filter((entry) => {
      const day = entry.timestamp.slice(0, 10);
      return (!action || entry.action === action) && (entry.user || '').toLowerCase().includes(user.toLowerCase())
        && (entry.entity || '').toLowerCase().includes(entity.toLowerCase())
        && (!dateFrom || day >= dateFrom) && (!dateTo || day <= dateTo);
    });
    const data = matches.slice(offset, offset + size);
    return filter.page ? { data, total: matches.length } : data;
  }
}

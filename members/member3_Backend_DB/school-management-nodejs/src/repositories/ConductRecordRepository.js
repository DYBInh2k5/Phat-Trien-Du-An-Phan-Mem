/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/ConductRecordRepository.js
 * Vai trò: Kho Truy Cập Dữ Liệu Nhật Ký Rèn Luyện (Conduct Record Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Truy Cập Dữ Liệu (Data Access Layer)
 * Jira: KAN-177 (PBI-60) - Nhật ký khen thưởng / vi phạm làm căn cứ xếp loại hạnh kiểm
 *       theo Thông tư 22/2021/TT-BGDĐT
 * Tác giả: Nguyễn Minh Quốc Bảo
 * Ngày tạo: 29/11/2026
 * Mô tả:
 *   - Thực thi SQL trên bảng 'conduct_records' với tham số hóa đầy đủ ($1, $2, ...)
 *     → chống SQL Injection tuyệt đối, kể cả khi tham số là bộ lọc động.
 *   - Tổng hợp thống kê theo học sinh bằng `COUNT(*) FILTER (WHERE ...)` của PostgreSQL.
 *   - Tích hợp kho nhớ dự phòng (In-Memory Fallback) với hàm tổng hợp viết lại bằng JS
 *     khi `querySafe` trả về null (CSDL Docker chưa bật / mất kết nối).
 *   - Tầng này CHỈ chứa SQL + ánh xạ dữ liệu, KHÔNG chứa nghiệp vụ.
 * ==============================================================================
 */

// querySafe trả null khi DB lỗi → tín hiệu để dùng fallback bộ nhớ bên dưới.
import { querySafe as query } from '../config/db.js';

/**
 * Kho nhật ký rèn luyện bộ nhớ dự phòng (In-Memory Fallback Store).
 * Dữ liệu mẫu khớp kịch bản kiểm thử E2E của KAN-177.
 * @type {Array<Object>}
 */
const memConductRecords = [
  {
    id: 1, student_code: 'HS001', class_name: '10A1', record_type: 'REWARD',
    category: 'Học tập', points_delta: 5, description: 'Đạt giải Nhì HSG cấp trường',
    recorded_by: 'gvcn.10a1', record_date: '2026-11-20',
    created_at: '2026-11-20T00:00:00.000Z',
  },
  {
    id: 2, student_code: 'HS001', class_name: '10A1', record_type: 'VIOLATION',
    category: 'Nề nếp', points_delta: -2, description: 'Đi học muộn 2 lần',
    recorded_by: 'gvcn.10a1', record_date: '2026-11-22',
    created_at: '2026-11-22T00:00:00.000Z',
  },
  {
    id: 3, student_code: 'HS002', class_name: '10A1', record_type: 'REWARD',
    category: 'Phong trào', points_delta: 3, description: 'Tham gia văn nghệ',
    recorded_by: 'gvcn.10a1', record_date: '2026-11-25',
    created_at: '2026-11-25T00:00:00.000Z',
  },
];

/**
 * Sinh khóa chính kế tiếp cho kho bộ nhớ (mô phỏng SERIAL của PostgreSQL).
 * @returns {number} ID lớn nhất hiện có + 1
 */
function nextMemId() {
  return memConductRecords.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1;
}

/**
 * Sắp xếp bản ghi theo ngày ghi nhận giảm dần (mới nhất lên đầu), cùng ngày thì id giảm dần.
 * @param {Array<Object>} rows - Mảng bản ghi thô
 * @returns {Array<Object>} Mảng mới đã sắp xếp (không mutate mảng gốc)
 */
function sortRecords(rows) {
  return rows.slice().sort((a, b) => {
    const byDate = String(b.record_date || '').localeCompare(String(a.record_date || ''));
    if (byDate !== 0) return byDate;
    return Number(b.id) - Number(a.id);
  });
}

/**
 * Lớp ConductRecordRepository - Truy xuất dữ liệu bảng `conduct_records`
 */
export class ConductRecordRepository {
  /**
   * Lấy nhật ký rèn luyện của một học sinh kèm bộ lọc.
   *
   * @async
   * @param {string} studentCode - Mã học sinh (VD: 'HS001')
   * @param {Object} [filters={}]
   * @param {string} [filters.recordType] - 'REWARD' | 'VIOLATION'
   * @param {string} [filters.fromDate]   - Ngày bắt đầu 'YYYY-MM-DD' (bao gồm)
   * @param {string} [filters.toDate]     - Ngày kết thúc 'YYYY-MM-DD' (bao gồm)
   * @returns {Promise<Array<Object>>} Danh sách bản ghi, mới nhất trước
   */
  static async findByStudentCode(studentCode, { recordType, fromDate, toDate } = {}) {
    const conditions = [];
    const params = [];

    // $1 luôn là student_code → không bao giờ nối chuỗi giá trị client vào SQL
    params.push(studentCode);
    conditions.push(`student_code = $${params.length}`);

    if (recordType) {
      params.push(recordType);
      conditions.push(`record_type = $${params.length}`);
    }
    // record_date là VARCHAR 'YYYY-MM-DD' → so sánh chuỗi cho kết quả đúng thứ tự thời gian
    if (fromDate) {
      params.push(fromDate);
      conditions.push(`record_date >= $${params.length}`);
    }
    if (toDate) {
      params.push(toDate);
      conditions.push(`record_date <= $${params.length}`);
    }

    const res = await query(
      `SELECT * FROM conduct_records
       WHERE ${conditions.join(' AND ')}
       ORDER BY record_date DESC, id DESC`,
      params
    );
    if (res && res.rows) return res.rows;

    // ── Fallback in-memory: cùng ngữ nghĩa lọc như trên ──
    const filtered = memConductRecords.filter(
      (r) =>
        r.student_code === studentCode &&
        (!recordType || r.record_type === recordType) &&
        (!fromDate || r.record_date >= fromDate) &&
        (!toDate || r.record_date <= toDate)
    );
    return sortRecords(filtered);
  }

  /**
   * Lấy nhật ký rèn luyện của một lớp (dùng cho GVCN theo dõi cả lớp).
   *
   * @async
   * @param {string} className - Tên lớp (VD: '10A1')
   * @param {Object} [filters={}]
   * @param {string} [filters.recordType] - 'REWARD' | 'VIOLATION'
   * @returns {Promise<Array<Object>>} Danh sách bản ghi, mới nhất trước
   */
  static async findByClassName(className, { recordType } = {}) {
    const conditions = [];
    const params = [];

    params.push(className);
    conditions.push(`class_name = $${params.length}`);

    if (recordType) {
      params.push(recordType);
      conditions.push(`record_type = $${params.length}`);
    }

    const res = await query(
      `SELECT * FROM conduct_records
       WHERE ${conditions.join(' AND ')}
       ORDER BY record_date DESC, id DESC`,
      params
    );
    if (res && res.rows) return res.rows;

    return sortRecords(
      memConductRecords.filter(
        (r) => r.class_name === className && (!recordType || r.record_type === recordType)
      )
    );
  }

  /**
   * Lấy toàn bộ nhật ký rèn luyện theo bộ lọc tổng hợp (dành cho BGH).
   *
   * @async
   * @param {Object} [filters={}]
   * @param {string} [filters.studentCode] - Mã học sinh
   * @param {string} [filters.className]   - Tên lớp
   * @param {string} [filters.recordType]  - 'REWARD' | 'VIOLATION'
   * @param {string} [filters.fromDate]    - Ngày bắt đầu 'YYYY-MM-DD' (bao gồm)
   * @param {string} [filters.toDate]      - Ngày kết thúc 'YYYY-MM-DD' (bao gồm)
   * @returns {Promise<Array<Object>>} Danh sách bản ghi, mới nhất trước
   */
  static async findAll(filters = {}) {
    const { studentCode, className, recordType, fromDate, toDate } = filters;
    const conditions = [];
    const params = [];

    if (studentCode) {
      params.push(studentCode);
      conditions.push(`student_code = $${params.length}`);
    }
    if (className) {
      params.push(className);
      conditions.push(`class_name = $${params.length}`);
    }
    if (recordType) {
      params.push(recordType);
      conditions.push(`record_type = $${params.length}`);
    }
    if (fromDate) {
      params.push(fromDate);
      conditions.push(`record_date >= $${params.length}`);
    }
    if (toDate) {
      params.push(toDate);
      conditions.push(`record_date <= $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const res = await query(
      `SELECT * FROM conduct_records
       ${whereClause}
       ORDER BY record_date DESC, id DESC`,
      params
    );
    if (res && res.rows) return res.rows;

    const filtered = memConductRecords.filter(
      (r) =>
        (!studentCode || r.student_code === studentCode) &&
        (!className || r.class_name === className) &&
        (!recordType || r.record_type === recordType) &&
        (!fromDate || r.record_date >= fromDate) &&
        (!toDate || r.record_date <= toDate)
    );
    return sortRecords(filtered);
  }

  /**
   * Tìm một bản ghi theo khóa chính (phục vụ kiểm tra phạm vi trước khi xóa).
   *
   * @async
   * @param {number|string} id - Khóa chính bản ghi
   * @returns {Promise<Object|null>} Bản ghi hoặc null nếu không tồn tại
   */
  static async findById(id) {
    const numericId = Number(id);

    const res = await query('SELECT * FROM conduct_records WHERE id = $1', [numericId]);
    if (res && res.rows) return res.rows[0] || null;

    return memConductRecords.find((r) => Number(r.id) === numericId) || null;
  }

  /**
   * Thêm mới một bản ghi nhật ký rèn luyện.
   *
   * @async
   * @param {Object} data - Dữ liệu đã chuẩn hóa bởi ConductRecordService
   * @param {string} data.studentCode  - Mã học sinh
   * @param {string} [data.className]  - Tên lớp
   * @param {string} data.recordType   - 'REWARD' | 'VIOLATION'
   * @param {string} data.category     - Nhóm nội dung (Học tập, Nề nếp, Phong trào...)
   * @param {number} data.pointsDelta  - Điểm cộng/trừ (REWARD ≥ 0, VIOLATION ≤ 0)
   * @param {string} [data.description] - Mô tả chi tiết
   * @param {string} [data.recordedBy] - Username người ghi nhận (lấy từ JWT)
   * @param {string} data.recordDate   - Ngày ghi nhận 'YYYY-MM-DD'
   * @returns {Promise<Object>} Bản ghi vừa tạo (có id)
   */
  static async create(data) {
    // RETURNING * → nhận lại ngay bản ghi kèm id SERIAL và created_at
    const res = await query(
      `INSERT INTO conduct_records
         (student_code, class_name, record_type, category, points_delta,
          description, recorded_by, record_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        data.studentCode,
        data.className ?? null,
        data.recordType,
        data.category,
        data.pointsDelta,
        data.description ?? null,
        data.recordedBy ?? null,
        data.recordDate,
      ]
    );
    if (res && res.rows && res.rows.length > 0) return res.rows[0];

    // ── Fallback in-memory ──
    const record = {
      id: nextMemId(),
      student_code: data.studentCode,
      class_name: data.className ?? null,
      record_type: data.recordType,
      category: data.category,
      points_delta: Number(data.pointsDelta),
      description: data.description ?? null,
      recorded_by: data.recordedBy ?? null,
      record_date: data.recordDate,
      created_at: new Date().toISOString(),
    };
    memConductRecords.push(record);
    return record;
  }

  /**
   * Xóa một bản ghi nhật ký rèn luyện.
   *
   * @async
   * @param {number|string} id - Khóa chính bản ghi
   * @returns {Promise<Object|null>} Bản ghi vừa xóa (RETURNING *) hoặc null nếu không tồn tại
   */
  static async remove(id) {
    const numericId = Number(id);

    const res = await query('DELETE FROM conduct_records WHERE id = $1 RETURNING *', [numericId]);
    if (res && res.rows) return res.rows[0] || null;

    const idx = memConductRecords.findIndex((r) => Number(r.id) === numericId);
    if (idx === -1) return null;
    const [removed] = memConductRecords.splice(idx, 1);
    return removed;
  }

  /**
   * Tổng hợp số lượng khen thưởng / vi phạm và tổng điểm rèn luyện của một học sinh.
   *
   * PostgreSQL:
   *   `COUNT(*) FILTER (WHERE record_type = 'REWARD')` chỉ đếm các hàng thỏa điều kiện,
   *   gọn hơn nhiều so với 3 subquery riêng và chỉ quét bảng một lần.
   *
   * @async
   * @param {string} studentCode - Mã học sinh
   * @returns {Promise<{reward_count: number, violation_count: number, total_points: number}>}
   *          Số khen thưởng, số vi phạm và tổng điểm cộng/trừ (âm nếu vi phạm nhiều hơn)
   */
  static async getSummaryByStudent(studentCode) {
    const res = await query(
      `SELECT
         COUNT(*) FILTER (WHERE record_type = 'REWARD')    AS reward_count,
         COUNT(*) FILTER (WHERE record_type = 'VIOLATION') AS violation_count,
         COALESCE(SUM(points_delta), 0)                    AS total_points
       FROM conduct_records
       WHERE student_code = $1`,
      [studentCode]
    );
    if (res && res.rows && res.rows[0]) {
      const row = res.rows[0];
      // PostgreSQL trả COUNT/SUM dạng chuỗi (bigint/numeric) → ép về số nguyên cho JSON
      return {
        reward_count: parseInt(row.reward_count, 10) || 0,
        violation_count: parseInt(row.violation_count, 10) || 0,
        total_points: parseInt(row.total_points, 10) || 0,
      };
    }

    // ── Fallback in-memory: viết lại COUNT(*) FILTER bằng Array.prototype.filter ──
    const rows = memConductRecords.filter((r) => r.student_code === studentCode);
    const rewardCount = rows.filter((r) => r.record_type === 'REWARD').length;
    const violationCount = rows.filter((r) => r.record_type === 'VIOLATION').length;
    const totalPoints = rows.reduce((sum, r) => sum + (Number(r.points_delta) || 0), 0);

    return {
      reward_count: rewardCount,
      violation_count: violationCount,
      total_points: totalPoints,
    };
  }
}

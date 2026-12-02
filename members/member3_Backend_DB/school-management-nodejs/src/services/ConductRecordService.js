/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/ConductRecordService.js
 * Vai trò: Dịch Vụ Nghiệp Vụ Nhật Ký Rèn Luyện (Conduct Record Business Service)
 * Kiến trúc: Clean Architecture - Tầng Nghiệp Vụ (Use Cases / Services)
 * Jira: KAN-177 (PBI-60) - Khen thưởng / vi phạm làm căn cứ xếp loại hạnh kiểm TT22/2021
 * Tác giả: Nguyễn Minh Quốc Bảo
 * Ngày tạo: 29/11/2026
 * Cập nhật: 03/12/2026 - PBI-75, nhóm Backend, nhận kho dữ liệu qua DI.
 * Mô tả:
 *   - Kiểm tra dữ liệu bắt buộc: mã học sinh, loại bản ghi (REWARD/VIOLATION),
 *     nhóm nội dung, ngày ghi nhận; chuẩn hóa dấu điểm cộng/trừ theo loại bản ghi.
 *   - Xác thực học sinh tồn tại trong CSDL trước khi ghi nhận; tự suy ra `class_name`
 *     từ hồ sơ học sinh nếu client không truyền → bảo đảm dữ liệu luôn nhất quán.
 *   - Mọi lỗi nghiệp vụ ném `Error` tiếng Việt kèm `err.code` để Controller ánh xạ HTTP.
 * ==============================================================================
 */


/** Hai loại bản ghi rèn luyện hợp lệ — khớp ràng buộc CHECK của bảng conduct_records. */
const VALID_RECORD_TYPES = ['REWARD', 'VIOLATION'];

/** Định dạng ngày bắt buộc 'YYYY-MM-DD' (khớp kiểu VARCHAR(20) của cột record_date). */
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Độ dài tối đa của cột category VARCHAR(100). */
const MAX_CATEGORY_LENGTH = 100;

/**
 * Tạo lỗi nghiệp vụ có gắn mã để Controller phân loại HTTP status.
 * @param {string} message - Thông báo tiếng Việt hiển thị cho người dùng
 * @param {string} [code='VALIDATION_ERROR'] - 'VALIDATION_ERROR' | 'NOT_FOUND' | 'FORBIDDEN'
 * @returns {Error} Đối tượng Error đã gắn thuộc tính `code`
 */
function businessError(message, code = 'VALIDATION_ERROR') {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * Kiểm tra chuỗi 'YYYY-MM-DD' có phải ngày tồn tại thật trên lịch hay không
 * (chặn '2026-02-30', '2026-13-01'...).
 * @param {string} value - Chuỗi ngày cần kiểm tra
 * @returns {boolean} true nếu hợp lệ
 */
function isRealDate(value) {
  if (!DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Lớp ConductRecordService - Nghiệp vụ nhật ký rèn luyện (KAN-177)
 */
export class ConductRecordService {
  /**
   * Nhận kho dữ liệu do điểm khởi tạo ứng dụng cung cấp.
   * @param {object} deps Các phụ thuộc của dịch vụ.
   * @param {object} deps.conductRecordRepo Kho dữ liệu của phân hệ.
   * @param {object} deps.studentRepo Kho dữ liệu học sinh.
   */
  constructor({ conductRecordRepo, studentRepo }) {
    this.conductRecordRepo = conductRecordRepo;
    this.studentRepo = studentRepo;
  }


  /** Danh mục loại bản ghi hợp lệ (công bố cho Controller/tài liệu API). */
  static VALID_RECORD_TYPES = VALID_RECORD_TYPES;

  /**
   * Lấy danh sách nhật ký rèn luyện theo bộ lọc.
   *
   * @async
   * @param {Object} [filters={}]
   * @param {string} [filters.studentCode] - Mã học sinh
   * @param {string} [filters.className]   - Tên lớp
   * @param {string} [filters.recordType]  - 'REWARD' | 'VIOLATION'
   * @param {string} [filters.fromDate]    - 'YYYY-MM-DD'
   * @param {string} [filters.toDate]      - 'YYYY-MM-DD'
   * @returns {Promise<Array<Object>>} Danh sách bản ghi
   * @throws {Error} 'VALIDATION_ERROR' khi recordType/fromDate/toDate không hợp lệ
   */
  async getAll(filters = {}) {
    const { studentCode, className, fromDate, toDate } = filters;

    const recordType = ConductRecordService.normalizeRecordType(
      filters.recordType,
      { required: false }
    );
    const normalizedFrom = ConductRecordService.normalizeDate(fromDate, 'Từ ngày', { required: false });
    const normalizedTo = ConductRecordService.normalizeDate(toDate, 'Đến ngày', { required: false });

    // Đảo khoảng ngày để tránh kết quả rỗng khó hiểu cho người dùng
    if (normalizedFrom && normalizedTo && normalizedFrom > normalizedTo) {
      throw businessError('Khoảng ngày không hợp lệ: "Từ ngày" phải trước hoặc bằng "Đến ngày".');
    }

    return this.conductRecordRepo.findAll({
      studentCode: studentCode ? String(studentCode).trim().toUpperCase() : undefined,
      className: className ? String(className).trim() : undefined,
      recordType,
      fromDate: normalizedFrom,
      toDate: normalizedTo,
    });
  }

  /**
   * Lấy nhật ký rèn luyện của một học sinh kèm thống kê tổng hợp.
   *
   * @async
   * @param {string} studentCode - Mã học sinh
   * @param {Object} [filters={}]
   * @param {string} [filters.recordType] - 'REWARD' | 'VIOLATION'
   * @param {string} [filters.fromDate]   - 'YYYY-MM-DD'
   * @param {string} [filters.toDate]     - 'YYYY-MM-DD'
   * @returns {Promise<{ records: Array<Object>, summary: Object }>}
   *          Danh sách bản ghi + thống kê { reward_count, violation_count, total_points }
   * @throws {Error} 'VALIDATION_ERROR' khi mã học sinh rỗng hoặc bộ lọc sai
   */
  async getByStudent(studentCode, filters = {}) {
    const code = ConductRecordService.normalizeStudentCode(studentCode, { required: true });

    const recordType = ConductRecordService.normalizeRecordType(
      filters.recordType,
      { required: false }
    );

    const [records, summary] = await Promise.all([
      this.conductRecordRepo.findByStudentCode(code, {
        recordType,
        fromDate: ConductRecordService.normalizeDate(filters.fromDate, 'Từ ngày', { required: false }),
        toDate: ConductRecordService.normalizeDate(filters.toDate, 'Đến ngày', { required: false }),
      }),
      this.conductRecordRepo.getSummaryByStudent(code),
    ]);

    return { records, summary };
  }

  /**
   * Lấy nhật ký rèn luyện theo lớp.
   *
   * @async
   * @param {string} className - Tên lớp
   * @param {Object} [filters={}]
   * @param {string} [filters.recordType] - 'REWARD' | 'VIOLATION'
   * @param {string} [filters.fromDate]   - 'YYYY-MM-DD'
   * @param {string} [filters.toDate]     - 'YYYY-MM-DD'
   * @returns {Promise<Array<Object>>} Danh sách bản ghi của lớp
   * @throws {Error} 'VALIDATION_ERROR' khi tên lớp rỗng hoặc bộ lọc sai
   */
  async getByClass(className, filters = {}) {
    if (!className || !String(className).trim()) {
      throw businessError('Vui lòng nhập tên lớp cần xem nhật ký rèn luyện.');
    }

    const recordType = ConductRecordService.normalizeRecordType(
      filters.recordType,
      { required: false }
    );
    const fromDate = ConductRecordService.normalizeDate(filters.fromDate, 'Từ ngày', { required: false });
    const toDate = ConductRecordService.normalizeDate(filters.toDate, 'Đến ngày', { required: false });

    // Repo chỉ hỗ trợ lọc recordType ở findByClassName → lọc thêm khoảng ngày tại Service
    const rows = await this.conductRecordRepo.findByClassName(String(className).trim(), { recordType });
    return rows.filter(
      (r) => (!fromDate || r.record_date >= fromDate) && (!toDate || r.record_date <= toDate)
    );
  }

  /**
   * Ghi nhận một bản ghi rèn luyện mới.
   *
   * Quy tắc nghiệp vụ (KAN-177):
   *  - `studentCode`, `recordType`, `category`, `recordDate` là bắt buộc.
   *  - `recordType` ∈ {REWARD, VIOLATION}; `recordDate` đúng 'YYYY-MM-DD'.
   *  - `pointsDelta` phải là số nguyên; REWARD ≥ 0, VIOLATION ≤ 0.
   *    Nếu client không truyền → tự gán mặc định (+5 khen thưởng / −5 vi phạm).
   *  - Học sinh phải tồn tại trong CSDL; `class_name` được suy ra từ hồ sơ học sinh
   *    nếu client không truyền → tránh bản ghi "mồ côi" sai lớp.
   *  - `recordedBy` LUÔN do Controller truyền vào từ JWT, không lấy từ body.
   *
   * @async
   * @param {Object} payload - Dữ liệu từ HTTP body
   * @param {string} [recordedBy=null] - Username người ghi nhận (nguồn tin cậy: JWT)
   * @returns {Promise<Object>} Bản ghi vừa tạo
   * @throws {Error} 'VALIDATION_ERROR' khi dữ liệu không hợp lệ
   * @throws {Error} 'NOT_FOUND' khi học sinh không tồn tại
   */
  async createRecord(payload = {}, recordedBy = null) {
    const body = payload ?? {};

    // ── 1. Mã học sinh (bắt buộc) ────────────────────────────────────────────
    const studentCode = ConductRecordService.normalizeStudentCode(
      body.studentCode ?? body.student_code,
      { required: true }
    );

    // ── 2. Loại bản ghi (bắt buộc) ───────────────────────────────────────────
    const recordType = ConductRecordService.normalizeRecordType(
      body.recordType ?? body.record_type,
      { required: true }
    );

    // ── 3. Nhóm nội dung (bắt buộc, ≤ 100 ký tự theo cột VARCHAR(100)) ───────
    const rawCategory = body.category;
    const category = rawCategory !== undefined && rawCategory !== null
      ? String(rawCategory).trim()
      : '';
    if (!category) {
      throw businessError('Vui lòng nhập nhóm nội dung rèn luyện (category).');
    }
    if (category.length > MAX_CATEGORY_LENGTH) {
      throw businessError(`Nhóm nội dung tối đa ${MAX_CATEGORY_LENGTH} ký tự.`);
    }

    // ── 4. Ngày ghi nhận (bắt buộc, 'YYYY-MM-DD') ────────────────────────────
    const recordDate = ConductRecordService.normalizeDate(
      body.recordDate ?? body.record_date,
      'Ngày ghi nhận',
      { required: true }
    );

    // ── 5. Điểm cộng/trừ: nguyên + đúng dấu theo loại bản ghi ────────────────
    const pointsDelta = ConductRecordService.normalizePointsDelta(
      body.pointsDelta ?? body.points_delta,
      recordType
    );

    // ── 6. Xác thực học sinh tồn tại (StudentRepository - method có thật) ────
    const student = await this.studentRepo.findByStudentCode(studentCode);
    if (!student) {
      throw businessError(`Không tìm thấy học sinh có mã ${studentCode}.`, 'NOT_FOUND');
    }

    // ── 7. Suy ra class_name: ưu tiên hồ sơ học sinh, đối chiếu với client ───
    const studentClass = student.class_name || student.className || null;
    const rawClassName = body.className ?? body.class_name;
    let className = rawClassName !== undefined && rawClassName !== null && String(rawClassName).trim() !== ''
      ? String(rawClassName).trim()
      : studentClass;

    // Client gửi lớp khác hồ sơ → dùng lớp thật trong CSDL để bảo toàn tính nhất quán
    if (className && studentClass && className !== studentClass) {
      className = studentClass;
    }

    // ── 8. Mô tả (tùy chọn) ──────────────────────────────────────────────────
    const rawDescription = body.description;
    const description = rawDescription !== undefined && rawDescription !== null
      && String(rawDescription).trim() !== ''
      ? String(rawDescription).trim()
      : null;

    return this.conductRecordRepo.create({
      studentCode,
      className,
      recordType,
      category,
      pointsDelta,
      description,
      // recordedBy do Controller truyền vào từ JWT — không bao giờ đọc từ body
      recordedBy,
      recordDate,
    });
  }

  /**
   * Xóa một bản ghi rèn luyện theo khóa chính.
   *
   * Việc kiểm tra quyền (BGH / GVCN đúng lớp) được Controller thực hiện TRƯỚC khi gọi,
   * vì tầng Service không có ngữ cảnh HTTP (req.user, req.gvcnClassName).
   *
   * @async
   * @param {number|string} id - Khóa chính bản ghi
   * @returns {Promise<Object>} Bản ghi vừa xóa
   * @throws {Error} 'VALIDATION_ERROR' khi id không phải số nguyên dương
   * @throws {Error} 'NOT_FOUND' khi không tồn tại bản ghi tương ứng
   */
  async deleteRecord(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw businessError('Mã bản ghi không hợp lệ.');
    }

    const removed = await this.conductRecordRepo.remove(numericId);
    if (!removed) {
      throw businessError(`Không tìm thấy bản ghi rèn luyện có mã ${numericId}.`, 'NOT_FOUND');
    }
    return removed;
  }

  /**
   * Lấy thống kê tổng hợp của học sinh (số khen thưởng, số vi phạm, tổng điểm).
   *
   * @async
   * @param {string} studentCode - Mã học sinh
   * @returns {Promise<{reward_count: number, violation_count: number, total_points: number}>}
   * @throws {Error} 'VALIDATION_ERROR' khi mã học sinh rỗng
   */
  async getSummary(studentCode) {
    const code = ConductRecordService.normalizeStudentCode(studentCode, { required: true });
    return this.conductRecordRepo.getSummaryByStudent(code);
  }

  /**
   * Tìm bản ghi theo khóa chính (dùng cho Controller kiểm tra phạm vi xóa).
   *
   * @async
   * @param {number|string} id - Khóa chính bản ghi
   * @returns {Promise<Object|null>} Bản ghi hoặc null nếu không tồn tại
   */
  async findRecordById(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) return null;
    return this.conductRecordRepo.findById(numericId);
  }

  /**
   * Chuẩn hóa + kiểm tra mã học sinh (viết hoa, bỏ khoảng trắng).
   *
   * @param {string|null|undefined} value - Giá trị thô
   * @param {Object} [options={}]
   * @param {boolean} [options.required=true] - true khi bắt buộc phải có
   * @returns {string|null} Mã học sinh chuẩn hóa
   * @throws {Error} 'VALIDATION_ERROR' khi required = true mà giá trị rỗng
   */
  static normalizeStudentCode(value, { required = true } = {}) {
    const code = value === undefined || value === null ? '' : String(value).trim().toUpperCase();
    if (!code) {
      if (required) throw businessError('Vui lòng nhập mã học sinh (studentCode).');
      return null;
    }
    if (code.length > 30) {
      throw businessError('Mã học sinh tối đa 30 ký tự.');
    }
    return code;
  }

  /**
   * Chuẩn hóa + kiểm tra loại bản ghi ('REWARD' | 'VIOLATION').
   *
   * @param {string|null|undefined} value - Giá trị thô (chấp nhận hoa/thường)
   * @param {Object} [options={}]
   * @param {boolean} [options.required=true] - true khi bắt buộc phải có
   * @returns {string|null} 'REWARD' | 'VIOLATION' hoặc null nếu không bắt buộc và rỗng
   * @throws {Error} 'VALIDATION_ERROR' khi giá trị không thuộc danh mục
   */
  static normalizeRecordType(value, { required = true } = {}) {
    const raw = value === undefined || value === null ? '' : String(value).trim().toUpperCase();
    if (!raw) {
      if (required) {
        throw businessError(
          `Vui lòng chọn loại bản ghi rèn luyện. Giá trị cho phép: ${VALID_RECORD_TYPES.join(', ')}.`
        );
      }
      return null;
    }
    if (!VALID_RECORD_TYPES.includes(raw)) {
      throw businessError(
        `Loại bản ghi không hợp lệ. Giá trị cho phép: ${VALID_RECORD_TYPES.join(', ')}.`
      );
    }
    return raw;
  }

  /**
   * Chuẩn hóa + kiểm tra chuỗi ngày 'YYYY-MM-DD'.
   *
   * @param {string|null|undefined} value - Chuỗi ngày thô
   * @param {string} [label='Ngày'] - Nhãn hiển thị trong thông báo lỗi
   * @param {Object} [options={}]
   * @param {boolean} [options.required=false] - true khi bắt buộc phải có
   * @returns {string|null} Chuỗi ngày đã trim hoặc null
   * @throws {Error} 'VALIDATION_ERROR' khi sai định dạng / là ngày không tồn tại
   */
  static normalizeDate(value, label = 'Ngày', { required = false } = {}) {
    const raw = value === undefined || value === null ? '' : String(value).trim();
    if (!raw) {
      if (required) {
        throw businessError(`Vui lòng nhập ${label.toLowerCase()} theo định dạng YYYY-MM-DD.`);
      }
      return null;
    }
    if (!DATE_REGEX.test(raw)) {
      throw businessError(`${label} không hợp lệ. Định dạng bắt buộc: YYYY-MM-DD.`);
    }
    if (!isRealDate(raw)) {
      throw businessError(`${label} không tồn tại trên lịch. Vui lòng kiểm tra lại.`);
    }
    return raw;
  }

  /**
   * Chuẩn hóa điểm cộng/trừ theo loại bản ghi.
   *
   * Với REWARD: điểm luôn ≥ 0 (client gửi −3 sẽ được đổi thành +3).
   * Với VIOLATION: điểm luôn ≤ 0 (client gửi 2 sẽ được đổi thành −2).
   * Không truyền → mặc định +5 (khen thưởng) hoặc −5 (vi phạm).
   *
   * @param {number|string|null|undefined} value - Giá trị thô từ body
   * @param {string} recordType - 'REWARD' | 'VIOLATION' (đã chuẩn hóa)
   * @returns {number} Số nguyên đã đúng dấu
   * @throws {Error} 'VALIDATION_ERROR' khi giá trị không phải số nguyên
   */
  static normalizePointsDelta(value, recordType) {
    const isReward = recordType === 'REWARD';

    // Không truyền / rỗng → gán mặc định theo loại bản ghi
    if (value === undefined || value === null || value === '') {
      return isReward ? 5 : -5;
    }

    const numeric = Number(value);
    // Number.isInteger chặn đồng thời NaN, số thực và chuỗi không phải số
    if (!Number.isInteger(numeric)) {
      throw businessError('Điểm cộng/trừ phải là số nguyên.');
    }
    if (Math.abs(numeric) > 100) {
      throw businessError('Điểm cộng/trừ phải nằm trong khoảng -100 đến 100.');
    }

    // Ép dấu theo loại bản ghi: REWARD ≥ 0, VIOLATION ≤ 0
    if (isReward) return Math.abs(numeric);
    return -Math.abs(numeric);
  }
}

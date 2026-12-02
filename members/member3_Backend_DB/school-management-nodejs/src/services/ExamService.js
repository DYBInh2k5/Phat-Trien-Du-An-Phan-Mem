/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/ExamService.js
 * Vai trò: Dịch Vụ Nghiệp Vụ Lịch Thi (Exam Business Service)
 * Kiến trúc: Clean Architecture - Tầng Nghiệp Vụ (Use Cases / Services)
 * Jira: KAN-166 (PBI-49) - Quản lý lịch thi thật trong CSDL PostgreSQL
 * Tác giả: Nguyễn Minh Quốc Bảo
 * Ngày tạo: 29/11/2026
 * Cập nhật: 03/12/2026 - PBI-75, nhóm Backend, nhận kho dữ liệu qua DI.
 * Mô tả:
 *   - Tập trung toàn bộ quy tắc kiểm tra dữ liệu (validation) của lịch thi:
 *     lớp, môn, ngày thi dạng 'YYYY-MM-DD', thời lượng nguyên dương,
 *     loại kiểm tra và học kỳ thuộc danh mục cho phép.
 *   - Chuẩn hóa dữ liệu đầu vào (trim chuỗi, ép số) rồi ủy quyền truy xuất
 *     cho ExamRepository → Controller không bao giờ chạm trực tiếp CSDL.
 *   - Mọi lỗi nghiệp vụ được ném dưới dạng `Error` tiếng Việt kèm `err.code`
 *     để Controller ánh xạ sang mã HTTP phù hợp (400 / 404).
 * ==============================================================================
 */


/**
 * Danh mục loại kiểm tra/thi hợp lệ — khớp đúng nhãn hiển thị trên giao diện
 * StudentExamsPage (TYPE_COLORS) để không lệch màu sắc nhãn.
 * @type {ReadonlyArray<string>}
 */
const VALID_EXAM_TYPES = [
  'KT miệng',
  'KT 15 phút',
  'KT 1 tiết',
  'Thi Giữa HK',
  'Thi Cuối HK',
];

/**
 * Danh mục học kỳ hợp lệ theo quy chế năm học của trường.
 * @type {ReadonlyArray<string>}
 */
const VALID_SEMESTERS = ['HK1', 'HK2'];

/** Định dạng ngày bắt buộc: 'YYYY-MM-DD' (khớp kiểu VARCHAR(20) của cột exam_date). */
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Định dạng giờ bắt buộc (nếu có): 'HH:MM'. */
const TIME_REGEX = /^\d{2}:\d{2}$/;

/** Năm học mặc định khi client không truyền — đồng bộ DEFAULT của bảng exams. */
const DEFAULT_SCHOOL_YEAR = '2026-2027';

/**
 * Tạo lỗi nghiệp vụ có gắn mã để Controller phân loại HTTP status.
 * @param {string} message - Thông báo tiếng Việt hiển thị cho người dùng
 * @param {string} code - Mã lỗi nội bộ ('VALIDATION_ERROR' | 'NOT_FOUND')
 * @returns {Error} Đối tượng Error đã gắn thuộc tính `code`
 */
function businessError(message, code = 'VALIDATION_ERROR') {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * Kiểm tra một chuỗi ngày 'YYYY-MM-DD' có thực sự tồn tại trên lịch hay không
 * (chặn các giá trị như '2026-02-31' dù đúng định dạng).
 * @param {string} value - Chuỗi ngày cần kiểm tra
 * @returns {boolean} true nếu là ngày hợp lệ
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
 * Lớp ExamService - Nghiệp vụ quản lý lịch thi (KAN-166)
 */
export class ExamService {
  /**
   * Nhận kho dữ liệu do điểm khởi tạo ứng dụng cung cấp.
   * @param {object} deps Các phụ thuộc của dịch vụ.
   * @param {object} deps.examRepo Kho dữ liệu của phân hệ.
   */
  constructor({ examRepo }) {
    this.examRepo = examRepo;
  }

  /** Danh mục loại kiểm tra hợp lệ (công bố cho Controller/tài liệu API). */
  static VALID_EXAM_TYPES = VALID_EXAM_TYPES;

  /** Danh mục học kỳ hợp lệ (công bố cho Controller/tài liệu API). */
  static VALID_SEMESTERS = VALID_SEMESTERS;

  /**
   * Lấy danh sách lịch thi theo bộ lọc.
   *
   * @async
   * @param {Object} [filters={}]
   * @param {string} [filters.className]  - Lọc theo lớp
   * @param {string} [filters.semester]   - Lọc theo học kỳ
   * @param {string} [filters.schoolYear] - Lọc theo năm học
   * @returns {Promise<Array<Object>>} Danh sách lịch thi
   * @throws {Error} 'VALIDATION_ERROR' khi học kỳ truyền vào không thuộc HK1/HK2
   */
  async getAll({ className, semester, schoolYear } = {}) {
    const normalizedSemester = semester ? String(semester).trim().toUpperCase() : undefined;
    if (normalizedSemester && !VALID_SEMESTERS.includes(normalizedSemester)) {
      throw businessError('Học kỳ không hợp lệ. Giá trị cho phép: HK1, HK2.');
    }

    return this.examRepo.findAll({
      className: className ? String(className).trim() : undefined,
      semester: normalizedSemester,
      schoolYear: schoolYear ? String(schoolYear).trim() : undefined,
    });
  }

  /**
   * Lấy chi tiết một lịch thi.
   *
   * @async
   * @param {number|string} id - Khóa chính lịch thi
   * @returns {Promise<Object>} Bản ghi lịch thi
   * @throws {Error} 'VALIDATION_ERROR' khi id không phải số nguyên dương
   * @throws {Error} 'NOT_FOUND' khi không tồn tại lịch thi tương ứng
   */
  async getById(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw businessError('Mã lịch thi không hợp lệ.');
    }

    const exam = await this.examRepo.findById(numericId);
    if (!exam) {
      throw businessError(`Không tìm thấy lịch thi có mã ${numericId}.`, 'NOT_FOUND');
    }
    return exam;
  }

  /**
   * Tạo mới một lịch thi sau khi kiểm tra đầy đủ dữ liệu bắt buộc.
   *
   * @async
   * @param {Object} payload - Dữ liệu lịch thi từ HTTP body
   * @returns {Promise<Object>} Bản ghi lịch thi vừa tạo
   * @throws {Error} 'VALIDATION_ERROR' khi dữ liệu không hợp lệ
   */
  async createExam(payload = {}) {
    const data = ExamService.normalizeExamPayload(payload, { partial: false });
    return this.examRepo.create(data);
  }

  /**
   * Cập nhật lịch thi (chỉ các trường client gửi lên).
   *
   * @async
   * @param {number|string} id - Khóa chính lịch thi
   * @param {Object} payload - Dữ liệu cần cập nhật
   * @returns {Promise<Object>} Bản ghi sau cập nhật
   * @throws {Error} 'VALIDATION_ERROR' khi id/dữ liệu không hợp lệ
   * @throws {Error} 'NOT_FOUND' khi không tồn tại lịch thi tương ứng
   */
  async updateExam(id, payload = {}) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw businessError('Mã lịch thi không hợp lệ.');
    }

    // Kiểm tra tồn tại trước → trả 404 rõ ràng thay vì im lặng không cập nhật gì
    const existing = await this.examRepo.findById(numericId);
    if (!existing) {
      throw businessError(`Không tìm thấy lịch thi có mã ${numericId}.`, 'NOT_FOUND');
    }

    // partial: true → trường nào không truyền thì giữ nguyên giá trị cũ
    const data = ExamService.normalizeExamPayload(payload, { partial: true });
    if (Object.keys(data).length === 0) {
      throw businessError('Không có thông tin nào cần cập nhật.');
    }

    return this.examRepo.update(numericId, data);
  }

  /**
   * Xóa một lịch thi.
   *
   * @async
   * @param {number|string} id - Khóa chính lịch thi
   * @returns {Promise<Object>} Bản ghi vừa xóa
   * @throws {Error} 'VALIDATION_ERROR' khi id không hợp lệ
   * @throws {Error} 'NOT_FOUND' khi không tồn tại lịch thi tương ứng
   */
  async deleteExam(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw businessError('Mã lịch thi không hợp lệ.');
    }

    const removed = await this.examRepo.remove(numericId);
    if (!removed) {
      throw businessError(`Không tìm thấy lịch thi có mã ${numericId}.`, 'NOT_FOUND');
    }
    return removed;
  }

  /**
   * Chuẩn hóa + kiểm tra dữ liệu lịch thi.
   *
   * Quy tắc nghiệp vụ (KAN-166):
   *  - `class_name`, `subject_name`, `exam_date` là bắt buộc khi tạo mới.
   *  - `exam_date` phải đúng định dạng 'YYYY-MM-DD' và là ngày có thật.
   *  - `duration_minutes` phải là số nguyên dương.
   *  - `exam_type` thuộc 5 loại kiểm tra/thi của trường.
   *  - `semester` thuộc HK1/HK2 (mặc định HK1).
   *  - `start_time` (nếu có) đúng định dạng 'HH:MM'.
   *
   * @param {Object} payload - Dữ liệu thô từ HTTP body (camelCase hoặc snake_case)
   * @param {Object} [options={}]
   * @param {boolean} [options.partial=false] - true khi cập nhật (bỏ qua trường không truyền)
   * @returns {Object} Dữ liệu đã chuẩn hóa (camelCase) sẵn sàng cho Repository
   * @throws {Error} 'VALIDATION_ERROR' khi vi phạm bất kỳ quy tắc nào ở trên
   */
  static normalizeExamPayload(payload = {}, { partial = false } = {}) {
    const body = payload ?? {};
    const data = {};

    // ── 1. Tên lớp ───────────────────────────────────────────────────────────
    const rawClassName = body.className ?? body.class_name;
    const className = rawClassName !== undefined && rawClassName !== null
      ? String(rawClassName).trim()
      : undefined;

    if (className !== undefined) {
      if (!className) throw businessError('Tên lớp không được để trống.');
      if (className.length > 30) throw businessError('Tên lớp tối đa 30 ký tự.');
      data.className = className;
    } else if (!partial) {
      throw businessError('Vui lòng nhập tên lớp (class_name).');
    }

    // ── 2. Tên môn thi ───────────────────────────────────────────────────────
    const rawSubject = body.subjectName ?? body.subject_name;
    const subjectName = rawSubject !== undefined && rawSubject !== null
      ? String(rawSubject).trim()
      : undefined;

    if (subjectName !== undefined) {
      if (!subjectName) throw businessError('Tên môn thi không được để trống.');
      if (subjectName.length > 100) throw businessError('Tên môn thi tối đa 100 ký tự.');
      data.subjectName = subjectName;
    } else if (!partial) {
      throw businessError('Vui lòng nhập tên môn thi (subject_name).');
    }

    // ── 3. Ngày thi (bắt buộc, 'YYYY-MM-DD') ─────────────────────────────────
    const rawExamDate = body.examDate ?? body.exam_date;
    const examDate = rawExamDate !== undefined && rawExamDate !== null
      ? String(rawExamDate).trim()
      : undefined;

    if (examDate !== undefined) {
      if (!DATE_REGEX.test(examDate)) {
        throw businessError('Ngày thi không hợp lệ. Định dạng bắt buộc: YYYY-MM-DD.');
      }
      if (!isRealDate(examDate)) {
        throw businessError('Ngày thi không tồn tại trên lịch. Vui lòng kiểm tra lại.');
      }
      data.examDate = examDate;
    } else if (!partial) {
      throw businessError('Vui lòng nhập ngày thi (exam_date) theo định dạng YYYY-MM-DD.');
    }

    // ── 4. Loại kiểm tra / thi ───────────────────────────────────────────────
    const rawExamType = body.examType ?? body.exam_type;
    const examType = rawExamType !== undefined && rawExamType !== null
      ? String(rawExamType).trim()
      : undefined;

    if (examType !== undefined) {
      if (!VALID_EXAM_TYPES.includes(examType)) {
        throw businessError(
          `Loại kiểm tra không hợp lệ. Giá trị cho phép: ${VALID_EXAM_TYPES.join(', ')}.`
        );
      }
      data.examType = examType;
    } else if (!partial) {
      // Mặc định đúng DEFAULT 'KT 1 tiết' của bảng exams
      data.examType = 'KT 1 tiết';
    }

    // ── 5. Thời lượng (số nguyên dương) ──────────────────────────────────────
    const rawDuration = body.durationMinutes ?? body.duration_minutes;
    if (rawDuration !== undefined && rawDuration !== null && rawDuration !== '') {
      const duration = Number(rawDuration);
      // Number.isInteger chặn cả 45.5 lẫn NaN; <= 0 chặn thời lượng vô nghĩa
      if (!Number.isInteger(duration) || duration <= 0) {
        throw businessError('Thời lượng thi phải là số nguyên dương (phút).');
      }
      if (duration > 600) {
        throw businessError('Thời lượng thi không được vượt quá 600 phút.');
      }
      data.durationMinutes = duration;
    } else if (!partial) {
      data.durationMinutes = 45; // DEFAULT 45 phút của bảng exams
    }

    // ── 6. Học kỳ ────────────────────────────────────────────────────────────
    const rawSemester = body.semester;
    const semester = rawSemester !== undefined && rawSemester !== null && String(rawSemester).trim() !== ''
      ? String(rawSemester).trim().toUpperCase()
      : undefined;

    if (semester !== undefined) {
      if (!VALID_SEMESTERS.includes(semester)) {
        throw businessError('Học kỳ không hợp lệ. Giá trị cho phép: HK1, HK2.');
      }
      data.semester = semester;
    } else if (!partial) {
      data.semester = 'HK1'; // DEFAULT 'HK1' của bảng exams
    }

    // ── 7. Năm học ───────────────────────────────────────────────────────────
    const rawSchoolYear = body.schoolYear ?? body.school_year;
    const schoolYear = rawSchoolYear !== undefined && rawSchoolYear !== null
      ? String(rawSchoolYear).trim()
      : undefined;

    if (schoolYear !== undefined) {
      if (!schoolYear) throw businessError('Năm học không được để trống.');
      if (schoolYear.length > 20) throw businessError('Năm học tối đa 20 ký tự.');
      data.schoolYear = schoolYear;
    } else if (!partial) {
      data.schoolYear = DEFAULT_SCHOOL_YEAR;
    }

    // ── 8. Giờ bắt đầu (tùy chọn) ────────────────────────────────────────────
    const rawStartTime = body.startTime ?? body.start_time;
    if (rawStartTime !== undefined) {
      const startTime = rawStartTime === null || String(rawStartTime).trim() === ''
        ? null
        : String(rawStartTime).trim();
      if (startTime !== null && !TIME_REGEX.test(startTime)) {
        throw businessError('Giờ thi không hợp lệ. Định dạng bắt buộc: HH:MM.');
      }
      data.startTime = startTime;
    }

    // ── 9. Phòng thi (tùy chọn) ──────────────────────────────────────────────
    const rawRoom = body.room;
    if (rawRoom !== undefined) {
      const room = rawRoom === null || String(rawRoom).trim() === ''
        ? null
        : String(rawRoom).trim();
      if (room !== null && room.length > 50) {
        throw businessError('Phòng thi tối đa 50 ký tự.');
      }
      data.room = room;
    }

    // ── 10. Ghi chú (tùy chọn) ───────────────────────────────────────────────
    const rawNote = body.note;
    if (rawNote !== undefined) {
      data.note = rawNote === null || String(rawNote).trim() === ''
        ? null
        : String(rawNote).trim();
    }

    return data;
  }
}

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/ExamRepository.js
 * Vai trò: Kho Truy Cập Dữ Liệu Lịch Thi (Exam Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Truy Cập Dữ Liệu (Data Access Layer)
 * Jira: KAN-166 (PBI-49) - Lịch thi thật thay cho mảng EXAMS hardcode ở StudentExamsPage
 * Tác giả: Nguyễn Minh Quốc Bảo
 * Ngày tạo: 29/11/2026
 * Mô tả:
 *   - Thực thi các câu lệnh SQL CRUD trên bảng 'exams' của PostgreSQL 15.
 *   - TOÀN BỘ truy vấn dùng tham số hóa ($1, $2, ...) theo đúng thứ tự → chống SQL Injection.
 *   - Tích hợp kho nhớ dự phòng (In-Memory Fallback): khi `querySafe` trả về null
 *     (CSDL Docker chưa bật / mất kết nối) repository tự phục vụ dữ liệu từ mảng bộ nhớ
 *     để màn hình lịch thi vẫn hoạt động khi demo.
 *   - Tầng này CHỈ chứa SQL + ánh xạ dữ liệu, KHÔNG chứa nghiệp vụ (nghiệp vụ nằm ở ExamService).
 * ==============================================================================
 */

// querySafe: trả về null khi CSDL lỗi → đó chính là tín hiệu để kích hoạt fallback bộ nhớ.
import { querySafe as query } from '../config/db.js';

/**
 * Kho lịch thi bộ nhớ dự phòng (In-Memory Fallback Store).
 * Dữ liệu mẫu bám sát lịch thi demo của lớp 10A1/10A2 để giao diện có nội dung
 * ngay cả khi chưa bật Docker PostgreSQL.
 * @type {Array<Object>}
 */
const memExams = [
  {
    id: 1, class_name: '10A1', subject_name: 'Toán', exam_type: 'KT 1 tiết',
    exam_date: '2026-11-20', start_time: '07:30', duration_minutes: 45, room: 'P.302',
    note: 'Chương 1–3: Hàm số, Đạo hàm', semester: 'HK1', school_year: '2026-2027',
    created_at: '2026-11-29T00:00:00.000Z', updated_at: '2026-11-29T00:00:00.000Z',
  },
  {
    id: 2, class_name: '10A1', subject_name: 'Vật lý', exam_type: 'KT 15 phút',
    exam_date: '2026-11-18', start_time: '08:45', duration_minutes: 15, room: 'P.302',
    note: 'Chương 2: Dao động cơ', semester: 'HK1', school_year: '2026-2027',
    created_at: '2026-11-29T00:00:00.000Z', updated_at: '2026-11-29T00:00:00.000Z',
  },
  {
    id: 3, class_name: '10A1', subject_name: 'Toán', exam_type: 'Thi Giữa HK',
    exam_date: '2026-12-02', start_time: '07:30', duration_minutes: 90, room: 'P.205',
    note: 'Toàn bộ nội dung HK1', semester: 'HK1', school_year: '2026-2027',
    created_at: '2026-11-29T00:00:00.000Z', updated_at: '2026-11-29T00:00:00.000Z',
  },
  {
    id: 4, class_name: '10A2', subject_name: 'Ngữ văn', exam_type: 'KT 1 tiết',
    exam_date: '2026-11-21', start_time: '09:35', duration_minutes: 45, room: 'P.204',
    note: 'Unit 1–2: Đọc hiểu văn bản', semester: 'HK1', school_year: '2026-2027',
    created_at: '2026-11-29T00:00:00.000Z', updated_at: '2026-11-29T00:00:00.000Z',
  },
];

/**
 * Sinh khóa chính kế tiếp cho kho bộ nhớ (mô phỏng SERIAL của PostgreSQL).
 * @returns {number} ID lớn nhất hiện có + 1
 */
function nextMemId() {
  return memExams.reduce((max, e) => Math.max(max, Number(e.id) || 0), 0) + 1;
}

/**
 * Sắp xếp lịch thi theo ngày → giờ bắt đầu (NULL xếp cuối) → id.
 * Dùng chung cho cả kết quả PostgreSQL lẫn fallback để thứ tự hiển thị luôn nhất quán.
 *
 * @param {Array<Object>} rows - Danh sách lịch thi thô
 * @returns {Array<Object>} Mảng mới đã sắp xếp (không mutate mảng gốc)
 */
function sortExams(rows) {
  return rows.slice().sort((a, b) => {
    // So sánh chuỗi 'YYYY-MM-DD' cho kết quả trùng với so sánh ngày thực tế
    const byDate = String(a.exam_date || '').localeCompare(String(b.exam_date || ''));
    if (byDate !== 0) return byDate;
    // Giờ trống coi như cuối ngày để không chen lên đầu danh sách
    const timeA = a.start_time || '99:99';
    const timeB = b.start_time || '99:99';
    const byTime = String(timeA).localeCompare(String(timeB));
    if (byTime !== 0) return byTime;
    return Number(a.id) - Number(b.id);
  });
}

/**
 * Lớp ExamRepository - Truy xuất dữ liệu bảng `exams`
 */
export class ExamRepository {
  /**
   * Lấy danh sách lịch thi kèm bộ lọc tùy chọn.
   * Câu lệnh SQL được ghép động theo các điều kiện thực sự truyền vào,
   * mỗi giá trị luôn đi qua placeholder $n nên an toàn trước SQL Injection.
   *
   * @async
   * @param {Object} [filters={}] - Bộ lọc
   * @param {string} [filters.className]  - Tên lớp (VD: '10A1')
   * @param {string} [filters.semester]   - Học kỳ ('HK1' | 'HK2')
   * @param {string} [filters.schoolYear] - Năm học (VD: '2026-2027')
   * @returns {Promise<Array<Object>>} Danh sách lịch thi (snake_case theo cột CSDL)
   * @throws {never} Không ném lỗi DB — lỗi kết nối được hạ tầng `querySafe` chuyển thành null
   */
  static async findAll({ className, semester, schoolYear } = {}) {
    const conditions = [];
    const params = [];

    if (className) {
      params.push(className);
      conditions.push(`class_name = $${params.length}`);
    }
    if (semester) {
      params.push(semester);
      conditions.push(`semester = $${params.length}`);
    }
    if (schoolYear) {
      params.push(schoolYear);
      conditions.push(`school_year = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const res = await query(
      `SELECT * FROM exams
       ${whereClause}
       ORDER BY exam_date ASC, start_time ASC NULLS LAST, id ASC`,
      params
    );
    if (res && res.rows) return res.rows;

    // ── Fallback in-memory (DB offline): lọc bằng JS với cùng ngữ nghĩa SQL ──
    const filtered = memExams.filter(
      (e) =>
        (!className || e.class_name === className) &&
        (!semester || e.semester === semester) &&
        (!schoolYear || e.school_year === schoolYear)
    );
    return sortExams(filtered);
  }

  /**
   * Tìm một lịch thi theo khóa chính.
   * @async
   * @param {number|string} id - Khóa chính lịch thi
   * @returns {Promise<Object|null>} Bản ghi lịch thi hoặc null nếu không tồn tại
   */
  static async findById(id) {
    const numericId = Number(id);

    // Tham số hóa $1: giá trị id do client gửi lên không bao giờ được nối chuỗi vào SQL
    const res = await query('SELECT * FROM exams WHERE id = $1', [numericId]);
    if (res && res.rows) return res.rows[0] || null;

    return memExams.find((e) => Number(e.id) === numericId) || null;
  }

  /**
   * Thêm mới một lịch thi.
   * @async
   * @param {Object} data - Dữ liệu đã được ExamService chuẩn hóa
   * @param {string} data.className        - Tên lớp
   * @param {string} data.subjectName      - Tên môn thi
   * @param {string} data.examType         - Loại kiểm tra/thi
   * @param {string} data.examDate         - Ngày thi 'YYYY-MM-DD'
   * @param {string} [data.startTime]      - Giờ bắt đầu 'HH:MM'
   * @param {number} data.durationMinutes  - Thời lượng (phút)
   * @param {string} [data.room]           - Phòng thi
   * @param {string} [data.note]           - Ghi chú
   * @param {string} data.semester         - Học kỳ
   * @param {string} data.schoolYear       - Năm học
   * @returns {Promise<Object>} Bản ghi vừa tạo (có id)
   */
  static async create(data) {
    // RETURNING * → lấy lại ngay bản ghi kèm id SERIAL và created_at/updated_at
    const res = await query(
      `INSERT INTO exams
         (class_name, subject_name, exam_type, exam_date, start_time,
          duration_minutes, room, note, semester, school_year)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [
        data.className,
        data.subjectName,
        data.examType,
        data.examDate,
        data.startTime ?? null,
        data.durationMinutes,
        data.room ?? null,
        data.note ?? null,
        data.semester,
        data.schoolYear,
      ]
    );
    if (res && res.rows && res.rows.length > 0) return res.rows[0];

    // ── Fallback in-memory ──
    const nowIso = new Date().toISOString();
    const record = {
      id: nextMemId(),
      class_name: data.className,
      subject_name: data.subjectName,
      exam_type: data.examType,
      exam_date: data.examDate,
      start_time: data.startTime ?? null,
      duration_minutes: Number(data.durationMinutes),
      room: data.room ?? null,
      note: data.note ?? null,
      semester: data.semester,
      school_year: data.schoolYear,
      created_at: nowIso,
      updated_at: nowIso,
    };
    memExams.push(record);
    return record;
  }

  /**
   * Cập nhật lịch thi theo khóa chính (chỉ cập nhật các trường được truyền).
   * Mệnh đề SET được ghép động nhưng mọi giá trị vẫn đi qua placeholder $n.
   *
   * @async
   * @param {number|string} id - Khóa chính lịch thi
   * @param {Object} data - Các trường cần cập nhật (camelCase, đã chuẩn hóa)
   * @returns {Promise<Object|null>} Bản ghi sau cập nhật, hoặc null nếu không tồn tại
   */
  static async update(id, data) {
    const numericId = Number(id);
    const setClauses = [];
    const params = [];

    // Ánh xạ camelCase (tầng service) → snake_case (cột CSDL)
    const columnMap = [
      ['className', 'class_name'],
      ['subjectName', 'subject_name'],
      ['examType', 'exam_type'],
      ['examDate', 'exam_date'],
      ['startTime', 'start_time'],
      ['durationMinutes', 'duration_minutes'],
      ['room', 'room'],
      ['note', 'note'],
      ['semester', 'semester'],
      ['schoolYear', 'school_year'],
    ];

    for (const [key, column] of columnMap) {
      if (data[key] !== undefined) {
        params.push(data[key]);
        setClauses.push(`${column} = $${params.length}`);
      }
    }

    if (setClauses.length === 0) {
      // Không có trường nào thay đổi → trả nguyên bản ghi hiện tại
      return this.findById(numericId);
    }

    // updated_at luôn được làm mới bằng NOW() (không nhận từ client)
    setClauses.push('updated_at = NOW()');
    params.push(numericId);

    const res = await query(
      `UPDATE exams SET ${setClauses.join(', ')}
       WHERE id = $${params.length}
       RETURNING *`,
      params
    );
    if (res && res.rows && res.rows.length > 0) return res.rows[0];

    // ── Fallback in-memory ──
    const idx = memExams.findIndex((e) => Number(e.id) === numericId);
    if (idx === -1) return null;
    if (data.className !== undefined) memExams[idx].class_name = data.className;
    if (data.subjectName !== undefined) memExams[idx].subject_name = data.subjectName;
    if (data.examType !== undefined) memExams[idx].exam_type = data.examType;
    if (data.examDate !== undefined) memExams[idx].exam_date = data.examDate;
    if (data.startTime !== undefined) memExams[idx].start_time = data.startTime;
    if (data.durationMinutes !== undefined) memExams[idx].duration_minutes = Number(data.durationMinutes);
    if (data.room !== undefined) memExams[idx].room = data.room;
    if (data.note !== undefined) memExams[idx].note = data.note;
    if (data.semester !== undefined) memExams[idx].semester = data.semester;
    if (data.schoolYear !== undefined) memExams[idx].school_year = data.schoolYear;
    memExams[idx].updated_at = new Date().toISOString();
    return memExams[idx];
  }

  /**
   * Xóa một lịch thi theo khóa chính.
   * @async
   * @param {number|string} id - Khóa chính lịch thi
   * @returns {Promise<Object|null>} Bản ghi vừa xóa (RETURNING *) hoặc null nếu không tồn tại
   */
  static async remove(id) {
    const numericId = Number(id);

    const res = await query('DELETE FROM exams WHERE id = $1 RETURNING *', [numericId]);
    // rowCount = 0 → không có hàng nào khớp id
    if (res && res.rows) return res.rows[0] || null;

    // ── Fallback in-memory ──
    const idx = memExams.findIndex((e) => Number(e.id) === numericId);
    if (idx === -1) return null;
    const [removed] = memExams.splice(idx, 1);
    return removed;
  }
}

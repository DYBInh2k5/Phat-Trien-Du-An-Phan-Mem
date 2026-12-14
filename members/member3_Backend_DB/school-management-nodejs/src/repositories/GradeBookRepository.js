/** Tầng dữ liệu sổ điểm học kỳ, phạm vi phân công và nguồn gốc đầu điểm. Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/GradeBookRepository.js
 * Vai trò: Kho Lưu Trữ Dữ Liệu Sổ Điểm (GradeBook Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tiêu chuẩn: Quy chế đánh giá cho điểm môn học theo Thông tư 22/2021/TT-BGDĐT
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Võ Duy Bình - Lead BA & Dev Team)
 * Ngày cập nhật: 13/11/2026 (Tích hợp hỗ trợ Unit of Work giao dịch nguyên tử)
 * Mô tả:
 *   - Thực thi các câu lệnh SQL tác động lên bảng 'grade_books' trong PostgreSQL.
 *   - Hỗ trợ lưu trữ các đầu điểm: Miệng (Oral), 15 phút, 1 tiết, Giữa kỳ, Cuối kỳ.
 *   - Hỗ trợ lưu điểm (Upsert: tự động INSERT nếu chưa có ID hoặc UPDATE nếu đã có ID).
 *   - Hỗ trợ thực thi câu truy vấn bên trong giao dịch nguyên tử UnitOfWork.
 *   - Cung cấp thao tác khóa/mở khóa sổ điểm hàng loạt theo Lớp và Môn học.
 *   - Tích hợp kho nhớ tạm thời (In-Memory Fallback) khi chưa kết nối CSDL Docker.
 * ==============================================================================
 */

// Cập nhật 12/12/2026 (Codex): đọc bảng điểm cá nhân theo năm và kỳ.
import { resolveAcademicTerm } from '../utils/academicTerm.js';
import { normalizeGradeSemester, normalizeSubjectKey } from '../domain/gradeIdentity.js';
import { querySafe as query, query as queryStrict } from '../config/db.js';

/**
 * Kho dữ liệu bộ nhớ dự phòng cho sổ điểm điện tử
 */
let memGrades = [
  { id: 1, student_id: 1, studentId: 1, student_code: 'HS001', studentCode: 'HS001', student_name: 'Nguyễn Thị Ánh', studentName: 'Nguyễn Thị Ánh', class_name: '10A1', className: '10A1', subject_name: 'Toán', subjectName: 'Toán', semester: 'HK1', school_year: '2024-2025', schoolYear: '2024-2025', score_oral: 9.0, scoreOral: 9.0, score_15m: 8.5, score15m: 8.5, score_1hour: 8.0, score1Hour: 8.0, score_mid_term: 8.5, scoreMidTerm: 8.5, score_final_term: 9.0, scoreFinalTerm: 9.0, average_score: 8.7, averageScore: 8.7, grade_letter: 'Giỏi', gradeLetter: 'Giỏi', status: 'APPROVED' },
  { id: 2, student_id: 1, studentId: 1, student_code: 'HS001', studentCode: 'HS001', student_name: 'Nguyễn Thị Ánh', studentName: 'Nguyễn Thị Ánh', class_name: '10A1', className: '10A1', subject_name: 'Ngữ văn', subjectName: 'Ngữ văn', semester: 'HK1', school_year: '2024-2025', schoolYear: '2024-2025', score_oral: 8.0, scoreOral: 8.0, score_15m: 8.0, score15m: 8.0, score_1hour: 7.5, score1Hour: 7.5, score_mid_term: 8.0, scoreMidTerm: 8.0, score_final_term: 8.5, scoreFinalTerm: 8.5, average_score: 8.1, averageScore: 8.1, grade_letter: 'Giỏi', gradeLetter: 'Giỏi', status: 'APPROVED' },
  { id: 3, student_id: 2, studentId: 2, student_code: 'HS002', studentCode: 'HS002', student_name: 'Trần Văn Bảo', studentName: 'Trần Văn Bảo', class_name: '10A1', className: '10A1', subject_name: 'Toán', subjectName: 'Toán', semester: 'HK1', school_year: '2024-2025', schoolYear: '2024-2025', score_oral: 6.0, scoreOral: 6.0, score_15m: 6.5, score15m: 6.5, score_1hour: 7.0, score1Hour: 7.0, score_mid_term: 6.5, scoreMidTerm: 6.5, score_final_term: 7.0, scoreFinalTerm: 7.0, average_score: 6.7, averageScore: 6.7, grade_letter: 'Khá', gradeLetter: 'Khá', status: 'APPROVED' }
];

/**
 * Lớp GradeBookRepository - Quản lý truy xuất bảng điểm
 */
// Dùng danh mục môn để đối chiếu cả mã và tên cũ trong các truy vấn điểm.
const key = (value) => `regexp_replace(lower(trim(${value})), '^toán học$', 'toán')`;
const name = (value) => `COALESCE((SELECT s.name FROM subjects s
  WHERE lower(trim(s.code)) = lower(trim(${value})) OR ${key('s.name')} = ${key(value)}
  ORDER BY (lower(trim(s.code)) = lower(trim(${value}))) DESC, s.id LIMIT 1), ${value})`;
const populated = `(num_nonnulls(score_oral, score_oral_2, score_15m, score_15m_2,
  score_1hour, score_mid_term, score_final_term) > 0 OR COALESCE(grade_letter IN ('Đ', 'CĐ', 'Đạt', 'Chưa đạt'), false))`;

// So ngày diễn ra tiết với kỳ học, kể cả tuần giao giữa hai kỳ.
const teachingScope = `FROM public.schedules lesson
  JOIN public.academic_terms term
    ON lesson.week_start BETWEEN (term.start_date - (lesson.day_of_week - 1))::text
                             AND (term.end_date - (lesson.day_of_week - 1))::text`;

/**
 * Tạo điều kiện SQL cùng khóa môn, lớp và kỳ cho truy vấn đọc và ghi của GVBM.
 * @param {string} teacher - Tham số SQL đã đánh số cho ID tài khoản.
 * @param {Object} fields - Biểu thức SQL nội bộ cho lớp, môn, kỳ và năm.
 * @returns {string} Điều kiện phân công với các giá trị đầu vào được bind riêng.
 */
function teachingCondition(teacher, { className, subject, semester, year }) {
  return `lesson.teacher_user_id = ${teacher} AND lesson.class_id = ${className}
    AND ${key(name('lesson.subject_name'))} = ${key(name(subject))}
    AND term.semester = ${semester} AND term.school_year = ${year}`;
}

const gradeScopeFields = {
  className: 'grade_books.class_name', subject: 'grade_books.subject_name',
  semester: 'grade_books.semester', year: 'grade_books.school_year',
};

/**
 * Chọn một dòng có dữ liệu cho mỗi học sinh, môn, lớp, kỳ và năm.
 * @param {string} where - Điều kiện nội bộ, dữ liệu đầu vào được bind riêng.
 * @returns {string} Truy vấn dùng chung để đọc sổ điểm.
 */
function grades(where = 'TRUE') {
  return `WITH candidates AS (
    SELECT grade_books.*, ${name('subject_name')} AS subject_name_full
    FROM grade_books WHERE deleted_at IS NULL AND (${where})
  ), grades AS (
    SELECT DISTINCT ON (student_code, class_name, semester, school_year, ${key('subject_name_full')}) *
    FROM candidates
    ORDER BY student_code, class_name, semester, school_year, ${key('subject_name_full')}, ${populated} DESC, id DESC
  )`;
}

/** Kho dữ liệu sổ điểm PostgreSQL. */
export class GradeBookRepository {
  /**
   * Đọc cặp lớp và môn được giao cho tài khoản trong học kỳ đã chọn.
   * @param {number} teacherUserId - ID tài khoản từ phiên xác thực.
   * @param {string} semester - Mã học kỳ.
   * @param {string} schoolYear - Năm học.
   * @returns {Promise<Object[]>} Các lớp và môn trong phân công.
   * @throws {Error} Nếu không đọc được phân công từ PostgreSQL.
   */
  async findTeachingAssignments(teacherUserId, semester, schoolYear) {
    const { rows } = await queryStrict(
      `SELECT DISTINCT lesson.class_id, ${name('lesson.subject_name')} AS subject_name
       ${teachingScope} WHERE lesson.teacher_user_id = $1 AND term.semester = $2 AND term.school_year = $3
       AND NULLIF(trim(lesson.subject_name), '') IS NOT NULL`, [teacherUserId, semester, schoolYear],
    );
    return rows;
  }

  /**
   * Lấy toàn bộ các bản ghi điểm môn học trong hệ thống
   * @async
   * @returns {Promise<Array<Object>>}
   */
  async findAll() {
    const res = await query(`${grades()} SELECT * FROM grades ORDER BY id ASC`);
    if (res && res.rows) return res.rows;
    return memGrades;
  }

  /**
   * Lấy sổ điểm có phân trang và tìm kiếm server-side.
   * Tương thích ngược: nếu không truyền page/limit → trả toàn bộ dưới dạng { data, total, page:1, totalPages:1 }.
   *
   * @async
   * @param {Object} opts
   * @param {number}  [opts.page=1]
   * @param {number}  [opts.limit=0]        - 0 = không phân trang
   * @param {string}  [opts.search='']      - Tìm theo tên học sinh hoặc mã HS
   * @param {string}  [opts.className='']   - Lọc theo lớp
   * @param {string}  [opts.subjectName=''] - Lọc theo môn học
   * @param {string}  [opts.semester='']    - Lọc theo học kỳ
   * @param {string}  [opts.schoolYear='']  - Lọc theo năm học
   * @param {string}  [opts.studentCode=''] - Lọc theo mã học sinh
   * @param {number}  [opts.teacherUserId] - Chỉ trả điểm theo phân công của tài khoản GVBM
   * @returns {Promise<{ data: Array, total: number, page: number, totalPages: number }>}
   */
  async findPaginated({
    page = 1, limit = 0, search = '',
    className = '', subjectName = '', semester = '', schoolYear = '', studentCode = '', teacherUserId
  } = {}) {
    // ── PostgreSQL ────────────────────────────────────────────────────────────
    const params = [];
    const conditions = [];

    if (className)   { params.push(className);   conditions.push(`class_name = $${params.length}`); }
    if (subjectName) { params.push(subjectName);  conditions.push(`${key(name('subject_name'))} = ${key(name('$' + params.length + '::text'))}`); }
    if (semester)    { params.push(semester);     conditions.push(`semester = $${params.length}`); }
    if (schoolYear)  { params.push(schoolYear);   conditions.push(`school_year = $${params.length}`); }
    if (studentCode) { params.push(studentCode);  conditions.push(`student_code = $${params.length}`); }
    if (search) {
      params.push(`%${search}%`);
      const p = params.length;
      conditions.push(`(student_name ILIKE $${p} OR student_code ILIKE $${p})`);
    }
    const scoped = teacherUserId != null;
    const run = scoped ? queryStrict : query;
    if (scoped) {
      params.push(teacherUserId);
      conditions.push(`EXISTS (SELECT 1 ${teachingScope} WHERE ${teachingCondition('$' + params.length, gradeScopeFields)})`);
    }

    const cte = grades(conditions.join(' AND ') || 'TRUE');

    const countRes = await run(
      `${cte} SELECT COUNT(*) AS total FROM grades`, params
    );

    if (countRes && countRes.rows) {
      const total = parseInt(countRes.rows[0].total, 10);
      let dataQuery = `${cte} SELECT * FROM grades ORDER BY student_name, subject_name_full, id`;
      const dataParams = [...params];
      if (limit > 0) {
        dataParams.push(limit);
        dataQuery += ` LIMIT $${dataParams.length}`;
        dataParams.push((page - 1) * limit);
        dataQuery += ` OFFSET $${dataParams.length}`;
      }
      const dataRes = await run(dataQuery, dataParams);
      if (dataRes && dataRes.rows) {
        const totalPages = limit > 0 ? Math.ceil(total / limit) : 1;
        return { data: dataRes.rows, total, page, totalPages };
      }
    }

    // ── Fallback in-memory ────────────────────────────────────────────────────
    let filtered = [...memGrades];
    if (className)   filtered = filtered.filter(g => g.class_name === className   || g.className === className);
    if (subjectName) filtered = filtered.filter(g => g.subject_name === subjectName || g.subjectName === subjectName);
    if (semester)    filtered = filtered.filter(g => g.semester === semester);
    if (schoolYear)  filtered = filtered.filter(g => g.school_year === schoolYear || g.schoolYear === schoolYear);
    if (studentCode) filtered = filtered.filter(g => g.student_code === studentCode || g.studentCode === studentCode);
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(g =>
        (g.student_name || g.studentName || '').toLowerCase().includes(q) ||
        (g.student_code || g.studentCode || '').toLowerCase().includes(q)
      );
    }
    filtered.sort((a, b) =>
      (a.student_name || a.studentName || '').localeCompare(b.student_name || b.studentName || '', 'vi')
    );
    const total = filtered.length;
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 1;
    const data = limit > 0 ? filtered.slice((page - 1) * limit, page * limit) : filtered;
    return { data, total, page, totalPages };
  }

  /**
   * Lấy toàn bộ grades theo lớp + học kỳ, kèm semester filter.
   * @async
   * @param {string} className
   * @param {string} [semester]
   * @param {string} [schoolYear]
   * @param {number} [teacherUserId] - ID tài khoản GVBM khi cần giới hạn phân công.
   * @returns {Promise<Array<Object>>}
   */
  async findByClassNameAndSemester(className, semester, schoolYear, teacherUserId) {
    if (teacherUserId != null) {
      return (await this.findPaginated({ className, semester, schoolYear, teacherUserId })).data;
    }
    const params = [className];
    const conditions = ['class_name = $1'];
    if (semester) { params.push(semester); conditions.push(`semester = $${params.length}`); }
    if (schoolYear) { params.push(schoolYear); conditions.push(`school_year = $${params.length}`); }
    const res = await query(
      `${grades(conditions.join(' AND '))} SELECT * FROM grades ORDER BY student_name, subject_name_full`,
      params
    );
    if (res && res.rows) return res.rows;
    return memGrades.filter(
      (g) => (g.class_name === className || g.className === className) &&
             (!semester || g.semester === semester)
    );
  }

  /**
   * Tìm bản ghi điểm theo khóa chính ID
   * @async
   * @param {number|string} id
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    const res = await query('SELECT * FROM grade_books WHERE id = $1', [id]);
    if (res && res.rows) return res.rows[0] || null;
    return memGrades.find(g => g.id === parseInt(id, 10)) || null;
  }

  /**
   * Lấy một bản ghi mỗi môn trong một học kỳ và năm học của học sinh.
   * @param {string} studentCode - Mã học sinh.
   * @param {Object} [term] - Năm học và học kỳ cần lọc.
   * @returns {Promise<Array<Object>>} Các dòng điểm còn hiệu lực.
   */
  async findByStudentCode(studentCode, { semester, schoolYear } = {}) {
    const termKey = normalizeGradeSemester(semester);
    const normalizedTerm = `CASE UPPER(TRIM(semester))
      WHEN '1' THEN 'HK1' WHEN '2' THEN 'HK2' ELSE UPPER(TRIM(semester)) END`;
    // CTE lọc năm/kỳ trước, rồi chọn dòng có điểm khi học sinh có lịch sử chuyển lớp.
    const res = await query(
      `${grades(`student_code = $1 AND ($2::text IS NULL OR school_year = $2)
        AND ($3::text IS NULL OR ${normalizedTerm} = $3)`)}
       SELECT * FROM grades ORDER BY school_year, ${normalizedTerm}, ${populated} DESC, id DESC`,
      [studentCode, schoolYear || null, termKey],
    );
    if (res && res.rows) {
      // Các danh mục cũ có thể thiếu bí danh. Chuẩn hóa thêm ở tầng ứng dụng để
      // kết quả độc lập với quy tắc viết hoa và dấu của collation PostgreSQL.
      const unique = new Map();
      for (const row of res.rows) {
        const term = normalizeGradeSemester(row.semester) || row.semester;
        const subject = row.subject_name_full || row.subject_name;
        const identity = JSON.stringify([row.school_year, term, normalizeSubjectKey(subject)]);
        if (!unique.has(identity)) unique.set(identity, { ...row, semester: term, subject_name: subject });
      }
      return [...unique.values()];
    }
    return memGrades.filter((row) => row.student_code === studentCode &&
      (!schoolYear || row.school_year === schoolYear) &&
      (!termKey || normalizeGradeSemester(row.semester) === termKey));
  }

  /**
   * Lấy sổ điểm của tất cả học sinh trong một Lớp học
   * @async
   * @param {string} className - Tên lớp (ví dụ: '10A1')
   * @returns {Promise<Array<Object>>}
   */
  async findByClassName(className) {
    const res = await query(`${grades('class_name = $1')} SELECT * FROM grades`, [className]);
    if (res && res.rows) return res.rows;
    return memGrades.filter(g => g.class_name === className || g.className === className);
  }

  /**
   * Lấy sổ điểm cụ thể của một Lớp và một Môn học (phục vụ màn hình GradebookPage của giáo viên bộ môn)
   * @async
   * @param {string} className - Tên lớp (ví dụ: '10A1')
   * @param {string} subjectName - Tên môn học (ví dụ: 'Toán')
   * @returns {Promise<Array<Object>>}
   */
  async findByClassNameAndSubjectName(className, subjectName) {
    const res = await query(`${grades(`class_name = $1 AND ${key(name('subject_name'))} = ${key(name('$2::text'))}`)} SELECT * FROM grades`, [className, subjectName]);
    if (res && res.rows) return res.rows;
    return memGrades.filter(g => (g.class_name === className || g.className === className) && (g.subject_name === subjectName || g.subjectName === subjectName));
  }

  /**
   * Tuần tự hóa lô ghi với thao tác chốt sổ và khóa môn, kể cả khi chưa có dòng chốt.
   * @param {Object} uow - Giao dịch của bảng tính.
   * @returns {Promise<void>}
   */
  async lockClosureWrites(uow) {
    if (!uow?.client) throw Object.assign(new Error('Không thể mở giao dịch lưu sổ điểm.'), { statusCode: 503 });
    await uow.query('LOCK TABLE grade_book_closures IN SHARE MODE');
    await uow.query('LOCK TABLE grade_books IN SHARE ROW EXCLUSIVE MODE');
  }

  /**
   * Lưu điểm theo khóa nghiệp vụ, nhận diện cả mã và tên môn cũ.
   * @param {Object} gb - Điểm đã tính trung bình.
   * @param {Object|null} uow - Giao dịch bảng tính.
   * @param {Object|null} userContext - ID tài khoản xác thực, vai trò và lớp được phép cập nhật.
   * @returns {Promise<Object|null>} Dòng đã lưu hoặc null nếu dòng mới còn trống.
   * @throws {Error} Nếu sổ học kỳ hoặc sổ môn đã khóa.
   */
  async saveGradeRow(gb, uow, userContext) {
    const run = uow?.client ? uow.query.bind(uow) : queryStrict;
    if (gb.id) {
      // Lấy lớp và kỳ từ bản ghi thật để UPDATE theo ID dùng đúng khóa nghiệp vụ.
      const { rows: [stored] } = await run('SELECT * FROM grade_books WHERE id = $1 AND deleted_at IS NULL', [gb.id]);
      if (!stored) throw Object.assign(new Error('Không tìm thấy bản ghi điểm.'), { statusCode: 404 });
      gb = {
        ...gb, studentCode: stored.student_code, className: stored.class_name,
        subjectName: stored.subject_name, semester: stored.semester, schoolYear: stored.school_year,
      };
    }
    if (userContext?.role === 'GVCN' && gb.className !== userContext.gvcnClassName) {
      throw Object.assign(new Error('GVCN chỉ được nhập điểm lớp chủ nhiệm của mình.'), { statusCode: 403 });
    }
    // Dùng cùng một kỳ cho kiểm tra phân công, khóa sổ và câu lệnh ghi.
    gb = { ...gb, ...await resolveAcademicTerm(gb, run) };
    const year = gb.schoolYear;
    if (userContext?.role === 'GV') {
      // Khóa tiết phân công tới cuối giao dịch để BGH không thể đổi chủ tiết giữa lúc ghi điểm.
      const { rows } = await run(
        `SELECT 1 ${teachingScope} WHERE ${teachingCondition('$1', {
          className: '$2', subject: '$3::text', semester: '$4', year: '$5',
        })} LIMIT 1 FOR SHARE OF lesson, term`,
        [userContext.id, gb.className, gb.subjectName, gb.semester, year],
      );
      if (!rows.length) {
        throw Object.assign(new Error('Bạn chỉ được nhập điểm môn và lớp đã được phân công trong học kỳ này.'),
          { statusCode: 403, code: 'GRADE_TEACHING_SCOPE' });
      }
      if (!gb.id) {
        const { rows: [student] } = await run(
          'SELECT id, full_name FROM students WHERE student_code = $1 AND class_name = $2 AND deleted_at IS NULL FOR SHARE',
          [gb.studentCode, gb.className],
        );
        if (!student) throw Object.assign(new Error('Học sinh không thuộc lớp được nhập điểm.'), { statusCode: 403 });
        gb = { ...gb, studentId: student.id, studentName: student.full_name };
      }
    }
    const closure = await run(
      `SELECT 1 FROM grade_book_closures
       WHERE (class_id = $1 OR class_name = $1) AND semester = $2 AND school_year = $3
         AND status IN ('submitted', 'locked')`, [gb.className, gb.semester, year],
    );
    if (closure.rows.length) throw Object.assign(new Error('Sổ điểm học kỳ đã chốt hoặc đã khóa.'), { statusCode: 409 });

    const existing = await run(
      `SELECT id, student_code, status FROM grade_books WHERE (student_code = $1 OR status = 'LOCKED') AND class_name = $2
         AND semester = $3 AND school_year = $4 AND deleted_at IS NULL
         AND ${key(name('subject_name'))} = ${key(name('$5::text'))}
       ORDER BY ${populated} DESC, id DESC FOR UPDATE`,
      [gb.studentCode, gb.className, gb.semester, year, gb.subjectName],
    );
    if (existing.rows.some((row) => row.status === 'LOCKED')) {
      throw Object.assign(new Error('Sổ điểm môn học đã khóa.'), { statusCode: 409 });
    }
    if (!existing.rows.length && gb.averageScore == null && (!gb.gradeLetter || gb.gradeLetter === 'Chưa xếp loại')) return null;

    const canonical = await run(`SELECT ${name('$1::text')} AS name`, [gb.subjectName]);
    if (uow?.client) {
      // Trigger nhận tài khoản từ giao dịch hiện tại, tách biệt với dữ liệu người dùng gửi trong form.
      await run("SELECT set_config('htqllh.grade_author_id', $1, true)", [String(userContext?.id ?? '')]);
    }
    const saved = await this.save({ ...gb, id: gb.id ?? existing.rows[0]?.id, subjectName: canonical.rows[0].name }, uow);
    // Xóa mềm các bản ghi bí danh còn lại khi lưu dòng để giữ lịch sử đối soát.
    if (existing.rows.length > 1) {
      await run('UPDATE grade_books SET deleted_at = NOW() WHERE id = ANY($1::int[])',
        [existing.rows.filter((row) => row.id !== saved.id).map((row) => row.id)]);
    }
    return saved;
  }

  /**
   * Lưu bản ghi điểm học sinh (Tự động UPDATE nếu đã có id, hoặc INSERT nếu chưa có id)
   * Hỗ trợ thực thi bên trong giao dịch nguyên tử (ACID Transaction) khi truyền đối tượng giao dịch.
   * @async
   * @param {Object} gb - Bản ghi điểm học sinh
   * @param {Object|null} [uow=null] - Đối tượng điều phối giao dịch (có phương thức query và thuộc tính client)
   * @returns {Promise<Object>} Bản ghi điểm sau khi lưu
   * @throws {Error} Nếu câu lệnh SQL thất bại trong giao dịch nghiêm ngặt
   */
  async save(gb, uow = null) {
    // Xác định hàm thực thi truy vấn: ưu tiên uow.query nếu có giao dịch đang mở và client hợp lệ
    const executeQuery = (uow && typeof uow.query === 'function' && uow.client)
      ? (sql, params) => uow.query(sql, params)
      : queryStrict;

    if (gb.id) {
      // PBI-36: UPDATE theo id kèm Optimistic Locking nếu client truyền version
      const hasExpectedVersion = gb.version !== undefined && gb.version !== null;
      const params = [
        gb.scoreOral, gb.score15m, gb.score1Hour, gb.scoreMidTerm, gb.scoreFinalTerm,
        gb.averageScore, gb.gradeLetter, gb.status || 'APPROVED', gb.id,
        gb.scoreOral2 ?? null, gb.score15m2 ?? null, gb.teacherComment ?? gb.teacher_comment ?? null,
      ];
      let sql = `UPDATE grade_books SET score_oral = $1, score_15m = $2, score_1hour = $3,
            score_mid_term = $4, score_final_term = $5, average_score = $6,
            grade_letter = $7, status = $8, score_oral_2 = $10, score_15m_2 = $11,
            teacher_comment = COALESCE($12, teacher_comment), version = version + 1
         WHERE id = $9 AND deleted_at IS NULL`;
      if (hasExpectedVersion) {
        params.push(parseInt(gb.version, 10));
        sql += ` AND version = $${params.length}`;
      }
      sql += ' RETURNING *';

      const res = await executeQuery(sql, params);
      if (res && res.rows) {
        if (res.rows.length > 0) return res.rows[0];
        if (hasExpectedVersion) {
          const conflictErr = new Error('Bảng điểm đã được giáo viên khác cập nhật trước đó (xung đột phiên bản). Vui lòng tải lại.');
          conflictErr.code = 'OPTIMISTIC_LOCK_CONFLICT';
          conflictErr.statusCode = 409;
          throw conflictErr;
        }
      }
      return gb;
    }

    const { schoolYear, semester } = await resolveAcademicTerm(gb, executeQuery);
    // UPSERT theo Unique constraint (student_code, subject_name, class_name, semester, school_year)
    const res = await executeQuery(
      `INSERT INTO grade_books
         (student_id, student_code, student_name, class_name, subject_name,
          semester, school_year, score_oral, score_oral_2, score_15m, score_15m_2,
          score_1hour, score_mid_term, score_final_term, average_score, grade_letter, status, teacher_comment)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       ON CONFLICT (student_code, subject_name, class_name, semester, school_year)
       DO UPDATE SET
         score_oral       = EXCLUDED.score_oral,
         score_oral_2     = EXCLUDED.score_oral_2,
         score_15m        = EXCLUDED.score_15m,
         score_15m_2      = EXCLUDED.score_15m_2,
         score_1hour      = EXCLUDED.score_1hour,
         score_mid_term   = EXCLUDED.score_mid_term,
         score_final_term = EXCLUDED.score_final_term,
         average_score    = EXCLUDED.average_score,
         grade_letter     = EXCLUDED.grade_letter,
         status           = EXCLUDED.status,
         teacher_comment  = COALESCE(EXCLUDED.teacher_comment, grade_books.teacher_comment)
       RETURNING *`,
      [gb.studentId ?? null, gb.studentCode, gb.studentName, gb.className, gb.subjectName,
       semester, schoolYear,
       gb.scoreOral, gb.scoreOral2 ?? null,
       gb.score15m,  gb.score15m2  ?? null,
       gb.score1Hour, gb.scoreMidTerm, gb.scoreFinalTerm,
       gb.averageScore, gb.gradeLetter, gb.status || 'APPROVED',
       gb.teacherComment ?? gb.teacher_comment ?? null]
    );
    if (res && res.rows && res.rows.length > 0) return res.rows[0];
    return gb;
  }

  /**
   * Cập nhật trạng thái khóa/mở khóa sổ điểm hàng loạt cho cả một lớp theo môn
   * @async
   * @param {string} className - Tên lớp (ví dụ: '10A1')
   * @param {string} subjectName - Tên môn học (ví dụ: 'Toán')
   * @param {'APPROVED'|'LOCKED'|'DRAFT'} status - Trạng thái mới cần áp dụng
   */
  async updateStatusByClassAndSubject(className, subjectName, status) {
    await queryStrict(`UPDATE grade_books SET status = $1 WHERE class_name = $2 AND deleted_at IS NULL
      AND ${key(name('subject_name'))} = ${key(name('$3::text'))}`, [status, className, subjectName]);
    // Cập nhật kho nhớ tạm
    memGrades.forEach(g => {
      if ((g.class_name === className || g.className === className) && (g.subject_name === subjectName || g.subjectName === subjectName)) {
        g.status = status;
      }
    });
  }
}

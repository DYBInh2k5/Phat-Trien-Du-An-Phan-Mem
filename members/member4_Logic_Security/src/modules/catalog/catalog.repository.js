/** Danh mục: năm học, học kỳ, môn, khối-môn, lớp, GVCN, ghi danh. Chỉ SQL. */
const toSchoolYear = (r) => ({
  id: r.id,
  code: r.code,
  startDate: r.start_date,
  endDate: r.end_date,
  status: r.status,
});
const toSemester = (r) => ({
  id: r.id,
  schoolYearId: r.school_year_id,
  termNo: r.term_no,
  code: r.code,
  startDate: r.start_date,
  endDate: r.end_date,
});
const toSubject = (r) => ({
  id: r.id,
  code: r.code,
  name: r.name,
  evaluationMode: r.evaluation_mode,
  credits: r.credits,
  gradeLevels: r.grade_levels ?? [],
});
const SUBJECT_SELECT = `
  SELECT s.*, (
    SELECT coalesce(json_agg(json_build_object('gradeLevel', gs.grade_level,
                                               'periodsPerYear', gs.periods_per_year)
                             ORDER BY gs.grade_level), '[]')
    FROM grade_subjects gs WHERE gs.subject_id = s.id AND gs.deleted_at IS NULL
  ) AS grade_levels
  FROM subjects s WHERE s.deleted_at IS NULL`;
const toClass = (r) =>
  r && {
    id: r.id,
    schoolYearId: r.school_year_id,
    schoolYearCode: r.school_year_code,
    gradeLevel: r.grade_level,
    name: r.name,
    room: r.room,
    homeroomTeacher: r.teacher_id
      ? { teacherId: r.teacher_id, userId: r.teacher_user_id, fullName: r.teacher_name }
      : null,
  };

const CLASS_SELECT = `
  SELECT c.id, c.school_year_id, sy.code AS school_year_code, c.grade_level, c.name, c.room,
         h.teacher_id, h.teacher_user_id, h.teacher_name
  FROM classes c
  JOIN school_years sy ON sy.id = c.school_year_id
  LEFT JOIN v_current_homerooms h ON h.class_id = c.id
  WHERE c.deleted_at IS NULL`;

/** Bảng tham chiếu tới từng loại danh mục (chỉ đếm bản ghi còn sống) — dùng để chặn xóa đang dùng. */
const USAGE = {
  semester: [
    ['teaching_assignments', 'semester_id', 'phân công giảng dạy'],
    ['gradebooks', 'semester_id', 'sổ điểm'],
    ['tuition_invoices', 'semester_id', 'hóa đơn học phí'],
  ],
  subject: [
    ['teaching_assignments', 'subject_id', 'phân công giảng dạy'],
    ['gradebooks', 'subject_id', 'sổ điểm'],
    ['teachers', 'specialization_subject_id', 'chuyên môn giáo viên'],
  ],
  class: [
    ['enrollments', 'class_id', 'học sinh đã xếp lớp'],
    ['teaching_assignments', 'class_id', 'phân công giảng dạy'],
    ['gradebooks', 'class_id', 'sổ điểm'],
    ['attendance_records', 'class_id', 'điểm danh'],
  ],
};

export function createCatalogRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    /**
     * @param {'semester'|'subject'|'class'} kind
     * @returns {Promise<string[]>} nhãn các loại dữ liệu đang tham chiếu tới bản ghi (rỗng = xóa được)
     */
    async usage(kind, id, client) {
      const sql = USAGE[kind]
        .map(
          ([table, column], i) =>
            `SELECT ${i} AS i WHERE EXISTS (SELECT 1 FROM ${table} WHERE ${column} = $1 AND deleted_at IS NULL)`,
        )
        .join(' UNION ALL ');
      const { rows } = await exec(client).query(sql, [id]);
      return rows.map((r) => USAGE[kind][r.i][2]);
    },

    async updateSemesterDates(id, { startDate, endDate }, client) {
      const { rows } = await exec(client).query(
        `UPDATE semesters SET start_date = $2, end_date = $3 WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
        [id, startDate ?? null, endDate ?? null],
      );
      return toSemester(rows[0]);
    },
    async softDeleteSemester(id, client) {
      await exec(client).query('UPDATE semesters SET deleted_at = now() WHERE id = $1', [id]);
    },

    async updateSubject(id, { name, evaluationMode, credits }, client) {
      await exec(client).query(
        `UPDATE subjects SET name = coalesce($2, name), evaluation_mode = coalesce($3, evaluation_mode),
                             credits = coalesce($4, credits)
         WHERE id = $1 AND deleted_at IS NULL`,
        [id, name ?? null, evaluationMode ?? null, credits ?? null],
      );
    },
    /** Thay toàn bộ danh sách khối học môn này: khối không còn trong danh sách bị xóa mềm. */
    async replaceGradeLevels(subjectId, gradeLevels, client) {
      await exec(client).query(
        `UPDATE grade_subjects SET deleted_at = now()
         WHERE subject_id = $1 AND deleted_at IS NULL AND NOT (grade_level = ANY($2::smallint[]))`,
        [subjectId, gradeLevels.map((g) => g.gradeLevel)],
      );
    },
    async softDeleteSubject(id, client) {
      await exec(client).query(
        'UPDATE grade_subjects SET deleted_at = now() WHERE subject_id = $1 AND deleted_at IS NULL',
        [id],
      );
      await exec(client).query('UPDATE subjects SET deleted_at = now() WHERE id = $1', [id]);
    },

    async updateClass(id, { name, room, gradeLevel }, client) {
      await exec(client).query(
        `UPDATE classes SET name = coalesce($2, name), grade_level = coalesce($3, grade_level),
                            room = CASE WHEN $4 THEN $5 ELSE room END
         WHERE id = $1 AND deleted_at IS NULL`,
        [id, name ?? null, gradeLevel ?? null, room !== undefined, room ?? null],
      );
    },
    /** Xóa mềm lớp + kết thúc phân công GVCN đang hiệu lực (để GV đó nhận lớp khác cùng năm). */
    async softDeleteClass(id, client) {
      await exec(client).query(
        `UPDATE homeroom_assignments SET end_date = greatest(current_date, start_date), deleted_at = now()
         WHERE class_id = $1 AND deleted_at IS NULL`,
        [id],
      );
      await exec(client).query('UPDATE classes SET deleted_at = now() WHERE id = $1', [id]);
    },

    async listSchoolYears(client) {
      const { rows } = await exec(client).query(
        'SELECT * FROM school_years WHERE deleted_at IS NULL ORDER BY start_date DESC',
      );
      return rows.map(toSchoolYear);
    },
    async createSchoolYear({ code, startDate, endDate, status }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO school_years (code, start_date, end_date, status) VALUES ($1, $2, $3, $4) RETURNING *`,
        [code, startDate, endDate, status],
      );
      return toSchoolYear(rows[0]);
    },
    /** forUpdate: khóa dòng để chuyển trạng thái không đua với request khác. */
    async findSchoolYear(id, client, { forUpdate = false } = {}) {
      const { rows } = await exec(client).query(
        `SELECT * FROM school_years WHERE id = $1 AND deleted_at IS NULL ${forUpdate ? 'FOR UPDATE' : ''}`,
        [id],
      );
      return rows[0] ? toSchoolYear(rows[0]) : null;
    },
    async findActiveSchoolYear(client, { forUpdate = false } = {}) {
      const { rows } = await exec(client).query(
        `SELECT * FROM school_years WHERE status = 'ACTIVE' AND deleted_at IS NULL ${forUpdate ? 'FOR UPDATE' : ''}`,
      );
      return rows[0] ? toSchoolYear(rows[0]) : null;
    },
    async updateSchoolYearDates(id, { startDate, endDate }, client) {
      const { rows } = await exec(client).query(
        `UPDATE school_years SET start_date = coalesce($2, start_date), end_date = coalesce($3, end_date)
         WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
        [id, startDate ?? null, endDate ?? null],
      );
      return toSchoolYear(rows[0]);
    },
    async setSchoolYearStatus(id, status, client) {
      const { rows } = await exec(client).query(
        'UPDATE school_years SET status = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING *',
        [id, status],
      );
      return toSchoolYear(rows[0]);
    },
    async countSemesters(schoolYearId, client) {
      const { rows } = await exec(client).query(
        'SELECT count(*)::int AS n FROM semesters WHERE school_year_id = $1 AND deleted_at IS NULL',
        [schoolYearId],
      );
      return rows[0].n;
    },
    async listSemesters(schoolYearId, client) {
      const { rows } = await exec(client).query(
        `SELECT * FROM semesters WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR school_year_id = $1)
         ORDER BY school_year_id, term_no`,
        [schoolYearId ?? null],
      );
      return rows.map(toSemester);
    },
    async findSemester(id, client) {
      const { rows } = await exec(client).query(
        'SELECT * FROM semesters WHERE id = $1 AND deleted_at IS NULL',
        [id],
      );
      return rows[0] ? toSemester(rows[0]) : null;
    },
    async createSemester({ schoolYearId, termNo, startDate, endDate }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO semesters (school_year_id, term_no, start_date, end_date) VALUES ($1, $2, $3, $4) RETURNING *`,
        [schoolYearId, termNo, startDate ?? null, endDate ?? null],
      );
      return toSemester(rows[0]);
    },
    async listSubjects(client) {
      const { rows } = await exec(client).query(`${SUBJECT_SELECT} ORDER BY s.code`);
      return rows.map(toSubject);
    },
    async findSubject(id, client) {
      const { rows } = await exec(client).query(`${SUBJECT_SELECT} AND s.id = $1`, [id]);
      return rows[0] ? toSubject(rows[0]) : null;
    },
    async createSubject({ code, name, evaluationMode, credits }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO subjects (code, name, evaluation_mode, credits) VALUES ($1, $2, $3, $4) RETURNING *`,
        [code, name, evaluationMode, credits],
      );
      return toSubject(rows[0]);
    },
    async upsertGradeSubject({ gradeLevel, subjectId, periodsPerYear }, client) {
      await exec(client).query(
        `INSERT INTO grade_subjects (grade_level, subject_id, periods_per_year) VALUES ($1, $2, $3)
         ON CONFLICT (grade_level, subject_id) WHERE deleted_at IS NULL
         DO UPDATE SET periods_per_year = EXCLUDED.periods_per_year`,
        [gradeLevel, subjectId, periodsPerYear],
      );
    },
    async listClasses({ schoolYearId, classIds }, client) {
      const { rows } = await exec(client).query(
        `${CLASS_SELECT}
           AND ($1::uuid IS NULL OR c.school_year_id = $1)
           AND ($2::uuid[] IS NULL OR c.id = ANY($2))
         ORDER BY sy.code DESC, c.grade_level, c.name COLLATE natural_vi`,
        [schoolYearId ?? null, classIds],
      );
      return rows.map(toClass);
    },
    async findClass(id, client) {
      const { rows } = await exec(client).query(`${CLASS_SELECT} AND c.id = $1`, [id]);
      return toClass(rows[0]);
    },
    async createClass({ schoolYearId, gradeLevel, name, room }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO classes (school_year_id, grade_level, name, room) VALUES ($1, $2, $3, $4) RETURNING id`,
        [schoolYearId, gradeLevel, name, room ?? null],
      );
      return rows[0].id;
    },
    /** Đổi GVCN: kết thúc phân công hiện tại rồi tạo phân công mới. */
    async setHomeroom({ classId, schoolYearId, teacherId }, client) {
      await exec(client).query(
        `UPDATE homeroom_assignments SET end_date = current_date
         WHERE class_id = $1 AND end_date IS NULL AND deleted_at IS NULL`,
        [classId],
      );
      await exec(client).query(
        `INSERT INTO homeroom_assignments (class_id, school_year_id, teacher_id) VALUES ($1, $2, $3)`,
        [classId, schoolYearId, teacherId],
      );
    },
    async findTeacher(id, client) {
      const { rows } = await exec(client).query(
        `SELECT t.id, t.user_id, t.staff_code, u.full_name FROM teachers t
         JOIN users u ON u.id = t.user_id
         WHERE t.id = $1 AND t.deleted_at IS NULL AND u.deleted_at IS NULL`,
        [id],
      );
      return rows[0] ?? null;
    },
    async listTeachers(client) {
      const { rows } = await exec(client).query(
        `SELECT t.id, t.user_id, t.staff_code, u.full_name, u.avatar_url, s.code AS specialization
         FROM teachers t JOIN users u ON u.id = t.user_id
         LEFT JOIN subjects s ON s.id = t.specialization_subject_id
         WHERE t.deleted_at IS NULL AND u.deleted_at IS NULL ORDER BY t.staff_code`,
      );
      return rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        staffCode: r.staff_code,
        fullName: r.full_name,
        avatarUrl: r.avatar_url,
        specialization: r.specialization,
      }));
    },
    async studentExists(studentId, client) {
      const { rowCount } = await exec(client).query(
        'SELECT 1 FROM students WHERE id = $1 AND deleted_at IS NULL',
        [studentId],
      );
      return rowCount === 1;
    },

    async enroll({ studentId, classId, schoolYearId, enrolledOn }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO enrollments (student_id, class_id, school_year_id, enrolled_on)
         VALUES ($1, $2, $3, coalesce($4::date, current_date)) RETURNING id`,
        [studentId, classId, schoolYearId, enrolledOn ?? null],
      );
      return rows[0].id;
    },
    async listClassStudents(classId, client) {
      const { rows } = await exec(client).query(
        `SELECT e.id AS enrollment_id, s.id, s.student_code, s.full_name, s.gender, s.date_of_birth,
                s.photo_url, e.status
         FROM enrollments e JOIN students s ON s.id = e.student_id
         WHERE e.class_id = $1 AND e.deleted_at IS NULL AND s.deleted_at IS NULL
         ORDER BY s.student_code`,
        [classId],
      );
      return rows.map((r) => ({
        enrollmentId: r.enrollment_id,
        studentId: r.id,
        studentCode: r.student_code,
        fullName: r.full_name,
        gender: r.gender,
        dateOfBirth: r.date_of_birth,
        photoUrl: r.photo_url,
        enrollmentStatus: r.status,
      }));
    },
  };
}

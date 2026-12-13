/** Tầng nghiệp vụ ứng dụng. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/** GradeBookService.js — Cập nhật sổ điểm học kỳ, nhóm HTQLLH / Codex, 10/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/GradeBookService.js
 * Vai trò: Tầng Nghiệp Vụ Sổ Điểm Điện Tử & Tính Điểm Trung Bình Môn (GradeBook Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Nghiệp Vụ Cốt Lõi (Application Business Rules)
 * Tiêu chuẩn học vụ: Quy chế đánh giá học sinh THPT theo Thông tư 22/2021/TT-BGDĐT
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, tích hợp GradeBook Entity & gỡ phụ thuộc cứng)
 * Công thức tính điểm trung bình môn học kỳ (ĐTBmhk):
 *   ĐTBmhk = (Miệng_1 + Miệng_2 + 15p_1 + 15p_2 + 1 Tiết*2 + Giữa Kỳ*2 + Cuối Kỳ*3) / 9
 * Quy tắc an toàn:
 *   - Quản lý giao dịch nguyên tử (Atomic Transaction) qua unitOfWorkFactory.
 *   - Ghi nhật ký kiểm toán qua auditLogger được tiêm vào.
 *   - Kiểm tra trạng thái khóa sổ điểm (isLocked()): ngăn chặn sửa điểm khi đã chốt sổ.
 * ==============================================================================
 */

import { resolveAcademicTerm } from '../utils/academicTerm.js';
import { GradeBook } from '../entities/GradeBook.js';
import { normalizeSubjectKey as normalizeAssignedSubject } from '../domain/gradeIdentity.js';

/**
 * Lớp GradeBookService - Điều phối toàn bộ nghiệp vụ sổ điểm môn học, phúc khảo và gửi phiếu điểm
 */
export class GradeBookService {
  /**
   * Khởi tạo GradeBookService với các phụ thuộc được tiêm qua Constructor DI
   * @param {Object} deps - Các phụ thuộc nghiệp vụ
   * @param {Object} deps.gradeBookRepo - Kho dữ liệu sổ điểm
   * @param {Object} [deps.studentRepo] - Kho dữ liệu học sinh
   * @param {Object} [deps.subjectRepo] - Kho dữ liệu môn học
   * @param {Object} [deps.classRepo] - Kho dữ liệu lớp học
   * @param {Object} [deps.userRepo] - Kho dữ liệu người dùng
   * @param {Object} [deps.parentStudentRepo] - Kho dữ liệu liên kết Phụ huynh - Học sinh
   * @param {Function} [deps.unitOfWorkFactory] - Hàm khởi tạo UnitOfWork cho giao dịch hàng loạt
   * @param {Object} [deps.auditLogger] - Bộ ghi nhật ký kiểm toán
   * @param {Object} [deps.emailGateway] - Cổng gửi email phiếu điểm
   * @param {Object} [deps.notificationService] - Dịch vụ gửi thông báo nội bộ (cho đơn phúc khảo)
   */
  constructor({
    gradeBookRepo,
    studentRepo = null,
    subjectRepo = null,
    classRepo = null,
    userRepo = null,
    parentStudentRepo = null,
    unitOfWorkFactory = null,
    auditLogger = null,
    emailGateway = null,
    notificationService = null,
    gradeReviewRequestRepo = null,
  } = {}) {
    this.gradeBookRepo = gradeBookRepo;
    this.studentRepo = studentRepo;
    this.subjectRepo = subjectRepo;
    this.classRepo = classRepo;
    this.userRepo = userRepo;
    this.parentStudentRepo = parentStudentRepo;
    this.unitOfWorkFactory = unitOfWorkFactory;
    this.auditLogger = auditLogger;
    this.emailGateway = emailGateway;
    this.notificationService = notificationService;
    this.gradeReviewRequestRepo = gradeReviewRequestRepo;
  }

  /**
   * Tra cứu mã học sinh thực sự từ thông tin người dùng JWT (phục vụ scope HS và PH)
   * @async
   * @param {Object|null} currentUser - Thông tin người dùng ({ id, username, role })
   * @returns {Promise<string|null>} Mã học sinh đã xác thực hoặc null
   */
  async resolveStudentCodeForUser(currentUser) {
    if (!currentUser) return null;

    if (currentUser.role === 'HS') {
      // Ưu tiên mã hồ sơ đã liên kết từ lúc tạo tài khoản, kể cả khi tên đăng nhập khác mã HS.
      const profile = await this.userRepo?.findStudentProfile?.(currentUser.id);
      if (profile?.student_code) return profile.student_code;
      let resolvedCode = null;
      if (this.userRepo && this.studentRepo) {
        const userRow = await this.userRepo.findById(currentUser.id);
        const fullName = userRow?.full_name ?? null;
        if (fullName) {
          const studentRow = await this.studentRepo.findByFullNameInsensitive(fullName);
          resolvedCode = studentRow?.student_code ?? null;
        }
        if (!resolvedCode && currentUser.username) {
          const byCode = await this.studentRepo.findByStudentCode(currentUser.username);
          resolvedCode = byCode?.student_code ?? null;
        }
      }
      return resolvedCode;
    }

    if (currentUser.role === 'PH' && this.parentStudentRepo) {
      return await this.parentStudentRepo.findPrimaryStudentCodeByParentUserId(currentUser.id, currentUser.authorizedStudentCode ?? null);
    }

    return null;
  }

  /**
   * Lấy sổ điểm có phân trang server-side
   * @async
   * @param {Object} [opts={}] - Tham số lọc và phân trang
   * @returns {Promise<{ data: Array, total: number, page: number, totalPages: number }>}
   */
  async getGradeBookPaginated(opts = {}) {
    return this.gradeBookRepo.findPaginated(opts);
  }

  /**
   * Lấy toàn bộ dữ liệu khởi tạo cho trang bảng tính điểm GradebookPage
   * @async
   * @param {string} className - Tên lớp học
   * @param {string} semester - Học kỳ ('HK1' | 'HK2')
   * @param {string} schoolYear - Năm học
   * @param {number} [teacherUserId] - Giới hạn trang theo phân công của tài khoản GVBM.
   * @returns {Promise<{ classes: Array, subjects: Array, students: Array, gradeRows: Array }>}
   */
  async getGradebookPageData(className, semester, schoolYear, teacherUserId) {
    const isTeacher = teacherUserId != null;
    const assignments = isTeacher ? await this.gradeBookRepo.findTeachingAssignments(teacherUserId, semester, schoolYear) : [];
    const assignedClasses = new Set(assignments.map((item) => item.class_id));
    const allowedSubjects = new Set(assignments.filter((item) => item.class_id === className)
      .map((item) => normalizeAssignedSubject(item.subject_name)));
    if (isTeacher && className !== '__meta__' && !assignedClasses.has(className)) {
      throw Object.assign(new Error('Bạn chưa được phân công nhập điểm lớp này trong học kỳ đã chọn.'),
        { statusCode: 403, code: 'GRADE_TEACHING_SCOPE' });
    }
    const loadGrades = className !== '__meta__';
    const [rawClasses, rawSubjects, rawStudents, rawGrades] = await Promise.all([
      this.classRepo.findAll(),
      this.subjectRepo.findAll(),
      loadGrades ? this.studentRepo.findByClassName(className) : [],
      loadGrades ? this.gradeBookRepo.findByClassNameAndSemester(className, semester, schoolYear, teacherUserId) : [],
    ]);

    const classes = rawClasses.filter((c) => !isTeacher || assignedClasses.has(c.class_name)).map((c) => ({
      id: c.class_name,
      name: c.class_name,
    }));

    // Loại bỏ các môn học trùng lặp do dữ liệu cũ có cả mã tiếng Anh (MATH/LIT/ENG...) và mã tiếng Việt (TOAN/VAN/ANH...)
    const LEGACY_EN_CODES = new Set(['MATH', 'LIT', 'ENG', 'PHYS', 'CHEM', 'BIO', 'HIST', 'GEO']);
    const normalizeSubjectKey = (name) => String(name || '')
      .trim()
      .toLowerCase()
      .replace(/^toán học$/, 'toán');

    const subjectMap = new Map();
    for (const s of rawSubjects) {
      const key = normalizeSubjectKey(s.name);
      if (!key) continue;
      const existing = subjectMap.get(key);
      // Ưu tiên giữ bản ghi dùng mã chuẩn tiếng Việt (không nằm trong LEGACY_EN_CODES)
      if (!existing || (LEGACY_EN_CODES.has(String(existing.code || '').toUpperCase()) && !LEGACY_EN_CODES.has(String(s.code || '').toUpperCase()))) {
        subjectMap.set(key, s);
      }
    }

    const subjects = Array.from(subjectMap.values()).filter((s) => !isTeacher || allowedSubjects.has(normalizeAssignedSubject(s.name))).map((s) => ({
      id: s.code || s.name,
      name: s.name,
      evaluationMode: s.evaluation_mode || s.evaluationMode || 'SCORE',
    }));

    const students = rawStudents.map((s) => ({
      id: s.student_code || s.studentCode,
      name: s.full_name || s.fullName,
      classId: s.class_name || s.className,
      code: s.student_code || s.studentCode,
    }));

    // Ánh xạ tên và mã cũ về mã đang dùng trên lưới.
    const gradeRows = rawGrades.map((row) => {
      const subject = rawSubjects.find((s) => s.code === row.subject_name);
      const name = row.subject_name_full || subject?.name || row.subject_name || row.subjectName;
      const canonical = subjectMap.get(normalizeSubjectKey(name));
      const g = GradeBookService.recalculateStoredGrade(row, canonical?.evaluation_mode || canonical?.evaluationMode);
      return {
        id: g.id,
        studentCode: g.student_code || g.studentCode,
        studentName: g.student_name || g.studentName,
        className: g.class_name || g.className,
        subjectName: canonical?.name || name,
        subjectId: canonical?.code || name,
        semester: g.semester,
        schoolYear: g.school_year || g.schoolYear,
        scoreOral: g.score_oral != null ? parseFloat(g.score_oral) : null,
        scoreOral2: g.score_oral_2 != null ? parseFloat(g.score_oral_2) : null,
        score15m: g.score_15m != null ? parseFloat(g.score_15m) : null,
        score15m2: g.score_15m_2 != null ? parseFloat(g.score_15m_2) : null,
        score1Hour: g.score_1hour != null ? parseFloat(g.score_1hour) : null,
        scoreMidTerm: g.score_mid_term != null ? parseFloat(g.score_mid_term) : null,
        scoreFinalTerm: g.score_final_term != null ? parseFloat(g.score_final_term) : null,
        averageScore: g.average_score != null ? parseFloat(g.average_score) : null,
        gradeLetter: g.grade_letter === 'Chưa xếp loại' ? '' : g.grade_letter || g.gradeLetter || '',
        status: g.status,
      };
    });

    return { classes, subjects, students, gradeRows };
  }

  /**
   * Lưu hàng loạt bảng tính điểm (Spreadsheet) bên trong một giao dịch UnitOfWork nguyên tử
   * @async
   * @param {Array<Object>} items - Danh sách dòng điểm
   * @param {Object|null} [userContext=null] - Ngữ cảnh người dùng ghi nhật ký kiểm toán
   * @returns {Promise<Array<Object>>}
   */
  async saveGradesFromSpreadsheet(items, userContext = null) {
    const uow = this.unitOfWorkFactory ? this.unitOfWorkFactory() : null;
    if (uow) await uow.beginTransaction();

    try {
      // Giữ trạng thái chốt ổn định trong suốt giao dịch lưu.
      await this.gradeBookRepo.lockClosureWrites?.(uow);
      const results = [];
      for (const item of items) {
        const gb = {
          studentCode: item.studentCode,
          studentName: item.studentName,
          className: item.className,
          subjectName: item.subjectId,
          semester: item.semester,
          schoolYear: item.schoolYear,
          scoreOral: item.scoreOral,
          scoreOral2: item.scoreOral2 ?? null,
          score15m: item.score15m,
          score15m2: item.score15m2 ?? null,
          score1Hour: item.score1Hour,
          scoreMidTerm: item.scoreMidTerm,
          scoreFinalTerm: item.scoreFinalTerm,
          gradeLetter: item.gradeLetter ?? item.grade_letter ?? null,
          evaluationMode: item.evaluationMode ?? item.evaluation_mode ?? null,
          status: 'APPROVED',
        };
        const mode = await this.resolveEvaluationMode(gb.subjectName, gb.evaluationMode);
        const calculated = this.calculateTBM(gb, mode);
        const saved = this.gradeBookRepo.saveGradeRow
          ? await this.gradeBookRepo.saveGradeRow(calculated, uow, userContext)
          : await this.gradeBookRepo.save(calculated, uow);
        if (!saved) continue;
        results.push(saved);
      }

      if (uow) await uow.commit();

      if (this.auditLogger) {
        this.auditLogger.log({
          action: 'GRADE_BATCH_UPDATE',
          user: userContext?.username || 'system',
          role: userContext?.role || 'GV',
          entity: 'grade_books',
          entityId: 'SPREADSHEET_BATCH',
          newValue: { count: results.length, className: items[0]?.className },
          ipAddress: userContext?.ipAddress || '127.0.0.1',
        });
      }

      return results;
    } catch (err) {
      if (uow) await uow.rollback();
      throw err;
    }
  }

  /**
   * Lấy danh sách điểm theo Mã học sinh, Tên lớp hoặc Tên lớp + Tên môn
   * @async
   * @param {{ studentCode?: string, className?: string, subjectName?: string }} filter
   * @returns {Promise<Array<Object>>}
   */
  async getGrades({ studentCode, className, subjectName, semester, schoolYear }) {
    if (studentCode) {
      return (await this.gradeBookRepo.findByStudentCode(studentCode, { semester, schoolYear })).map((row) => GradeBookService.recalculateStoredGrade(row));
    }
    if (className && subjectName) {
      return await this.gradeBookRepo.findByClassNameAndSubjectName(className, subjectName);
    }
    if (className) {
      return await this.gradeBookRepo.findByClassName(className);
    }
    return await this.gradeBookRepo.findAll();
  }

  /**
   * Lưu điểm cho một học sinh đơn lẻ kèm kiểm tra trạng thái khóa sổ qua thực thể GradeBook
   * @async
   * @param {Object} gradeBook - Dữ liệu điểm học sinh
   * @param {Object|null} [userContext=null] - Ngữ cảnh người thực hiện
   * @returns {Promise<Object>}
   */
  async saveGrade(gradeBook, userContext = null) {
    const existing = gradeBook.id ? await this.gradeBookRepo.findById(gradeBook.id) : null;
    if (existing) {
      if (new GradeBook(existing).isLocked()) {
        throw new Error('Sổ điểm môn học này đã bị Ban Giám Hiệu khóa và không thể chỉnh sửa.');
      }
    }

    const mode = await this.resolveEvaluationMode(existing?.subject_name ?? gradeBook.subjectName ?? gradeBook.subject_name, gradeBook.evaluationMode ?? gradeBook.evaluation_mode);
    const calculated = this.calculateTBM(gradeBook, mode);
    // Luồng lưu một dòng cũng dùng giao dịch kiểm tra khóa và bí danh môn.
    let saved;
    if (this.gradeBookRepo.saveGradeRow && this.unitOfWorkFactory) {
      const uow = this.unitOfWorkFactory();
      await uow.beginTransaction();
      try {
        await this.gradeBookRepo.lockClosureWrites(uow);
        saved = await this.gradeBookRepo.saveGradeRow(calculated, uow, userContext);
        await uow.commit();
      } catch (err) {
        await uow.rollback();
        throw err;
      }
    } else {
      saved = await this.gradeBookRepo.save(calculated);
    }

    if (this.auditLogger) {
      this.auditLogger.log({
        action: 'UPDATE_GRADE',
        user: userContext?.username || 'system',
        role: userContext?.role || 'GV',
        entity: 'grade_books',
        entityId: saved?.id || gradeBook?.id || gradeBook?.studentCode,
        newValue: {
          averageScore: calculated.averageScore,
          gradeLetter: calculated.gradeLetter,
          studentCode: gradeBook.studentCode || gradeBook.student_code,
        },
        ipAddress: userContext?.ipAddress || '127.0.0.1',
      });
    }

    return saved;
  }

  /**
   * Lưu điểm hàng loạt cho cả lớp bên trong giao dịch UnitOfWork nguyên tử
   * @async
   * @param {Array<Object>} gradeBooks - Danh sách bản ghi điểm
   * @param {Object|null} [userContext=null] - Ngữ cảnh người thực hiện
   * @returns {Promise<Array<Object>>}
   */
  async saveAllGrades(gradeBooks, userContext = null) {
    const uow = this.unitOfWorkFactory ? this.unitOfWorkFactory() : null;
    if (uow) await uow.beginTransaction();

    try {
      await this.gradeBookRepo.lockClosureWrites?.(uow);
      const savedList = [];
      for (const gb of gradeBooks) {
        const existing = gb.id ? await this.gradeBookRepo.findById(gb.id) : null;
        if (existing) {
          if (new GradeBook(existing).isLocked()) {
            throw new Error(`Điểm của học sinh ${gb.studentCode || gb.student_code} đã bị khóa sổ.`);
          }
        }
        const mode = await this.resolveEvaluationMode(existing?.subject_name ?? gb.subjectName ?? gb.subject_name, gb.evaluationMode ?? gb.evaluation_mode);
        const calculated = this.calculateTBM(gb, mode);
        const saved = this.gradeBookRepo.saveGradeRow
          ? await this.gradeBookRepo.saveGradeRow(calculated, uow, userContext)
          : await this.gradeBookRepo.save(calculated, uow);
        if (saved) savedList.push(saved);
      }

      if (uow) await uow.commit();

      if (this.auditLogger) {
        this.auditLogger.log({
          action: 'GRADE_BATCH_UPDATE',
          user: userContext?.username || 'system',
          role: userContext?.role || 'GV',
          entity: 'grade_books',
          entityId: savedList[0]?.id || 'BATCH',
          newValue: { count: savedList.length },
          ipAddress: userContext?.ipAddress || '127.0.0.1',
        });
      }

      return savedList;
    } catch (err) {
      if (uow) await uow.rollback();
      throw err;
    }
  }

  /**
   * Khóa sổ điểm môn học của một lớp kèm ghi nhận nhật ký kiểm toán
   * @async
   * @param {string} className - Tên lớp
   * @param {string} subjectName - Tên môn học
   * @param {Object|null} [userContext=null] - Ngữ cảnh người khóa sổ
   * @returns {Promise<void>}
   */
  async lockGradeSheet(className, subjectName, userContext = null) {
    await this.gradeBookRepo.updateStatusByClassAndSubject(className, subjectName, 'LOCKED');

    if (this.auditLogger) {
      this.auditLogger.log({
        action: 'LOCK_GRADEBOOK',
        user: userContext?.username || 'system',
        role: userContext?.role || 'GV',
        entity: 'grade_books',
        entityId: `${className}_${subjectName}`,
        newValue: { status: 'LOCKED' },
        ipAddress: userContext?.ipAddress || '127.0.0.1',
      });
    }
  }

  /**
   * Mở khóa sổ điểm môn học theo phê duyệt của Ban Giám Hiệu kèm ghi nhận nhật ký kiểm toán
   * @async
   * @param {string} className - Tên lớp
   * @param {string} subjectName - Tên môn học
   * @param {Object|null} [userContext=null] - Ngữ cảnh người mở khóa
   * @returns {Promise<void>}
   */
  async unlockGradeSheet(className, subjectName, userContext = null) {
    await this.gradeBookRepo.updateStatusByClassAndSubject(className, subjectName, 'APPROVED');

    if (this.auditLogger) {
      this.auditLogger.log({
        action: 'UNLOCK_GRADEBOOK',
        user: userContext?.username || 'system',
        role: userContext?.role || 'BGH',
        entity: 'grade_books',
        entityId: `${className}_${subjectName}`,
        newValue: { status: 'APPROVED' },
        ipAddress: userContext?.ipAddress || '127.0.0.1',
      });
    }
  }

  /**
   * Học sinh nộp đơn phúc khảo điểm môn học và lưu bền vững vào PostgreSQL (grade_review_requests)
   * @async
   * @param {{ studentCode: string, subjectName: string, semester: string, schoolYear?: string, reason?: string, currentScore?: number|null }} payload
   * @returns {Promise<Object>} Bản ghi đơn phúc khảo vừa tạo (có id và status = 'PENDING')
   */
  async submitReviewRequest({ studentCode, subjectName, semester, schoolYear, reason, currentScore }) {
    if (!this.gradeReviewRequestRepo) {
      throw new Error('Kho dữ liệu đơn phúc khảo (gradeReviewRequestRepo) chưa được cấu hình.');
    }

    ({ semester, schoolYear } = await resolveAcademicTerm({ semester, schoolYear }));
    const record = await this.gradeReviewRequestRepo.create({
      studentCode,
      subjectName,
      semester, schoolYear,
      reason: reason ?? '',
      currentScore: currentScore ?? null,
    });

    if (this.notificationService) {
      try {
        await this.notificationService.notify({
          title: `Phúc khảo điểm: ${subjectName}`,
          content: `Học sinh ${studentCode} yêu cầu phúc khảo môn ${subjectName} ${semester}. Lý do: ${reason ?? '(không có)'}`,
          type: 'GRADE_REVIEW_REQUEST',
          senderId: studentCode,
          senderRole: 'STUDENT',
          recipients: ['GV', 'GVBM', 'BGH'],
          relatedClass: null,
          relatedSemester: semester,
        });
      } catch (_notifyErr) {
        console.warn('[GradeBookService] submitReviewRequest: notification không gửi được:', _notifyErr?.message);
      }
    }

    return record;
  }

  /**
   * Lấy danh sách đơn phúc khảo điểm từ PostgreSQL (hỗ trợ lọc theo môn, trạng thái, học sinh)
   * @async
   * @param {{ subjectName?: string, status?: string, studentCode?: string }} [filter={}]
   * @returns {Promise<Array<Object>>}
   */
  async getReviewRequests({ subjectName, status = 'PENDING', studentCode } = {}) {
    if (!this.gradeReviewRequestRepo) return [];
    const normalizedStatus = status && String(status).toUpperCase() !== 'ALL'
      ? String(status).toUpperCase()
      : undefined;
    return await this.gradeReviewRequestRepo.findAll({
      subjectName,
      status: normalizedStatus,
      studentCode,
    });
  }

  /**
   * Giáo viên / BGH duyệt hoặc từ chối đơn phúc khảo điểm (KAN-163 / PBI-46)
   * @async
   * @param {number|string} id - ID đơn phúc khảo
   * @param {{ status: 'APPROVED'|'REJECTED', reviewerNote?: string }} payload
   * @param {Object|null} [userContext=null] - Tài khoản người duyệt (BGH / GVCN / GV)
   * @returns {Promise<Object>} Đơn phúc khảo sau khi cập nhật
   * @throws {Error} Khi trạng thái không hợp lệ hoặc không tìm thấy đơn phúc khảo
   */
  async reviewGradeRequest(id, { status, reviewerNote = '' } = {}, userContext = null) {
    if (!this.gradeReviewRequestRepo) {
      throw new Error('Kho dữ liệu đơn phúc khảo (gradeReviewRequestRepo) chưa được cấu hình.');
    }

    const nextStatus = String(status || '').trim().toUpperCase();
    if (!['APPROVED', 'REJECTED'].includes(nextStatus)) {
      throw new Error('Trạng thái xử lý đơn phúc khảo không hợp lệ (chỉ chấp nhận APPROVED hoặc REJECTED).');
    }

    const existing = await this.gradeReviewRequestRepo.findById(id);
    if (!existing) {
      const err = new Error(`Không tìm thấy đơn phúc khảo có ID: ${id}`);
      err.status = 404;
      throw err;
    }

    const updated = await this.gradeReviewRequestRepo.updateReviewStatus(id, {
      status: nextStatus,
      reviewerNote: typeof reviewerNote === 'string' ? reviewerNote.trim() : '',
      reviewedBy: userContext?.username || 'teacher',
    });

    if (this.auditLogger) {
      this.auditLogger.log({
        action: nextStatus === 'APPROVED' ? 'APPROVE_GRADE_REVIEW' : 'REJECT_GRADE_REVIEW',
        user: userContext?.username || 'system',
        role: userContext?.role || 'GV',
        entity: 'grade_review_requests',
        entityId: String(id),
        newValue: { status: nextStatus, reviewerNote: updated?.reviewerNote },
        ipAddress: userContext?.ipAddress || '127.0.0.1',
      });
    }

    return updated;
  }

  /**
   * Gửi Phiếu báo điểm học kỳ chuẩn Thông tư 22 qua email cho Phụ huynh
   * @async
   * @param {{ studentCode: string, to?: string, semester?: string, schoolYear?: string, userContext?: Object }} params
   * @returns {Promise<{ targetEmail: string }>}
   * @throws {Error} Khi thiếu địa chỉ email phụ huynh hoặc chưa cấu hình emailGateway
   */
  async sendReportEmail({ studentCode, to, semester, schoolYear, userContext = null }) {
    // Không ghép điểm của cùng một học kỳ ở nhiều năm vào phiếu gửi phụ huynh.
    ({ semester, schoolYear } = await resolveAcademicTerm({ semester, schoolYear }));
    const filteredGrades = await this.getGrades({ studentCode, semester, schoolYear });

    const parentInfo = this.userRepo
      ? await this.userRepo.findParentEmailByStudentCode(studentCode)
      : null;
    const targetEmail = typeof to === 'string' && to.trim() ? to.trim() : parentInfo?.email;

    if (!targetEmail) {
      const err = new Error('Không tìm thấy email phụ huynh cho học sinh này. Vui lòng nhập địa chỉ email người nhận.');
      err.status = 400;
      throw err;
    }

    if (!this.emailGateway) {
      throw new Error('Dịch vụ gửi email chưa được khởi tạo.');
    }

    const firstRow = filteredGrades[0] || allGrades[0] || {};
    await this.emailGateway.sendGradeReportEmail({
      to: targetEmail,
      parentName: parentInfo?.full_name,
      studentCode,
      studentName: firstRow.studentName || firstRow.student_name || studentCode,
      className: firstRow.className || firstRow.class_name || '—',
      semester,
      schoolYear,
      grades: filteredGrades,
    });

    if (this.auditLogger) {
      this.auditLogger.log({
        action: 'SEND_GRADE_REPORT_EMAIL',
        user: userContext?.username || 'system',
        role: userContext?.role || 'GVCN',
        entity: 'grade_books',
        entityId: studentCode,
        newValue: { to: targetEmail, semester, count: filteredGrades.length },
        ipAddress: userContext?.ipAddress || '127.0.0.1',
      });
    }

    return { targetEmail };
  }

  /**
   * Kiểm tra tính hợp lệ của một cột điểm thành phần trong biên [0.0, 10.0] (PBI-32)
   * @param {number|string|null|undefined} score - Giá trị điểm
   * @param {string} fieldName - Nhãn cột điểm
   * @throws {Error} Nếu điểm không phải số hoặc nằm ngoài [0.0, 10.0]
   */
  static validateScoreRange(score, fieldName) {
    if (score === null || score === undefined || score === '') {
      return;
    }
    const num = Number(score);
    if (Number.isNaN(num) || num < 0 || num > 10) {
      throw new Error(`Điểm ${fieldName} không hợp lệ (${score}). Điểm phải nằm trong khoảng từ 0.0 đến 10.0.`);
    }
  }

  /**
   * Chuẩn hóa kết quả đánh giá bằng nhận xét theo Thông tư 22 (Đạt / Chưa đạt)
   * @param {string|null|undefined} rawValue - Giá trị nhập vào ('Đ', 'Đạt', 'CĐ', 'Chưa đạt')
   * @returns {string} 'Đ', 'CĐ' hoặc 'Chưa xếp loại'
   * @throws {Error} Khi giá trị nhận xét không hợp lệ
   */
  static normalizeCommentResult(rawValue) {
    if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '' || String(rawValue).trim() === 'Chưa xếp loại') {
      return 'Chưa xếp loại';
    }
    const norm = String(rawValue).trim().toUpperCase();
    if (['Đ', 'D', 'ĐẠT', 'DAT'].includes(norm)) return 'Đ';
    if (['CĐ', 'CD', 'CHƯA ĐẠT', 'CHUA DAT'].includes(norm)) return 'CĐ';
    throw new Error(`Kết quả đánh giá nhận xét không hợp lệ ("${rawValue}"). Chỉ chấp nhận "Đ" (Đạt) hoặc "CĐ" (Chưa đạt).`);
  }

  /**
   * Xác định hình thức đánh giá ('SCORE' hoặc 'COMMENT') của môn học từ SubjectRepository hoặc tên/mã môn
   * @async
   * @param {string} subjectIdentifier - Mã hoặc tên môn học
   * @param {string|null} [explicitMode=null] - Chế độ truyền tường minh nếu có
   * @returns {Promise<'SCORE'|'COMMENT'>}
   */
  async resolveEvaluationMode(subjectIdentifier, explicitMode = null) {
    if (explicitMode) {
      return String(explicitMode).toUpperCase() === 'COMMENT' ? 'COMMENT' : 'SCORE';
    }
    if (subjectIdentifier && this.subjectRepo?.findByCodeOrName) {
      const subject = await this.subjectRepo.findByCodeOrName(subjectIdentifier);
      if (subject) {
        return String(subject.evaluation_mode || subject.evaluationMode || 'SCORE').toUpperCase() === 'COMMENT'
          ? 'COMMENT'
          : 'SCORE';
      }
    }
    const norm = String(subjectIdentifier || '').trim().toLowerCase();
    if (['gdtc', 'nghethuat', 'giáo dục thể chất', 'nghệ thuật', 'hoạt động trải nghiệm'].includes(norm)) {
      return 'COMMENT';
    }
    return 'SCORE';
  }

  /**
   * Tính lại điểm đã lưu theo cột gốc khi đọc dữ liệu v1.
   * @param {Object} row - Dòng điểm đầy đủ hoặc DTO chỉ có điểm tổng kết.
   * @param {string} [mode] - Chế độ đánh giá từ danh mục môn.
   * @returns {Object} Dòng điểm đã cập nhật TBM và kết quả đánh giá.
   */
  static recalculateStoredGrade(row, mode = row.evaluation_mode) {
    if (!Object.hasOwn(row, 'score_oral')) return row;
    const label = row.grade_letter;
    const isComment = mode === 'COMMENT' || ['Đ', 'CĐ', 'Đạt', 'Chưa đạt'].includes(label);
    // Bản ghi nhận xét cũ có thể chứa nhãn học lực do công thức cũ gán.
    const grade = isComment
      ? { ...row, grade_letter: ['Đ', 'CĐ', 'Đạt', 'Chưa đạt'].includes(label) ? label : null }
      : { ...row };
    return GradeBookService.calculateTBM(grade, isComment ? 'COMMENT' : 'SCORE');
  }

  /**
   * Thuật toán tính Điểm trung bình môn học kỳ (ĐTBmhk) hoặc xử lý Môn đánh giá Nhận xét (Đ/CĐ)
   * theo Quy chế Thông tư 22/2021/TT-BGDĐT (KAN-150 / PBI-33)
   * @param {Object} gb - Bản ghi điểm học sinh
   * @param {'SCORE'|'COMMENT'|null} [evaluationMode=null] - Hình thức đánh giá môn học
   * @returns {Object} Bản ghi đã bổ sung averageScore (null nếu COMMENT) và gradeLetter
   */
  static calculateTBM(gb, evaluationMode = null) {
    const mode = String(evaluationMode || gb.evaluationMode || gb.evaluation_mode || 'SCORE').toUpperCase();

    // Môn đánh giá bằng nhận xét (Đ/CĐ): không tính vào ĐTBmhk, lưu kết quả Đ/CĐ vào gradeLetter
    if (mode === 'COMMENT') {
      const resultLabel = GradeBookService.normalizeCommentResult(gb.gradeLetter ?? gb.grade_letter ?? gb.commentResult);
      gb.evaluationMode = 'COMMENT';
      gb.evaluation_mode = 'COMMENT';
      gb.scoreOral = null;
      gb.scoreOral2 = null;
      gb.score15m = null;
      gb.score15m2 = null;
      gb.score1Hour = null;
      gb.scoreMidTerm = null;
      gb.scoreFinalTerm = null;
      gb.averageScore = null;
      gb.average_score = null;
      gb.gradeLetter = resultLabel;
      gb.grade_letter = resultLabel;
      return gb;
    }

    GradeBookService.validateScoreRange(gb.scoreOral ?? gb.score_oral, 'Miệng (lần 1)');
    GradeBookService.validateScoreRange(gb.scoreOral2 ?? gb.score_oral_2, 'Miệng (lần 2)');
    GradeBookService.validateScoreRange(gb.score15m ?? gb.score_15m, '15 phút (lần 1)');
    GradeBookService.validateScoreRange(gb.score15m2 ?? gb.score_15m_2, '15 phút (lần 2)');
    GradeBookService.validateScoreRange(gb.score1Hour ?? gb.score_1hour, '1 tiết');
    GradeBookService.validateScoreRange(gb.scoreMidTerm ?? gb.score_mid_term, 'Giữa kỳ');
    GradeBookService.validateScoreRange(gb.scoreFinalTerm ?? gb.score_final_term, 'Cuối kỳ');

    // Chỉ cộng hệ số của ô đã nhập, kể cả điểm 0. Tổng hệ số đủ 7 cột là 11.
    const components = [
      [gb.scoreOral ?? gb.score_oral, 1],
      [gb.scoreOral2 ?? gb.score_oral_2, 1],
      [gb.score15m ?? gb.score_15m, 1],
      [gb.score15m2 ?? gb.score_15m_2, 1],
      [gb.score1Hour ?? gb.score_1hour, 2],
      [gb.scoreMidTerm ?? gb.score_mid_term, 2],
      [gb.scoreFinalTerm ?? gb.score_final_term, 3],
    ];
    let sum = 0;
    let weight = 0;
    for (const [value, factor] of components) {
      if (value == null || String(value).trim() === '') continue;
      sum += Number(value) * factor;
      weight += factor;
    }
    const avg = weight ? Math.round((sum / weight) * 10) / 10 : null;

    gb.averageScore = avg;
    gb.average_score = avg;

    if (avg === null) gb.gradeLetter = null;
    else if (avg >= 9.0) gb.gradeLetter = 'Xuất sắc';
    else if (avg >= 8.0) gb.gradeLetter = 'Giỏi';
    else if (avg >= 6.5) gb.gradeLetter = 'Khá';
    else if (avg >= 5.0) gb.gradeLetter = 'Trung bình';
    else gb.gradeLetter = 'Yếu';
    gb.grade_letter = gb.gradeLetter;

    return gb;
  }

  /**
   * Phương thức cá thể ủy quyền sang thuật toán tính ĐTBmhk tĩnh
   * @param {Object} gb - Bản ghi điểm học sinh
   * @param {'SCORE'|'COMMENT'|null} [evaluationMode=null] - Hình thức đánh giá môn học
   * @returns {Object}
   */
  calculateTBM(gb, evaluationMode = null) {
    return GradeBookService.calculateTBM(gb, evaluationMode);
  }

  /**
   * Tính Điểm trung bình môn Cả Năm theo Thông tư 22: (ĐTBmhk1 + 2 × ĐTBmhk2) / 3
   * (PBI-48 / KAN-165)
   * @param {number|null|undefined} hk1Avg - Điểm trung bình học kỳ 1
   * @param {number|null|undefined} hk2Avg - Điểm trung bình học kỳ 2
   * @returns {number|null} Điểm tổng kết cả năm làm tròn 1 chữ số thập phân
   */
  static calculateAnnualSubjectScore(hk1Avg, hk2Avg) {
    const hasHk1 = hk1Avg != null && !Number.isNaN(Number(hk1Avg));
    const hasHk2 = hk2Avg != null && !Number.isNaN(Number(hk2Avg));
    if (!hasHk1 && !hasHk2) return null;
    if (hasHk1 && !hasHk2) return Math.round(Number(hk1Avg) * 10) / 10;
    if (!hasHk1 && hasHk2) return Math.round(Number(hk2Avg) * 10) / 10;
    return Math.round(((Number(hk1Avg) + 2 * Number(hk2Avg)) / 3) * 10) / 10;
  }

  /**
   * Chuẩn hóa xếp loại Kết quả học tập Thông tư 22/2021/TT-BGDĐT (Điều 9)
   * dựa trên cả điểm trung bình từng môn lẫn kết quả Đ/CĐ các môn nhận xét.
   * (PBI-48 / KAN-165)
   * @param {Object} params
   * @param {Array<number>} [params.scoreSubjects=[]] - Danh sách ĐTB các môn tính điểm
   * @param {Array<string>} [params.commentSubjects=[]] - Danh sách kết quả ('Đ'|'CĐ') các môn nhận xét
   * @returns {'Tốt'|'Khá'|'Đạt'|'Chưa đạt'} Kết quả xếp loại học tập chuẩn Thông tư 22
   */
  static evaluateTT22AcademicRank({ scoreSubjects = [], commentSubjects = [] } = {}) {
    const scores = scoreSubjects.map(Number).filter((n) => !Number.isNaN(n));
    const comments = commentSubjects.map((c) => GradeBookService.normalizeCommentResult(c));
    const allCommentsPass = comments.every((c) => c === 'Đ');
    const failedCommentsCount = comments.filter((c) => c !== 'Đ').length;

    if (scores.length === 0) {
      return allCommentsPass ? 'Đạt' : 'Chưa đạt';
    }

    const reqSixOrAll = (threshold) => {
      const count = scores.filter((s) => s >= threshold).length;
      return scores.length >= 6 ? count >= 6 : count === scores.length;
    };

    // Mức Tốt: tất cả môn nhận xét Đạt, tất cả môn điểm >= 6.5 và >= 6 môn >= 8.0
    if (allCommentsPass && scores.every((s) => s >= 6.5) && reqSixOrAll(8.0)) {
      return 'Tốt';
    }
    // Mức Khá: tất cả môn nhận xét Đạt, tất cả môn điểm >= 5.0 và >= 6 môn >= 6.5
    if (allCommentsPass && scores.every((s) => s >= 5.0) && reqSixOrAll(6.5)) {
      return 'Khá';
    }
    // Mức Đạt: tối đa 1 môn nhận xét CĐ, >= 6 môn >= 5.0, không môn nào < 3.5
    if (failedCommentsCount <= 1 && scores.every((s) => s >= 3.5) && reqSixOrAll(5.0)) {
      return 'Đạt';
    }
    return 'Chưa đạt';
  }

  /**
   * Tổng hợp bảng điểm Cả Năm (HK1 + 2×HK2)/3 và xếp loại Thông tư 22 cho cả lớp
   * @async
   * @param {string} className - Tên lớp học
   * @param {string} [schoolYear] - Năm học
   * @param {number} [teacherUserId] - Phạm vi phân công nếu người xem là GVBM.
   * @returns {Promise<Array<Object>>}
   */
  async getAnnualSummary(className, schoolYear, teacherUserId) {
    if (!schoolYear) ({ schoolYear } = await resolveAcademicTerm());
    const [hk1Rows, hk2Rows] = await Promise.all([
      this.gradeBookRepo.findByClassNameAndSemester(className, 'HK1', schoolYear, teacherUserId),
      this.gradeBookRepo.findByClassNameAndSemester(className, 'HK2', schoolYear, teacherUserId),
    ]);

    const byStudent = new Map();
    const ensureStudent = (row) => {
      const code = row.student_code || row.studentCode;
      if (!byStudent.has(code)) {
        byStudent.set(code, {
          studentCode: code,
          studentName: row.student_name || row.studentName || code,
          className: row.class_name || row.className || className,
          schoolYear,
          subjects: new Map(),
        });
      }
      return byStudent.get(code);
    };

    for (const r of hk1Rows || []) {
      const st = ensureStudent(r);
      const subj = r.subject_name || r.subjectName;
      const entry = st.subjects.get(subj) || { subjectName: subj, hk1: null, hk2: null, commentHk1: null, commentHk2: null };
      const mode = await this.resolveEvaluationMode(subj, r.evaluation_mode || r.evaluationMode);
      if (mode === 'COMMENT') entry.commentHk1 = GradeBookService.normalizeCommentResult(r.grade_letter || r.gradeLetter);
      else entry.hk1 = r.average_score != null ? Number(r.average_score) : null;
      entry.evaluationMode = mode;
      st.subjects.set(subj, entry);
    }

    for (const r of hk2Rows || []) {
      const st = ensureStudent(r);
      const subj = r.subject_name || r.subjectName;
      const entry = st.subjects.get(subj) || { subjectName: subj, hk1: null, hk2: null, commentHk1: null, commentHk2: null };
      const mode = await this.resolveEvaluationMode(subj, r.evaluation_mode || r.evaluationMode);
      if (mode === 'COMMENT') entry.commentHk2 = GradeBookService.normalizeCommentResult(r.grade_letter || r.gradeLetter);
      else entry.hk2 = r.average_score != null ? Number(r.average_score) : null;
      entry.evaluationMode = mode;
      st.subjects.set(subj, entry);
    }

    return Array.from(byStudent.values()).map((st) => {
      const scoreSubjects = [];
      const commentSubjects = [];
      const subjects = Array.from(st.subjects.values()).map((s) => {
        if (s.evaluationMode === 'COMMENT') {
          const annualResult = s.commentHk2 || s.commentHk1 || 'Đ';
          commentSubjects.push(annualResult);
          return { ...s, annualScore: null, annualResult };
        }
        const annualScore = GradeBookService.calculateAnnualSubjectScore(s.hk1, s.hk2);
        if (annualScore != null) scoreSubjects.push(annualScore);
        return { ...s, annualScore, annualResult: null };
      });

      const annualGpa = scoreSubjects.length > 0
        ? Math.round((scoreSubjects.reduce((a, b) => a + b, 0) / scoreSubjects.length) * 10) / 10
        : null;
      const tt22Rank = GradeBookService.evaluateTT22AcademicRank({ scoreSubjects, commentSubjects });

      return {
        studentCode: st.studentCode,
        studentName: st.studentName,
        className: st.className,
        schoolYear: st.schoolYear,
        annualGpa,
        tt22Rank,
        subjects,
      };
    });
  }
}

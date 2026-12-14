/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/ExamController.js
 * Vai trò: Bộ Điều Khiển Lịch Thi (Exam Interface Adapter / Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Mẫu thiết kế: Slim Controller (tiếp nhận HTTP → ủy quyền ExamService → đóng gói phản hồi)
 * Jira: KAN-166 (PBI-49) - API lịch thi thật thay mảng EXAMS hardcode
 * Tác giả: Nguyễn Minh Quốc Bảo
 * Ngày tạo: 29/11/2026
 * Cập nhật: 03/12/2026 - PBI-75, nhóm Backend, chuyển tra cứu sang tầng ứng dụng.
 * Mô tả:
 *   - Cung cấp 5 điểm cuối RESTful: GET /api/exams, GET /api/exams/:id,
 *     POST /api/exams, PUT /api/exams/:id, DELETE /api/exams/:id.
 *   - Áp dụng phân quyền theo phạm vi dữ liệu (BOLA-safe / Object-Level Authorization):
 *       + HS: BỎ QUA mọi tham số lọc client gửi, chỉ nhận lịch thi của lớp chính mình.
 *       + PH: chỉ nhận lịch thi của các lớp mà con mình đang học.
 *       + BGH/GVCN/GV: nhận theo bộ lọc hợp lệ.
 *   - Mã phản hồi: 200 OK, 201 Created, 400 Bad Request (validation),
 *     403 Forbidden (vi phạm phạm vi dữ liệu), 404 Not Found, 500 Server Error.
 * ==============================================================================
 */


/** Sentinel của middleware resolveGvcnClass khi GVCN chưa được phân công lớp. */
const SENTINEL_NO_CLASS = '__NO_CLASS__';

/**
 * Lớp ExamController - Xử lý các yêu cầu HTTP liên quan đến lịch thi (KAN-166)
 */
export class ExamController {
  /**
   * Nhận dịch vụ nghiệp vụ do server.js khởi tạo.
   * @param {object} deps Các dịch vụ của phân hệ.
   * @param {object} deps.studentService Dịch vụ tra cứu phạm vi học sinh.
   * @param {object} deps.examService Dịch vụ nghiệp vụ của phân hệ.
   */
  constructor({ studentService, examService }) {
    this.studentService = studentService;
    this.examService = examService;
  }

  /**
   * Lấy danh sách lớp học mà phụ huynh đang đăng nhập được phép xem.
   *
   * Dùng ParentStudentRepository.findStudentsByParentUserId (method CÓ THẬT của repo)
   * để lấy danh sách con em, từ đó suy ra tập lớp học hợp lệ.
   *
   * @async
   * @param {import('express').Request} req - Yêu cầu HTTP đã qua authenticateToken
   * @returns {Promise<Array<string>>} Danh sách tên lớp (rỗng nếu chưa liên kết con em)
   */
  async resolveParentClassNames(req) {
    if (req.parentStudent) return [req.parentStudent.className].filter(Boolean);
    const children = await this.studentService.getLinkedStudents(req.user?.id);
    // Loại bỏ trùng lặp + giá trị rỗng trước khi dùng làm điều kiện lọc
    const classNames = [...new Set(
      (children || []).map((child) => child.className).filter(Boolean)
    )];
    return classNames;
  }

  /**
   * API GET /api/exams?className=&semester=&schoolYear=
   * Lấy danh sách lịch thi.
   *
   * Phân quyền phạm vi dữ liệu (BOLA-safe):
   *   - HS: bỏ qua toàn bộ query client gửi, ép `className` = lớp của chính HS.
   *   - PH: bỏ qua `className` client gửi, chỉ lấy các lớp có con đang học.
   *   - Khác: dùng bộ lọc client gửi (đã kiểm tra hợp lệ ở tầng Service).
   *
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   *
   * Response 200: { success: true, count, data }
   * Response 400: tham số lọc không hợp lệ
   * Response 403: HS/PH không xác định được phạm vi dữ liệu
   * Response 500: lỗi hệ thống
   */
  async getExams(req, res) {
    try {
      const { semester, schoolYear } = req.query;
      const role = req.user?.role;

      // ── Nhánh HS: chỉ xem lịch thi của lớp mình ────────────────────────────
      if (role === 'HS') {
        const student = await this.studentService.resolveAuthenticatedStudent(req.user);
        if (!student) {
          // Không map được tài khoản → không thể xác định phạm vi → từ chối thay vì trả tất cả
          return res.status(403).json({
            success: false,
            message: 'Không xác định được hồ sơ học sinh của tài khoản này.',
            code: 'STUDENT_NOT_RESOLVED',
          });
        }
        const className = student.class_name || student.className;
        if (!className) {
          return res.status(403).json({
            success: false,
            message: 'Học sinh chưa được xếp lớp nên chưa có lịch thi.',
            code: 'STUDENT_NOT_IN_CLASS',
          });
        }

        // Query của client bị BỎ QUA hoàn toàn — chỉ giữ semester/schoolYear (không phải dữ liệu nhạy cảm)
        const data = await this.examService.getAll({
          className,
          semester,
          schoolYear,
        });
        return res.json({ success: true, count: data.length, data });
      }

      // ── Nhánh PH: giới hạn theo các lớp của con em ─────────────────────────
      if (role === 'PH') {
        const classNames = await this.resolveParentClassNames(req);
        if (classNames.length === 0) {
          // Repo không tìm thấy liên kết phụ huynh – học sinh → trả danh sách rỗng
          // thay vì toàn bộ lịch thi để không rò rỉ dữ liệu giữa các lớp.
          return res.json({ success: true, count: 0, data: [] });
        }

        // Lấy lịch thi từng lớp rồi gộp lại (số lớp của một phụ huynh rất nhỏ)
        const grouped = await Promise.all(
          classNames.map((className) =>
            this.examService.getAll({ className, semester, schoolYear })
          )
        );
        // Gộp + khử trùng theo id (một lịch thi chỉ thuộc một lớp nên chủ yếu để an toàn)
        const merged = [];
        const seen = new Set();
        for (const rows of grouped) {
          for (const row of rows) {
            if (seen.has(row.id)) continue;
            seen.add(row.id);
            merged.push(row);
          }
        }
        return res.json({ success: true, count: merged.length, data: merged });
      }

      // ── Nhánh BGH / GVCN / GV: lọc bình thường ─────────────────────────────
      const { className } = req.query;
      const data = await this.examService.getAll({ className, semester, schoolYear });
      return res.json({ success: true, count: data.length, data });
    } catch (err) {
      return this.handleError(res, err, '[ExamController.getExams]');
    }
  }

  /**
   * API GET /api/exams/:id
   * Lấy chi tiết một lịch thi.
   *
   * Kiểm tra phạm vi dữ liệu ở cấp đối tượng (BOLA):
   *   - HS: lịch thi phải thuộc lớp của chính mình, nếu không → 403.
   *   - PH: lớp của lịch thi phải nằm trong danh sách lớp của con, nếu không → 403.
   *
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   *
   * Response 200: { success: true, data }
   * Response 400: id không hợp lệ
   * Response 403: ngoài phạm vi dữ liệu được phép
   * Response 404: không tìm thấy lịch thi
   * Response 500: lỗi hệ thống
   */
  async getExamById(req, res) {
    try {
      const exam = await this.examService.getById(req.params.id);

      // ── Kiểm tra phạm vi dữ liệu sau khi đã có bản ghi ─────────────────────
      if (req.user?.role === 'HS') {
        const student = await this.studentService.resolveAuthenticatedStudent(req.user);
        const ownClass = student ? (student.class_name || student.className) : null;
        if (!ownClass || exam.class_name !== ownClass) {
          return res.status(403).json({
            success: false,
            message: 'Bạn không có quyền xem lịch thi của lớp khác.',
            code: 'EXAM_SCOPE_VIOLATION',
          });
        }
      }

      if (req.user?.role === 'PH') {
        const classNames = await this.resolveParentClassNames(req);
        if (!classNames.includes(exam.class_name)) {
          return res.status(403).json({
            success: false,
            message: 'Bạn không có quyền xem lịch thi của lớp không liên kết với con em mình.',
            code: 'EXAM_SCOPE_VIOLATION',
          });
        }
      }

      return res.json({ success: true, data: exam });
    } catch (err) {
      return this.handleError(res, err, '[ExamController.getExamById]');
    }
  }

  /**
   * API POST /api/exams
   * Tạo mới một lịch thi (BGH / GVCN / GV — route đã chặn vai trò khác).
   *
   * GVCN chỉ được tạo lịch thi cho lớp chủ nhiệm của mình; giá trị
   * `req.gvcnClassName` đến từ middleware resolveGvcnClass (tin cậy, suy ra từ JWT).
   *
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   *
   * Response 201: { success: true, message: 'Đã tạo lịch thi thành công!', data }
   * Response 400: dữ liệu không hợp lệ
   * Response 403: GVCN tạo lịch thi ngoài lớp chủ nhiệm
   * Response 500: lỗi hệ thống
   */
  async createExam(req, res) {
    try {
      const body = req.body ?? {};

      // ── GVCN: ép phạm vi lớp chủ nhiệm ─────────────────────────────────────
      if (req.user?.role === 'GVCN') {
        if (req.gvcnClassName === SENTINEL_NO_CLASS) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chưa được phân công lớp chủ nhiệm.',
            code: 'GVCN_NOT_ASSIGNED',
          });
        }
        const targetClass = body.className ?? body.class_name;
        if (targetClass && String(targetClass).trim() !== req.gvcnClassName) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chỉ được tạo lịch thi cho lớp chủ nhiệm của mình.',
            code: 'GVCN_SCOPE_VIOLATION',
          });
        }
        // Không truyền lớp → tự gán lớp chủ nhiệm, không cho phép tạo lịch thi "vô chủ"
        body.className = req.gvcnClassName;
      }

      const created = await this.examService.createExam(body);
      return res.status(201).json({
        success: true,
        message: 'Đã tạo lịch thi thành công!',
        data: created,
      });
    } catch (err) {
      return this.handleError(res, err, '[ExamController.createExam]');
    }
  }

  /**
   * API PUT /api/exams/:id
   * Cập nhật lịch thi.
   *
   * GVCN chỉ được sửa lịch thi thuộc lớp chủ nhiệm; nếu body cố tình đổi
   * `className` sang lớp khác thì bị từ chối 403.
   *
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   *
   * Response 200: { success: true, message: 'Đã cập nhật lịch thi thành công!', data }
   * Response 400: dữ liệu không hợp lệ
   * Response 403: GVCN sửa lịch thi ngoài lớp chủ nhiệm
   * Response 404: không tìm thấy lịch thi
   * Response 500: lỗi hệ thống
   */
  async updateExam(req, res) {
    try {
      const body = { ...(req.body ?? {}) };

      // ── GVCN: chặn sửa lịch thi ngoài lớp + chặn đổi sang lớp khác ─────────
      if (req.user?.role === 'GVCN') {
        if (req.gvcnClassName === SENTINEL_NO_CLASS) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chưa được phân công lớp chủ nhiệm.',
            code: 'GVCN_NOT_ASSIGNED',
          });
        }

        // Đọc bản ghi hiện tại để so sánh lớp (404 nếu không tồn tại)
        const existing = await this.examService.getById(req.params.id);
        if (existing.class_name !== req.gvcnClassName) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chỉ được sửa lịch thi của lớp chủ nhiệm.',
            code: 'GVCN_SCOPE_VIOLATION',
          });
        }

        const targetClass = body.className ?? body.class_name;
        if (targetClass && String(targetClass).trim() !== req.gvcnClassName) {
          return res.status(403).json({
            success: false,
            message: 'GVCN không được chuyển lịch thi sang lớp khác.',
            code: 'GVCN_SCOPE_VIOLATION',
          });
        }
        delete body.className;
        delete body.class_name;
      }

      const updated = await this.examService.updateExam(req.params.id, body);
      return res.json({
        success: true,
        message: 'Đã cập nhật lịch thi thành công!',
        data: updated,
      });
    } catch (err) {
      return this.handleError(res, err, '[ExamController.updateExam]');
    }
  }

  /**
   * API DELETE /api/exams/:id
   * Xóa lịch thi (route đã giới hạn chỉ BGH).
   *
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   *
   * Response 200: { success: true, message: 'Đã xóa lịch thi thành công!' }
   * Response 400: id không hợp lệ
   * Response 404: không tìm thấy lịch thi
   * Response 500: lỗi hệ thống
   */
  async deleteExam(req, res) {
    try {
      await this.examService.deleteExam(req.params.id);
      return res.json({
        success: true,
        message: 'Đã xóa lịch thi thành công!',
      });
    } catch (err) {
      return this.handleError(res, err, '[ExamController.deleteExam]');
    }
  }

  /**
   * Ánh xạ lỗi nghiệp vụ sang mã HTTP chuẩn và ghi log lỗi bất ngờ.
   *
   * @param {import('express').Response} res - Đối tượng phản hồi
   * @param {Error} err - Lỗi bắt được trong khối try/catch
   * @param {string} context - Nhãn log (tên method) để truy vết
   * @returns {import('express').Response} Phản hồi JSON đã gửi
   */
  handleError(res, err, context = '[ExamController]') {
    // Lỗi có mã do ExamService ném ra → 400 / 404
    if (err?.code === 'NOT_FOUND') {
      return res.status(404).json({ success: false, message: err.message, code: err.code });
    }
    if (err?.code === 'VALIDATION_ERROR') {
      return res.status(400).json({ success: false, message: err.message, code: err.code });
    }
    // Lỗi còn lại: ràng buộc CHECK/kiểu dữ liệu PostgreSQL hoặc lỗi hệ thống
    console.error(`${context}`, err);
    return res.status(500).json({
      success: false,
      message: err?.message || 'Lỗi hệ thống khi xử lý lịch thi.',
    });
  }
}

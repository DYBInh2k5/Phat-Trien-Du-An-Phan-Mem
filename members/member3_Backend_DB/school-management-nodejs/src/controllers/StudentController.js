/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/StudentController.js
 * Vai trò: Bộ Điều Khiển Hồ Sơ Học Sinh (Student Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Mẫu thiết kế: Slim Controller + Constructor DI
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Gỡ AuditLogger khỏi Controller, chuyển sang Instance Class + DI)
 * ==============================================================================
 */

const SENTINEL = '__NO_CLASS__';

/**
 * Lớp StudentController - Xử lý yêu cầu HTTP quản lý hồ sơ học sinh
 */
export class StudentController {
  /**
   * Khởi tạo StudentController với StudentService được tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.studentService - Dịch vụ nghiệp vụ học sinh
   */
  constructor({ studentService, studentRepo, parentManagement }) {
    this.studentService = studentService;
    this.studentRepo = studentRepo;
    this.parentManagement = parentManagement;
  }

  /**
   * POST /api/students/import - Import hàng loạt học sinh từ Excel (chỉ BGH)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async importStudents(req, res) {
    try {
      const rows = req.body?.students;
      const result = await this.studentService.importStudents(rows, req.user);
      return res.json({ success: true, data: result });
    } catch (err) {
      if (err.code === 'INVALID_INPUT') {
        return res.status(400).json({ success: false, message: err.message, code: err.code });
      }
      console.error('[StudentController.importStudents]', err);
      return res.status(500).json({ success: false, message: 'Lỗi hệ thống khi import học sinh.' });
    }
  }

  /**
   * DELETE /api/students/:id - Xóa hồ sơ học sinh (chỉ BGH)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async deleteStudent(req, res) {
    try {
      const { id } = req.params;
      const deleted = await this.studentService.deleteStudent(id, req.user);
      return res.json({
        success: true,
        message: 'Đã xóa học sinh thành công.',
        data: deleted,
      });
    } catch (err) {
      if (err.code === 'NOT_FOUND') {
        return res.status(404).json({ success: false, message: err.message, code: err.code });
      }
      if (err.code === 'FK_VIOLATION') {
        return res.status(409).json({ success: false, message: err.message, code: err.code });
      }
      console.error('[StudentController.deleteStudent]', err);
      return res.status(500).json({ success: false, message: 'Lỗi hệ thống khi xóa học sinh.' });
    }
  }

  /**
   * GET /api/students - Lấy danh sách học sinh có phân trang (hoặc toàn bộ nếu không truyền page/limit)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getStudentsPaginated(req, res) {
    try {
      const { page, limit, search = '', className, status = '' } = req.query;

      if (!page && !limit && !req.teachingClasses) {
        return this.getStudents(req, res);
      }

      const pageNum  = Math.max(1, parseInt(page, 10) || 1);
      // Cho phép limit = 0 để lấy toàn bộ kết quả khớp bộ lọc phục vụ Xuất Excel, mặc định 20 (tối đa 500 khi > 0)
      const parsedLimit = limit !== undefined ? parseInt(limit, 10) : 20;
      const limitNum = parsedLimit === 0 ? 0 : Math.min(500, Math.max(1, parsedLimit || 20));

      const result = await this.studentService.getAllStudentsPaginated({
        page: pageNum,
        limit: !page && !limit ? 0 : limitNum,
        allowedClasses: req.teachingClasses,
        search: search.trim(),
        className: className || '',
        status,
        restrictClassName: req.gvcnClassName ?? null,
      });

      return res.json(!page && !limit ? result.data : { success: true, ...result });
    } catch (err) {
      if (err.code === 'GVCN_NOT_ASSIGNED') {
        return res.status(403).json({ success: false, message: err.message, code: err.code });
      }
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * Lấy danh sách học sinh không phân trang (hỗ trợ lọc theo lớp)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getStudents(req, res) {
    try {
      const { className } = req.query;
      const students = await this.studentService.getAllStudents(className, req.gvcnClassName ?? null);
      return res.json(students);
    } catch (err) {
      if (err.code === 'GVCN_NOT_ASSIGNED') {
        return res.status(403).json({ success: false, message: err.message, code: err.code });
      }
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/students/:id - Lấy chi tiết một học sinh kèm kiểm tra scope GVCN
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getStudentById(req, res) {
    try {
      if (req.gvcnClassName === SENTINEL) {
        return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
      }
      const student = await this.studentService.getStudentById(req.params.id);
      if (req.gvcnClassName !== null && req.gvcnClassName !== undefined) {
        const studentClass = student.class_name || student.className;
        if (studentClass !== req.gvcnClassName) {
          return res.status(403).json({ success: false, message: 'Không có quyền truy cập dữ liệu học sinh ngoài lớp chủ nhiệm.', code: 'GVCN_SCOPE_VIOLATION' });
        }
      }
      if (req.teachingClasses && !req.teachingClasses.includes(student.class_name ?? student.className))
        return res.status(403).json({ message: 'Học sinh ngoài lớp được phân công.' });
      return res.json(student);
    } catch (err) {
      return res.status(404).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/students - Tạo mới hồ sơ học sinh
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async createStudent(req, res) {
    try {
      if (req.gvcnClassName === SENTINEL) {
        return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
      }
      if (req.gvcnClassName !== null && req.gvcnClassName !== undefined) {
        const targetClass = req.body.className || req.body.class_name;
        if (targetClass !== req.gvcnClassName) {
          return res.status(403).json({ success: false, message: 'GVCN chỉ được tạo học sinh thuộc lớp chủ nhiệm.', code: 'GVCN_SCOPE_VIOLATION' });
        }
      }
      // BGH có thể kèm liên kết trong cùng giao dịch tạo hồ sơ.
      const { parentAssociation, ...student } = req.body ?? {};
      if (parentAssociation && req.user?.role !== 'BGH') {
        return res.status(403).json({ success: false, message: 'Chỉ BGH được tạo liên kết phụ huynh.' });
      }
      const created = parentAssociation
        ? await this.parentManagement.createStudent(this.studentRepo, student, parentAssociation, { ...req.user, ip: req.ip })
        : await this.studentService.createStudent(student, req.user);
      return res.status(201).json({
        success: true,
        message: 'Thêm học sinh mới thành công.',
        data: created,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/students/:id - Cập nhật thông tin học sinh
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async updateStudent(req, res) {
    try {
      if (req.gvcnClassName === SENTINEL) {
        return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
      }
      if (req.gvcnClassName !== null && req.gvcnClassName !== undefined) {
        const student = await this.studentService.getStudentById(req.params.id);
        const studentClass = student.class_name || student.className;
        if (studentClass !== req.gvcnClassName) {
          return res.status(403).json({ success: false, message: 'Không có quyền sửa dữ liệu học sinh ngoài lớp chủ nhiệm.', code: 'GVCN_SCOPE_VIOLATION' });
        }
      }
      if (req.gvcnClassName && [req.body.className, req.body.class_name].some(c => c !== undefined && c !== req.gvcnClassName))
        return res.status(403).json({ message: 'GVCN không thể chuyển học sinh sang lớp khác.' });
      const updated = await this.studentService.updateStudent(req.params.id, req.body, req.user);
      return res.json({
        success: true,
        message: 'Cập nhật thông tin học sinh thành công.',
        data: updated,
      });
    } catch (err) {
      if (err.code === 'OPTIMISTIC_LOCK_CONFLICT') {
        return res.status(409).json({ success: false, code: err.code, message: err.message });
      }
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/students/:id/calculate-gpa - Tính lại GPA tổng hợp và học lực
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async calculateGPA(req, res) {
    try {
      const classes = req.teachingClasses ?? (req.gvcnClassName ? [req.gvcnClassName] : null);
      if (classes) {
        const student = await this.studentService.getStudentById(req.params.id);
        if (!classes.includes(student.class_name ?? student.className)) return res.status(403).json({ message: 'Học sinh ngoài phạm vi.' });
      }
      const updated = await this.studentService.calculateAcademicPerformance(req.params.id);
      return res.json(updated);
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/students/:id/conduct - Cập nhật xếp loại hạnh kiểm Thông tư 22
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async updateConduct(req, res) {
    try {
      if (req.gvcnClassName === SENTINEL) {
        return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
      }
      if (req.gvcnClassName !== null && req.gvcnClassName !== undefined) {
        const student = await this.studentService.getStudentById(req.params.id);
        const studentClass = student.class_name || student.className;
        if (studentClass !== req.gvcnClassName) {
          return res.status(403).json({ success: false, message: 'Không có quyền cập nhật hạnh kiểm học sinh ngoài lớp chủ nhiệm.', code: 'GVCN_SCOPE_VIOLATION' });
        }
      }
      const { conductRank, schoolYear, semester } = req.body ?? {};
      const validRanks = ['Tốt', 'Khá', 'Trung bình', 'Yếu'];
      if (!conductRank || !validRanks.includes(conductRank)) {
        return res.status(400).json({ success: false, message: 'Hạnh kiểm không hợp lệ. Các giá trị cho phép: Tốt, Khá, Trung bình, Yếu' });
      }
      const result = await this.studentService.updateStudent(req.params.id, { conductRank, schoolYear, semester });
      return res.json({ success: true, data: result });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/students/promote - Chuyển lớp hoặc kết chuyển lên lớp hàng loạt (PBI-58)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async promoteStudents(req, res) {
    try {
      const { studentCodes, targetClassName } = req.body ?? {};
      const result = await this.studentService.promoteStudents({
        studentCodes,
        targetClassName,
        actor: {
          username: req.user?.username || 'bgh',
          role: req.user?.role || 'BGH',
          ipAddress: req.ip || '127.0.0.1',
        },
      });
      return res.json({
        success: true,
        message: `Đã kết chuyển ${result.updatedCount} học sinh sang lớp ${result.targetClassName}.`,
        ...result,
      });
    } catch (err) {
      const status = err.status || (err.code === 'OPTIMISTIC_LOCK_CONFLICT' ? 409 : 400);
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/students/trash - Lấy danh sách học sinh đã xóa mềm (chỉ BGH) (PBI-106)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getDeletedStudents(req, res) {
    try {
      const students = await this.studentService.getDeletedStudents();
      return res.json({ success: true, data: students });
    } catch (err) {
      console.error('[StudentController.getDeletedStudents]', err);
      return res.status(500).json({ success: false, message: 'Lỗi hệ thống khi tải thùng rác học sinh.' });
    }
  }

  /**
   * POST /api/students/:id/restore - Khôi phục học sinh đã xóa mềm (chỉ BGH) (PBI-106)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async restoreStudent(req, res) {
    try {
      const restored = await this.studentService.restoreStudent(req.params.id, {
        username: req.user?.username || 'bgh',
        role: req.user?.role || 'BGH',
        ipAddress: req.ip || '127.0.0.1',
      });
      return res.json({
        success: true,
        message: 'Đã khôi phục học sinh thành công.',
        data: restored,
      });
    } catch (err) {
      if (err.code === 'NOT_FOUND') {
        return res.status(404).json({ success: false, message: err.message, code: err.code });
      }
      console.error('[StudentController.restoreStudent]', err);
      return res.status(500).json({ success: false, message: 'Lỗi hệ thống khi khôi phục học sinh.' });
    }
  }
}

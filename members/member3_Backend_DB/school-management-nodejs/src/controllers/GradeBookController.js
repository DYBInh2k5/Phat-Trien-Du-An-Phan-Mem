/** Tầng HTTP sổ điểm. Xác định người nhập điểm từ phiên, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/GradeBookController.js
 * Vai trò: Bộ Điều Khiển Sổ Điểm Điện Tử (GradeBook Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Mẫu thiết kế: Slim Controller + Constructor DI
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Xóa dynamic import config/db.js, UserRepository, AuditLogger)
 * Mô tả:
 *   - Tiếp nhận yêu cầu HTTP sổ điểm, kiểm tra nhanh phạm vi GVCN từ middleware,
 *     và ủy quyền 100% logic nghiệp vụ / tra cứu HS-PH / gửi mail cho GradeBookService.
 * ==============================================================================
 */

/**
 * Lớp GradeBookController - Bộ điều khiển HTTP sổ điểm điện tử
 */
import { resolveAcademicTerm } from '../utils/academicTerm.js';
export class GradeBookController {
  /**
   * Khởi tạo GradeBookController với GradeBookService và TeachingAssignmentService (tùy chọn)
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.gradeBookService - Dịch vụ nghiệp vụ sổ điểm
   * @param {Object} [deps.teachingAssignmentService] - Dịch vụ phân công giảng dạy kiểm soát phạm vi GVBM
   */
  constructor({ gradeBookService, teachingAssignmentService = null }) {
    this.gradeBookService = gradeBookService;
    this.teachingAssignmentService = teachingAssignmentService;
  }

  /**
   * GET /api/gradebook/page-data - Lấy dữ liệu trang bảng điểm
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getPageData(req, res) {
    try {
      let { className } = req.query;
      if (req.user?.role === 'GVCN') {
        if (req.gvcnClassName === '__NO_CLASS__') {
          return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
        }
        className = req.gvcnClassName;
      }
      if (!className) {
        return res.status(400).json({ success: false, message: 'Thiếu tham số className' });
      }
      // Gắn phạm vi theo ID trong phiên đã xác thực, không lấy từ tham số của trình duyệt.
      const teacherUserId = req.user?.role === 'GV' ? req.user.id : undefined;
      let allowedSubjects = null;
      if (req.user?.role === 'GV' && this.teachingAssignmentService) {
        const scope = await this.teachingAssignmentService.getTeacherScope(req.user.id);
        if (scope.assignments && scope.assignments.length > 0) {
          allowedSubjects = scope.subjectsByClass[className] || [];
          if (allowedSubjects.length === 0) {
            return res.status(403).json({
              success: false,
              message: `Bạn chưa được phân công giảng dạy lớp ${className}.`,
              code: 'GV_SCOPE_VIOLATION',
            });
          }
        }
      }
      const { semester, schoolYear } = await resolveAcademicTerm(req.query);
      const data = await this.gradeBookService.getGradebookPageData(className, semester, schoolYear, teacherUserId);
      if (allowedSubjects) {
        const allowedSet = new Set(allowedSubjects.map((s) => s.toLowerCase()));
        if (Array.isArray(data.subjects)) {
          data.subjects = data.subjects.filter((s) => allowedSet.has(String(s.name || s.subject_name || s).toLowerCase()));
        }
        if (Array.isArray(data.grades)) {
          data.grades = data.grades.filter((g) => allowedSet.has(String(g.subject_name || g.subjectName || '').toLowerCase()));
        }
      }
      return res.json({ success: true, ...data });
    } catch (err) {
      console.error('[GradeBookController] getPageData error:', err);
      return res.status(err.statusCode || 500).json({ success: false, message: err.message, code: err.code });
    }
  }

  /**
   * GET /api/gradebook - Lấy sổ điểm có phân trang (fallback sang getGradeBook nếu không truyền page/limit)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getGradeBookPaginated(req, res) {
    try {
      const { page, limit, search = '', className, subjectName, semester, schoolYear, studentCode } = req.query;

      if (!page && !limit) {
        return this.getGradeBook(req, res);
      }

      let effectiveClass = className || '';
      if (req.user?.role === 'GVCN') {
        if (req.gvcnClassName === '__NO_CLASS__') {
          return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
        }
        effectiveClass = req.gvcnClassName;
      }

      if (req.user?.role === 'GV' && this.teachingAssignmentService) {
        const scope = await this.teachingAssignmentService.getTeacherScope(req.user.id);
        if (scope.classNames.length === 0) {
          return res.json({ success: true, data: [], items: [], total: 0, page: 1, limit: 20, totalPages: 0 });
        }
        if (effectiveClass && !scope.subjectsByClass[effectiveClass]) {
          return res.status(403).json({
            success: false,
            message: `Bạn chưa được phân công giảng dạy lớp ${effectiveClass}.`,
            code: 'GV_SCOPE_VIOLATION',
          });
        }
        if (effectiveClass && subjectName) {
          const ok = scope.subjectsByClass[effectiveClass].some(
            (s) => s.toLowerCase() === String(subjectName).trim().toLowerCase()
          );
          if (!ok) {
            return res.status(403).json({
              success: false,
              message: `Bạn chưa được phân công dạy môn ${subjectName} tại lớp ${effectiveClass}.`,
              code: 'GV_SCOPE_VIOLATION',
            });
          }
        }
      }

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));

      const result = await this.gradeBookService.getGradeBookPaginated({
        page: pageNum,
        limit: limitNum,
        search: search.trim(),
        className: effectiveClass,
        subjectName: subjectName || '',
        semester: semester || '',
        schoolYear: schoolYear || '',
        studentCode: studentCode || '',
        teacherUserId: req.user?.role === 'GV' ? req.user.id : undefined,
      });

      return res.json({ success: true, ...result });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * Lấy dữ liệu sổ điểm không phân trang kèm bảo vệ scope cho GVCN, HS và PH
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getGradeBook(req, res) {
    try {
      const query = { ...req.query };

      if (req.user?.role === 'GVCN') {
        if (req.gvcnClassName === '__NO_CLASS__') {
          return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
        }
        query.className = req.gvcnClassName;
      }

      if (req.user?.role === 'GV' && this.teachingAssignmentService) {
        const scope = await this.teachingAssignmentService.getTeacherScope(req.user.id);
        if (scope.classNames.length === 0) {
          return res.json([]);
        }
        const reqClass = query.className || query.class_name;
        const reqSubject = query.subjectName || query.subject_name;
        if (reqClass && !scope.subjectsByClass[reqClass]) {
          return res.status(403).json({
            success: false,
            message: `Bạn chưa được phân công giảng dạy lớp ${reqClass}.`,
            code: 'GV_SCOPE_VIOLATION',
          });
        }
        if (reqClass && reqSubject) {
          const ok = scope.subjectsByClass[reqClass].some(
            (s) => s.toLowerCase() === String(reqSubject).trim().toLowerCase()
          );
          if (!ok) {
            return res.status(403).json({
              success: false,
              message: `Bạn chưa được phân công dạy môn ${reqSubject} tại lớp ${reqClass}.`,
              code: 'GV_SCOPE_VIOLATION',
            });
          }
        }
        const allGrades = await this.gradeBookService.getGrades(query);
        // Lọc chặt chẽ theo đúng các cặp (lớp, môn) đã phân công cho GVBM
        const filtered = (Array.isArray(allGrades) ? allGrades : []).filter((g) => {
          const gClass = g.class_name || g.className;
          const gSubject = g.subject_name || g.subjectName;
          const subjectsForClass = scope.subjectsByClass[gClass];
          if (!subjectsForClass) return false;
          return subjectsForClass.some((s) => s.toLowerCase() === String(gSubject || '').trim().toLowerCase());
        });
        return res.json(filtered);
      }

      if (['HS', 'PH'].includes(req.user?.role)) {
        const resolvedCode = await this.gradeBookService.resolveStudentCodeForUser(req.user);
        if (!resolvedCode) {
          return res.status(403).json({ success: false, message: 'Tài khoản chưa được liên kết với hồ sơ học sinh.' });
        }
        query.studentCode = resolvedCode;
      }

      // Luồng đọc không phân trang của GVBM dùng cùng điều kiện SQL với bảng phân trang.
      if (req.user?.role === 'GV') {
        const { data } = await this.gradeBookService.getGradeBookPaginated({ ...query, limit: 0, teacherUserId: req.user.id });
        return res.json(data);
      }
      const grades = await this.gradeBookService.getGrades(query);
      return res.json(grades);
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/gradebook/save - Lưu điểm đơn lẻ hoặc mảng điểm cả lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async saveGrades(req, res) {
    try {
      const payload = req.body;
      if (req.user?.role === 'GVCN') {
        if (req.gvcnClassName === '__NO_CLASS__') {
          return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
        }
        const items = Array.isArray(payload) ? payload : [payload];
        for (const item of items) {
          const itemClass = item.className || item.class_name;
          if (itemClass && itemClass !== req.gvcnClassName) {
            return res.status(403).json({ success: false, message: 'GVCN chỉ được nhập điểm lớp chủ nhiệm của mình.', code: 'GVCN_SCOPE_VIOLATION' });
          }
        }
      }

      // Kiểm tra phạm vi phân công giảng dạy cho GVBM trước khi cho phép lưu điểm
      if (req.user?.role === 'GV' && this.teachingAssignmentService) {
        const items = Array.isArray(payload) ? payload : [payload];
        for (const item of items) {
          const itemClass = item.className || item.class_name;
          const itemSubject = item.subjectName || item.subject_name;
          if (itemClass && itemSubject) {
            const allowed = await this.teachingAssignmentService.isTeacherAssigned(req.user.id, itemClass, itemSubject);
            if (!allowed) {
              return res.status(403).json({
                success: false,
                message: `Bạn chỉ được nhập điểm các môn/lớp được phân công (bị chặn: ${itemSubject} - ${itemClass}).`,
                code: 'GV_SCOPE_VIOLATION',
              });
            }
          }
        }
      }

      const userContext = {
        id: req.user?.id,
        username: req.user?.username || 'system',
        role: req.user?.role || 'GV',
        gvcnClassName: req.gvcnClassName,
        ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      };

      let count = 0;
      if (Array.isArray(payload)) {
        const saved = await this.gradeBookService.saveAllGrades(payload, userContext);
        count = saved.length;
      } else {
        await this.gradeBookService.saveGrade(payload, userContext);
        count = 1;
      }

      return res.json({
        success: true,
        message: 'Đã lưu thông tin sổ điểm thành công vào Node.js & PostgreSQL!',
        count,
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ success: false, message: err.message, code: err.code });
    }
  }

  /**
   * POST /api/gradebook/save-spreadsheet - Lưu hàng loạt từ bảng tính Spreadsheet
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async saveSpreadsheet(req, res) {
    try {
      const { items } = req.body ?? {};
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: 'Không có dữ liệu để lưu' });
      }
      if (req.user?.role === 'GVCN') {
        if (req.gvcnClassName === '__NO_CLASS__') {
          return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
        }
        for (const item of items) {
          const itemClass = item.className || item.class_name;
          if (itemClass && itemClass !== req.gvcnClassName) {
            return res.status(403).json({ success: false, message: 'GVCN chỉ được nhập điểm lớp chủ nhiệm của mình.', code: 'GVCN_SCOPE_VIOLATION' });
          }
        }
      }

      if (req.user?.role === 'GV' && this.teachingAssignmentService) {
        for (const item of items) {
          const itemClass = item.className || item.class_name;
          const itemSubject = item.subjectName || item.subject_name;
          if (itemClass && itemSubject) {
            const allowed = await this.teachingAssignmentService.isTeacherAssigned(req.user.id, itemClass, itemSubject);
            if (!allowed) {
              return res.status(403).json({
                success: false,
                message: `Bạn chỉ được nhập điểm các môn/lớp được phân công (bị chặn: ${itemSubject} - ${itemClass}).`,
                code: 'GV_SCOPE_VIOLATION',
              });
            }
          }
        }
      }

      const userContext = {
        id: req.user?.id,
        username: req.user?.username || 'system',
        role: req.user?.role || 'GV',
        gvcnClassName: req.gvcnClassName,
        ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      };

      const saved = await this.gradeBookService.saveGradesFromSpreadsheet(items, userContext);
      return res.json({
        success: true,
        message: `Đã lưu ${saved.length} dòng điểm vào PostgreSQL!`,
        count: saved.length,
      });
    } catch (err) {
      console.error('[GradeBookController] saveSpreadsheet error:', err);
      return res.status(err.statusCode || 400).json({ success: false, message: err.message, code: err.code });
    }
  }

  /**
   * POST /api/gradebook/lock - Khóa sổ điểm môn học của lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async lockGradeSheet(req, res) {
    try {
      const { className, subjectName } = req.query;
      const userContext = {
        username: req.user?.username || 'system',
        role: req.user?.role || 'GV',
        ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      };
      await this.gradeBookService.lockGradeSheet(className, subjectName, userContext);
      return res.json({
        success: true,
        message: `Đã khóa sổ điểm lớp ${className} môn ${subjectName}`,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/gradebook/unlock - Mở khóa sổ điểm môn học của lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async unlockGradeSheet(req, res) {
    try {
      const { className, subjectName } = req.query;
      const userContext = {
        username: req.user?.username || 'system',
        role: req.user?.role || 'BGH',
        ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
      };
      await this.gradeBookService.unlockGradeSheet(className, subjectName, userContext);
      return res.json({
        success: true,
        message: `Đã mở khóa sổ điểm lớp ${className} môn ${subjectName}`,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/gradebook/review-request - Học sinh gửi đơn phúc khảo điểm
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async submitReviewRequest(req, res) {
    try {
      const { studentCode, subjectName, semester, schoolYear, reason, currentScore } = req.body ?? {};
      if (!studentCode || !subjectName || !semester) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu tham số: studentCode, subjectName, semester',
        });
      }
      const data = await this.gradeBookService.submitReviewRequest({
        studentCode,
        subjectName,
        semester,
        schoolYear,
        reason,
        currentScore,
      });
      return res.json({ success: true, data });
    } catch (err) {
      console.error('[GradeBookController] submitReviewRequest error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/gradebook/review-requests - Giáo viên/BGH xem danh sách đơn phúc khảo (hỗ trợ lọc status/subjectName)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getReviewRequests(req, res) {
    try {
      const { subjectName, status } = req.query;
      let studentCode = req.query?.studentCode;
      if (req.user?.role === 'HS') {
        studentCode = await this.gradeBookService.resolveStudentCodeForUser(req.user);
      }
      const list = await this.gradeBookService.getReviewRequests({ subjectName, status, studentCode });
      return res.json({ success: true, data: list });
    } catch (err) {
      console.error('[GradeBookController] getReviewRequests error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * PATCH /api/gradebook/review-requests/:id - Duyệt hoặc từ chối đơn phúc khảo điểm (KAN-163 / PBI-46)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async reviewGradeRequest(req, res) {
    try {
      const { status, reviewerNote } = req.body ?? {};
      const updated = await this.gradeBookService.reviewGradeRequest(
        req.params.id,
        { status, reviewerNote },
        {
          username: req.user?.username,
          role: req.user?.role,
          ipAddress: req.ip,
        }
      );
      return res.json({
        success: true,
        message: status === 'APPROVED' ? 'Đã duyệt đơn phúc khảo điểm.' : 'Đã từ chối đơn phúc khảo điểm.',
        data: updated,
      });
    } catch (err) {
      return res.status(err.status || 400).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/gradebook/send-report-email - Gửi phiếu báo điểm học kỳ qua email cho Phụ huynh
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async sendReportEmail(req, res) {
    try {
      const { studentCode, to } = req.body || {};
      const { semester, schoolYear } = await resolveAcademicTerm(req.body);
      if (!studentCode) {
        return res.status(400).json({ success: false, message: 'Thiếu mã học sinh (studentCode).' });
      }

      const userContext = {
        username: req.user?.username || 'system',
        role: req.user?.role || 'GVCN',
        ipAddress: req.ip || '127.0.0.1',
      };

      const { targetEmail } = await this.gradeBookService.sendReportEmail({
        studentCode,
        to,
        semester,
        schoolYear,
        userContext,
      });

      return res.json({
        success: true,
        message: `Đã gửi phiếu báo điểm học kỳ ${semester} tới ${targetEmail}.`,
      });
    } catch (err) {
      if (err.status === 400) {
        return res.status(400).json({ success: false, message: err.message });
      }
      console.error('[GradeBookController] sendReportEmail error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/gradebooks/annual-summary - Tổng hợp điểm Cả Năm (HK1+2xHK2)/3 & Xếp loại TT22
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getAnnualSummary(req, res) {
    try {
      const { className = '10A1' } = req.query;
      const { schoolYear } = await resolveAcademicTerm(req.query);
      const teacherUserId = req.user?.role === 'GV' ? req.user.id : undefined;
      const summary = await this.gradeBookService.getAnnualSummary(className, schoolYear, teacherUserId);
      return res.json({ success: true, className, schoolYear, data: summary });
    } catch (err) {
      console.error('[GradeBookController] getAnnualSummary error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

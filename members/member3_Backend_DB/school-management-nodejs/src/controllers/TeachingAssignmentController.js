/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/TeachingAssignmentController.js
 * Vai trò: Bộ Điều Khiển HTTP Phân Công Giảng Dạy (TeachingAssignment Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026 (PBI-95)
 * Mô tả:
 *   - GET    /api/teaching-assignments     : Danh sách phân công (GVBM tự động giới hạn theo req.user.id)
 *   - GET    /api/teaching-assignments/me  : Phạm vi lớp & môn được phân công của người dùng hiện tại
 *   - POST   /api/teaching-assignments     : BGH thêm/cập nhật phân công giảng dạy
 *   - DELETE /api/teaching-assignments/:id : BGH hủy phân công giảng dạy
 * ==============================================================================
 */

/**
 * Lớp TeachingAssignmentController — Tiếp nhận HTTP request cho phân hệ phân công giảng dạy.
 */
export class TeachingAssignmentController {
  /**
   * Khởi tạo TeachingAssignmentController với TeachingAssignmentService tiêm qua DI.
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.teachingAssignmentService - Dịch vụ nghiệp vụ phân công giảng dạy
   */
  constructor({ teachingAssignmentService }) {
    this.teachingAssignmentService = teachingAssignmentService;
  }

  /**
   * GET /api/teaching-assignments — Lấy danh sách phân công giảng dạy.
   * Với vai trò GV (GVBM), tự động cưỡng chế lọc theo req.user.id để tránh lộ dữ liệu GV khác.
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async listAssignments(req, res) {
    try {
      const filters = {
        teacherId: req.query.teacherId,
        className: req.query.className,
        subjectName: req.query.subjectName,
        semester: req.query.semester,
        schoolYear: req.query.schoolYear,
      };

      // Cô lập phạm vi cho GVBM: chỉ xem được phân công của chính mình
      if (req.user?.role === 'GV') {
        filters.teacherId = req.user.id;
      }

      const data = await this.teachingAssignmentService.listAssignments(filters);
      return res.json({ success: true, data });
    } catch (err) {
      console.error('[TeachingAssignmentController] listAssignments error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/teaching-assignments/me — Lấy danh sách lớp & môn được phân công của tài khoản đăng nhập.
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getMyScope(req, res) {
    try {
      const scope = await this.teachingAssignmentService.getTeacherScope(req.user?.id, {
        semester: req.query.semester,
        schoolYear: req.query.schoolYear,
      });
      return res.json({ success: true, ...scope });
    } catch (err) {
      console.error('[TeachingAssignmentController] getMyScope error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/teaching-assignments — BGH tạo mới hoặc cập nhật phân công giảng dạy.
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async createAssignment(req, res) {
    try {
      const saved = await this.teachingAssignmentService.assignTeacher(req.body ?? {});
      return res.status(201).json({
        success: true,
        message: 'Đã lưu phân công giảng dạy thành công.',
        data: saved,
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/teaching-assignments/:id — BGH hủy một phân công giảng dạy.
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async deleteAssignment(req, res) {
    try {
      await this.teachingAssignmentService.removeAssignment(req.params.id);
      return res.json({
        success: true,
        message: 'Đã hủy phân công giảng dạy.',
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }
}

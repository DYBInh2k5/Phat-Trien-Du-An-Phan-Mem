/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/ClassController.js
 * Vai trò: Bộ Điều Khiển HTTP Quản Lý Lớp Học & Chủ Nhiệm (Class Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Gỡ gọi thẳng Repository, ủy quyền ClassService qua Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp ClassController - Xử lý yêu cầu HTTP quản lý lớp học và gán GVCN
 */
export class ClassController {
  /**
   * Khởi tạo ClassController với ClassService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.classService - Dịch vụ nghiệp vụ lớp học
   */
  constructor({ classService }) {
    this.classService = classService;
  }

  /**
   * GET /api/classes - Lấy danh sách lớp học
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getClasses(req, res) {
    try {
      const classes = await this.classService.getClasses();
      return res.json(classes);
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/classes - Tạo mới một lớp học
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async createClass(req, res) {
    try {
      const created = await this.classService.createClass(req.body);
      return res.status(201).json(created);
    } catch (err) {
      return res.status(err.status || 400).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/classes/:id - Cập nhật thông tin lớp học (PBI-44)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async updateClass(req, res) {
    try {
      const updated = await this.classService.updateClass(req.params.id, req.body);
      return res.json({ success: true, data: updated });
    } catch (err) {
      return res.status(err.status || 400).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/classes/:id - Xóa lớp học (PBI-44)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async deleteClass(req, res) {
    try {
      const deleted = await this.classService.deleteClass(req.params.id);
      return res.json({ success: true, data: deleted });
    } catch (err) {
      return res.status(err.status || 400).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/classes/:className/homeroom - Gán giáo viên chủ nhiệm cho lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async assignHomeroom(req, res) {
    try {
      const { className } = req.params;
      const { userId } = req.body ?? {};
      const result = await this.classService.assignHomeroom(className, userId);
      return res.json({
        success: true,
        ...result,
      });
    } catch (err) {
      const status = err.status || 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/classes/:className/homeroom - Hủy phân công chủ nhiệm của lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async removeHomeroom(req, res) {
    try {
      const { className } = req.params;
      const result = await this.classService.removeHomeroom(className);
      return res.json({ success: true, ...result });
    } catch (err) {
      const status = err.status || 500;
      return res.status(status).json({ success: false, message: err.message });
    }
  }
}

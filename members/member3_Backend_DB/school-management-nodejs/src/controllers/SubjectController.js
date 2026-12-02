/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/SubjectController.js
 * Vai trò: Bộ Điều Khiển HTTP Quản Lý Môn Học (Subject Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Gỡ gọi thẳng SubjectRepository, ủy quyền SubjectService qua DI)
 * ==============================================================================
 */

/**
 * Lớp SubjectController - Xử lý các điểm cuối HTTP danh mục môn học
 */
export class SubjectController {
  /**
   * Khởi tạo SubjectController với SubjectService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.subjectService - Dịch vụ nghiệp vụ môn học
   */
  constructor({ subjectService }) {
    this.subjectService = subjectService;
  }

  /**
   * GET /api/subjects - Lấy toàn bộ danh sách môn học
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getSubjects(req, res) {
    try {
      const subjects = await this.subjectService.getSubjects();
      return res.json(subjects);
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/subjects - Thêm mới môn học
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async createSubject(req, res) {
    try {
      const created = await this.subjectService.createSubject(req.body);
      return res.status(201).json(created);
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
}

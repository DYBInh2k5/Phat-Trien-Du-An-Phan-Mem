/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/ClosureController.js
 * Vai trò: Bộ Điều Khiển HTTP Chốt Sổ Điểm & Yêu Cầu Mở Khóa (Closure Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class + Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp ClosureController - Xử lý yêu cầu HTTP chốt sổ điểm của GVCN
 */
export class ClosureController {
  /**
   * Khởi tạo ClosureController với ClosureService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.closureService - Dịch vụ chốt sổ điểm
   */
  constructor({ closureService }) {
    this.closureService = closureService;
  }

  /**
   * POST /api/gradebook/closure/submit - GVCN nộp chốt sổ điểm học kỳ
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async submitClosure(req, res) {
    try {
      const { classId, className, gvcnName, semester, schoolYear } = req.body ?? {};
      if (!classId || !semester || !schoolYear) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu tham số: classId, semester, schoolYear',
        });
      }
      const gvcnUsername = req.user?.username;
      const result = await this.closureService.submitClosure({
        classId,
        className: className ?? classId,
        gvcnName:  gvcnName ?? gvcnUsername,
        gvcnUsername,
        semester,
        schoolYear,
      });
      return res.json({ success: true, data: result });
    } catch (err) {
      console.error('[ClosureController] submitClosure error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/gradebook/closure/request-unlock - GVCN xin mở khóa sổ điểm gửi BGH
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async requestUnlock(req, res) {
    try {
      const { classId, className, gvcnName, semester, schoolYear, reason } = req.body ?? {};
      if (!classId || !semester || !schoolYear) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu tham số: classId, semester, schoolYear',
        });
      }
      const gvcnUsername = req.user?.username;
      const result = await this.closureService.requestUnlock({
        classId,
        className:   className ?? classId,
        gvcnName:    gvcnName ?? gvcnUsername,
        gvcnUsername,
        semester,
        schoolYear,
        reason:      reason ?? '',
      });
      return res.json(result);
    } catch (err) {
      console.error('[ClosureController] requestUnlock error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/gradebook/closure - Lấy trạng thái chốt sổ hiện tại của lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getStatus(req, res) {
    try {
      const { classId, semester, schoolYear } = req.query;
      if (!classId || !semester || !schoolYear) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu tham số: classId, semester, schoolYear',
        });
      }
      const closure = await this.closureService.getStatus({ classId, semester, schoolYear });
      return res.json({ success: true, data: closure });
    } catch (err) {
      console.error('[ClosureController] getStatus error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

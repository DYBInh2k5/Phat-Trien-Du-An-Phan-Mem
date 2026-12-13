/** Tầng HTTP đọc kỳ báo cáo từ cấu hình học vụ nếu thiếu bộ lọc.
 * Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/ReportController.js
 * Vai trò: Bộ Điều Khiển HTTP Báo Cáo & Phê Duyệt Sổ Điểm BGH (Report Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Xóa ClosureRepository khỏi Controller, chuyển sang Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp ReportController - Xử lý các điểm cuối HTTP báo cáo thống kê của Ban Giám Hiệu
 */
import { resolveAcademicTerm } from '../utils/academicTerm.js';
export class ReportController {
  /**
   * Khởi tạo ReportController với ReportService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.reportService - Dịch vụ báo cáo và phê duyệt sổ điểm
   */
  constructor({ reportService }) {
    this.reportService = reportService;
  }

  /**
   * GET /api/reports/bgh - Lấy toàn bộ dữ liệu thống kê báo cáo BGH
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getReportData(req, res) {
    try {
      const { semester, schoolYear } = await resolveAcademicTerm(req.query);
      const data = await this.reportService.getReportData(semester, schoolYear);
      return res.json({ success: true, ...data });
    } catch (err) {
      console.error('[ReportController] getReportData error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/reports/bgh/approve - Ký duyệt sổ điểm cho một lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async approveClass(req, res) {
    try {
      const { classId, semester, schoolYear } = req.body ?? {};
      if (!classId || !semester || !schoolYear) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu tham số: classId, semester, schoolYear',
        });
      }
      const result = await this.reportService.approveClass(classId, semester, schoolYear);
      return res.json({ success: true, data: result });
    } catch (err) {
      console.error('[ReportController] approveClass error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/reports/bgh/lock-all - Khóa sổ điểm toàn trường
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async lockAll(req, res) {
    try {
      const { semester, schoolYear } = req.body ?? {};
      if (!semester || !schoolYear) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu tham số: semester, schoolYear',
        });
      }
      const result = await this.reportService.lockAll(semester, schoolYear);
      return res.json({
        success: true,
        message: `Đã khóa sổ ${result.lockedCount} lớp.`,
        ...result,
      });
    } catch (err) {
      console.error('[ReportController] lockAll error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/reports/bgh/approve-unlock - Ban Giám Hiệu duyệt yêu cầu mở khóa sổ của GVCN
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async approveBGHUnlock(req, res) {
    try {
      const { notificationId, classId, className, gvcnUsername, semester, schoolYear } = req.body ?? {};
      if (!classId || !semester || !schoolYear || !gvcnUsername) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu tham số: classId, semester, schoolYear, gvcnUsername',
        });
      }

      await this.reportService.approveBGHUnlock({
        notificationId,
        classId,
        className,
        gvcnUsername,
        semester,
        schoolYear,
        senderUsername: req.user?.username,
      });

      return res.json({ success: true, message: 'Đã duyệt mở khóa sổ điểm thành công.' });
    } catch (err) {
      console.error('[ReportController] approveBGHUnlock error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

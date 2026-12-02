/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/ScheduleController.js
 * Vai trò: Bộ Điều Khiển HTTP Thời Khóa Biểu (Schedule Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class + Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp ScheduleController - Xử lý các điểm cuối HTTP quản trị và tra cứu thời khóa biểu
 */
export class ScheduleController {
  /**
   * Khởi tạo ScheduleController với ScheduleService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.scheduleService - Dịch vụ nghiệp vụ thời khóa biểu
   */
  constructor({ scheduleService }) {
    this.scheduleService = scheduleService;
  }

  /**
   * GET /api/schedules - Lấy dữ liệu trang quản trị thời khóa biểu theo lớp và tuần
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getSchedulePageData(req, res) {
    try {
      const { classId, weekStart } = req.query;
      if (!classId || !weekStart) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu tham số classId hoặc weekStart',
        });
      }
      const data = await this.scheduleService.getSchedulePageData(classId, weekStart);
      return res.json({ success: true, ...data });
    } catch (err) {
      console.error('[ScheduleController] getSchedulePageData error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/schedules - Lưu một tiết học kèm bắt lỗi xung đột 409 Conflict
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async saveSlot(req, res) {
    try {
      const { classId, weekStart, dayOfWeek, period, subjectName, teacherName, room } = req.body ?? {};
      if (!classId || !weekStart || !dayOfWeek || !period || !subjectName || !teacherName || !room) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu thông tin bắt buộc: classId, weekStart, dayOfWeek, period, subjectName, teacherName, room',
        });
      }
      const saved = await this.scheduleService.saveSlot(req.body);
      return res.json({ success: true, data: saved });
    } catch (err) {
      if (err.code === 'CONFLICT_409') {
        return res.status(409).json({
          success:   false,
          message:   err.message,
          code:      'CONFLICT_409',
          conflicts: err.conflicts ?? [],
        });
      }
      console.error('[ScheduleController] saveSlot error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/schedules - Xóa một tiết học
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async deleteSlot(req, res) {
    try {
      const { classId, weekStart, dayOfWeek, period } = req.body ?? {};
      if (!classId || !weekStart || !dayOfWeek || !period) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu thông tin: classId, weekStart, dayOfWeek, period',
        });
      }
      await this.scheduleService.deleteSlot(classId, weekStart, dayOfWeek, period);
      return res.json({ success: true, message: 'Đã xóa tiết học.' });
    } catch (err) {
      console.error('[ScheduleController] deleteSlot error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/schedules/templates - Lấy lịch cố định hàng tuần của một lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getTemplates(req, res) {
    try {
      const { classId } = req.query;
      if (!classId) {
        return res.status(400).json({ success: false, message: 'Thiếu tham số classId' });
      }
      const templates = await this.scheduleService.getTemplatesByClass(classId);
      return res.json({ success: true, templates });
    } catch (err) {
      console.error('[ScheduleController] getTemplates error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/ScheduleController.js
 * Vai trò: Bộ Điều Khiển HTTP Thời Khóa Biểu (Schedule Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class + Constructor DI)
 * Cập nhật 13/12/2026, Nhóm HTQLLH / Codex: cấp lịch tuần đúng lớp hoặc tài khoản giáo viên.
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
      const role = req.user?.role;
      const { classId, weekStart } = req.query;

      if (!weekStart) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu tham số weekStart',
        });
      }

      // Tài khoản được phân công quyết định phạm vi, kể cả khi môn dạy thay đổi.
      if (role === 'GV') {
        const data = await this.scheduleService.getTeacherSchedulePageData(req.user.id, weekStart);
        return res.json({ success: true, ...data });
      }

      if (role !== 'BGH') {
        // Lớp được xác định từ hồ sơ mà middleware đã xác minh, không dùng lớp do khách tự khai.
        const ownedClass = role === 'HS' ? req.ownStudent?.class_name
          : role === 'PH' ? req.parentStudent?.className
            : role === 'GVCN' ? req.gvcnClassName : null;
        if (!ownedClass || ownedClass === '__NO_CLASS__') {
          return res.status(403).json({
            success: false,
            message: 'Tài khoản chưa được cấp quyền xem thời khóa biểu của lớp.',
          });
        }
        if (classId && classId !== ownedClass) {
          return res.status(403).json({
            success: false,
            message: `Bạn chỉ được xem thời khóa biểu lớp ${ownedClass}.`,
          });
        }
        const data = await this.scheduleService.getClassSchedulePageData(ownedClass, weekStart);
        return res.json({ success: true, ...data });
      }

      if (!classId) {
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
      const { classId, weekStart, dayOfWeek, period, subjectName, teacherName, teacherUserId, room } = req.body ?? {};
      if (!classId || !weekStart || !dayOfWeek || !period || !subjectName || (!teacherUserId && !teacherName) || !room) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn lớp, tuần, ngày, tiết, môn, tài khoản giáo viên và phòng học.',
        });
      }
      const saved = await this.scheduleService.saveSlot(req.body);
      return res.json({ success: true, data: saved });
    } catch (err) {
      if (err.code === 'INVALID_SCHEDULE_TEACHER') {
        return res.status(400).json({ success: false, message: err.message });
      }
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
      const role = req.user?.role;
      const { classId } = req.query;

      // HS và PH: cho phép xem lịch học của đúng lớp mình trên StudentSchedulePage (chặn 403 nếu xem lớp khác)
      if (role === 'HS' || role === 'PH') {
        const ownClass = (req.user?.className || req.user?.class_name)
          || (this.scheduleService.resolveStudentClassForUser
            ? await this.scheduleService.resolveStudentClassForUser(req.user)
            : null);

        if (!ownClass) {
          return res.status(403).json({
            success: false,
            message: 'Tài khoản chưa được liên kết với lớp học nào để xem thời khóa biểu.',
          });
        }
        if (classId && String(classId).trim().toLowerCase() !== String(ownClass).trim().toLowerCase()) {
          return res.status(403).json({
            success: false,
            message: `Bạn chỉ được xem thời khóa biểu lớp ${ownClass}.`,
          });
        }
        const templates = await this.scheduleService.getTemplatesByClass(ownClass);
        return res.json({ success: true, templates, className: ownClass, scope: 'STUDENT' });
      }

      // Các luồng còn đọc lịch mẫu cũng chỉ nhận tiết của đúng tài khoản.
      if (role === 'GV') {
        const templates = await this.scheduleService.getTemplatesByTeacher(req.user.id);
        return res.json({ success: true, templates, scope: 'TEACHER' });
      }

      // GVCN: chỉ được xem thời khóa biểu lớp mình chủ nhiệm
      let targetClassId = classId;
      if (role === 'GVCN') {
        const ownedClass = req.gvcnClassName && req.gvcnClassName !== '__NO_CLASS__'
          ? req.gvcnClassName
          : req.user?.className;
        if (!ownedClass) {
          return res.status(403).json({
            success: false,
            message: 'Tài khoản GVCN chưa được phân công lớp chủ nhiệm.',
          });
        }
        if (classId && classId !== ownedClass) {
          return res.status(403).json({
            success: false,
            message: `GVCN chỉ được xem thời khóa biểu lớp ${ownedClass}.`,
          });
        }
        targetClassId = ownedClass;
      }

      if (!targetClassId) {
        return res.status(400).json({ success: false, message: 'Thiếu tham số classId' });
      }
      const templates = await this.scheduleService.getTemplatesByClass(targetClassId);
      return res.json({ success: true, templates, scope: role === 'GVCN' ? 'CLASS' : 'ALL' });
    } catch (err) {
      console.error('[ScheduleController] getTemplates error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }
}

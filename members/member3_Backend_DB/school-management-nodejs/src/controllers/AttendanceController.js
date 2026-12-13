/** Tầng HTTP và lắp ráp Express. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/AttendanceController.js
 * Vai trò: Bộ Điều Khiển HTTP Điểm Danh Chuyên Cần (Attendance Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class + Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp AttendanceController - Xử lý các điểm cuối HTTP chuyên cần 2 cấp
 */
export class AttendanceController {
  /**
   * Khởi tạo AttendanceController với AttendanceService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.attendanceService - Dịch vụ nghiệp vụ chuyên cần
   */
  constructor({ attendanceService, studentRepo }) {
    this.studentRepo = studentRepo;
    this.attendanceService = attendanceService;
  }

  /**
   * GET /api/attendance - Lấy danh sách điểm danh (cưỡng chế lớp chủ nhiệm đối với GVCN)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getAttendance(req, res) {
    try {
      const { className, studentCode, period, attDate, date } = req.query;
      const requestedDate = attDate ?? date;
      if ((attDate != null && date != null && attDate !== date) ||
          (requestedDate != null && (typeof requestedDate !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate))) ||
          (period != null && (typeof period !== 'string' || !/^(?:[0-9]|10)$/.test(period))) ||
          [className, studentCode].some((value) => value != null && typeof value !== 'string')) {
        return res.status(400).json({ message: 'Bộ lọc điểm danh không hợp lệ.' });
      }
      // Giới hạn truy vấn theo lớp được phân công, kể cả khi chỉ lọc ngày hoặc mã học sinh.
      const classes = req.user?.role === 'GVCN' ? [req.gvcnClassName].filter(
        (name) => name && name !== '__NO_CLASS__',
      ) : req.user?.role === 'GV' ? (req.teachingClasses ?? []) : null;
      if (classes && (!classes.length || (className && !classes.includes(className)))) {
        return res.status(403).json({ message: 'Lớp ngoài phạm vi được phân công.' });
      }
      const records = await this.attendanceService.getAttendance({
        className, studentCode, attDate: requestedDate, period, classes,
      });
      return res.json(records);
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/attendance/summary - Thống kê tỉ lệ chuyên cần theo lớp cho BGH
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getAttendanceSummary(req, res) {
    try {
      const { dateFrom, dateTo, className } = req.query;
      const result = await this.attendanceService.getAttendanceSummaryForBGH({ dateFrom, dateTo, className: req.gvcnClassName ?? className });
      if (req.gvcnClassName) result.classNames = result.classNames.filter(c => c === req.gvcnClassName);
      return res.json({ success: true, ...result });
    } catch (err) {
      console.error('[AttendanceController] getAttendanceSummary error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/attendance/save - Lưu điểm danh đơn lẻ hoặc hàng loạt cả lớp
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async saveAttendance(req, res) {
    try {
      const payload = req.body ?? {};
      const recordedBy = req.user?.username ?? null;

      let records = [];
      if (Array.isArray(payload)) {
        records = payload;
      } else if (Array.isArray(payload.entries)) {
        records = payload.entries.map((entry) => ({
          studentCode: entry.studentCode || entry.student_code,
          studentName: entry.studentName || entry.student_name || '',
          status:      entry.status,
          lateMinutes: entry.lateMinutes != null ? Number(entry.lateMinutes) : 0,
          className:   entry.className   || entry.class_name   || payload.className || payload.class_name,
          attDate:     entry.attDate     || entry.att_date     || payload.attDate   || payload.att_date,
          period:      entry.period      != null ? Number(entry.period)      : (payload.period != null ? Number(payload.period) : 0),
          subjectName: entry.subjectName || entry.subject_name || payload.subjectName || null,
          recordedBy,
        }));
      } else {
        records = [{ ...payload, recordedBy }];
      }

      if (records.length === 0) {
        return res.status(400).json({ success: false, message: 'Không có dữ liệu điểm danh để lưu.' });
      }

      // Đối chiếu từng mã với lớp thật trước khi ghi bất kỳ dòng nào của lô.
      if (req.user?.role !== 'BGH') {
        const homeroom = req.user?.role === 'GVCN';
        const classes = homeroom ? [req.gvcnClassName] : req.teachingClasses ?? [];
        for (const item of records) {
          const period = Number(item.period ?? 0);
          const cls = item.className || item.class_name;
          if (!cls || !classes.includes(cls) || !Number.isInteger(period) ||
              (homeroom ? period !== 0 : period < 1 || period > 10))
            return res.status(403).json({ message: 'Lớp hoặc tiết điểm danh ngoài phạm vi.' });
          const student = await this.studentRepo.findByStudentCode(item.studentCode || item.student_code);
          if (!student || (student.class_name ?? student.className) !== cls)
            return res.status(403).json({ message: 'Học sinh không thuộc lớp điểm danh.' });
        }
      }
      const saved = await this.attendanceService.saveAllAttendance(records);
      return res.json({
        success: true,
        message: `Đã lưu ${saved.length} bản ghi điểm danh thành công!`,
        count: saved.length,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
}

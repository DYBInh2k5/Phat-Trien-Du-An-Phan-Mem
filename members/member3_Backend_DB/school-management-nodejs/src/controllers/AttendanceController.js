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
   * Khởi tạo AttendanceController với AttendanceService và TeachingAssignmentService (tùy chọn)
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.attendanceService - Dịch vụ nghiệp vụ chuyên cần
   * @param {Object} [deps.teachingAssignmentService] - Dịch vụ phân công giảng dạy kiểm soát phạm vi GVBM
   */
  constructor({ attendanceService, teachingAssignmentService = null }) {
    this.attendanceService = attendanceService;
    this.teachingAssignmentService = teachingAssignmentService;
  }

  /**
   * GET /api/attendance - Lấy danh sách điểm danh (cưỡng chế lớp chủ nhiệm đối với GVCN)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getAttendance(req, res) {
    try {
      if (req.user?.role === 'GVCN') {
        if (req.gvcnClassName === '__NO_CLASS__') {
          return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
        }
        const forcedQuery = { ...req.query, className: req.gvcnClassName };
        delete forcedQuery.studentCode;
        const records = await this.attendanceService.getAttendance(forcedQuery);
        return res.json(records);
      }
      if (req.user?.role === 'GV' && this.teachingAssignmentService) {
        const scope = await this.teachingAssignmentService.getTeacherScope(req.user.id);
        if (scope.classNames.length === 0) {
          return res.json([]);
        }
        const reqClass = req.query.className || req.query.class_name;
        if (reqClass && !scope.subjectsByClass[reqClass]) {
          return res.status(403).json({
            success: false,
            message: `Bạn chưa được phân công giảng dạy lớp ${reqClass}.`,
            code: 'GV_SCOPE_VIOLATION',
          });
        }
        const records = await this.attendanceService.getAttendance(req.query);
        const filtered = (Array.isArray(records) ? records : []).filter((r) => {
          const rClass = r.class_name || r.className;
          const rSubject = r.subject_name || r.subjectName;
          const assignedSubjects = scope.subjectsByClass[rClass];
          if (!assignedSubjects) return false;
          // Điểm danh đầu giờ (period 0 / không có môn) của lớp được phân công hoặc đúng môn GVBM phụ trách
          if (!rSubject) return true;
          return assignedSubjects.some((s) => s.toLowerCase() === String(rSubject).trim().toLowerCase());
        });
        return res.json(filtered);
      }
      const records = await this.attendanceService.getAttendance(req.query);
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
      const result = await this.attendanceService.getAttendanceSummaryForBGH({ dateFrom, dateTo, className });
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

      if (req.user?.role === 'GVCN') {
        if (req.gvcnClassName === '__NO_CLASS__') {
          return res.status(403).json({ success: false, message: 'GVCN chưa được phân công lớp chủ nhiệm.', code: 'GVCN_NOT_ASSIGNED' });
        }
        for (const item of records) {
          const itemClass = item.className || item.class_name;
          if (itemClass && itemClass !== req.gvcnClassName) {
            return res.status(403).json({ success: false, message: 'GVCN chỉ được điểm danh lớp chủ nhiệm của mình.', code: 'GVCN_SCOPE_VIOLATION' });
          }
        }
      }

      if (req.user?.role === 'GV' && this.teachingAssignmentService) {
        for (const item of records) {
          const itemClass = item.className || item.class_name;
          const itemPeriod = item.period != null ? Number(item.period) : 0;
          const itemSubject = itemPeriod > 0 ? (item.subjectName || item.subject_name || null) : null;
          if (itemClass) {
            const allowed = await this.teachingAssignmentService.isTeacherAssigned(req.user.id, itemClass, itemSubject);
            if (!allowed) {
              return res.status(403).json({
                success: false,
                message: `Bạn chỉ được điểm danh các lớp/môn được phân công (bị chặn: ${itemSubject || 'lớp'} ${itemClass}).`,
                code: 'GV_SCOPE_VIOLATION',
              });
            }
          }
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

/** Tầng nghiệp vụ ứng dụng. Chuẩn hóa trạng thái trước khi lưu điểm danh cả lớp, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/AttendanceService.js
 * Vai trò: Tầng Nghiệp Vụ Điểm Danh Chuyên Cần 2 Cấp (Attendance Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, gỡ import cứng AttendanceRepository)
 * Mô tả:
 *   - Xử lý điểm danh đầu giờ GVCN (period = 0) và điểm danh theo tiết GVBM (period = 1..10).
 *   - Chuẩn hóa trạng thái PRESENT / LATE / ABSENT và tổng hợp tỉ lệ chuyên cần cho BGH.
 * ==============================================================================
 */

/**
 * Lớp AttendanceService - Điều phối nghiệp vụ chuyên cần học sinh
 */
export class AttendanceService {
  static ATTENDANCE_THRESHOLD = 80;

  /**
   * Khởi tạo AttendanceService với AttendanceRepository tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc nghiệp vụ
   * @param {Object} deps.attendanceRepo - Kho dữ liệu điểm danh
   */
  constructor({ attendanceRepo } = {}) {
    this.attendanceRepo = attendanceRepo;
  }

  /**
   * Lấy danh sách bản ghi điểm danh theo học sinh, lớp + ngày, hoặc tiết học cụ thể
   * @async
   * @param {{ className?: string, attDate?: string, studentCode?: string, period?: number|string, classes?: string[] }} params
   * @returns {Promise<Array<Object>>}
   */
  async getAttendance({ className, attDate, studentCode, period, classes }) {
    // Áp dụng mọi điều kiện kể cả khi chỉ nhận một phần bộ lọc.
    if (classes || (studentCode && (className || attDate || period != null)) ||
        (!studentCode && !(className && attDate) && (className || attDate || period != null))) {
      return this.attendanceRepo.findFiltered({ className, attDate, studentCode, period, classes });
    }
    if (studentCode) {
      return await this.attendanceRepo.findByStudentCode(studentCode);
    }
    if (className && attDate) {
      if (period != null && period !== '') {
        return await this.attendanceRepo.findByClassDatePeriod(className, attDate, Number(period));
      }
      return await this.attendanceRepo.findByClassNameAndDate(className, attDate);
    }
    return await this.attendanceRepo.findAll();
  }

  /**
   * Tổng hợp thống kê chuyên cần theo lớp phục vụ giám sát của Ban Giám Hiệu
   * @async
   * @param {{ dateFrom?: string, dateTo?: string, className?: string }} [filter={}]
   * @returns {Promise<{ summaries: Array<Object>, classNames: Array<string> }>}
   */
  async getAttendanceSummaryForBGH({ dateFrom, dateTo, className } = {}) {
    const [rawSummaries, classNames] = await Promise.all([
      this.attendanceRepo.getSummaryByClass(
        dateFrom || null,
        dateTo   || null,
        className && className !== 'all' ? className : null
      ),
      this.attendanceRepo.getDistinctClassNames(),
    ]);

    // Chuẩn hóa số liệu tổng hợp chuyên cần kèm totalRecords, presentCount, lateCount cho KPI & biểu đồ BGH
    const summaries = rawSummaries.map((row) => {
      const total    = parseInt(row.total_records, 10) || 0;
      const present  = parseInt(row.present_count, 10) || 0;
      const late     = parseInt(row.late_count, 10) || 0;
      const students = parseInt(row.total_students, 10) || 0;
      const rate     = total > 0 ? Math.round((present / total) * 100) : 0;
      // Ưu tiên số lượng HS có tỷ lệ chuyên cần < 80% do DB thống kê; fallback bị chặn không vượt quá tổng sĩ số
      const below    = row.below_threshold_students != null
        ? parseInt(row.below_threshold_students, 10)
        : Math.min(students, Math.max(0, total - present));
      return {
        classId:        row.class_name,
        className:      row.class_name,
        gvcnName:       row.gvcn_name || 'Chưa phân công',
        totalStudents:  students,
        totalRecords:   total,
        presentCount:   present,
        lateCount:      late,
        tileChuyenCan:  rate,
        soHSduoiNguong: below < 0 ? 0 : below,
      };
    });
    return { summaries, classNames };
  }

  /**
   * Chuẩn hóa một bản ghi điểm danh, xóa số phút đi trễ khi không còn trạng thái LATE.
   * @param {Object} attendance - Dữ liệu điểm danh đầu vào
   * @returns {Object} Bản ghi chuẩn hóa trước khi ghi PostgreSQL.
   * @throws {Error} Khi thiếu mã học sinh (studentCode)
   */
  normalizeAttendance(attendance) {
    const normalized = {
      studentCode:  attendance.studentCode  || attendance.student_code,
      studentName:  attendance.studentName  || attendance.student_name  || '',
      className:    attendance.className    || attendance.class_name,
      attDate:      attendance.attDate      || attendance.att_date,
      period:       attendance.period       != null ? Number(attendance.period) : 0,
      subjectName:  attendance.subjectName  || attendance.subject_name  || null,
      recordedBy:   attendance.recordedBy   || attendance.recorded_by   || null,
      lateMinutes:  attendance.lateMinutes  != null ? Number(attendance.lateMinutes) : 0,
      status:       (attendance.status      || 'present').toUpperCase(),
      note:         attendance.note         || null,
    };

    if (!normalized.studentCode) {
      throw new Error(`Thiếu studentCode. Dữ liệu nhận được: ${JSON.stringify(attendance)}`);
    }
    if (normalized.status !== 'LATE') normalized.lateMinutes = 0;
    return normalized;
  }

  /**
   * Lưu một bản ghi điểm danh theo ngày và tiết.
   * @param {Object} attendance - Dữ liệu điểm danh đầu vào.
   * @returns {Promise<Object>} Bản ghi đã lưu.
   * @throws {Error} Khi dữ liệu không hợp lệ hoặc PostgreSQL từ chối ghi.
   */
  async saveAttendance(attendance) {
    return this.attendanceRepo.upsert(this.normalizeAttendance(attendance));
  }

  /**
   * Chuẩn hóa cả danh sách rồi lưu một lượt để xử lý lỗi trước khi ghi.
   * @async
   * @param {Array<Object>} attendanceList - Mảng bản ghi điểm danh
   * @returns {Promise<Array<Object>>}
   */
  async saveAllAttendance(attendanceList) {
    return this.attendanceRepo.upsertAll(attendanceList.map((attendance) => this.normalizeAttendance(attendance)));
  }
}

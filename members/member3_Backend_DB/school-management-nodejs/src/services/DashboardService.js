/** Tầng nghiệp vụ ứng dụng. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/DashboardService.js
 * Vai trò: Tầng Nghiệp Vụ Tổng Hợp Thống Kê Dashboard BGH & GVCN (Dashboard Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, gỡ import cứng DashboardRepository)
 * Mô tả:
 *   - Tổng hợp các chỉ số KPI toàn trường cho Ban Giám Hiệu và lớp chủ nhiệm cho GVCN.
 * ==============================================================================
 */

/**
 * Lớp DashboardService - Tính toán và tổng hợp số liệu thống kê tổng quan
 */
export class DashboardService {
  static ATTENDANCE_THRESHOLD = 80; // % chuyên cần tối thiểu
  static GPA_THRESHOLD = 5.0;       // GPA tối thiểu đạt học lực

  /**
   * Khởi tạo DashboardService với DashboardRepository tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc nghiệp vụ
   * @param {Object} deps.dashboardRepo - Kho dữ liệu thống kê Dashboard
   */
  constructor({ dashboardRepo }) {
    this.dashboardRepo = dashboardRepo;
  }

  /**
   * Lấy dữ liệu biểu đồ theo phạm vi đã xác thực tại HTTP.
   * @param {Object} scope - Người dùng, lớp và kỳ cần thống kê.
   * @returns {Promise<Object>} Thống kê từ dữ liệu thật.
   */
  async getAnalytics(scope) {
    return this.dashboardRepo.getAnalytics(scope);
  }

  /**
   * Tổng hợp dữ liệu KPI toàn trường dành cho Dashboard Ban Giám Hiệu
   * @async
   * @returns {Promise<Object>}
   */
  async getBGHSummary() {
    const [
      totalStudents,
      totalTeachers,
      attendanceSummary,
      passingSummary,
      classSummaries,
      rawLowGpaStudents,
      rawTrend,
      academicDistribution,
      passingByClass,
    ] = await Promise.all([
      this.dashboardRepo.countActiveStudents(),
      this.dashboardRepo.countTeachers(),
      this.dashboardRepo.getOverallAttendanceSummary(),
      this.dashboardRepo.getOverallPassingSummary(),
      this.dashboardRepo.getAttendanceSummaryByClass(),
      this.dashboardRepo.findStudentsBelowGpa(DashboardService.GPA_THRESHOLD),
      this.dashboardRepo.getAttendanceTrendByWeek(5),
      this.dashboardRepo.getAcademicDistributionByGrade
        ? this.dashboardRepo.getAcademicDistributionByGrade()
        : Promise.resolve([]),
      this.dashboardRepo.getPassingRateByClass
        ? this.dashboardRepo.getPassingRateByClass()
        : Promise.resolve([]),
    ]);

    const attendanceRate =
      attendanceSummary && attendanceSummary.total > 0
        ? Math.round((attendanceSummary.present / attendanceSummary.total) * 100)
        : null;

    const passingRate =
      passingSummary && passingSummary.total > 0
        ? Math.round((passingSummary.passing / passingSummary.total) * 100)
        : null;

    const lowAttendanceClasses = classSummaries
      .map((cls) => ({
        classId: cls.className,
        className: cls.className,
        gvcnName: cls.gvcnName,
        tileChuyenCan: Math.round((cls.present / cls.total) * 100),
        soHSduoiNguong: cls.total - cls.present,
      }))
      .filter((cls) => cls.tileChuyenCan < DashboardService.ATTENDANCE_THRESHOLD)
      .sort((a, b) => a.tileChuyenCan - b.tileChuyenCan);

    const lowGpaStudents = rawLowGpaStudents.map((s) => ({
      id: s.id,
      studentCode: s.student_code,
      name: s.full_name,
      className: s.class_name,
      gpa: parseFloat(s.gpa),
      academicRank: s.academic_rank,
    }));

    const attendanceTrend = [...rawTrend]
      .reverse()
      .map((row) => ({
        week: `T.${row.weekStart}`,
        rate:
          row.total > 0
            ? Math.round((row.present / row.total) * 100)
            : 0,
      }));

    // Chuỗi số liệu sparkline THẬT từ CSDL (không dùng Math.random — PBI-107)
    const sparklines = {
      students: passingByClass.map((c) => ({ v: c.count })),
      teachers: classSummaries.map((c) => ({ v: c.total })),
      attendance: attendanceTrend.map((t) => ({ v: t.rate })),
      passing: passingByClass.map((c) => ({ v: c.rate })),
    };

    return {
      totalStudents,
      totalTeachers,
      attendanceRate,
      passingRate,
      lowAttendanceClasses,
      lowGpaStudents,
      attendanceTrend,
      academicDistribution: Array.isArray(academicDistribution) ? academicDistribution : [],
      sparklines,
    };
  }

  /**
   * Tổng hợp dữ liệu lớp chủ nhiệm dành cho Dashboard Giáo Viên Chủ Nhiệm
   * @async
   * @param {number} gvcnUserId - ID người dùng GVCN từ JWT
   * @returns {Promise<Object>}
   */
  async getGVCNSummary(gvcnUserId) {
    const { classInfo, students } = await this.dashboardRepo.getHomeroomClassByGvcnId(gvcnUserId);

    if (!classInfo) {
      return {
        classInfo:       null,
        students:        [],
        todayAttendance: null,
        pendingLeaves:   [],
        conductSummary:  [],
      };
    }

    const today = new Date().toISOString().slice(0, 10);

    const [todayAttendance, pendingLeaves, rawConduct] = await Promise.all([
      this.dashboardRepo.getTodayAttendance(classInfo.id, today),
      this.dashboardRepo.getPendingLeaveRequests(classInfo.id),
      this.dashboardRepo.getConductSummary(classInfo.id),
    ]);

    const totalStudents = students.length;
    let attendanceRate  = null;
    if (todayAttendance && todayAttendance.total > 0) {
      attendanceRate = Math.round((todayAttendance.present / todayAttendance.total) * 100);
    }

    const conductMap = {};
    for (const item of rawConduct) {
      conductMap[item.rank] = item.count;
    }
    const conductPct = totalStudents > 0
      ? Math.round(((conductMap['Giỏi'] ?? 0) / totalStudents) * 100)
      : 0;

    return {
      classInfo,
      students,
      todayAttendance: todayAttendance
        ? { ...todayAttendance, totalStudents, attendanceRate }
        : { total: 0, present: 0, absentNoPermit: 0, absentWithPermit: 0, totalStudents, attendanceRate: null },
      pendingLeaves,
      conductSummary: rawConduct,
      conductPct,
    };
  }
}

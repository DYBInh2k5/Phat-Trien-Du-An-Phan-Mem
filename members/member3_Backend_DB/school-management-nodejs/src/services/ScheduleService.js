/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/ScheduleService.js
 * Vai trò: Tầng Nghiệp Vụ Lập Thời Khóa Biểu & Kiểm Tra Trùng Lịch (Schedule Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, gỡ import cứng 3 Repositories)
 * Cập nhật 13/12/2026, Nhóm HTQLLH / Codex: dùng lịch tuần và tài khoản được phân công.
 * Mô tả:
 *   - Quản lý lịch học theo tuần và lịch mẫu cố định (schedule_templates).
 *   - Phát hiện xung đột trùng giáo viên hoặc trùng phòng học tại cùng tiết dạy (CONFLICT_409).
 * ==============================================================================
 */

/**
 * Lớp ScheduleService - Điều phối nghiệp vụ thời khóa biểu nhà trường
 */
export class ScheduleService {
  /**
   * Khởi tạo ScheduleService với các Repository tiêm qua Constructor DI
   * @param {Object} deps - Các phụ thuộc nghiệp vụ
   * @param {Object} deps.scheduleRepo - Kho dữ liệu thời khóa biểu
   * @param {Object} deps.classRepo - Kho dữ liệu lớp học
   * @param {Object} deps.subjectRepo - Kho dữ liệu môn học
   */
  constructor({ scheduleRepo, classRepo, subjectRepo }) {
    this.scheduleRepo = scheduleRepo;
    this.classRepo = classRepo;
    this.subjectRepo = subjectRepo;
  }

  /**
   * Lấy lịch cố định hàng tuần theo giáo viên giảng dạy (chỉ các lớp GVBM phụ trách).
   * @async
   * @param {number} teacherUserId - ID tài khoản giáo viên từ phiên đã xác thực.
   * @returns {Promise<Array>}
   */
  async getTemplatesByTeacher(teacherUserId) {
    return this.scheduleRepo.findTemplatesByTeacher(teacherUserId);
  }

  /**
   * Lấy dữ liệu lịch dạy tuần dành riêng cho GVBM (không lộ TKB của giáo viên khác).
   * @async
   * @param {number} teacherUserId - ID tài khoản giáo viên từ phiên đã xác thực.
   * @param {string} weekStart - Ngày bắt đầu tuần YYYY-MM-DD
   * @returns {Promise<Object>}
   */
  async getTeacherSchedulePageData(teacherUserId, weekStart) {
    const rawSlots = await this.scheduleRepo.findByTeacherAndWeek(teacherUserId, weekStart);
    const slots = rawSlots.map((row) => this.toWeeklySlot(row));
    return {
      slots,
      allWeekSlots: slots,
      classes:      [],
      subjects:     [],
      teacherNames: [],
    };
  }

  /**
   * Lấy lịch tuần của lớp đã được bộ điều khiển xác minh quyền truy cập.
   * @param {string} classId - Tên lớp được phép xem.
   * @param {string} weekStart - Ngày thứ Hai dạng YYYY-MM-DD.
   * @returns {Promise<Object>} Lịch của lớp được chọn.
   */
  async getClassSchedulePageData(classId, weekStart) {
    const rows = await this.scheduleRepo.findByClassAndWeek(classId, weekStart);
    const slots = rows.map((row) => this.toWeeklySlot(row));
    return { classId, slots, allWeekSlots: slots };
  }

  /**
   * Chuyển một tiết từ PostgreSQL sang định dạng lịch tuần dùng chung.
   * @param {Object} row - Bản ghi lịch tuần.
   * @returns {Object} Tiết học, lớp và nội dung đã xếp.
   */
  toWeeklySlot(row) {
    return {
      id: row.id, classId: row.class_id, weekStart: row.week_start,
      dayOfWeek: row.day_of_week, period: row.period, subjectName: row.subject_name,
      teacherName: row.teacher_name, room: row.room, timeRange: row.time_range || '',
    };
  }

  /**
   * Lấy toàn bộ dữ liệu để hiển thị trang quản trị thời khóa biểu ScheduleAdmin
   * @async
   * @param {string} classId - Tên lớp học (ví dụ: '10A1')
   * @param {string} weekStart - Ngày bắt đầu tuần YYYY-MM-DD
   * @returns {Promise<Object>}
   */
  async getSchedulePageData(classId, weekStart) {
    const [rawSlots, rawAllWeek, rawClasses, rawSubjects, teachers] =
      await Promise.all([
        this.scheduleRepo.findByClassAndWeek(classId, weekStart),
        this.scheduleRepo.findByWeek(weekStart),
        this.classRepo.findAll(),
        this.subjectRepo.findAll(),
        this.scheduleRepo.findTeachers(),
      ]);

    /**
     * Giữ ID tài khoản trong dữ liệu quản trị để BGH đối chiếu khi giáo viên trùng tên.
     * @param {Object} row - Bản ghi tiết học PostgreSQL có mã tài khoản giáo viên.
     * @returns {Object} Tiết học theo cấu trúc giao diện với ID dùng để kiểm tra xung đột.
     */
    const toAdminSlot = (row) => ({ ...this.toWeeklySlot(row), teacherUserId: row.teacher_user_id });

    const classes = rawClasses.map((c) => ({
      id:   c.class_name,
      name: c.class_name,
    }));

    const subjects = rawSubjects.map((s) => ({
      id:   s.code,
      name: s.name,
    }));

    return {
      slots:        rawSlots.map(toAdminSlot),
      allWeekSlots: rawAllWeek.map(toAdminSlot),
      classes,
      subjects,
      teachers,
      teacherNames: teachers.map((teacher) => teacher.full_name),
    };
  }

  /**
   * Lưu một tiết học kèm kiểm tra xung đột giáo viên/phòng học và đồng bộ vào lịch cố định
   * @async
   * @param {Object} slot - Thông tin tiết học
   * @returns {Promise<Object>}
   * @throws {Error} Kèm mã 'CONFLICT_409' nếu trùng lịch giáo viên hoặc phòng học
   */
  async saveSlot(input) {
    const teachers = await this.scheduleRepo.findTeachers();
    // Hỗ trợ request cũ chỉ có tên nếu tên đó xác định được duy nhất một tài khoản.
    const matching = teachers.filter((teacher) => input.teacherUserId != null
      ? String(teacher.id) === String(input.teacherUserId)
      : teacher.full_name === input.teacherName);
    if (matching.length !== 1) {
      const error = new Error('Vui lòng chọn một tài khoản giáo viên đang hoạt động.');
      error.code = 'INVALID_SCHEDULE_TEACHER';
      throw error;
    }
    const [teacher] = matching;
    const slot = { ...input, teacherName: teacher.full_name, teacherUserId: teacher.id };
    const conflicts = await this.scheduleRepo.findConflicts({
      weekStart:      slot.weekStart,
      dayOfWeek:      slot.dayOfWeek,
      period:         slot.period,
      teacherUserId:  slot.teacherUserId,
      room:           slot.room        || '',
      currentClassId: slot.classId,
    });

    if (conflicts.length > 0) {
      const details = conflicts.map((c) => {
        const reasons = [];
        if (c.teacher_user_id === slot.teacherUserId) {
          reasons.push(`giáo viên "${c.teacher_name}" đang dạy lớp ${c.class_id}`);
        }
        if (slot.room && slot.room.trim() && c.room === slot.room.trim()) {
          reasons.push(`phòng học "${c.room}" đang được lớp ${c.class_id} sử dụng`);
        }
        return reasons.join(' và ');
      });

      const err = new Error(
        `Xung đột thời khóa biểu: ${details.join('; ')}. ` +
        `Vui lòng chọn giáo viên hoặc phòng học khác.`
      );
      err.code = 'CONFLICT_409';
      err.conflicts = conflicts;
      throw err;
    }

    const saved = await this.scheduleRepo.upsert(slot);
    if (!saved) throw new Error('Không thể lưu tiết học. Vui lòng kiểm tra kết nối DB.');

    await this.scheduleRepo.upsertTemplate({
      classId:     slot.classId,
      dayOfWeek:   slot.dayOfWeek,
      period:      slot.period,
      subjectName: slot.subjectName,
      teacherName: slot.teacherName,
      teacherUserId: slot.teacherUserId,
      room:        slot.room,
    });

    return { ...this.toWeeklySlot(saved), teacherUserId: saved.teacher_user_id };
  }

  /**
   * Lấy thời khóa biểu mẫu cố định hàng tuần theo tên lớp
   * @async
   * @param {string} classId - Tên lớp
   * @returns {Promise<Array<Object>>}
   */
  async getTemplatesByClass(classId) {
    const rows = await this.scheduleRepo.findTemplatesByClass(classId);
    return rows.map((row) => ({
      id:          row.id,
      classId:     row.class_id,
      dayOfWeek:   row.day_of_week,
      period:      row.period,
      subjectName: row.subject_name,
      teacherName: row.teacher_name,
      room:        row.room,
    }));
  }

  /**
   * Xóa một tiết học khỏi tuần cụ thể và đồng bộ xóa khỏi lịch mẫu cố định
   * @async
   * @param {string} classId - Tên lớp
   * @param {string} weekStart - Ngày đầu tuần
   * @param {number} dayOfWeek - Thứ trong tuần
   * @param {number} period - Tiết học
   * @returns {Promise<void>}
   */
  async deleteSlot(classId, weekStart, dayOfWeek, period) {
    const count = await this.scheduleRepo.deleteSlot(classId, weekStart, dayOfWeek, period);
    if (count === 0) throw new Error('Không tìm thấy tiết học để xóa.');

    await this.scheduleRepo.deleteTemplateSlot(classId, dayOfWeek, period);
  }
}

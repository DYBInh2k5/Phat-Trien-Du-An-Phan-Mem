/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/ScheduleService.js
 * Vai trò: Tầng Nghiệp Vụ Lập Thời Khóa Biểu & Kiểm Tra Trùng Lịch (Schedule Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, gỡ import cứng 3 Repositories)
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
   * Chuẩn hóa tên giáo viên (bỏ hậu tố ghi chú trong ngoặc đơn, ví dụ "Nguyễn Văn An (GV Toán)" -> "Nguyễn Văn An").
   * @param {string} fullName
   * @returns {string}
   */
  normalizeTeacherName(fullName) {
    return String(fullName || '').replace(/\s*\([^)]*\)\s*/g, '').trim();
  }

  /**
   * Lấy lịch cố định hàng tuần theo giáo viên giảng dạy (chỉ các lớp GVBM phụ trách).
   * @async
   * @param {string} fullName - Họ tên giáo viên từ JWT
   * @returns {Promise<Array>}
   */
  async getTemplatesByTeacher(fullName) {
    const normalized = this.normalizeTeacherName(fullName);
    if (!normalized) return [];
    return this.scheduleRepo.findTemplatesByTeacher(normalized);
  }

  /**
   * Lấy dữ liệu lịch dạy tuần dành riêng cho GVBM (không lộ TKB của giáo viên khác).
   * @async
   * @param {string} fullName - Họ tên giáo viên từ JWT
   * @param {string} weekStart - Ngày bắt đầu tuần YYYY-MM-DD
   * @returns {Promise<Object>}
   */
  async getTeacherSchedulePageData(fullName, weekStart) {
    const normalized = this.normalizeTeacherName(fullName);
    const rawSlots = normalized
      ? await this.scheduleRepo.findByTeacherAndWeek(normalized, weekStart)
      : [];
    const toDto = (row) => ({
      id:          row.id,
      classId:     row.class_id,
      weekStart:   row.week_start,
      dayOfWeek:   row.day_of_week,
      period:      row.period,
      subjectName: row.subject_name,
      teacherName: row.teacher_name,
      room:        row.room,
      timeRange:   row.time_range || '',
    });
    const slots = rawSlots.map(toDto);
    return {
      slots,
      allWeekSlots: slots,
      classes:      [],
      subjects:     [],
      teacherNames: normalized ? [normalized] : [],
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
    const [rawSlots, rawAllWeek, rawClasses, rawSubjects, teacherNames] =
      await Promise.all([
        this.scheduleRepo.findByClassAndWeek(classId, weekStart),
        this.scheduleRepo.findByWeek(weekStart),
        this.classRepo.findAll(),
        this.subjectRepo.findAll(),
        this.scheduleRepo.findTeacherNames(),
      ]);

    const toDto = (row) => ({
      id:          row.id,
      classId:     row.class_id,
      weekStart:   row.week_start,
      dayOfWeek:   row.day_of_week,
      period:      row.period,
      subjectName: row.subject_name,
      teacherName: row.teacher_name,
      room:        row.room,
      timeRange:   row.time_range || '',
    });

    const classes = rawClasses.map((c) => ({
      id:   c.class_name,
      name: c.class_name,
    }));

    const subjects = rawSubjects.map((s) => ({
      id:   s.code,
      name: s.name,
    }));

    return {
      slots:        rawSlots.map(toDto),
      allWeekSlots: rawAllWeek.map(toDto),
      classes,
      subjects,
      teacherNames,
    };
  }

  /**
   * Lưu một tiết học kèm kiểm tra xung đột giáo viên/phòng học và đồng bộ vào lịch cố định
   * @async
   * @param {Object} slot - Thông tin tiết học
   * @returns {Promise<Object>}
   * @throws {Error} Kèm mã 'CONFLICT_409' nếu trùng lịch giáo viên hoặc phòng học
   */
  async saveSlot(slot) {
    const conflicts = await this.scheduleRepo.findConflicts({
      weekStart:      slot.weekStart,
      dayOfWeek:      slot.dayOfWeek,
      period:         slot.period,
      teacherName:    slot.teacherName || '',
      room:           slot.room        || '',
      currentClassId: slot.classId,
    });

    if (conflicts.length > 0) {
      const details = conflicts.map((c) => {
        const reasons = [];
        if (slot.teacherName && c.teacher_name === slot.teacherName) {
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
      room:        slot.room,
    });

    return {
      id:          saved.id,
      classId:     saved.class_id,
      weekStart:   saved.week_start,
      dayOfWeek:   saved.day_of_week,
      period:      saved.period,
      subjectName: saved.subject_name,
      teacherName: saved.teacher_name,
      room:        saved.room,
      timeRange:   saved.time_range || '',
    };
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

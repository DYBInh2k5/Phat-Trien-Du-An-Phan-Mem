/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/ScheduleRepository.js
 * Vai trò: Kho Dữ Liệu Thời Khóa Biểu & Lịch Cố Định (Schedule Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class)
 * Cập nhật 13/12/2026, Nhóm HTQLLH / Codex: lưu và tra lịch theo ID tài khoản giáo viên.
 * ==============================================================================
 */

import { querySafe as query, query as queryStrict } from '../config/db.js';

/**
 * ScheduleRepository — Tầng truy cập dữ liệu cho thời khóa biểu.
 * Chỉ chứa SQL thuần, không có business logic.
 */

/**
 * Kho nhớ tạm thời cho schedules (in-memory fallback khi DB offline).
 * Export để ScheduleRepository.findConflicts() dùng được khi DB lỗi.
 */
export const memSchedules = [];
export class ScheduleRepository {
  /**
   * Lấy toàn bộ slot của một lớp trong một tuần.
   * @param {string} classId   - tên lớp (e.g. '10A1')
   * @param {string} weekStart - YYYY-MM-DD
   */
  async findByClassAndWeek(classId, weekStart) {
    const { rows } = await queryStrict(
      `SELECT * FROM schedules
       WHERE class_id = $1 AND week_start = $2
       ORDER BY day_of_week ASC, period ASC`,
      [classId, weekStart]
    );
    return rows;
  }

  /**
   * Kiểm tra xung đột giáo viên hoặc phòng học tại cùng (week_start, day_of_week, period).
   * Loại trừ chính lớp đang lưu (class_id != currentClassId) để tránh false-positive khi upsert.
   *
   * Trả về mảng các slot bị xung đột (rỗng = không có xung đột).
   *
   * @param {Object} opts
   * @param {string}      opts.weekStart      - 'YYYY-MM-DD'
   * @param {number}      opts.dayOfWeek      - 1-7
   * @param {number}      opts.period         - Tiết học (1-10)
   * @param {number}      opts.teacherUserId  - ID tài khoản giáo viên
   * @param {string}      opts.room           - Phòng học ('' = không kiểm tra)
   * @param {string}      opts.currentClassId - Lớp đang được lưu (loại trừ khỏi kết quả)
   * @returns {Promise<Array<{ class_id, teacher_name, room, subject_name }>>}
   */
  async findConflicts({ weekStart, dayOfWeek, period, teacherUserId, room, currentClassId }) {
    // ── PostgreSQL: truy vấn tìm xung đột giáo viên hoặc phòng học ──────────
    const params = [weekStart, dayOfWeek, period, currentClassId];
    const orConditions = [];

    // So sánh ID để hai giáo viên trùng tên vẫn có thể được xếp riêng.
    if (teacherUserId) {
      params.push(teacherUserId);
      orConditions.push(`teacher_user_id = $${params.length}`);
    }
    // Chỉ kiểm tra phòng trùng khi phòng được điền (tránh null = null)
    if (room && room.trim()) {
      params.push(room.trim());
      orConditions.push(`room = $${params.length}`);
    }

    if (orConditions.length === 0) return [];

    const res = await query(
      `SELECT class_id, teacher_user_id, teacher_name, room, subject_name
       FROM schedules
       WHERE week_start = $1
         AND day_of_week = $2
         AND period = $3
         AND class_id != $4
         AND (${orConditions.join(' OR ')})`,
      params
    );

    if (res && res.rows) return res.rows;

    // ── Fallback in-memory khi DB chưa sẵn sàng ─────────────────────────────
    return memSchedules.filter(s =>
      s.week_start  === weekStart &&
      s.day_of_week === dayOfWeek &&
      s.period      === period &&
      s.class_id    !== currentClassId &&
      (
        (teacherUserId && s.teacher_user_id === teacherUserId) ||
        (room && room.trim() && s.room === room.trim())
      )
    );
  }

  /**
   * Lấy tất cả slot trong một tuần (dùng cho conflict detection cross-class).
   * @param {string} weekStart - YYYY-MM-DD
   */
  async findByWeek(weekStart) {
    const res = await query(
      `SELECT * FROM schedules WHERE week_start = $1`,
      [weekStart]
    );
    if (!res) return [];
    return res.rows;
  }

  /**
   * Upsert một slot (INSERT hoặc UPDATE nếu đã tồn tại cùng class+week+day+period).
   * @param {object} slot
   */
  async upsert(slot) {
    const res = await query(
      `INSERT INTO schedules (class_id, week_start, day_of_week, period, subject_name, teacher_name, room, time_range, teacher_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (class_id, week_start, day_of_week, period)
       DO UPDATE SET
         subject_name = EXCLUDED.subject_name,
         teacher_name = EXCLUDED.teacher_name,
         teacher_user_id = EXCLUDED.teacher_user_id,
         room         = EXCLUDED.room,
         time_range   = EXCLUDED.time_range
       RETURNING *`,
      [
        slot.classId,
        slot.weekStart,
        slot.dayOfWeek,
        slot.period,
        slot.subjectName,
        slot.teacherName,
        slot.room,
        slot.timeRange || '',
        slot.teacherUserId,
      ]
    );
    if (!res) {
      // ── Fallback in-memory upsert ──
      const idx = memSchedules.findIndex(s =>
        s.class_id    === slot.classId &&
        s.week_start  === slot.weekStart &&
        s.day_of_week === slot.dayOfWeek &&
        s.period      === slot.period
      );
      const newRow = {
        id:           idx >= 0 ? memSchedules[idx].id : memSchedules.length + 1,
        class_id:     slot.classId,
        week_start:   slot.weekStart,
        day_of_week:  slot.dayOfWeek,
        period:       slot.period,
        subject_name: slot.subjectName,
        teacher_name: slot.teacherName,
        teacher_user_id: slot.teacherUserId,
        room:         slot.room,
        time_range:   slot.timeRange || '',
      };
      if (idx >= 0) memSchedules[idx] = newRow;
      else memSchedules.push(newRow);
      return newRow;
    }
    return res.rows[0];
  }

  /**
   * Xóa một slot cụ thể.
   */
  async deleteSlot(classId, weekStart, dayOfWeek, period) {
    const res = await query(
      `DELETE FROM schedules
       WHERE class_id = $1 AND week_start = $2 AND day_of_week = $3 AND period = $4`,
      [classId, weekStart, dayOfWeek, period]
    );
    return res ? res.rowCount : 0;
  }

  /**
   * Lấy danh sách tài khoản để BGH phân biệt được giáo viên trùng họ tên.
   * @returns {Promise<Object[]>} ID, họ tên và tên đăng nhập đang hoạt động.
   */
  async findTeachers() {
    const { rows } = await queryStrict(
      `SELECT id, full_name, username FROM users WHERE role IN ('GV','GVCN') AND is_active ORDER BY full_name, username`
    );
    return rows;
  }

  /**
   * Upsert một slot vào schedule_templates (lịch cố định, không gắn tuần).
   */
  async upsertTemplate({ classId, dayOfWeek, period, subjectName, teacherName, teacherUserId, room }) {
    const res = await query(
      `INSERT INTO schedule_templates (class_id, day_of_week, period, subject_name, teacher_name, room, updated_at, teacher_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7)
       ON CONFLICT (class_id, day_of_week, period)
       DO UPDATE SET
         subject_name = EXCLUDED.subject_name,
         teacher_name = EXCLUDED.teacher_name,
         teacher_user_id = EXCLUDED.teacher_user_id,
         room         = EXCLUDED.room,
         updated_at   = NOW()
       RETURNING *`,
      [classId, dayOfWeek, period, subjectName, teacherName, room, teacherUserId]
    );
    if (!res) return null;
    return res.rows[0];
  }

  /**
   * Lấy toàn bộ slot dạy của một giáo viên trong một tuần (phân quyền GVBM).
   * @param {number} teacherUserId - ID tài khoản đã xác thực.
   * @param {string} weekStart - YYYY-MM-DD
   * @returns {Promise<Object[]>} Các tiết đúng tài khoản trong tuần.
   */
  async findByTeacherAndWeek(teacherUserId, weekStart) {
    const { rows } = await queryStrict(
      `SELECT * FROM schedules
       WHERE week_start = $1 AND teacher_user_id = $2
       ORDER BY day_of_week ASC, period ASC, class_id ASC`,
      [weekStart, teacherUserId]
    );
    return rows;
  }

  /**
   * Lấy toàn bộ slot mẫu cố định của một giáo viên (phân quyền GVBM).
   * @param {number} teacherUserId - ID tài khoản đã xác thực.
   * @returns {Promise<Object[]>} Các tiết mẫu gắn với tài khoản.
   */
  async findTemplatesByTeacher(teacherUserId) {
    const { rows } = await queryStrict(
      `SELECT * FROM schedule_templates
       WHERE teacher_user_id = $1
       ORDER BY day_of_week ASC, period ASC, class_id ASC`,
      [teacherUserId]
    );
    return rows;
  }

  /**
   * Lấy tất cả slots trong schedule_templates của một lớp.
   */
  async findTemplatesByClass(classId) {
    const res = await query(
      `SELECT * FROM schedule_templates WHERE class_id = $1 ORDER BY day_of_week ASC, period ASC`,
      [classId]
    );
    if (!res) return [];
    return res.rows;
  }

  /**
   * Xóa một slot trong schedule_templates.
   */
  async deleteTemplateSlot(classId, dayOfWeek, period) {
    const res = await query(
      `DELETE FROM schedule_templates WHERE class_id = $1 AND day_of_week = $2 AND period = $3`,
      [classId, dayOfWeek, period]
    );
    return res ? res.rowCount : 0;
  }
}

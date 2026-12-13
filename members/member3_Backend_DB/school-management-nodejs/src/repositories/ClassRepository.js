/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/ClassRepository.js
 * Vai trò: Kho Dữ Liệu Lớp Học & Phân Công Chủ Nhiệm (Class Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class)
 * ==============================================================================
 */

import { query, querySafe, withTransaction } from '../config/db.js';

/**
 * Dữ liệu lớp học dự phòng trong bộ nhớ (In-Memory Fallback).
 * Dùng khi PostgreSQL chưa kết nối — đảm bảo StudentListPage và các trang
 * lọc theo lớp vẫn hoạt động bình thường ở môi trường dev local.
 */
const memClasses = [
  { id: 1, class_name: '10A1', className: '10A1', grade_level: 10, gvcn_name: null, homeroom_teacher_id: null },
  { id: 2, class_name: '10A2', className: '10A2', grade_level: 10, gvcn_name: null, homeroom_teacher_id: null },
  { id: 3, class_name: '10A3', className: '10A3', grade_level: 10, gvcn_name: null, homeroom_teacher_id: null },
  { id: 4, class_name: '11A1', className: '11A1', grade_level: 11, gvcn_name: null, homeroom_teacher_id: null },
  { id: 5, class_name: '11A2', className: '11A2', grade_level: 11, gvcn_name: null, homeroom_teacher_id: null },
  { id: 6, class_name: '11B1', className: '11B1', grade_level: 11, gvcn_name: null, homeroom_teacher_id: null },
  { id: 7, class_name: '12A1', className: '12A1', grade_level: 12, gvcn_name: null, homeroom_teacher_id: null },
  { id: 8, class_name: '12A2', className: '12A2', grade_level: 12, gvcn_name: null, homeroom_teacher_id: null },
  { id: 9, class_name: '12B1', className: '12B1', grade_level: 12, gvcn_name: null, homeroom_teacher_id: null },
];

export class ClassRepository {
  /**
   * Lấy toàn bộ danh sách lớp học, sắp xếp theo tên lớp.
   * Fallback sang memClasses khi PostgreSQL chưa sẵn sàng.
   * @returns {Promise<Array>}
   */
  async findAll() {
    const res = await querySafe('SELECT * FROM school_classes ORDER BY class_name ASC');
    if (res && res.rows && res.rows.length > 0) return res.rows;
    return memClasses;
  }

  /** Tìm lớp theo tên GVCN — dùng cho phân quyền dữ liệu GVCN. */
  async findByGvcnName(gvcnName) {
    const res = await querySafe(
      'SELECT * FROM school_classes WHERE gvcn_name = $1 LIMIT 1',
      [gvcnName]
    );
    if (res && res.rows) return res.rows[0] ?? null;
    return memClasses.find(c => c.gvcn_name === gvcnName) ?? null;
  }

  /** Tìm lớp theo homeroom_teacher_id FK — dùng cho phân quyền GVCN an toàn. */
  async findByHomeroomTeacherId(userId) {
    const res = await querySafe(
      'SELECT * FROM school_classes WHERE homeroom_teacher_id = $1 LIMIT 1',
      [userId]
    );
    if (res && res.rows) return res.rows[0] ?? null;
    return memClasses.find(c => c.homeroom_teacher_id === userId) ?? null;
  }

  async create(sc) {
    const maxStudents = sc.maxStudents ?? sc.max_students;
    const res = await query(
      'INSERT INTO school_classes (class_name, grade_level, gvcn_name, room, max_students) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [
        sc.className,
        sc.gradeLevel,
        sc.gvcnName,
        sc.room || null,
        maxStudents != null && maxStudents !== '' ? Number(maxStudents) : 45,
      ]
    );
    return res.rows[0];
  }

  /**
   * Gán lớp chủ nhiệm cho GVCN trong một transaction nguyên tử:
   * 1. Kiểm tra lớp tồn tại.
   * 2. Xóa phân công cũ của userId khỏi mọi lớp.
   * 3. Gán userId vào lớp mới.
   * Nếu bất kỳ bước nào thất bại, rollback toàn bộ — userId không mất lớp cũ.
   */
  async assignHomeroom(className, userId, gvcnName) {
    return withTransaction(async (client) => {
      // Bước 1: kiểm tra lớp tồn tại trước khi xóa phân công cũ
      const checkRes = await client.query(
        'SELECT id FROM school_classes WHERE class_name = $1',
        [className]
      );
      if (checkRes.rowCount === 0) return null;

      // Bước 2: xóa phân công cũ của user này (an toàn vì đã xác nhận lớp mới tồn tại)
      await client.query(
        'UPDATE school_classes SET homeroom_teacher_id = NULL, gvcn_name = NULL WHERE homeroom_teacher_id = $1',
        [userId]
      );

      // Bước 3: gán lớp mới
      const res = await client.query(
        'UPDATE school_classes SET homeroom_teacher_id = $2, gvcn_name = $3 WHERE class_name = $1 RETURNING *',
        [className, userId, gvcnName]
      );
      return res.rows[0] ?? null;
    });
  }

  /** Xóa phân công chủ nhiệm của một user khỏi TẤT CẢ lớp (dùng khi đổi role ra khỏi GVCN). */
  async removeHomeroom(userId) {
    // Dùng query thuần (ném lỗi) thay vì querySafe — cascade cleanup phải thành công hoặc rollback
    await query(
      'UPDATE school_classes SET homeroom_teacher_id = NULL, gvcn_name = NULL WHERE homeroom_teacher_id = $1',
      [userId]
    );
  }

  /**
   * Kiểm tra lớp có tồn tại không.
   * Dùng cho removeHomeroom để phân biệt 404 (lớp không có) vs 200 idempotent (lớp có nhưng chưa phân công).
   */
  async classExists(className) {
    const res = await query(
      'SELECT 1 FROM school_classes WHERE class_name = $1 LIMIT 1',
      [className]
    );
    return (res?.rowCount ?? 0) > 0;
  }

  /**
   * Xóa phân công chủ nhiệm của một lớp cụ thể.
   * Trả về true nếu có hàng bị cập nhật, false nếu lớp không tồn tại hoặc chưa có phân công.
   */
  async removeHomeroomByClass(className) {
    // Dùng query thuần (ném lỗi) — bước cleanup không được fail-silent
    const res = await query(
      'UPDATE school_classes SET homeroom_teacher_id = NULL, gvcn_name = NULL WHERE class_name = $1 RETURNING id',
      [className]
    );
    return (res?.rowCount ?? 0) > 0;
  }

  /**
   * Cập nhật thông tin lớp học (tên lớp, khối, GVCN) theo ID hoặc className cũ (PBI-44).
   * @async
   * @param {number|string} id - ID số nguyên hoặc tên lớp hiện tại
   * @param {{ className?: string, gradeLevel?: number, gvcnName?: string|null }} sc - Dữ liệu cập nhật
   * @returns {Promise<Object|null>}
   */
  async update(id, sc) {
    const isNumeric = /^\d+$/.test(String(id));
    const whereCol = isNumeric ? 'id' : 'class_name';
    const maxStudents = sc.maxStudents ?? sc.max_students;
    const res = await querySafe(
      `UPDATE school_classes
       SET class_name = COALESCE($1, class_name),
           grade_level = COALESCE($2, grade_level),
           gvcn_name = COALESCE($3, gvcn_name),
           room = COALESCE($4, room),
           max_students = COALESCE($5, max_students)
       WHERE ${whereCol} = $6 RETURNING *`,
      [
        sc.className || sc.class_name || null,
        sc.gradeLevel || sc.grade_level || null,
        sc.gvcnName ?? sc.gvcn_name ?? null,
        sc.room ?? null,
        maxStudents != null && maxStudents !== '' ? Number(maxStudents) : null,
        id,
      ]
    );
    if (res && res.rows) return res.rows[0] ?? null;

    const idx = isNumeric
      ? memClasses.findIndex(c => c.id === parseInt(id, 10))
      : memClasses.findIndex(c => c.class_name === id || c.className === id);
    if (idx === -1) return null;
    memClasses[idx] = {
      ...memClasses[idx],
      class_name: sc.className || sc.class_name || memClasses[idx].class_name,
      className: sc.className || sc.class_name || memClasses[idx].className,
      grade_level: sc.gradeLevel || sc.grade_level || memClasses[idx].grade_level,
      gvcn_name: sc.gvcnName ?? sc.gvcn_name ?? memClasses[idx].gvcn_name,
      room: sc.room ?? memClasses[idx].room ?? null,
      max_students: maxStudents != null && maxStudents !== '' ? Number(maxStudents) : (memClasses[idx].max_students ?? 45),
    };
    return memClasses[idx];
  }

  /**
   * Xóa lớp học theo ID hoặc tên lớp (PBI-44).
   * @async
   * @param {number|string} id - ID số nguyên hoặc tên lớp
   * @returns {Promise<Object|null>}
   */
  async deleteById(id) {
    const isNumeric = /^\d+$/.test(String(id));
    const whereCol = isNumeric ? 'id' : 'class_name';
    const res = await querySafe(
      `DELETE FROM school_classes WHERE ${whereCol} = $1 RETURNING *`,
      [id]
    );
    if (res && res.rows) return res.rows[0] ?? null;

    const idx = isNumeric
      ? memClasses.findIndex(c => c.id === parseInt(id, 10))
      : memClasses.findIndex(c => c.class_name === id || c.className === id);
    if (idx === -1) return null;
    const [removed] = memClasses.splice(idx, 1);
    return removed;
  }
}


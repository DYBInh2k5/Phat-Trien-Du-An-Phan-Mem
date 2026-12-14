/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/TeachingAssignmentRepository.js
 * Vai trò: Kho Dữ Liệu Phân Công Giảng Dạy (TeachingAssignment Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026 (PBI-95)
 * Mô tả:
 *   - Quản lý truy vấn SQL tham số hóa ($1, $2) cho bảng public.teaching_assignments.
 *   - Hỗ trợ bộ nhớ dự phòng (in-memory fallback) khi PostgreSQL tạm thời chưa kết nối.
 * ==============================================================================
 */

import { querySafe as query } from '../config/db.js';

/** Kho nhớ dự phòng khi CSDL offline */
const memAssignments = [];

/**
 * Chuẩn hóa chuỗi tên môn học hoặc lớp để so sánh không phân biệt hoa thường.
 * @param {string} val
 * @returns {string}
 */
function norm(val) {
  return String(val || '').trim().toLowerCase();
}

/**
 * Lớp TeachingAssignmentRepository — Tầng truy cập dữ liệu bảng teaching_assignments.
 */
export class TeachingAssignmentRepository {
  /**
   * Lấy danh sách phân công giảng dạy theo bộ lọc tùy chọn.
   * @async
   * @param {Object} [filters={}] - Bộ lọc truy vấn
   * @param {number|string} [filters.teacherId] - ID tài khoản giáo viên
   * @param {string} [filters.className] - Tên lớp (ví dụ: '10A1')
   * @param {string} [filters.subjectName] - Tên môn học (ví dụ: 'Toán')
   * @param {string} [filters.semester] - Học kỳ ('HK1' | 'HK2')
   * @param {string} [filters.schoolYear] - Năm học (ví dụ: '2024-2025')
   * @returns {Promise<Array<Object>>} Danh sách bản ghi phân công giảng dạy
   */
  async findAll(filters = {}) {
    const conditions = [];
    const params = [];

    if (filters.teacherId != null && filters.teacherId !== '') {
      params.push(Number(filters.teacherId));
      conditions.push(`teacher_id = $${params.length}`);
    }
    if (filters.className) {
      params.push(String(filters.className).trim());
      conditions.push(`class_name = $${params.length}`);
    }
    if (filters.subjectName) {
      params.push(String(filters.subjectName).trim());
      conditions.push(`subject_name = $${params.length}`);
    }
    if (filters.semester) {
      params.push(String(filters.semester).trim());
      conditions.push(`semester = $${params.length}`);
    }
    if (filters.schoolYear) {
      params.push(String(filters.schoolYear).trim());
      conditions.push(`school_year = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await query(
      `SELECT id, teacher_id, teacher_name, class_name, subject_name, semester, school_year, created_at, updated_at
       FROM teaching_assignments
       ${where}
       ORDER BY class_name ASC, subject_name ASC, id DESC`,
      params
    );

    if (res && res.rows) return res.rows;

    // Fallback bộ nhớ khi CSDL chưa kết nối
    return memAssignments.filter((item) => {
      if (filters.teacherId != null && filters.teacherId !== '' && Number(item.teacher_id) !== Number(filters.teacherId)) return false;
      if (filters.className && norm(item.class_name) !== norm(filters.className)) return false;
      if (filters.subjectName && norm(item.subject_name) !== norm(filters.subjectName)) return false;
      if (filters.semester && norm(item.semester) !== norm(filters.semester)) return false;
      if (filters.schoolYear && norm(item.school_year) !== norm(filters.schoolYear)) return false;
      return true;
    });
  }

  /**
   * Lấy danh sách phân công giảng dạy của một giáo viên cụ thể.
   * @async
   * @param {number|string} teacherId - ID người dùng giáo viên
   * @param {Object} [filters={}] - Lọc theo học kỳ / năm học
   * @returns {Promise<Array<Object>>}
   */
  async findByTeacher(teacherId, filters = {}) {
    if (teacherId == null || teacherId === '') return [];
    return this.findAll({ ...filters, teacherId });
  }

  /**
   * Tìm một bản ghi phân công giảng dạy theo khóa chính ID.
   * @async
   * @param {number|string} id - ID bản ghi
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    const res = await query(
      `SELECT id, teacher_id, teacher_name, class_name, subject_name, semester, school_year, created_at, updated_at
       FROM teaching_assignments
       WHERE id = $1`,
      [Number(id)]
    );
    if (res && res.rows) return res.rows[0] || null;
    return memAssignments.find((item) => Number(item.id) === Number(id)) || null;
  }

  /**
   * Thêm mới hoặc cập nhật phân công giảng dạy (mỗi lớp + môn + học kỳ + năm học có 1 GV phụ trách).
   * @async
   * @param {Object} data - Dữ liệu phân công
   * @param {number|string} data.teacherId - ID tài khoản giáo viên
   * @param {string} data.teacherName - Họ tên giáo viên
   * @param {string} data.className - Tên lớp
   * @param {string} data.subjectName - Tên môn học
   * @param {string} [data.semester='HK1'] - Học kỳ
   * @param {string} [data.schoolYear='2024-2025'] - Năm học
   * @returns {Promise<Object>} Bản ghi sau khi upsert
   */
  async upsert({ teacherId, teacherName, className, subjectName, semester = 'HK1', schoolYear = '2024-2025' }) {
    const res = await query(
      `INSERT INTO teaching_assignments (teacher_id, teacher_name, class_name, subject_name, semester, school_year, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (class_name, subject_name, semester, school_year)
       DO UPDATE SET
         teacher_id   = EXCLUDED.teacher_id,
         teacher_name = EXCLUDED.teacher_name,
         updated_at   = NOW()
       RETURNING id, teacher_id, teacher_name, class_name, subject_name, semester, school_year, created_at, updated_at`,
      [Number(teacherId), teacherName, className, subjectName, semester, schoolYear]
    );

    if (res && res.rows && res.rows[0]) return res.rows[0];

    // Fallback in-memory upsert
    const idx = memAssignments.findIndex(
      (item) =>
        norm(item.class_name) === norm(className) &&
        norm(item.subject_name) === norm(subjectName) &&
        norm(item.semester) === norm(semester) &&
        norm(item.school_year) === norm(schoolYear)
    );
    const now = new Date().toISOString();
    const row = {
      id: idx >= 0 ? memAssignments[idx].id : memAssignments.length + 1,
      teacher_id: Number(teacherId),
      teacher_name: teacherName,
      class_name: className,
      subject_name: subjectName,
      semester,
      school_year: schoolYear,
      created_at: idx >= 0 ? memAssignments[idx].created_at : now,
      updated_at: now,
    };
    if (idx >= 0) memAssignments[idx] = row;
    else memAssignments.push(row);
    return row;
  }

  /**
   * Xóa một bản ghi phân công giảng dạy theo ID.
   * @async
   * @param {number|string} id - ID bản ghi cần xóa
   * @returns {Promise<number>} Số dòng đã xóa (0 hoặc 1)
   */
  async deleteById(id) {
    const res = await query(
      `DELETE FROM teaching_assignments WHERE id = $1`,
      [Number(id)]
    );
    if (res) return res.rowCount || 0;

    const idx = memAssignments.findIndex((item) => Number(item.id) === Number(id));
    if (idx >= 0) {
      memAssignments.splice(idx, 1);
      return 1;
    }
    return 0;
  }
}

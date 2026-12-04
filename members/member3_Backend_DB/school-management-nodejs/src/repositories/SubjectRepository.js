/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/SubjectRepository.js
 * Vai trò: Kho Dữ Liệu Danh Mục Môn Học (Subject Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class & bổ sung In-Memory Fallback)
 * Mô tả:
 *   - Thực thi truy vấn SQL tham số hóa ($1, $2, $3) trên bảng subjects.
 * ==============================================================================
 */

import { querySafe as query } from '../config/db.js';

// Dữ liệu môn học dự phòng khi chưa kết nối PostgreSQL
const memSubjects = [
  { id: 1, code: 'TOAN', name: 'Toán', credits: 4 },
  { id: 2, code: 'VAN', name: 'Ngữ văn', credits: 4 },
  { id: 3, code: 'ANH', name: 'Tiếng Anh', credits: 3 }
];

/**
 * Lớp SubjectRepository - Quản lý danh mục môn học
 */
export class SubjectRepository {
  /**
   * Lấy toàn bộ danh sách môn học sắp xếp theo mã môn
   * @async
   * @returns {Promise<Array<Object>>}
   */
  async findAll() {
    const res = await query('SELECT * FROM subjects ORDER BY code ASC');
    if (res && res.rows) return res.rows;
    return memSubjects;
  }

  /**
   * Thêm mới một môn học vào cơ sở dữ liệu
   * @async
   * @param {{ code: string, name: string, credits?: number }} s - Thông tin môn học
   * @returns {Promise<Object>}
   */
  async create(s) {
    const res = await query(
      'INSERT INTO subjects (code, name, credits) VALUES ($1, $2, $3) RETURNING *',
      [s.code, s.name, s.credits || 1]
    );
    if (res && res.rows && res.rows[0]) return res.rows[0];
    const created = { id: memSubjects.length + 1, code: s.code, name: s.name, credits: s.credits || 1 };
    memSubjects.push(created);
    return created;
  }

  /**
   * Cập nhật thông tin môn học theo ID hoặc mã môn (PBI-44)
   * @async
   * @param {number|string} id - ID số nguyên hoặc mã môn (code)
   * @param {{ code?: string, name?: string, credits?: number }} s - Dữ liệu cập nhật
   * @returns {Promise<Object|null>}
   */
  async update(id, s) {
    const isNumeric = /^\d+$/.test(String(id));
    const whereCol = isNumeric ? 'id' : 'code';
    const res = await query(
      `UPDATE subjects
       SET code = COALESCE($1, code),
           name = COALESCE($2, name),
           credits = COALESCE($3, credits)
       WHERE ${whereCol} = $4 RETURNING *`,
      [s.code || null, s.name || null, s.credits ? Number(s.credits) : null, id]
    );
    if (res && res.rows) return res.rows[0] ?? null;

    const idx = isNumeric
      ? memSubjects.findIndex(item => item.id === parseInt(id, 10))
      : memSubjects.findIndex(item => item.code === id);
    if (idx === -1) return null;
    memSubjects[idx] = {
      ...memSubjects[idx],
      code: s.code || memSubjects[idx].code,
      name: s.name || memSubjects[idx].name,
      credits: s.credits ? Number(s.credits) : memSubjects[idx].credits,
    };
    return memSubjects[idx];
  }

  /**
   * Xóa môn học theo ID hoặc mã môn (PBI-44)
   * @async
   * @param {number|string} id - ID số nguyên hoặc mã môn (code)
   * @returns {Promise<Object|null>}
   */
  async deleteById(id) {
    const isNumeric = /^\d+$/.test(String(id));
    const whereCol = isNumeric ? 'id' : 'code';
    const res = await query(
      `DELETE FROM subjects WHERE ${whereCol} = $1 RETURNING *`,
      [id]
    );
    if (res && res.rows) return res.rows[0] ?? null;

    const idx = isNumeric
      ? memSubjects.findIndex(item => item.id === parseInt(id, 10))
      : memSubjects.findIndex(item => item.code === id);
    if (idx === -1) return null;
    const [removed] = memSubjects.splice(idx, 1);
    return removed;
  }
}

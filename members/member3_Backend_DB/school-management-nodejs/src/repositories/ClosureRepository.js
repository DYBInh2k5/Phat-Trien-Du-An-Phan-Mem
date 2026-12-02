/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/ClosureRepository.js
 * Vai trò: Kho Dữ Liệu Chốt & Khóa Sổ Điểm Học Kỳ (GradeBook Closure Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class)
 * Mô tả:
 *   - Chỉ chứa truy vấn SQL tham số hóa ($1, $2, ...) trên bảng grade_book_closures.
 * ==============================================================================
 */

import { querySafe as query, query as queryStrict } from '../config/db.js';

/**
 * Lớp ClosureRepository - Quản lý tiến độ chốt sổ điểm theo lớp và học kỳ
 */
export class ClosureRepository {
  /**
   * Thêm mới hoặc cập nhật bản ghi chốt sổ điểm của lớp sang trạng thái 'submitted'
   * @async
   * @param {{ classId: string, className: string, gvcnName: string|null, semester: string, schoolYear: string }} params
   * @returns {Promise<Object>}
   */
  async upsert({ classId, className, gvcnName, semester, schoolYear }) {
    const res = await queryStrict(
      `INSERT INTO grade_book_closures
         (class_id, class_name, gvcn_name, semester, school_year, status, submitted_at)
       VALUES ($1, $2, $3, $4, $5, 'submitted', NOW())
       ON CONFLICT (class_id, semester, school_year)
       DO UPDATE SET
         status       = 'submitted',
         submitted_at = NOW(),
         gvcn_name    = EXCLUDED.gvcn_name
       RETURNING *`,
      [classId, className, gvcnName, semester, schoolYear]
    );
    return res.rows[0];
  }

  /**
   * Tìm bản ghi chốt sổ điểm theo khóa (class_id, semester, school_year)
   * @async
   * @param {string} classId - Mã/Tên lớp học
   * @param {string} semester - Học kỳ ('HK1' | 'HK2')
   * @param {string} schoolYear - Năm học
   * @returns {Promise<Object|null>}
   */
  async findByKey(classId, semester, schoolYear) {
    const res = await query(
      `SELECT * FROM grade_book_closures
       WHERE class_id = $1 AND semester = $2 AND school_year = $3`,
      [classId, semester, schoolYear]
    );
    if (res && res.rows) return res.rows[0] ?? null;
    return null;
  }

  /**
   * Cập nhật trạng thái bản ghi chốt sổ (tự động ghi nhận approved_at khi duyệt)
   * @async
   * @param {string} classId - Mã/Tên lớp học
   * @param {string} semester - Học kỳ
   * @param {string} schoolYear - Năm học
   * @param {string} status - Trạng thái mới ('submitted' | 'approved' | 'locked' | 'rejected')
   * @returns {Promise<Object|null>}
   */
  async updateStatus(classId, semester, schoolYear, status) {
    const res = await queryStrict(
      `UPDATE grade_book_closures
       SET status      = $4::VARCHAR,
           approved_at = CASE WHEN $4::VARCHAR = 'approved' THEN NOW() ELSE approved_at END
       WHERE class_id   = $1
         AND semester   = $2
         AND school_year = $3
       RETURNING *`,
      [classId, semester, schoolYear, status]
    );
    return res.rows[0] ?? null;
  }
}

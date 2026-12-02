/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/ParentStudentRepository.js
 * Vai trò: Kho Dữ Liệu Quan Hệ Phụ Huynh - Học Sinh (Parent-Student Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class & bổ sung tra cứu học sinh cho PH)
 * Mô tả:
 *   - Chỉ chứa các câu truy vấn SQL tham số hóa ($1, $2) trên bảng parent_students và students.
 *   - Phục vụ phân quyền phạm vi dữ liệu Phụ huynh cho Sổ liên lạc, Học phí, Sổ điểm, Đơn nghỉ phép.
 * ==============================================================================
 */

import { querySafe as query } from '../config/db.js';

/**
 * Lớp ParentStudentRepository - Quản lý liên kết giữa tài khoản Phụ huynh và Học sinh
 */
export class ParentStudentRepository {
  /**
   * Lấy danh sách con em của phụ huynh theo parent_user_id, kèm thông tin lớp và GVCN.
   * @async
   * @param {number} parentUserId - Khóa chính tài khoản phụ huynh (users.id)
   * @returns {Promise<Array<{ studentCode: string, studentName: string, className: string, gvcnName: string, homeroomTeacherId: number|null, relationship: string }>>}
   */
  async findStudentsByParentUserId(parentUserId) {
    const res = await query(
      `SELECT 
        ps.id AS relation_id,
        ps.relationship,
        s.student_code,
        s.full_name AS student_name,
        s.class_name,
        sc.gvcn_name,
        sc.homeroom_teacher_id
       FROM parent_students ps
       JOIN students s ON ps.student_code = s.student_code
       LEFT JOIN school_classes sc ON s.class_name = sc.class_name
       WHERE ps.parent_user_id = $1
       ORDER BY s.student_code ASC`,
      [parentUserId]
    );

    if (res && res.rows && res.rows.length > 0) {
      return res.rows.map((r) => ({
        studentCode:       r.student_code,
        studentName:       r.student_name,
        className:         r.class_name,
        gvcnName:          r.gvcn_name,
        homeroomTeacherId: r.homeroom_teacher_id,
        relationship:      r.relationship || 'Phụ huynh',
      }));
    }

    // Fallback thông minh: nếu chưa có bản ghi parent_students nhưng user mang pattern username "ph.hs0001"
    const userRes = await query('SELECT username, full_name FROM users WHERE id = $1', [parentUserId]);
    const user = userRes?.rows?.[0];
    if (user) {
      const codeMatch = user.username.match(/ph\.([a-zA-Z0-9]+)/i);
      const studentCode = codeMatch ? codeMatch[1].toUpperCase() : null;

      const fallbackRes = await query(
        `SELECT 
          s.student_code,
          s.full_name AS student_name,
          s.class_name,
          sc.gvcn_name,
          sc.homeroom_teacher_id
         FROM students s
         LEFT JOIN school_classes sc ON s.class_name = sc.class_name
         WHERE ($1::varchar IS NOT NULL AND UPPER(s.student_code) = UPPER($1))
            OR s.parent_name = $2
         ORDER BY s.student_code ASC`,
        [studentCode, user.full_name]
      );

      if (fallbackRes && fallbackRes.rows && fallbackRes.rows.length > 0) {
        // Tự động đồng bộ vào parent_students cho các lần truy vấn kế tiếp
        for (const row of fallbackRes.rows) {
          await query(
            `INSERT INTO parent_students (parent_user_id, student_code, relationship)
             VALUES ($1, $2, 'Phụ huynh')
             ON CONFLICT (parent_user_id, student_code) DO NOTHING`,
            [parentUserId, row.student_code]
          );
        }

        return fallbackRes.rows.map((r) => ({
          studentCode:       r.student_code,
          studentName:       r.student_name,
          className:         r.class_name,
          gvcnName:          r.gvcn_name,
          homeroomTeacherId: r.homeroom_teacher_id,
          relationship:      'Phụ huynh',
        }));
      }
    }

    return [];
  }

  /**
   * Tra cứu hồ sơ học sinh đầu tiên được liên kết với tài khoản phụ huynh (phục vụ nộp đơn nghỉ phép, học phí, sổ điểm).
   * @async
   * @param {number} parentUserId - ID tài khoản phụ huynh
   * @returns {Promise<Object|null>} Bản ghi học sinh từ bảng students hoặc null
   */
  async findPrimaryStudentByParentUserId(parentUserId) {
    if (!parentUserId) return null;
    const res = await query(
      `SELECT s.*
       FROM students s
       JOIN parent_students ps ON ps.student_code = s.student_code
       WHERE ps.parent_user_id = $1
       ORDER BY s.student_code ASC
       LIMIT 1`,
      [parentUserId]
    );
    return res?.rows?.[0] ?? null;
  }

  /**
   * Tra cứu mã học sinh (student_code) đầu tiên liên kết với phụ huynh.
   * @async
   * @param {number} parentUserId - ID tài khoản phụ huynh
   * @returns {Promise<string|null>} Mã học sinh (ví dụ: 'HS001') hoặc null
   */
  async findPrimaryStudentCodeByParentUserId(parentUserId) {
    if (!parentUserId) return null;
    const res = await query(
      `SELECT ps.student_code
       FROM parent_students ps
       WHERE ps.parent_user_id = $1
       ORDER BY ps.student_code ASC
       LIMIT 1`,
      [parentUserId]
    );
    return res?.rows?.[0]?.student_code ?? null;
  }

  /**
   * Kiểm tra quyền: parentUserId có phải là phụ huynh của studentCode hay không.
   * @async
   * @param {number} parentUserId - ID tài khoản phụ huynh
   * @param {string} studentCode - Mã học sinh cần kiểm tra
   * @returns {Promise<boolean>}
   */
  async isParentOfStudent(parentUserId, studentCode) {
    if (!parentUserId || !studentCode) return false;

    const res = await query(
      `SELECT 1 FROM parent_students 
       WHERE parent_user_id = $1 AND UPPER(student_code) = UPPER($2)
       LIMIT 1`,
      [parentUserId, studentCode]
    );

    if (res && res.rows && res.rows.length > 0) {
      return true;
    }

    // Fallback kiểm tra qua danh sách con em
    const children = await this.findStudentsByParentUserId(parentUserId);
    return children.some((c) => c.studentCode.toUpperCase() === studentCode.toUpperCase());
  }

  /**
   * Tạo mới hoặc cập nhật mối quan hệ liên kết giữa phụ huynh và học sinh.
   * @async
   * @param {number} parentUserId - ID tài khoản phụ huynh
   * @param {string} studentCode - Mã học sinh
   * @param {string} [relationship='Phụ huynh'] - Quan hệ (Cha/Mẹ/Người giám hộ/Phụ huynh)
   * @returns {Promise<Object|null>}
   */
  async createLink(parentUserId, studentCode, relationship = 'Phụ huynh') {
    const res = await query(
      `INSERT INTO parent_students (parent_user_id, student_code, relationship)
       VALUES ($1, $2, $3)
       ON CONFLICT (parent_user_id, student_code) DO UPDATE
       SET relationship = EXCLUDED.relationship
       RETURNING *`,
      [parentUserId, studentCode, relationship]
    );
    return res?.rows?.[0] ?? null;
  }
}

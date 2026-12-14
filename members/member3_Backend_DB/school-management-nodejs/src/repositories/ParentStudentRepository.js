/**
 * Nguồn quyền phụ huynh trên PostgreSQL public, tầng truy cập dữ liệu.
 * Tác giả: Nhóm HTQLLH / Codex, cập nhật 12/12/2026.
 */
import { query } from '../config/db.js';

const accessible = `FROM parent_students ps
  JOIN users u ON u.id = ps.parent_user_id AND u.role = 'PH' AND u.is_active
  JOIN students s ON s.student_code = ps.student_code AND s.deleted_at IS NULL
  WHERE ps.parent_user_id = $1 AND ps.deleted_at IS NULL AND ps.can_view_records`;

/** Kho đọc liên kết cấp quyền; luôn truy vấn PostgreSQL để thu hồi có hiệu lực ngay. */
export class ParentStudentRepository {
  /**
   * Đọc tất cả học sinh được xem theo ID tài khoản đã xác thực.
   * @param {number} parentUserId - ID phụ huynh.
   * @returns {Promise<Array<Object>>} Học sinh, lớp, GVCN và quan hệ.
   * @throws {Error} Khi PostgreSQL không khả dụng.
   */
  async findStudentsByParentUserId(parentUserId) {
    const { rows } = await query(
      `SELECT s.student_code AS "studentCode", s.full_name AS "studentName",
        s.class_name AS "className", ps.relationship, sc.gvcn_name AS "gvcnName",
        sc.homeroom_teacher_id AS "homeroomTeacherId"
       ${accessible.replace('WHERE ps.parent_user_id', 'LEFT JOIN school_classes sc ON sc.class_name = s.class_name WHERE ps.parent_user_id')}
       ORDER BY s.student_code`, [parentUserId],
    );
    return rows;
  }

  /**
   * Lấy hồ sơ mặc định hợp lệ hoặc hồ sơ đã chỉ định.
   * @param {number} parentUserId - ID phụ huynh.
   * @param {string|null} [code] - Mã học sinh đã chọn.
   * @returns {Promise<Object|null>} Hồ sơ học sinh hoặc null.
   */
  async findPrimaryStudentByParentUserId(parentUserId, code = null) {
    const { rows } = await query(
      `SELECT s.* ${accessible} AND ($2::text IS NULL OR s.student_code = $2)
       ORDER BY s.student_code LIMIT 1`, [parentUserId, code],
    );
    return rows[0] ?? null;
  }

  /**
   * Lấy mã học sinh đã xác minh quyền.
   * @param {number} parentUserId - ID phụ huynh.
   * @param {string|null} [code] - Mã học sinh đã chọn.
   * @returns {Promise<string|null>} Mã hợp lệ hoặc null.
   */
  async findPrimaryStudentCodeByParentUserId(parentUserId, code = null) {
    return (await this.findPrimaryStudentByParentUserId(parentUserId, code))?.student_code ?? null;
  }

  /**
   * Kiểm tra quyền xem hồ sơ theo liên kết hiện hành.
   * @param {number} parentUserId - ID phụ huynh.
   * @param {string} studentCode - Mã học sinh.
   * @returns {Promise<boolean>} Có quyền truy cập hay không.
   */
  async isParentOfStudent(parentUserId, studentCode) {
    return Boolean(studentCode && await this.findPrimaryStudentCodeByParentUserId(parentUserId, studentCode));
  }
}

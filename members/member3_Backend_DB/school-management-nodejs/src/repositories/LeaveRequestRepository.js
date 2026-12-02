/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/LeaveRequestRepository.js
 * Vai trò: Kho Dữ Liệu Đơn Xin Nghỉ Phép Học Sinh (LeaveRequest Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class & bổ sung In-Memory Fallback)
 * Mô tả:
 *   - Thực thi truy vấn SQL tham số hóa ($1, $2, ...) trên bảng leave_requests.
 *   - Đảm bảo an toàn khi mất kết nối PostgreSQL với mảng memLeaveRequests dự phòng.
 * ==============================================================================
 */

import { querySafe as query } from '../config/db.js';

// Mảng lưu trữ dự phòng trong bộ nhớ khi DB offline
const memLeaveRequests = [];

/**
 * Lớp LeaveRequestRepository - Quản lý dữ liệu đơn xin nghỉ học
 */
export class LeaveRequestRepository {
  /**
   * Lấy toàn bộ đơn xin nghỉ phép sắp xếp mới nhất trước
   * @async
   * @returns {Promise<Array<Object>>}
   */
  async findAll() {
    const res = await query('SELECT * FROM leave_requests ORDER BY id DESC');
    if (res && res.rows) return res.rows;
    return memLeaveRequests;
  }

  /**
   * Tìm đơn xin nghỉ theo ID
   * @async
   * @param {number|string} id - ID đơn xin nghỉ
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    const res = await query('SELECT * FROM leave_requests WHERE id = $1', [id]);
    if (res && res.rows) return res.rows[0] || null;
    return memLeaveRequests.find((r) => String(r.id) === String(id)) || null;
  }

  /**
   * Lấy danh sách đơn xin nghỉ theo mã học sinh
   * @async
   * @param {string} studentCode - Mã học sinh (ví dụ: 'HS001')
   * @returns {Promise<Array<Object>>}
   */
  async findByStudentCode(studentCode) {
    const res = await query('SELECT * FROM leave_requests WHERE student_code = $1 ORDER BY id DESC', [studentCode]);
    if (res && res.rows) return res.rows;
    return memLeaveRequests.filter((r) => r.student_code === studentCode);
  }

  /**
   * Lấy danh sách đơn xin nghỉ theo tên lớp
   * @async
   * @param {string} className - Tên lớp (ví dụ: '10A1')
   * @returns {Promise<Array<Object>>}
   */
  async findByClassName(className) {
    const res = await query('SELECT * FROM leave_requests WHERE class_name = $1 ORDER BY id DESC', [className]);
    if (res && res.rows) return res.rows;
    return memLeaveRequests.filter((r) => r.class_name === className);
  }

  /**
   * Tạo mới một đơn xin nghỉ phép
   * @async
   * @param {Object} lr - Thông tin đơn xin nghỉ phép
   * @returns {Promise<Object>}
   */
  async create(lr) {
    const res = await query(
      `INSERT INTO leave_requests (student_id, student_code, student_name, class_name, from_date, to_date, reason, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [lr.studentId ?? null, lr.studentCode, lr.studentName, lr.className, lr.fromDate, lr.toDate, lr.reason, lr.status || 'PENDING']
    );
    if (res && res.rows && res.rows[0]) return res.rows[0];
    const created = {
      id: memLeaveRequests.length + 1,
      student_id: lr.studentId ?? null,
      student_code: lr.studentCode,
      student_name: lr.studentName,
      class_name: lr.className,
      from_date: lr.fromDate,
      to_date: lr.toDate,
      reason: lr.reason,
      status: lr.status || 'PENDING',
      created_at: new Date().toISOString()
    };
    memLeaveRequests.unshift(created);
    return created;
  }

  /**
   * Cập nhật trạng thái phê duyệt/từ chối đơn xin nghỉ phép
   * @async
   * @param {number|string} id - ID đơn xin nghỉ
   * @param {'APPROVED'|'REJECTED'|'PENDING'} status - Trạng thái mới
   * @returns {Promise<Object|null>}
   */
  async updateStatus(id, status) {
    const res = await query('UPDATE leave_requests SET status = $1 WHERE id = $2 RETURNING *', [status, id]);
    if (res && res.rows) return res.rows[0] || null;
    const item = memLeaveRequests.find((r) => String(r.id) === String(id));
    if (item) {
      item.status = status;
      return item;
    }
    return null;
  }
}

/** Tầng truy cập dữ liệu PostgreSQL. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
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

import { query, querySafe, withTransaction } from '../config/db.js';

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
    const res = await querySafe('SELECT * FROM leave_requests ORDER BY id DESC');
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
    const res = await querySafe('SELECT * FROM leave_requests WHERE id = $1', [id]);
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
    const res = await querySafe('SELECT * FROM leave_requests WHERE student_code = $1 ORDER BY id DESC', [studentCode]);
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
    const res = await querySafe('SELECT * FROM leave_requests WHERE class_name = $1 ORDER BY id DESC', [className]);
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
      `INSERT INTO leave_requests (student_id, student_code, student_name, class_name, from_date, to_date, reason, status, attachment_url)
       VALUES ($1, $2, $3, $4, ($5::date)::text, ($6::date)::text, $7, $8, $9) RETURNING *`,
      [lr.studentId ?? null, lr.studentCode, lr.studentName, lr.className, lr.fromDate, lr.toDate, lr.reason,
        lr.status || 'PENDING', lr.attachmentUrl ?? null]
    );
    return res.rows[0];
  }

  /**
   * Cập nhật trạng thái phê duyệt/từ chối đơn xin nghỉ phép
   * @async
   * @param {number|string} id - ID đơn xin nghỉ
   * @param {'APPROVED'|'REJECTED'} status - Trạng thái mới.
   * @param {Object} review - Tài khoản và ghi chú người duyệt.
   * @returns {Promise<Object|null>}
   * @throws {Error} Nếu đơn đã chốt ở trạng thái khác.
   */
  async updateStatus(id, status, { username, reviewNote }) {
    return withTransaction(async (db) => {
      // Khóa đơn trước khi đồng bộ điểm danh. Gửi lại cùng quyết định trả về kết quả cũ.
      const { rows: [original] } = await db.query('SELECT * FROM leave_requests WHERE id=$1 FOR UPDATE', [id]);
      if (!original) return null;
      if (original.status === status) return original;
      if (original.status !== 'PENDING') throw Object.assign(new Error('Đơn đã được xử lý.'), { statusCode: 409 });
      const { rows: [request] } = await db.query(
        `UPDATE leave_requests SET status=$2, approved_by=$3, reviewed_at=now(), review_note=$4
         WHERE id=$1 RETURNING *`, [id, status, username, reviewNote],
      );
      if (status === 'APPROVED') {
        // Cập nhật các tiết đã vắng và bổ sung bản ghi đầu giờ cho ngày học còn thiếu.
        const params = [request.student_code, request.class_name, request.from_date, request.to_date];
        await db.query(`UPDATE attendances SET status='EXCUSED', late_minutes=0
          WHERE student_code=$1 AND class_name=$2 AND att_date BETWEEN $3 AND $4
            AND status IN ('ABSENT','UNEXCUSED','ABSENT_NO_PERMISSION','ABSENT_UNEXCUSED','ABSENT_PERMISSION','ABSENT_EXCUSED')`, params);
        await db.query(`INSERT INTO attendances
          (student_code, class_name, att_date, student_id, student_name, period, status, recorded_by)
          SELECT $1,$2,day::date::text,$5,$6,0,'EXCUSED',$7
          FROM generate_series($3::date,$4::date,interval '1 day') AS day
          WHERE extract(isodow FROM day) BETWEEN 1 AND 5
          ON CONFLICT (student_code,class_name,att_date,period) DO NOTHING`,
        [...params, request.student_id, request.student_name, username]);
      }
      return request;
    });
  }
}

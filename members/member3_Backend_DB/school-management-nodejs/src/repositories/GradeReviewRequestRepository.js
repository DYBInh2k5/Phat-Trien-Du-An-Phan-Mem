/** Kho phúc khảo dùng kỳ hiện hành khi tạo đơn thiếu thông tin kỳ.
 * Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/GradeReviewRequestRepository.js
 * Vai trò: Kho Dữ Liệu Đơn Phúc Khảo Điểm (Grade Review Request Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày tạo: 08/12/2026 (KAN-163 / PBI-46: Chuyển đơn phúc khảo từ RAM sang PostgreSQL)
 * Mô tả:
 *   - Thực thi truy vấn SQL tham số hóa ($1, $2, ...) trên bảng grade_review_requests.
 *   - Tích hợp In-Memory Fallback khi hệ thống chạy offline chưa kết nối PostgreSQL.
 * ==============================================================================
 */

import { resolveAcademicTerm } from '../utils/academicTerm.js';
import { querySafe as query } from '../config/db.js';

// Kho lưu trữ dự phòng trong bộ nhớ khi CSDL PostgreSQL chưa sẵn sàng
const memReviewRequests = [];

/**
 * Chuẩn hóa bản ghi từ snake_case (PostgreSQL) sang camelCase thống nhất cho tầng Service/UI
 * @param {Object} row - Bản ghi thô từ bảng grade_review_requests
 * @returns {Object} Bản ghi đã chuẩn hóa
 */
function mapReviewRow(row) {
  if (!row) return null;
  return {
    id:           row.id,
    studentCode:  row.student_code  ?? row.studentCode,
    subjectName:  row.subject_name  ?? row.subjectName,
    semester:     row.semester      || null,
    schoolYear:   row.school_year   ?? row.schoolYear ?? null,
    reason:       row.reason        ?? '',
    currentScore: row.current_score != null ? parseFloat(row.current_score) : (row.currentScore ?? null),
    status:       row.status        || 'PENDING',
    reviewerNote: row.reviewer_note ?? row.reviewerNote ?? null,
    reviewedBy:   row.reviewed_by   ?? row.reviewedBy   ?? null,
    reviewedAt:   row.reviewed_at   ?? row.reviewedAt   ?? null,
    createdAt:    row.created_at    ?? row.createdAt    ?? null,
    requestType:  'GRADE_REVIEW',
  };
}

/**
 * Lớp GradeReviewRequestRepository - Quản lý lưu trữ và truy xuất đơn phúc khảo điểm
 */
export class GradeReviewRequestRepository {
  /**
   * Tạo mới một đơn phúc khảo điểm trong bảng grade_review_requests
   * @async
   * @param {{ studentCode: string, subjectName: string, semester?: string, schoolYear?: string, reason?: string, currentScore?: number|null }} data
   * @returns {Promise<Object>} Bản ghi đơn phúc khảo vừa tạo
   */
  async create({ studentCode, subjectName, semester, schoolYear, reason = '', currentScore = null }) {
    ({ semester, schoolYear } = await resolveAcademicTerm({ semester, schoolYear }));
    // Câu truy vấn SQL tham số hóa ($1..$6) thêm đơn phúc khảo mới với trạng thái mặc định PENDING
    const sql = `INSERT INTO grade_review_requests (student_code, subject_name, semester, school_year, reason, current_score, status)
                 VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')
                 RETURNING *`;
    const params = [studentCode, subjectName, semester, schoolYear, reason, currentScore];

    const res = await query(sql, params);
    if (res && res.rows && res.rows[0]) {
      return mapReviewRow(res.rows[0]);
    }

    // Lưu vào In-Memory Fallback khi DB offline
    const nextId = memReviewRequests.length > 0
      ? Math.max(...memReviewRequests.map((r) => Number(r.id) || 0)) + 1
      : 1;
    const record = {
      id:           nextId,
      student_code: studentCode,
      subject_name: subjectName,
      semester,
      school_year:  schoolYear,
      reason,
      current_score: currentScore,
      status:       'PENDING',
      reviewer_note: null,
      reviewed_by:  null,
      reviewed_at:  null,
      created_at:   new Date().toISOString(),
    };
    memReviewRequests.unshift(record);
    return mapReviewRow(record);
  }

  /**
   * Lấy danh sách đơn phúc khảo theo bộ lọc tùy chọn (subjectName, status, studentCode)
   * @async
   * @param {{ subjectName?: string, status?: string, studentCode?: string }} [filter={}]
   * @returns {Promise<Array<Object>>}
   */
  async findAll({ subjectName, status, studentCode } = {}) {
    const conditions = [];
    const params = [];

    if (subjectName) {
      params.push(subjectName);
      conditions.push(`subject_name = $${params.length}`);
    }
    if (status) {
      params.push(String(status).toUpperCase());
      conditions.push(`status = $${params.length}`);
    }
    if (studentCode) {
      params.push(studentCode);
      conditions.push(`student_code = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `SELECT * FROM grade_review_requests ${whereClause} ORDER BY created_at DESC, id DESC`;

    const res = await query(sql, params);
    if (res && res.rows) {
      return res.rows.map(mapReviewRow);
    }

    // Lọc trên In-Memory Fallback khi DB offline
    return memReviewRequests
      .filter((r) => {
        if (subjectName && r.subject_name !== subjectName) return false;
        if (status && r.status !== String(status).toUpperCase()) return false;
        if (studentCode && r.student_code !== studentCode) return false;
        return true;
      })
      .map(mapReviewRow);
  }

  /**
   * Tìm một đơn phúc khảo theo khóa chính ID
   * @async
   * @param {number|string} id - ID đơn phúc khảo
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    const res = await query('SELECT * FROM grade_review_requests WHERE id = $1', [id]);
    if (res && res.rows && res.rows[0]) {
      return mapReviewRow(res.rows[0]);
    }
    const found = memReviewRequests.find((r) => String(r.id) === String(id));
    return mapReviewRow(found);
  }

  /**
   * Cập nhật trạng thái duyệt hoặc từ chối đơn phúc khảo (APPROVED / REJECTED)
   * @async
   * @param {number|string} id - ID đơn phúc khảo
   * @param {{ status: 'APPROVED'|'REJECTED', reviewerNote?: string|null, reviewedBy?: string|null }} payload
   * @returns {Promise<Object|null>} Bản ghi sau khi cập nhật hoặc null nếu không tồn tại
   */
  async updateReviewStatus(id, { status, reviewerNote = null, reviewedBy = null }) {
    // Câu truy vấn SQL tham số hóa ($1..$4) cập nhật kết quả duyệt đơn phúc khảo
    const sql = `UPDATE grade_review_requests
                 SET status = $1,
                     reviewer_note = $2,
                     reviewed_by = $3,
                     reviewed_at = NOW()
                 WHERE id = $4
                 RETURNING *`;
    const params = [status, reviewerNote, reviewedBy, id];

    const res = await query(sql, params);
    if (res && res.rows && res.rows[0]) {
      return mapReviewRow(res.rows[0]);
    }

    // Cập nhật trên In-Memory Fallback khi DB offline
    const found = memReviewRequests.find((r) => String(r.id) === String(id));
    if (!found) return null;
    found.status = status;
    found.reviewer_note = reviewerNote;
    found.reviewed_by = reviewedBy;
    found.reviewed_at = new Date().toISOString();
    return mapReviewRow(found);
  }
}

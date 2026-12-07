/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/entities/Subject.js
 * Vai trò: Thực Thể Nghiệp Vụ Môn Học (Subject Domain Entity)
 * Kiến trúc: Clean Architecture - Tầng Lõi Trung Tâm (Enterprise / Domain Entities)
 * Cập nhật: 07/12/2026 (KAN-150 / PBI-33: Bổ sung evaluationMode SCORE / COMMENT)
 * ==============================================================================
 */

/**
 * Lớp Subject - Thực thể miền đại diện cho môn học trong chương trình THPT
 */
export class Subject {
  /**
   * Khởi tạo thực thể môn học
   * @param {Object} [data={}] - Dữ liệu môn học
   * @param {number|string} [data.id] - ID môn học
   * @param {string} [data.code] - Mã môn học (VD: TOAN, GDTC)
   * @param {string} [data.name] - Tên môn học
   * @param {number} [data.credits=1] - Số tín chỉ / hệ số
   * @param {'SCORE'|'COMMENT'} [data.evaluationMode='SCORE'] - Hình thức đánh giá (Điểm số hoặc Nhận xét Đ/CĐ)
   */
  constructor(data = {}) {
    this.id = data.id;
    this.code = data.code;
    this.name = data.name;
    this.credits = data.credits || 1;
    const rawMode = String(data.evaluationMode ?? data.evaluation_mode ?? 'SCORE').toUpperCase();
    this.evaluationMode = rawMode === 'COMMENT' ? 'COMMENT' : 'SCORE';
    this.evaluation_mode = this.evaluationMode;
  }

  /**
   * Kiểm tra môn học có đánh giá bằng nhận xét (Đ/CĐ) theo Thông tư 22 hay không
   * @returns {boolean} true nếu evaluationMode === 'COMMENT'
   */
  isCommentEvaluated() {
    return this.evaluationMode === 'COMMENT';
  }
}
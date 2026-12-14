/** Thực thể học phí giữ nguyên kỳ của khoản thu, kể cả bản ghi thiếu kỳ.
 * Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/entities/Tuition.js
 * Vai trò: Thực Thể Nghiệp Vụ Khoản Thu Học Phí (Tuition Domain Entity)
 * Kiến trúc: Clean Architecture - Tầng Lõi Trung Tâm (Enterprise / Domain Entities)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Bổ sung nghiệp vụ miền thuần túy cho Tuition)
 * Cập nhật 12/12/2026 (Codex): hạn đóng và trạng thái trễ thanh toán.
 * Mô tả:
 *   - Đại diện cho một khoản thu học phí của học sinh trong học kỳ.
 *   - Hoàn toàn độc lập, không import bất kỳ thư viện hay tầng hạ tầng nào (0 external imports).
 *   - Đóng gói các quy tắc nghiệp vụ cốt lõi: tính số nợ còn lại, kiểm tra hoàn tất đóng phí,
 *     ràng buộc quyền sở hữu hồ sơ học phí (PH/HS) và ghi nhận thanh toán mới.
 * ==============================================================================
 */

const schoolDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});

/**
 * Lấy ngày lịch tại Việt Nam, không phụ thuộc múi giờ máy chủ.
 * @param {Date} [now] - Thời điểm cần quy đổi.
 * @returns {string} Ngày YYYY-MM-DD.
 */
export function tuitionLocalDay(now = new Date()) {
  return schoolDate.format(now);
}

/**
 * Kiểm tra ngày hạn từ API theo định dạng ngày lịch.
 * @param {string|null|undefined} value - Ngày đóng hoặc trống nếu chưa áp dụng.
 * @returns {string|null} Hạn hợp lệ.
 * @throws {Error} Nếu ngày không tồn tại hoặc sai định dạng.
 */
export function validateTuitionDueDate(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value + 'T00:00:00Z');
    if (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value) return value;
  }
  throw new Error('Hạn đóng học phí phải là ngày hợp lệ (YYYY-MM-DD).');
}

/**
 * Lớp Tuition - Thực thể miền quản lý khoản thu học phí
 */
export class Tuition {
  /**
   * Khởi tạo thực thể học phí từ dữ liệu thô hoặc đối tượng miền
   * @param {Object} data - Dữ liệu khoản thu học phí
   */
  constructor(data = {}) {
    this.id = data.id;
    this.studentCode = data.studentCode ?? data.student_code ?? null;
    this.student_code = this.studentCode;

    // Ưu tiên họ tên chuẩn (full_name) kết nối từ bảng hồ sơ học sinh (students), fallback về student_name trên khoản thu
    const resolvedFullName = data.fullName ?? data.full_name ?? data.studentName ?? data.student_name ?? null;
    this.fullName = resolvedFullName;
    this.full_name = resolvedFullName;
    this.studentName = data.studentName ?? data.student_name ?? resolvedFullName;
    this.student_name = this.studentName;

    this.className = data.resolved_class_name ?? data.className ?? data.class_name ?? null;
    this.class_name = this.className;
    this.itemName = data.itemName ?? data.item_name ?? null;
    this.item_name = this.itemName;
    this.semester = data.semester || null;
    this.schoolYear = data.schoolYear || data.school_year || null;
    this.school_year = this.schoolYear;

    // Chuẩn hóa số tiền phải đóng và số tiền đã đóng (sử dụng ?? để bảo toàn giá trị 0)
    const rawDue = data.amountDue ?? data.amount_due ?? 0;
    const rawPaid = data.amountPaid ?? data.amount_paid ?? 0;
    this.amountDue = parseFloat(rawDue) || 0;
    this.amount_due = this.amountDue;
    this.amountPaid = parseFloat(rawPaid) || 0;
    this.amount_paid = this.amountPaid;

    const rawDeadline = data.dueDate ?? data.due_date;
    // Driver PostgreSQL có thể chuyển cột DATE thành ngày theo giờ địa phương.
    this.dueDate = rawDeadline instanceof Date && !Number.isNaN(rawDeadline.getTime())
      ? [rawDeadline.getFullYear(), String(rawDeadline.getMonth() + 1).padStart(2, '0'), String(rawDeadline.getDate()).padStart(2, '0')].join('-')
      : rawDeadline || null;
    this.due_date = this.dueDate;
    this.status = this.resolveStatus(data.status);
    this.receiptNo = data.receiptNo ?? data.receipt_no ?? null;
    this.receipt_no = this.receiptNo;
  }

  /**
   * Xác định trạng thái theo công nợ. Khoản còn thiếu chuyển trễ từ đầu ngày đến hạn.
   * @param {string} [legacyStatus] - Trạng thái cũ cho khoản chưa cấu hình hạn.
   * @param {string} [today] - Ngày tại Việt Nam.
   * @returns {'PAID'|'OVERDUE'|'PARTIAL'|'UNPAID'} Trạng thái hiện tại.
   */
  resolveStatus(legacyStatus, today = tuitionLocalDay()) {
    if (this.amountDue > 0 && this.amountPaid >= this.amountDue) return 'PAID';
    if (!this.dueDate && String(legacyStatus).toUpperCase() === 'PAID') return 'PAID';
    if (this.dueDate && this.dueDate <= today) return 'OVERDUE';
    return this.amountPaid > 0 ? 'PARTIAL' : 'UNPAID';
  }

  /**
   * Tính số tiền học phí còn nợ của khoản thu (amountDue - amountPaid)
   * @returns {number} Số tiền còn phải đóng (>= 0 hoặc <= 0 nếu đã đóng đủ/dư)
   */
  getRemainingAmount() {
    return this.amountDue - this.amountPaid;
  }

  /**
   * Kiểm tra khoản học phí đã được thanh toán đầy đủ hay chưa
   * @returns {boolean} true nếu trạng thái là PAID hoặc số tiền còn nợ <= 0
   */
  isPaid() {
    return String(this.status).toUpperCase() === 'PAID' || this.getRemainingAmount() <= 0;
  }

  /**
   * Kiểm tra quyền thực hiện thanh toán đối với vai trò Phụ huynh (PH) hoặc Học sinh (HS).
   * BGH / Kế toán không bị giới hạn bởi mã học sinh cá nhân.
   * @param {string} targetStudentCode - Mã học sinh của người đang yêu cầu thanh toán
   * @param {string} [role] - Vai trò của người dùng hiện tại
   * @throws {Error} Ném lỗi nếu PH/HS cố tình thanh toán cho hồ sơ của học sinh khác
   */
  assertCanPayForStudent(targetStudentCode, role) {
    if (['PH', 'HS'].includes(role) && this.studentCode !== targetStudentCode) {
      throw new Error('Bạn không có quyền thực hiện thanh toán cho học sinh khác.');
    }
  }

  /**
   * Ghi nhận khoản tiền vừa thanh toán vào khoản thu học phí, tự động chuyển trạng thái
   * (UNPAID / PARTIAL / PAID) và gắn mã biên lai điện tử.
   * @param {number|string} paymentAmount - Số tiền giao dịch vừa nhận được
   * @param {string} receiptNo - Mã biên lai điện tử duy nhất (ví dụ: BL-20261202-1234)
   * @returns {Tuition} Chính thực thể Tuition sau khi cập nhật
   */
  applyPayment(paymentAmount, receiptNo) {
    const added = parseFloat(paymentAmount) || 0;
    const newPaid = this.amountPaid + added;

    this.amountPaid = newPaid;
    this.amount_paid = newPaid;
    this.status = this.resolveStatus();
    if (receiptNo) {
      this.receiptNo = receiptNo;
      this.receipt_no = receiptNo;
    }
    return this;
  }
}

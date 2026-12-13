/** Dịch vụ học phí xác định kỳ khi tạo khoản thu và giữ kỳ gốc khi sửa.
 * Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/TuitionService.js
 * Vai trò: Tầng Nghiệp Vụ Quản Lý Học Phí & VietQR Động (Tuition Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, tích hợp thực thể miền Tuition)
 * Mô tả:
 *   - Điều phối vòng đời phiên thanh toán VietQR: OPEN -> PENDING -> PAID / EXPIRED / REJECTED.
 *   - Ủy quyền các quy tắc nghiệp vụ cốt lõi (số nợ còn lại, kiểm tra đã đóng, cộng tiền) cho thực thể Tuition.
 *   - Tuân thủ Dependency Rule: Không import cứng Repository, UnitOfWork, AuditLogger hay EmailService.
 * ==============================================================================
 */

import { resolveAcademicTerm } from '../utils/academicTerm.js';
import crypto from 'crypto';
// Cập nhật 12/12/2026 (Codex): xác thực hạn đóng và tính trạng thái từ công nợ.
import { Tuition, validateTuitionDueDate } from '../entities/Tuition.js';
import { buildVietQrData } from '../utils/vietQrHelper.js';

/**
 * Lớp TuitionService - Điều phối các ca sử dụng quản lý và thanh toán học phí
 */
export class TuitionService {
  /**
   * Khởi tạo TuitionService với toàn bộ phụ thuộc hạ tầng được tiêm qua Constructor DI
   * @param {Object} deps - Tập các phụ thuộc được tiêm từ Composition Root (server.js)
   * @param {Object} deps.tuitionRepo - Kho dữ liệu khoản thu học phí
   * @param {Object} deps.paymentRepo - Kho dữ liệu phiên giao dịch thanh toán
   * @param {Object} [deps.userRepo] - Kho dữ liệu người dùng (tra cứu email phụ huynh / hồ sơ HS)
   * @param {Object} [deps.studentRepo] - Kho dữ liệu học sinh
   * @param {Object} [deps.parentStudentRepo] - Kho dữ liệu liên kết Phụ huynh - Học sinh
   * @param {Function} deps.unitOfWorkFactory - Hàm tạo mới cá thể UnitOfWork cho mỗi giao dịch ACID
   * @param {Object} [deps.auditLogger] - Bộ ghi nhật ký kiểm toán hệ thống
   * @param {Object} [deps.emailGateway] - Cổng dịch vụ gửi email biên lai điện tử
   * @param {Function} [deps.qrBuilder=buildVietQrData] - Hàm sinh dữ liệu EMVCo VietQR
   */
  constructor({
    tuitionRepo,
    paymentRepo,
    userRepo = null,
    studentRepo = null,
    parentStudentRepo = null,
    unitOfWorkFactory,
    auditLogger = null,
    emailGateway = null,
    qrBuilder = buildVietQrData,
  }) {
    this.tuitionRepo = tuitionRepo;
    this.paymentRepo = paymentRepo;
    this.userRepo = userRepo;
    this.studentRepo = studentRepo;
    this.parentStudentRepo = parentStudentRepo;
    this.unitOfWorkFactory = unitOfWorkFactory;
    this.auditLogger = auditLogger;
    this.emailGateway = emailGateway;
    this.qrBuilder = qrBuilder;
  }

  /**
   * Hàm thuần túy tạo liên kết và ảnh QR cho chế độ Demo Sandbox (ký số HMAC-SHA256).
   * @param {string} orderCode - Mã đơn hàng học phí (ví dụ: HP176414...)
   * @returns {{ sandboxScanUrl: string, sandboxQrImageUrl: string }}
   */
  static buildSandboxScanData(orderCode) {
    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || 'htqllh-payment-webhook-secret-2026';
    const sig = crypto
      .createHmac('sha256', webhookSecret)
      .update(String(orderCode))
      .digest('hex')
      .slice(0, 32);

    const backendBaseUrl = (process.env.BACKEND_PUBLIC_URL || 'https://htqllh-backend.vercel.app').replace(/\/+$/, '');
    const sandboxScanUrl = `${backendBaseUrl}/api/tuition/sandbox-scan?orderCode=${encodeURIComponent(orderCode)}&sig=${sig}`;
    const sandboxQrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=10&data=${encodeURIComponent(sandboxScanUrl)}`;

    return { sandboxScanUrl, sandboxQrImageUrl };
  }

  /**
   * Phương thức cá thể ủy quyền sang hàm tĩnh buildSandboxScanData
   * @param {string} orderCode - Mã đơn hàng
   * @returns {{ sandboxScanUrl: string, sandboxQrImageUrl: string }}
   */
  buildSandboxScanData(orderCode) {
    return TuitionService.buildSandboxScanData(orderCode);
  }

  /**
   * Ánh xạ mã học sinh chuẩn xác từ thông tin người dùng đang đăng nhập (bảo vệ scope PH và HS).
   * @async
   * @param {Object|null} currentUser - Người dùng trích xuất từ JWT ({ id, username, role })
   * @param {string|undefined} fallbackCode - Mã học sinh truyền từ client (nếu có)
   * @returns {Promise<string|undefined>} Mã học sinh đã xác thực
   */
  async resolveStudentCodeForUser(currentUser, fallbackCode = undefined) {
    if (!currentUser) return fallbackCode;

    // Quyền phụ huynh chỉ đến từ quan hệ đã xác minh, kể cả khi không có mã mặc định.
    if (currentUser.role === 'PH') {
      return this.parentStudentRepo?.findPrimaryStudentCodeByParentUserId(
        currentUser.id, currentUser.authorizedStudentCode ?? fallbackCode ?? null,
      );
    }

    // Phạm vi Học sinh (HS): tra cứu họ tên từ bảng users sang bảng students
    if (currentUser.role === 'HS') {
      if (this.userRepo && this.studentRepo) {
        const userRow = await this.userRepo.findById(currentUser.id);
        const fullName = userRow?.full_name ?? null;
        if (fullName) {
          const studentRow = await this.studentRepo.findByFullNameInsensitive(fullName);
          if (studentRow?.student_code) return studentRow.student_code;
        }
      }
    }

    return fallbackCode;
  }

  /**
   * Lấy danh sách khoản thu học phí theo mã học sinh hoặc tên lớp (trả mảng thuần tương thích ngược)
   * @async
   * @param {{ className?: string, studentCode?: string }} filter
   * @returns {Promise<Array<Tuition>>}
   */
  async getTuitions({ className, studentCode }) {
    if (studentCode) {
      return await this.tuitionRepo.findByStudentCode(studentCode);
    }
    if (className) {
      return await this.tuitionRepo.findByClassName(className);
    }
    return await this.tuitionRepo.findAll();
  }

  /**
   * Tra hồ sơ khi BGH lập khoản thu, dùng chung cho biểu mẫu và thao tác lưu.
   * @param {string} code Mã học sinh.
   * @returns {Promise<object>} Họ tên và lớp trong hồ sơ đang hoạt động.
   * @throws {Error} Khi không tìm thấy học sinh.
   */
  async lookupTuitionStudent(code) {
    const studentCode = String(code ?? '').trim().toUpperCase();
    const student = await this.studentRepo.findByStudentCode(studentCode);
    if (!student) throw Object.assign(new Error('Không tìm thấy hồ sơ học sinh theo mã đã nhập.'), { statusCode: 404 });
    return { studentCode, studentName: student.full_name ?? student.fullName,
      className: student.class_name ?? student.className ?? null };
  }

  /**
   * Lấy danh sách khoản thu học phí có phân trang Server-side (page/limit) kết hợp tìm kiếm
   * trên toàn bộ CSDL theo họ tên học sinh (full_name) hoặc mã học sinh (student_code).
   * @async
   * @param {Object} [opts={}] - Tùy chọn phân trang và bộ lọc
   * @param {number} [opts.page=1] - Trang cần lấy (1-based)
   * @param {number} [opts.limit=20] - Số bản ghi mỗi trang (0 = lấy toàn bộ phục vụ Xuất Excel)
   * @param {string} [opts.search=''] - Từ khóa tìm kiếm họ tên hoặc mã học sinh
   * @param {string} [opts.className=''] - Tên lớp cần lọc
   * @param {string} [opts.status=''] - Trạng thái thanh toán ('paid' | 'unpaid' | 'partial')
   * @param {string} [opts.studentCode=''] - Mã học sinh giới hạn theo scope người dùng
   * @returns {Promise<Object>} Gói dữ liệu phân trang kèm summary KPI và danh sách lớp
   */
  async getTuitionsPaginated({ page = 1, limit = 20, search = '', className = '', status = '', studentCode = '' } = {}) {
    return await this.tuitionRepo.findPaginated({
      page,
      limit,
      search,
      className,
      status,
      studentCode,
    });
  }

  /**
   * Tạo mới một khoản thu học phí (dành cho BGH/Kế toán - PBI-43)
   * @async
   * @param {Object} payload - Dữ liệu khoản thu đầu vào
   * @param {string} payload.studentCode - Mã học sinh (bắt buộc)
   * @param {string} [payload.studentName] - Họ tên học sinh (tự tra cứu nếu bỏ trống)
   * @param {string} [payload.className] - Tên lớp (tự tra cứu nếu bỏ trống)
   * @param {string} [payload.itemName] - Tên khoản thu (VD: Học phí HK1)
   * @param {string} [payload.semester] - Học kỳ
   * @param {string} [payload.schoolYear] - Năm học
   * @param {number|string} payload.amountDue - Số tiền phải nộp (> 0)
   * @param {number|string} [payload.amountPaid=0] - Số tiền đã nộp ban đầu (>= 0)
   * @param {Object|null} [currentUser=null] - Tài khoản BGH thực hiện thao tác
   * @returns {Promise<Tuition>} Thực thể Tuition vừa được lưu
   * @throws {Error} Khi thiếu mã học sinh hoặc số tiền phải nộp không hợp lệ
   */
  async createTuition(payload = {}, currentUser = null) {
    const studentCode = String(payload.studentCode || payload.student_code || '').trim().toUpperCase();
    if (!studentCode) {
      throw new Error('Vui lòng nhập mã học sinh (studentCode).');
    }

    const amountDue = parseFloat(payload.amountDue ?? payload.amount_due ?? 0);
    if (!Number.isFinite(amountDue) || amountDue <= 0) {
      throw new Error('Số tiền phải nộp (amountDue) phải lớn hơn 0.');
    }

    const amountPaid = parseFloat(payload.amountPaid ?? payload.amount_paid ?? 0);
    if (!Number.isFinite(amountPaid) || amountPaid < 0) {
      throw new Error('Số tiền đã nộp (amountPaid) không hợp lệ.');
    }

    const { studentName, className } = await this.lookupTuitionStudent(studentCode);

    const dueDate = validateTuitionDueDate(payload.dueDate ?? payload.due_date);

    const entity = new Tuition({
      studentCode,
      studentName: studentName || studentCode,
      className,
      itemName: String(payload.itemName ?? payload.item_name ?? 'Học phí học kỳ').trim(),
      ...await resolveAcademicTerm(payload),
      amountDue,
      amountPaid,
      dueDate,
      receiptNo: payload.receiptNo ?? payload.receipt_no ?? null,
    });

    const created = await this.tuitionRepo.save(entity);

    if (this.auditLogger) {
      this.auditLogger.log(currentUser || { username: 'bgh', role: 'BGH' }, 'CREATE_TUITION', 'tuitions', String(created.id || studentCode), {
        studentCode,
        itemName: entity.itemName,
        amountDue,
        dueDate,
      });
    }

    return created;
  }

  /**
   * Cập nhật thông tin khoản thu học phí hiện có theo ID (dành cho BGH/Kế toán - PBI-43)
   * @async
   * @param {number|string} id - ID khoản thu cần chỉnh sửa
   * @param {Object} payload - Dữ liệu cập nhật
   * @param {Object|null} [currentUser=null] - Tài khoản BGH thực hiện thao tác
   * @returns {Promise<Tuition>} Thực thể Tuition sau khi cập nhật
   * @throws {Error} Khi không tìm thấy khoản thu hoặc dữ liệu số tiền không hợp lệ
   */
  async updateTuition(id, payload = {}, currentUser = null) {
    const existing = await this.tuitionRepo.findById(id);
    if (!existing) {
      const err = new Error(`Không tìm thấy khoản thu học phí có ID: ${id}`);
      err.statusCode = 404;
      throw err;
    }

    const studentCode = String(payload.studentCode ?? payload.student_code ?? existing.studentCode ?? '').trim().toUpperCase();
    if (!studentCode) {
      throw new Error('Mã học sinh không được để trống.');
    }

    const amountDue = payload.amountDue !== undefined || payload.amount_due !== undefined
      ? parseFloat(payload.amountDue ?? payload.amount_due)
      : existing.amountDue;
    if (!Number.isFinite(amountDue) || amountDue <= 0) {
      throw new Error('Số tiền phải nộp (amountDue) phải lớn hơn 0.');
    }

    const amountPaid = payload.amountPaid !== undefined || payload.amount_paid !== undefined
      ? parseFloat(payload.amountPaid ?? payload.amount_paid)
      : existing.amountPaid;
    if (!Number.isFinite(amountPaid) || amountPaid < 0) {
      throw new Error('Số tiền đã nộp (amountPaid) không hợp lệ.');
    }

    const rawDeadline = Object.hasOwn(payload, 'dueDate') ? payload.dueDate
      : Object.hasOwn(payload, 'due_date') ? payload.due_date : existing.dueDate ?? existing.due_date;
    const dueDate = validateTuitionDueDate(rawDeadline);
    const { status } = new Tuition({ amountDue, amountPaid, dueDate });

    // Khi chuyển khoản thu sang mã khác, lấy lại thông tin từ hồ sơ tương ứng.
    const profile = studentCode !== existing.studentCode ? await this.lookupTuitionStudent(studentCode) : null;
    const updated = await this.tuitionRepo.updateDetails(id, {
      studentCode,
      studentName: profile ? profile.studentName : payload.studentName ?? payload.student_name ?? existing.studentName,
      className: profile ? profile.className : payload.className ?? payload.class_name ?? existing.className,
      // Khi sửa khoản thu cũ, ưu tiên kỳ đã lưu trên khoản thu.
      ...await resolveAcademicTerm({
        semester: payload.semester ?? existing.semester,
        schoolYear: payload.schoolYear ?? payload.school_year ?? existing.schoolYear ?? existing.school_year,
      }),
      itemName: payload.itemName ?? payload.item_name ?? existing.itemName,
      amountDue,
      amountPaid,
      status,
      dueDate,
      receiptNo: payload.receiptNo ?? payload.receipt_no ?? existing.receiptNo ?? null,
    });

    if (this.auditLogger) {
      this.auditLogger.log(currentUser || { username: 'bgh', role: 'BGH' }, 'UPDATE_TUITION', 'tuitions', String(id), {
        studentCode,
        amountDue,
        amountPaid,
        status,
        dueDate,
      });
    }

    return updated;
  }

  /**
   * Xóa một khoản thu học phí theo ID (chặn xóa các khoản đã phát sinh thanh toán PAID/PARTIAL)
   * @async
   * @param {number|string} id - ID khoản thu cần xóa
   * @param {Object|null} [currentUser=null] - Tài khoản BGH thực hiện thao tác
   * @returns {Promise<{ deleted: boolean, id: number|string }>}
   * @throws {Error} Khi không tìm thấy hoặc khoản thu đã có phát sinh thanh toán
   */
  async deleteTuition(id, currentUser = null) {
    const existing = await this.tuitionRepo.findById(id);
    if (!existing) {
      const err = new Error(`Không tìm thấy khoản thu học phí có ID: ${id}`);
      err.statusCode = 404;
      throw err;
    }

    // Ràng buộc nghiệp vụ kế toán: không cho xóa khoản thu đã thanh toán hoặc đã thu một phần
    if (String(existing.status).toUpperCase() === 'PAID' || Number(existing.amountPaid) > 0) {
      throw new Error('Không thể xóa khoản thu đã phát sinh thanh toán (PAID/PARTIAL).');
    }

    const deleted = await this.tuitionRepo.deleteById(id);
    if (!deleted) {
      throw new Error(`Không thể xóa khoản thu học phí ID: ${id}`);
    }

    if (this.auditLogger) {
      this.auditLogger.log(currentUser || { username: 'bgh', role: 'BGH' }, 'DELETE_TUITION', 'tuitions', String(id), {
        studentCode: existing.studentCode,
        itemName: existing.itemName,
      });
    }

    return { deleted: true, id };
  }

  /**
   * Import hàng loạt khoản thu học phí từ file Excel (Bỏ qua dòng lỗi, trả về báo cáo chi tiết)
   * @async
   * @param {Array<Object>} rows - Danh sách các dòng khoản thu đã parse từ Excel
   * @param {Object|null} [currentUser=null] - Tài khoản BGH thực hiện import
   * @returns {Promise<{ inserted: number, skipped: Array<{ row: number, studentCode: string, reason: string }>, items: Array<Tuition> }>}
   */
  async importTuitions(rows = [], currentUser = null) {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error('Danh sách khoản thu import đang trống.');
    }

    const items = [];
    const skipped = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || {};
      const rowNumber = row._row || i + 2;
      const studentCode = String(row.studentCode || row.student_code || '').trim().toUpperCase();

      try {
        const created = await this.createTuition(row, currentUser);
        items.push(created);
      } catch (err) {
        skipped.push({
          row: rowNumber,
          studentCode: studentCode || '—',
          reason: err.message || 'Dữ liệu không hợp lệ',
        });
      }
    }

    if (this.auditLogger) {
      this.auditLogger.log(currentUser || { username: 'bgh', role: 'BGH' }, 'IMPORT_TUITIONS', 'tuitions', 'bulk', {
        total: rows.length,
        inserted: items.length,
        skipped: skipped.length,
      });
    }

    return {
      inserted: items.length,
      skipped,
      items,
    };
  }

  /**
   * Khởi tạo phiên thanh toán Checkout và sinh mã VietQR động chuẩn NAPAS EMVCo
   * @async
   * @param {number|string} tuitionId - ID khoản học phí cần đóng
   * @param {string} studentCode - Mã học sinh đã xác thực
   * @param {Object} currentUser - Người dùng hiện tại
   * @returns {Promise<Object>} Dữ liệu phiên thanh toán kèm chuỗi QR và thông tin ngân hàng
   * @throws {Error} Khi không tìm thấy khoản phí, sai quyền sở hữu hoặc đã thanh toán đủ
   */
  async createCheckoutSession(tuitionId, studentCode, currentUser) {
    const rawTuition = await this.tuitionRepo.findById(tuitionId);
    if (!rawTuition) {
      throw new Error(`Không tìm thấy khoản học phí có ID: ${tuitionId}`);
    }

    // Chuyển đổi thành thực thể miền Tuition và thực thi các quy tắc nghiệp vụ cốt lõi
    const tuition = rawTuition instanceof Tuition ? rawTuition : new Tuition(rawTuition);
    tuition.assertCanPayForStudent(studentCode, currentUser?.role);

    const remainingAmount = tuition.getRemainingAmount();
    if (remainingAmount <= 0) {
      throw new Error('Khoản học phí này đã được thanh toán đầy đủ.');
    }

    // Quy tắc chống tranh chấp: tái sử dụng phiên OPEN/PENDING còn hạn (TTL 15 phút) nếu có
    const activeSession = await this.paymentRepo.findActiveSessionByTuitionId(tuitionId);

    const bankBin = process.env.VIETQR_BANK_BIN || '970422';
    const bankName = process.env.SEPAY_BANK_CODE || process.env.VIETQR_BANK_NAME || 'MBBank';
    const bankAccountNo = process.env.SEPAY_ACCOUNT_NO || process.env.VIETQR_ACCOUNT_NO || '0981316779';
    const bankAccountName = process.env.SEPAY_ACCOUNT_NAME || process.env.VIETQR_ACCOUNT_NAME || 'VO DUY BINH';

    if (activeSession) {
      const currentOrderCode = activeSession.order_code || activeSession.orderCode;
      // Sinh mã QR thanh toán qua cổng SePay QR
      const qrData = this.qrBuilder({
        bin: bankBin,
        bankName,
        accountNo: bankAccountNo,
        accountName: bankAccountName,
        amount: parseFloat(activeSession.amount),
        orderCode: currentOrderCode,
      });
      const sandboxData = this.buildSandboxScanData(currentOrderCode);

      return {
        tuitionId: tuition.id,
        orderCode: currentOrderCode,
        paymentId: activeSession.id,
        amount: parseFloat(activeSession.amount),
        status: activeSession.status,
        expiresAt: activeSession.expires_at || activeSession.expiresAt,
        bankInfo: {
          bankName,
          bin: bankBin,
          accountNo: bankAccountNo,
          accountName: bankAccountName,
        },
        ...qrData,
        ...sandboxData,
      };
    }

    const orderCode = `HP${Date.now()}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const newPayment = await this.paymentRepo.create({
      orderCode,
      tuitionId: tuition.id,
      studentCode: tuition.studentCode,
      amount: remainingAmount,
      paymentMethod: 'SEPAY_QR',
      bankBin,
      bankAccountNo,
      status: 'OPEN',
      expiresAt,
      note: `Thanh toan hoc phi ${tuition.studentCode} - ${tuition.semester || ''}`,
    });

    // Sinh mã QR động SePay (https://qr.sepay.vn/img) để phụ huynh quét và đối soát qua Webhook SePay
    const qrData = this.qrBuilder({
      bin: bankBin,
      bankName,
      accountNo: bankAccountNo,
      accountName: bankAccountName,
      amount: remainingAmount,
      orderCode,
    });
    const sandboxData = this.buildSandboxScanData(orderCode);

    if (this.auditLogger) {
      this.auditLogger.log(currentUser || { username: 'system', role: 'PH' }, 'CHECKOUT_TUITION', 'payments', orderCode, {
        tuitionId: tuition.id,
        amount: remainingAmount,
      });
    }

    return {
      tuitionId: tuition.id,
      orderCode,
      paymentId: newPayment.id,
      amount: remainingAmount,
      status: 'OPEN',
      expiresAt,
      bankInfo: {
        bankName,
        bin: bankBin,
        accountNo: bankAccountNo,
        accountName: bankAccountName,
      },
      ...qrData,
      ...sandboxData,
    };
  }

  /**
   * Phụ huynh gửi xác nhận "Tôi đã chuyển khoản" (chuyển sang PENDING chờ đối soát)
   * @async
   * @param {string} orderCode - Mã giao dịch thanh toán
   * @param {Object} [claimData={}] - Thông tin ghi chú minh chứng
   * @param {Object} [currentUser] - Tài khoản người thực hiện
   * @returns {Promise<Object>}
   */
  async claimPayment(orderCode, claimData = {}, currentUser) {
    const payment = await this.paymentRepo.findByOrderCode(orderCode);
    if (!payment) {
      throw new Error(`Không tìm thấy phiên giao dịch: ${orderCode}`);
    }

    if (payment.status === 'PAID') {
      return { success: true, message: 'Giao dịch đã được hệ thống ghi nhận thành công từ trước.', payment };
    }

    if (new Date(payment.expires_at || payment.expiresAt) < new Date()) {
      await this.paymentRepo.updateStatus(payment.id, { status: 'EXPIRED' });
      throw new Error('Phiên thanh toán đã hết hạn (quá 15 phút). Vui lòng tạo mã QR thanh toán mới.');
    }

    const updated = await this.paymentRepo.updateStatus(payment.id, {
      status: 'PENDING',
      note: claimData.note || 'Phụ huynh đã xác nhận chuyển khoản, chờ đối soát',
    });

    if (this.auditLogger) {
      this.auditLogger.log(currentUser || { username: 'parent', role: 'PH' }, 'CLAIM_TUITION_PAYMENT', 'payments', orderCode, {
        status: 'PENDING',
      });
    }

    return {
      success: true,
      message: 'Đã gửi thông tin thanh toán thành công. Thủ quỹ/Nhà trường sẽ đối soát và xác nhận biên lai cho bạn.',
      payment: updated,
    };
  }

  /**
   * Tra cứu trạng thái phiên thanh toán phục vụ cơ chế tự động Polling 3s từ Frontend
   * @async
   * @param {string} orderCode - Mã giao dịch
   * @returns {Promise<Object>}
   */
  async getPaymentStatus(orderCode) {
    const payment = await this.paymentRepo.findByOrderCode(orderCode);
    if (!payment) {
      throw new Error(`Không tìm thấy đơn hàng: ${orderCode}`);
    }

    if (payment.status === 'OPEN' && new Date(payment.expires_at || payment.expiresAt) < new Date()) {
      await this.paymentRepo.updateStatus(payment.id, { status: 'EXPIRED' });
      payment.status = 'EXPIRED';
    }

    return {
      orderCode: payment.order_code || payment.orderCode,
      status: payment.status,
      amount: parseFloat(payment.amount),
      receiptNo: payment.receipt_no || payment.receiptNo || null,
      paidAt: payment.paid_at || payment.paidAt || null,
      expiresAt: payment.expires_at || payment.expiresAt,
    };
  }

  /**
   * Xử lý xác nhận thanh toán thành công trong giao dịch nguyên tử ACID (Idempotent)
   * @async
   * @param {{ orderCode: string, bankTransactionId?: string|null, note?: string, approverUser?: Object|null }} params
   * @returns {Promise<Object>}
   */
  async processSuccessfulPayment({ orderCode, bankTransactionId = null, note = '', approverUser = null }) {
    const uow = this.unitOfWorkFactory();
    const result = await uow.execute(async (client) => {
      const payment = await this.paymentRepo.findByOrderCode(orderCode);
      if (!payment) {
        throw new Error(`Không tìm thấy phiên giao dịch: ${orderCode}`);
      }

      // Tính bất biến (Idempotency): Nếu đã PAID từ trước thì không cộng dồn tiền lần thứ hai
      if (payment.status === 'PAID') {
        return {
          alreadyProcessed: true,
          receiptNo: payment.receipt_no || payment.receiptNo,
          payment,
        };
      }

      const rawTuition = await this.tuitionRepo.findById(payment.tuition_id || payment.tuitionId);
      if (!rawTuition) {
        throw new Error('Khoản học phí liên kết không tồn tại.');
      }

      const tuition = rawTuition instanceof Tuition ? rawTuition : new Tuition(rawTuition);
      const paymentAmount = parseFloat(payment.amount || 0);

      // Sinh mã biên lai điện tử duy nhất: BL-YYYYMMDD-XXXX
      const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const receiptNo = `BL-${datePart}-${randomSuffix}`;

      // 1. Áp dụng thanh toán trên thực thể miền Tuition và lưu vào kho dữ liệu
      tuition.applyPayment(paymentAmount, receiptNo);
      await this.tuitionRepo.save(tuition, client);

      // 2. Cập nhật bảng payments sang trạng thái PAID
      const updatedPayment = await this.paymentRepo.updateStatus(payment.id, {
        status: 'PAID',
        receiptNo,
        bankTransactionId: bankTransactionId || `TXN${Date.now()}`,
        paidAt: new Date().toISOString(),
        note: note || 'Xác nhận thanh toán học phí thành công',
        client,
      });

      if (this.auditLogger) {
        this.auditLogger.log(approverUser || { username: 'payment_gateway', role: 'SYSTEM' }, 'PAYMENT_SUCCESS', 'payments', orderCode, {
          amount: paymentAmount,
          receiptNo,
          tuitionId: tuition.id,
        });
      }

      return {
        alreadyProcessed: false,
        receiptNo,
        payment: updatedPayment,
        tuition,
      };
    });

    // Gửi email biên lai điện tử bất đồng bộ cho Phụ huynh (không chặn kết quả giao dịch)
    if (result && !result.alreadyProcessed && result.tuition && this.userRepo && this.emailGateway) {
      const studentCode = result.tuition.studentCode || result.tuition.student_code || result.payment?.student_code;
      this.userRepo.findParentEmailByStudentCode(studentCode)
        .then((parent) => {
          if (!parent?.email) return null;
          return this.emailGateway.sendTuitionReceiptEmail({
            to: parent.email,
            parentName: parent.full_name,
            studentCode,
            studentName: result.tuition.studentName || result.tuition.student_name,
            itemName: result.tuition.itemName || result.tuition.item_name || `Học phí ${result.tuition.semester || ''}`,
            amount: result.payment?.amount,
            receiptNo: result.receiptNo,
            orderCode,
            paidAt: result.payment?.paid_at,
          });
        })
        .catch((emailErr) => {
          console.warn('[TuitionService] Không thể gửi email biên lai:', emailErr?.message);
        });
    }

    return result;
  }

  /**
   * Kế toán / Thủ quỹ / BGH từ chối khoản thanh toán PENDING
   * @async
   * @param {number|string} paymentId - ID phiên giao dịch
   * @param {string} reason - Lý do từ chối
   * @param {Object} approverUser - Người thực hiện từ chối
   * @returns {Promise<Object>}
   */
  async rejectPayment(paymentId, reason, approverUser) {
    const payment = await this.paymentRepo.findById(paymentId);
    if (!payment) {
      throw new Error(`Không tìm thấy phiên giao dịch ID: ${paymentId}`);
    }

    if (payment.status === 'PAID') {
      throw new Error('Không thể từ chối giao dịch đã được thanh toán thành công.');
    }

    const updated = await this.paymentRepo.updateStatus(payment.id, {
      status: 'REJECTED',
      note: `Từ chối bởi ${approverUser?.username || 'Kế toán'}: ${reason || 'Không khớp giao dịch ngân hàng'}`,
    });

    if (this.auditLogger) {
      this.auditLogger.log(approverUser, 'REJECT_PAYMENT', 'payments', payment.order_code, { reason });
    }
    return updated;
  }

  /**
   * Lấy thông tin chi tiết biên lai học phí phục vụ in ấn hoặc xuất PDF A4
   * @async
   * @param {number|string} paymentId - ID phiên thanh toán
   * @param {Object} currentUser - Người dùng đang xem biên lai
   * @returns {Promise<Object>}
   */
  async getReceiptData(paymentId, currentUser) {
    const payment = await this.paymentRepo.findById(paymentId);
    if (!payment) {
      throw new Error(`Không tìm thấy giao dịch ID: ${paymentId}`);
    }

    if (payment.status !== 'PAID') {
      throw new Error('Chỉ có thể lấy biên lai cho các giao dịch đã hoàn tất thanh toán (PAID).');
    }

    const tuition = await this.tuitionRepo.findById(payment.tuition_id || payment.tuitionId);
    const tuitionStudentCode = tuition?.studentCode || tuition?.student_code;

    if (['PH', 'HS'].includes(currentUser?.role) && tuitionStudentCode !== currentUser?.studentCode && tuitionStudentCode !== currentUser?.username) {
      if (tuitionStudentCode !== payment.student_code) {
        throw new Error('Bạn không có quyền truy cập biên lai này.');
      }
    }

    return {
      receiptNo: payment.receipt_no || payment.receiptNo,
      orderCode: payment.order_code || payment.orderCode,
      paidAt: payment.paid_at || payment.paidAt || payment.updated_at,
      amount: parseFloat(payment.amount),
      studentCode: payment.student_code,
      studentName: tuition?.studentName || tuition?.student_name || 'Học sinh',
      className: tuition?.className || tuition?.class_name || '—',
      semester: tuition?.semester || '',
      schoolYear: tuition?.schoolYear || tuition?.school_year || '',
      paymentMethod: payment.payment_method || 'VIETQR',
      bankTransactionId: payment.bank_transaction_id,
      note: payment.note,
    };
  }

  /**
   * Lấy danh sách giao dịch PENDING chờ đối soát dành cho Kế toán / BGH
   * @async
   * @returns {Promise<Array<Object>>}
   */
  async getPendingPayments() {
    return await this.paymentRepo.findPendingPayments();
  }

  /**
   * Tìm mã đơn hàng (orderCode) từ khóa chính ID của bảng payments phục vụ duyệt thủ công
   * @async
   * @param {number|string} paymentId - ID phiên giao dịch
   * @returns {Promise<string|null>}
   */
  async findOrderCodeByPaymentId(paymentId) {
    const payment = await this.paymentRepo.findById(paymentId);
    return payment?.order_code || payment?.orderCode || null;
  }
}

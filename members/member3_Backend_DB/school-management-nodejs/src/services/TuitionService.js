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

import crypto from 'crypto';
import { Tuition } from '../entities/Tuition.js';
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

    // Phạm vi Phụ huynh (PH): tra cứu qua parent_students, fallback theo quy ước tên tài khoản
    if (currentUser.role === 'PH') {
      const linkedCode = this.parentStudentRepo
        ? await this.parentStudentRepo.findPrimaryStudentCodeByParentUserId(currentUser.id)
        : null;
      if (linkedCode) return linkedCode;

      if (!fallbackCode || String(fallbackCode).startsWith('ph.')) {
        const username = currentUser.username || '';
        const match = username.match(/hs0*(\d+)/i);
        if (match) {
          const num = parseInt(match[1], 10);
          return `HS${String(num).padStart(3, '0')}`;
        }
        if (username.includes('001') || username === 'ph001') {
          return 'HS001';
        }
      }
      return fallbackCode;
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
   * Lấy danh sách khoản thu học phí theo mã học sinh hoặc tên lớp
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
    const bankAccountNo = process.env.SEPAY_ACCOUNT_NO || process.env.VIETQR_ACCOUNT_NO || '0388888888';
    const bankAccountName = process.env.SEPAY_ACCOUNT_NAME || process.env.VIETQR_ACCOUNT_NAME || 'TRUONG THPT CHUYEN HTQLLH';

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
      note: `Thanh toan hoc phi ${tuition.studentCode} - ${tuition.semester || 'HK1'}`,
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
            itemName: result.tuition.itemName || result.tuition.item_name || `Học phí ${result.tuition.semester || 'HK1'}`,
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
      semester: tuition?.semester || 'HK1',
      schoolYear: tuition?.schoolYear || tuition?.school_year || '2024-2025',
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

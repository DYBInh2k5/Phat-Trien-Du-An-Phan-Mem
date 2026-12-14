/** Tầng HTTP và lắp ráp Express. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/TuitionController.js
 * Vai trò: Bộ Điều Khiển HTTP Quản Lý Học Phí & Thanh Toán VietQR (Tuition Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Xóa sạch querySafe rò rỉ, chuyển sang Instance Class + Constructor DI)
 * Mô tả:
 *   - Slim Controller: không chứa SQL trực tiếp, ủy quyền toàn bộ nghiệp vụ và tra cứu scope cho TuitionService.
 *   - Xác thực Webhook SePay / payOS bằng HMAC-SHA256 và crypto.timingSafeEqual.
 * ==============================================================================
 */

import crypto from 'crypto';

/**
 * Lớp TuitionController - Xử lý yêu cầu HTTP phân hệ học phí và thanh toán VietQR
 */
export class TuitionController {
  /**
   * Khởi tạo TuitionController với TuitionService được tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.tuitionService - Dịch vụ nghiệp vụ học phí
   */
  constructor({ tuitionService }) {
    this.tuitionService = tuitionService;
  }

  /**
   * GET /api/tuition - Lấy danh sách khoản thu học phí (hỗ trợ phân trang Server-side page/limit,
   * tìm kiếm toàn cục theo họ tên / mã HS và tự động giới hạn scope BOLA cho PH/HS)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getTuitions(req, res) {
    try {
      let { studentCode, className, search, status, page, limit } = req.query;

      // Bảo vệ quyền riêng tư dữ liệu (BOLA): ép studentCode theo tài khoản PH/HS đang đăng nhập
      if (['PH', 'HS'].includes(req.user?.role)) {
        const resolved = await this.tuitionService.resolveStudentCodeForUser(req.user, studentCode);
        if (resolved) studentCode = resolved;
      }

      // Khi client truyền tham số page hoặc limit -> kích hoạt chế độ phân trang & tìm kiếm Server-side
      const isPaginatedRequest = page !== undefined || limit !== undefined || search !== undefined || status !== undefined;
      if (isPaginatedRequest) {
        const parsedPage = Math.max(1, parseInt(page, 10) || 1);
        const parsedLimit = limit !== undefined ? Math.max(0, parseInt(limit, 10) || 0) : 20;

        const result = await this.tuitionService.getTuitionsPaginated({
          page: parsedPage,
          limit: parsedLimit,
          search: search ? String(search) : '',
          className: className ? String(className) : '',
          status: status ? String(status) : '',
          studentCode: studentCode ? String(studentCode) : '',
        });

        return res.json({
          success: true,
          ...result,
        });
      }

      // Chế độ tương thích ngược (ParentPortalPage, v.v.): trả về mảng thuần khi không truyền page/limit
      const records = await this.tuitionService.getTuitions({ studentCode, className });
      return res.json(records);
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/tuition - Tạo mới khoản thu học phí (chỉ BGH - PBI-43)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async createTuition(req, res) {
    try {
      const created = await this.tuitionService.createTuition(req.body ?? {}, req.user);
      return res.status(201).json({
        success: true,
        message: 'Thêm khoản thu học phí thành công.',
        data: created,
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/tuition/:id - Cập nhật thông tin khoản thu học phí (chỉ BGH - PBI-43)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async updateTuition(req, res) {
    try {
      const updated = await this.tuitionService.updateTuition(req.params.id, req.body ?? {}, req.user);
      return res.json({
        success: true,
        message: 'Cập nhật khoản thu học phí thành công.',
        data: updated,
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/tuition/:id - Xóa khoản thu học phí (chỉ BGH - PBI-43)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async deleteTuition(req, res) {
    try {
      const result = await this.tuitionService.deleteTuition(req.params.id, req.user);
      return res.json({
        success: true,
        message: 'Đã xóa khoản thu học phí.',
        data: result,
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/tuition/import - Import hàng loạt khoản thu học phí từ Excel (chỉ BGH - PBI-43)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async importTuitions(req, res) {
    try {
      const rows = req.body?.tuitions || req.body?.rows || [];
      const result = await this.tuitionService.importTuitions(rows, req.user);
      return res.json({
        success: true,
        message: `Đã import thành công ${result.inserted} khoản thu.`,
        data: result,
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/tuition/:id/checkout - Khởi tạo phiên thanh toán Checkout và sinh mã VietQR
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async checkout(req, res) {
    try {
      const tuitionId = req.params.id;
      let studentCode = req.body?.studentCode;

      if (req.user?.role === 'PH') {
        studentCode = await this.tuitionService.resolveStudentCodeForUser(req.user, studentCode);
      }

      const session = await this.tuitionService.createCheckoutSession(tuitionId, studentCode, req.user);
      return res.json({
        success: true,
        message: 'Khởi tạo phiên thanh toán SePay QR thành công.',
        data: session,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/tuition/payments/claim - Phụ huynh xác nhận "Tôi đã chuyển khoản"
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async claimPayment(req, res) {
    try {
      const { orderCode, note, proofImage } = req.body ?? {};
      if (!orderCode) {
        return res.status(400).json({ success: false, message: 'Thiếu mã đơn hàng orderCode.' });
      }

      const result = await this.tuitionService.claimPayment(orderCode, { note, proofImage }, req.user);
      return res.json(result);
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/tuition/payments/:orderCode/status - Tra cứu trạng thái đơn hàng (Polling Frontend)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getPaymentStatus(req, res) {
    try {
      const { orderCode } = req.params;
      const status = await this.tuitionService.getPaymentStatus(orderCode);
      return res.json({
        success: true,
        data: status,
      });
    } catch (err) {
      return res.status(404).json({ success: false, message: err.message });
    }
  }

  /**
   * Hàm thuần túy phân tích payload Webhook từ SePay, payOS hoặc chuẩn nội bộ
   * @param {Object} [body={}] - JSON payload từ đối tác thanh toán
   * @returns {{ orderCode: string|null, bankTransactionId: string|null, transferType: string|null, note: string|null }}
   */
  static parseWebhookPayload(body = {}) {
    const isSePay = body.transferType !== undefined || body.gateway !== undefined || body.referenceCode !== undefined;
    if (isSePay) {
      const contentText = `${body.code || ''} ${body.content || ''} ${body.description || ''}`;
      // Ưu tiên khớp ranh giới từ \b(HP\d+)\b; fallback khớp chuỗi HP kèm >= 8 chữ số nếu ngân hàng ghép dính ký tự
      const match = contentText.match(/\b(HP\d+)\b/i) || contentText.match(/(HP\d{8,})/i);
      const orderCode = match ? match[1].toUpperCase() : (body.orderCode || null);
      const bankTransactionId = body.referenceCode || (body.id ? `SEPAY_${body.id}` : null);
      return {
        orderCode,
        bankTransactionId,
        transferType: body.transferType || 'in',
        transferAmount: body.transferAmount !== undefined ? Number(body.transferAmount) : null,
        note: body.content || body.description || `Thanh toán tự động qua SePay (${body.gateway || 'Bank'})`,
      };
    }

    if (body.data && typeof body.data === 'object') {
      const desc = `${body.data.description || ''}`;
      const match = desc.match(/\b(HP\d+)\b/i);
      const orderCode = match ? match[1].toUpperCase() : (body.data.orderCode ? String(body.data.orderCode) : null);
      return {
        orderCode,
        bankTransactionId: body.data.reference || null,
        transferType: 'in',
        note: body.data.description || 'Thanh toán tự động qua payOS VietQR',
      };
    }

    return {
      orderCode: body.orderCode || body.reference || null,
      bankTransactionId: body.bankTransactionId || null,
      transferType: 'in',
      note: body.note || 'Thanh toán tự động qua Webhook đối tác',
    };
  }

  /**
   * POST /api/tuition/webhook - Xử lý thông báo biến động số dư từ cổng thanh toán
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async handleWebhook(req, res) {
    try {
      const sepayApiKey = process.env.SEPAY_API_KEY;
      const authHeader = req.headers['authorization'];
      if (sepayApiKey) {
        const expectedAuth = `Apikey ${sepayApiKey}`;
        const authBuf = Buffer.from(authHeader || '', 'utf8');
        const expBuf = Buffer.from(expectedAuth, 'utf8');
        if (authBuf.length !== expBuf.length || !crypto.timingSafeEqual(authBuf, expBuf)) {
          return res.status(401).json({ success: false, message: 'SePay API Key không hợp lệ.' });
        }
      }

      const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
      if (!webhookSecret) return res.status(503).json({ message: 'Chưa cấu hình chữ ký webhook.' });
      const signature = req.headers['x-signature'] || req.headers['x-webhook-signature'];

      if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature) || !req.rawBody)
        return res.status(401).json({ message: 'Thiếu chữ ký webhook hợp lệ.' });
      {
        const computedSignature = crypto
          .createHmac('sha256', webhookSecret)
          .update(req.rawBody)
          .digest('hex');

        const sigBuf = Buffer.from(signature.toLowerCase(), 'utf8');
        const compBuf = Buffer.from(computedSignature, 'utf8');

        if (sigBuf.length !== compBuf.length || !crypto.timingSafeEqual(sigBuf, compBuf)) {
          return res.status(401).json({ success: false, message: 'Chữ ký webhook không hợp lệ (Invalid HMAC Signature).' });
        }
      }

      const parsed = TuitionController.parseWebhookPayload(req.body);
      const sanitizeLog = (val) => (val == null ? null : String(val).replace(/[\r\n]/g, ''));
      console.log('[WEBHOOK RECEIVED]', {
        orderCode: sanitizeLog(parsed.orderCode),
        transferType: sanitizeLog(parsed.transferType),
        transferAmount: parsed.transferAmount ?? null,
        bankTransactionId: sanitizeLog(parsed.bankTransactionId),
      });

      if (parsed.transferType === 'out') {
        return res.json({ success: true, ignored: true, message: 'Bỏ qua giao dịch tiền ra (transferType=out).' });
      }

      if (!parsed.orderCode) {
        return res.status(400).json({
          success: false,
          message: 'Webhook thiếu hoặc không tìm thấy mã đơn hàng (HP...) trong nội dung chuyển khoản.',
        });
      }

      const result = await this.tuitionService.processSuccessfulPayment({
        orderCode: parsed.orderCode,
        bankTransactionId: parsed.bankTransactionId,
        note: parsed.note,
        approverUser: { username: 'webhook_system', role: 'SYSTEM' },
      });

      return res.json({
        success: true,
        message: 'Xử lý webhook thanh toán thành công.',
        data: result,
      });
    } catch (err) {
      console.error('[WEBHOOK ERROR]', err.message);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/tuition/payments/simulate-success - Giả lập tiền về tài khoản (Dev & Demo)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async simulateSuccess(req, res) {
    // Chức năng mô phỏng không xác nhận tiền về trên môi trường vận hành thật.
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production' ||
        process.env.ENABLE_PAYMENT_SANDBOX !== 'true') return res.sendStatus(404);
    try {
      const { orderCode } = req.body ?? {};
      if (!orderCode) {
        return res.status(400).json({ success: false, message: 'Vui lòng cung cấp mã đơn hàng orderCode.' });
      }

      const result = await this.tuitionService.processSuccessfulPayment({
        orderCode,
        bankTransactionId: `SIM_TXN_${Date.now()}`,
        note: `Giả lập tiền về thành công (Dev Test) bởi user: ${req.user?.username || 'tester'}`,
        approverUser: req.user,
      });

      return res.json({
        success: true,
        message: 'Mô phỏng tiền về tài khoản ngân hàng thành công!',
        data: result,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/tuition/payments/:id/approve - BGH / Kế toán phê duyệt thủ công khoản PENDING
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async approvePayment(req, res) {
    try {
      if (!['BGH', 'ACCOUNTANT', 'ADMIN'].includes(req.user?.role)) {
        return res.status(403).json({ success: false, message: 'Chỉ BGH hoặc Kế toán/Thủ quỹ mới có quyền phê duyệt thanh toán.' });
      }

      const paymentId = req.params.id;
      const { bankTransactionId, note } = req.body ?? {};

      const targetOrderCode = await this.tuitionService.findOrderCodeByPaymentId(paymentId);
      if (!targetOrderCode) {
        return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch thanh toán.' });
      }

      const result = await this.tuitionService.processSuccessfulPayment({
        orderCode: targetOrderCode,
        bankTransactionId,
        note: note || `Duyệt thủ công bởi ${req.user.username}`,
        approverUser: req.user,
      });

      return res.json({
        success: true,
        message: 'Đã duyệt thanh toán và xuất biên lai thành công.',
        data: result,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/tuition/payments/:id/reject - BGH / Thủ quỹ từ chối khoản PENDING
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async rejectPayment(req, res) {
    try {
      if (!['BGH', 'ACCOUNTANT', 'ADMIN'].includes(req.user?.role)) {
        return res.status(403).json({ success: false, message: 'Chỉ BGH hoặc Kế toán/Thủ quỹ mới có quyền từ chối thanh toán.' });
      }

      const paymentId = req.params.id;
      const { reason } = req.body ?? {};

      const result = await this.tuitionService.rejectPayment(paymentId, reason, req.user);
      return res.json({
        success: true,
        message: 'Đã từ chối giao dịch thanh toán.',
        data: result,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/tuition/payments/pending - Lấy danh sách giao dịch đang chờ duyệt
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getPendingPayments(req, res) {
    try {
      if (!['BGH', 'ACCOUNTANT', 'ADMIN'].includes(req.user?.role)) {
        return res.status(403).json({ success: false, message: 'Chỉ BGH hoặc Kế toán mới có quyền xem danh sách chờ duyệt.' });
      }

      const list = await this.tuitionService.getPendingPayments();
      return res.json({
        success: true,
        data: list,
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * GET /api/tuition/receipt/:paymentId - Tải dữ liệu biên lai học phí chính thức
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getReceipt(req, res) {
    try {
      const paymentId = req.params.paymentId;
      const receipt = await this.tuitionService.getReceiptData(paymentId, req.user);
      return res.json({
        success: true,
        data: receipt,
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  /**
   * Kiểm tra chữ ký HMAC-SHA256 cho liên kết QR Demo Sandbox
   * @param {string} orderCode - Mã đơn hàng học phí
   * @param {string} sig - Chữ ký 32 ký tự hex
   * @returns {boolean}
   */
  static verifySandboxSignature(orderCode, sig) {
    if (!orderCode || !sig) return false;
    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || 'htqllh-payment-webhook-secret-2026';
    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(String(orderCode))
      .digest('hex')
      .slice(0, 32);

    const sigBuf = Buffer.from(String(sig), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  /**
   * GET /api/tuition/sandbox-scan - Quét mã QR Demo bằng Camera điện thoại để đối soát tức thì
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async handleSandboxScan(req, res) {
    // Chức năng mô phỏng không xác nhận tiền về trên môi trường vận hành thật.
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production' ||
        process.env.ENABLE_PAYMENT_SANDBOX !== 'true') return res.sendStatus(404);
    const escapeHtml = (val) => String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const { orderCode, sig } = req.query;

    if (!TuitionController.verifySandboxSignature(orderCode, sig)) {
      return res.status(401).type('text/html; charset=utf-8').send(`<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>QR Không Hợp Lệ</title></head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#fef2f2;color:#991b1b;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px">
<div style="background:#fff;padding:28px;border-radius:16px;max-width:400px;width:100%;text-align:center;box-shadow:0 10px 25px rgba(0,0,0,.08)">
<h2 style="margin:0 0 8px">Liên kết QR không hợp lệ</h2>
<p style="margin:0;font-size:14px;color:#4b5563">Chữ ký bảo mật không khớp hoặc mã QR đã bị chỉnh sửa.</p>
</div></body></html>`);
    }

    try {
      const result = await this.tuitionService.processSuccessfulPayment({
        orderCode: String(orderCode),
        bankTransactionId: `SANDBOX_QR_${Date.now()}`,
        note: 'Thanh toán qua QR Demo Sandbox (Quét Camera điện thoại)',
        // Nhật ký giao dịch ghi tài khoản BGH thực hiện thao tác.
        approverUser: req.user,
      });

      const receiptNo = escapeHtml(result.receiptNo || result.payment?.receipt_no || 'Đang cập nhật');
      const safeOrder = escapeHtml(orderCode);

      return res.status(200).type('text/html; charset=utf-8').send(`<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Thanh Toán Thành Công - HTQLLH</title></head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:linear-gradient(135deg,#eff6ff,#ecfdf5);color:#1e293b;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px">
<div style="background:#fff;padding:32px 24px;border-radius:20px;max-width:420px;width:100%;text-align:center;box-shadow:0 20px 40px rgba(15,23,42,.1);border:1px solid #e2e8f0">
  <div style="width:64px;height:64px;border-radius:50%;background:#dcfce7;color:#16a34a;display:flex;align-items:center;justify-content:center;margin:0 auto 16px;font-size:32px;font-weight:bold">&#10003;</div>
  <span style="display:inline-block;background:#dbeafe;color:#1d4ed8;font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;text-transform:uppercase;letter-spacing:.05em">QR Demo Sandbox</span>
  <h1 style="margin:12px 0 8px;font-size:22px;color:#0f172a">Thanh Toán Thành Công!</h1>
  <p style="margin:0 0 20px;font-size:14px;color:#475569;line-height:1.5">
    Hệ thống đã tự động gạch nợ <strong>PAID</strong> và gửi biên lai điện tử về Gmail phụ huynh. Màn hình máy tính sẽ tự cập nhật sau 1–2 giây.
  </p>
  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;text-align:left;font-size:13px;line-height:1.8">
    <div style="display:flex;justify-content:space-between"><span style="color:#64748b">Mã đơn hàng:</span><strong style="font-family:monospace">${safeOrder}</strong></div>
    <div style="display:flex;justify-content:space-between"><span style="color:#64748b">Số biên lai:</span><strong style="font-family:monospace;color:#1d4ed8">${receiptNo}</strong></div>
    <div style="display:flex;justify-content:space-between"><span style="color:#64748b">Trạng thái:</span><strong style="color:#16a34a">ĐÃ THANH TOÁN (PAID)</strong></div>
  </div>
  <p style="margin:20px 0 0;font-size:12px;color:#94a3b8">Bạn có thể đóng trang này trên điện thoại.</p>
</div></body></html>`);
    } catch (err) {
      return res.status(400).type('text/html; charset=utf-8').send(`<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Không Thể Xác Nhận</title></head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#fffbeb;color:#92400e;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px">
<div style="background:#fff;padding:28px;border-radius:16px;max-width:400px;width:100%;text-align:center;box-shadow:0 10px 25px rgba(0,0,0,.08)">
<h2 style="margin:0 0 8px">Không thể xử lý giao dịch</h2>
<p style="margin:0;font-size:14px;color:#4b5563">${escapeHtml(err.message)}</p>
</div></body></html>`);
    }
  }
}

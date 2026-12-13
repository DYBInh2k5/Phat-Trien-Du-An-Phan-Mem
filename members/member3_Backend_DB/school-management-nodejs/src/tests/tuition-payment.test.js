/** Kiểm thử dịch vụ học phí với học kỳ độc lập cơ sở dữ liệu thật.
 * Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/tuition-payment.test.js
 * Vai trò: Kiểm Thử Tự Động Nghiệp Vụ Thanh Toán Học Phí & Thực Thể Tuition (SD-04)
 * Kiến trúc: Clean Architecture - Unit Test Suite với Constructor DI & Domain Entity
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Khởi tạo TuitionService bằng Constructor DI & kiểm thử Tuition Entity)
 * Mô tả:
 *   - Kiểm tra chuẩn sinh mã EMVCo VietQR và mã kiểm tra CRC16-CCITT.
 *   - Kiểm tra các phương thức miền trên thực thể Tuition (getRemainingAmount, isPaid, applyPayment).
 *   - Kiểm tra TuitionService qua Constructor DI: tính nợ, chống tranh chấp phiên, UnitOfWork và Idempotency.
 * ==============================================================================
 */

import { pool } from '../config/db.js';
import { test, describe } from 'node:test';
import assert from 'node:assert';
import { crc16Ccitt, generateVietQrPayload, formatTlv, buildVietQrData } from '../utils/vietQrHelper.js';
import { Tuition } from '../entities/Tuition.js';
import { TuitionService } from '../services/TuitionService.js';
import { TuitionController } from '../controllers/TuitionController.js';

/**
 * Tạo giả lập UnitOfWork nhẹ cho kiểm thử đơn vị cô lập không cần PostgreSQL
 * @returns {{ execute: Function }}
 */
function createMockUnitOfWork() {
  return {
    execute: async (fn) => fn(null),
  };
}

describe('A. VietQR EMVCo & CRC16 Helper Tests', () => {
  test('formatTlv tạo chuỗi đúng chuẩn ID + Length(2) + Value', () => {
    const tlv = formatTlv('00', '01');
    assert.strictEqual(tlv, '000201');

    const tlvName = formatTlv('08', 'HP2026');
    assert.strictEqual(tlvName, '0806HP2026');
  });

  test('crc16Ccitt tính toán mã checksum 4 ký tự Hex hợp lệ', () => {
    const checksum = crc16Ccitt('00020101021238540010A00000072701240006970422011003888888880208QRIBFTTC5303704540725000005802VN62140810HP202610016304');
    assert.strictEqual(typeof checksum, 'string');
    assert.strictEqual(checksum.length, 4);
    assert.match(checksum, /^[0-9A-F]{4}$/);
  });

  test('generateVietQrPayload sinh chuỗi EMVCo hoàn chỉnh có tag 6304 và kết thúc bằng CRC16', () => {
    const payload = generateVietQrPayload({
      bin: '970422',
      accountNo: '0388888888',
      amount: 1500000,
      orderCode: 'HPTEST001',
    });

    assert.ok(payload.startsWith('000201'));
    assert.ok(payload.includes('970422'));
    assert.ok(payload.includes('0388888888'));
    assert.ok(payload.includes('1500000'));
    assert.ok(payload.includes('HPTEST001'));
    assert.ok(payload.includes('6304'));
    assert.strictEqual(payload.slice(-4), crc16Ccitt(payload.slice(0, -4)));
  });

  test('Thực thể miền Tuition tính đúng số nợ còn lại, trạng thái thanh toán và quyền sở hữu', () => {
    const entity = new Tuition({ id: 1, student_code: 'HS001', amount_due: 2000000, amount_paid: 500000, status: 'PARTIAL' });
    assert.strictEqual(entity.getRemainingAmount(), 1500000);
    assert.strictEqual(entity.isPaid(), false);
    assert.throws(() => entity.assertCanPayForStudent('HS999', 'PH'), /không có quyền/);

    entity.applyPayment(1500000, 'BL-20261202-9999');
    assert.strictEqual(entity.getRemainingAmount(), 0);
    assert.strictEqual(entity.isPaid(), true);
    assert.strictEqual(entity.status, 'PAID');
    assert.strictEqual(entity.receiptNo, 'BL-20261202-9999');
  });

  test('buildVietQrData sinh URL ảnh SePay QR (https://qr.sepay.vn/img) thay cho img.vietqr.io', () => {
    const res = buildVietQrData({
      bin: '970422',
      bankName: 'MBBank',
      accountNo: '0388888888',
      amount: 1500000,
      orderCode: 'HPSEPAY001',
    });

    assert.strictEqual(res.qrProvider, 'SEPAY');
    assert.ok(res.sepayQrUrl.startsWith('https://qr.sepay.vn/img?'));
    assert.ok(res.sepayQrUrl.includes('acc=0388888888'));
    assert.ok(res.sepayQrUrl.includes('bank=MBBank'));
    assert.ok(res.sepayQrUrl.includes('amount=1500000'));
    assert.ok(res.sepayQrUrl.includes('des=HPSEPAY001'));
    assert.strictEqual(res.qrImageUrl, res.sepayQrUrl);
    assert.strictEqual(res.qrDataUrl, res.sepayQrUrl);
  });
});

describe('B. Tuition Checkout & Concurrency Rule Tests (Constructor DI)', () => {
  test('Backend tự tính số tiền còn nợ (amount_due - amount_paid)', async () => {
    const mockTuition = new Tuition({
      id: 9991,
      student_code: 'HS001',
      student_name: 'Nguyễn Văn A',
      class_name: '10A1',
      amount_due: 2000000,
      amount_paid: 500000,
      status: 'PARTIAL',
    });

    const tuitionService = new TuitionService({
      tuitionRepo: { findById: async (id) => (id === 9991 ? mockTuition : null) },
      paymentRepo: {
        findActiveSessionByTuitionId: async () => null,
        create: async (data) => ({ id: 101, ...data }),
      },
      unitOfWorkFactory: createMockUnitOfWork,
    });

    const session = await tuitionService.createCheckoutSession(9991, 'HS001', { username: 'ph_hs001', role: 'PH' });

    assert.strictEqual(session.amount, 1500000);
    assert.ok(session.orderCode.startsWith('HP'));
    assert.ok(session.emvcoPayload);
    assert.strictEqual(session.status, 'OPEN');
  });

  test('Quy tắc 1 phiên duy nhất: Tái sử dụng phiên thanh toán đang hoạt động', async () => {
    const mockTuition = new Tuition({
      id: 9992,
      student_code: 'HS001',
      amount_due: 1000000,
      amount_paid: 0,
      status: 'UNPAID',
    });

    const existingActiveSession = {
      id: 202,
      order_code: 'HP_EXISTING_123',
      tuition_id: 9992,
      amount: 1000000,
      status: 'OPEN',
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    };

    const tuitionService = new TuitionService({
      tuitionRepo: { findById: async () => mockTuition },
      paymentRepo: { findActiveSessionByTuitionId: async () => existingActiveSession },
      unitOfWorkFactory: createMockUnitOfWork,
    });

    const session = await tuitionService.createCheckoutSession(9992, 'HS001', { username: 'ph_hs001', role: 'PH' });

    assert.strictEqual(session.orderCode, 'HP_EXISTING_123');
    assert.strictEqual(session.paymentId, 202);
  });
});

describe('C. Process Successful Payment & Idempotency Tests (Constructor DI)', () => {
  test('Xác nhận thanh toán thành công: Cập nhật tuition sang PAID và sinh biên lai duy nhất', async () => {
    const mockTuition = new Tuition({
      id: 9993,
      student_code: 'HS001',
      student_name: 'Nguyễn Văn A',
      amount_due: 1500000,
      amount_paid: 0,
      status: 'UNPAID',
    });

    const mockPayment = {
      id: 303,
      order_code: 'HP_TEST_SUCCESS',
      tuition_id: 9993,
      student_code: 'HS001',
      amount: 1500000,
      status: 'PENDING',
    };

    let savedTuition = null;
    let updatedPaymentStatus = null;

    const tuitionService = new TuitionService({
      tuitionRepo: {
        findById: async () => mockTuition,
        save: async (t) => {
          savedTuition = t;
          return t;
        },
      },
      paymentRepo: {
        findByOrderCode: async (code) => (code === 'HP_TEST_SUCCESS' ? mockPayment : null),
        updateStatus: async (id, updates) => {
          updatedPaymentStatus = { id, ...updates };
          return updatedPaymentStatus;
        },
      },
      unitOfWorkFactory: createMockUnitOfWork,
    });

    const result = await tuitionService.processSuccessfulPayment({
      orderCode: 'HP_TEST_SUCCESS',
      bankTransactionId: 'BANK_TXN_8888',
      note: 'Thanh toán tự động test',
    });

    assert.strictEqual(result.alreadyProcessed, false);
    assert.ok(result.receiptNo.startsWith('BL-'));
    assert.strictEqual(savedTuition.status, 'PAID');
    assert.strictEqual(savedTuition.amountPaid, 1500000);
    assert.strictEqual(updatedPaymentStatus.status, 'PAID');
    assert.strictEqual(updatedPaymentStatus.bankTransactionId, 'BANK_TXN_8888');
  });

  test('Tính Idempotent: Giao dịch đã PAID không bị cộng dồn lần thứ 2', async () => {
    const paidPayment = {
      id: 304,
      order_code: 'HP_ALREADY_PAID',
      status: 'PAID',
      receipt_no: 'BL-20261114-1234',
    };

    const tuitionService = new TuitionService({
      tuitionRepo: {},
      paymentRepo: { findByOrderCode: async () => paidPayment },
      unitOfWorkFactory: createMockUnitOfWork,
    });

    const result = await tuitionService.processSuccessfulPayment({
      orderCode: 'HP_ALREADY_PAID',
      bankTransactionId: 'RETRY_TXN',
    });

    assert.strictEqual(result.alreadyProcessed, true);
    assert.strictEqual(result.receiptNo, 'BL-20261114-1234');
  });
});

describe('D. SePay & payOS Webhook Payload Parsing Tests', () => {
  test('Tách chính xác mã đơn hàng HP... từ nội dung chuyển khoản SePay (transferType=in)', () => {
    const parsed = TuitionController.parseWebhookPayload({
      id: 92704,
      gateway: 'MBBank',
      transferType: 'in',
      transferAmount: 2000,
      content: 'NGUYEN VAN A chuyen tien HP1795578967900 hoc phi HK1',
      referenceCode: 'MBVCB.3278907687',
    });

    assert.strictEqual(parsed.orderCode, 'HP1795578967900');
    assert.strictEqual(parsed.bankTransactionId, 'MBVCB.3278907687');
    assert.strictEqual(parsed.transferType, 'in');
  });

  test('Nhận diện đúng giao dịch tiền ra SePay (transferType=out) để bỏ qua', () => {
    const parsed = TuitionController.parseWebhookPayload({
      id: 92705,
      gateway: 'MBBank',
      transferType: 'out',
      transferAmount: 50000,
      content: 'Rut tien ATM',
    });

    assert.strictEqual(parsed.transferType, 'out');
  });

  test('Tách chính xác mã đơn hàng HP... từ payload chuẩn payOS', () => {
    const parsed = TuitionController.parseWebhookPayload({
      code: '00',
      success: true,
      data: {
        orderCode: 123456,
        reference: 'TF230204212323',
        description: 'Thanh toan HP1795578967999',
        amount: 2000,
      },
    });

    assert.strictEqual(parsed.orderCode, 'HP1795578967999');
    assert.strictEqual(parsed.bankTransactionId, 'TF230204212323');
  });
});

describe('E. QR Demo Sandbox (Camera Scan) Signature Tests', () => {
  test('Sinh URL QR Demo Sandbox có chữ ký HMAC hợp lệ và xác thực thành công', () => {
    const orderCode = 'HP1795580000123';
    const { sandboxScanUrl, sandboxQrImageUrl } = TuitionService.buildSandboxScanData(orderCode);

    const parsedUrl = new URL(sandboxScanUrl);
    const sig = parsedUrl.searchParams.get('sig');

    assert.ok(sandboxScanUrl.includes(`/api/tuition/sandbox-scan?orderCode=${orderCode}`));
    assert.ok(sandboxQrImageUrl.includes('api.qrserver.com/v1/create-qr-code'));
    assert.strictEqual(TuitionController.verifySandboxSignature(orderCode, sig), true);
  });

  test('Từ chối chữ ký Sandbox nếu orderCode bị sửa hoặc sig sai', () => {
    const { sandboxScanUrl } = TuitionService.buildSandboxScanData('HP1795580000123');
    const sig = new URL(sandboxScanUrl).searchParams.get('sig');

    assert.strictEqual(TuitionController.verifySandboxSignature('HP9999999999999', sig), false);
    assert.strictEqual(TuitionController.verifySandboxSignature('HP1795580000123', 'tampered_sig_0000000000000000000'), false);
    assert.strictEqual(TuitionController.verifySandboxSignature('', sig), false);
  });
});

describe('F. Tuition CRUD & Bulk Import Tests (KAN-160 / PBI-43)', () => {
  test('createTuition tự tra cứu thông tin học sinh và khởi tạo trạng thái UNPAID/PARTIAL/PAID', async (context) => {
    // Cô lập PostgreSQL trong kiểm thử đơn vị, dùng HK2 để phát hiện mặc định HK1.
    context.mock.method(pool, 'query', async (sql) => {
      assert.match(sql, /FROM academic_terms WHERE is_current/);
      return { rows: [{ semester: 'HK2', school_year: '2030-2031' }] };
    });
    let savedEntity = null;
    const tuitionService = new TuitionService({
      tuitionRepo: {
        save: async (entity) => {
          savedEntity = { ...entity, id: 501 };
          return savedEntity;
        },
      },
      paymentRepo: {},
      studentRepo: {
        findByStudentCode: async (code) => (code === 'HS010' ? { full_name: 'Lê Minh Tuấn', class_name: '10A2' } : null),
      },
      unitOfWorkFactory: createMockUnitOfWork,
    });

    const created = await tuitionService.createTuition({
      studentCode: 'hs010',
      itemName: 'Học phí HK2',
      amountDue: 1500000,
    }, { username: 'bgh.admin', role: 'BGH' });

    assert.strictEqual(created.id, 501);
    assert.equal(created.semester, 'HK2');
    assert.equal(created.schoolYear, '2030-2031');
    assert.strictEqual(created.studentCode, 'HS010');
    assert.strictEqual(created.studentName, 'Lê Minh Tuấn');
    assert.strictEqual(created.className, '10A2');
    assert.strictEqual(created.status, 'UNPAID');
  });

  test('updateTuition cập nhật số tiền và tự động chuyển trạng thái PARTIAL/PAID', async (context) => {
    // Cô lập PostgreSQL trong kiểm thử đơn vị, dùng HK2 để phát hiện mặc định HK1.
    context.mock.method(pool, 'query', async (sql) => {
      assert.match(sql, /FROM academic_terms WHERE is_current/);
      return { rows: [{ semester: 'HK2', school_year: '2030-2031' }] };
    });
    const existing = new Tuition({
      id: 502,
      student_code: 'HS011',
      student_name: 'Trần Thu Hà',
      class_name: '11A1',
      amount_due: 2000000,
      amount_paid: 0,
      status: 'UNPAID',
    });

    const tuitionService = new TuitionService({
      tuitionRepo: {
        findById: async (id) => (id === 502 ? existing : null),
        updateDetails: async (id, fields) => new Tuition({ id, ...fields }),
      },
      paymentRepo: {},
      unitOfWorkFactory: createMockUnitOfWork,
    });

    const updated = await tuitionService.updateTuition(502, { amountPaid: 1000000 });
    assert.strictEqual(updated.status, 'PARTIAL');
    assert.strictEqual(updated.amountPaid, 1000000);
  });

  test('deleteTuition chặn xóa khoản thu đã thanh toán hoặc đã thu một phần', async () => {
    const paidTuition = new Tuition({
      id: 503,
      student_code: 'HS012',
      amount_due: 1500000,
      amount_paid: 1500000,
      status: 'PAID',
    });
    const unpaidTuition = new Tuition({
      id: 504,
      student_code: 'HS013',
      amount_due: 1500000,
      amount_paid: 0,
      status: 'UNPAID',
    });

    const tuitionService = new TuitionService({
      tuitionRepo: {
        findById: async (id) => (id === 503 ? paidTuition : id === 504 ? unpaidTuition : null),
        deleteById: async () => true,
      },
      paymentRepo: {},
      unitOfWorkFactory: createMockUnitOfWork,
    });

    await assert.rejects(
      () => tuitionService.deleteTuition(503),
      /Không thể xóa khoản thu đã phát sinh thanh toán/
    );

    const deleted = await tuitionService.deleteTuition(504);
    assert.strictEqual(deleted.deleted, true);
  });

  test('importTuitions thêm các dòng hợp lệ và trả về danh sách dòng lỗi bị bỏ qua', async (context) => {
    // Cô lập PostgreSQL trong kiểm thử đơn vị, dùng HK2 để phát hiện mặc định HK1.
    context.mock.method(pool, 'query', async (sql) => {
      assert.match(sql, /FROM academic_terms WHERE is_current/);
      return { rows: [{ semester: 'HK2', school_year: '2030-2031' }] };
    });
    let nextId = 600;
    const tuitionService = new TuitionService({
      tuitionRepo: {
        save: async (entity) => ({ ...entity, id: ++nextId }),
      },
      // Dòng hợp lệ phải có hồ sơ thật tương ứng trong kho học sinh của ca kiểm thử.
      studentRepo: { findByStudentCode: async code => code === 'HS020' ? { full_name: 'Học sinh thử', class_name: '10A1' } : null },
      paymentRepo: {},
      unitOfWorkFactory: createMockUnitOfWork,
    });

    const result = await tuitionService.importTuitions([
      { studentCode: 'HS020', itemName: 'Học phí HK1', amountDue: 1200000, _row: 2 },
      { studentCode: '', itemName: 'Thiếu mã HS', amountDue: 500000, _row: 3 },
      { studentCode: 'HS021', itemName: 'Số tiền 0', amountDue: 0, _row: 4 },
    ]);

    assert.strictEqual(result.inserted, 1);
    assert.strictEqual(result.skipped.length, 2);
    assert.strictEqual(result.skipped[0].row, 3);
    assert.strictEqual(result.skipped[1].row, 4);
  });
});

describe('G. Tuition Server-side Pagination, Search & full_name Mapping Tests', () => {
  test('Entity Tuition ánh xạ ưu tiên full_name từ bảng students và giữ tương thích studentName', () => {
    const entity = new Tuition({
      id: 701,
      student_code: 'HS001',
      student_name: 'Tên Cũ Trên Hóa Đơn',
      full_name: 'Nguyễn Thị Ánh (Hồ Sơ Gốc)',
      class_name: '10A1',
      amount_due: 1500000,
      amount_paid: 0,
    });

    assert.strictEqual(entity.fullName, 'Nguyễn Thị Ánh (Hồ Sơ Gốc)');
    assert.strictEqual(entity.full_name, 'Nguyễn Thị Ánh (Hồ Sơ Gốc)');
    assert.strictEqual(entity.studentName, 'Tên Cũ Trên Hóa Đơn');
  });

  test('TuitionController.getTuitions kích hoạt phân trang 20 dòng/trang + tìm kiếm Server-side khi có page/limit/search', async () => {
    let capturedFilter = null;
    const tuitionService = new TuitionService({
      tuitionRepo: {
        findPaginated: async (opts) => {
          capturedFilter = opts;
          return {
            data: [
              new Tuition({
                id: 801,
                student_code: 'HS001',
                full_name: 'Nguyễn Thị Ánh',
                class_name: '10A1',
                item_name: 'Học phí HK1',
                amount_due: 1500000,
                amount_paid: 1500000,
                status: 'PAID',
              }),
            ],
            total: 25,
            page: opts.page,
            limit: opts.limit,
            totalPages: 2,
            summary: {
              totalDue: 37500000,
              totalPaid: 15000000,
              totalDebt: 22500000,
              rate: 40,
              paidCount: 10,
              unpaidCount: 15,
            },
            classes: ['10A1', '10A2'],
          };
        },
        findAll: async () => [new Tuition({ id: 1, student_code: 'HS001', amount_due: 1000 })],
      },
      paymentRepo: {},
      unitOfWorkFactory: createMockUnitOfWork,
    });

    const controller = new TuitionController({ tuitionService });

    // 1. Gọi với page=2, limit=20, search='Nguyễn' -> trả về envelope phân trang + summary KPI toàn cục
    let jsonPayload = null;
    await controller.getTuitions(
      {
        query: { page: '2', limit: '20', search: 'Nguyễn', className: '10A1', status: 'paid' },
        user: { id: 1, username: 'bgh', role: 'BGH' },
      },
      {
        status: () => ({ json: (p) => { jsonPayload = p; } }),
        json: (p) => { jsonPayload = p; },
      }
    );

    assert.strictEqual(capturedFilter.page, 2);
    assert.strictEqual(capturedFilter.limit, 20);
    assert.strictEqual(capturedFilter.search, 'Nguyễn');
    assert.strictEqual(capturedFilter.className, '10A1');
    assert.strictEqual(capturedFilter.status, 'paid');
    assert.strictEqual(jsonPayload.success, true);
    assert.strictEqual(jsonPayload.total, 25);
    assert.strictEqual(jsonPayload.totalPages, 2);
    assert.strictEqual(jsonPayload.data[0].full_name, 'Nguyễn Thị Ánh');
    assert.strictEqual(jsonPayload.summary.totalDue, 37500000);

    // 2. Gọi không có page/limit/search/status -> giữ tương thích ngược trả mảng thuần cho ParentPortalPage
    let legacyPayload = null;
    await controller.getTuitions(
      {
        query: {},
        user: { id: 1, username: 'bgh', role: 'BGH' },
      },
      {
        status: () => ({ json: (p) => { legacyPayload = p; } }),
        json: (p) => { legacyPayload = p; },
      }
    );

    assert.ok(Array.isArray(legacyPayload));
    assert.strictEqual(legacyPayload.length, 1);
  });
});

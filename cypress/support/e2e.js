/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: cypress/support/e2e.js
 * Vai trò: Tệp Hỗ Trợ Dùng Chung cho Bộ Kiểm Thử E2E (Cypress Support File)
 * Kiến trúc: Tầng QA Automation — nạp trước mỗi spec
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead)
 * Ngày tạo: 29/11/2026
 * Jira: KAN-156 / KAN-171 / KAN-177
 * Mô tả:
 *   - Nạp các lệnh Cypress tùy biến dùng chung cho toàn bộ spec.
 *   - Cung cấp `cy.loginAs(role)` để giả lập phiên đăng nhập JWT mà KHÔNG cần
 *     backend/CSDL thật (chèn sẵn localStorage `htqllh_auth` + stub /auth/me).
 *   - Stub toàn bộ API còn lại bằng catch-all để spec chỉ kiểm thử GIAO DIỆN
 *     và luồng điều hướng, không phụ thuộc PostgreSQL khi chạy CI.
 *   - TỰ ĐỘNG CHỤP MÀN HÌNH sau mỗi ca kiểm thử (afterEach) làm bằng chứng
 *     nghiệm thu, đặt tên theo tên spec + tên ca để dễ đối chiếu TESTING.md.
 * ==============================================================================
 */

import './commands.js';

// Ngăn Cypress coi lỗi mạng tới backend là lỗi không bắt được — spec nào cần
// kiểm thử lỗi API sẽ tự assert thông qua stub riêng.
Cypress.on('uncaught:exception', (err) => {
  // Bỏ qua các lỗi phát sinh do API offline trong môi trường E2E
  if (/Failed to fetch|NetworkError|ECONNREFUSED/i.test(err.message)) {
    return false; // không làm đỏ spec
  }
  return true;
});

/**
 * Chuyển một chuỗi tiếng Việt thành "slug" ASCII an toàn cho tên tệp ảnh:
 * bỏ dấu (NFD + khối combining), đ/Đ → d/D, ký tự lạ → '-'.
 *
 * @param {string} input Chuỗi gốc (tên spec hoặc tên ca kiểm thử).
 * @returns {string} Slug ASCII thường, tối đa 70 ký tự.
 */
function toAsciiSlug(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')   // bỏ toàn bộ dấu thanh/dấu mũ
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 70);
}

/**
 * Hook chụp màn hình tự động cho MỌI ca kiểm thử (kể cả ca PASS).
 *
 * Vì sao dùng afterEach thay vì chèn cy.screenshot() thủ công vào từng ca:
 *   - 30 ca nằm rải rác 7 tệp spec; hook tập trung giúp không bỏ sót ca nào.
 *   - Ảnh chụp được đặt tên `<spec>--<ca>` nên trong TESTING.md chỉ cần đối
 *     chiếu tên là ra đúng ảnh minh chứng.
 *   - `overwrite: true` tránh sinh ảnh trùng khi Cypress tự chụp ảnh lúc FAIL.
 *
 * @this {Mocha.Context} Ngữ cảnh Mocha của ca kiểm thử hiện tại.
 */
afterEach(function captureEvidence() {
  const specName = toAsciiSlug(String(Cypress.spec?.name || '').replace(/\.cy\.js$/, ''));
  const testName = toAsciiSlug(this.currentTest?.title || 'unknown-test');

  // Nếu ca FAIL, Cypress đã tự chụp ảnh lỗi; vẫn chụp thêm ảnh trạng thái
  // cuối để đối chiếu, nhưng đánh dấu tiền tố "failed" cho dễ phân loại.
  const failed = this.currentTest?.state === 'failed';
  const fileName = `${failed ? 'failed--' : ''}${specName}--${testName}`;

  cy.screenshot(fileName, { overwrite: true, capture: 'viewport' });
});

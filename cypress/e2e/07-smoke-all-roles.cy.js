/**
 * ==============================================================================
 * Spec E2E: Smoke Test 5 vai trò
 * Tệp: cypress/e2e/07-smoke-all-roles.cy.js
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead) — 29/11/2026
 * Jira: KAN-156 (PBI-39) + KAN-171 (PBI-54)
 * Mô tả:
 *   Ca smoke tối thiểu cho từng vai trò trong 5 vai trò của hệ thống: sau khi
 *   đăng nhập, dashboard tương ứng phải render được layout nghiệp vụ và không
 *   có màn hình trắng. Đây là "cổng chặn" nhanh của CI trước khi chạy các spec
 *   chuyên sâu.
 * ==============================================================================
 */

const ROLE_CASES = [
  { role: 'BGH', path: '/bgh/dashboard' },
  { role: 'GVCN', path: '/gvcn/dashboard' },
  { role: 'GV', path: '/gv/dashboard' },
  { role: 'HS', path: '/student/gradebook' },
  { role: 'PH', path: '/parent/dashboard' },
];

describe('Smoke — 5 vai trò đăng nhập và vào đúng khu vực', () => {
  ROLE_CASES.forEach(({ role, path }) => {
    it(`vai trò ${role} vào được ${path}`, () => {
      cy.loginAs(role, { path });

      // Điều hướng phải giữ nguyên tuyến đường hợp lệ của vai trò
      cy.location('pathname', { timeout: 20000 }).should('eq', path);

      // Layout xác thực phải hiển thị (sidebar thương hiệu hệ thống)
      cy.contains('Digital Campus HTQLLH', { timeout: 20000 }).should('exist');

      // Không có màn hình trắng: nội dung trang phải đủ lớn
      cy.get('body').should(($body) => {
        expect($body.text().trim().length).to.be.greaterThan(50);
      });
    });
  });

  it('không truy cập được trang nội bộ sau khi đăng xuất', () => {
    cy.loginAs('BGH', { path: '/bgh/dashboard' });
    cy.contains('Digital Campus HTQLLH', { timeout: 20000 }).should('exist');

    // Xóa phiên rồi mở lại trang quản trị → phải bị đẩy về /login
    cy.clearLocalStorage();
    cy.visit('/bgh/dashboard');
    cy.location('pathname', { timeout: 20000 }).should('eq', '/login');
  });
});

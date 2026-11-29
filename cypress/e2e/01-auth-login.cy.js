/**
 * ==============================================================================
 * Spec E2E: Đăng nhập & Xác thực (Authentication)
 * Tệp: cypress/e2e/01-auth-login.cy.js
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead) — 29/11/2026
 * Jira: KAN-156 (PBI-39) — nền tảng cho toàn bộ bộ kiểm thử E2E
 * Mô tả:
 *   Kiểm thử giao diện trang đăng nhập, hành vi khi bỏ trống trường bắt buộc,
 *   luồng đăng nhập thành công (điều hướng theo vai trò) và thông báo lỗi khi
 *   sai thông tin đăng nhập. Toàn bộ API được stub nên không cần backend.
 * ==============================================================================
 */

describe('Xác thực — Trang đăng nhập', () => {
  beforeEach(() => {
    cy.stubApiHealth();
    cy.visit('/login');
  });

  it('hiển thị đầy đủ biểu mẫu đăng nhập', () => {
    cy.get('input#username').should('be.visible');
    cy.get('input#password').should('be.visible');
    cy.get('button[type="submit"]').should('be.visible');
    cy.contains('Hệ Thống Quản Lý Lớp Học').should('be.visible');
  });

  it('không điều hướng khi bỏ trống tên đăng nhập và mật khẩu', () => {
    cy.get('button[type="submit"]').click();
    // Vẫn ở lại trang đăng nhập (trình duyệt chặn do required, hoặc app báo lỗi)
    cy.location('pathname').should('eq', '/login');
  });

  it('đăng nhập thành công thì điều hướng đúng dashboard theo vai trò', () => {
    const user = { id: 2, username: 'gvcn.10a1', name: 'Cô Lê Minh Châu', role: 'GVCN', className: '10A1' };

    cy.intercept('POST', '**/api/auth/login', {
      statusCode: 200,
      body: { success: true, token: 'e2e-fake-jwt-token', user },
    }).as('loginRequest');

    cy.intercept('GET', '**/api/auth/me', { statusCode: 200, body: { success: true, user } }).as('authMe');
    cy.intercept('GET', '**/api/settings/permissions', { statusCode: 200, body: { success: true, data: {} } });

    cy.get('input#username').clear().type('gvcn.10a1');
    cy.get('input#password').clear().type('123456');
    cy.get('button[type="submit"]').click();

    cy.wait('@loginRequest');
    // GVCN phải được đưa về /gvcn/dashboard
    cy.location('pathname', { timeout: 20000 }).should('eq', '/gvcn/dashboard');
  });

  it('hiển thị thông báo lỗi khi sai thông tin đăng nhập', () => {
    cy.intercept('POST', '**/api/auth/login', {
      statusCode: 401,
      body: { success: false, message: 'Tên đăng nhập hoặc mật khẩu không chính xác.' },
    }).as('loginFail');

    cy.get('input#username').clear().type('sai.tai.khoan');
    cy.get('input#password').clear().type('sai-mat-khau');
    cy.get('button[type="submit"]').click();

    cy.wait('@loginFail');
    cy.location('pathname').should('eq', '/login');
    cy.contains(/không chính xác|thất bại|sai/i, { timeout: 15000 }).should('exist');
  });
});

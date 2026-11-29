/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: cypress/support/commands.js
 * Vai trò: Định Nghĩa Lệnh Cypress Tùy Biến (Custom Cypress Commands)
 * Kiến trúc: Tầng QA Automation
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead)
 * Ngày tạo: 29/11/2026
 * Jira: KAN-156 / KAN-171 / KAN-177
 * Mô tả:
 *   - `cy.loginAs(role, options)`: giả lập phiên đăng nhập của một trong 5 vai
 *     trò (BGH / GVCN / GV / HS / PH) bằng cách chèn sẵn localStorage theo
 *     đúng hợp đồng của AuthContext.jsx, đồng thời stub `/api/auth/me` và
 *     `/api/settings/permissions` để app không đăng xuất khi khôi phục phiên.
 *   - `cy.stubApiHealth()`: stub catch-all cho các API còn lại, giúp spec chạy
 *     độc lập với backend PostgreSQL.
 * ==============================================================================
 */

/**
 * Hồ sơ người dùng mẫu cho 5 vai trò, khớp đúng các tài khoản demo trong
 * LoginPage.jsx và các trường mà AuthContext/ProtectedRoute sử dụng.
 * @type {Object<string, Object>}
 */
const DEMO_USERS = {
  BGH: { id: 1, username: 'bgh.admin', name: 'Thầy Trần Quốc Bảo', role: 'BGH' },
  GVCN: { id: 2, username: 'gvcn.10a1', name: 'Cô Lê Minh Châu', role: 'GVCN', className: '10A1' },
  GV: { id: 3, username: 'gv.an', name: 'Thầy Nguyễn Văn An', role: 'GV' },
  HS: { id: 4, username: 'hs.anh', name: 'Em Nguyễn Thị Ánh', role: 'HS', className: '10A1', studentCode: 'HS001' },
  PH: { id: 5, username: 'ph.hs0001', name: 'Chị Nguyễn Thị Hương', role: 'PH', studentCode: 'HS001' },
};

/**
 * Stub toàn bộ API còn lại để spec không phụ thuộc backend.
 * LƯU Ý: Cypress dùng handler được định nghĩa SAU CÙNG khi nhiều intercept
 * cùng khớp một request — vì vậy catch-all này phải được gọi TRƯỚC các stub
 * cụ thể trong từng spec.
 */
Cypress.Commands.add('stubApiHealth', () => {
  cy.intercept('GET', '**/api/**', { statusCode: 200, body: { success: true, data: [] } });
  cy.intercept('POST', '**/api/**', { statusCode: 200, body: { success: true, data: {} } });
  cy.intercept('PUT', '**/api/**', { statusCode: 200, body: { success: true, data: {} } });
  cy.intercept('DELETE', '**/api/**', { statusCode: 200, body: { success: true } });
});

/**
 * Giả lập phiên đăng nhập và mở một tuyến đường của ứng dụng.
 *
 * @param {'BGH'|'GVCN'|'GV'|'HS'|'PH'} role Vai trò cần giả lập.
 * @param {{path?: string, user?: Object}} [options]
 *   path: tuyến đường cần mở (mặc định '/').
 *   user: ghi đè một phần hồ sơ người dùng mẫu.
 * @returns {Cypress.Chainable} Chainable của lần `cy.visit`.
 */
Cypress.Commands.add('loginAs', (role, options = {}) => {
  const baseUser = DEMO_USERS[role];
  if (!baseUser) throw new Error(`Vai trò không hợp lệ cho cy.loginAs: ${role}`);
  const user = { ...baseUser, ...(options.user || {}) };

  // 1) Catch-all trước để các stub cụ thể bên dưới được ưu tiên
  cy.stubApiHealth();

  // 2) Stub bắt buộc: khôi phục phiên + quyền — sai hai API này app sẽ logout
  cy.intercept('GET', '**/api/auth/me', {
    statusCode: 200,
    body: { success: true, user },
  }).as('authMe');
  cy.intercept('GET', '**/api/settings/permissions', {
    statusCode: 200,
    body: { success: true, data: {} },
  }).as('permissions');

  // 3) Chèn sẵn phiên vào localStorage TRƯỚC khi app khởi động
  return cy.visit(options.path || '/', {
    onBeforeLoad(win) {
      win.localStorage.setItem('htqllh_auth', JSON.stringify({ user, token: 'e2e-fake-jwt-token' }));
    },
  });
});

/**
 * Trả về hồ sơ người dùng mẫu của một vai trò (dùng trong assertion).
 * @param {'BGH'|'GVCN'|'GV'|'HS'|'PH'} role
 * @returns {Object}
 */
Cypress.Commands.add('demoUser', (role) => DEMO_USERS[role]);

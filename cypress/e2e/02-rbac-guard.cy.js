/**
 * ==============================================================================
 * Spec E2E: Phân quyền Tuyến đường (RBAC Route Guard)
 * Tệp: cypress/e2e/02-rbac-guard.cy.js
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead) — 29/11/2026
 * Jira: KAN-156 (PBI-39) — bảo vệ nhánh main bằng kiểm thử phân quyền
 * Mô tả:
 *   Kiểm chứng ProtectedRoute: chặn người chưa đăng nhập (→ /login) và chặn
 *   người sai vai trò (→ /unauthorized), đồng thời cho phép đúng vai trò đi qua.
 *   Đây là các ca hồi quy bảo mật quan trọng nhất của hệ thống (BOLA/IDOR).
 * ==============================================================================
 */

describe('RBAC — Bảo vệ tuyến đường theo vai trò', () => {
  it('người chưa đăng nhập bị đẩy về /login khi vào trang BGH', () => {
    cy.stubApiHealth();
    cy.visit('/bgh/dashboard');
    cy.location('pathname', { timeout: 20000 }).should('eq', '/login');
  });

  it('Học sinh (HS) bị chặn khỏi khu vực BGH', () => {
    cy.loginAs('HS', { path: '/bgh/dashboard' });
    cy.location('pathname', { timeout: 20000 }).should('eq', '/unauthorized');
  });

  it('Phụ huynh (PH) bị chặn khỏi trang quản trị hệ thống', () => {
    cy.loginAs('PH', { path: '/bgh/settings' });
    cy.location('pathname', { timeout: 20000 }).should('eq', '/unauthorized');
  });

  it('GVCN được truy cập dashboard chủ nhiệm của mình', () => {
    cy.loginAs('GVCN', { path: '/gvcn/dashboard' });
    cy.location('pathname').should('eq', '/gvcn/dashboard');
    // Layout đã xác thực hiển thị thương hiệu hệ thống
    cy.contains('Digital Campus HTQLLH', { timeout: 20000 }).should('exist');
  });

  it('BGH được truy cập khu vực quản trị', () => {
    cy.loginAs('BGH', { path: '/bgh/dashboard' });
    cy.location('pathname').should('eq', '/bgh/dashboard');
    cy.contains('Digital Campus HTQLLH', { timeout: 20000 }).should('exist');
  });
});

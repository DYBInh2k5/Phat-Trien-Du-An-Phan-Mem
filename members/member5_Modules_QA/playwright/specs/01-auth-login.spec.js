/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright/specs/01-auth-login.spec.js
 * Vai trò: Kiểm thử E2E Xác thực & Đăng nhập (Authentication E2E Spec)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA Lead) & Võ Duy Bình
 * Ngày tạo: 30/11/2026
 * Jira: KAN-156 (PBI-39)
 * ==============================================================================
 */

import { test, expect } from '@playwright/test';
import { stubApiHealth } from '../helpers/auth.js';

test.describe('01 — Xác thực & Đăng nhập (Playwright)', () => {
  test.beforeEach(async ({ page }) => {
    await stubApiHealth(page);
    await page.goto('/login');
  });

  test('hiển thị đầy đủ biểu mẫu đăng nhập', async ({ page }) => {
    await expect(page.locator('input#username')).toBeVisible();
    await expect(page.locator('input#password')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
    await expect(page.getByText('Hệ Thống Quản Lý Lớp Học')).toBeVisible();
  });

  test('không điều hướng khi bỏ trống tên đăng nhập và mật khẩu', async ({ page }) => {
    await page.locator('button[type="submit"]').click();
    expect(page.url()).toContain('/login');
  });

  test('đăng nhập thành công thì điều hướng đúng dashboard theo vai trò', async ({ page }) => {
    const user = { id: 2, username: 'gvcn.10a1', name: 'Cô Lê Minh Châu', role: 'GVCN', className: '10A1' };

    await page.route('**/api/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, token: 'e2e-fake-jwt-token', user }),
      });
    });

    await page.route('**/api/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, user }),
      });
    });

    await page.locator('input#username').fill('gvcn.10a1');
    await page.locator('input#password').fill('123456');
    await page.locator('button[type="submit"]').click();

    // GVCN phải được điều hướng về /gvcn/dashboard
    await expect(page).toHaveURL(/\/gvcn\/dashboard/);
  });
});

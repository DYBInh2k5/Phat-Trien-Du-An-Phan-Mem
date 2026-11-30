/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright/specs/02-rbac-guard.spec.js
 * Vai trò: Kiểm thử E2E Phân quyền Tuyến đường (RBAC Route Guard Spec)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA Lead) & Võ Duy Bình
 * Ngày tạo: 30/11/2026
 * Jira: KAN-156 (PBI-39) — Bảo vệ nhánh main chống lỗ hổng BOLA/IDOR
 * ==============================================================================
 */

import { test, expect } from '@playwright/test';
import { stubApiHealth, loginAs } from '../helpers/auth.js';

test.describe('02 — Phân quyền Tuyến đường (RBAC Guard)', () => {
  test('người chưa đăng nhập bị đẩy về /login khi vào trang BGH', async ({ page }) => {
    await stubApiHealth(page);
    await page.goto('/bgh/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });

  test('Học sinh (HS) bị chặn khỏi khu vực BGH', async ({ page }) => {
    await loginAs(page, 'HS', '/bgh/dashboard');
    await expect(page).toHaveURL(/\/unauthorized/);
  });

  test('Phụ huynh (PH) bị chặn khỏi trang quản trị hệ thống', async ({ page }) => {
    await loginAs(page, 'PH', '/bgh/settings');
    await expect(page).toHaveURL(/\/unauthorized/);
  });

  test('GVCN được truy cập dashboard chủ nhiệm của mình', async ({ page }) => {
    await loginAs(page, 'GVCN', '/gvcn/dashboard');
    await expect(page).toHaveURL(/\/gvcn\/dashboard/);
    await expect(page.getByText('Digital Campus HTQLLH')).toBeVisible();
  });

  test('BGH được truy cập khu vực quản trị', async ({ page }) => {
    await loginAs(page, 'BGH', '/bgh/dashboard');
    await expect(page).toHaveURL(/\/bgh\/dashboard/);
    await expect(page.getByText('Digital Campus HTQLLH')).toBeVisible();
  });
});

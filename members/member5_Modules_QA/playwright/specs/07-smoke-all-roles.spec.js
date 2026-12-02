/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright/specs/07-smoke-all-roles.spec.js
 * Vai trò: Kiểm thử Khói 5 Vai Trò Người Dùng (Smoke Test 5 Roles Spec)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA Lead) & Võ Duy Bình
 * Ngày tạo: 30/11/2026
 * Jira: KAN-156
 * ==============================================================================
 */

import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers/auth.js';

test.describe('07 — Kiểm thử khói 5 vai trò (Playwright)', () => {
  test('vai trò BGH vào được BGH dashboard', async ({ page }) => {
    await loginAs(page, 'BGH', '/bgh/dashboard');
    await expect(page).toHaveURL(/\/bgh\/dashboard/);
    await expect(page.getByText('Digital Campus HTQLLH')).toBeVisible();
  });

  test('vai trò GVCN vào được GVCN dashboard', async ({ page }) => {
    await loginAs(page, 'GVCN', '/gvcn/dashboard');
    await expect(page).toHaveURL(/\/gvcn\/dashboard/);
    await expect(page.getByText('Digital Campus HTQLLH')).toBeVisible();
  });

  test('vai trò GV vào được GV dashboard', async ({ page }) => {
    await loginAs(page, 'GV', '/gv/dashboard');
    await expect(page).toHaveURL(/\/gv\/dashboard/);
    await expect(page.getByText('Digital Campus HTQLLH')).toBeVisible();
  });

  test('vai trò HS vào được Sổ điểm học sinh', async ({ page }) => {
    await loginAs(page, 'HS', '/student/gradebook');
    await expect(page).toHaveURL(/\/student\/gradebook/);
    await expect(page.getByText('Digital Campus HTQLLH')).toBeVisible();
  });

  test('vai trò PH vào được Parent portal', async ({ page }) => {
    await loginAs(page, 'PH', '/parent/dashboard');
    await expect(page).toHaveURL(/\/parent\/dashboard/);
    await expect(page.getByText('Digital Campus HTQLLH')).toBeVisible();
  });
});

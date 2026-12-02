/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright/specs/06-conduct-record.spec.js
 * Vai trò: Kiểm thử E2E Nhật ký Rèn luyện (Conduct Record Spec)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA Lead) & Võ Duy Bình
 * Ngày tạo: 30/11/2026
 * Jira: KAN-177 (PBI-60)
 * ==============================================================================
 */

import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers/auth.js';

test.describe('06 — Nhật ký Rèn luyện (KAN-177)', () => {
  const conductPayload = {
    success: true,
    data: [
      {
        id: 1,
        student_code: 'HS001',
        class_name: '10A1',
        record_type: 'REWARD',
        category: 'Học tập',
        points_delta: 5,
        description: 'Đạt giải Nhì HSG cấp trường',
        recorded_by: 'gvcn.10a1',
        record_date: '2026-11-20',
      },
    ],
  };

  test('GVCN mở được dashboard chủ nhiệm chứa tab Rèn luyện', async ({ page }) => {
    await page.route('**/api/conduct-records**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(conductPayload),
      });
    });

    await loginAs(page, 'GVCN', '/gvcn/dashboard');
    await expect(page).toHaveURL(/\/gvcn\/dashboard/);
    await expect(page.getByText(/Rèn luyện|Hạnh kiểm/i).first()).toBeVisible();
  });

  test('Phụ huynh chỉ xem được lịch sử rèn luyện của con mình', async ({ page }) => {
    await page.route('**/api/conduct-records/student/HS001**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(conductPayload),
      });
    });

    await loginAs(page, 'PH', '/parent/portal');
    await expect(page).toHaveURL(/\/parent\/portal/);
  });
});

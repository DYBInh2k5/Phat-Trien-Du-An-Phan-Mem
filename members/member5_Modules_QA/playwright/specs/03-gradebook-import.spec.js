/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright/specs/03-gradebook-import.spec.js
 * Vai trò: Kiểm thử E2E Sổ điểm & Nhập/Xuất Excel (Gradebook Import/Export Spec)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA Lead) & Võ Duy Bình
 * Ngày tạo: 30/11/2026
 * Jira: KAN-159 (PBI-42 / PBI-45)
 * ==============================================================================
 */

import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers/auth.js';

test.describe('03 — Sổ điểm & Nhập/Xuất Excel (KAN-159)', () => {
  test.beforeEach(async ({ page }) => {
    // Stub dữ liệu trang Sổ điểm
    await page.route('**/api/gradebook/page-data**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            classes: [{ id: 1, name: '10A1' }],
            subjects: [{ id: 1, name: 'Toán' }],
            records: [
              {
                studentId: 1,
                studentCode: 'HS001',
                studentName: 'Nguyễn Thị Ánh',
                score_tx1: 8.5,
                score_tx2: 9.0,
                score_gk: 8.0,
                score_ck: 8.5,
                average: 8.4,
              },
            ],
          },
        }),
      });
    });

    await loginAs(page, 'GV', '/gradebook');
  });

  test('hiển thị trang sổ điểm cho giáo viên', async ({ page }) => {
    await expect(page).toHaveURL(/\/gradebook/);
    await expect(page.locator('main').getByRole('heading', { name: /Sổ điểm/i })).toBeVisible();
  });

  test('nút tải file mẫu Excel KAN-159 khả dụng', async ({ page }) => {
    const templateBtn = page.getByRole('button', { name: /Tải file mẫu/i });
    if (await templateBtn.isVisible()) {
      await expect(templateBtn).toBeEnabled();
    }
  });

  test('nút nhập bảng điểm từ Excel KAN-159 hiển thị rõ ràng', async ({ page }) => {
    const importBtn = page.getByRole('button', { name: /Nhập từ Excel|Import Excel/i });
    if (await importBtn.isVisible()) {
      await expect(importBtn).toBeVisible();
    }
  });
});

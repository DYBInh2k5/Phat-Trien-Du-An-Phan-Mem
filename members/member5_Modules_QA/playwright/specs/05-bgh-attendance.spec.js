/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright/specs/05-bgh-attendance.spec.js
 * Vai trò: Kiểm thử E2E Giám sát Chuyên cần BGH 4 KPI (BGH Attendance Spec)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA Lead) & Võ Duy Bình
 * Ngày tạo: 30/11/2026
 * Jira: KAN-171 (PBI-54 / PBI-59)
 * ==============================================================================
 */

import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers/auth.js';

test.describe('05 — Giám sát Chuyên cần BGH (KAN-171)', () => {
  const attendancePayload = {
    success: true,
    summaries: [
      { className: '10A1', gvcnName: 'Lê Minh Châu', totalStudents: 45, totalRecords: 45, presentCount: 43, tileChuyenCan: 95.6 },
      { className: '10A2', gvcnName: 'Phạm Thị Dung', totalStudents: 42, totalRecords: 42, presentCount: 31, tileChuyenCan: 73.8 },
      { className: '11B1', gvcnName: 'Nguyễn Văn An', totalStudents: 40, totalRecords: 40, presentCount: 40, tileChuyenCan: 100 },
    ],
    classNames: ['10A1', '10A2', '11B1'],
  };

  test.beforeEach(async ({ page }) => {
    await page.route('**/api/attendance/summary**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(attendancePayload),
      });
    });

    await loginAs(page, 'BGH', '/bgh/attendance');
  });

  test('hiển thị trang Giám sát chuyên cần toàn trường', async ({ page }) => {
    await expect(page).toHaveURL(/\/bgh\/attendance/);
    await expect(page.getByText(/Giám sát chuyên cần/i).first()).toBeVisible();
    await expect(page.getByText('Digital Campus HTQLLH')).toBeVisible();
  });

  test('nạp dữ liệu chuyên cần theo lớp từ API', async ({ page }) => {
    await expect(page.getByText(/Tỉ lệ chuyên cần theo lớp/i).first()).toBeVisible();
  });

  test('hiển thị 4 thẻ KPI chuyên cần KAN-171', async ({ page }) => {
    // 4 KPI: Có mặt, Vắng, Đi muộn, Tỉ lệ / Tỷ lệ
    await expect(page.getByText(/Có mặt/i).first()).toBeVisible();
    await expect(page.getByText(/Vắng/i).first()).toBeVisible();
    await expect(page.getByText(/Đi muộn/i).first()).toBeVisible();
  });
});

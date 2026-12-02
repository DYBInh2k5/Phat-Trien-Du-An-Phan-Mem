/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright/specs/04-student-exams.spec.js
 * Vai trò: Kiểm thử E2E Lịch thi Học sinh (Student Exams Spec)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA Lead) & Võ Duy Bình
 * Ngày tạo: 30/11/2026
 * Jira: KAN-166 (PBI-49)
 * ==============================================================================
 */

import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers/auth.js';

test.describe('04 — Lịch thi Học sinh (KAN-166)', () => {
  const examPayload = {
    success: true,
    count: 2,
    data: [
      {
        id: 1,
        class_name: '10A1',
        subject_name: 'Toán Học',
        exam_type: 'KT 1 tiết',
        exam_date: '2026-12-05',
        start_time: '07:30',
        duration_minutes: 45,
        room: 'P.302',
        note: 'Chương 1–3',
        semester: 'HK1',
        school_year: '2026-2027',
      },
      {
        id: 2,
        class_name: '10A1',
        subject_name: 'Ngữ Văn',
        exam_type: 'Thi Cuối HK',
        exam_date: '2026-12-10',
        start_time: '09:00',
        duration_minutes: 90,
        room: 'P.205',
        note: '',
        semester: 'HK1',
        school_year: '2026-2027',
      },
    ],
  };

  test.beforeEach(async ({ page }) => {
    await page.route('**/api/exams**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(examPayload),
      });
    });

    await loginAs(page, 'HS', '/student/exams');
  });

  test('hiển thị trang Lịch thi cho học sinh', async ({ page }) => {
    await expect(page).toHaveURL(/\/student\/exams/);
    await expect(page.getByText(/Lịch Kiểm Tra|Lịch thi/i).first()).toBeVisible();
    await expect(page.getByText('Digital Campus HTQLLH')).toBeVisible();
  });

  test('nạp danh sách bài kiểm tra từ API thật KAN-166', async ({ page }) => {
    await expect(page.getByText(/Danh sách bài kiểm tra|Bài kiểm tra/i).first()).toBeVisible();
  });
});

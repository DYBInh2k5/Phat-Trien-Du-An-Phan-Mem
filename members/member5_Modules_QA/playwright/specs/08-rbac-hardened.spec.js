/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright/specs/08-rbac-hardened.spec.js
 * Vai trò: Kiểm thử E2E Hồi quy cho các bản vá SIẾT PHÂN QUYỀN (Hardened RBAC)
 * Kiến trúc: Tầng QA Automation — Playwright E2E (giao diện thật, API stub)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead)
 * Ngày tạo: 14/12/2026
 * Jira: KAN-199 / PBI-81
 *
 * MỤC TIÊU NGHIỆP VỤ
 *   Member3 vừa siết quyền một loạt endpoint quản trị:
 *     - POST / DELETE /api/schedules          → chỉ BGH
 *     - POST /api/reports/bgh/approve         → chỉ BGH
 *     - POST /api/reports/bgh/lock-all        → chỉ BGH
 *     - POST /api/gradebook/lock              → BGH / GVCN / GV (không HS, PH)
 *     - GET  /api/cron/daily-alerts           → CRON_SECRET hoặc JWT BGH
 *   Ở tầng giao diện, các bản vá này thể hiện qua hai lớp:
 *     1. ProtectedRoute chặn vai trò không hợp lệ → điều hướng /unauthorized.
 *     2. Trang quản trị chỉ hiển thị nút hành động cho đúng vai trò.
 *   Spec này khóa lại cả hai lớp để tránh hồi quy (regression).
 *
 * GHI CHÚ KỸ THUẬT
 *   - Không cần Backend/CSDL: toàn bộ API được stub qua page.route().
 *   - Dùng tiện ích loginAs() của playwright/helpers/auth.js để giả lập 5 vai trò.
 * ==============================================================================
 */

import { test, expect } from '@playwright/test';
import { stubApiHealth, loginAs } from '../helpers/auth.js';

/**
 * Stub riêng cho Trung tâm Báo cáo (BGH).
 *
 * Vì sao cần stub riêng thay vì stubApiHealth():
 *   BGHReportCenterPage tính toán tiến độ chốt sổ từ mảng `gradeBookList`
 *   (closureStats.approved === closureStats.total) để bật nút "Khóa sổ toàn
 *   trường". Nếu trả mảng rỗng thì nút luôn bị disable và ca kiểm thử nút
 *   không có ý nghĩa. Stub dưới đây trả 2 lớp đều đã "approved" để nút bật.
 *
 * @param {import('@playwright/test').Page} page Trang Playwright.
 * @returns {Promise<void>}
 */
async function stubReportCenterReady(page) {
  await page.route('**/api/reports/bgh**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        // 2 lớp đã ký duyệt → approved = total = 2 → nút khóa sổ được bật
        gradeBookList: [
          { classId: 1, className: '10A1', status: 'approved', submittedAt: '2026-12-01', approvedAt: '2026-12-02' },
          { classId: 2, className: '10A2', status: 'approved', submittedAt: '2026-12-01', approvedAt: '2026-12-02' },
        ],
        hoclucByGrade: [],
        classNames: ['10A1', '10A2'],
        avgBySubject: [],
        submissionRate: [],
        scoreDistribution: [],
      }),
    });
  });
}

test.describe('08 — RBAC siết chặt cho các API quản trị (KAN-199)', () => {
  // ─── NHÓM 1: Chặn truy cập trái quyền ở tầng tuyến đường ─────────────────
  // Đây là hồi quy quan trọng nhất: nếu ProtectedRoute bị nới lỏng, HS/PH có
  // thể mở được màn hình xếp thời khóa biểu hoặc trung tâm báo cáo.

  test('Học sinh bị chặn khỏi trang Xếp Thời Khóa Biểu của BGH', async ({ page }) => {
    await stubApiHealth(page);
    await loginAs(page, 'HS', '/bgh/schedule-admin');
    await expect(page).toHaveURL(/\/unauthorized/);
  });

  test('Phụ huynh bị chặn khỏi Trung tâm Báo cáo của BGH', async ({ page }) => {
    await stubApiHealth(page);
    await loginAs(page, 'PH', '/bgh/reports');
    await expect(page).toHaveURL(/\/unauthorized/);
  });

  test('Giáo viên bộ môn bị chặn khỏi Trung tâm Báo cáo của BGH', async ({ page }) => {
    await stubApiHealth(page);
    await loginAs(page, 'GV', '/bgh/reports');
    await expect(page).toHaveURL(/\/unauthorized/);
  });

  // ─── NHÓM 2: BGH vào được và thấy đúng công cụ quản trị ──────────────────

  test('BGH mở được trang Xếp Thời Khóa Biểu', async ({ page }) => {
    await stubApiHealth(page);
    await loginAs(page, 'BGH', '/bgh/schedule-admin');
    await expect(page).toHaveURL(/\/bgh\/schedule-admin/);
    // exact: true là bắt buộc — MainLayout Header cũng render một <h1> cùng chữ
    // nhưng viết hoa khác ("Xếp thời khóa biểu") nên locator không exact sẽ
    // khớp 2 phần tử và Playwright báo strict mode violation.
    await expect(page.getByRole('heading', { name: 'Xếp Thời Khóa Biểu', exact: true })).toBeVisible();
  });

  test('BGH mở được Trung tâm Báo cáo', async ({ page }) => {
    await stubReportCenterReady(page);
    await loginAs(page, 'BGH', '/bgh/reports');
    await expect(page).toHaveURL(/\/bgh\/reports/);
    // Tương tự: Header có "Trung tâm báo cáo thống kê" → phải exact mới trúng
    // đúng <h1> của trang BCHReportCenterPage.
    await expect(page.getByRole('heading', { name: 'Trung tâm Báo cáo', exact: true })).toBeVisible();
  });

  // ─── NHÓM 3: Nút "Khóa sổ toàn trường" — thao tác chỉ BGH được thấy ──────
  // Tương ứng endpoint POST /api/reports/bgh/lock-all vừa được siết requireBGH.

  test('BGH thấy nút Khóa sổ toàn trường khi mọi lớp đã ký duyệt', async ({ page }) => {
    await stubReportCenterReady(page);
    await loginAs(page, 'BGH', '/bgh/reports');

    const lockBtn = page.getByRole('button', { name: /Khóa sổ toàn trường/i });
    await expect(lockBtn).toBeVisible();
    await expect(lockBtn).toBeEnabled();
  });

  test('BGH mở được hộp thoại xác nhận khóa sổ toàn trường', async ({ page }) => {
    await stubReportCenterReady(page);
    await loginAs(page, 'BGH', '/bgh/reports');

    await page.getByRole('button', { name: /Khóa sổ toàn trường/i }).click();
    await expect(page.getByText('Xác nhận khóa sổ toàn trường')).toBeVisible();
  });

  test('GVCN không thấy nút Khóa sổ toàn trường (chỉ BGH có quyền)', async ({ page }) => {
    await stubReportCenterReady(page);
    // GVCN bị chặn ngay ở tuyến đường nên không thể mở trang báo cáo;
    // ca này ghi nhận hành vi phòng thủ theo chiều sâu (defense in depth).
    await loginAs(page, 'GVCN', '/bgh/reports');
    await expect(page).toHaveURL(/\/unauthorized/);
  });
});

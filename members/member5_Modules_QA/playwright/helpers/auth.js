/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright/helpers/auth.js
 * Vai trò: Tiện Ích Giả Lập Đăng Nhập & Chặn Mock API Playwright (Playwright Auth Helper)
 * Kiến trúc: Tầng QA Automation
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Member 5 QA/QC Lead & Võ Duy Bình PM)
 * Ngày tạo: 30/11/2026
 * Mô tả:
 *   - Định nghĩa hồ sơ người dùng mẫu 5 vai trò (BGH, GVCN, GV, HS, PH).
 *   - Chèn sẵn token vào localStorage trước khi mở trang (addInitScript).
 *   - Stub API qua page.route() giúp kiểm thử giao diện độc lập với database.
 * ==============================================================================
 */

export const DEMO_USERS = {
  BGH: { id: 1, username: 'bgh.admin', name: 'Thầy Trần Quốc Bảo', role: 'BGH' },
  GVCN: { id: 2, username: 'gvcn.10a1', name: 'Cô Lê Minh Châu', role: 'GVCN', className: '10A1' },
  GV: { id: 3, username: 'gv.an', name: 'Thầy Nguyễn Văn An', role: 'GV' },
  HS: { id: 4, username: 'hs.anh', name: 'Em Nguyễn Thị Ánh', role: 'HS', className: '10A1', studentCode: 'HS001' },
  PH: { id: 5, username: 'ph.hs0001', name: 'Chị Nguyễn Thị Hương', role: 'PH', studentCode: 'HS001' },
};

/**
 * Stub toàn bộ API phụ trợ để ứng dụng hoạt động trơn tru không phụ thuộc server
 * @param {import('@playwright/test').Page} page
 */
export async function stubApiHealth(page) {
  await page.route('**/api/**', async (route) => {
    // Chỉ xử lý nếu chưa được các route cụ thể khác bắt
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: {} }),
      });
    }
  });
}

/**
 * Giả lập đăng nhập theo vai trò và điều hướng tới đường dẫn mong muốn
 * @param {import('@playwright/test').Page} page
 * @param {'BGH'|'GVCN'|'GV'|'HS'|'PH'} role
 * @param {string} [path='/']
 * @param {Object} [overrides={}]
 */
export async function loginAs(page, role, path = '/', overrides = {}) {
  const baseUser = DEMO_USERS[role];
  if (!baseUser) throw new Error(`Vai trò không hợp lệ: ${role}`);
  const user = { ...baseUser, ...overrides };

  // 1. Chặn các API bắt buộc để khôi phục phiên (AuthContext & ProtectedRoute)
  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, user }),
    });
  });

  await page.route('**/api/settings/permissions', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: {} }),
    });
  });

  // 2. Chèn sẵn localStorage trước khi ứng dụng React mount
  await page.addInitScript(({ user }) => {
    window.localStorage.setItem('htqllh_auth', JSON.stringify({ user, token: 'e2e-fake-jwt-token' }));
  }, { user });

  // 3. Điều hướng tới trang mục tiêu
  await page.goto(path);
}

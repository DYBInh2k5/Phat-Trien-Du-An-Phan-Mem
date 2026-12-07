/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/playwright.config.js
 * Vai trò: Cấu hình Bộ Kiểm Thử E2E Tự Động Playwright Của Member 5 (QA Lead)
 * Kiến trúc: Tầng QA Automation
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead) & Võ Duy Bình
 * Ngày tạo: 30/11/2026
 * Mô tả:
 *   - Quản lý toàn bộ cấu hình Playwright tập trung trong thư mục member5_Modules_QA.
 *   - Tương thích trực tiếp với Playwright Test Extension trên VS Code / IDE.
 *   - Sử dụng Google Chrome (channel: 'chrome') có sẵn trên hệ điều hành.
 *   - Tự động chạy máy chủ Vite preview (cổng 5173) khi kiểm thử.
 *   - Xuất báo cáo HTML độc lập tại members/member5_Modules_QA/playwright-report.
 * ==============================================================================
 */

import { defineConfig, devices } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  // Thư mục chứa các tệp kiểm thử Playwright E2E của Member 5
  testDir: path.join(__dirname, 'playwright/specs'),

  // Thời gian tối đa cho 1 ca kiểm thử: 30 giây
  timeout: 30000,

  // Thời gian chờ cho các lệnh kỳ vọng (expect assertions): 10 giây
  expect: {
    timeout: 10000,
  },

  // Chạy các tệp test song song
  fullyParallel: true,

  // Số lần thử lại nếu có ca test chập chờn
  retries: process.env.CI ? 1 : 0,

  // Workers
  workers: process.env.CI ? 2 : undefined,

  // Xuất báo cáo kiểm thử vào thư mục của member5
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(__dirname, 'playwright-report'), open: 'never' }],
  ],

  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173',
    // Trên CI (Linux) dùng Chromium cài qua Playwright; ở máy local Windows dùng Google Chrome
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 900 },
  },

  projects: [
    {
      name: process.env.CI ? 'Chromium' : 'Google Chrome',
      use: {
        ...devices['Desktop Chrome'],
        channel: process.env.CI ? undefined : 'chrome',
      },
    },
  ],

  // Tự động khởi động Vite Preview server nếu chưa chạy
  webServer: {
    command: 'npm run preview -- --port 5173 --host 127.0.0.1',
    url: 'http://127.0.0.1:5173',
    cwd: path.resolve(__dirname, '../member2_Frontend'),
    reuseExistingServer: true,
    timeout: 120000,
  },
});

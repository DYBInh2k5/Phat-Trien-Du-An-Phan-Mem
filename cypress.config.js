/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: cypress.config.js
 * Vai trò: Cấu hình Bộ Kiểm Thử Đầu Cuối (End-to-End Test Configuration)
 * Kiến trúc: Tầng QA Automation (Cypress 16 + Vite Preview server)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead)
 * Ngày tạo: 29/11/2026
 * Jira: KAN-156 (PBI-39) / KAN-171 (PBI-54)
 * Mô tả:
 *   - baseUrl trỏ tới Vite preview (mặc định cổng 5173) để kiểm thử trên
 *     chính bản build tĩnh, ổn định hơn dev server.
 *   - Spec E2E đặt tại cypress/e2e, mỗi tệp phủ một nhóm PBI.
 *   - Tắt video để giảm dung lượng artifact CI, chỉ giữ ảnh chụp khi lỗi.
 * ==============================================================================
 */

import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    // Địa chỉ ứng dụng frontend khi chạy kiểm thử (Vite preview hoặc dev)
    baseUrl: process.env.CYPRESS_baseUrl || 'http://localhost:5173',

    // Vị trí các tệp spec kiểm thử đầu cuối
    specPattern: 'cypress/e2e/**/*.cy.js',

    // Tệp nạp lệnh dùng chung (cy.loginAs, stub API…)
    supportFile: 'cypress/support/e2e.js',

    // Mỗi lần chạy lại spec tối đa 1 lần khi CI chập chờn mạng
    retries: { runMode: 1, openMode: 0 },

    // Không quay video để artifact CI nhẹ; giữ ảnh chụp khi thất bại
    video: false,
    screenshotOnRunFailure: true,

    // Ảnh chụp màn hình: mỗi ca kiểm thử đều được chụp (xem afterEach trong
    // cypress/support/e2e.js) để làm bằng chứng nghiệm thu trong TESTING.md.
    // Ghi thẳng vào thư mục của member5 để .md và ảnh nằm cùng chỗ bàn giao.
    screenshotsFolder: 'members/member5_Modules_QA/testing-screenshots',
    trashAssetsBeforeRuns: true,

    viewportWidth: 1440,
    viewportHeight: 900,

    // Chờ tối đa 10s cho phần tử xuất hiện (máy CI chậm hơn máy dev)
    defaultCommandTimeout: 10000,
    pageLoadTimeout: 60000,
    requestTimeout: 15000,

    setupNodeEvents(_on, _config) {
      // Không cần plugin bổ sung ở thời điểm hiện tại
    },
  },
});

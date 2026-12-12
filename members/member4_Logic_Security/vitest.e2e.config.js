import { defineConfig } from 'vitest/config';

/**
 * E2E hộp đen: gọi HTTP thật tới server đang chạy (E2E_BASE_URL, mặc định http://localhost:4999).
 * Chạy tuần tự trong MỘT file vì các kịch bản dùng chung dữ liệu theo thứ tự nghiệp vụ.
 *   npm run test:e2e
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/e2e/run.e2e.js'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});

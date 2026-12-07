import { afterAll } from 'vitest';
import { writeReport } from './lib/client.js';
import platform from './scenarios/01-platform.js';
import auth from './scenarios/02-auth.js';
import rbacMatrix from './scenarios/03-rbac-matrix.js';
import schoolYearFlow from './scenarios/04-school-year-flow.js';
import security from './scenarios/05-security.js';
import concurrency from './scenarios/06-concurrency-load.js';
import rateLimit from './scenarios/07-rate-limit.js';
import schoolYearSwitch from './scenarios/08-school-year-switch.js';
import catalogMaintenance from './scenarios/09-catalog-maintenance.js';
import notifications from './scenarios/10-notifications.js';

/**
 * E2E hộp đen trên server THẬT. Chuẩn bị:
 *   1) E2E_DATABASE_URL=postgres://...localhost.../htqllh_e2e npm run e2e:prepare
 *   2) chạy server trỏ vào database đó (PORT=4999, DEMO_MODE=true)
 *   3) npm run test:e2e        (đổi đích: E2E_BASE_URL=http://host:port)
 * Thứ tự quan trọng: kịch bản sau dùng phiên đăng nhập / dữ liệu của kịch bản trước; rate limit chạy cuối.
 */
platform();
auth();
rbacMatrix();
schoolYearFlow();
security();
concurrency();
catalogMaintenance();
notifications();
schoolYearSwitch();
rateLimit();

afterAll(() => {
  const report = writeReport();
  process.stdout.write(
    `\nE2E: ${report.totalRequests} request / ${report.distinctEndpoints} endpoint, p50 ${report.overall.p50}ms, p95 ${report.overall.p95}ms, vi phạm contract: ${report.contractViolations.length}
Báo cáo chi tiết: .tmp/e2e-report.json
`,
  );
});

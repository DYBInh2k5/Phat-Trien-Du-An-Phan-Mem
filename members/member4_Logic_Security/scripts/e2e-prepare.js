// Chuẩn bị database cho E2E: reset -> migrate -> seed demo (dữ liệu biết trước, chạy lại được).
//   E2E_DATABASE_URL=postgres://postgres@localhost:54329/htqllh_e2e npm run e2e:prepare
// Chỉ chấp nhận database local (localhost/127.0.0.1) để không bao giờ xóa nhầm Neon/production.
import { execFileSync } from 'node:child_process';

const url = process.env.E2E_DATABASE_URL;
if (!url) {
  console.error(
    'Thiếu E2E_DATABASE_URL (database RIÊNG cho E2E, ví dụ postgres://postgres@localhost:54329/htqllh_e2e)',
  );
  process.exit(1);
}
const { hostname } = new URL(url);
if (!['localhost', '127.0.0.1', '::1'].includes(hostname)) {
  console.error(`Từ chối: E2E chỉ chạy trên database local, không phải ${hostname}`);
  process.exit(1);
}
const env = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: url,
  DIRECT_DATABASE_URL: url,
  ADMIN_PASSWORD: process.env.E2E_ADMIN_PASSWORD ?? 'E2e@Admin2026',
  DEMO_PASSWORD: process.env.E2E_DEMO_PASSWORD ?? 'Demo@12345',
};
for (const args of [
  ['scripts/db-reset.js', '--yes'],
  ['scripts/migrate.js', 'up'],
  ['scripts/seed.js', '--demo'],
]) {
  execFileSync(process.execPath, args, { env, stdio: 'inherit' });
}

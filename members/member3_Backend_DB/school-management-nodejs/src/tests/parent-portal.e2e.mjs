/** Tầng kiểm thử trình duyệt. Kiểm tra chuyển hồ sơ và thu hồi quyền ở cổng phụ huynh.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * Kiểm thử Chrome cho cổng phụ huynh, sử dụng API Express và PostgreSQL thử nghiệm.
 * Nhóm HTQLLH / Codex, 12/12/2026. Chạy từ thư mục gốc trên cụm dữ liệu dùng một lần.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

assert.equal(process.env.PSM_TEST_DB, '1');
assert.equal(process.env.DB_HOST, '127.0.0.1');
assert.equal(process.env.DB_PORT, '55439');
assert.ok(!process.env.DATABASE_URL);
process.env.JWT_SECRET = randomUUID();
process.env.VERCEL = '1';
const api = 'http://127.0.0.1:58081/api';
process.env.VITE_API_BASE_URL = api;
const { default: app } = await import('../../server.js');
const { pool } = await import('../config/db.js');
const { ParentManagementRepository } = await import('../repositories/ParentManagementRepository.js');
const frontend = resolve('members/member2_Frontend');
const requireFrontend = createRequire(pathToFileURL(resolve(frontend, 'package.json')));
const { createServer } = await import(pathToFileURL(requireFrontend.resolve('vite/package.json').replace(/package\.json$/, 'dist/node/index.js')));
const repo = new ParentManagementRepository();
const key = randomUUID().slice(0, 8);
const actor = { username: 'qa', role: 'BGH', id: null };
const codes = ['A' + key, 'B' + key];
const password = randomUUID();
const username = 'ph' + key;
const server = app.listen(58081, '127.0.0.1');
const vite = await createServer({ root: frontend, server: { host: '127.0.0.1', port: 55173, strictPort: true } });
let browser;
try {
  await vite.listen();
  for (const code of codes) await pool.query('INSERT INTO students(student_code,full_name) VALUES ($1,$1)', [code]);
  const parent = await repo.create({ username, password, fullName: 'QA', email: username + '@example.invalid',
    links: codes.map(studentCode => ({ studentCode })) }, actor);
  const login = await fetch(api + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, role: 'PH' }) });
  const auth = await login.json();
  assert.ok(auth.token);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const page = await browser.newPage();
  await page.addInitScript(session => localStorage.setItem('htqllh_auth', JSON.stringify(session)), { user: auth.user, token: auth.token });
  await page.goto('http://127.0.0.1:55173/parent/dashboard');
  const select = page.getByRole('combobox', { name: /Học sinh đang xem/ });
  await select.selectOption(codes[1]);
  await page.reload();
  assert.equal(await select.inputValue(), codes[1]);
  /**
   * Gọi API bảng điểm cho hồ sơ phụ huynh đang kiểm tra ở hai thời điểm cấp và thu hồi quyền.
   * @returns {Promise<Response>} Phản hồi HTTP của bảng điểm.
   */
  const grades = () => fetch(api + '/gradebook?studentCode=' + codes[1], { headers: { Authorization: 'Bearer ' + auth.token } });
  assert.equal((await grades()).status, 200);
  await repo.transaction(db => repo.changeLink(db, parent.id, codes[1], {}, 'unlink', actor));
  assert.equal((await grades()).status, 403);
  await page.reload();
  await page.getByRole('button', { name: 'Xem học sinh còn quyền truy cập' }).click();
  assert.equal(await select.inputValue(), codes[0]);
  console.log('PASS chuyển con, tải lại, thu hồi quyền trong phiên và chọn con còn quyền.');
} finally {
  await browser?.close();
  await vite.close();
  server.close();
  await pool.end();
}

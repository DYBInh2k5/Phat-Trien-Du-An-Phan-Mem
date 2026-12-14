/** Tầng kiểm thử Node.js. Xác nhận phạm vi tra cứu theo phân công của giáo viên.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * Kiểm thử tích hợp HTTP cho phân quyền trường học, webhook và thu hồi phiên.
 * Tầng kiểm thử backend · Nhóm dự án · cập nhật 13/12/2026.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';

test('Phân công giảng dạy, quyền phụ huynh, chữ ký thanh toán và đăng xuất qua HTTP', {
  skip: process.env.PHASE1_TEST_DB !== '1',
}, async t => {
  // Chỉ tạo dữ liệu tổng hợp trong cụm PostgreSQL kiểm thử riêng.
  process.env.JWT_SECRET = randomUUID();
  process.env.PAYMENT_WEBHOOK_SECRET = randomUUID();
  process.env.VERCEL = '1';
  const { pool } = await import('../config/db.js');
  assert.equal(pool.options.host, '127.0.0.1');
  assert.equal(String(pool.options.port), '55439');
  assert.ok(!pool.options.connectionString);
  const { default: app } = await import('../../server.js');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const tag = randomUUID().slice(0, 8);
  const className = 'A' + tag;
  const studentCode = 'S' + tag;
  const teacher = 'gv' + tag;
  const parent = 'ph' + tag;
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await pool.query('DELETE FROM attendances WHERE student_code=$1', [studentCode]);
    await pool.query('DELETE FROM schedule_templates WHERE class_id=$1', [className]);
    await pool.query('DELETE FROM students WHERE student_code=$1', [studentCode]);
    await pool.query('DELETE FROM users WHERE username IN ($1,$2)', [teacher, parent]);
    await pool.end();
  });
  const { rows } = await pool.query(`INSERT INTO users(username,password,role,full_name)
    VALUES ($1,'disabled','GV',$1),($2,'disabled','PH',$2) RETURNING id,username,role`, [teacher, parent]);
  await pool.query('INSERT INTO students(student_code,full_name,class_name) VALUES($1,$1,$2)', [studentCode, className]);
  await pool.query('INSERT INTO schedule_templates(class_id,day_of_week,period,teacher_name) VALUES($1,1,1,$2)', [className, teacher]);
  const [gv, ph] = rows.map(user => jwt.sign({ ...user, tv: 0 }, process.env.JWT_SECRET, { expiresIn: '1m' }));
  /**
   * Gọi máy chủ kiểm thử bằng phiên tương ứng với vai trò của ca chạy.
   * @param {string} path - Đường dẫn API tương đối.
   * @param {string} token - Token của phiên thử nghiệm.
   * @param {string} [method="GET"] - Phương thức HTTP.
   * @param {string} [body] - JSON đã tuần tự hóa.
   * @param {Object} [headers] - Các header bổ sung cho yêu cầu.
   * @returns {Promise<Response>} Phản hồi từ máy chủ thử nghiệm.
   * @throws {Error} Khi không gửi được yêu cầu.
   */
  const request = (path, token, method = 'GET', body, headers = {}) => fetch(
    'http://127.0.0.1:' + server.address().port + '/api' + path,
    { method, body, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', ...headers } },
  );
  assert.deepEqual(await (await request('/classes/teaching', gv)).json(), [{ class_name: className }]);
  const roster = await (await request('/students', gv)).json();
  assert.equal(roster.length, 1);
  assert.equal(roster[0].studentCode ?? roster[0].student_code, studentCode);
  assert.deepEqual(await (await request('/students?className=other', gv)).json(), []);
  assert.equal((await request('/students', ph)).status, 403);
  assert.equal((await request('/attendance/summary', gv)).status, 403);
  assert.equal((await request('/attendance/save', gv, 'POST', JSON.stringify({ className, studentCode, period: 0 }))).status, 403);
  assert.equal((await request('/attendance/save', gv, 'POST', JSON.stringify({ className, studentCode, period: 1, attDate: '2026-12-10' }))).status, 200);
  assert.equal((await request('/communication/notifications', ph, 'POST', '{}')).status, 403);
  const body = JSON.stringify({ transferType: 'out' });
  const headers = { authorization: 'Apikey ' + (process.env.SEPAY_API_KEY ?? '') };
  assert.equal((await request('/tuition/webhook', '', 'POST', body, headers)).status, 401);
  headers['x-signature'] = createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET).update(body).digest('hex');
  assert.equal((await request('/tuition/webhook', '', 'POST', body, headers)).status, 200);
  assert.equal((await request('/auth/logout', gv, 'POST')).status, 204);
  assert.equal((await request('/classes/teaching', gv)).status, 401);
});

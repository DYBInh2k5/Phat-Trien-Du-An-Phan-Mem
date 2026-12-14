/**
 * Kiểm thử hồi quy học kỳ, hồ sơ mới, quyền PH và chuyên cần trên PostgreSQL cô lập.
 * Tầng kiểm thử backend, Nhóm HTQLLH / Codex, 13/12/2026.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import bcrypt from 'bcryptjs';

test('Luồng tạo tài khoản, đổi kỳ, đếm buổi và duyệt đơn nghỉ qua HTTP', {
  skip: process.env.KAN_TEST_DB !== '1',
}, async (t) => {
  process.env.JWT_SECRET = randomUUID();
  process.env.VERCEL = '1';
  process.env.ENABLE_PAYMENT_SANDBOX = 'false';
  const { pool } = await import('../config/db.js');
  assert.equal(pool.options.host, '127.0.0.1');
  assert.equal(pool.options.port, 55439);
  assert.equal(pool.options.database, 'postgres');
  assert.ok(!pool.options.connectionString);
  const { default: app } = await import('../../server.js');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const tag = randomUUID().slice(0, 7);
  const className = 'QA-' + tag;
  const adminName = 'admin-' + tag;
  const studentName = 'student-' + tag;
  const parentName = 'parent-' + tag;
  const teacherName = 'teacher-' + tag;
  const password = randomUUID();
  const codes = [];
  const originalTerm = (await pool.query('SELECT id FROM academic_terms WHERE is_current')).rows[0];
  let termId;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    try {
      if (termId) {
        await pool.query('DELETE FROM academic_terms WHERE id=$1', [termId]);
        if (originalTerm) await pool.query("UPDATE academic_terms SET is_current=true,status='ACTIVE' WHERE id=$1", [originalTerm.id]);
      }
      await pool.query('DELETE FROM notifications WHERE $1=ANY(recipients)', [parentName]);
      await pool.query('DELETE FROM attendances WHERE student_code=ANY($1)', [codes]);
      await pool.query('DELETE FROM leave_requests WHERE student_code=ANY($1)', [codes]);
      await pool.query('DELETE FROM parent_students WHERE student_code=ANY($1)', [codes]);
      await pool.query('DELETE FROM school_classes WHERE class_name=$1', [className]);
      await pool.query('DELETE FROM users WHERE username=ANY($1)', [[adminName, studentName, parentName, teacherName]]);
      await pool.query('DELETE FROM students WHERE student_code=ANY($1)', [codes]);
    } finally {
      await pool.end();
    }
  });

  /**
   * Gọi điểm vào HTTP của ứng dụng và đối chiếu kết quả.
   * @param {string} path - Đường dẫn nghiệp vụ.
   * @param {Object} options - Phiên, phương thức và nội dung yêu cầu.
   * @returns {Promise<Object>} Nội dung trả về.
   */
  async function request(path, { token, body, method = 'GET', status = 200 } = {}) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    const payload = await response.text();
    assert.equal(response.status, status, method + ' ' + path + ' ' + payload.slice(0, 200));
    return response.headers.get('content-type')?.includes('json') ? JSON.parse(payload) : payload;
  }

  /**
   * Đăng nhập tài khoản thử nghiệm bằng mật khẩu vừa tạo.
   * @param {string} username - Tài khoản thử.
   * @returns {Promise<string>} JWT phiên thử nghiệm.
   */
  async function login(username) {
    return (await request('/auth/login', { method: 'POST', body: { username, password } })).token;
  }

  await pool.query('INSERT INTO users (username,password,full_name,role) VALUES($1,$2,$1,$3)',
    [adminName, await bcrypt.hash(password, 10), 'BGH']);
  await pool.query('INSERT INTO school_classes (class_name,grade_level) VALUES($1,10)', [className]);
  const admin = await login(adminName);
  for (const [username, role] of [[studentName, 'HS'], [teacherName, 'GVCN']]) {
    await request('/users', { token: admin, method: 'POST', status: 201,
      body: { username, fullName: username, role, className, password } });
  }
  const student = await login(studentName);
  const { user } = await request('/auth/me', { token: student });
  assert.equal(user.className, className);
  codes.push(user.studentCode);
  assert.ok(user.studentCode);
  await request('/users', { token: admin, method: 'POST', status: 201,
    body: { username: parentName, fullName: parentName, role: 'PH', studentCode: user.studentCode, password } });
  const parent = await login(parentName);
  const teacher = await login(teacherName);
  const { data: children } = await request('/parent/children', { token: parent });
  assert.deepEqual(children.map((row) => row.studentCode), codes);
  await request('/tuition/payments/simulate-success', { token: admin, method: 'POST', status: 404 });
  assert.deepEqual((await request('/gradebook/review-requests', { token: student })).data, []);

  // Dùng mã năm học biến đổi để phép thử chạy lại trên cùng cụm.
  const year = 2040 + parseInt(tag.slice(0, 4), 16) % 100;
  const { data: term } = await request('/academic-terms', { token: admin, method: 'POST', status: 201, body: {
    schoolYear: year + '-' + (year + 1), semester: 'HK1', label: 'Kỳ kiểm thử ' + tag,
    startDate: year + '-09-01', endDate: year + '-12-31',
  } });
  termId = term.id;
  await request('/terms/' + termId + '/activate', { token: admin, method: 'PUT' });
  assert.equal((await request('/terms/active', { token: parent })).data.id, termId);
  // Kiểm tra cả giá trị mặc định khi ghi trực tiếp qua PostgreSQL sau khi đổi kỳ.
  const { rows: [defaults] } = await pool.query('SELECT active_semester() AS semester, active_school_year() AS year');
  assert.equal(defaults.semester, term.semester);
  assert.equal(defaults.year, term.schoolYear);

  // Bản ghi đầu giờ và tiết sáng gộp thành một buổi; lần vắng thứ 46 mới sinh cờ.
  await pool.query(`INSERT INTO attendances (student_code,student_name,class_name,att_date,status,period)
    SELECT $1,$1,$2,($3::date + d)::text,CASE WHEN d=0 THEN 'ABSENT_PERMISSION' ELSE 'EXCUSED' END, p
    FROM generate_series(0,44) AS d CROSS JOIN (VALUES (0),(1)) AS slot(p)`, [codes[0], className, term.startDate]);
  assert.deepEqual(await request('/attendance/warnings', { token: parent }), []);
  const leaveDate = year + '-11-01';
  await request('/attendance/save', { token: teacher, method: 'POST',
    body: { studentCode: codes[0], className, attDate: leaveDate, status: 'UNEXCUSED', period: 0 } });
  await request('/attendance/save', { token: teacher, method: 'POST',
    body: { studentCode: codes[0], className, attDate: leaveDate, status: 'UNEXCUSED', period: 0 } });
  const [warning] = await request('/attendance/warnings', { token: parent });
  assert.equal(warning.absentSessions, 46);
  const notices = await request('/notifications', { token: parent });
  assert.equal(JSON.stringify(notices).split('Thông báo vắng học không phép').length, 2);

  const attachmentUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jH2sAAAAASUVORK5CYII=';
  const { data: leave } = await request('/leave-requests', { token: parent, method: 'POST', status: 201,
    body: { studentCode: codes[0], fromDate: leaveDate, toDate: leaveDate, reason: 'Xin nghỉ học vì có lịch khám.', attachmentUrl } });
  await request('/leave-requests/' + leave.id + '/approve', { token: teacher, method: 'PUT',
    body: { reviewNote: 'Đồng ý' } });
  const [history] = await request('/leave-requests', { token: parent });
  assert.equal(history.review_note, 'Đồng ý');
  assert.equal(history.approved_by, teacherName);
  assert.equal(history.attachment_url, attachmentUrl);
  const [attendance] = await request('/attendance?' + new URLSearchParams({ className, date: leaveDate, period: '0' }), { token: teacher });
  assert.equal(attendance.status, 'EXCUSED');
  const { data: dashboard } = await request('/dashboard/analytics', { token: admin });
  assert.ok(Array.isArray(dashboard.attendanceTrend));
  assert.ok(dashboard.feeCollectionTrend.length);
});

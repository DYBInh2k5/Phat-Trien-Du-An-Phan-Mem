/**
 * Kiểm thử HTTP phúc khảo với PostgreSQL riêng tại máy phát triển, tầng QA.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 12/12/2026.
 * Chỉ chạy khi có API thử nghiệm cô lập và bộ tài khoản review-*.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

const url = process.env.GRADE_REVIEW_TEST_URL;
const password = process.env.GRADE_REVIEW_TEST_PASSWORD;

/**
 * Gọi API kiểm thử và đối chiếu mã phản hồi trước khi đọc payload.
 * @param {string} path - Đường dẫn API.
 * @param {Object} options - Token, phương thức, payload và mã chờ đợi.
 * @returns {Promise<Object|Array>} Payload HTTP.
 * @throws {Error} Khi API trả về mã ngoài dự kiến.
 */
async function call(path, { token, method = 'GET', body, status = 200 } = {}) {
  const response = await fetch(`${url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(data)}`);
  return data;
}

test('Phúc khảo miễn phí: học kỳ, phân quyền, chấm lại và công bố', {
  skip: !url || !password,
}, async () => {
  assert.match(url, /^http:\/\/127\.0\.0\.1:58081\/api$/, 'Chỉ sử dụng backend thử nghiệm cô lập.');
  const tokens = {};
  for (const role of ['admin', 'student', 'second', 'first', 'grader', 'other']) {
    const { token, data } = await call('/auth/login', {
      method: 'POST', body: { username: `review-${role}`, password },
    });
    tokens[role] = token || data?.token;
    assert.ok(tokens[role]);
  }
  const base = '/gradebook/reviews';
  const withRole = (role, path, options) => call(base + path, { token: tokens[role], ...options });
  const input = {
    title: `Integration ${Date.now()}`, semester: 'HK1', schoolYear: '2024-2025',
    opensAt: new Date(Date.now() - 60_000), closesAt: new Date(Date.now() + 600_000),
    subjectNames: ['Toan Test'],
  };
  await withRole('student', '/campaigns', { method: 'POST', body: input, status: 403 });
  const { data: campaign } = await withRole('admin', '/campaigns', { method: 'POST', body: input, status: 201 });
  const { data: graders } = await withRole('admin', '/graders');
  const findGrader = (name) => graders.find((g) => g.username === `review-${name}`).id;
  const assign = { action: 'assign', originalGraderId: findGrader('first'),
    graderId: findGrader('grader'), anonymizedWork: 'https://example.com/anonymous' };
  const grades = await call('/gradebook?semester=HK1&schoolYear=2024-2025', { token: tokens.student });
  assert.equal(grades.filter((row) => row.subject_name_full === 'Toan Test').length, 1);
  assert.ok(grades.every((row) => row.school_year === '2024-2025' && row.semester === 'HK1'));
  const grade = grades.find((row) => row.subject_name_full === 'Toan Test');
  assert.ok(grade);
  const body = { campaignId: campaign.id, gradeId: grade.id, scoreField: 'score_mid_term',
    reason: 'Đối chiếu câu trả lời', expectedScore: 9 };
  await withRole('second', '/requests', { method: 'POST', body, status: 400 });
  const { data: request } = await withRole('student', '/requests', { method: 'POST', body, status: 201 });
  const requestPath = `/requests/${request.id}`;
  const step = (role, data, status = 200) => withRole(role, requestPath, { method: 'PATCH', body: data, status });
  await withRole('student', '/requests', { method: 'POST', body, status: 409 });
  const getOwn = async () => (await withRole('student', '/requests')).data.find((r) => r.id === request.id);
  assert.equal((await getOwn()).display_state, 'PENDING');
  assert.equal(Object.hasOwn(await getOwn(), 'payment'), false);
  assert.equal((await withRole('second', '/requests')).data.some((r) => r.id === request.id), false);
  await step('admin', { ...assign, graderId: assign.originalGraderId }, 400);
  await step('admin', assign);
  const { data: mine } = await withRole('grader', '/requests');
  const anonymous = mine.find((r) => r.id === request.id);
  for (const field of ['student_code', 'student_user_id', 'reason', 'current_score', 'expected_score']) {
    assert.equal(Object.hasOwn(anonymous, field), false, field);
  }
  const proposedScore = Number(grade.score_mid_term) === 9 ? 8 : 9;
  await step('other', { action: 'grade', proposedScore, note: 'Đối chiếu rubric' }, 403);
  await step('grader', { action: 'grade', proposedScore, note: 'Đối chiếu rubric' });
  assert.equal(Number((await call('/gradebook', { token: tokens.student })).find((r) => r.id === grade.id).score_mid_term),
    Number(grade.score_mid_term));
  await step('grader', { action: 'publish' }, 403);
  await step('admin', { action: 'publish', note: 'Kết quả đã đối soát' });
  await step('admin', { action: 'publish' }, 409);
  const revised = (await call('/gradebook', { token: tokens.student })).find((r) => r.id === grade.id);
  assert.equal(Number(revised.score_mid_term), proposedScore);
  assert.equal(revised.status, 'LOCKED');
  assert.equal((await getOwn()).display_state, 'COMPLETED');
  const notices = await call('/notifications', { token: tokens.student });
  assert.ok(JSON.stringify(notices).includes(`Đơn PK${request.id} đã hoàn tất`));
  await withRole('admin', `/campaigns/${campaign.id}/close`, { method: 'PATCH' });
  await withRole('student', '/requests', { method: 'POST', body: { ...body, scoreField: 'score_oral' }, status: 409 });
});

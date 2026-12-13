/**
 * Kiểm thử HTTP phúc khảo với PostgreSQL riêng tại máy phát triển, tầng QA.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 13/12/2026.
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
  const accountIds = {};
  for (const role of ['admin', 'student', 'second', 'first', 'grader', 'other']) {
    const { token, data, user } = await call('/auth/login', {
      method: 'POST', body: { username: `review-${role}`, password },
    });
    tokens[role] = token || data?.token;
    accountIds[role] = (user ?? data?.user).id;
    assert.ok(tokens[role]);
  }
  const base = '/gradebook/reviews';
  const withRole = (role, path, options) => call(base + path, { token: tokens[role], ...options });
  // Lập phân công thật để các giáo viên thử nghiệm có quyền ghi đúng lớp và môn trước khi kiểm tra phúc khảo.
  for (const [index, teacher, subjectName] of [
    [1, 'first', 'Toan Test'], [2, 'first', 'Tiếng Anh'],
    [3, 'grader', 'Toan Test'], [4, 'grader', 'Tiếng Anh'],
  ]) {
    await call('/schedules', { token: tokens.admin, method: 'POST', body: {
      classId: '10A1', weekStart: '2024-09-16', dayOfWeek: 1, period: index,
      room: 'P.QA-PHUC-KHAO', subjectName, teacherUserId: accountIds[teacher],
    } });
  }
  const input = {
    title: `Integration ${Date.now()}`, semester: 'HK1', schoolYear: '2024-2025',
    opensAt: new Date(Date.now() - 60_000), closesAt: new Date(Date.now() + 600_000),
    subjectNames: ['Toan Test', 'Tiếng Anh'],
  };
  await withRole('student', '/campaigns', { method: 'POST', body: input, status: 403 });
  const { data: campaign } = await withRole('admin', '/campaigns', { method: 'POST', body: input, status: 201 });
  const assign = { action: 'assign', graderId: accountIds.grader,
    reviewerId: accountIds.other, anonymizedWork: 'https://example.com/anonymous' };
  const gradeScope = '/gradebook?semester=HK1&schoolYear=2024-2025';
  const grades = await call(gradeScope, { token: tokens.student });
  assert.equal(grades.filter((row) => row.subject_name_full === 'Toan Test').length, 1);
  assert.ok(grades.every((row) => row.school_year === '2024-2025' && row.semester === 'HK1'));
  const legacyGrade = grades.find((row) => row.subject_name_full === 'Toan Test');
  assert.ok(legacyGrade && legacyGrade.score_oral != null);

  const newGradeInput = { studentCode: 'REVIEWONE', studentName: 'REVIEWONE', className: '10A1',
    subjectName: 'Tiếng Anh', semester: 'HK1', schoolYear: '2024-2025' };
  // Điểm đầu tiên trong dòng mới phải có nguồn gốc ngay khi INSERT thành công.
  await call('/gradebook/save', { token: tokens.first, method: 'POST', body: { ...newGradeInput, scoreMidTerm: 8 } });
  const newGrade = (await call(gradeScope, { token: tokens.student })).find((row) => row.subject_name_full === 'Tiếng Anh');
  assert.ok(newGrade);
  await call('/gradebook/save', { token: tokens.grader, method: 'POST', status: 400,
    body: [{ id: newGrade.id, scoreMidTerm: 8, scoreFinalTerm: 7 }, { id: newGrade.id, scoreMidTerm: 11 }] });
  assert.equal((await call(gradeScope, { token: tokens.student })).find((row) => row.id === newGrade.id).score_final_term, null);
  await call('/gradebook/save', { token: tokens.first, method: 'POST',
    body: { id: newGrade.id, scoreMidTerm: 8, scoreFinalTerm: 7.5 } });
  const { data: newRequest } = await withRole('student', '/requests', { method: 'POST', status: 201,
    body: { campaignId: campaign.id, gradeId: newGrade.id, scoreField: 'score_final_term', reason: 'Kiểm tra đầu điểm vừa lưu' } });
  /**
   * Đọc lại một đơn từ danh sách BGH để xác nhận nguồn gốc đầu điểm đã lưu.
   * @param {number} id - Mã đơn phúc khảo vừa được tạo.
   * @returns {Promise<Object|undefined>} Đơn tương ứng nếu BGH thấy trong danh sách.
   * @throws {Error} Khi yêu cầu danh sách phúc khảo thất bại.
   */
  const getAdminRequest = async (id) => (await withRole('admin', '/requests')).data.find((r) => r.id === id);
  assert.equal((await getAdminRequest(newRequest.id)).original_grader_id, accountIds.first);

  // Các luồng lưu đơn, lưu mảng và bảng tính dùng tài khoản thực từ JWT.
  await call('/gradebook/save', { token: tokens.first, method: 'POST',
    body: { id: legacyGrade.id, scoreOral: null, scoreMidTerm: 8, originalGraderId: accountIds.other } });
  await call('/gradebook/save', { token: tokens.admin, method: 'POST',
    body: [{ id: legacyGrade.id, scoreOral: 7, scoreMidTerm: 8, scoreFinalTerm: 8.5 }] });
  await call('/gradebook/save-spreadsheet', { token: tokens.grader, method: 'POST', body: { items: [{
    studentCode: 'REVIEWONE', studentName: 'REVIEWONE', className: '10A1', subjectId: 'QAREV',
    semester: 'HK1', schoolYear: '2024-2025', scoreOral: 7, scoreOral2: 0, scoreMidTerm: 8.5, scoreFinalTerm: 8.5,
  }] } });
  await call('/gradebook/lock?className=10A1&subjectName=Toan%20Test', { token: tokens.admin, method: 'POST' });
  const grade = (await call(gradeScope, { token: tokens.student })).find((row) => row.id === legacyGrade.id);
  assert.equal(grade.status, 'LOCKED');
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
  assert.equal(Object.hasOwn(await getOwn(), 'original_grader_id'), false);
  assert.equal((await getAdminRequest(request.id)).original_grader_id, accountIds.first);
  assert.equal((await getAdminRequest(request.id)).original_grader_username, 'review-first');
  assert.equal((await withRole('second', '/requests')).data.some((r) => r.id === request.id), false);
  await step('admin', { ...assign, originalGraderId: accountIds.other }, 400);
  await step('admin', { ...assign, graderId: accountIds.first }, 400);
  await step('admin', { ...assign, reviewerId: accountIds.first }, 400);
  await step('admin', { ...assign, reviewerId: assign.graderId }, 400);
  await step('admin', assign);
  const { data: mine } = await withRole('grader', '/requests');
  const anonymous = mine.find((r) => r.id === request.id);
  for (const field of ['student_code', 'student_user_id', 'reason', 'current_score', 'expected_score', 'original_grader_id']) {
    assert.equal(Object.hasOwn(anonymous, field), false, field);
  }
  const proposedScore = Number(grade.score_mid_term) === 9 ? 8 : 9;
  await step('other', { action: 'grade', proposedScore, note: 'Đối chiếu rubric' }, 403);
  await step('grader', { action: 'grade', proposedScore, note: 'Đối chiếu rubric' });
  assert.equal(Number((await call('/gradebook', { token: tokens.student })).find((r) => r.id === grade.id).score_mid_term),
    Number(grade.score_mid_term));
  await step('grader', { action: 'publish' }, 403);
  const reviewerView = (await withRole('other', '/requests')).data.find((r) => r.id === request.id);
  assert.equal(reviewerView.canDecide, true);
  assert.equal(reviewerView.canGrade, false);
  assert.equal(Object.hasOwn(reviewerView, 'student_code'), false);
  await step('first', { action: 'publish', note: 'Không có phân công duyệt' }, 403);
  // BGH không thể bỏ qua lý do, kể cả khi gửi trực tiếp qua API.
  await step('admin', { action: 'publish' }, 400);
  await step('admin', { action: 'publish', note: '   ' }, 400);
  await step('admin', { action: 'reject', note: {} }, 400);
  await step('other', { action: 'publish' }, 400);
  await step('other', { action: 'publish', note: 'Kết quả đã đối soát' });
  await step('admin', { action: 'publish' }, 409);
  const revised = (await call('/gradebook', { token: tokens.student })).find((r) => r.id === grade.id);
  assert.equal(Number(revised.score_mid_term), proposedScore);
  assert.equal(revised.status, 'LOCKED');
  assert.equal((await getAdminRequest(request.id)).original_grader_id, accountIds.first);
  assert.equal((await getOwn()).display_state, 'COMPLETED');
  const { data: rejection } = await withRole('student', '/requests', {
    method: 'POST', body: { ...body, scoreField: 'score_final_term' }, status: 201,
  });
  const rejectionPath = `/requests/${rejection.id}`;
  assert.equal((await getAdminRequest(rejection.id)).original_grader_id, accountIds.admin);
  await withRole('admin', rejectionPath, { method: 'PATCH', body: assign });
  await withRole('other', rejectionPath, {
    method: 'PATCH', body: { action: 'reject', note: 'Chưa chấm lại' }, status: 409,
  });
  await withRole('grader', rejectionPath, {
    method: 'PATCH', body: { action: 'grade', proposedScore, note: 'Đã chấm lại' },
  });
  await withRole('other', rejectionPath, {
    method: 'PATCH', body: { action: 'reject', note: 'Bài chấm lại chưa đủ minh chứng' },
  });
  const { data: results } = await withRole('student', '/requests');
  assert.equal(results.find((r) => r.id === rejection.id).display_state, 'REJECTED');
  const unchanged = (await call('/gradebook', { token: tokens.student })).find((r) => r.id === grade.id);
  assert.equal(Number(unchanged.score_final_term), Number(grade.score_final_term));

  const { data: zero } = await withRole('student', '/requests', {
    method: 'POST', body: { ...body, scoreField: 'score_oral_2' }, status: 201,
  });
  assert.equal((await getAdminRequest(zero.id)).original_grader_id, accountIds.grader);
  assert.equal(Number((await getAdminRequest(zero.id)).current_score), 0);
  const { data: legacy } = await withRole('student', '/requests', {
    method: 'POST', body: { ...body, scoreField: 'score_oral' }, status: 201,
  });
  assert.equal((await getAdminRequest(legacy.id)).original_grader_id, null);
  await withRole('admin', `/requests/${legacy.id}`, { method: 'PATCH', body: assign, status: 409 });
  await withRole('admin', `/requests/${legacy.id}`, {
    method: 'PATCH', body: { action: 'reject', note: 'Đầu điểm cũ thiếu thông tin người nhập' },
  });

  const notices = await call('/notifications', { token: tokens.student });
  assert.ok(JSON.stringify(notices).includes(`Đơn PK${request.id} đã hoàn tất`));
  await withRole('admin', `/campaigns/${campaign.id}/close`, { method: 'PATCH' });
  await withRole('student', '/requests', { method: 'POST', body: { ...body, scoreField: 'score_15m' }, status: 409 });
});

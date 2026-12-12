/**
 * Kiểm tra giao diện phúc khảo qua Chrome và backend thử nghiệm thật.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 12/12/2026. Tầng QA.
 */
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const url = 'http://127.0.0.1:55173';
const password = process.env.GRADE_REVIEW_TEST_PASSWORD;
assert.ok(password, 'Thiếu mật khẩu cho tài khoản thử nghiệm.');
const browser = await chromium.launch({
  executablePath: process.env.GRADE_REVIEW_CHROME,
  headless: process.env.GRADE_REVIEW_HEADED !== '1',
});
const title = 'Kiểm thử giao diện ' + Date.now();

/**
 * Đăng nhập trên trình duyệt bằng tài khoản thử nghiệm.
 * @param {string} username - Tên tài khoản trong CSDL cô lập.
 * @param {string} path - Trang cần mở sau đăng nhập.
 * @returns {Promise<import('@playwright/test').Page>} Tab đã xác thực.
 */
async function open(username, path) {
  const page = await browser.newPage();
  page.setDefaultTimeout(12_000);
  await page.goto(url + '/login');
  await page.locator('[name=username]').fill(username);
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.waitForURL((target) => !target.pathname.includes('login'));
  await page.goto(url + path);
  if (path === '/gradebook') await page.getByRole('button', { name: /Duyệt phúc khảo/ }).click();
  return page;
}

try {
  const admin = await open('review-admin', '/gradebook');
  await admin.getByRole('button', { name: 'Đợt phúc khảo', exact: true }).click();
  await admin.getByRole('button', { name: 'Mở đợt phúc khảo', exact: true }).click();
  await admin.getByLabel('Tên đợt').fill(title);
  await admin.getByRole('checkbox', { name: 'Toan Test', exact: true }).check();
  assert.equal(await admin.getByText(/lệ phí/i).count(), 0);
  const openTime = admin.getByLabel('Giờ mở (24h)');
  const validTime = await openTime.inputValue();
  await openTime.fill('25:99');
  assert.equal(await openTime.evaluate((element) => element.validity.patternMismatch), true);
  await openTime.fill(validTime);
  await admin.getByRole('button', { name: 'Tạo đợt', exact: true }).click();
  await admin.getByText(title, { exact: false }).waitFor({ state: 'attached' });
  console.log('PASS UI: BGH tạo đợt');

  const student = await open('review-student', '/student/gradebook');
  student.on('dialog', (dialog) => dialog.accept());
  const gradeRows = student.getByRole('row').filter({ hasText: 'Toan Test' });
  await gradeRows.first().waitFor();
  assert.equal(await gradeRows.count(), 1);
  await student.getByTitle('Yêu cầu phúc khảo điểm môn này').click();
  const form = student.getByRole('dialog');
  await form.getByRole('option', { name: new RegExp(title) }).waitFor({ state: 'attached' });
  await form.getByLabel('Đợt phúc khảo').selectOption({ label: title });
  assert.equal(await form.getByRole('button', { name: /Gửi Yêu Cầu/ }).isEnabled(), false);
  await form.getByLabel('Đầu điểm cần phúc khảo').selectOption('score_final_term');
  await form.getByLabel('Lý do yêu cầu phúc khảo').fill(title);
  await form.getByLabel('Điểm mong muốn (tùy chọn)').fill('8');
  await form.getByRole('button', { name: /Gửi Yêu Cầu/ }).click();
  const studentCard = student.locator('article').filter({ hasText: title });
  await studentCard.getByText('Chờ tiếp nhận', { exact: true }).waitFor();
  console.log('PASS UI: học sinh gửi và theo dõi đơn');

  await admin.getByRole('button', { name: 'Danh sách đơn' }).click();
  await admin.getByRole('button', { name: 'Tải lại' }).click();
  const card = admin.locator('article').filter({ hasText: title });
  await card.getByLabel('Người chấm ban đầu').selectOption({ label: 'review-first (review-first)' });
  await card.getByLabel('Người chấm lại').selectOption({ label: 'review-grader (review-grader)' });
  await card.getByLabel('Liên kết bài thi đã ẩn danh').fill('https://example.com/anonymous-paper');
  await card.getByRole('button', { name: 'Tiếp nhận và giao chấm' }).click();
  await card.getByText(/Đã giao chấm/).waitFor();

  const grader = await open('review-grader', '/gradebook');
  const work = grader.locator('article').filter({ hasText: 'Cuối kỳ' });
  await work.getByRole('link', { name: 'Mở bài thi đã ẩn danh' }).waitFor();
  assert.equal((await work.innerText()).includes('REV001'), false);
  assert.equal((await work.innerText()).includes(title), false);
  await work.getByLabel('Điểm chấm lại').fill('8');
  await work.getByLabel('Giải thích kết quả').fill('Đối chiếu lại rubric.');
  await work.getByRole('button', { name: 'Gửi kết quả chấm lại' }).click();
  await work.getByText('Chờ phê duyệt kết quả', { exact: true }).waitFor();
  console.log('PASS UI: BGH giao chấm, giáo viên nhập điểm trên đơn ẩn danh');

  await admin.getByRole('button', { name: 'Tải lại' }).click();
  await card.getByLabel('Phản hồi BGH').fill('Đã đối chiếu và phê duyệt.');
  await card.getByRole('button', { name: 'Duyệt và công bố' }).click();
  await card.getByText(/Đã công bố/).waitFor();
  await student.reload();
  await studentCard.getByText('Điểm công bố: 8.0', { exact: true }).waitFor();
  const officialGrade = student.getByRole('row').filter({ hasText: 'Toan Test' });
  await officialGrade.getByText(/^8(?:\.0)?$/).waitFor();
  if (process.env.GRADE_REVIEW_SCREENSHOT) await student.screenshot({ path: process.env.GRADE_REVIEW_SCREENSHOT, fullPage: true });
  console.log('PASS UI: công bố điểm; học sinh thấy điểm mới và kết quả');
} finally {
  await browser.close();
}

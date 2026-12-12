/**
 * Kiểm thử nghiệp vụ hạn đóng và nhắc học phí, tầng QA backend.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 12/12/2026.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Tuition, tuitionLocalDay, validateTuitionDueDate } from '../entities/Tuition.js';
import { TuitionReminderService } from '../services/TuitionReminderService.js';
import { EmailService } from '../services/EmailService.js';

test('Ngày Việt Nam lật lúc 17:00 UTC và ngày nhập phải tồn tại trên lịch', () => {
  assert.equal(tuitionLocalDay(new Date('2026-12-12T16:59:59Z')), '2026-12-12');
  assert.equal(tuitionLocalDay(new Date('2026-12-12T17:00:00Z')), '2026-12-13');
  assert.equal(validateTuitionDueDate('2028-02-29'), '2028-02-29');
  assert.throws(() => validateTuitionDueDate('2026-02-29'));
  assert.equal(validateTuitionDueDate(null), null);
});

test('Đóng một phần vẫn trễ kể từ ngày đến hạn, đóng đủ mới chuyển PAID', () => {
  const tuition = new Tuition({ due_date: '2000-12-15', amount_due: 1000, amount_paid: 100 });
  assert.equal(tuition.resolveStatus(undefined, '2000-12-14'), 'PARTIAL');
  assert.equal(tuition.resolveStatus(undefined, '2000-12-15'), 'OVERDUE');
  assert.equal(tuition.applyPayment(500).status, 'OVERDUE');
  assert.equal(tuition.applyPayment(400).status, 'PAID');
});

test('Tổng hợp nhiều khoản cho cùng tài khoản, cron chạy chồng chỉ gửi một lần mỗi ngày', async () => {
  const claimed = new Set();
  const mail = [];
  const records = [
    { parent_id: 1, parent_name: 'Phụ huynh', email: 'parent@example.com', item_name: 'Bán trú', due_date: '2026-12-15', outstanding: 200 },
    { parent_id: 1, parent_name: 'Phụ huynh', email: 'parent@example.com', item_name: 'Học phí', due_date: '2026-12-15', outstanding: 500 },
  ];
  const service = new TuitionReminderService({
    emailGateway: new EmailService({ mailSender: async (payload) => mail.push(payload) }),
    tuitionRepo: {
      findDueReminders: async () => records,
      claimReminder: async (parentId, day) => {
        const key = `${parentId} ${day}`;
        if (claimed.has(key)) return false;
        claimed.add(key);
        return true;
      },
      finishReminder: async (_id, _day, status) => { assert.equal(status, 'SENT'); },
    },
  });
  const date = new Date('2026-12-12T01:00:00Z');
  const [first, second] = await Promise.all([service.run(date), service.run(date)]);
  assert.equal(first.sent + second.sent, 1);
  assert.equal(mail.length, 1);
  assert.match(mail[0].text, /Bán trú.*200 VNĐ/);
  assert.match(mail[0].text, /Học phí.*500 VNĐ/);
  await service.run(new Date('2026-12-13T01:00:00Z'));
  assert.equal(mail.length, 2);
});

test('Khoản đã thanh toán sau lúc quét được loại trước khi gửi', async () => {
  const service = new TuitionReminderService({
    emailGateway: { sendTuitionReminderEmail: async () => assert.fail('Không được gửi nhắc nữa') },
    tuitionRepo: {
      findDueReminders: async (_day, parentId) => parentId == null ? [{ parent_id: 9 }] : [],
      claimReminder: async () => true,
      finishReminder: async (_id, _day, status) => { assert.equal(status, 'SKIPPED'); },
    },
  });
  assert.equal((await service.run()).skipped, 1);
});

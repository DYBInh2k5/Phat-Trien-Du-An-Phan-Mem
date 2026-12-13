/** Tầng kiểm thử Node.js. Kiểm tra phạm vi hồ sơ và nghiệp vụ liên kết phụ huynh.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * Kiểm thử tích hợp kho phụ huynh trên PostgreSQL tạm và kiểm tra phạm vi phiên.
 * Tác giả: Nhóm HTQLLH / Codex, cập nhật 12/12/2026.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ParentManagementRepository } from '../repositories/ParentManagementRepository.js';
import { createParentScope } from '../middleware/parentScope.js';

test('Các mã học sinh trong cùng request phải thống nhất', async () => {
  const scope = createParentScope({ parentStudentRepo: {
    findStudentsByParentUserId: async () => [{ studentCode: 'A' }],
  } });
  const req = { user: { id: 1 }, method: 'GET', originalUrl: '/api/gradebook',
    query: { studentCode: 'A', studentId: 'B' }, get: () => undefined };
  const res = {
    /**
     * Xác nhận middleware trả mã cấm truy cập cho yêu cầu có mã học sinh mâu thuẫn.
     * @param {number} code - Mã phản hồi HTTP.
     * @returns {Object} Chính phản hồi giả để tiếp tục gọi json.
     * @throws {AssertionError} Khi middleware trả mã khác 403.
     */
    status(code) { assert.equal(code, 403); return this; },
    /** @returns {void} Bỏ qua thân phản hồi trong ca chỉ kiểm tra mã HTTP. */
    json() {},
  };
  await scope(req, res, () => assert.fail('Request mâu thuẫn phải bị từ chối'));
});

test('Tạo và sửa phụ huynh từ chối email sai định dạng trước khi ghi', async () => {
  const repo = new ParentManagementRepository();
  const actor = { username: 'qa' };
  const input = { username: 'ph.qa', fullName: 'Phụ huynh mẫu', password: randomUUID() };

  // Giả lập tài khoản hiện có và phát hiện mọi thao tác ghi ngoài dự kiến.
  repo.account = async () => ({ full_name: input.fullName, email: 'ph@example.invalid', is_active: true });
  repo.transaction = (work) => work({ query: () => assert.fail('Email không hợp lệ phải bị từ chối trước khi ghi') });

  for (const email of ['ph@example', 'ph@.example', 'ph@example.', 'ph@@example.invalid',
    'ph @example.invalid', 'ph@' + 'a'.repeat(256) + '.invalid']) {
    await assert.rejects(repo.create({ ...input, email }, actor), { statusCode: 400 });
    await assert.rejects(repo.update(1, { email }, actor), { statusCode: 400 });
  }
});

test('Liên kết nhiều học sinh, thay liên hệ chính, hủy và khôi phục đúng bản ghi', {
  skip: process.env.PSM_TEST_DB !== '1',
}, async () => {
  assert.equal(process.env.DB_HOST, '127.0.0.1');
  assert.ok(!process.env.DATABASE_URL);
  const repo = new ParentManagementRepository();
  const key = randomUUID().slice(0, 8);
  const codes = ['A' + key, 'B' + key];
  const actor = { username: 'qa', role: 'BGH', id: null };
  // Toàn bộ dữ liệu thử và nhật ký được rollback kể cả khi assertion thất bại.
  await repo.transaction(async db => {
    for (const code of codes) await db.query('INSERT INTO students(student_code,full_name) VALUES ($1,$1)', [code]);
    const accounts = [];
    for (const prefix of ['one','two']) {
      const username = prefix + key;
      accounts.push(await repo.create({ username, fullName: username, email: username + '@example.invalid',
        password: randomUUID() }, actor, db));
    }
    const [a,b] = accounts;
    assert.equal(a.password, undefined);
    await repo.linkBatch(db, a.id, codes.map(studentCode => ({ studentCode, isPrimaryContact: true })), actor);
    await assert.rejects(repo.changeLink(db, b.id, codes[0], { isPrimaryContact: true }, 'link', actor), { statusCode: 409 });
    const current = await repo.changeLink(db, b.id, codes[0], { isPrimaryContact: true, replacePrimary: true }, 'link', actor);
    const removed = await repo.changeLink(db, b.id, codes[0], {}, 'unlink', actor);
    assert.ok(removed.deleted_at);
    const restored = await repo.changeLink(db, b.id, codes[0], {}, 'restore', actor);
    assert.equal(restored.id, current.id);
    assert.equal(restored.deleted_at, null);
  }, true);
});

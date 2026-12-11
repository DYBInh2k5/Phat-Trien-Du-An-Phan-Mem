import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase, PASSWORD } from '../helpers/harness.js';

describe.skipIf(!hasDatabase)('Luật nghiệp vụ: cấp tài khoản theo hồ sơ', () => {
  const h = createHarness();

  const createUser = (body) =>
    h.api('post', '/users', { as: 'admin', body: { password: PASSWORD, ...body } });

  beforeAll(async () => {
    await h.start();
    await h.login('admin');
    await h.login('bgh.lan');
  });
  afterAll(() => h.stop());

  it('validate theo role: trùng role, HS thiếu studentCode, PH thiếu guardianId => 422 chỉ rõ field', async () => {
    const cases = [
      [{ username: 'x1', fullName: 'X', roles: ['ADMIN', 'ADMIN'] }, 'roles'],
      [{ username: 'x2', fullName: 'X', roles: ['HS'] }, 'studentCode'],
      [{ username: 'x3', fullName: 'X', roles: ['PH'] }, 'guardianId'],
      [{ username: 'x4', fullName: 'X', roles: ['BGH'] }, 'staffCode'],
      [{ username: 'x5', fullName: 'X', roles: [] }, 'roles'],
    ];
    for (const [body, field] of cases) {
      const res = await createUser(body);
      h.expectError(res, 422, 'VALIDATION_ERROR');
      expect(
        res.body.error.details.map((d) => d.field),
        JSON.stringify(body),
      ).toContain(field);
    }
  });

  it('mật khẩu yếu / username sai định dạng => 422', async () => {
    h.expectError(
      await createUser({ username: 'ok.name', fullName: 'X', roles: ['ADMIN'], password: '123' }),
      422,
    );
    h.expectError(await createUser({ username: 'có dấu', fullName: 'X', roles: ['ADMIN'] }), 422);
  });

  it('cấp tài khoản HS cho học sinh chưa có tài khoản: đăng nhập được và chỉ thấy chính mình', async () => {
    const user = h.expectOk(
      await createUser({
        username: 'hs002',
        fullName: 'Phạm Minh Khoa',
        roles: ['HS'],
        studentCode: 'HS002',
      }),
      201,
    );
    expect(user.roles).toEqual(['HS']);
    const { n } = await h.one(
      'SELECT count(*)::int AS n FROM students WHERE id = $1 AND user_id = $2',
      [h.ids.HS002, user.id],
    );
    expect(n).toBe(1);
    await h.login('hs002');
    const visible = h.expectOk(await h.api('get', '/students', { as: 'hs002' }));
    expect(visible.map((s) => s.studentCode)).toEqual(['HS002']);
    h.expectError(await h.api('get', `/students/${h.ids.HS001}`, { as: 'hs002' }), 404);
  });

  it('học sinh đã có tài khoản => 409; mã HS không tồn tại => 404; không để lại user rác', async () => {
    h.expectError(
      await createUser({ username: 'hs001.b', fullName: 'X', roles: ['HS'], studentCode: 'HS001' }),
      409,
    );
    h.expectError(
      await createUser({ username: 'hs999', fullName: 'X', roles: ['HS'], studentCode: 'HS999' }),
      404,
    );
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM users WHERE username IN ('hs001.b', 'hs999')",
    );
    expect(n).toBe(0);
  });

  it('cấp tài khoản PH theo guardianId: chỉ thấy con mình', async () => {
    h.expectError(
      await createUser({
        username: 'ph.trung',
        fullName: 'X',
        roles: ['PH'],
        guardianId: h.ids.guardianHuong,
      }),
      409,
    );
    h.expectError(
      await createUser({
        username: 'ph.khong',
        fullName: 'X',
        roles: ['PH'],
        guardianId: '00000000-0000-7000-8000-000000000000',
      }),
      404,
    );
    h.expectOk(
      await createUser({
        username: 'ph.tu',
        fullName: 'Phụ huynh Tú',
        roles: ['PH'],
        guardianId: h.ids.guardianTu,
      }),
      201,
    );
    await h.login('ph.tu');
    const kids = h.expectOk(await h.api('get', '/students', { as: 'ph.tu' }));
    expect(kids.map((s) => s.studentCode)).toEqual(['HS002']);
  });

  it('username trùng không phân biệt hoa thường => 409', async () => {
    h.expectError(await createUser({ username: 'ADMIN', fullName: 'X', roles: ['ADMIN'] }), 409);
  });

  it('phân công giảng dạy vào lớp không tồn tại => 404', async () => {
    h.expectError(
      await h.api('post', '/teaching-assignments', {
        as: 'bgh.lan',
        body: {
          teacherId: h.ids['teacher:gv.chi'],
          classId: '00000000-0000-7000-8000-000000000000',
          subjectId: h.ids.MATH,
          semesterId: h.ids.hk1,
        },
      }),
      404,
    );
  });

  it('BGH xem chi tiết bất kỳ sổ điểm nào', async () => {
    await h.login('gv.an');
    const book = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: 'gv.an',
        body: { classId: h.ids['10A1'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 },
      }),
      201,
    );
    const seen = h.expectOk(await h.api('get', `/gradebooks/${book.id}`, { as: 'bgh.lan' }));
    expect(seen.id).toBe(book.id);
  });
});

describe.skipIf(!hasDatabase)('Chế độ demo TẮT (production)', () => {
  const h = createHarness({ DEMO_MODE: 'false' });

  beforeAll(async () => {
    await h.start();
    await h.login('admin');
    await h.login('gv.an');
  });
  afterAll(() => h.stop());

  it('đổi vai trò demo theo targetRole bị tắt => 403', async () => {
    const res = await h.api('post', '/auth/switch-role', {
      as: 'admin',
      body: { targetRole: 'GV' },
    });
    h.expectError(res, 403, 'FORBIDDEN');
    expect(res.body.error.message).toBe('Chế độ demo đang tắt');
    h.expectError(
      await h.api('post', '/auth/switch-role', { as: 'gv.an', body: { targetRole: 'ADMIN' } }),
      403,
    );
  });

  it('ADMIN vẫn impersonate theo userId được và quay về được', async () => {
    const imp = h.expectOk(
      await h.api('post', '/auth/switch-role', {
        as: 'admin',
        body: { targetUserId: h.ids['user:gv.an'] },
      }),
    );
    const me = h.expectOk(await h.api('get', '/auth/me', { token: imp.accessToken }));
    expect(me.user.username).toBe('gv.an');
    const back = h.expectOk(await h.api('post', '/auth/switch-back', { token: imp.accessToken }));
    const original = h.expectOk(await h.api('get', '/auth/me', { token: back.accessToken }));
    expect(original.user.username).toBe('admin');
  });

  it('GV không impersonate được ai', async () => {
    h.expectError(
      await h.api('post', '/auth/switch-role', {
        as: 'gv.an',
        body: { targetUserId: h.ids['user:admin'] },
      }),
      403,
    );
  });
});

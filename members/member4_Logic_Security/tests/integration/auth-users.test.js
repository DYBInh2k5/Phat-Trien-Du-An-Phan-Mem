import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase, PASSWORD } from '../helpers/harness.js';

const NEW_PASSWORD = 'NewPass@2026';

describe.skipIf(!hasDatabase)('Auth & Users', () => {
  const h = createHarness();
  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  describe('Đăng nhập / token', () => {
    it('sai mật khẩu, sai user => cùng một lỗi 401 + ghi audit LOGIN_FAILED', async () => {
      const wrong = await h.api('post', '/auth/login', {
        body: { username: 'admin', password: 'x' },
      });
      h.expectError(wrong, 401, 'INVALID_CREDENTIALS');
      const ghost = await h.api('post', '/auth/login', {
        body: { username: 'ghost', password: 'x' },
      });
      h.expectError(ghost, 401, 'INVALID_CREDENTIALS');
      expect(ghost.body.error.message).toBe(wrong.body.error.message);
      const failed = await h.one(
        "SELECT count(*)::int AS n FROM audit_logs WHERE action = 'LOGIN_FAILED'",
      );
      expect(failed.n).toBe(2);
      h.expectError(await h.api('post', '/auth/login', { body: { username: '' } }), 422);
    });

    it('token sai/thiếu => 401', async () => {
      h.expectError(await h.api('get', '/auth/me'), 401, 'UNAUTHENTICATED');
      h.expectError(await h.api('get', '/auth/me', { token: 'abc.def.ghi' }), 401);
      const res = await h.api('get', '/auth/me').set('Authorization', 'Basic xxx');
      h.expectError(res, 401);
    });

    it('/auth/me trả roles + lớp chủ nhiệm cho GV', async () => {
      const me = h.expectOk(await h.api('get', '/auth/me', { as: 'gv.an' }));
      expect(me.user).toMatchObject({ username: 'gv.an', roles: ['GV'] });
      expect(me.homeroomClassIds).toEqual([h.ids['10A1']]);
      expect(me.linkedStudentIds).toEqual([]);
    });

    it('refresh xoay vòng; dùng lại refresh token cũ => 401 và thu hồi phiên', async () => {
      const session = await h.login('gv.binh');
      const first = h.expectOk(
        await h.api('post', '/auth/refresh', { body: { refreshToken: session.refreshToken } }),
      );
      expect(first.refreshToken).not.toBe(session.refreshToken);
      h.expectError(
        await h.api('post', '/auth/refresh', { body: { refreshToken: session.refreshToken } }),
        401,
        'REFRESH_TOKEN_INVALID',
      );
      // phiên đã bị thu hồi => refresh token mới cũng hết hiệu lực
      h.expectError(
        await h.api('post', '/auth/refresh', { body: { refreshToken: first.refreshToken } }),
        401,
      );
      h.expectError(
        await h.api('post', '/auth/refresh', { body: { refreshToken: session.accessToken } }),
        401,
      );
    });

    it('logout thu hồi access token của phiên đó', async () => {
      const session = await h.login('gv.chi');
      h.expectOk(await h.api('post', '/auth/logout', { token: session.accessToken }));
      h.expectError(await h.api('get', '/auth/me', { token: session.accessToken }), 401);
      const again = await h.login('gv.chi');
      h.expectOk(await h.api('post', '/auth/logout-all', { token: again.accessToken }));
      h.expectError(await h.api('get', '/auth/me', { token: again.accessToken }), 401);
    });
  });

  describe('Chuyển vai trò (demo / impersonate)', () => {
    it('vai trò không còn tài khoản nào đang hoạt động => 404 (không nhập vai tài khoản bị khóa)', async () => {
      await h.query("UPDATE users SET status = 'LOCKED' WHERE username = 'ph.huong'");
      try {
        h.expectError(
          await h.api('post', '/auth/switch-role', { as: 'bgh.lan', body: { targetRole: 'PH' } }),
          404,
          'NOT_FOUND',
        );
      } finally {
        await h.query("UPDATE users SET status = 'ACTIVE' WHERE username = 'ph.huong'");
      }
    });

    it('DEMO_MODE: đổi sang vai trò HS rồi quay lại', async () => {
      const switched = h.expectOk(
        await h.api('post', '/auth/switch-role', { as: 'bgh.lan', body: { targetRole: 'HS' } }),
      );
      expect(switched.user.roles).toEqual(['HS']);
      expect(switched.refreshToken).toBeUndefined();
      expect(switched.impersonatedBy).toBe(h.ids['user:bgh.lan']);
      h.expectError(
        await h.api('post', '/auth/switch-role', {
          token: switched.accessToken,
          body: { targetRole: 'GV' },
        }),
        403,
      );
      const back = h.expectOk(
        await h.api('post', '/auth/switch-back', { token: switched.accessToken }),
      );
      expect(back.user.username).toBe('bgh.lan');
      h.expectError(await h.api('get', '/auth/me', { token: switched.accessToken }), 401);
      h.expectError(await h.api('post', '/auth/switch-back', { as: 'bgh.lan' }), 400);
    });

    it('Chỉ ADMIN impersonate theo userId', async () => {
      const body = { targetUserId: h.ids['user:gv.an'] };
      h.expectError(await h.api('post', '/auth/switch-role', { as: 'bgh.lan', body }), 403);
      const imp = h.expectOk(await h.api('post', '/auth/switch-role', { as: 'admin', body }));
      expect(imp.user.username).toBe('gv.an');
      const me = h.expectOk(await h.api('get', '/auth/me', { token: imp.accessToken }));
      expect(me.impersonatedBy).toBe(h.ids['user:admin']);
      h.expectError(
        await h.api('post', '/auth/switch-role', {
          as: 'admin',
          body: { targetUserId: h.ids.HS001 },
        }),
        404,
      );
    });
  });

  describe('Tự đăng ký HS/PH', () => {
    it('HS002 đăng ký bằng mã HS + ngày sinh; sai ngày sinh => 400; đăng ký lại => 409', async () => {
      h.expectError(
        await h.api('post', '/auth/register', {
          body: { role: 'HS', studentCode: 'hs002', dateOfBirth: '2010-01-01', password: PASSWORD },
        }),
        400,
      );
      h.expectError(
        await h.api('post', '/auth/register', {
          body: { role: 'HS', studentCode: 'NOPE', dateOfBirth: '2010-01-01', password: PASSWORD },
        }),
        400,
      );
      const user = h.expectOk(
        await h.api('post', '/auth/register', {
          body: { role: 'HS', studentCode: 'hs002', dateOfBirth: '2010-07-02', password: PASSWORD },
        }),
        201,
      );
      expect(user).toMatchObject({ username: 'HS002', roles: ['HS'], studentCode: 'HS002' });
      h.expectError(
        await h.api('post', '/auth/register', {
          body: { role: 'HS', studentCode: 'HS002', dateOfBirth: '2010-07-02', password: PASSWORD },
        }),
        409,
      );
      const session = await h.login('HS002');
      expect(session.user.studentCode).toBe('HS002');
    });

    it('PH đăng ký bằng SĐT nhà trường lưu; SĐT sai => 400; mật khẩu yếu => 422', async () => {
      h.expectError(
        await h.api('post', '/auth/register', {
          body: { role: 'PH', studentCode: 'HS002', phone: '0999999999', password: PASSWORD },
        }),
        400,
      );
      h.expectError(
        await h.api('post', '/auth/register', {
          body: { role: 'PH', studentCode: 'HS002', phone: '0912345678', password: 'password' },
        }),
        422,
      );
      const user = h.expectOk(
        await h.api('post', '/auth/register', {
          body: { role: 'PH', studentCode: 'HS002', phone: '0912345678', password: PASSWORD },
        }),
        201,
      );
      expect(user).toMatchObject({ username: '0912345678', roles: ['PH'] });
      h.expectError(
        await h.api('post', '/auth/register', {
          body: { role: 'PH', studentCode: 'HS002', phone: '0912345678', password: PASSWORD },
        }),
        409,
      );
    });
  });

  describe('Quản lý người dùng (ADMIN)', () => {
    let created;

    it('Chỉ ADMIN; tạo GV kèm staffCode', async () => {
      h.expectError(await h.api('get', '/users', { as: 'bgh.lan' }), 403);
      h.expectError(
        await h.api('post', '/users', {
          as: 'admin',
          body: { username: 'gv.dung', password: PASSWORD, fullName: 'Dũng', roles: ['GV'] },
        }),
        422,
      );
      created = h.expectOk(
        await h.api('post', '/users', {
          as: 'admin',
          body: {
            username: 'gv.dung',
            password: PASSWORD,
            fullName: 'Phan Văn Dũng',
            email: 'dung@example.edu.vn',
            roles: ['GV'],
            staffCode: 'gv004',
            specializationSubjectId: h.ids.MATH,
          },
        }),
        201,
      );
      expect(created).toMatchObject({ username: 'gv.dung', roles: ['GV'] });
      h.expectError(
        await h.api('post', '/users', {
          as: 'admin',
          body: { username: 'gv.dung', password: PASSWORD, fullName: 'X', roles: ['ADMIN'] },
        }),
        409,
      );
      const teacher = await h.one('SELECT staff_code FROM teachers WHERE user_id = $1', [
        created.id,
      ]);
      expect(teacher.staff_code).toBe('GV004');
    });

    it('Tạo tài khoản HS/PH gắn hồ sơ có sẵn', async () => {
      h.expectError(
        await h.api('post', '/users', {
          as: 'admin',
          body: {
            username: 'hs.x',
            password: PASSWORD,
            fullName: 'X',
            roles: ['HS'],
            studentCode: 'HS001',
          },
        }),
        409,
      );
      h.expectError(
        await h.api('post', '/users', {
          as: 'admin',
          body: {
            username: 'hs.y',
            password: PASSWORD,
            fullName: 'Y',
            roles: ['HS'],
            studentCode: 'ZZZ',
          },
        }),
        404,
      );
      h.expectError(
        await h.api('post', '/users', {
          as: 'admin',
          body: {
            username: 'ph.x',
            password: PASSWORD,
            fullName: 'X',
            roles: ['PH'],
            guardianId: h.ids.guardianHuong,
          },
        }),
        409,
      );
      h.expectError(
        await h.api('post', '/users', {
          as: 'admin',
          body: {
            username: 'ph.y',
            password: PASSWORD,
            fullName: 'Y',
            roles: ['PH'],
            guardianId: h.ids.HS001,
          },
        }),
        404,
      );
    });

    it('List + filter + phân trang + chi tiết', async () => {
      const res = await h.api('get', '/users', {
        as: 'admin',
        query: { role: 'GV', sort: '-username', limit: 2 },
      });
      const items = h.expectOk(res);
      expect(items.map((u) => u.username)).toEqual(['gv.dung', 'gv.chi']);
      expect(res.body.meta).toMatchObject({ page: 1, limit: 2, total: 4 });
      const search = h.expectOk(await h.api('get', '/users', { as: 'admin', query: { q: 'Lan' } }));
      expect(search.map((u) => u.username)).toEqual(['bgh.lan']);
      h.expectOk(await h.api('get', `/users/${created.id}`, { as: 'admin' }));
      h.expectError(await h.api('get', `/users/${h.ids.HS001}`, { as: 'admin' }), 404);
      h.expectError(
        await h.api('get', '/users', { as: 'admin', query: { sort: 'password' } }),
        422,
      );
    });

    it('Cấp / thu hồi role', async () => {
      const granted = h.expectOk(
        await h.api('post', `/users/${created.id}/roles`, { as: 'admin', body: { role: 'BGH' } }),
      );
      expect(granted.roles.sort()).toEqual(['BGH', 'GV']);
      const revoked = h.expectOk(
        await h.api('delete', `/users/${created.id}/roles/BGH`, { as: 'admin' }),
      );
      expect(revoked.roles).toEqual(['GV']);
      h.expectError(await h.api('delete', `/users/${created.id}/roles/BGH`, { as: 'admin' }), 404);
      h.expectError(
        await h.api('delete', `/users/${h.ids['user:admin']}/roles/ADMIN`, { as: 'admin' }),
        403,
        'ADMIN_PROTECTED',
      );
      h.expectError(
        await h.api('post', `/users/${h.ids.HS001}/roles`, { as: 'admin', body: { role: 'GV' } }),
        404,
      );
    });

    it('Reset mật khẩu => phiên cũ bị đăng xuất', async () => {
      const session = await h.login('gv.dung');
      h.expectOk(
        await h.api('put', `/users/${created.id}/password`, {
          as: 'admin',
          body: { newPassword: NEW_PASSWORD },
        }),
      );
      h.expectError(await h.api('get', '/auth/me', { token: session.accessToken }), 401);
      await h.login('gv.dung', NEW_PASSWORD);
      h.expectError(
        await h.api('put', `/users/${h.ids.HS001}/password`, {
          as: 'admin',
          body: { newPassword: NEW_PASSWORD },
        }),
        404,
      );
    });

    it('Tự cập nhật hồ sơ (avatar https) và đổi mật khẩu', async () => {
      h.expectError(
        await h.api('patch', '/users/me', {
          as: 'gv.dung',
          body: { avatarUrl: 'http://x.com/a.png' },
        }),
        422,
      );
      h.expectError(await h.api('patch', '/users/me', { as: 'gv.dung', body: {} }), 422);
      const me = h.expectOk(
        await h.api('patch', '/users/me', {
          as: 'gv.dung',
          body: { avatarUrl: 'https://cdn.example.com/a.png', phone: '0987654321' },
        }),
      );
      expect(me).toMatchObject({ avatarUrl: 'https://cdn.example.com/a.png', phone: '0987654321' });
      h.expectError(
        await h.api('put', '/users/me/password', {
          as: 'gv.dung',
          body: { currentPassword: 'sai', newPassword: PASSWORD },
        }),
        400,
      );
      h.expectOk(
        await h.api('put', '/users/me/password', {
          as: 'gv.dung',
          body: { currentPassword: NEW_PASSWORD, newPassword: PASSWORD },
        }),
      );
      await h.login('gv.dung');
    });

    it('Xóa mềm người dùng; không tự xóa chính mình', async () => {
      h.expectError(await h.api('delete', `/users/${h.ids['user:admin']}`, { as: 'admin' }), 400);
      h.expectOk(await h.api('delete', `/users/${created.id}`, { as: 'admin' }));
      h.expectError(await h.api('get', `/users/${created.id}`, { as: 'admin' }), 404);
      h.expectError(await h.api('delete', `/users/${created.id}`, { as: 'admin' }), 404);
      h.expectError(
        await h.api('post', '/auth/login', { body: { username: 'gv.dung', password: PASSWORD } }),
        401,
      );
    });
  });
});

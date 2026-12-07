import { describe, expect, it } from 'vitest';
import {
  ADMIN_PASSWORD,
  ADMIN_USERNAME,
  call,
  DEMO_PASSWORD,
  fail,
  login,
  NEW_PASSWORD,
  ok,
  session,
  setSession,
} from '../lib/client.js';

export const ACCOUNTS = {
  ADMIN: ADMIN_USERNAME,
  BGH: 'bgh.lan',
  GV: 'gv.an',
  GVCN2: 'gv.binh',
  HS: 'HS001',
  HS3: 'HS003',
  PH: '0901234567',
};

export default () =>
  describe('02. Xác thực & phiên', () => {
    it('đăng nhập mọi tài khoản demo; token có cấu trúc JWT, có thời hạn', async () => {
      const adminData = await login(ACCOUNTS.ADMIN, ADMIN_PASSWORD);
      expect(adminData.accessToken.split('.')).toHaveLength(3);
      expect(adminData.refreshToken).not.toBe(adminData.accessToken);
      expect(adminData.expiresIn).toBeGreaterThan(0);
      expect(adminData.user).toMatchObject({ username: ACCOUNTS.ADMIN, roles: ['ADMIN'] });
      for (const username of Object.values(ACCOUNTS).slice(1)) {
        const data = await login(username);
        expect(data.user.username).toBe(username);
      }
      expect(session('HS001').user.roles).toEqual(['HS']);
      expect(session('0901234567').user.roles).toEqual(['PH']);
    });

    it('sai mật khẩu và user không tồn tại trả CÙNG lỗi (chống dò tài khoản)', async () => {
      const wrong = fail(
        await call('post', '/auth/login', { body: { username: 'gv.an', password: 'Sai@12345' } }),
        401,
        'INVALID_CREDENTIALS',
      );
      const ghost = fail(
        await call('post', '/auth/login', {
          body: { username: 'khong.co.ai', password: 'Sai@12345' },
        }),
        401,
        'INVALID_CREDENTIALS',
      );
      expect(wrong.message).toBe(ghost.message);
    });

    it('validate login: thiếu field / field lạ / quá dài => 422', async () => {
      fail(await call('post', '/auth/login', { body: { username: 'admin' } }), 422);
      fail(
        await call('post', '/auth/login', {
          body: { username: 'a', password: 'b', role: 'ADMIN' },
        }),
        422,
      );
      fail(
        await call('post', '/auth/login', { body: { username: 'a'.repeat(51), password: 'b' } }),
        422,
      );
    });

    it('/auth/me theo từng vai trò: HS thấy học sinh của mình, PH thấy con, GV thấy lớp chủ nhiệm', async () => {
      const hs = ok(await call('get', '/auth/me', { as: 'HS001' }));
      expect(hs.user).toMatchObject({ username: 'HS001', studentCode: 'HS001' });
      expect(hs.linkedStudentIds).toHaveLength(1);
      expect(hs.impersonatedBy).toBeNull();
      const ph = ok(await call('get', '/auth/me', { as: '0901234567' }));
      // PH liên kết đúng 1 con, chính là HS001
      expect(ph.linkedStudentIds).toEqual(hs.linkedStudentIds);
      const gv = ok(await call('get', '/auth/me', { as: 'gv.an' }));
      expect(gv.homeroomClassIds).toHaveLength(1);
      expect(gv.linkedStudentIds).toEqual([]);
      const bgh = ok(await call('get', '/auth/me', { as: 'bgh.lan' }));
      expect(bgh.homeroomClassIds).toEqual([]);
    });

    it('refresh xoay vòng: token mới dùng được; dùng lại refresh cũ => 401 và cả chuỗi phiên bị thu hồi', async () => {
      const first = await login('gv.binh');
      const rotated = ok(
        await call('post', '/auth/refresh', { body: { refreshToken: first.refreshToken } }),
      );
      expect(rotated.refreshToken).not.toBe(first.refreshToken);
      ok(await call('get', '/auth/me', { token: rotated.accessToken }));
      // Kẻ trộm phát lại refresh token cũ
      fail(
        await call('post', '/auth/refresh', { body: { refreshToken: first.refreshToken } }),
        401,
      );
      // Sau khi phát hiện reuse, token mới nhất cũng không còn refresh được
      fail(
        await call('post', '/auth/refresh', { body: { refreshToken: rotated.refreshToken } }),
        401,
      );
      await login('gv.binh');
    });

    it('access token không dùng thay refresh token được và ngược lại', async () => {
      const s = session('bgh.lan');
      fail(await call('post', '/auth/refresh', { body: { refreshToken: s.accessToken } }), 401);
      fail(await call('get', '/auth/me', { token: s.refreshToken }), 401);
    });

    it('logout: token hiện tại chết, phiên khác vẫn sống; logout-all: chết hết', async () => {
      const a = await login('HS003');
      const b = await login('HS003');
      ok(await call('post', '/auth/logout', { token: a.accessToken }));
      fail(await call('get', '/auth/me', { token: a.accessToken }), 401);
      fail(await call('post', '/auth/refresh', { body: { refreshToken: a.refreshToken } }), 401);
      ok(await call('get', '/auth/me', { token: b.accessToken }));
      ok(await call('post', '/auth/logout-all', { token: b.accessToken }));
      fail(await call('get', '/auth/me', { token: b.accessToken }), 401);
      await login('HS003');
    });

    it('HS tự đăng ký: sai ngày sinh => 400 chung chung; đúng => 201, tên đăng nhập = mã HS; đăng ký lại => 409', async () => {
      const body = {
        role: 'HS',
        studentCode: 'HS002',
        dateOfBirth: '2010-01-01',
        password: DEMO_PASSWORD,
      };
      const bad = fail(await call('post', '/auth/register', { body }), 400);
      expect(bad.message).toMatch(/Không xác minh được/);
      const ghost = fail(
        await call('post', '/auth/register', { body: { ...body, studentCode: 'HS999' } }),
        400,
      );
      expect(ghost.message).toBe(bad.message);
      const user = ok(
        await call('post', '/auth/register', { body: { ...body, dateOfBirth: '2010-07-02' } }),
        201,
      );
      expect(user).toMatchObject({ username: 'HS002', roles: ['HS'] });
      fail(
        await call('post', '/auth/register', { body: { ...body, dateOfBirth: '2010-07-02' } }),
        409,
      );
      await login('HS002');
      const mine = ok(await call('get', '/students', { as: 'HS002' }));
      expect(mine.map((s) => s.studentCode)).toEqual(['HS002']);
    });

    it('đăng ký với role không cho phép / mật khẩu yếu => 422', async () => {
      fail(
        await call('post', '/auth/register', {
          body: {
            role: 'ADMIN',
            studentCode: 'HS001',
            dateOfBirth: '2010-03-15',
            password: DEMO_PASSWORD,
          },
        }),
        422,
      );
      fail(
        await call('post', '/auth/register', {
          body: {
            role: 'HS',
            studentCode: 'HS001',
            dateOfBirth: '2010-03-15',
            password: '12345678',
          },
        }),
        422,
      );
    });

    it('cập nhật hồ sơ của tôi: trường hợp lệ OK, email sai / url không https / field lạ => 422', async () => {
      const me = ok(
        await call('patch', '/users/me', {
          as: 'gv.an',
          body: { email: 'an.nguyen@school.edu.vn', phone: '0912345678' },
        }),
      );
      expect(me).toMatchObject({ email: 'an.nguyen@school.edu.vn', phone: '0912345678' });
      fail(await call('patch', '/users/me', { as: 'gv.an', body: { email: 'not-an-email' } }), 422);
      fail(
        await call('patch', '/users/me', {
          as: 'gv.an',
          body: { avatarUrl: 'javascript:alert(1)' },
        }),
        422,
      );
      fail(await call('patch', '/users/me', { as: 'gv.an', body: { username: 'hacker' } }), 422);
      fail(await call('patch', '/users/me', { as: 'gv.an', body: {} }), 422);
    });

    it('đổi mật khẩu: sai mật khẩu cũ => 400; đúng => mọi phiên cũ chết, đăng nhập bằng mật khẩu mới', async () => {
      const old = session('HS002');
      fail(
        await call('put', '/users/me/password', {
          as: 'HS002',
          body: { currentPassword: 'Sai@12345', newPassword: NEW_PASSWORD },
        }),
        400,
      );
      ok(
        await call('put', '/users/me/password', {
          as: 'HS002',
          body: { currentPassword: DEMO_PASSWORD, newPassword: NEW_PASSWORD },
        }),
      );
      fail(await call('get', '/auth/me', { token: old.accessToken }), 401);
      fail(
        await call('post', '/auth/login', { body: { username: 'HS002', password: DEMO_PASSWORD } }),
        401,
      );
      await login('HS002', NEW_PASSWORD);
    });

    it('impersonate: ADMIN đăng nhập thay GV, thấy đúng dữ liệu GV, rồi quay về', async () => {
      const gvId = session('gv.an').user.id;
      const imp = ok(
        await call('post', '/auth/switch-role', {
          as: ACCOUNTS.ADMIN,
          body: { targetUserId: gvId },
        }),
      );
      const me = ok(await call('get', '/auth/me', { token: imp.accessToken }));
      expect(me.user.username).toBe('gv.an');
      fail(await call('get', '/users', { token: imp.accessToken }), 403);
      const back = ok(await call('post', '/auth/switch-back', { token: imp.accessToken }));
      ok(await call('get', '/users', { token: back.accessToken }));
      setSession(ACCOUNTS.ADMIN, { ...session(ACCOUNTS.ADMIN), accessToken: back.accessToken });
      // Không đang impersonate thì switch-back vô nghĩa
      fail(await call('post', '/auth/switch-back', { as: 'gv.an' }), 400);
    });

    it('chế độ demo: đổi nhanh sang vai trò khác; GV không impersonate được user cụ thể', async () => {
      const demo = ok(
        await call('post', '/auth/switch-role', { as: 'bgh.lan', body: { targetRole: 'HS' } }),
      );
      const me = ok(await call('get', '/auth/me', { token: demo.accessToken }));
      expect(me.user.roles).toContain('HS');
      fail(
        await call('post', '/auth/switch-role', {
          as: 'gv.an',
          body: { targetUserId: session(ACCOUNTS.ADMIN).user.id },
        }),
        403,
      );
      fail(await call('post', '/auth/switch-role', { as: 'gv.an', body: {} }), 422);
    });

    it('đăng nhập Google: server chưa cấu hình => 503; xem liên kết báo googleEnabled=false', async () => {
      fail(await call('post', '/auth/google', { body: { idToken: 'x'.repeat(40) } }), 503);
      fail(await call('post', '/auth/google', { body: {} }), 422);
      expect(ok(await call('get', '/auth/identities', { as: ACCOUNTS.HS }))).toEqual({
        googleEnabled: false,
        identities: [],
      });
      fail(await call('delete', '/auth/google/link', { as: ACCOUNTS.HS }), 404);
      fail(await call('get', '/auth/identities'), 401);
    });
  });

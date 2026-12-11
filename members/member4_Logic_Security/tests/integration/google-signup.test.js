import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFakeGoogle, TEST_GOOGLE_CLIENT_ID } from '../helpers/fake-google.js';
import { createFakeRedis } from '../helpers/fake-redis.js';
import { createHarness, hasDatabase, PASSWORD } from '../helpers/harness.js';

const GOOGLE_ENV = { GOOGLE_CLIENT_ID: TEST_GOOGLE_CLIENT_ID };

describe.skipIf(!hasDatabase)('Tự đăng ký Google: bảo mật & vòng đời tài khoản', () => {
  const google = createFakeGoogle();
  const h = createHarness(GOOGLE_ENV, { google: google.verifier });
  const loginGoogle = (claims) =>
    h.api('post', '/auth/google', { body: { idToken: google.token(claims) } });
  const countUsers = async () => (await h.one('SELECT count(*)::int AS n FROM users')).n;
  /** Tạo (hoặc đăng nhập) tài khoản Google, trả phiên. */
  const signUp = async (claims) => h.expectOk(await loginGoogle(claims));

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'HS001']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  describe('không xem được dữ liệu của học sinh khác (chưa gắn hồ sơ)', () => {
    let s;
    beforeAll(async () => {
      s = await signUp({ sub: 'bola-1', email: 'to.mo@gmail.com' });
    });
    const as = (method, path, body, query) =>
      h.api(method, path, { token: s.accessToken, body, query });

    it('danh sách học sinh / đơn nghỉ => rỗng', async () => {
      expect(h.expectOk(await as('get', '/students'))).toEqual([]);
      expect(h.expectOk(await as('get', '/leave-requests'))).toEqual([]);
    });

    it('hồ sơ + điểm của HS001 => bị chặn (403/404), không lộ dữ liệu', async () => {
      const hs001 = h.ids.HS001;
      expect(hs001).toBeTruthy();
      for (const [path, query] of [
        [`/students/${hs001}`],
        [`/students/${hs001}/grades`, { semesterId: h.ids.hk1 }],
      ]) {
        const res = await as('get', path, undefined, query);
        expect([403, 404], `${path} -> ${res.status}`).toContain(res.status);
        expect(JSON.stringify(res.body)).not.toContain('HS001');
      }
    });

    it('xin nghỉ thay HS001 => bị chặn, không tạo đơn', async () => {
      const before = await h.one('SELECT count(*)::int AS n FROM leave_requests');
      const res = await as('post', '/leave-requests', {
        studentId: h.ids.HS001,
        fromDate: '2026-12-10',
        toDate: '2026-12-10',
        reason: 'Giả mạo xin nghỉ',
      });
      expect([403, 404]).toContain(res.status);
      expect((await h.one('SELECT count(*)::int AS n FROM leave_requests')).n).toBe(before.n);
    });

    it('không tự cấp thêm quyền / không vào được route quản trị', async () => {
      h.expectError(await as('get', '/users'), 403);
      h.expectError(await as('post', `/users/${s.user.id}/roles`, { role: 'ADMIN' }), 403);
    });
  });

  it('response không lộ password hash; refresh + đăng xuất chạy như tài khoản thường', async () => {
    const s = await signUp({ sub: 'life-1', email: 'phien.lam@gmail.com' });
    const json = JSON.stringify(s);
    expect(json).not.toMatch(/passwordHash|password_hash/);
    expect(json).not.toContain('$2b$');
    const refreshed = h.expectOk(
      await h.api('post', '/auth/refresh', { body: { refreshToken: s.refreshToken } }),
    );
    expect(refreshed.accessToken).toBeTruthy();
    h.expectOk(await h.api('post', '/auth/logout', { token: refreshed.accessToken }));
    h.expectError(await h.api('get', '/auth/me', { token: refreshed.accessToken }), 401);
  });

  it('đổi email bên Google (cùng sub) => vẫn đúng tài khoản cũ, cập nhật email liên kết', async () => {
    const first = await signUp({ sub: 'email-1', email: 'email.cu@gmail.com' });
    const before = await countUsers();
    const again = await signUp({ sub: 'email-1', email: 'email.moi@gmail.com' });
    expect(again).toMatchObject({ newAccount: false, user: { id: first.user.id } });
    expect(await countUsers()).toBe(before);
    const ids = h.expectOk(await h.api('get', '/auth/identities', { token: again.accessToken }));
    expect(ids.identities[0].email).toBe('email.moi@gmail.com');
  });

  it('email khác nhưng sub khác => tài khoản khác (sub mới là danh tính, không phải email)', async () => {
    const a = await signUp({ sub: 'sub-a', email: 'chung.ten.a@gmail.com' });
    const b = await signUp({ sub: 'sub-b', email: 'chung.ten.b@gmail.com' });
    expect(a.user.id).not.toBe(b.user.id);
  });

  it('tên quá dài => cắt còn 100 ký tự; tên toàn khoảng trắng => dùng phần trước @', async () => {
    const long = await signUp({ sub: 'name-1', email: 'ten.dai@gmail.com', name: 'A'.repeat(150) });
    expect(long.user.fullName).toBe('A'.repeat(100));
    const blank = await signUp({ sub: 'name-2', email: 'ten.trong@gmail.com', name: '   ' });
    expect(blank.user.fullName).toBe('ten.trong');
  });

  it('admin thấy tài khoản mới (role HS), cấp thêm role được', async () => {
    const s = await signUp({ sub: 'admin-1', email: 'cho.duyet@gmail.com' });
    const detail = h.expectOk(await h.api('get', `/users/${s.user.id}`, { as: 'admin' }));
    expect(detail).toMatchObject({
      username: 'cho.duyet',
      roles: ['HS'],
      email: 'cho.duyet@gmail.com',
    });
    h.expectOk(
      await h.api('post', `/users/${s.user.id}/roles`, { as: 'admin', body: { role: 'PH' } }),
    );
    const again = await signUp({ sub: 'admin-1', email: 'cho.duyet@gmail.com' });
    expect(again.user.roles.sort()).toEqual(['HS', 'PH']);
  });

  it('tài khoản bị khóa => Google 401; mở khóa => vào lại được', async () => {
    const s = await signUp({ sub: 'lock-1', email: 'bi.khoa@gmail.com' });
    await h.query("UPDATE users SET status = 'LOCKED' WHERE id = $1", [s.user.id]);
    h.expectError(
      await loginGoogle({ sub: 'lock-1', email: 'bi.khoa@gmail.com' }),
      401,
      'INVALID_CREDENTIALS',
    );
    await h.query("UPDATE users SET status = 'ACTIVE' WHERE id = $1", [s.user.id]);
    expect((await signUp({ sub: 'lock-1', email: 'bi.khoa@gmail.com' })).user.id).toBe(s.user.id);
  });

  it('admin xóa tài khoản => Google đó không vào được, cũng không tự tạo lại tài khoản mới', async () => {
    const s = await signUp({ sub: 'del-1', email: 'bi.xoa@gmail.com' });
    h.expectOk(await h.api('delete', `/users/${s.user.id}`, { as: 'admin' }));
    const before = await countUsers();
    h.expectError(
      await loginGoogle({ sub: 'del-1', email: 'bi.xoa@gmail.com' }),
      401,
      'INVALID_CREDENTIALS',
    );
    expect(await countUsers()).toBe(before);
  });

  it('tài khoản chỉ có Google => KHÔNG được tự hủy liên kết (sẽ bị khóa ngoài vĩnh viễn)', async () => {
    const s = await signUp({ sub: 'only-1', email: 'chi.google@gmail.com' });
    expect(s.user.hasPassword).toBe(false);
    h.expectError(
      await h.api('delete', '/auth/google/link', { token: s.accessToken }),
      409,
      'CONFLICT',
    );
    const ids = h.expectOk(await h.api('get', '/auth/identities', { token: s.accessToken }));
    expect(ids.identities).toHaveLength(1);
    // vẫn đăng nhập Google được
    expect((await signUp({ sub: 'only-1', email: 'chi.google@gmail.com' })).user.id).toBe(
      s.user.id,
    );
  });

  it('admin đặt mật khẩu cho tài khoản Google => đăng nhập mật khẩu được, rồi mới hủy liên kết được', async () => {
    const s = await signUp({ sub: 'only-2', email: 'dat.mat.khau@gmail.com' });
    h.expectOk(
      await h.api('put', `/users/${s.user.id}/password`, {
        as: 'admin',
        body: { newPassword: PASSWORD },
      }),
    );
    const viaPassword = h.expectOk(
      await h.api('post', '/auth/login', {
        body: { username: 'dat.mat.khau', password: PASSWORD },
      }),
    );
    expect(viaPassword.user.hasPassword).toBe(true);
    expect(
      h.expectOk(await h.api('delete', '/auth/google/link', { token: viaPassword.accessToken })),
    ).toEqual({ unlinked: true });
  });

  it('tài khoản Google tự đổi mật khẩu => 400 kèm hướng dẫn nhờ admin đặt mật khẩu', async () => {
    const s = await signUp({ sub: 'only-3', email: 'doi.mat.khau@gmail.com' });
    h.expectError(
      await h.api('put', '/users/me/password', {
        token: s.accessToken,
        body: { currentPassword: 'doan.bua@123', newPassword: 'Moi@123456' },
      }),
      400,
    );
    const res = await h.api('put', '/users/me/password', {
      token: s.accessToken,
      body: { currentPassword: 'x', newPassword: 'Moi@123456' },
    });
    expect(res.body.error.message).toMatch(/Google/);
  });

  it('admin đăng nhập thay tài khoản Google mới được (hỗ trợ người dùng)', async () => {
    const s = await signUp({ sub: 'imp-1', email: 'can.ho.tro@gmail.com' });
    const imp = h.expectOk(
      await h.api('post', '/auth/switch-role', { as: 'admin', body: { targetUserId: s.user.id } }),
    );
    const me = h.expectOk(await h.api('get', '/auth/me', { token: imp.accessToken }));
    expect(me.user.id).toBe(s.user.id);
  });
});

describe.skipIf(!hasDatabase)('Tự đăng ký Google + GOOGLE_ALLOWED_DOMAIN', () => {
  const google = createFakeGoogle({ allowedDomain: 'truong.edu.vn' });
  const h = createHarness(
    { ...GOOGLE_ENV, GOOGLE_ALLOWED_DOMAIN: 'truong.edu.vn' },
    { google: google.verifier },
  );
  beforeAll(() => h.start());
  afterAll(() => h.stop());

  it('Gmail cá nhân => 401, không tạo; email trường => tạo tài khoản HS', async () => {
    const before = (await h.one('SELECT count(*)::int AS n FROM users')).n;
    h.expectError(
      await h.api('post', '/auth/google', {
        body: { idToken: google.token({ sub: 'dm-1', email: 'ca.nhan@gmail.com' }) },
      }),
      401,
      'GOOGLE_TOKEN_INVALID',
    );
    expect((await h.one('SELECT count(*)::int AS n FROM users')).n).toBe(before);
    const ok = h.expectOk(
      await h.api('post', '/auth/google', {
        body: {
          idToken: google.token({
            sub: 'dm-2',
            email: 'hs.moi@truong.edu.vn',
            hd: 'truong.edu.vn',
          }),
        },
      }),
    );
    expect(ok).toMatchObject({ newAccount: true, user: { username: 'hs.moi', roles: ['HS'] } });
  });
});

describe.skipIf(!hasDatabase)('Tự đăng ký Google: rate limit chống tạo tài khoản hàng loạt', () => {
  const google = createFakeGoogle();
  const redis = createFakeRedis();
  const h = createHarness(
    { ...GOOGLE_ENV, RATE_LIMIT_ENABLED: 'true' },
    { google: google.verifier, redis },
  );
  beforeAll(() => h.start());
  afterAll(() => h.stop());

  it('20 lần / phút / IP; lần 21 => 429 và không tạo thêm tài khoản', async () => {
    const before = (await h.one('SELECT count(*)::int AS n FROM users')).n;
    for (let i = 0; i < 20; i += 1) {
      h.expectOk(
        await h.api('post', '/auth/google', {
          body: { idToken: google.token({ sub: `rl-${i}`, email: `rl.${i}@gmail.com` }) },
        }),
      );
    }
    h.expectError(
      await h.api('post', '/auth/google', {
        body: { idToken: google.token({ sub: 'rl-x', email: 'rl.x@gmail.com' }) },
      }),
      429,
      'TOO_MANY_REQUESTS',
    );
    expect((await h.one('SELECT count(*)::int AS n FROM users')).n).toBe(before + 20);
  });
});

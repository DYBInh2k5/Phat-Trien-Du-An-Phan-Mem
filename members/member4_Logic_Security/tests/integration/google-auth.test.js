import { randomUUID } from 'node:crypto';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '../../src/common/auth/permissions.js';
import { buildContainer } from '../../src/container.js';
import { createFakeGoogle, TEST_GOOGLE_CLIENT_ID } from '../helpers/fake-google.js';
import { createHarness, hasDatabase, PASSWORD } from '../helpers/harness.js';

describe.skipIf(!hasDatabase)('Đăng nhập bằng Google (tắt tự đăng ký)', () => {
  const google = createFakeGoogle();
  const h = createHarness(
    { GOOGLE_CLIENT_ID: TEST_GOOGLE_CLIENT_ID, GOOGLE_AUTO_SIGNUP: 'false' },
    { google: google.verifier },
  );
  const HS_GOOGLE = { sub: '111', email: 'hs001.ca.nhan@gmail.com' };
  const loginGoogle = (claims = HS_GOOGLE) =>
    h.api('post', '/auth/google', { body: { idToken: google.token(claims) } });
  const link = (as, claims = HS_GOOGLE, password = PASSWORD) =>
    h.api('post', '/auth/google/link', {
      as,
      body: { idToken: google.token(claims), password },
    });

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'HS001', 'HS003', 'ph.huong']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  it('chưa liên kết => 401 GOOGLE_NOT_LINKED (không tự tạo tài khoản)', async () => {
    const before = await h.one('SELECT count(*)::int AS n FROM users');
    h.expectError(await loginGoogle(), 401, 'GOOGLE_NOT_LINKED');
    expect((await h.one('SELECT count(*)::int AS n FROM users')).n).toBe(before.n);
  });

  it('liên kết: sai mật khẩu => 400; đúng => liên kết + thông báo bảo mật', async () => {
    h.expectError(await link('HS001', HS_GOOGLE, 'Sai@123456'), 400, 'BAD_REQUEST');
    const linked = h.expectOk(await link('HS001'));
    expect(linked).toMatchObject({ provider: 'GOOGLE', email: 'hs001.ca.nhan@gmail.com' });
    expect(h.expectOk(await h.api('get', '/auth/identities', { as: 'HS001' }))).toMatchObject({
      googleEnabled: true,
      identities: [{ provider: 'GOOGLE', email: 'hs001.ca.nhan@gmail.com', lastUsedAt: null }],
    });
    const n = await h.one(
      "SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND type = 'SECURITY_GOOGLE_LINKED'",
      [h.ids['user:HS001']],
    );
    expect(n.n).toBe(1);
  });

  it('đăng nhập bằng Google => phiên đầy đủ (access + refresh), dùng như đăng nhập thường', async () => {
    const session = h.expectOk(await loginGoogle());
    expect(session).toMatchObject({
      tokenType: 'Bearer',
      newAccount: false,
      user: { username: 'HS001' },
    });
    expect(session.refreshToken).toBeTruthy();
    const me = h.expectOk(await h.api('get', '/auth/me', { token: session.accessToken }));
    expect(me.user.id).toBe(h.ids['user:HS001']);
    h.expectOk(
      await h.api('post', '/auth/refresh', { body: { refreshToken: session.refreshToken } }),
    );
    const identity = h.expectOk(await h.api('get', '/auth/identities', { as: 'HS001' }));
    expect(identity.identities[0].lastUsedAt).not.toBeNull();
    const audit = await h.one(
      `SELECT after_data FROM audit_logs WHERE action = 'LOGIN' AND entity_id = $1
       ORDER BY created_at DESC LIMIT 1`,
      [h.ids['user:HS001']],
    );
    expect(audit.after_data).toEqual({ method: 'GOOGLE' });
  });

  it('1 Google chỉ cho 1 tài khoản, 1 tài khoản chỉ 1 Google => 409', async () => {
    h.expectError(await link('HS003'), 409, 'CONFLICT');
    h.expectError(await link('HS001', { sub: '222', email: 'khac@gmail.com' }), 409, 'CONFLICT');
  });

  it('token giả / cấp cho app khác => 401 GOOGLE_TOKEN_INVALID; body sai => 422', async () => {
    h.expectError(
      await h.api('post', '/auth/google', {
        body: { idToken: google.token({ ...HS_GOOGLE, aud: 'other.apps.googleusercontent.com' }) },
      }),
      401,
      'GOOGLE_TOKEN_INVALID',
    );
    h.expectError(await h.api('post', '/auth/google', { body: {} }), 422);
  });

  it('tài khoản bị khóa => không đăng nhập được bằng Google', async () => {
    await h.query("UPDATE users SET status = 'LOCKED' WHERE username = 'HS001'");
    try {
      h.expectError(await loginGoogle(), 401, 'INVALID_CREDENTIALS');
    } finally {
      await h.query("UPDATE users SET status = 'ACTIVE' WHERE username = 'HS001'");
    }
  });

  it('đang đăng nhập thay người khác => không liên kết / hủy liên kết được (403)', async () => {
    const as = h.expectOk(
      await h.api('post', '/auth/switch-role', {
        as: 'admin',
        body: { targetUserId: h.ids['user:HS003'] },
      }),
    );
    h.expectError(
      await h.api('post', '/auth/google/link', {
        token: as.accessToken,
        body: { idToken: google.token({ sub: '333', email: 'x@gmail.com' }), password: PASSWORD },
      }),
      403,
    );
    h.expectError(await h.api('delete', '/auth/google/link', { token: as.accessToken }), 403);
  });

  it('hủy liên kết => Google không đăng nhập được nữa; hủy lần 2 => 404; Google đó liên kết được cho người khác', async () => {
    expect(h.expectOk(await h.api('delete', '/auth/google/link', { as: 'HS001' }))).toEqual({
      unlinked: true,
    });
    h.expectError(await loginGoogle(), 401, 'GOOGLE_NOT_LINKED');
    h.expectError(await h.api('delete', '/auth/google/link', { as: 'HS001' }), 404);
    h.expectOk(await link('ph.huong'));
    expect(h.expectOk(await loginGoogle()).user.username).toBe('ph.huong');
  });

  it('chưa đăng nhập => 401 với liên kết / xem liên kết', async () => {
    h.expectError(await h.api('get', '/auth/identities'), 401);
    h.expectError(await h.api('delete', '/auth/google/link'), 401);
  });
});

describe.skipIf(!hasDatabase)(
  'Tự đăng ký bằng Google (mặc định): ai có Gmail cũng vào được, role HS',
  () => {
    const google = createFakeGoogle();
    const h = createHarness(
      { GOOGLE_CLIENT_ID: TEST_GOOGLE_CLIENT_ID },
      { google: google.verifier },
    );
    const NEW = { sub: '900', email: 'ban.moi@gmail.com', name: 'Bạn Mới' };
    const loginGoogle = (claims) =>
      h.api('post', '/auth/google', { body: { idToken: google.token(claims) } });
    const countUsers = async () => (await h.one('SELECT count(*)::int AS n FROM users')).n;
    let session;

    beforeAll(async () => {
      await h.start();
      await h.login('HS001');
    });
    afterAll(() => h.stop());

    it('Google mới => tạo tài khoản HS (chưa gắn học sinh) + liên kết + phiên đăng nhập', async () => {
      const before = await countUsers();
      session = h.expectOk(await loginGoogle(NEW));
      expect(session).toMatchObject({
        newAccount: true,
        tokenType: 'Bearer',
        user: {
          username: 'ban.moi',
          fullName: 'Bạn Mới',
          email: 'ban.moi@gmail.com',
          roles: ['HS'],
        },
      });
      expect(session.refreshToken).toBeTruthy();
      expect(await countUsers()).toBe(before + 1);
      const me = h.expectOk(await h.api('get', '/auth/me', { token: session.accessToken }));
      expect(me.user.username).toBe('ban.moi');
      const ids = h.expectOk(
        await h.api('get', '/auth/identities', { token: session.accessToken }),
      );
      expect(ids.identities).toEqual([
        expect.objectContaining({ provider: 'GOOGLE', email: 'ban.moi@gmail.com' }),
      ]);
      const student = await h.one('SELECT count(*)::int AS n FROM students WHERE user_id = $1', [
        session.user.id,
      ]);
      expect(student.n).toBe(0);
      const audit = await h.one(
        "SELECT after_data FROM audit_logs WHERE action = 'USER_GOOGLE_SIGNUP' AND entity_id = $1",
        [session.user.id],
      );
      expect(audit.after_data).toEqual({ role: 'HS', method: 'GOOGLE' });
    });

    it('lần sau => cùng tài khoản, newAccount=false, không tạo thêm', async () => {
      const before = await countUsers();
      const again = h.expectOk(await loginGoogle(NEW));
      expect(again).toMatchObject({ newAccount: false, user: { id: session.user.id } });
      expect(await countUsers()).toBe(before);
    });

    it('tài khoản tạo từ Google không đăng nhập được bằng mật khẩu (mật khẩu ngẫu nhiên)', async () => {
      for (const password of ['', 'Test@12345', 'ban.moi@gmail.com']) {
        const res = await h.api('post', '/auth/login', { body: { username: 'ban.moi', password } });
        expect(res.status).not.toBe(200);
      }
    });

    it('trùng tên đăng nhập => thêm hậu tố ngẫu nhiên (hs001@gmail.com không chiếm HS001); không có tên => dùng phần trước @', async () => {
      const res = h.expectOk(
        await loginGoogle({ sub: '901', email: 'hs001@gmail.com', name: undefined }),
      );
      expect(res.user.username).toMatch(/^hs001[.][0-9a-f]{6}$/);
      expect(res.user.fullName).toBe('hs001');
    });

    it('email đã thuộc tài khoản khác => 409, không tạo, không tự ghép', async () => {
      await h.query("UPDATE users SET email = 'hs003.that@gmail.com' WHERE username = 'HS003'");
      const before = await countUsers();
      h.expectError(
        await loginGoogle({ sub: '902', email: 'HS003.that@gmail.com' }),
        409,
        'CONFLICT',
      );
      expect(await countUsers()).toBe(before);
      const linked = await h.one(
        "SELECT count(*)::int AS n FROM user_identities WHERE subject = '902'",
      );
      expect(linked.n).toBe(0);
    });

    it('bấm 2 lần cùng lúc => chỉ 1 tài khoản', async () => {
      const before = await countUsers();
      const claims = { sub: '903', email: 'bam.nhanh@gmail.com' };
      const results = await Promise.all([loginGoogle(claims), loginGoogle(claims)]);
      for (const r of results) {
        expect([200, 409]).toContain(r.status);
      }
      expect(results.some((r) => r.status === 200)).toBe(true);
      expect(await countUsers()).toBe(before + 1);
    });

    it('tài khoản HS chưa gắn học sinh: mọi route HS được phép đều không lỗi 500', async () => {
      const { modules } = buildContainer({
        config: h.config,
        pool: {},
        logger: pino({ level: 'silent' }),
      });
      const SKIP = new Set([
        '/auth/logout',
        '/auth/logout-all',
        '/auth/switch-role',
        '/auth/switch-back',
      ]);
      const routes = modules.flatMap((m) =>
        m.routes
          .filter((def) => def.auth !== false)
          .filter((def) => !def.permission || PERMISSIONS[def.permission].includes('HS'))
          .map((def) => ({
            method: def.method,
            path: `${m.prefix}${def.path === '/' ? '' : def.path}`,
          }))
          .filter((r) => !SKIP.has(r.path) && r.path !== '/auth/google/link'),
      );
      expect(routes.length).toBeGreaterThan(10);
      const concrete = (path) => path.replace(/:[A-Za-z]+/g, () => randomUUID());
      for (const route of routes) {
        const res = await h.api(route.method, concrete(route.path), {
          token: session.accessToken,
          body: {},
        });
        const label = `${route.method.toUpperCase()} ${route.path} -> ${res.status}`;
        expect(res.status, label).not.toBe(401);
        expect(res.status, label).toBeLessThan(500);
      }
    });
  },
);

describe.skipIf(!hasDatabase)('Đăng nhập Google khi chưa cấu hình', () => {
  const h = createHarness();
  beforeAll(async () => {
    await h.start();
    await h.login('HS001');
  });
  afterAll(() => h.stop());

  it('POST /auth/google và liên kết => 503; identities báo googleEnabled=false', async () => {
    h.expectError(
      await h.api('post', '/auth/google', { body: { idToken: 'x'.repeat(40) } }),
      503,
      'SERVICE_UNAVAILABLE',
    );
    h.expectError(
      await h.api('post', '/auth/google/link', {
        as: 'HS001',
        body: { idToken: 'x'.repeat(40), password: PASSWORD },
      }),
      503,
    );
    expect(h.expectOk(await h.api('get', '/auth/identities', { as: 'HS001' }))).toEqual({
      googleEnabled: false,
      identities: [],
    });
    h.expectError(await h.api('delete', '/auth/google/link', { as: 'HS001' }), 404);
  });
});

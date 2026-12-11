import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loginGuardKey } from '../../src/common/auth/login-guard.js';
import { createFakeRedis } from '../helpers/fake-redis.js';
import { createHarness, hasDatabase, PASSWORD } from '../helpers/harness.js';

describe.skipIf(!hasDatabase)('Rate limit + khóa tài khoản trên Redis (qua app thật)', () => {
  const redis = createFakeRedis();
  const h = createHarness({ RATE_LIMIT_ENABLED: 'true' }, { redis });
  const rlPrefixes = () =>
    new Set(
      [...redis.data.keys()]
        .filter((k) => k.startsWith('htqllh:rl:'))
        .map((k) => k.slice(0, k.lastIndexOf(':'))),
    );

  beforeAll(() => h.start());
  afterAll(() => h.stop());

  it('login sai 5 lần => lần 6 bị 429; bộ đếm nằm trong Redis, login/refresh tách riêng', async () => {
    const wrong = { username: 'gv.an', password: 'Sai@123456' };
    for (let i = 0; i < 5; i += 1) {
      h.expectError(await h.api('post', '/auth/login', { body: wrong }), 401);
    }
    h.expectError(await h.api('post', '/auth/login', { body: wrong }), 429, 'TOO_MANY_REQUESTS');
    // tài khoản khác cùng IP vẫn đăng nhập được
    await h.login('gv.binh');

    h.expectError(await h.api('post', '/auth/refresh', { body: { refreshToken: 'x' } }), 422);
    expect(rlPrefixes()).toEqual(new Set(['htqllh:rl:login', 'htqllh:rl:refresh']));
  });

  it('sai nhiều lần từ nhiều IP (giả lập) => khóa tài khoản, kể cả mật khẩu đúng; chủ tài khoản được báo', async () => {
    // 19 lần sai "từ các IP khác" đã nằm sẵn trong Redis; lần thứ 20 từ IP này làm khóa
    const key = loginGuardKey('HS001');
    redis.data.set(key, { value: 19, expiresAt: Date.now() + 15 * 60_000 });
    h.expectError(
      await h.api('post', '/auth/login', { body: { username: 'hs001', password: 'Sai@123456' } }),
      401,
      'INVALID_CREDENTIALS',
    );
    const locked = await h.api('post', '/auth/login', {
      body: { username: 'HS001', password: PASSWORD },
    });
    h.expectError(locked, 429, 'ACCOUNT_LOCKED');
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(14 * 60);
    expect(locked.body.error.details.retryAfterSeconds).toBe(Number(locked.headers['retry-after']));

    const { rows } = await h.query(
      `SELECT type FROM notifications WHERE user_id = $1 AND type = 'SECURITY_ACCOUNT_LOCKED'`,
      [h.ids['user:HS001']],
    );
    expect(rows).toHaveLength(1);
    const audit = await h.one(
      `SELECT count(*)::int AS n FROM audit_logs WHERE action = 'ACCOUNT_LOCKED' AND entity_id = $1`,
      [h.ids['user:HS001']],
    );
    expect(audit.n).toBe(1);

    // Hết khóa => đăng nhập đúng được và bộ đếm bị xóa
    redis.data.delete(key);
    await h.login('HS001');
    expect(redis.data.has(key)).toBe(false);
  });

  it('username không tồn tại cũng bị đếm/khóa như thường (không lộ tài khoản có thật)', async () => {
    redis.data.set(loginGuardKey('khong.ton.tai'), { value: 20, expiresAt: Date.now() + 60_000 });
    h.expectError(
      await h.api('post', '/auth/login', { body: { username: 'khong.ton.tai', password: 'x' } }),
      429,
      'ACCOUNT_LOCKED',
    );
  });

  it('giới hạn theo người dùng: đổi mật khẩu 5 lần / 15 phút; người khác không bị ảnh hưởng', async () => {
    await h.login('gv.chi');
    const body = { currentPassword: 'Sai@123456', newPassword: 'Moi@1234567' };
    for (let i = 0; i < 5; i += 1) {
      const res = await h.api('put', '/users/me/password', { as: 'gv.chi', body });
      expect(res.status).not.toBe(429);
    }
    h.expectError(
      await h.api('put', '/users/me/password', { as: 'gv.chi', body }),
      429,
      'TOO_MANY_REQUESTS',
    );
    const other = await h.api('put', '/users/me/password', { as: 'gv.binh', body });
    expect(other.status).not.toBe(429);
    expect(rlPrefixes()).toContain('htqllh:rl:put:/users/me/password');
    // khóa theo user id (băm), chưa đăng nhập => 401 trước khi đếm
    h.expectError(await h.api('put', '/users/me/password', { body }), 401);
  });
});

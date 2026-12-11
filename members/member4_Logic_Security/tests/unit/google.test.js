import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config/env.js';
import { usernameFromEmail } from '../../src/modules/auth/auth.service.js';
import { createFakeGoogle, TEST_GOOGLE_CLIENT_ID } from '../helpers/fake-google.js';

const rejects = (promise, status, code) =>
  expect(promise).rejects.toMatchObject({ status, ...(code ? { code } : {}) });

describe('Google ID token: hợp lệ', () => {
  it('token đúng => trả hồ sơ (email chữ thường), chỉ tải JWKS 1 lần nhờ cache', async () => {
    const g = createFakeGoogle();
    const profile = await g.verifier.verify(g.token());
    expect(profile).toEqual({
      sub: '100000000000000000001',
      email: 'hoc.sinh@gmail.com',
      name: 'Học Sinh',
      picture: null,
      hd: null,
    });
    await g.verifier.verify(g.token({ sub: '2' }));
    expect(g.jwksCalls).toBe(1);
  });

  it('iss dạng không có https cũng hợp lệ (Google dùng cả hai)', async () => {
    const g = createFakeGoogle();
    await g.verifier.verify(g.token({ iss: 'accounts.google.com' }));
  });

  it('cache hết hạn theo max-age => tải lại; Google xoay khóa (kid mới) => tải lại ngay', async () => {
    let t = 1_700_000_000_000;
    const g = createFakeGoogle({ maxAge: 60, now: () => t });
    await g.verifier.verify(g.token());
    t += 61_000;
    await g.verifier.verify(g.token());
    expect(g.jwksCalls).toBe(2);
    g.rotate('kid-2');
    await g.verifier.verify(g.token());
    expect(g.jwksCalls).toBe(3);
  });
});

describe('Google ID token: bị từ chối', () => {
  const g = createFakeGoogle();

  it.each([
    ['cấp cho app khác (aud sai)', { aud: '999-other.apps.googleusercontent.com' }],
    ['không phải Google phát hành (iss sai)', { iss: 'https://evil.example.com' }],
    ['email chưa xác minh', { email_verified: false }],
    ['thiếu email', { email: undefined }],
  ])('%s => 401 GOOGLE_TOKEN_INVALID', async (_name, claims) => {
    await rejects(g.verifier.verify(g.token(claims)), 401, 'GOOGLE_TOKEN_INVALID');
  });

  it('hết hạn (quá 60s dung sai) => 401', async () => {
    await rejects(
      g.verifier.verify(g.token({ iat: 1, exp: Math.floor(Date.now() / 1000) - 120 })),
      401,
      'GOOGLE_TOKEN_INVALID',
    );
  });

  it('ký bằng khóa khác nhưng giả kid của Google => 401', async () => {
    const attacker = createFakeGoogle();
    const forged = attacker.token({}, { key: { ...attacker.keys[0], kid: 'kid-1' } });
    await rejects(g.verifier.verify(forged), 401, 'GOOGLE_TOKEN_INVALID');
  });

  it('kid không có trong JWKS => 401 (sau khi thử tải lại)', async () => {
    const before = g.jwksCalls;
    const token = g.token({}, { key: { ...g.keys[0], kid: 'unknown' } });
    await rejects(g.verifier.verify(token), 401, 'GOOGLE_TOKEN_INVALID');
    expect(g.jwksCalls).toBe(before + 1);
  });

  it('alg none / HS256 (tấn công đổi thuật toán) / chuỗi rác => 401', async () => {
    const payload = jwt.decode(g.token());
    const none = `${Buffer.from(JSON.stringify({ alg: 'none', kid: 'kid-1' })).toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.`;
    await rejects(g.verifier.verify(none), 401);
    const hs = jwt.sign(payload, 'secret', {
      algorithm: 'HS256',
      keyid: 'kid-1',
      noTimestamp: true,
    });
    await rejects(g.verifier.verify(hs), 401);
    await rejects(g.verifier.verify('not-a-jwt-at-all-xxxxxxxx'), 401);
  });

  it('chỉ cho phép tên miền Workspace của trường (hd)', async () => {
    const school = createFakeGoogle({ allowedDomain: 'truong.edu.vn' });
    await school.verifier.verify(school.token({ hd: 'truong.edu.vn' }));
    await rejects(school.verifier.verify(school.token()), 401, 'GOOGLE_TOKEN_INVALID');
    await rejects(
      school.verifier.verify(school.token({ hd: 'truong-khac.edu.vn' })),
      401,
      'GOOGLE_TOKEN_INVALID',
    );
  });

  it('không tải được JWKS của Google => 503', async () => {
    const down = createFakeGoogle();
    down.jwksDown = true;
    await rejects(down.verifier.verify(down.token()), 503, 'SERVICE_UNAVAILABLE');
  });
});

describe('Google: cấu hình', () => {
  const base = {
    DATABASE_URL: 'postgres://x',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
  };
  it('trống => tắt; Client ID sai dạng => dừng khởi động; tên miền chuẩn hóa chữ thường', () => {
    expect(loadConfig(base).google).toBeNull();
    expect(loadConfig({ ...base, GOOGLE_CLIENT_ID: '' }).google).toBeNull();
    expect(
      loadConfig({
        ...base,
        GOOGLE_CLIENT_ID: TEST_GOOGLE_CLIENT_ID,
        GOOGLE_ALLOWED_DOMAIN: 'Truong.EDU.vn',
      }).google,
    ).toEqual({
      clientId: TEST_GOOGLE_CLIENT_ID,
      allowedDomain: 'truong.edu.vn',
      autoSignup: true,
    });
    expect(
      loadConfig({ ...base, GOOGLE_CLIENT_ID: TEST_GOOGLE_CLIENT_ID, GOOGLE_AUTO_SIGNUP: 'false' })
        .google.autoSignup,
    ).toBe(false);
    expect(() => loadConfig({ ...base, GOOGLE_CLIENT_ID: 'abc' })).toThrow(/GOOGLE_CLIENT_ID/);
    expect(() =>
      loadConfig({ ...base, GOOGLE_CLIENT_ID: TEST_GOOGLE_CLIENT_ID, GOOGLE_ALLOWED_DOMAIN: 'x' }),
    ).toThrow(/GOOGLE_ALLOWED_DOMAIN/);
  });
});

describe('Google: tên đăng nhập tự tạo từ email', () => {
  it.each([
    ['Hoc.Sinh+lop10@gmail.com', 'hoc.sinh.lop10'],
    ['Nguyễn.Ánh@gmail.com', 'nguyen.anh'],
    ['ab@gmail.com', 'google.ab'],
    ['...@gmail.com', 'google.user'],
    [`${'a'.repeat(60)}@gmail.com`, 'a'.repeat(40)],
  ])('%s => %s (hợp lệ với ràng buộc username)', (email, expected) => {
    const username = usernameFromEmail(email);
    expect(username).toBe(expected);
    expect(username).toMatch(/^[A-Za-z0-9._-]{3,50}$/);
  });
});

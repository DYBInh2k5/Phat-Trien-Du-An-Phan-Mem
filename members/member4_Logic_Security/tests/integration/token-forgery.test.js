import { createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BASE_ENV, createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Tấn công token: mọi biến thể giả mạo đều phải => 401 và KHÔNG lộ dữ liệu.
 * Token hợp lệ được lấy từ login thật; token giả được ký lại / sửa tay.
 */
const ACCESS = BASE_ENV.JWT_ACCESS_SECRET;
const REFRESH = BASE_ENV.JWT_REFRESH_SECRET;
const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const decode = (token) =>
  JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));

describe.skipIf(!hasDatabase)('Token giả mạo / hết hạn / sai loại', () => {
  const h = createHarness();
  let hs;
  let admin;

  beforeAll(async () => {
    await h.start();
    hs = await h.login('HS001');
    admin = await h.login('admin');
  });
  afterAll(() => h.stop());

  const me = (token) => h.api('get', '/auth/me', { token });
  const sign = (claims, secret = ACCESS, options = {}) =>
    jwt.sign(claims, secret, { algorithm: 'HS256', expiresIn: 900, ...options });

  it('token thật vẫn chạy (đối chứng)', async () => {
    h.expectOk(await me(hs.accessToken));
  });

  it('alg=none (bỏ chữ ký) => 401', async () => {
    const payload = decode(hs.accessToken);
    for (const alg of ['none', 'None', 'NONE']) {
      const forged = `${b64({ alg, typ: 'JWT' })}.${b64(payload)}.`;
      h.expectError(await me(forged), 401, 'UNAUTHENTICATED');
    }
  });

  it('đổi sub sang ADMIN nhưng giữ chữ ký cũ => 401 (leo quyền)', async () => {
    const [header, , signature] = hs.accessToken.split('.');
    const payload = { ...decode(hs.accessToken), sub: decode(admin.accessToken).sub };
    h.expectError(await me(`${header}.${b64(payload)}.${signature}`), 401);
  });

  it('ký bằng secret sai / secret rỗng / secret của refresh => 401', async () => {
    const claims = { ...decode(hs.accessToken) };
    delete claims.exp;
    delete claims.iat;
    for (const secret of ['sai-secret', 'x', REFRESH]) {
      h.expectError(await me(sign(claims, secret)), 401);
    }
  });

  it('dùng thuật toán khác HS256 (HS512, HS384) dù đúng secret => 401', async () => {
    const claims = { ...decode(hs.accessToken) };
    delete claims.exp;
    delete claims.iat;
    for (const algorithm of ['HS384', 'HS512']) {
      h.expectError(await me(sign(claims, ACCESS, { algorithm })), 401);
    }
  });

  it('refresh token dùng làm access (sai typ) => 401; access dùng làm refresh => 401', async () => {
    h.expectError(await me(hs.refreshToken), 401);
    const res = await h.api('post', '/auth/refresh', { body: { refreshToken: hs.accessToken } });
    expect(res.status).toBe(401);
  });

  it('đúng secret nhưng thiếu / sai claim (typ, sid, sub không phải uuid) => 401', async () => {
    const base = decode(hs.accessToken);
    const variants = [
      { typ: base.typ, sid: base.sid }, // thiếu sub
      { sub: base.sub, sid: base.sid }, // thiếu typ
      { sub: base.sub, typ: 'access' }, // thiếu sid
      { sub: 'admin', typ: 'access', sid: base.sid },
      { sub: "' OR 1=1 --", typ: 'access', sid: base.sid },
      { sub: base.sub, typ: 'refresh', sid: base.sid },
      { sub: base.sub, typ: 'access', sid: 123 },
    ];
    for (const claims of variants) {
      h.expectError(await me(sign(claims)), 401);
    }
  });

  // Thiết kế: JWT không trạng thái + danh sách phiên ĐÃ THU HỒI (không lưu phiên đang sống).
  // Có secret thì đúc được mọi token, nên kiểm "sid có tồn tại" không thêm an toàn; secret là ranh giới.
  // Các test dưới ghi lại đúng hành vi đó để ai đổi thiết kế sẽ thấy ngay.
  it('thu hồi theo sid: mọi token mang sid đã thu hồi đều bị chặn, kể cả đổi sub', async () => {
    const victim = await h.login('ph.huong');
    const { sid } = decode(victim.accessToken);
    h.expectOk(await h.api('post', '/auth/logout', { token: victim.accessToken }));
    for (const sub of [decode(victim.accessToken).sub, decode(admin.accessToken).sub]) {
      h.expectError(await me(sign({ sub, typ: 'access', sid, ims: Date.now() })), 401);
    }
  });

  it('logout-all chặn mọi token phát hành trước mốc, kể cả token đúc với sid mới', async () => {
    const victim = await h.login('gv.chi');
    const { sub } = decode(victim.accessToken);
    const before = Date.now() - 1000;
    h.expectOk(await h.api('post', '/auth/logout-all', { token: victim.accessToken }));
    h.expectError(
      await me(
        sign({ sub, typ: 'access', sid: '00000000-0000-4000-8000-000000000001', ims: before }),
      ),
      401,
    );
  });

  it('tự thêm claim imp (giả làm admin đang nhập vai) không mang lại quyền admin', async () => {
    const claims = { ...decode(hs.accessToken), imp: decode(admin.accessToken).sub };
    delete claims.exp;
    delete claims.iat;
    const res = await h.api('get', '/users', { token: sign(claims, 'khong-biet-secret') });
    expect(res.status).toBe(401);
  });

  it('token hết hạn => 401 TOKEN_EXPIRED (phân biệt với token hỏng)', async () => {
    const claims = { ...decode(hs.accessToken), exp: Math.floor(Date.now() / 1000) - 10 };
    delete claims.iat;
    h.expectError(await me(jwt.sign(claims, ACCESS, { algorithm: 'HS256' })), 401, 'TOKEN_EXPIRED');
  });

  it('token có nbf ở tương lai => 401', async () => {
    const claims = { ...decode(hs.accessToken) };
    delete claims.exp;
    delete claims.iat;
    h.expectError(await me(sign(claims, ACCESS, { notBefore: 3600 })), 401);
  });

  it('chữ ký bị cắt / thêm ký tự / sai base64 => 401', async () => {
    const t = hs.accessToken;
    for (const bad of [
      t.slice(0, -1),
      `${t}A`,
      `${t}.extra`,
      t.replace(/\./g, ''),
      `${t.split('.')[0]}..${t.split('.')[2]}`,
      `!!!.${t.split('.')[1]}.${t.split('.')[2]}`,
      'Bearer',
      ' ',
      'x'.repeat(10_000),
    ]) {
      const res = await me(bad);
      expect(res.status, bad.slice(0, 40)).toBe(401);
    }
  });

  it('header Authorization biến thể: thiếu Bearer, Basic, chữ thường, 2 token => 401', async () => {
    for (const header of [
      hs.accessToken,
      `Basic ${hs.accessToken}`,
      `Token ${hs.accessToken}`,
      `Bearer ${hs.accessToken} ${hs.accessToken}`,
      'Bearer',
      'Bearer ',
    ]) {
      const res = await h.api('get', '/auth/me').set('Authorization', header);
      expect(res.status, header.slice(0, 20)).toBe(401);
    }
  });

  it('token ký tay HMAC đúng chuẩn với secret thật vẫn phải qua kiểm tra phiên (chặn token "đúc" từ secret lộ khi phiên bị thu hồi)', async () => {
    const session = await h.login('HS003');
    const claims = decode(session.accessToken);
    h.expectOk(await h.api('post', '/auth/logout', { token: session.accessToken }));
    const header = b64({ alg: 'HS256', typ: 'JWT' });
    const payload = b64({ ...claims, exp: Math.floor(Date.now() / 1000) + 600 });
    const signature = createHmac('sha256', ACCESS)
      .update(`${header}.${payload}`)
      .digest('base64url');
    h.expectError(await me(`${header}.${payload}.${signature}`), 401);
  });

  it('không lỗi nào lộ secret hay chi tiết thư viện JWT', async () => {
    const res = await me(`${b64({ alg: 'HS256' })}.${b64({ sub: 1 })}.abc`);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/secret|jsonwebtoken|invalid signature|jwt malformed/i);
  });
});

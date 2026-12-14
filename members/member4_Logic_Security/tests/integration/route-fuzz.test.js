import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';
import { listRoutes, SESSION_ROUTES, shapeOf } from '../helpers/routes.js';

/**
 * Fuzz SINH TỰ ĐỘNG cho MỌI route: dữ liệu rác không bao giờ được làm server trả 500, lộ stack trace
 * hay sai định dạng lỗi. Gọi bằng ADMIN để vượt tầng RBAC và chạm tới validate / service / DB.
 * Thêm route mới là tự được fuzz.
 */
const BAD_IDS = [
  'abc',
  '1 OR 1=1',
  "'; DROP TABLE users;--",
  '../../etc/passwd',
  '00000000-0000-0000-0000-00000000000g',
  'x'.repeat(300),
  '%00',
];
const BAD_BODIES = [
  null,
  [],
  'chuoi',
  123,
  true,
  { ['__proto__']: { isAdmin: true } },
  { constructor: { prototype: { isAdmin: true } } },
  { a: { b: { c: { d: { e: { f: { g: 1 } } } } } } },
];
const WEIRD_VALUES = [
  null,
  '',
  ' ',
  'x'.repeat(10_000),
  '😀👨‍👩‍👧 Tiếng Việt',
  -1,
  1e308,
  Number.MAX_SAFE_INTEGER,
  [],
  {},
  true,
  '<script>alert(1)</script>',
  '2025-02-30',
];
const BAD_QUERIES = [
  { page: '-1' },
  { page: '0' },
  { limit: '999999' },
  { limit: 'abc' },
  { page: '1.5' },
  { khongTonTai: '1' },
  { sort: 'password_hash' },
  { status: ['A', 'B'] },
];

function assertSafe(res, def, label) {
  const msg = `${label} => ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`;
  const allowed5xx = def.errors ?? [];
  expect(res.status === 500 || (res.status > 500 && !allowed5xx.includes(res.status)), msg).toBe(
    false,
  );
  const text = JSON.stringify(res.body ?? '');
  expect(text, msg).not.toMatch(/node_modules|\n\s+at |stack|password_?hash|\$2[aby]\$/i);
  if (res.status >= 400 && !def.raw) {
    expect(res.body?.success, msg).toBe(false);
    expect(res.body?.error?.code, msg).toBeTruthy();
    expect(res.body?.requestId, msg).toBeTruthy();
  }
}

describe.skipIf(!hasDatabase)('Fuzz mọi route: không bao giờ 500', () => {
  const h = createHarness();
  let routes = [];

  beforeAll(async () => {
    await h.start();
    await h.login('admin');
    routes = listRoutes(h.config).filter((r) => !SESSION_ROUTES.has(r.fullPath));
  });
  afterAll(() => h.stop());

  const call = (def, path, { body, query } = {}) =>
    h.api(def.method, path, { as: def.auth === false ? undefined : 'admin', body, query });
  const validPath = (def) =>
    def.fullPath.replace(':role', 'GV').replace(/:[A-Za-z]+/g, h.ids.HS001);

  it('có đủ route để fuzz', () => {
    expect(routes.length).toBeGreaterThan(80);
  });

  it('tham số đường dẫn rác => 4xx (thường là 422), không 500', async () => {
    let count = 0;
    for (const def of routes.filter(
      (r) => /:[A-Za-z]+/.test(r.fullPath) && !r.fullPath.includes(':role'),
    )) {
      for (const bad of BAD_IDS) {
        const path = def.fullPath.replace(/:[A-Za-z]+/g, encodeURIComponent(bad));
        const res = await call(def, path, { body: {} });
        assertSafe(res, def, `${def.method.toUpperCase()} ${path}`);
        expect(res.status, `${def.method} ${path}`).toBeGreaterThanOrEqual(400);
        count += 1;
      }
    }
    expect(count).toBeGreaterThan(200);
  });

  it('body không phải object (null, mảng, chuỗi, số, prototype pollution, lồng sâu) => không 500', async () => {
    for (const def of routes.filter((r) => r.schemas?.body)) {
      for (const body of BAD_BODIES) {
        // Gửi JSON thô: supertest không tự gửi được số / boolean / null trần.
        const res = await h
          .api(def.method, validPath(def), { as: def.auth === false ? undefined : 'admin' })
          .set('Content-Type', 'application/json')
          .send(JSON.stringify(body));
        assertSafe(
          res,
          def,
          `${def.method.toUpperCase()} ${def.fullPath} body=${JSON.stringify(body)}`,
        );
      }
    }
    // Prototype pollution không lọt vào Object.prototype của process.
    expect({}.isAdmin).toBeUndefined();
    expect(Object.prototype.isAdmin).toBeUndefined();
  });

  it('từng field nhận giá trị kỳ quặc (null, chuỗi 10k, emoji, số khổng lồ, XSS...) => không 500', async () => {
    let count = 0;
    for (const def of routes.filter((r) => r.schemas?.body)) {
      const shape = shapeOf(def.schemas.body);
      if (!shape) {
        continue;
      }
      for (const field of Object.keys(shape)) {
        for (const value of WEIRD_VALUES) {
          const res = await call(def, validPath(def), { body: { [field]: value } });
          assertSafe(res, def, `${def.method.toUpperCase()} ${def.fullPath} {${field}}`);
          count += 1;
        }
      }
    }
    expect(count).toBeGreaterThan(500);
  });

  it('query rác cho mọi route GET => không 500; route có validate query thì trả 422', async () => {
    for (const def of routes.filter((r) => r.method === 'get')) {
      for (const query of BAD_QUERIES) {
        const res = await call(def, validPath(def), { query });
        assertSafe(res, def, `GET ${def.fullPath}?${JSON.stringify(query)}`);
        if (def.schemas?.query && 'khongTonTai' in query) {
          expect(res.status, def.fullPath).toBe(422);
        }
      }
    }
  });

  it('Content-Type lạ (text/plain, form, xml) cho route có body => không 500', async () => {
    for (const def of routes.filter((r) => r.schemas?.body)) {
      for (const [type, payload] of [
        ['text/plain', 'xin chao'],
        ['application/xml', '<a>1</a>'],
        ['application/json', '{"hong": '],
      ]) {
        const res = await h
          .api(def.method, validPath(def), { as: def.auth === false ? undefined : 'admin' })
          .set('Content-Type', type)
          .send(payload);
        assertSafe(res, def, `${def.method.toUpperCase()} ${def.fullPath} ${type}`);
      }
    }
  });

  it('sau toàn bộ fuzz: server vẫn khỏe, dữ liệu nền không bị đổi', async () => {
    const health = await h.api('get', '/health');
    expect(health.status).toBe(200);
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM users WHERE username = 'admin' AND status = 'ACTIVE'",
    );
    expect(n).toBe(1);
    h.expectOk(await h.api('get', '/auth/me', { as: 'admin' }));
  });
});

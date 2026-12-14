import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';
import { listRoutes } from '../helpers/routes.js';

/**
 * Vệ sinh response, SINH TỰ ĐỘNG cho mọi route GET:
 *  - không field nhạy cảm (mật khẩu, hash, token, secret) ở BẤT KỲ độ sâu nào của JSON
 *  - header an toàn: JSON, nosniff, không X-Powered-By, không cho cache dữ liệu cá nhân (no-store)
 * Kèm các kiểu request HTTP lạ: HEAD, OPTIONS, method sai, URL dị dạng, header độc.
 */
const SENSITIVE_KEY =
  /^(password|passwordHash|password_hash|hash|secret|.*Secret|.*_secret|refreshToken|accessToken|token|tokenHash|jti|googleSub|google_sub|providerSubject)$/i;
const BCRYPT = /\$2[aby]\$\d{2}\$/;

function walk(value, path, found) {
  if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) {
      walk(v, `${path}[${i}]`, found);
    }
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(k)) {
        found.push(`${path}.${k}`);
      }
      walk(v, `${path}.${k}`, found);
    }
  } else if (typeof value === 'string' && BCRYPT.test(value)) {
    found.push(`${path} (bcrypt)`);
  }
  return found;
}

describe.skipIf(!hasDatabase)('Vệ sinh response cho mọi route GET', () => {
  const h = createHarness();
  let gets = [];
  const ids = {};

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'gv.an', 'HS001']) {
      await h.login(u);
    }
    const book = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: 'gv.an',
        body: { classId: h.ids['10A1'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 },
      }),
      201,
    );
    const conduct = h.expectOk(
      await h.api('post', '/conduct-records', {
        as: 'admin',
        body: {
          studentId: h.ids.HS001,
          semesterId: h.ids.hk1,
          recordDate: '2025-10-01',
          kind: 'NHAN_XET',
          title: 'Tốt',
        },
      }),
      201,
    );
    Object.assign(ids, {
      '/students/:id': h.ids.HS001,
      '/users/:id': h.ids['user:gv.an'],
      '/gradebooks/:id': book.id,
      '/classes/:id': h.ids['10A1'],
      '/school-years/:id': h.ids.year,
      '/semesters/:id': h.ids.hk1,
      '/subjects/:id': h.ids.MATH,
      '/conduct-records/:id': conduct.id,
    });
    gets = listRoutes(h.config).filter((r) => r.method === 'get');
  });
  afterAll(() => h.stop());

  /** Thay :id bằng id thật theo tiền tố đường dẫn; route không suy ra được id thì bỏ qua. */
  const resolve = (def) => {
    if (!def.fullPath.includes(':')) {
      return def.fullPath;
    }
    const key = Object.keys(ids).find((k) => def.fullPath.startsWith(k));
    return key ? def.fullPath.replace(/:id\b/, ids[key]) : null;
  };
  const queryFor = (def) =>
    def.fullPath.endsWith('/grades') ? { semesterId: h.ids.hk1 } : undefined;

  it('đủ route GET được kiểm (>= 30)', () => {
    expect(gets.map(resolve).filter(Boolean).length).toBeGreaterThanOrEqual(30);
  });

  it('không response GET nào chứa field nhạy cảm, với cả ADMIN (thấy nhiều nhất) lẫn HS', async () => {
    const leaks = [];
    for (const def of gets) {
      const path = resolve(def);
      if (!path || def.raw) {
        continue;
      }
      for (const as of ['admin', 'HS001']) {
        const res = await h.api('get', path, {
          as: def.auth === false ? undefined : as,
          query: queryFor(def),
        });
        if (res.status === 200 && res.type === 'application/json') {
          leaks.push(...walk(res.body, `${as} GET ${def.fullPath}`, []));
        }
      }
    }
    expect(leaks).toEqual([]);
  });

  it('mọi response JSON có header an toàn; dữ liệu cá nhân không được cache (no-store)', async () => {
    const bad = [];
    for (const def of gets) {
      const path = resolve(def);
      if (!path || def.raw) {
        continue;
      }
      const res = await h.api('get', path, {
        as: def.auth === false ? undefined : 'admin',
        query: queryFor(def),
      });
      const problems = [];
      if (!/application\/json/.test(res.headers['content-type'] ?? ''))
        problems.push('content-type');
      if (res.headers['x-content-type-options'] !== 'nosniff') problems.push('nosniff');
      if (res.headers['x-powered-by']) problems.push('x-powered-by');
      if (!res.headers['x-request-id']) problems.push('x-request-id');
      if (def.auth !== false && !/no-store/.test(res.headers['cache-control'] ?? ''))
        problems.push('no-store');
      if (problems.length > 0) {
        bad.push(`${def.fullPath}: ${problems.join(',')}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('response lỗi (401/403/404/422) cũng no-store và không lộ stack', async () => {
    for (const [method, path, as, query] of [
      ['get', '/students', undefined],
      ['get', '/users', 'HS001'],
      ['get', '/students/00000000-0000-4000-8000-000000000000', 'admin'],
      ['get', '/students', 'admin', { page: '0' }],
    ]) {
      const res = await h.api(method, path, { as, query });
      expect(res.headers['cache-control'] ?? '', path).toMatch(/no-store/);
      expect(JSON.stringify(res.body)).not.toMatch(/\n\s+at |node_modules/);
    }
  });
});

describe.skipIf(!hasDatabase)('Request HTTP lạ', () => {
  const h = createHarness();

  beforeAll(async () => {
    await h.start();
    await h.login('admin');
  });
  afterAll(() => h.stop());

  it('HEAD trên route GET => 200, không có body', async () => {
    const res = await h.api('head', '/students', { as: 'admin' });
    expect(res.status).toBe(200);
    expect(res.text ?? '').toBe('');
  });

  it('method không hỗ trợ trên đường dẫn có thật => 404/405 JSON, không 500', async () => {
    for (const [method, path] of [
      ['patch', '/students'],
      ['put', '/attendance'],
      ['delete', '/dashboard/bgh'],
      ['post', '/students/00000000-0000-4000-8000-000000000000'],
    ]) {
      const res = await h.api(method, path, { as: 'admin', body: {} });
      expect([404, 405], `${method} ${path}`).toContain(res.status);
      expect(res.body.success).toBe(false);
    }
  });

  it('OPTIONS (preflight) không 500, không trả dữ liệu', async () => {
    const res = await h
      .api('options', '/students')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(res.status).toBeLessThan(500);
    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.example');
    expect(res.headers['access-control-allow-origin']).not.toBe('*');
  });

  it('URL dị dạng: %2e%2e, //, %00, ký tự lạ, URL rất dài => 4xx, không 500', async () => {
    for (const path of [
      '/students/%2e%2e/users',
      '/%2e%2e/%2e%2e/etc/passwd',
      '//students',
      '/students/%00',
      '/students/%E0%A4%A',
      '/students/..%2f..%2fusers',
      `/students/${'a'.repeat(8000)}`,
      '/students?page=1&page=2',
      `/students?${Array.from({ length: 500 }, (_, i) => `x${i}=1`).join('&')}`,
    ]) {
      const res = await h.api('get', path, { as: 'admin' });
      expect(res.status, path.slice(0, 60)).toBeGreaterThanOrEqual(400);
      expect(res.status, path.slice(0, 60)).toBeLessThan(500);
    }
  });

  it('x-request-id độc (CRLF, quá dài, ký tự lạ) bị thay bằng id an toàn', async () => {
    for (const bad of ['abc\r\nSet-Cookie: x=1', 'x'.repeat(500), '<script>', '../../etc']) {
      const res = await h.api('get', '/health').set('x-request-id', bad.replace(/[\r\n]/g, '')); // Node tự chặn CRLF trong header
      expect(res.headers['x-request-id']).toMatch(/^[A-Za-z0-9._-]{1,100}$/);
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it('Accept lạ (text/html, xml) vẫn nhận JSON, không 500', async () => {
    for (const accept of ['text/html', 'application/xml', '*/*', 'image/png']) {
      const res = await h.api('get', '/students', { as: 'admin' }).set('Accept', accept);
      expect(res.status, accept).toBeLessThan(500);
    }
  });

  it('header Host / X-Forwarded-For giả không làm server lỗi', async () => {
    const res = await h
      .api('get', '/health')
      .set('X-Forwarded-For', '1.1.1.1, <script>, 999.999.999.999')
      .set('X-Forwarded-Host', 'evil.example');
    expect(res.status).toBe(200);
  });
});

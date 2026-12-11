import { describe, expect, it } from 'vitest';
import { API, allowedRoles, BASE_URL, call, fail, loadSpec, ok } from '../lib/client.js';

export default () =>
  describe('01. Nền tảng HTTP', () => {
    let spec;

    it('health ở cả /health và /api/v1/health, báo DB up + version', async () => {
      for (const path of ['//health', '/health']) {
        const data = ok(await call('get', path));
        expect(data).toMatchObject({ status: 'ok', database: 'up' });
        expect(data.version).toMatch(/^\d+\.\d+\.\d+$/);
      }
    });

    it('OpenAPI 3.1 hợp lệ: mọi operation có summary, tag, security đúng, operationId không trùng', async () => {
      spec = await loadSpec();
      expect(spec.openapi).toMatch(/^3\.1/);
      const ops = Object.entries(spec.paths).flatMap(([path, methods]) =>
        Object.entries(methods).map(([method, op]) => ({ path, method, op })),
      );
      expect(ops.length).toBeGreaterThanOrEqual(60);
      const publicOps = [];
      for (const { path, method, op } of ops) {
        expect(path.startsWith('/api/v1/'), path).toBe(true);
        expect(op.summary, path).toBeTruthy();
        expect(op.tags?.length, path).toBeGreaterThan(0);
        expect(Object.keys(op.responses).length, path).toBeGreaterThan(0);
        if (Array.isArray(op.security) && op.security.length === 0) {
          publicOps.push(`${method} ${path}`);
        }
        if (op.requestBody) {
          expect(['post', 'put', 'patch'], `${method} ${path} có body`).toContain(method);
        }
        // Route đổi dữ liệu không được là GET
        if (method === 'get') {
          expect(op.requestBody, path).toBeUndefined();
        }
      }
      expect(publicOps.sort()).toEqual([
        'post /api/v1/auth/google',
        'post /api/v1/auth/login',
        'post /api/v1/auth/refresh',
        'post /api/v1/auth/register',
      ]);
      const ids = ops.map((o) => o.op.operationId).filter(Boolean);
      expect(new Set(ids).size).toBe(ids.length);
      // Mọi route có permission đều ghi rõ role trong tài liệu
      const undocumented = ops.filter(
        (o) =>
          o.op.security === undefined &&
          !allowedRoles(o.op) &&
          !/\/auth\/|\/users\/me/.test(o.path),
      );
      expect(undocumented.map((o) => o.path)).toEqual([]);
    });

    it('Swagger UI: / chuyển hướng tới /api/v1/docs/ và trang docs trả HTML', async () => {
      const root = await fetch(`${BASE_URL}/`, { redirect: 'manual' });
      expect(root.status).toBe(302);
      expect(root.headers.get('location')).toBe('/api/v1/docs/');
      const docs = await fetch(`${API}/docs/`);
      expect(docs.status).toBe(200);
      expect(await docs.text()).toContain('swagger');
    });

    it('header bảo mật (helmet) và không lộ X-Powered-By', async () => {
      const res = await call('get', '/health');
      expect(res.headers.get('x-powered-by')).toBeNull();
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
      expect(res.headers.get('strict-transport-security')).toContain('max-age=');
      expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    });

    it('X-Request-Id: tự sinh UUID; nhận lại id hợp lệ client gửi; bỏ id độc hại', async () => {
      const auto = await call('get', '/nope');
      expect(auto.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
      const mine = await call('get', '/nope', { headers: { 'x-request-id': 'client-trace-123' } });
      expect(mine.headers.get('x-request-id')).toBe('client-trace-123');
      expect(mine.body.requestId).toBe('client-trace-123');
      const evil = await call('get', '/nope', {
        headers: { 'x-request-id': `${'a'.repeat(300)}` },
      });
      expect(evil.headers.get('x-request-id')).not.toBe('a'.repeat(300));
    });

    it('route không tồn tại / sai method => 404 envelope chuẩn', async () => {
      fail(await call('get', '/khong-ton-tai'), 404, 'NOT_FOUND');
      fail(await call('patch', '/auth/login', { body: {} }), 404, 'NOT_FOUND');
      fail(await call('get', '//khong-co'), 404, 'NOT_FOUND');
      // Không có API cũ ngoài prefix /api/v1
      fail(await call('get', '//api/students'), 404);
      fail(await call('get', '//api/v2/students'), 404);
    });

    it('JSON hỏng => 400 BAD_REQUEST (không 500)', async () => {
      const res = await call('post', '/auth/login', {
        rawBody: '{"username": "admin", ',
        headers: { 'content-type': 'application/json' },
      });
      fail(res, 400, 'BAD_REQUEST');
    });

    it('body sai kiểu (mảng, chuỗi, text/plain) => 422 chứ không 500', async () => {
      fail(await call('post', '/auth/login', { body: [] }), 422, 'VALIDATION_ERROR');
      // JSON nguyên thủy bị parser strict từ chối => 400
      fail(
        await call('post', '/auth/login', {
          rawBody: '"x"',
          headers: { 'content-type': 'application/json' },
        }),
        400,
      );
      fail(
        await call('post', '/auth/login', {
          rawBody: 'username=admin',
          headers: { 'content-type': 'text/plain' },
        }),
        422,
      );
    });

    it('payload > 1MB => 413 PAYLOAD_TOO_LARGE', async () => {
      const res = await call('post', '/auth/login', {
        body: { username: 'admin', password: 'x', pad: 'x'.repeat(1_100_000) },
      });
      fail(res, 413, 'PAYLOAD_TOO_LARGE');
    });

    it('CORS: origin cho phép nhận header, origin lạ thì không; preflight trả 204', async () => {
      const allowed = await fetch(`${API}/health`, {
        headers: { origin: 'http://localhost:5173' },
      });
      expect(allowed.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
      const evil = await fetch(`${API}/health`, { headers: { origin: 'https://evil.example' } });
      expect(evil.headers.get('access-control-allow-origin')).toBeNull();
      const preflight = await fetch(`${API}/students`, {
        method: 'OPTIONS',
        headers: {
          origin: 'http://localhost:5173',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'authorization,content-type',
        },
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get('access-control-allow-methods')).toContain('POST');
    });

    it('token sai định dạng / chữ ký giả / alg=none => 401', async () => {
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'x', roles: ['ADMIN'] })}.`;
      for (const token of ['abc', 'Bearer', none, `${none}fakesig`]) {
        fail(await call('get', '/auth/me', { token }), 401);
      }
      fail(
        await call('get', '/auth/me', { headers: { authorization: 'Basic YWRtaW46YWRtaW4=' } }),
        401,
      );
    });
  });

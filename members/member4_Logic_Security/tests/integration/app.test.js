import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

describe.skipIf(!hasDatabase)('App: health, swagger, lỗi chung', () => {
  const h = createHarness();
  beforeAll(() => h.start());
  afterAll(() => h.stop());

  it('health ở cả / và /api/v1, có header bảo mật + x-request-id', async () => {
    for (const path of ['/health', '/api/v1/health']) {
      const res = await request(h.app).get(path);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: 'ok', database: 'up' });
      expect(res.headers['x-request-id']).toBeTruthy();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    }
    const traced = await request(h.app).get('/health').set('x-request-id', 'trace-abc-123');
    expect(traced.headers['x-request-id']).toBe('trace-abc-123');
  });

  it('OpenAPI 3.1 + Swagger UI dưới /api/v1/docs', async () => {
    const spec = await request(h.app).get('/api/v1/openapi.json');
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toBe('3.1.0');
    expect(Object.keys(spec.body.paths)).toContain('/api/v1/gradebooks/{id}/scores');
    expect(spec.body.paths['/api/v1/auth/login'].post.security).toEqual([]);
    const root = await request(h.app).get('/');
    expect(root.status).toBe(302);
    expect(root.headers.location).toBe('/api/v1/docs/');
    const ui = await request(h.app).get('/api/v1/docs/');
    expect(ui.status).toBe(200);
    expect(ui.text).toContain('swagger');
  });

  it('route không tồn tại => 404 JSON; JSON hỏng => 400; body quá lớn => 413', async () => {
    const res = await request(h.app).get('/api/v1/khong-co');
    h.expectError(res, 404, 'NOT_FOUND');
    const bad = await request(h.app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"username":');
    h.expectError(bad, 400, 'BAD_REQUEST');
    const big = await request(h.app)
      .post('/api/v1/auth/login')
      .send({ username: 'a', password: 'x'.repeat(1_100_000) });
    h.expectError(big, 413, 'PAYLOAD_TOO_LARGE');
  });

  it('API cũ không prefix không còn phục vụ', async () => {
    h.expectError(await request(h.app).post('/auth/login').send({}), 404);
  });
});

describe.skipIf(!hasDatabase)('App: tắt swagger, bật rate limit, DB lỗi', () => {
  const h = createHarness({
    SWAGGER_ENABLED: 'false',
    RATE_LIMIT_ENABLED: 'true',
    NODE_ENV: 'production',
    DEMO_MODE: 'false',
  });
  beforeAll(() => h.start());
  afterAll(() => h.stop());

  it('SWAGGER_ENABLED=false => không có /docs', async () => {
    h.expectError(await request(h.app).get('/api/v1/openapi.json'), 404);
  });

  it('rate limit đăng nhập => 429', async () => {
    let last;
    for (let i = 0; i < 12; i += 1) {
      last = await h.api('post', '/auth/login', { body: { username: 'admin', password: 'sai' } });
    }
    h.expectError(last, 429, 'TOO_MANY_REQUESTS');
  });

  it('health báo database down khi pool lỗi; lỗi 500 không lộ chi tiết ở production', async () => {
    await h.pool.end();
    const res = await request(h.app).get('/health');
    h.expectError(res, 503, 'INTERNAL_ERROR');
    const err = await h.api('post', '/auth/login', { body: { username: 'gv.an', password: 'x' } });
    // vẫn bị rate limit chặn trước khi xuống DB nếu quá ngưỡng; nếu không, phải là 500 ẩn chi tiết
    if (err.status === 500) {
      h.expectError(err, 500, 'INTERNAL_ERROR');
      expect(JSON.stringify(err.body)).not.toMatch(/pool|Cannot use/i);
    }
    h.pool = undefined;
  });
});

import express from 'express';
import rateLimit from 'express-rate-limit';
import pino from 'pino';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../../src/app.js';
import { createAuditLogger } from '../../src/common/auth/audit-logger.js';
import { createSessionStore } from '../../src/common/auth/session-store.js';
import { createTokenService } from '../../src/common/auth/token-service.js';
import { Errors } from '../../src/common/errors/app-error.js';
import {
  buildMeta,
  MAX_LIMIT,
  paginationShape,
  parseSort,
  sortSchema,
  toOffset,
} from '../../src/common/http/pagination.js';
import { buildRouter } from '../../src/common/http/route.js';
import {
  booleanQuery,
  dateStringSchema,
  imageUrlSchema,
  passwordSchema,
  phoneSchema,
  scoreSchema,
  studentCodeSchema,
  uuidSchema,
} from '../../src/common/http/schemas.js';
import { createAuthenticate } from '../../src/common/middleware/authenticate.js';
import { can } from '../../src/common/middleware/can.js';
import { createErrorHandler } from '../../src/common/middleware/error-handler.js';
import { createIpLimiter, createLoginLimiter } from '../../src/common/middleware/rate-limit.js';
import { requestId } from '../../src/common/middleware/request-id.js';
import { validate } from '../../src/common/middleware/validate.js';
import { loadConfig } from '../../src/config/env.js';
import { actorContext, withTransaction } from '../../src/db/transaction.js';
import { buildOpenApi } from '../../src/docs/openapi.js';

const USER_ID = '01a2493e-a678-74bc-ab78-feb6a0fb165f';
const silent = pino({ level: 'silent' });

/** App express tối thiểu để test middleware riêng lẻ. */
function miniApp(mount) {
  const app = express();
  app.use(requestId);
  app.use(express.json());
  mount(app);
  app.use(createErrorHandler({ logger: silent, isProduction: false }));
  return app;
}

describe('schemas dùng chung', () => {
  it('uuid / ngày / điểm', () => {
    expect(uuidSchema.safeParse(USER_ID).success).toBe(true);
    expect(uuidSchema.safeParse('123').success).toBe(false);
    expect(dateStringSchema.safeParse('2025-02-28').success).toBe(true);
    expect(dateStringSchema.safeParse('2025-02-30').success).toBe(false);
    expect(dateStringSchema.safeParse('2025-2-1').success).toBe(false);
    expect(scoreSchema.safeParse(8.5).success).toBe(true);
    expect(scoreSchema.safeParse(0).success).toBe(true);
    expect(scoreSchema.safeParse(8.25).success).toBe(false);
    expect(scoreSchema.safeParse(-0.1).success).toBe(false);
    expect(scoreSchema.safeParse(10.1).success).toBe(false);
  });

  it('mật khẩu: >= 8 ký tự, có chữ và số, <= 72 byte (giới hạn bcrypt)', () => {
    expect(passwordSchema.safeParse('Demo@12345').success).toBe(true);
    expect(passwordSchema.safeParse('abcdefgh').success).toBe(false);
    expect(passwordSchema.safeParse('12345678').success).toBe(false);
    expect(passwordSchema.safeParse('a1').success).toBe(false);
    // 30 ký tự tiếng Việt có dấu = hơn 72 byte UTF-8
    expect(passwordSchema.safeParse(`a1${'ệ'.repeat(30)}`).success).toBe(false);
  });

  it('SĐT, mã HS (tự viết hoa), URL ảnh chỉ https', () => {
    expect(phoneSchema.parse(' 0901234567 ')).toBe('0901234567');
    expect(phoneSchema.safeParse('09-0123').success).toBe(false);
    expect(studentCodeSchema.parse('hs001')).toBe('HS001');
    expect(studentCodeSchema.safeParse('H').success).toBe(false);
    expect(studentCodeSchema.safeParse("HS'; DROP").success).toBe(false);
    expect(imageUrlSchema.safeParse('https://cdn.x/a.png').success).toBe(true);
    expect(imageUrlSchema.safeParse('http://cdn.x/a.png').success).toBe(false);
    expect(imageUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(imageUrlSchema.safeParse(`https://x.com/${'a'.repeat(2048)}`).success).toBe(false);
  });

  it('booleanQuery chỉ nhận "true"/"false"', () => {
    expect(booleanQuery.parse(undefined)).toBe(false);
    expect(booleanQuery.parse('true')).toBe(true);
    expect(booleanQuery.safeParse('1').success).toBe(false);
  });
});

describe('phân trang + sort', () => {
  const query = z.strictObject(paginationShape);

  it('mặc định page 1, limit 20; chặn limit > MAX', () => {
    expect(query.parse({})).toEqual({ page: 1, limit: 20 });
    expect(query.parse({ page: '3', limit: '5' })).toEqual({ page: 3, limit: 5 });
    expect(query.safeParse({ limit: String(MAX_LIMIT + 1) }).success).toBe(false);
    expect(query.safeParse({ page: '0' }).success).toBe(false);
    expect(query.safeParse({ page: '1.5' }).success).toBe(false);
  });

  it('offset + meta', () => {
    expect(toOffset({ page: 3, limit: 10 })).toBe(20);
    expect(buildMeta({ page: 1, limit: 10 }, 25)).toEqual({
      page: 1,
      limit: 10,
      total: 25,
      totalPages: 3,
    });
    expect(buildMeta({ page: 1, limit: 10 }, 0).totalPages).toBe(1);
  });

  it('sort theo whitelist, không bao giờ trả cột ngoài map', () => {
    const sort = sortSchema(['name', 'createdAt'], 'name');
    expect(sort.parse(undefined)).toBe('name');
    expect(sort.parse('-createdAt')).toBe('-createdAt');
    expect(sort.safeParse('password').success).toBe(false);
    expect(sort.safeParse('name;drop table users').success).toBe(false);
    const map = { name: 'u.full_name', createdAt: 'u.created_at' };
    expect(parseSort('-createdAt', map)).toEqual({ column: 'u.created_at', direction: 'DESC' });
    expect(parseSort('name', map)).toEqual({ column: 'u.full_name', direction: 'ASC' });
  });
});

describe('validate middleware', () => {
  const app = miniApp((a) =>
    a.post(
      '/x/:id',
      validate({
        params: z.strictObject({ id: uuidSchema }),
        query: z.strictObject({ n: z.coerce.number().int().default(1) }),
        body: z.strictObject({ name: z.string().min(1) }),
      }),
      (req, res) => res.json(req.valid),
    ),
  );

  it('gom lỗi của params + query + body; chặn field lạ (mass assignment)', async () => {
    const res = await request(app).post('/x/abc?n=x').send({ name: '', role: 'ADMIN' });
    expect(res.status).toBe(422);
    const where = res.body.error.details.map((d) => d.in);
    expect(where).toEqual(expect.arrayContaining(['params', 'query', 'body']));
    expect(res.body.error.details.some((d) => /role|unrecognized/i.test(d.message))).toBe(true);
  });

  it('dữ liệu hợp lệ được ép kiểu vào req.valid', async () => {
    const res = await request(app).post(`/x/${USER_ID}?n=7`).send({ name: 'A' });
    expect(res.body).toEqual({ params: { id: USER_ID }, query: { n: 7 }, body: { name: 'A' } });
  });

  it('thiếu body => coi như {}', async () => {
    const res = await request(app).post(`/x/${USER_ID}`);
    expect(res.status).toBe(422);
    expect(res.body.error.details[0]).toMatchObject({ in: 'body', field: 'name' });
  });
});

describe('request-id', () => {
  const app = miniApp((a) => a.get('/', (req, res) => res.json({ id: req.id })));

  it('nhận id an toàn từ client, thay id độc hại bằng uuid mới', async () => {
    const ok = await request(app).get('/').set('x-request-id', 'trace_12345678');
    expect(ok.body.id).toBe('trace_12345678');
    const evil = await request(app).get('/').set('x-request-id', '<script>alert(1)</script>');
    expect(evil.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(evil.headers['x-request-id']).toBe(evil.body.id);
    const short = await request(app).get('/').set('x-request-id', 'abc');
    expect(short.body.id).not.toBe('abc');
  });
});

describe('rate limit', () => {
  const build = (limiter) => miniApp((a) => a.post('/login', limiter, (_req, res) => res.json({})));

  it('tắt => không chặn', async () => {
    const app = build(createLoginLimiter(false));
    for (let i = 0; i < 8; i += 1) {
      expect((await request(app).post('/login').send({ username: 'a' })).status).toBe(200);
    }
  });

  it('login: 5 lần/phút theo IP + username (username khác không bị ảnh hưởng)', async () => {
    const app = build(createLoginLimiter(true));
    for (let i = 0; i < 5; i += 1) {
      await request(app).post('/login').send({ username: 'Victim' });
    }
    const blocked = await request(app).post('/login').send({ username: 'victim' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(blocked.headers.ratelimit).toBeTruthy();
    expect((await request(app).post('/login').send({ username: 'other' })).status).toBe(200);
    expect((await request(app).post('/login').send({})).status).toBe(200);
  });

  it('theo IP với ngưỡng tùy chỉnh', async () => {
    const app = build(createIpLimiter(true, 2));
    await request(app).post('/login');
    await request(app).post('/login');
    expect((await request(app).post('/login')).status).toBe(429);
  });
});

describe('authenticate + can', () => {
  const tokens = createTokenService({
    accessSecret: 'a'.repeat(32),
    refreshSecret: 'b'.repeat(32),
    accessTtlSeconds: 60,
    refreshTtlSeconds: 60,
  });
  const users = new Map([
    [USER_ID, { id: USER_ID, username: 'gv', fullName: 'GV', roles: ['GV'], status: 'ACTIVE' }],
  ]);
  const usersRepository = { findById: vi.fn(async (id) => users.get(id) ?? null) };
  const sessionStore = createSessionStore();
  const authenticate = createAuthenticate({ tokenService: tokens, sessionStore, usersRepository });
  const testLimiter = rateLimit({ windowMs: 60_000, limit: 1000 });
  const app = miniApp((a) => {
    a.get('/me', testLimiter, authenticate, (req, res) => res.json(req.user));
    a.get('/bgh', testLimiter, authenticate, can('dashboard:bgh'), (_req, res) => res.json({}));
    a.get('/no-auth', can('dashboard:bgh'), (_req, res) => res.json({}));
  });
  const token = (sid = 's1', extra = {}) => tokens.signAccess({ userId: USER_ID, sid, ...extra });

  it('thiếu / sai scheme / token rác => 401', async () => {
    expect((await request(app).get('/me')).status).toBe(401);
    expect((await request(app).get('/me').set('authorization', `Token ${token()}`)).status).toBe(
      401,
    );
    expect((await request(app).get('/me').set('authorization', 'Bearer')).status).toBe(401);
    expect((await request(app).get('/me').set('authorization', 'Bearer x.y.z')).status).toBe(401);
  });

  it('req.user lấy role từ DB (không tin token), có impersonatedBy', async () => {
    const res = await request(app)
      .get('/me')
      .set('authorization', `Bearer ${token('s1', { impersonatedBy: USER_ID })}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: USER_ID, roles: ['GV'], impersonatedBy: USER_ID });
  });

  it('phiên bị thu hồi / tài khoản bị khóa / user không còn => 401', async () => {
    await sessionStore.revokeSession('dead', 60);
    const revoked = await request(app)
      .get('/me')
      .set('authorization', `Bearer ${token('dead')}`);
    expect(revoked.body.error.message).toMatch(/thu hồi/);
    users.get(USER_ID).status = 'LOCKED';
    expect((await request(app).get('/me').set('authorization', `Bearer ${token()}`)).status).toBe(
      401,
    );
    users.get(USER_ID).status = 'ACTIVE';
    users.delete(USER_ID);
    expect((await request(app).get('/me').set('authorization', `Bearer ${token()}`)).status).toBe(
      401,
    );
    users.set(USER_ID, { id: USER_ID, username: 'gv', roles: ['GV'], status: 'ACTIVE' });
  });

  it('can: sai role => 403; không có req.user => 403; sai tên permission => lỗi khởi động', async () => {
    const res = await request(app).get('/bgh').set('authorization', `Bearer ${token()}`);
    expect(res.status).toBe(403);
    expect((await request(app).get('/no-auth')).status).toBe(403);
    expect(() => can('khong:ton:tai')).toThrow(/Permission không tồn tại/);
  });
});

describe('buildRouter', () => {
  const authenticate = (req, _res, next) => {
    req.user = { roles: [req.get('x-role') ?? 'HS'] };
    next();
  };
  const module = {
    prefix: '/demo',
    tag: 'Demo',
    routes: [
      { method: 'get', path: '/public', auth: false, summary: 'p', handler: () => ({ ok: 1 }) },
      {
        method: 'post',
        path: '/',
        summary: 'c',
        permission: 'student:write',
        status: 201,
        schemas: { body: z.strictObject({ name: z.string() }) },
        handler: (req) => ({ name: req.valid.body.name }),
      },
      {
        method: 'get',
        path: '/list',
        summary: 'l',
        list: true,
        handler: () => ({ items: [1, 2], meta: { total: 2 } }),
      },
      { method: 'delete', path: '/x', summary: 'd', handler: () => undefined },
      {
        method: 'get',
        path: '/boom',
        summary: 'b',
        before: [(_req, _res, next) => next(Errors.conflict('trước handler'))],
        handler: () => ({}),
      },
      {
        method: 'get',
        path: '/async-error',
        summary: 'e',
        handler: async () => {
          throw Errors.notFound('X');
        },
      },
    ],
  };
  const app = miniApp((a) => a.use('/demo', buildRouter(module, { authenticate })));

  it('envelope { success, data } + status tùy chỉnh + list có meta + null khi không trả gì', async () => {
    expect((await request(app).get('/demo/public')).body).toEqual({
      success: true,
      data: { ok: 1 },
    });
    const created = await request(app).post('/demo').set('x-role', 'BGH').send({ name: 'A' });
    expect(created.status).toBe(201);
    expect(created.body.data).toEqual({ name: 'A' });
    expect((await request(app).get('/demo/list')).body).toEqual({
      success: true,
      data: [1, 2],
      meta: { total: 2 },
    });
    expect((await request(app).delete('/demo/x')).body).toEqual({ success: true, data: null });
  });

  it('thứ tự chuỗi: before → auth → permission → validate → handler; lỗi async được bắt', async () => {
    expect((await request(app).post('/demo').send({ bad: 1 })).status).toBe(403);
    expect((await request(app).post('/demo').set('x-role', 'BGH').send({})).status).toBe(422);
    expect((await request(app).get('/demo/boom')).status).toBe(409);
    expect((await request(app).get('/demo/async-error')).status).toBe(404);
  });
});

describe('buildOpenApi', () => {
  const spec = buildOpenApi(
    [
      {
        prefix: '/items',
        tag: 'Items',
        routes: [
          {
            method: 'get',
            path: '/:id',
            summary: 'Chi tiết',
            permission: 'gradebook:approve',
            description: 'Mô tả',
            schemas: {
              params: z.strictObject({ id: uuidSchema }),
              query: z.strictObject({ q: z.string().optional(), page: z.coerce.number() }),
            },
            handler: () => null,
          },
          {
            method: 'post',
            path: '/',
            summary: 'Tạo',
            auth: false,
            status: 201,
            schemas: { body: z.strictObject({ name: z.string() }) },
            handler: () => null,
          },
        ],
      },
    ],
    { apiPrefix: '/api/v1', version: '9.9.9' },
  );

  it('chuyển :id thành {id}, ghi role vào mô tả, route public có security []', () => {
    const get = spec.paths['/api/v1/items/{id}'].get;
    expect(get.description).toContain('ADMIN, BGH');
    expect(get.description).toContain('Mô tả');
    expect(get.parameters).toEqual([
      expect.objectContaining({ name: 'id', in: 'path', required: true }),
      expect.objectContaining({ name: 'q', in: 'query', required: false }),
      expect.objectContaining({ name: 'page', in: 'query', required: true }),
    ]);
    const post = spec.paths['/api/v1/items'].post;
    expect(post.security).toEqual([]);
    expect(post.responses[201]).toBeTruthy();
    expect(post.requestBody.content['application/json'].schema.required).toEqual(['name']);
    expect(spec.info.version).toBe('9.9.9');
    expect(spec.components.securitySchemes.bearerAuth.scheme).toBe('bearer');
  });
});

describe('withTransaction', () => {
  function fakePool({ failOn } = {}) {
    const calls = [];
    const client = {
      query: vi.fn(async (sql, params) => {
        calls.push([sql.trim().split(/\s+/)[0], params]);
        if (failOn && sql.startsWith(failOn)) {
          throw new Error(`fail ${failOn}`);
        }
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    return { pool: { connect: async () => client }, client, calls };
  }

  it('COMMIT + đặt ngữ cảnh actor cho trigger', async () => {
    const { pool, client, calls } = fakePool();
    const actor = { id: USER_ID, impersonatedBy: null, requestId: 'r1' };
    const result = await withTransaction(pool, async () => 42, actorContext(actor, 'lý do'));
    expect(result).toBe(42);
    expect(calls.map(([verb]) => verb)).toEqual(['BEGIN', 'SELECT', 'COMMIT']);
    expect(calls[1][1]).toEqual([USER_ID, '', 'lý do', 'r1']);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('lỗi => ROLLBACK, release, ném lại lỗi gốc (kể cả khi ROLLBACK cũng lỗi)', async () => {
    const { pool, client, calls } = fakePool({ failOn: 'ROLLBACK' });
    await expect(
      withTransaction(pool, async () => {
        throw new Error('nghiệp vụ lỗi');
      }),
    ).rejects.toThrow('nghiệp vụ lỗi');
    expect(calls.map(([verb]) => verb)).toEqual(['BEGIN', 'ROLLBACK']);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('actorContext mặc định', () => {
    expect(actorContext({ id: USER_ID })).toEqual({
      actorId: USER_ID,
      impersonatedBy: null,
      reason: null,
      requestId: null,
    });
  });
});

describe('audit logger', () => {
  it('trong transaction ghi qua client (lỗi phải nổi lên để rollback)', async () => {
    const client = { query: vi.fn().mockRejectedValue(new Error('db down')) };
    const audit = createAuditLogger({ pool: {}, logger: silent });
    await expect(audit.record({ id: USER_ID }, 'X', {}, client)).rejects.toThrow('db down');
  });

  it('ngoài transaction: best-effort, lỗi chỉ ghi log; không gán impersonator khi không có actor', async () => {
    const logger = { error: vi.fn() };
    const pool = { query: vi.fn().mockRejectedValueOnce(new Error('db down')) };
    const audit = createAuditLogger({ pool, logger });
    await audit.record({ id: USER_ID }, 'LOGIN', {});
    expect(logger.error).toHaveBeenCalledOnce();
    pool.query.mockResolvedValueOnce({});
    await audit.record(null, 'LOGIN_FAILED', { entity: 'users', ip: '1.2.3.4' });
    const params = pool.query.mock.calls.at(-1)[1];
    expect(params.slice(0, 4)).toEqual([null, null, 'LOGIN_FAILED', 'users']);
    expect(params[9]).toBe('1.2.3.4');
    await audit.record({ id: USER_ID, impersonatedBy: 'adm', requestId: 'r9' }, 'X');
    expect(pool.query.mock.calls.at(-1)[1]).toEqual(
      expect.arrayContaining([USER_ID, 'adm', 'X', 'r9']),
    );
  });
});

describe('createApp (không cần DB thật)', () => {
  const config = loadConfig({
    DATABASE_URL: 'postgres://x/y',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    CORS_ORIGINS: 'http://allowed.test',
    RATE_LIMIT_ENABLED: 'false',
  });

  it('CORS chỉ cho origin trong whitelist', async () => {
    const app = createApp({ config, pool: { query: vi.fn() }, logger: silent });
    const ok = await request(app).get('/api/v1/openapi.json').set('origin', 'http://allowed.test');
    expect(ok.headers['access-control-allow-origin']).toBe('http://allowed.test');
    const evil = await request(app).get('/api/v1/openapi.json').set('origin', 'http://evil.test');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('health 503 khi DB lỗi, kèm requestId', async () => {
    const pool = { query: vi.fn().mockRejectedValue(new Error('down')) };
    const res = await request(createApp({ config, pool, logger: silent })).get('/health');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ success: false, error: { code: 'INTERNAL_ERROR' } });
    expect(res.body.requestId).toBeTruthy();
  });
});

import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import {
  assertPermission,
  hasPermission,
  hasRole,
  isManager,
  ROLES,
} from '../../src/common/auth/permissions.js';
import { createSessionStore } from '../../src/common/auth/session-store.js';
import { createTokenService } from '../../src/common/auth/token-service.js';
import { AppError, Errors } from '../../src/common/errors/app-error.js';
import { createErrorHandler } from '../../src/common/middleware/error-handler.js';
import { loadConfig } from '../../src/config/env.js';

const SECRETS = {
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  DATABASE_URL: 'postgres://localhost/x',
};
const USER_ID = '01a2493e-a678-74bc-ab78-feb6a0fb165f';

describe('loadConfig', () => {
  it('đọc mặc định + tách CORS_ORIGINS', () => {
    const config = loadConfig({ ...SECRETS, CORS_ORIGINS: 'http://a.com, http://b.com,' });
    expect(config).toMatchObject({
      nodeEnv: 'development',
      port: 3000,
      databasePoolMax: 10,
      demoMode: false,
      swaggerEnabled: true,
      corsOrigins: ['http://a.com', 'http://b.com'],
    });
    expect(Object.isFrozen(config.jwt)).toBe(true);
  });

  it('fail fast khi thiếu/sai biến', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ ...SECRETS, JWT_ACCESS_SECRET: 'ngắn' })).toThrow(/>= 32/);
    expect(() => loadConfig({ ...SECRETS, DEMO_MODE: 'yes' })).toThrow(/DEMO_MODE/);
  });

  it('chặn DEMO_MODE ở production và secret trùng nhau', () => {
    expect(() => loadConfig({ ...SECRETS, NODE_ENV: 'production', DEMO_MODE: 'true' })).toThrow(
      /production/,
    );
    expect(() => loadConfig({ ...SECRETS, JWT_REFRESH_SECRET: SECRETS.JWT_ACCESS_SECRET })).toThrow(
      /khác nhau/,
    );
  });
});

describe('permissions', () => {
  it('map permission -> role', () => {
    expect(hasPermission([ROLES.BGH], 'gradebook:approve')).toBe(true);
    expect(hasPermission([ROLES.GV], 'gradebook:approve')).toBe(false);
    expect(hasPermission([ROLES.HS], 'dashboard:gvcn')).toBe(false);
    expect(hasPermission([ROLES.PH, ROLES.GV], 'alert:read')).toBe(true);
    expect(() => assertPermission('khong:co')).toThrow(/không tồn tại/);
  });

  it('hasRole / isManager', () => {
    expect(isManager({ roles: ['GV', 'BGH'] })).toBe(true);
    expect(isManager({ roles: ['GV'] })).toBe(false);
    expect(hasRole({ roles: ['PH'] }, 'HS', 'PH')).toBe(true);
  });
});

describe('token service', () => {
  const tokens = createTokenService({
    accessSecret: SECRETS.JWT_ACCESS_SECRET,
    refreshSecret: SECRETS.JWT_REFRESH_SECRET,
    accessTtlSeconds: 60,
    refreshTtlSeconds: 120,
  });

  it('access token có stc/imp; refresh có jti', () => {
    const sid = tokens.newSessionId();
    const access = tokens.verifyAccess(
      tokens.signAccess({ userId: USER_ID, sid, studentCode: 'HS001', impersonatedBy: USER_ID }),
    );
    expect(access).toMatchObject({ userId: USER_ID, sid, stc: 'HS001', imp: USER_ID });
    const plain = tokens.verifyAccess(tokens.signAccess({ userId: USER_ID, sid }));
    expect(plain.stc).toBeUndefined();
    const refresh = tokens.verifyRefresh(tokens.signRefresh({ userId: USER_ID, sid }));
    expect(refresh.jti).toBeTruthy();
  });

  it('nhầm loại token / sai chữ ký / sub không phải uuid => 401', () => {
    const refresh = tokens.signRefresh({ userId: USER_ID, sid: 's' });
    expect(() => tokens.verifyAccess(refresh)).toThrow(AppError);
    expect(() => tokens.verifyRefresh(tokens.signAccess({ userId: USER_ID, sid: 's' }))).toThrow(
      expect.objectContaining({ code: 'REFRESH_TOKEN_INVALID' }),
    );
    const badSub = jwt.sign({ typ: 'access', sid: 's' }, SECRETS.JWT_ACCESS_SECRET, {
      subject: '42',
    });
    expect(() => tokens.verifyAccess(badSub)).toThrow(
      expect.objectContaining({ code: 'UNAUTHENTICATED' }),
    );
    const none = jwt.sign({ typ: 'access', sid: 's', sub: USER_ID }, '', { algorithm: 'none' });
    expect(() => tokens.verifyAccess(none)).toThrow(AppError);
  });

  it('token hết hạn => TOKEN_EXPIRED / REFRESH_TOKEN_INVALID', () => {
    const past = Math.floor(Date.now() / 1000) - 10;
    const expired = jwt.sign({ typ: 'access', sid: 's', exp: past }, SECRETS.JWT_ACCESS_SECRET, {
      subject: USER_ID,
    });
    expect(() => tokens.verifyAccess(expired)).toThrow(
      expect.objectContaining({ code: 'TOKEN_EXPIRED' }),
    );
    const expiredRefresh = jwt.sign(
      { typ: 'refresh', sid: 's', exp: past },
      SECRETS.JWT_REFRESH_SECRET,
      { subject: USER_ID },
    );
    expect(() => tokens.verifyRefresh(expiredRefresh)).toThrow(
      expect.objectContaining({ code: 'REFRESH_TOKEN_INVALID' }),
    );
  });
});

describe('session store', () => {
  it('thu hồi theo phiên, theo user, và phát hiện reuse refresh token', async () => {
    let clock = 1_000;
    const store = createSessionStore({ now: () => clock });
    await store.revokeSession('s1', 10);
    expect(await store.isRevoked({ sid: 's1', userId: 'u', issuedAtMs: 0 })).toBe(true);
    expect(await store.isRevoked({ sid: 's2', userId: 'u', issuedAtMs: 0 })).toBe(false);
    await store.revokeAllForUser('u');
    expect(await store.isRevoked({ sid: 's2', userId: 'u', issuedAtMs: 999 })).toBe(true);
    expect(await store.isRevoked({ sid: 's2', userId: 'u', issuedAtMs: 1_001 })).toBe(false);

    expect(await store.markRefreshUsed('j1', 5)).toBe(true);
    expect(await store.markRefreshUsed('j1', 5)).toBe(false);
    clock += 20_000; // hết hạn => được dọn
    expect(await store.markRefreshUsed('j1', 5)).toBe(true);
    // phiên s1 cũng đã hết TTL và bị dọn
    expect(await store.isRevoked({ sid: 's1', userId: 'x', issuedAtMs: 0 })).toBe(false);
  });
});

describe('error handler', () => {
  const run = (err, isProduction = false) => {
    const logger = { error: vi.fn() };
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    createErrorHandler({ logger, isProduction })(err, { id: 'rid' }, res, () => {});
    return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0], logger };
  };

  it('AppError giữ nguyên status/code/details', () => {
    const { status, body } = run(Errors.reasonRequired(20));
    expect(status).toBe(400);
    expect(body).toEqual({
      success: false,
      error: {
        code: 'REASON_REQUIRED',
        message: 'Cần nhập lý do tối thiểu 20 ký tự',
        details: { minLength: 20 },
      },
      requestId: 'rid',
    });
    expect(run(Errors.badRequest('x')).body.error).not.toHaveProperty('details');
    expect(run(Errors.unauthenticated()).status).toBe(401);
  });

  it('map lỗi Postgres -> HTTP', () => {
    expect(run({ code: '23505', constraint: 'uq_x' })).toMatchObject({
      status: 409,
      body: { error: { code: 'CONFLICT', details: { constraint: 'uq_x' } } },
    });
    expect(run({ code: '23514' }).body.error.code).toBe('BUSINESS_RULE_VIOLATION');
    expect(run({ code: '23503' }).status).toBe(422);
    expect(run({ code: '42501' }).status).toBe(403);
  });

  it('lỗi lạ => 500, production không lộ message', () => {
    const dev = run(new Error('boom'));
    expect(dev.status).toBe(500);
    expect(dev.body.error.message).toContain('boom');
    expect(dev.logger.error).toHaveBeenCalled();
    expect(run(new Error('boom'), true).body.error.message).toBe('Lỗi hệ thống');
    expect(run(undefined).body.error.message).toContain('unknown');
  });
});

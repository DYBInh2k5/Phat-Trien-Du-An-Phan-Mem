import { randomUUID } from 'node:crypto';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '../../src/common/auth/permissions.js';
import { buildContainer } from '../../src/container.js';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Ma trận phân quyền SINH TỰ ĐỘNG từ khai báo route: thêm route mới là tự được kiểm.
 *  - Route cần đăng nhập, không token => 401
 *  - Role KHÔNG có permission => 403 với thông báo mặc định của tầng RBAC
 *  - Role CÓ permission => không bao giờ bị tầng RBAC chặn (có thể 404/422/409 do dữ liệu giả)
 */
const ACCOUNTS = { ADMIN: 'admin', BGH: 'bgh.lan', GV: 'gv.chi', HS: 'HS001', PH: 'ph.huong' };
const RBAC_MESSAGE = 'Bạn không có quyền thực hiện thao tác này';
// Các route làm thay đổi phiên đăng nhập của chính người gọi: kiểm riêng ở auth-users.test.js
const SKIP = new Set([
  '/auth/logout',
  '/auth/logout-all',
  '/auth/switch-role',
  '/auth/switch-back',
]);

describe.skipIf(!hasDatabase)('Ma trận RBAC: mọi route × mọi vai trò', () => {
  const h = createHarness();
  let routes = [];

  beforeAll(async () => {
    await h.start();
    for (const username of Object.values(ACCOUNTS)) {
      await h.login(username);
    }
    const { modules } = buildContainer({
      config: h.config,
      pool: {},
      logger: pino({ level: 'silent' }),
    });
    routes = modules.flatMap((module) =>
      module.routes.map((def) => ({
        ...def,
        fullPath: `${module.prefix}${def.path === '/' ? '' : def.path}`,
      })),
    );
  });
  afterAll(() => h.stop());

  const concrete = (path) => path.replace(':role', 'GV').replace(/:[A-Za-z]+/g, () => randomUUID());

  it('khai báo route hợp lệ: method + permission có thật + mọi route có summary', () => {
    expect(routes.length).toBeGreaterThan(50);
    for (const route of routes) {
      expect(['get', 'post', 'put', 'patch', 'delete']).toContain(route.method);
      expect(route.summary, route.fullPath).toBeTruthy();
      if (route.permission) {
        expect(PERMISSIONS[route.permission], route.fullPath).toBeDefined();
      }
    }
    const keys = routes.map((r) => `${r.method} ${r.fullPath}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('chỉ các route đăng nhập (mật khẩu / Google) / đăng ký / refresh là public', () => {
    const publicRoutes = routes.filter((r) => r.auth === false).map((r) => r.fullPath);
    expect(publicRoutes.sort()).toEqual([
      '/auth/google',
      '/auth/login',
      '/auth/refresh',
      '/auth/register',
    ]);
    // Mọi route cần đăng nhập mà không phải /auth/* hoặc /users/me* đều phải khai báo permission.
    // Ngoại lệ có chủ đích: quyền phụ thuộc body (kind) nên kiểm trong service (có test riêng ở uploads.test.js).
    const PERMISSION_IN_SERVICE = ['/uploads/signature'];
    const missing = routes.filter(
      (r) =>
        r.auth !== false &&
        !r.permission &&
        !r.fullPath.startsWith('/auth') &&
        !r.fullPath.startsWith('/users/me') &&
        !PERMISSION_IN_SERVICE.includes(r.fullPath),
    );
    expect(missing.map((r) => r.fullPath)).toEqual([]);
  });

  it('không token => 401 ở mọi route cần đăng nhập', async () => {
    for (const route of routes.filter((r) => r.auth !== false)) {
      const res = await h.api(route.method, concrete(route.fullPath), { body: {} });
      expect(res.status, `${route.method.toUpperCase()} ${route.fullPath}`).toBe(401);
    }
  });

  for (const [role, username] of Object.entries(ACCOUNTS)) {
    it(`vai trò ${role}: bị chặn đúng chỗ, không bị chặn nhầm`, async () => {
      for (const route of routes.filter((r) => r.permission && !SKIP.has(r.fullPath))) {
        const allowed = PERMISSIONS[route.permission].includes(role);
        const res = await h.api(route.method, concrete(route.fullPath), { as: username, body: {} });
        const label = `${role} ${route.method.toUpperCase()} ${route.fullPath} -> ${res.status}`;
        expect(res.status, label).not.toBe(401);
        expect(res.status, label).toBeLessThan(500);
        const blockedByRbac = res.status === 403 && res.body.error.message === RBAC_MESSAGE;
        expect(blockedByRbac, label).toBe(!allowed);
      }
    });
  }
});

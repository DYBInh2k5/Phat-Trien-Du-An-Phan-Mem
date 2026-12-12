import { describe, expect, it } from 'vitest';
import { allowedRoles, call, FAKE_ID, loadSpec, RBAC_MESSAGE } from '../lib/client.js';
import { ACCOUNTS } from './02-auth.js';

const ROLE_ACCOUNT = {
  ADMIN: ACCOUNTS.ADMIN,
  BGH: ACCOUNTS.BGH,
  GV: ACCOUNTS.GV,
  HS: ACCOUNTS.HS,
  PH: ACCOUNTS.PH,
};
// Các route đổi phiên của chính người gọi: đã kiểm riêng ở kịch bản 02
const SKIP = /\/auth\/(logout|logout-all|switch-role|switch-back)$/;

const concrete = (path) =>
  path
    .replace('/api/v1', '')
    .replace('{role}', 'GV')
    .replace(/\{[^}]+\}/g, FAKE_ID);

export default () =>
  describe('03. Ma trận phân quyền sinh từ OpenAPI (mọi route × mọi vai trò)', () => {
    let ops = [];

    it('nạp danh sách route từ /openapi.json của server', async () => {
      const spec = await loadSpec();
      ops = Object.entries(spec.paths).flatMap(([path, methods]) =>
        Object.entries(methods).map(([method, op]) => ({
          path,
          method,
          op,
          roles: allowedRoles(op),
        })),
      );
      expect(ops.length).toBeGreaterThanOrEqual(60);
    });

    it('không token => 401 UNAUTHENTICATED ở mọi route cần đăng nhập', async () => {
      const failures = [];
      for (const { path, method, op } of ops) {
        if (Array.isArray(op.security) && op.security.length === 0) {
          continue;
        }
        const res = await call(method, concrete(path), { body: method === 'get' ? undefined : {} });
        if (res.status !== 401 || res.error?.code !== 'UNAUTHENTICATED') {
          failures.push(`${method} ${path} -> ${res.status}`);
        }
      }
      expect(failures).toEqual([]);
    });

    for (const [role, username] of Object.entries(ROLE_ACCOUNT)) {
      it(`vai trò ${role}: chỉ bị chặn ở route không có quyền, không bao giờ 5xx`, async () => {
        const failures = [];
        for (const { path, method, roles } of ops) {
          if (!roles || SKIP.test(path)) {
            continue;
          }
          const res = await call(method, concrete(path), {
            as: username,
            body: method === 'get' ? undefined : {},
          });
          const blocked = res.status === 403 && res.error?.message === RBAC_MESSAGE;
          const shouldBlock = !roles.includes(role);
          if (res.status === 401 || res.status >= 500 || blocked !== shouldBlock) {
            failures.push(
              `${method.toUpperCase()} ${path} -> ${res.status} (cần ${shouldBlock ? 'chặn' : 'cho qua'})`,
            );
          }
        }
        expect(failures).toEqual([]);
      });
    }
  });

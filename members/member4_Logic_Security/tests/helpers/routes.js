import pino from 'pino';
import { buildContainer } from '../../src/container.js';

/** Các route đổi phiên đăng nhập của chính người gọi: không bắn bừa vào trong test tự sinh. */
export const SESSION_ROUTES = new Set([
  '/auth/logout',
  '/auth/logout-all',
  '/auth/switch-role',
  '/auth/switch-back',
]);

/** Danh sách route lấy thẳng từ khai báo module (nguồn sự thật của router + OpenAPI). */
export function listRoutes(config) {
  const { modules } = buildContainer({ config, pool: {}, logger: pino({ level: 'silent' }) });
  return modules.flatMap((module) =>
    module.routes.map((def) => ({
      ...def,
      fullPath: `${module.prefix}${def.path === '/' ? '' : def.path}`,
    })),
  );
}

/** Lấy shape của object schema zod (bỏ qua lớp refine / pipe / transform). */
export function shapeOf(schema) {
  let current = schema;
  for (let i = 0; i < 5 && current; i += 1) {
    if (current.shape) {
      return current.shape;
    }
    current = current._zod?.def?.in ?? current._zod?.def?.innerType ?? current._zod?.def?.schema;
  }
  return null;
}

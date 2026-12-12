import { assertPermission, hasPermission } from '../auth/permissions.js';
import { Errors } from '../errors/app-error.js';

/** Tầng 1 RBAC. Dùng SAU authenticate. Gõ sai tên permission => lỗi ngay lúc khởi động. */
export function can(permission) {
  assertPermission(permission);
  return (req, _res, next) => {
    if (!req.user || !hasPermission(req.user.roles, permission)) {
      return next(Errors.forbidden());
    }
    return next();
  };
}

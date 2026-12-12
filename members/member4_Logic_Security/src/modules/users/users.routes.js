import { idParamSchema } from '../../common/http/schemas.js';
import {
  adminCreateUserBody,
  changePasswordBody,
  listUsersQuery,
  resetPasswordBody,
  roleBody,
  roleParams,
  updateProfileBody,
} from './users.schemas.js';

/** @returns {{ prefix: string, tag: string, routes: import('../../common/http/route.js').RouteDef[] }} */
export function usersModule({ usersService }) {
  return {
    prefix: '/users',
    tag: 'Users',
    routes: [
      {
        method: 'patch',
        path: '/me',
        summary: 'Cập nhật hồ sơ của tôi (họ tên, email, SĐT, avatarUrl)',
        schemas: { body: updateProfileBody },
        handler: (req) => usersService.updateProfile(req.user, req.valid.body),
      },
      {
        method: 'put',
        path: '/me/password',
        summary: 'Đổi mật khẩu của tôi (đăng xuất mọi phiên)',
        // chống dò mật khẩu hiện tại bằng token đánh cắp được
        rateLimit: { limit: 5, windowMs: 15 * 60_000 },
        schemas: { body: changePasswordBody },
        handler: (req) => usersService.changePassword(req.user, req.valid.body),
      },
      {
        method: 'post',
        path: '/',
        summary: 'Admin cấp tài khoản (kèm hồ sơ GV/BGH, HS hoặc PH)',
        permission: 'user:manage',
        status: 201,
        schemas: { body: adminCreateUserBody },
        handler: (req) => usersService.createByAdmin(req.user, req.valid.body),
      },
      {
        method: 'get',
        path: '/',
        summary: 'Danh sách tài khoản',
        permission: 'user:manage',
        list: true,
        schemas: { query: listUsersQuery },
        handler: (req) => usersService.list(req.valid.query),
      },
      {
        method: 'get',
        path: '/:id',
        summary: 'Chi tiết tài khoản',
        permission: 'user:manage',
        schemas: { params: idParamSchema },
        handler: (req) => usersService.getById(req.valid.params.id),
      },
      {
        method: 'put',
        path: '/:id/password',
        summary: 'Admin đặt lại mật khẩu',
        permission: 'user:manage',
        schemas: { params: idParamSchema, body: resetPasswordBody },
        handler: (req) =>
          usersService.resetPassword(req.user, req.valid.params.id, req.valid.body.newPassword),
      },
      {
        method: 'post',
        path: '/:id/roles',
        summary: 'Cấp thêm role',
        permission: 'user:manage',
        schemas: { params: idParamSchema, body: roleBody },
        handler: (req) =>
          usersService.grantRole(req.user, req.valid.params.id, req.valid.body.role),
      },
      {
        method: 'delete',
        path: '/:id/roles/:role',
        summary: 'Thu hồi role (trừ ADMIN)',
        description: 'Role ADMIN không thể thu hồi qua API => 403 `ADMIN_PROTECTED`.',
        permission: 'user:manage',
        schemas: { params: roleParams },
        handler: (req) =>
          usersService.revokeRole(req.user, req.valid.params.id, req.valid.params.role),
      },
      {
        method: 'delete',
        path: '/:id',
        summary: 'Xóa mềm tài khoản (trừ ADMIN) và thu hồi mọi phiên',
        description:
          'Không xóa được tài khoản đang có role ADMIN => 403 `ADMIN_PROTECTED`; không tự xóa chính mình => 400.',
        permission: 'user:manage',
        schemas: { params: idParamSchema },
        handler: (req) => usersService.remove(req.user, req.valid.params.id),
      },
    ],
  };
}

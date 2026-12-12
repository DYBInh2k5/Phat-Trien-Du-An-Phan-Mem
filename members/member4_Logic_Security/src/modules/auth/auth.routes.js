import { selfRegisterBody } from '../users/users.schemas.js';
import {
  googleLinkBody,
  googleLoginBody,
  loginBody,
  refreshBody,
  switchRoleBody,
} from './auth.schemas.js';

const requestMeta = (req) => ({
  ip: req.ip ?? null,
  userAgent: req.get('user-agent')?.slice(0, 500) ?? null,
  requestId: req.id,
});

/** @returns {{ prefix: string, tag: string, routes: import('../../common/http/route.js').RouteDef[] }} */
export function authModule({
  authService,
  usersService,
  loginLimiter,
  registerLimiter,
  refreshLimiter,
  googleLimiter,
}) {
  return {
    prefix: '/auth',
    tag: 'Auth',
    routes: [
      {
        method: 'post',
        path: '/register',
        summary: 'HS/PH tự đăng ký (xác minh ngày sinh hoặc SĐT phụ huynh)',
        auth: false,
        status: 201,
        before: [registerLimiter],
        schemas: { body: selfRegisterBody },
        handler: (req) => usersService.selfRegister(req.valid.body, requestMeta(req)),
      },
      {
        method: 'post',
        path: '/login',
        summary: 'Đăng nhập, nhận access + refresh token',
        auth: false,
        before: [loginLimiter],
        schemas: { body: loginBody },
        handler: (req) => authService.login(req.valid.body, requestMeta(req)),
      },
      {
        method: 'post',
        path: '/google',
        summary: 'Đăng nhập bằng Google (gửi Google ID token, nhận access + refresh token)',
        description:
          'Client lấy `credential` (ID token) từ nút "Sign in with Google" rồi gửi lên. Google đã liên kết => đăng nhập vào tài khoản đó (`newAccount: false`). Google chưa liên kết => **tự tạo tài khoản role HS** (chưa gắn hồ sơ học sinh, admin gắn sau; tên đăng nhập lấy từ email; chỉ đăng nhập được bằng Google) và trả `newAccount: true`. Email đã thuộc tài khoản khác => 409 (đăng nhập mật khẩu rồi liên kết, không tự ghép). Tắt tự tạo bằng `GOOGLE_AUTO_SIGNUP=false` => 401 `GOOGLE_NOT_LINKED`. Token sai / hết hạn / cấp cho app khác => 401 `GOOGLE_TOKEN_INVALID`. Server chưa cấu hình `GOOGLE_CLIENT_ID` => 503.',
        auth: false,
        before: [googleLimiter],
        errors: [409, 503],
        schemas: { body: googleLoginBody },
        handler: (req) => authService.loginWithGoogle(req.valid.body, requestMeta(req)),
      },
      {
        method: 'get',
        path: '/identities',
        summary: 'Các tài khoản đăng nhập ngoài đã liên kết (Google) + server có bật Google không',
        handler: (req) => authService.identities(req.user),
      },
      {
        method: 'post',
        path: '/google/link',
        summary: 'Liên kết tài khoản Google vào tài khoản đang đăng nhập (cần nhập lại mật khẩu)',
        description:
          'Mỗi tài khoản 1 Google, mỗi Google 1 tài khoản (trùng => 409). Không làm được khi đang đăng nhập thay người khác (403). Chủ tài khoản nhận thông báo bảo mật.',
        rateLimit: { limit: 5, windowMs: 15 * 60_000 },
        errors: [503],
        schemas: { body: googleLinkBody },
        handler: (req) => authService.linkGoogle(req.user, req.valid.body),
      },
      {
        method: 'delete',
        path: '/google/link',
        summary: 'Hủy liên kết Google (vẫn đăng nhập được bằng mật khẩu)',
        handler: (req) => authService.unlinkGoogle(req.user),
      },
      {
        method: 'post',
        path: '/refresh',
        summary: 'Xoay vòng refresh token',
        auth: false,
        before: [refreshLimiter],
        schemas: { body: refreshBody },
        handler: (req) => authService.refresh(req.valid.body),
      },
      {
        method: 'post',
        path: '/logout',
        summary: 'Đăng xuất phiên hiện tại',
        handler: (req) => authService.logout(req.user),
      },
      {
        method: 'post',
        path: '/logout-all',
        summary: 'Đăng xuất mọi phiên',
        handler: (req) => authService.logoutAll(req.user),
      },
      {
        method: 'get',
        path: '/me',
        summary: 'Thông tin tài khoản, học sinh liên kết, lớp chủ nhiệm',
        handler: (req) => authService.me(req.user),
      },
      {
        method: 'post',
        path: '/switch-role',
        summary: 'Admin đăng nhập thay người khác / đổi vai trò demo',
        schemas: { body: switchRoleBody },
        handler: (req) => authService.switchRole(req.user, req.valid.body),
      },
      {
        method: 'post',
        path: '/switch-back',
        summary: 'Quay về tài khoản gốc',
        handler: (req) => authService.switchBack(req.user),
      },
    ],
  };
}

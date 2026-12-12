import { Errors } from '../errors/app-error.js';

/**
 * Yêu cầu Bearer access token hợp lệ, chưa bị thu hồi, tài khoản còn ACTIVE.
 * req.user = { id, username, fullName, roles, studentCode, sid, impersonatedBy, requestId }
 * roles + studentCode luôn đọc từ DB (không tin claim trong token).
 */
export function createAuthenticate({ tokenService, sessionStore, usersRepository }) {
  return async (req, _res, next) => {
    try {
      const [scheme, token] = (req.get('authorization') ?? '').split(' ');
      if (scheme !== 'Bearer' || !token) {
        throw Errors.unauthenticated();
      }
      const claims = tokenService.verifyAccess(token);
      if (
        await sessionStore.isRevoked({
          sid: claims.sid,
          userId: claims.userId,
          issuedAtMs: claims.ims,
        })
      ) {
        throw Errors.unauthenticated('Phiên đăng nhập đã bị thu hồi');
      }
      const user = await usersRepository.findById(claims.userId);
      if (user?.status !== 'ACTIVE') {
        throw Errors.unauthenticated();
      }
      req.user = {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        roles: user.roles,
        studentCode: user.studentCode,
        sid: claims.sid,
        impersonatedBy: claims.imp ?? null,
        requestId: req.id,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

import { Errors } from '../errors/app-error.js';

/**
 * Yêu cầu Bearer access token hợp lệ, chưa bị thu hồi, tài khoản còn ACTIVE.
 * req.user = { id, username, fullName, roles, studentCode, sid, impersonatedBy, requestId }
 * roles + studentCode luôn đọc từ DB (không tin claim trong token).
 */
export function createAuthenticate({ tokenService, sessionStore, usersRepository }) {
  return async (req, _res, next) => {
    try {
      // Đúng một token sau "Bearer " (RFC 6750); "Bearer a b" hay thừa khoảng trắng => 401.
      const match = /^Bearer ([A-Za-z0-9\-._~+/]+=*)$/.exec(req.get('authorization') ?? '');
      if (!match) {
        throw Errors.unauthenticated();
      }
      const claims = tokenService.verifyAccess(match[1]);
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

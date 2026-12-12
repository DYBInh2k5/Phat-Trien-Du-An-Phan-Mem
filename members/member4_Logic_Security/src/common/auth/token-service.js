import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { Errors } from '../errors/app-error.js';

const ALGORITHM = 'HS256';
const TYPE = Object.freeze({ ACCESS: 'access', REFRESH: 'refresh' });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Claims access : sub (userId uuid), sid, typ, ims (issuedAtMs), stc? (studentCode — PBI-45), imp? (admin đang impersonate)
 * Claims refresh: sub, sid, typ, ims, jti
 * Role KHÔNG nằm trong token: luôn đọc từ DB mỗi request để đổi/thu hồi role có hiệu lực ngay.
 */
export function createTokenService({
  accessSecret,
  refreshSecret,
  accessTtlSeconds,
  refreshTtlSeconds,
}) {
  function verify(token, secret, expectedType, onExpired) {
    const invalid = () =>
      expectedType === TYPE.ACCESS ? Errors.unauthenticated() : Errors.refreshTokenInvalid();
    let payload;
    try {
      payload = jwt.verify(token, secret, { algorithms: [ALGORITHM] });
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw onExpired();
      }
      throw invalid();
    }
    if (
      payload.typ !== expectedType ||
      typeof payload.sid !== 'string' ||
      !UUID.test(String(payload.sub))
    ) {
      throw invalid();
    }
    return { ...payload, userId: payload.sub };
  }

  return {
    accessTtlSeconds,
    refreshTtlSeconds,
    newSessionId: () => randomUUID(),

    signAccess({ userId, sid, studentCode, impersonatedBy }) {
      const claims = { typ: TYPE.ACCESS, sid, ims: Date.now() };
      if (studentCode) {
        claims.stc = studentCode;
      }
      if (impersonatedBy) {
        claims.imp = impersonatedBy;
      }
      return jwt.sign(claims, accessSecret, {
        algorithm: ALGORITHM,
        subject: userId,
        expiresIn: accessTtlSeconds,
      });
    },

    signRefresh({ userId, sid }) {
      return jwt.sign({ typ: TYPE.REFRESH, sid, ims: Date.now() }, refreshSecret, {
        algorithm: ALGORITHM,
        subject: userId,
        expiresIn: refreshTtlSeconds,
        jwtid: randomUUID(),
      });
    },

    verifyAccess: (token) => verify(token, accessSecret, TYPE.ACCESS, Errors.tokenExpired),
    verifyRefresh: (token) =>
      verify(token, refreshSecret, TYPE.REFRESH, Errors.refreshTokenInvalid),
  };
}

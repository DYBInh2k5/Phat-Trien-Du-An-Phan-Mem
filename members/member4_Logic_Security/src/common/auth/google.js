import { createPublicKey } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';

/**
 * Xác minh Google ID token (Google Identity Services / "Sign in with Google").
 * Google chỉ dùng để CHỨNG MINH danh tính; phiên đăng nhập vẫn do hệ thống tự cấp (JWT của mình).
 *   - Chữ ký RS256 theo khóa công khai của Google (JWKS, cache theo Cache-Control).
 *   - aud = GOOGLE_CLIENT_ID của mình (token cấp cho app khác => từ chối), iss là Google, còn hạn.
 *   - email đã xác minh; nếu cấu hình GOOGLE_ALLOWED_DOMAIN thì bắt buộc đúng tên miền Workspace (claim hd).
 * Không cần client secret.
 */

export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

const invalid = (message = 'Google ID token không hợp lệ hoặc đã hết hạn') =>
  new AppError({ status: 401, code: ERROR_CODES.GOOGLE_TOKEN_INVALID, message });

/**
 * @param {{ clientId: string, allowedDomain?: string | null }} config
 * @param {{ fetchImpl?: typeof fetch, now?: () => number, timeoutMs?: number }} [options]
 */
export function createGoogleVerifier(
  config,
  { fetchImpl = fetch, now = Date.now, timeoutMs = 5000 } = {},
) {
  let keys = new Map();
  let expiresAt = 0;
  let inflight = null;

  async function loadKeys() {
    const res = await fetchImpl(GOOGLE_JWKS_URL, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) {
      throw new Error(`Google JWKS ${res.status}`);
    }
    const { keys: jwks } = await res.json();
    keys = new Map(jwks.map((jwk) => [jwk.kid, createPublicKey({ key: jwk, format: 'jwk' })]));
    const maxAge = Number(/max-age=(\d+)/.exec(res.headers?.get?.('cache-control') ?? '')?.[1]);
    expiresAt = now() + (Number.isFinite(maxAge) ? maxAge * 1000 : 3_600_000);
  }

  /** Lấy khóa theo kid; kid lạ => tải lại 1 lần (Google xoay khóa định kỳ). */
  async function keyFor(kid) {
    if (now() >= expiresAt || !keys.has(kid)) {
      inflight ??= loadKeys().finally(() => {
        inflight = null;
      });
      try {
        await inflight;
      } catch {
        throw new AppError({
          status: 503,
          code: ERROR_CODES.SERVICE_UNAVAILABLE,
          message: 'Không kết nối được Google, thử lại sau',
        });
      }
    }
    return keys.get(kid);
  }

  return {
    clientId: config.clientId,
    allowedDomain: config.allowedDomain ?? null,

    /** @returns {Promise<{ sub: string, email: string, name: string | null, picture: string | null, hd: string | null }>} */
    async verify(idToken) {
      const decoded = jwt.decode(idToken, { complete: true });
      if (decoded?.header.alg !== 'RS256' || !decoded.header.kid) {
        throw invalid();
      }
      const key = await keyFor(decoded.header.kid);
      if (!key) {
        throw invalid();
      }
      let claims;
      try {
        claims = jwt.verify(idToken, key, {
          algorithms: ['RS256'],
          audience: config.clientId,
          issuer: ISSUERS,
          clockTimestamp: Math.floor(now() / 1000),
          clockTolerance: 60,
        });
      } catch {
        throw invalid();
      }
      if (!claims.sub || !claims.email || claims.email_verified !== true) {
        throw invalid('Email Google chưa được xác minh');
      }
      if (config.allowedDomain && claims.hd !== config.allowedDomain) {
        throw invalid(`Chỉ chấp nhận tài khoản Google của tên miền ${config.allowedDomain}`);
      }
      return {
        sub: String(claims.sub),
        email: String(claims.email).toLowerCase(),
        name: claims.name ?? null,
        picture: claims.picture ?? null,
        hd: claims.hd ?? null,
      };
    },
  };
}

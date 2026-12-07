import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { createGoogleVerifier, GOOGLE_JWKS_URL } from '../../src/common/auth/google.js';

export const TEST_GOOGLE_CLIENT_ID = '1234567890-testclient.apps.googleusercontent.com';

/**
 * "Google" giả: cặp khóa RSA thật + JWKS giả + ký ID token RS256 thật, để chạy đúng code xác minh thật.
 * @param {{ clientId?: string, allowedDomain?: string|null, maxAge?: number, now?: () => number }} [options]
 */
export function createFakeGoogle({
  clientId = TEST_GOOGLE_CLIENT_ID,
  allowedDomain = null,
  maxAge = 3600,
  now = Date.now,
} = {}) {
  const newKey = (kid) => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    return {
      kid,
      privateKey,
      jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' },
    };
  };
  const fake = {
    clientId,
    keys: [newKey('kid-1')],
    jwksCalls: 0,
    jwksDown: false,
  };

  fake.fetchImpl = async (url) => {
    if (url !== GOOGLE_JWKS_URL) {
      throw new Error(`URL lạ: ${url}`);
    }
    fake.jwksCalls += 1;
    if (fake.jwksDown) {
      return { ok: false, status: 503, json: async () => ({}), headers: new Map() };
    }
    return {
      ok: true,
      status: 200,
      headers: new Map([['cache-control', `public, max-age=${maxAge}, must-revalidate`]]),
      json: async () => ({ keys: fake.keys.map((k) => k.jwk) }),
    };
  };

  /** Google xoay khóa: thêm khóa mới (khóa cũ vẫn còn trong JWKS như Google làm). */
  fake.rotate = (kid) => {
    const key = newKey(kid);
    fake.keys.push(key);
    return key;
  };

  /** Ký ID token; ghi đè claim / tùy chọn để thử các trường hợp xấu. */
  fake.token = (claims = {}, { key = fake.keys.at(-1), expiresIn = 3600, header = {} } = {}) => {
    const iat = Math.floor(now() / 1000);
    return jwt.sign(
      {
        iss: 'https://accounts.google.com',
        aud: clientId,
        sub: '100000000000000000001',
        email: 'Hoc.Sinh@gmail.com',
        email_verified: true,
        name: 'Học Sinh',
        iat,
        exp: iat + expiresIn,
        ...claims,
      },
      key.privateKey,
      { algorithm: 'RS256', keyid: key.kid, noTimestamp: true, header },
    );
  };

  fake.verifier = createGoogleVerifier(
    { clientId, allowedDomain },
    { fetchImpl: fake.fetchImpl, now },
  );
  return fake;
}

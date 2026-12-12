import { createHash } from 'node:crypto';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { ERROR_CODES } from '../errors/error-codes.js';

const KEY_PREFIX = 'htqllh:rl:';

/**
 * Bộ đếm fixed-window trên Upstash Redis cho express-rate-limit.
 *  - INCR + PEXPIRE NX trong 1 pipeline: cửa sổ bắt đầu từ lần gọi đầu, tự hết hạn (không cần dọn).
 *  - Khóa là SHA-256 của (IP | username): không gửi IP / tên đăng nhập thô sang dịch vụ ngoài.
 *  - Redis lỗi => cho qua (passOnStoreError) để Upstash sập không khóa đăng nhập cả trường.
 * @param {{ pipeline: (cmds: (string|number)[][]) => Promise<unknown[]> }} redis
 * @param {string} name  tên bộ đếm (mỗi route một tên => bộ đếm riêng)
 */
export function createRedisStore(redis, name) {
  let windowMs = 60_000;
  const keyOf = (key) =>
    `${KEY_PREFIX}${name}:${createHash('sha256').update(key).digest('base64url').slice(0, 32)}`;

  return {
    localKeys: false,
    prefix: `${KEY_PREFIX}${name}:`,
    init(options) {
      windowMs = options.windowMs;
    },
    async increment(key) {
      const k = keyOf(key);
      const [totalHits, , ttl] = await redis.pipeline([
        ['INCR', k],
        ['PEXPIRE', k, windowMs, 'NX'],
        ['PTTL', k],
      ]);
      const ms = Number(ttl) > 0 ? Number(ttl) : windowMs;
      return { totalHits: Number(totalHits), resetTime: new Date(Date.now() + ms) };
    },
    async decrement(key) {
      await redis.pipeline([['DECR', keyOf(key)]]);
    },
    async resetKey(key) {
      await redis.pipeline([['DEL', keyOf(key)]]);
    },
  };
}

function limiter({ enabled, windowMs, limit, keyGenerator, redis, name, logger }) {
  if (!enabled) {
    return (_req, _res, next) => next();
  }
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator,
    store: redis ? createRedisStore(redis, name) : undefined,
    // Upstash lỗi / timeout => cho request đi qua và ghi log, không khóa đăng nhập cả trường.
    passOnStoreError: true,
    ...(logger ? { logger } : {}),
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: { code: ERROR_CODES.TOO_MANY_REQUESTS, message: 'Thao tác quá nhanh, thử lại sau' },
        requestId: req.id,
      });
    },
  });
}

/**
 * Login: 5 lần/phút theo (IP + username).
 * @param {boolean} enabled
 * @param {{ redis?: object|null, logger?: object }} [deps]
 */
export function createLoginLimiter(enabled, { redis = null, logger } = {}) {
  return limiter({
    enabled,
    windowMs: 60_000,
    limit: 5,
    redis,
    logger,
    name: 'login',
    keyGenerator: (req) => {
      const username = String(req.body?.username ?? '')
        .toLowerCase()
        .slice(0, 50);
      return `${ipKeyGenerator(req.ip ?? '')}|${username}`;
    },
  });
}

/**
 * Giới hạn theo IP; mỗi `name` là một bộ đếm riêng.
 * @param {boolean} enabled
 * @param {number} limit  số request / phút
 * @param {{ name?: string, redis?: object|null, logger?: object }} [deps]
 */
export function createIpLimiter(enabled, limit, { name = 'ip', redis = null, logger } = {}) {
  return limiter({
    enabled,
    windowMs: 60_000,
    limit,
    redis,
    logger,
    name,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? ''),
  });
}

/**
 * Giới hạn theo NGƯỜI DÙNG (đặt sau authenticate): khóa = user id, chưa đăng nhập thì theo IP.
 * Cả trường dùng chung 1 IP (NAT) nên đếm theo user mới công bằng.
 * @param {boolean} enabled
 * @param {{ name: string, limit: number, windowMs: number, redis?: object|null, logger?: object }} options
 */
export function createUserLimiter(enabled, { name, limit, windowMs, redis = null, logger }) {
  return limiter({
    enabled,
    windowMs,
    limit,
    redis,
    logger,
    name,
    keyGenerator: (req) => (req.user?.id ? `u:${req.user.id}` : ipKeyGenerator(req.ip ?? '')),
  });
}

import { createHash } from 'node:crypto';
import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';

const KEY_PREFIX = 'htqllh:lock:';

/** Khóa Redis của một username: đã băm, không gửi username thô sang Upstash. */
export const loginGuardKey = (username) =>
  `${KEY_PREFIX}${createHash('sha256')
    .update(
      String(username ?? '')
        .trim()
        .toLowerCase(),
    )
    .digest('base64url')
    .slice(0, 32)}`;

/**
 * Khóa tạm TÀI KHOẢN khi đăng nhập sai nhiều lần, bất kể từ IP nào (chống dò mật khẩu bằng botnet/proxy).
 *  - Đếm theo username (chuẩn hóa chữ thường), kể cả username không tồn tại => không lộ tài khoản nào có thật.
 *  - Sai `maxFailures` lần trong `windowMs` => khóa `lockMs`; trong lúc khóa, mật khẩu ĐÚNG cũng bị từ chối.
 *  - Đăng nhập đúng => xóa bộ đếm.
 *  - Có Redis => dùng chung giữa các instance, không mất khi restart; Redis lỗi => bỏ qua (ghi log), không chặn.
 * @param {{ redis?: { pipeline: Function } | null, logger?: object, maxFailures?: number,
 *           windowMs?: number, lockMs?: number, now?: () => number }} [options]
 */
export function createLoginGuard({
  redis = null,
  logger,
  maxFailures = 20,
  windowMs = 15 * 60_000,
  lockMs = 15 * 60_000,
  now = Date.now,
} = {}) {
  const keyOf = loginGuardKey;

  // Bộ nhớ dự phòng khi không có Redis: key -> { count, expiresAt }
  const memory = new Map();
  const memGet = (k) => {
    const e = memory.get(k);
    if (e && e.expiresAt <= now()) {
      memory.delete(k);
      return undefined;
    }
    return e;
  };

  const store = redis
    ? {
        async read(k) {
          const [count, ttl] = await redis.pipeline([
            ['GET', k],
            ['PTTL', k],
          ]);
          return { count: Number(count ?? 0), ttlMs: Number(ttl) };
        },
        async fail(k) {
          const [count] = await redis.pipeline([
            ['INCR', k],
            ['PEXPIRE', k, windowMs, 'NX'],
          ]);
          if (Number(count) === maxFailures) {
            await redis.pipeline([['PEXPIRE', k, lockMs]]);
          }
          return Number(count);
        },
        async clear(k) {
          await redis.pipeline([['DEL', k]]);
        },
      }
    : {
        async read(k) {
          const e = memGet(k);
          return { count: e?.count ?? 0, ttlMs: e ? e.expiresAt - now() : -2 };
        },
        async fail(k) {
          const e = memGet(k) ?? { count: 0, expiresAt: now() + windowMs };
          e.count += 1;
          if (e.count === maxFailures) {
            e.expiresAt = now() + lockMs;
          }
          memory.set(k, e);
          return e.count;
        },
        async clear(k) {
          memory.delete(k);
        },
      };

  /** Lỗi store (Upstash sập...) không được làm hỏng đăng nhập. */
  const safe = async (fn, fallback) => {
    try {
      return await fn();
    } catch (err) {
      logger?.warn({ err: err?.message }, 'login-guard: lỗi store, bỏ qua khóa tài khoản');
      return fallback;
    }
  };

  return {
    maxFailures,
    /** Ném 429 nếu tài khoản đang bị khóa. */
    async assertNotLocked(username) {
      const { count, ttlMs } = await safe(() => store.read(keyOf(username)), { count: 0 });
      if (count >= maxFailures) {
        const retryAfterSeconds = Math.max(1, Math.ceil(ttlMs / 1000));
        throw new AppError({
          status: 429,
          code: ERROR_CODES.ACCOUNT_LOCKED,
          message: `Đăng nhập sai quá nhiều lần, tạm khóa. Thử lại sau ${Math.ceil(retryAfterSeconds / 60)} phút`,
          details: { retryAfterSeconds },
        });
      }
    },
    /** @returns {Promise<boolean>} true nếu lần sai này làm tài khoản bị khóa */
    async recordFailure(username) {
      const count = await safe(() => store.fail(keyOf(username)), 0);
      return count === maxFailures;
    },
    async reset(username) {
      await safe(() => store.clear(keyOf(username)));
    },
  };
}

/** Không khóa gì (RATE_LIMIT_ENABLED=false, unit test). */
export const NO_LOGIN_GUARD = Object.freeze({
  maxFailures: Number.POSITIVE_INFINITY,
  assertNotLocked: async () => {},
  recordFailure: async () => false,
  reset: async () => {},
});

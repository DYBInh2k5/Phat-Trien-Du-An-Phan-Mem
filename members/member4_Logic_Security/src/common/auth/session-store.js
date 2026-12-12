/**
 * Trạng thái thu hồi phiên. Giao diện bất đồng bộ, 2 bản cài đặt:
 *   - createPgSessionStore : lưu trong Postgres (dùng thật) — sống qua restart, dùng chung nhiều instance.
 *   - createSessionStore   : trong bộ nhớ, chỉ cho unit test / chạy không DB.
 *
 * revokeAllForUser lưu mốc theo đồng hồ của APP (ms) để so cùng `ims` trong token (cũng do app ký),
 * tránh lệch giờ giữa app và DB.
 */

/** @typedef {{ sid: string, userId: string, issuedAtMs: number }} RevocationCheck */

export function createSessionStore({ now = () => Date.now() } = {}) {
  const revokedSessions = new Map(); // sid -> thời điểm hết hạn (ms)
  const revokedBefore = new Map(); // userId -> mốc (ms): token phát hành trước mốc này bị thu hồi
  const usedRefresh = new Map(); // jti -> thời điểm hết hạn (ms)

  function sweep() {
    const current = now();
    for (const map of [revokedSessions, usedRefresh]) {
      for (const [key, expiresAt] of map) {
        if (expiresAt <= current) {
          map.delete(key);
        }
      }
    }
  }

  return {
    async revokeSession(sid, ttlSeconds) {
      sweep();
      revokedSessions.set(sid, now() + ttlSeconds * 1000);
    },
    async revokeAllForUser(userId) {
      revokedBefore.set(userId, Math.max(revokedBefore.get(userId) ?? 0, now()));
    },
    /** @param {RevocationCheck} check */
    async isRevoked({ sid, userId, issuedAtMs }) {
      sweep();
      const cutoff = revokedBefore.get(userId);
      return revokedSessions.has(sid) || (cutoff !== undefined && issuedAtMs <= cutoff);
    },
    /** @returns {Promise<boolean>} true nếu lần đầu dùng; false nếu refresh token này đã dùng rồi (reuse). */
    async markRefreshUsed(jti, ttlSeconds) {
      sweep();
      if (usedRefresh.has(jti)) {
        return false;
      }
      usedRefresh.set(jti, now() + ttlSeconds * 1000);
      return true;
    },
  };
}

/** Dọn bản ghi hết hạn tối đa 1 lần / phút (không cần cron). */
const SWEEP_INTERVAL_MS = 60_000;

export function createPgSessionStore(pool, { now = () => Date.now() } = {}) {
  const exec = (client) => client ?? pool;
  let lastSweep = 0;

  async function maybeSweep() {
    const current = now();
    if (current - lastSweep < SWEEP_INTERVAL_MS) {
      return;
    }
    lastSweep = current;
    await pool.query('DELETE FROM auth_revoked_sessions WHERE expires_at <= now()');
    await pool.query('DELETE FROM auth_used_refresh_tokens WHERE expires_at <= now()');
  }

  return {
    async revokeSession(sid, ttlSeconds, client) {
      await exec(client).query(
        `INSERT INTO auth_revoked_sessions (sid, expires_at)
         VALUES ($1, now() + make_interval(secs => $2))
         ON CONFLICT (sid) DO UPDATE SET expires_at = GREATEST(auth_revoked_sessions.expires_at, EXCLUDED.expires_at)`,
        [sid, ttlSeconds],
      );
      await maybeSweep();
    },
    async revokeAllForUser(userId, client) {
      await exec(client).query(
        `INSERT INTO auth_user_token_cutoffs (user_id, revoked_before_ms) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE
           SET revoked_before_ms = GREATEST(auth_user_token_cutoffs.revoked_before_ms, EXCLUDED.revoked_before_ms)`,
        [userId, now()],
      );
    },
    /** @param {RevocationCheck} check */
    async isRevoked({ sid, userId, issuedAtMs }) {
      const { rows } = await pool.query(
        `SELECT EXISTS (SELECT 1 FROM auth_revoked_sessions WHERE sid = $1 AND expires_at > now())
             OR EXISTS (SELECT 1 FROM auth_user_token_cutoffs
                        WHERE user_id = $2 AND revoked_before_ms >= $3) AS revoked`,
        [sid, userId, issuedAtMs ?? 0],
      );
      return rows[0].revoked;
    },
    /** INSERT ... ON CONFLICT DO NOTHING là nguyên tử: 2 request refresh song song chỉ 1 cái thắng. */
    async markRefreshUsed(jti, ttlSeconds) {
      await maybeSweep();
      const { rowCount } = await pool.query(
        `INSERT INTO auth_used_refresh_tokens (jti, expires_at)
         VALUES ($1, now() + make_interval(secs => $2))
         ON CONFLICT (jti) DO NOTHING`,
        [jti, ttlSeconds],
      );
      return rowCount === 1;
    },
  };
}

import { BATCH_LIMIT, userChannel } from '../../common/realtime/pusher.js';
import { EVENTS } from './notifications.module.js';

const MAX_ERROR_DELAY_MS = 15 * 60_000;

/**
 * Gửi thông báo PENDING lên Pusher (outbox pattern).
 *  - Chỉ chạy khi được "đánh thức": khởi động, sau mỗi request ghi thành công, hoặc tới giờ thử lại.
 *    KHÔNG poll DB liên tục => Neon vẫn được tự ngủ (scale-to-zero) khi không ai dùng.
 *  - FOR UPDATE SKIP LOCKED: nhiều instance chạy cùng lúc không gửi trùng.
 *  - Lỗi => thử lại với backoff (5s, 10s, 20s...), quá maxAttempts => FAILED (vẫn xem được trong app).
 */
export function createNotificationDispatcher({
  pool,
  pusher,
  logger,
  batchSize = 50,
  maxAttempts = 6,
  baseDelayMs = 5000,
  debounceMs = 50,
}) {
  let running = null;
  let rerun = false;
  let debounceTimer = null;
  let retryTimer = null;
  let stopped = false;
  let errorStreak = 0;

  async function deliverOnce() {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `SELECT id, user_id, type, title, body, link, entity_table, entity_id, created_at
         FROM notifications
         WHERE delivery_status = 'PENDING' AND next_attempt_at <= now()
         ORDER BY next_attempt_at, id
         LIMIT $1
         FOR UPDATE SKIP LOCKED`,
        [batchSize],
      );
      if (rows.length === 0) {
        await client.query('COMMIT');
        return 0;
      }
      const { rows: counts } = await client.query(
        `SELECT user_id, count(*)::int AS n FROM notifications
         WHERE user_id = ANY($1::uuid[]) AND read_at IS NULL GROUP BY user_id`,
        [[...new Set(rows.map((r) => r.user_id))]],
      );
      const unread = new Map(counts.map((r) => [r.user_id, r.n]));
      const sent = [];
      const failed = [];
      let lastError = null;
      for (let i = 0; i < rows.length; i += BATCH_LIMIT) {
        const chunk = rows.slice(i, i + BATCH_LIMIT);
        try {
          await pusher.triggerBatch(
            chunk.map((r) => ({
              channel: userChannel(r.user_id),
              name: EVENTS.CREATED,
              data: {
                id: r.id,
                type: r.type,
                title: r.title,
                body: r.body,
                link: r.link,
                entity: r.entity_table ? { table: r.entity_table, id: r.entity_id } : null,
                createdAt: r.created_at,
                unreadCount: unread.get(r.user_id) ?? 0,
              },
            })),
          );
          sent.push(...chunk.map((r) => r.id));
        } catch (err) {
          lastError = String(err?.message ?? err).slice(0, 500);
          failed.push(...chunk.map((r) => r.id));
        }
      }
      if (sent.length > 0) {
        await client.query(
          `UPDATE notifications SET delivery_status = 'SENT', delivered_at = now(),
                  delivery_attempts = delivery_attempts + 1, last_error = NULL
           WHERE id = ANY($1::uuid[])`,
          [sent],
        );
      }
      if (failed.length > 0) {
        logger?.warn(
          { count: failed.length, err: lastError },
          'pusher: gửi thông báo lỗi, sẽ thử lại',
        );
        await client.query(
          `UPDATE notifications SET
             delivery_attempts = delivery_attempts + 1,
             delivery_status = CASE WHEN delivery_attempts + 1 >= $2 THEN 'FAILED' ELSE 'PENDING' END,
             next_attempt_at = now() + make_interval(secs => $3 * power(2, delivery_attempts) / 1000.0),
             last_error = $4
           WHERE id = ANY($1::uuid[])`,
          [failed, maxAttempts, baseDelayMs, lastError],
        );
      }
      await client.query('COMMIT');
      return failed.length > 0 ? -1 : rows.length;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  /** Hẹn giờ cho lần thử lại sớm nhất (nếu còn tin chờ); không còn thì thôi, không poll. */
  async function scheduleRetry() {
    const { rows } = await pool.query(
      `SELECT extract(epoch FROM (min(next_attempt_at) - now())) * 1000 AS wait_ms
       FROM notifications WHERE delivery_status = 'PENDING'`,
    );
    const waitMs = rows[0].wait_ms;
    if (waitMs === null || stopped) {
      return;
    }
    clearTimeout(retryTimer);
    retryTimer = setTimeout(kick, Math.min(Math.max(Number(waitMs), 0) + 50, 3_600_000));
    retryTimer.unref?.();
  }

  async function loop() {
    do {
      rerun = false;
      let delivered;
      do {
        delivered = await deliverOnce();
      } while (delivered === batchSize && !stopped);
    } while (rerun && !stopped);
    await scheduleRetry();
  }

  /** Chạy ngay (trả promise) — dùng cho test và lúc khởi động. */
  function runNow() {
    if (stopped) {
      return Promise.resolve();
    }
    if (running) {
      rerun = true;
      return running;
    }
    running = loop()
      .then(() => {
        errorStreak = 0;
      })
      .catch((err) => {
        // Lỗi DB (mất kết nối, thiếu bảng...): lùi dần 5s, 10s, 20s... tối đa 15 phút,
        // để không đánh thức Neon liên tục khi lỗi kéo dài. Request ghi mới vẫn kick lại ngay.
        const delay = Math.min(baseDelayMs * 2 ** errorStreak, MAX_ERROR_DELAY_MS);
        errorStreak += 1;
        logger?.error({ err, retryInMs: delay }, 'dispatcher thông báo lỗi');
        if (!stopped) {
          clearTimeout(retryTimer);
          retryTimer = setTimeout(kick, delay);
          retryTimer.unref?.();
        }
      })
      .finally(() => {
        running = null;
      });
    return running;
  }

  /** Đánh thức (gộp nhiều lần gọi sát nhau thành 1 lượt). */
  function kick() {
    if (stopped) {
      return;
    }
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(runNow, debounceMs);
    debounceTimer.unref?.();
  }

  return {
    kick,
    runNow,
    start: () => runNow(),
    async stop() {
      stopped = true;
      clearTimeout(debounceTimer);
      clearTimeout(retryTimer);
      await running;
    },
  };
}

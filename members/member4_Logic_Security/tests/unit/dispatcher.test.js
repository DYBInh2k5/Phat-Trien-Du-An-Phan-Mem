import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNotificationDispatcher } from '../../src/modules/notifications/dispatcher.js';

describe('Dispatcher: lỗi DB => lùi dần, không poll dồn dập', () => {
  afterEach(() => vi.useRealTimers());

  it('5s, 10s, 20s... giới hạn 15 phút; dừng thì không hẹn nữa', async () => {
    vi.useFakeTimers();
    const pool = { connect: vi.fn(async () => Promise.reject(new Error('db down'))) };
    const logger = { error: vi.fn(), warn: vi.fn() };
    const d = createNotificationDispatcher({ pool, pusher: {}, logger, debounceMs: 0 });

    await d.runNow();
    const delays = [logger.error.mock.calls.at(-1)[0].retryInMs];
    for (let i = 0; i < 10; i += 1) {
      const seen = logger.error.mock.calls.length;
      await vi.advanceTimersByTimeAsync(delays.at(-1));
      while (logger.error.mock.calls.length === seen) {
        await vi.advanceTimersByTimeAsync(1);
      }
      delays.push(logger.error.mock.calls.at(-1)[0].retryInMs);
    }
    expect(delays.slice(0, 4)).toEqual([5000, 10_000, 20_000, 40_000]);
    expect(delays.at(-1)).toBe(15 * 60_000);
    expect(pool.connect).toHaveBeenCalledTimes(11);

    await d.stop();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(pool.connect).toHaveBeenCalledTimes(11);
    expect(await d.runNow()).toBeUndefined();
  });

  it('DB lỗi giữa chừng => ROLLBACK, trả kết nối về pool, không đánh dấu đã gửi', async () => {
    const queries = [];
    const client = {
      release: vi.fn(),
      query: vi.fn(async (sql) => {
        queries.push(sql.trim().split(/\s+/)[0]);
        if (sql.startsWith('SELECT id')) {
          return { rows: [{ id: 'n1', user_id: 'u1', type: 'T', title: 't', body: 'b' }] };
        }
        if (sql.startsWith('SELECT user_id')) {
          throw new Error('connection lost');
        }
        return { rows: [] };
      }),
    };
    const pusher = { triggerBatch: vi.fn() };
    const logger = { error: vi.fn(), warn: vi.fn() };
    const d = createNotificationDispatcher({
      pool: { connect: async () => client },
      pusher,
      logger,
    });
    await d.start();
    expect(queries).toEqual(['BEGIN', 'SELECT', 'SELECT', 'ROLLBACK']);
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(pusher.triggerBatch).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalled();
    await d.stop();
  });

  it('đã stop => kick / runNow không làm gì', async () => {
    const pool = { connect: vi.fn() };
    const d = createNotificationDispatcher({ pool, pusher: {}, debounceMs: 0 });
    await d.stop();
    d.kick();
    await d.runNow();
    await new Promise((r) => setTimeout(r, 5));
    expect(pool.connect).not.toHaveBeenCalled();
  });
});

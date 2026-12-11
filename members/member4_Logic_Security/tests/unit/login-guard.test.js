import { describe, expect, it, vi } from 'vitest';
import {
  createLoginGuard,
  loginGuardKey,
  NO_LOGIN_GUARD,
} from '../../src/common/auth/login-guard.js';
import { createFakeRedis } from '../helpers/fake-redis.js';

const MIN = 60_000;

for (const kind of ['memory', 'redis']) {
  describe(`Khóa tài khoản (${kind})`, () => {
    const setup = () => {
      const clock = { t: 1_000_000 };
      const now = () => clock.t;
      const redis = kind === 'redis' ? createFakeRedis({ now }) : null;
      const guard = createLoginGuard({
        redis,
        now,
        maxFailures: 3,
        windowMs: 10 * MIN,
        lockMs: 15 * MIN,
      });
      return { clock, guard, redis };
    };

    it('sai đủ ngưỡng => khóa (429 ACCOUNT_LOCKED, có retryAfter); chỉ báo "vừa khóa" đúng 1 lần', async () => {
      const { guard } = setup();
      expect(await guard.recordFailure('gv.an')).toBe(false);
      expect(await guard.recordFailure('GV.AN ')).toBe(false); // không phân biệt hoa/thường, khoảng trắng
      await guard.assertNotLocked('gv.an');
      expect(await guard.recordFailure('gv.an')).toBe(true);
      await expect(guard.assertNotLocked('Gv.An')).rejects.toMatchObject({
        status: 429,
        code: 'ACCOUNT_LOCKED',
        details: { retryAfterSeconds: 15 * 60 },
      });
      await guard.assertNotLocked('gv.binh'); // tài khoản khác không ảnh hưởng
    });

    it('hết thời gian khóa => mở; đăng nhập đúng => xóa bộ đếm', async () => {
      const { clock, guard } = setup();
      for (let i = 0; i < 3; i += 1) await guard.recordFailure('a');
      clock.t += 15 * MIN - 1000;
      await expect(guard.assertNotLocked('a')).rejects.toMatchObject({ status: 429 });
      clock.t += 1000;
      await guard.assertNotLocked('a');

      await guard.recordFailure('b');
      await guard.recordFailure('b');
      await guard.reset('b');
      await guard.recordFailure('b');
      await guard.recordFailure('b');
      await guard.assertNotLocked('b');
    });

    it('sai rải rác vượt cửa sổ đếm => không khóa', async () => {
      const { clock, guard } = setup();
      await guard.recordFailure('c');
      await guard.recordFailure('c');
      clock.t += 10 * MIN;
      expect(await guard.recordFailure('c')).toBe(false);
      await guard.assertNotLocked('c');
    });
  });
}

describe('Khóa tài khoản: an toàn', () => {
  it('khóa Redis đã băm, không chứa username', async () => {
    const redis = createFakeRedis();
    await createLoginGuard({ redis }).recordFailure('Nguyen.Van.A');
    expect([...redis.data.keys()]).toEqual([loginGuardKey('nguyen.van.a')]);
    expect(loginGuardKey('x')).toMatch(/^htqllh:lock:[\w-]{32}$/);
    expect(JSON.stringify(redis.calls)).not.toMatch(/nguyen/i);
  });

  it('Upstash sập => không chặn đăng nhập, chỉ ghi log', async () => {
    const redis = createFakeRedis();
    redis.failing = true;
    const logger = { warn: vi.fn() };
    const guard = createLoginGuard({ redis, logger, maxFailures: 1 });
    expect(await guard.recordFailure('a')).toBe(false);
    await guard.assertNotLocked('a');
    await guard.reset('a');
    expect(logger.warn).toHaveBeenCalledTimes(3);
  });

  it('NO_LOGIN_GUARD không làm gì', async () => {
    await NO_LOGIN_GUARD.assertNotLocked('a');
    expect(await NO_LOGIN_GUARD.recordFailure('a')).toBe(false);
    await NO_LOGIN_GUARD.reset('a');
  });
});

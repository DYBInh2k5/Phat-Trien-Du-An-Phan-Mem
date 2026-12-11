import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createUpstashClient } from '../../src/common/cache/upstash.js';
import {
  createIpLimiter,
  createLoginLimiter,
  createRedisStore,
} from '../../src/common/middleware/rate-limit.js';
import { loadConfig } from '../../src/config/env.js';
import { createFakeRedis } from '../helpers/fake-redis.js';

const json = (body, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
});

describe('Upstash REST client', () => {
  it('gửi pipeline đúng URL, Bearer token, mọi tham số là chuỗi', async () => {
    const fetchImpl = vi.fn(async () => json([{ result: 1 }, { result: 60000 }]));
    const redis = createUpstashClient(
      { url: 'https://x.upstash.io/', token: 'tok' },
      { fetchImpl },
    );
    expect(
      await redis.pipeline([
        ['INCR', 'k'],
        ['PTTL', 'k'],
      ]),
    ).toEqual([1, 60000]);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://x.upstash.io/pipeline');
    expect(init.headers.authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual([
      ['INCR', 'k'],
      ['PTTL', 'k'],
    ]);
  });

  it('lỗi HTTP / lỗi từng lệnh => ném lỗi (không lộ token); ping', async () => {
    const down = createUpstashClient(
      { url: 'https://x.upstash.io', token: 'secret-token' },
      { fetchImpl: async () => json({ error: 'Unauthorized' }, 401) },
    );
    await expect(down.pipeline([['PING']])).rejects.toThrow(/Upstash 401/);
    await expect(down.pipeline([['PING']])).rejects.not.toThrow(/secret-token/);
    const bad = createUpstashClient(
      { url: 'https://x.upstash.io', token: 't' },
      { fetchImpl: async () => json([{ error: 'ERR wrong type' }]) },
    );
    await expect(bad.pipeline([['INCR', 'k']])).rejects.toThrow(/ERR wrong type/);
    const ok = createUpstashClient(
      { url: 'https://x.upstash.io', token: 't' },
      { fetchImpl: async () => json([{ result: 'PONG' }]) },
    );
    expect(await ok.ping()).toBe(true);
  });
});

describe('Rate limit trên Redis', () => {
  const app = (limiter) => {
    const a = express();
    a.use(express.json());
    a.post('/login', limiter, (_req, res) => res.json({}));
    return a;
  };

  it('2 instance server dùng chung bộ đếm (điều MemoryStore không làm được)', async () => {
    const redis = createFakeRedis();
    const server1 = app(createLoginLimiter(true, { redis }));
    const server2 = app(createLoginLimiter(true, { redis }));
    for (let i = 0; i < 5; i += 1) {
      const target = i % 2 === 0 ? server1 : server2;
      expect((await request(target).post('/login').send({ username: 'victim' })).status).toBe(200);
    }
    const blocked = await request(server2).post('/login').send({ username: 'Victim' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(blocked.headers.ratelimit).toMatch(/remaining=0/);
    expect((await request(server1).post('/login').send({ username: 'other' })).status).toBe(200);
  });

  it('khóa đã băm: không gửi IP / username thô sang Upstash; mỗi route bộ đếm riêng', async () => {
    const redis = createFakeRedis();
    await request(app(createLoginLimiter(true, { redis })))
      .post('/login')
      .send({ username: 'nguyen.van.a' });
    await request(app(createIpLimiter(true, 10, { redis, name: 'register' }))).post('/login');
    const keys = [...redis.data.keys()];
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^htqllh:rl:login:[\w-]{32}$/);
    expect(keys[1]).toMatch(/^htqllh:rl:register:[\w-]{32}$/);
    expect(JSON.stringify(redis.calls)).not.toMatch(/nguyen|127\.0\.0\.1|::1/);
  });

  it('cửa sổ cố định: hết hạn thì đếm lại, gọi thêm không gia hạn cửa sổ', async () => {
    let t = 1_000_000;
    const redis = createFakeRedis({ now: () => t });
    const store = createRedisStore(redis, 'x');
    store.init({ windowMs: 60_000 });
    expect((await store.increment('k')).totalHits).toBe(1);
    t += 30_000;
    const second = await store.increment('k');
    expect(second.totalHits).toBe(2);
    expect(second.resetTime.getTime() - Date.now()).toBeLessThanOrEqual(30_000);
    t += 30_001;
    expect((await store.increment('k')).totalHits).toBe(1);
    await store.decrement('k');
    await store.resetKey('k');
    expect(redis.data.size).toBe(0);
  });

  it('Upstash sập => vẫn cho đăng nhập (fail-open) và ghi log', async () => {
    const redis = createFakeRedis();
    redis.failing = true;
    const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn() };
    const server = app(createLoginLimiter(true, { redis, logger }));
    for (let i = 0; i < 7; i += 1) {
      expect((await request(server).post('/login').send({ username: 'a' })).status).toBe(200);
    }
    expect(logger.error).toHaveBeenCalled();
  });
});

describe('Upstash: cấu hình', () => {
  const base = {
    DATABASE_URL: 'postgres://x',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
  };
  it('đủ 2 biến => bật; trống => tắt; thiếu 1 / http => dừng khởi động', () => {
    expect(loadConfig(base).redis).toBeNull();
    expect(
      loadConfig({ ...base, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: ' ' }).redis,
    ).toBeNull();
    const full = { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' };
    expect(loadConfig({ ...base, ...full }).redis).toEqual({
      url: 'https://x.upstash.io',
      token: 't',
    });
    expect(() =>
      loadConfig({ ...base, UPSTASH_REDIS_REST_URL: full.UPSTASH_REDIS_REST_URL }),
    ).toThrow(/UPSTASH_REDIS_REST_TOKEN/);
    expect(() => loadConfig({ ...base, UPSTASH_REDIS_REST_TOKEN: 't' })).toThrow(
      /UPSTASH_REDIS_REST_URL/,
    );
    expect(() =>
      loadConfig({ ...base, ...full, UPSTASH_REDIS_REST_URL: 'http://x.upstash.io' }),
    ).toThrow(/UPSTASH_REDIS_REST_URL/);
  });
});

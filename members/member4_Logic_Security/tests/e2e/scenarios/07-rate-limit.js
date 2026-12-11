import { describe, expect, it } from 'vitest';
import { call, DEMO_PASSWORD, fail, login, uid } from '../lib/client.js';
import { ACCOUNTS } from './02-auth.js';

/** CHẠY CUỐI: cố tình chạm giới hạn tần suất. */
export default () =>
  describe('07. Giới hạn tần suất (chạy cuối)', () => {
    it('đăng nhập: 5 lần/phút theo (IP + username); lần 6 => 429 kèm header RateLimit + Retry-After', async () => {
      const username = `brute.${uid().toLowerCase()}`;
      for (let i = 0; i < 5; i++) {
        fail(
          await call('post', '/auth/login', { body: { username, password: `Sai@${i}1234` } }),
          401,
        );
      }
      const blocked = await call('post', '/auth/login', {
        body: { username, password: 'Sai@12345' },
      });
      fail(blocked, 429, 'TOO_MANY_REQUESTS');
      expect(blocked.headers.get('retry-after')).toMatch(/^\d+$/);
      expect(
        blocked.headers.get('ratelimit-policy') ?? blocked.headers.get('ratelimit'),
      ).toBeTruthy();
      // Đổi hoa thường không lách được giới hạn
      fail(
        await call('post', '/auth/login', {
          body: { username: username.toUpperCase(), password: 'x' },
        }),
        429,
      );
      // Username khác cùng IP vẫn đăng nhập bình thường (không khóa nhầm cả trường dùng chung IP)
      const okLogin = await call('post', '/auth/login', {
        body: { username: ACCOUNTS.HS, password: DEMO_PASSWORD },
      });
      expect(okLogin.status).toBe(200);
    });

    it('đăng ký: tối đa 10 lần/phút theo IP => spam bị 429', async () => {
      const statuses = [];
      for (let i = 0; i < 12; i++) {
        const res = await call('post', '/auth/register', {
          body: {
            role: 'HS',
            studentCode: `SPAM${i}`,
            dateOfBirth: '2010-01-01',
            password: DEMO_PASSWORD,
          },
        });
        statuses.push(res.status);
      }
      expect(statuses).toContain(429);
      expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(2);
    });

    it('refresh có bộ đếm RIÊNG, không bị ảnh hưởng khi đăng ký bị chặn', async () => {
      const res = await call('post', '/auth/login', {
        body: { username: ACCOUNTS.PH, password: DEMO_PASSWORD },
      });
      const refreshed = await call('post', '/auth/refresh', {
        body: { refreshToken: res.data.refreshToken },
      });
      expect(refreshed.status).toBe(200);
    });

    it('giới hạn theo NGƯỜI DÙNG: đổi mật khẩu 5 lần / 15 phút; người khác cùng IP không bị ảnh hưởng', async () => {
      await login(ACCOUNTS.HS3);
      await login(ACCOUNTS.HS);
      const body = { currentPassword: 'Sai@123456', newPassword: 'Moi@1234567' };
      for (let i = 0; i < 5; i++) {
        const res = await call('put', '/users/me/password', { as: ACCOUNTS.HS3, body });
        expect(res.status).not.toBe(429);
      }
      const blocked = await call('put', '/users/me/password', { as: ACCOUNTS.HS3, body });
      fail(blocked, 429, 'TOO_MANY_REQUESTS');
      expect(blocked.headers.get('retry-after')).toMatch(/^\d+$/);
      const other = await call('put', '/users/me/password', { as: ACCOUNTS.HS, body });
      expect(other.status).not.toBe(429);
    });
  });

import { describe, expect, it } from 'vitest';
import { call, FAKE_ID, fail, ok, uid } from '../lib/client.js';
import { ACCOUNTS } from './02-auth.js';

/** Thông báo trong app qua API thật. Server E2E chạy KHÔNG có Pusher (realtime tắt). */
export default () =>
  describe('10. Thông báo', () => {
    it('mọi vai trò xem được thông báo của mình; realtime tắt => config enabled=false, auth 503', async () => {
      for (const as of Object.values(ACCOUNTS)) {
        const list = ok(await call('get', '/notifications', { as, query: { limit: 5 } }));
        expect(Array.isArray(list)).toBe(true);
        const { unreadCount } = ok(await call('get', '/notifications/unread-count', { as }));
        expect(unreadCount).toBeGreaterThanOrEqual(0);
        expect(ok(await call('get', '/notifications/realtime/config', { as }))).toEqual({
          enabled: false,
        });
      }
      fail(
        await call('post', '/notifications/realtime/auth', {
          as: ACCOUNTS.HS,
          body: { socket_id: '1.1', channel_name: 'private-user-x' },
        }),
        503,
      );
      fail(await call('get', '/notifications'), 401);
    });

    it('các luồng nghiệp vụ trước đó đã sinh thông báo cho HS/PH/GV', async () => {
      const types = async (as) =>
        ok(await call('get', '/notifications', { as, query: { limit: 100 } })).map((n) => n.type);
      expect(await types(ACCOUNTS.PH)).toContain('LEAVE_REVIEWED');
      expect(await types(ACCOUNTS.GV)).toContain('LEAVE_SUBMITTED');
    });

    it('cảnh báo mới => người nhận có thông báo; đọc / đọc hết; của người khác => 404', async () => {
      const title = `E2E thông báo ${uid()}`;
      const { user: me } = ok(await call('get', '/auth/me', { as: ACCOUNTS.GV }));
      ok(
        await call('post', '/alerts', {
          as: ACCOUNTS.BGH,
          body: {
            alertType: 'GRADE_MISSING',
            title,
            message: 'Nhắc nhập điểm',
            recipientUserIds: [me.id],
          },
        }),
        201,
      );
      const unread = ok(
        await call('get', '/notifications', {
          as: ACCOUNTS.GV,
          query: { unread: true, limit: 100 },
        }),
      );
      const n = unread.find((x) => x.title === title);
      expect(n).toMatchObject({ type: 'GRADE_MISSING', readAt: null });
      expect(n.link).toMatch(/^\/alerts\//);

      fail(await call('post', `/notifications/${n.id}/read`, { as: ACCOUNTS.HS }), 404);
      fail(await call('post', `/notifications/${FAKE_ID}/read`, { as: ACCOUNTS.GV }), 404);
      const before = ok(await call('get', '/notifications/unread-count', { as: ACCOUNTS.GV }));
      const read = ok(await call('post', `/notifications/${n.id}/read`, { as: ACCOUNTS.GV }));
      expect(read).toEqual({ id: n.id, unreadCount: before.unreadCount - 1 });
      const all = ok(await call('post', '/notifications/read-all', { as: ACCOUNTS.GV }));
      expect(all.unreadCount).toBe(0);
      expect(ok(await call('get', '/notifications/unread-count', { as: ACCOUNTS.GV }))).toEqual({
        unreadCount: 0,
      });
    });
  });

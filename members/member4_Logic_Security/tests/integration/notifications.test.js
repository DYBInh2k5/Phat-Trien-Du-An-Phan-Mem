import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createPusherClient, signChannelAuth } from '../../src/common/realtime/pusher.js';
import { createHarness, hasDatabase } from '../helpers/harness.js';

const PUSHER = { appId: '42', key: 'test-key', secret: 'test-secret', cluster: 'ap1' };

/** Pusher giả: dùng client thật (ký thật) nhưng fetch bị thay => ghi lại event, bật/tắt lỗi. */
function fakePusher() {
  // failOn: số thứ tự lần gọi (1-based) sẽ lỗi, để thử lỗi một phần
  const fake = { events: [], fail: false, batches: [], failOn: null };
  fake.client = createPusherClient(PUSHER, {
    fetchImpl: async (_url, init) => {
      const batch = JSON.parse(init.body).batch;
      fake.batches.push(batch.length);
      if (fake.fail || fake.failOn === fake.batches.length) {
        return { ok: false, status: 500, text: async () => 'Pusher down' };
      }
      for (const e of batch) {
        fake.events.push({ channel: e.channel, name: e.name, data: JSON.parse(e.data) });
      }
      return { ok: true, status: 200, text: async () => '{}' };
    },
  });
  return fake;
}

describe.skipIf(!hasDatabase)('Notifications + Pusher Channels', () => {
  const fake = fakePusher();
  const h = createHarness({}, { pusher: fake.client });
  const flush = () => h.app.locals.dispatcher.runNow();
  const mine = async (username, query) =>
    h.expectOk(await h.api('get', '/notifications', { as: username, query }));
  const eventsFor = (username, name = 'notification.created') =>
    fake.events.filter(
      (e) => e.channel === `private-user-${h.ids[`user:${username}`]}` && e.name === name,
    );

  beforeAll(async () => {
    await h.start();
    for (const u of [
      'admin',
      'bgh.lan',
      'gv.an',
      'gv.binh',
      'gv.chi',
      'HS001',
      'HS003',
      'ph.huong',
    ]) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());
  beforeEach(async () => {
    await flush();
    fake.events.length = 0;
    fake.batches.length = 0;
    fake.fail = false;
    fake.failOn = null;
  });

  it('Đơn nghỉ: gửi => báo GVCN; duyệt => báo HS + PH (trừ người duyệt), realtime qua Pusher', async () => {
    const leave = h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: {
          studentId: h.ids.HS001,
          fromDate: '2025-10-13',
          toDate: '2025-10-13',
          fromSession: 'SANG',
          reason: 'Đi khám bệnh',
        },
      }),
      201,
    );
    await flush();
    const [submitted] = await mine('gv.an');
    expect(submitted).toMatchObject({
      type: 'LEAVE_SUBMITTED',
      link: `/leave-requests/${leave.id}`,
      readAt: null,
    });
    expect(await mine('gv.binh')).toEqual([]);
    const [ev] = eventsFor('gv.an');
    expect(ev.data).toMatchObject({ id: submitted.id, type: 'LEAVE_SUBMITTED', unreadCount: 1 });
    // Nội dung tin không chứa lý do nghỉ (dữ liệu nhạy cảm)
    expect(JSON.stringify(ev.data)).not.toContain('khám bệnh');

    h.expectOk(
      await h.api('post', `/leave-requests/${leave.id}/review`, {
        as: 'gv.an',
        body: { decision: 'APPROVED' },
      }),
    );
    await flush();
    for (const u of ['HS001', 'ph.huong']) {
      expect((await mine(u)).map((n) => n.type)).toContain('LEAVE_REVIEWED');
      expect(eventsFor(u)).toHaveLength(1);
    }
    expect((await mine('gv.an')).map((n) => n.type)).not.toContain('LEAVE_REVIEWED');
    expect(await mine('HS003')).toEqual([]);
  });

  it('Vắng không phép => báo HS + PH, ghi lại cùng buổi không báo trùng', async () => {
    const body = {
      classId: h.ids['10A1'],
      date: '2025-10-14',
      records: [
        { enrollmentId: h.ids['enrollment:HS001'], status: 'ABSENT_UNEXCUSED' },
        { enrollmentId: h.ids['enrollment:HS002'], status: 'PRESENT' },
      ],
    };
    h.expectOk(await h.api('post', '/attendance', { as: 'gv.an', body }));
    h.expectOk(await h.api('post', '/attendance', { as: 'gv.an', body }));
    await flush();
    const absent = (await mine('ph.huong')).filter((n) => n.type === 'ATTENDANCE_ABSENT');
    expect(absent).toHaveLength(1);
    expect(eventsFor('HS001').filter((e) => e.data.type === 'ATTENDANCE_ABSENT')).toHaveLength(1);
  });

  it('Sổ điểm: nộp => BGH/Admin nhận tin gộp (replace); duyệt => HS/PH cả lớp; trả sổ => GV', async () => {
    const open = (subject, as) =>
      h.api('post', '/gradebooks', {
        as,
        body: { classId: h.ids['10A1'], subjectId: h.ids[subject], semesterId: h.ids.hk1 },
      });
    const math = h.expectOk(await open('MATH', 'gv.an'), 201);
    const lit = h.expectOk(await open('LIT', 'gv.binh'), 201);
    h.expectOk(await h.api('post', `/gradebooks/${math.id}/submit`, { as: 'gv.an' }));
    await flush();
    h.expectOk(await h.api('post', `/gradebooks/${lit.id}/submit`, { as: 'gv.binh' }));
    await flush();
    const pending = (await mine('bgh.lan')).filter((n) => n.type === 'GRADEBOOKS_PENDING');
    expect(pending).toHaveLength(1);
    expect(pending[0].body).toMatch(/2/);
    expect((await mine('admin')).some((n) => n.type === 'GRADEBOOKS_PENDING')).toBe(true);
    // Gộp tin: Pusher nhận lần 2 với nội dung mới, không thêm dòng mới
    expect(eventsFor('bgh.lan').map((e) => e.data.type)).toEqual([
      'GRADEBOOKS_PENDING',
      'GRADEBOOKS_PENDING',
    ]);

    h.expectOk(await h.api('post', `/gradebooks/${math.id}/approve`, { as: 'bgh.lan' }));
    await flush();
    for (const u of ['HS001', 'ph.huong']) {
      const published = (await mine(u)).filter((n) => n.type === 'GRADES_PUBLISHED');
      expect(published).toHaveLength(1);
    }
    expect((await mine('HS003')).some((n) => n.type === 'GRADES_PUBLISHED')).toBe(false);

    h.expectOk(await h.api('post', `/gradebooks/${math.id}/lock`, { as: 'gv.an' }));
    h.expectOk(
      await h.api('post', `/gradebooks/${math.id}/unlock`, {
        as: 'bgh.lan',
        body: { reason: 'Phúc khảo bài kiểm tra cuối kỳ, chấm sót câu 3' },
      }),
    );
    await flush();
    expect((await mine('gv.an')).some((n) => n.type === 'GRADEBOOK_UNLOCKED')).toBe(true);
    expect((await mine('gv.binh')).some((n) => n.type === 'GRADEBOOK_UNLOCKED')).toBe(false);
  });

  it('Cảnh báo => người nhận có thông báo; đặt lại mật khẩu => cảnh báo bảo mật', async () => {
    const alert = h.expectOk(
      await h.api('post', '/alerts', {
        as: 'bgh.lan',
        body: {
          alertType: 'GRADE_MISSING',
          title: 'Thiếu điểm',
          message: 'Nhắc nhập điểm',
          recipientUserIds: [h.ids['user:gv.chi']],
        },
      }),
      201,
    );
    h.expectOk(
      await h.api('put', `/users/${h.ids['user:gv.chi']}/password`, {
        as: 'admin',
        body: { newPassword: 'Moi@123456' },
      }),
    );
    await flush();
    // đặt lại mật khẩu thu hồi mọi phiên cũ => đăng nhập lại bằng mật khẩu mới
    await h.login('gv.chi', 'Moi@123456');
    const types = (await mine('gv.chi', { unread: true })).map((n) => n.type);
    expect(types).toEqual(expect.arrayContaining(['GRADE_MISSING', 'SECURITY_PASSWORD_RESET']));
    expect((await mine('gv.chi')).find((n) => n.type === 'GRADE_MISSING').link).toBe(
      `/alerts/${alert.id}`,
    );
  });

  it('Dùng lại refresh token cũ => thông báo bảo mật cho chủ tài khoản', async () => {
    const session = await h.login('HS003');
    h.expectOk(
      await h.api('post', '/auth/refresh', { body: { refreshToken: session.refreshToken } }),
    );
    h.expectError(
      await h.api('post', '/auth/refresh', { body: { refreshToken: session.refreshToken } }),
      401,
    );
    await flush();
    const { rows } = await h.query(
      "SELECT 1 FROM notifications WHERE user_id = $1 AND type = 'SECURITY_SESSION_REVOKED'",
      [h.ids['user:HS003']],
    );
    expect(rows).toHaveLength(1);
    await h.login('HS003');
  });

  it('Đọc / đọc hết / đếm chưa đọc; thông báo của người khác => 404; đồng bộ badge qua Pusher', async () => {
    const before = h.expectOk(
      await h.api('get', '/notifications/unread-count', { as: 'ph.huong' }),
    );
    expect(before.unreadCount).toBeGreaterThanOrEqual(3);
    const [first] = await mine('ph.huong');
    h.expectError(await h.api('post', `/notifications/${first.id}/read`, { as: 'HS003' }), 404);
    const read = h.expectOk(
      await h.api('post', `/notifications/${first.id}/read`, { as: 'ph.huong' }),
    );
    expect(read).toEqual({ id: first.id, unreadCount: before.unreadCount - 1 });
    // đọc lại => vẫn 200 (idempotent)
    h.expectOk(await h.api('post', `/notifications/${first.id}/read`, { as: 'ph.huong' }));
    const unreadOnly = await mine('ph.huong', { unread: true });
    expect(unreadOnly.some((n) => n.id === first.id)).toBe(false);

    const all = h.expectOk(await h.api('post', '/notifications/read-all', { as: 'ph.huong' }));
    expect(all).toMatchObject({ updated: before.unreadCount - 1, unreadCount: 0 });
    expect(
      h.expectOk(await h.api('get', '/notifications/unread-count', { as: 'ph.huong' })),
    ).toEqual({ unreadCount: 0 });
    await new Promise((r) => setTimeout(r, 20));
    expect(eventsFor('ph.huong', 'notifications.read').at(-1).data).toEqual({
      all: true,
      unreadCount: 0,
    });

    const page = h.expectOk(
      await h.api('get', '/notifications', { as: 'ph.huong', query: { limit: 1, page: 1 } }),
    );
    expect(page).toHaveLength(1);
    h.expectError(await h.api('get', '/notifications', { as: 'ph.huong', query: { x: 1 } }), 422);
  });

  it('Realtime config + auth: chỉ kênh của mình, chấp nhận form-urlencoded, trả nguyên {auth}', async () => {
    const cfg = h.expectOk(await h.api('get', '/notifications/realtime/config', { as: 'HS001' }));
    const channel = `private-user-${h.ids['user:HS001']}`;
    expect(cfg).toEqual({
      enabled: true,
      provider: 'pusher',
      key: PUSHER.key,
      cluster: 'ap1',
      channel,
      authEndpoint: '/api/v1/notifications/realtime/auth',
      events: ['notification.created', 'notifications.read'],
    });
    expect(JSON.stringify(cfg)).not.toContain(PUSHER.secret);

    const form = await h
      .api('post', '/notifications/realtime/auth', { as: 'HS001' })
      .type('form')
      .send({ socket_id: '123.456', channel_name: channel });
    expect(form.status).toBe(200);
    expect(form.body).toEqual({
      auth: `${PUSHER.key}:${signChannelAuth(PUSHER.secret, '123.456', channel)}`,
    });

    const other = `private-user-${h.ids['user:HS003']}`;
    h.expectError(
      await h.api('post', '/notifications/realtime/auth', {
        as: 'HS001',
        body: { socket_id: '123.456', channel_name: other },
      }),
      403,
    );
    h.expectError(
      await h.api('post', '/notifications/realtime/auth', {
        as: 'HS001',
        body: { socket_id: 'x', channel_name: channel },
      }),
      422,
    );
    h.expectError(
      await h.api('post', '/notifications/realtime/auth', {
        body: { socket_id: '123.456', channel_name: channel },
      }),
      401,
    );
  });

  it('Pusher lỗi => thử lại với backoff, quá số lần => FAILED; không ảnh hưởng nghiệp vụ', async () => {
    fake.fail = true;
    const alert = await h.api('post', '/alerts', {
      as: 'admin',
      body: {
        alertType: 'GRADE_MISSING',
        title: 'Thử Pusher lỗi',
        message: 'Nhắc nhập điểm',
        recipientUserIds: [h.ids['user:gv.binh']],
      },
    });
    h.expectOk(alert, 201);
    await flush();
    const row = () =>
      h.one(
        `SELECT delivery_status, delivery_attempts, last_error, next_attempt_at > now() AS later
         FROM notifications WHERE user_id = $1 AND title = 'Thử Pusher lỗi'`,
        [h.ids['user:gv.binh']],
      );
    expect(await row()).toMatchObject({
      delivery_status: 'PENDING',
      delivery_attempts: 1,
      last_error: expect.stringContaining('Pusher 500'),
      later: true,
    });
    // vẫn xem được trong app dù chưa gửi realtime
    expect((await mine('gv.binh')).some((n) => n.title === 'Thử Pusher lỗi')).toBe(true);

    // tua tới lần thử cuối
    await h.query(
      "UPDATE notifications SET delivery_attempts = 5, next_attempt_at = now() WHERE title = 'Thử Pusher lỗi'",
    );
    await flush();
    expect(await row()).toMatchObject({ delivery_status: 'FAILED', delivery_attempts: 6 });

    // Pusher hồi phục => tin mới gửi bình thường
    fake.fail = false;
    await h.query(
      "UPDATE notifications SET delivery_status = 'PENDING', delivery_attempts = 0, next_attempt_at = now() WHERE title = 'Thử Pusher lỗi'",
    );
    await flush();
    expect(await row()).toMatchObject({ delivery_status: 'SENT', delivery_attempts: 1 });
    expect(eventsFor('gv.binh').some((e) => e.data.title === 'Thử Pusher lỗi')).toBe(true);
  });

  it('Nhiều tin cùng lúc: chia lô ≤ 10 event (giới hạn Pusher), quá 50 tin thì chạy nhiều vòng', async () => {
    const userId = h.ids['user:gv.chi'];
    await h.query(
      `INSERT INTO notifications (user_id, type, title, body)
       SELECT $1, 'BULK_TEST', 'Tin hàng loạt ' || i, 'nội dung' FROM generate_series(1, 55) i`,
      [userId],
    );
    await flush();
    // 55 tin, mỗi vòng tối đa 50 tin => 50 (5 lô x 10) + 5 (1 lô)
    expect(fake.batches).toEqual([10, 10, 10, 10, 10, 5]);
    const { n } = await h.one(
      `SELECT count(*)::int AS n FROM notifications WHERE type = 'BULK_TEST' AND delivery_status = 'SENT'`,
    );
    expect(n).toBe(55);
    // unreadCount trong event là số chưa đọc thật của người nhận
    const last = eventsFor('gv.chi').at(-1);
    const { unreadCount } = h.expectOk(
      await h.api('get', '/notifications/unread-count', { as: 'gv.chi' }),
    );
    expect(last.data.unreadCount).toBe(unreadCount);
  });

  it('Lỗi một phần: lô lỗi thử lại sau, lô thành công không bị gửi lại', async () => {
    await h.query(
      `INSERT INTO notifications (user_id, type, title, body)
       SELECT $1, 'PARTIAL_TEST', 'Tin ' || i, 'nội dung' FROM generate_series(1, 15) i`,
      [h.ids['user:gv.chi']],
    );
    fake.failOn = 2; // lô thứ 2 (5 tin) lỗi
    await flush();
    const status = async () =>
      (
        await h.query(
          `SELECT delivery_status AS s, count(*)::int AS n FROM notifications
           WHERE type = 'PARTIAL_TEST' GROUP BY 1 ORDER BY 1`,
        )
      ).rows;
    expect(await status()).toEqual([
      { s: 'PENDING', n: 5 },
      { s: 'SENT', n: 10 },
    ]);
    fake.failOn = null;
    fake.events.length = 0;
    await h.query("UPDATE notifications SET next_attempt_at = now() WHERE type = 'PARTIAL_TEST'");
    await flush();
    expect(await status()).toEqual([{ s: 'SENT', n: 15 }]);
    expect(fake.events.filter((e) => e.data.type === 'PARTIAL_TEST')).toHaveLength(5);
  });

  it('Pusher lỗi khi đồng bộ "đã đọc" => API vẫn trả 200 (chỉ ghi log)', async () => {
    fake.fail = true;
    const [n] = await mine('gv.chi');
    const res = h.expectOk(await h.api('post', `/notifications/${n.id}/read`, { as: 'gv.chi' }));
    expect(res.id).toBe(n.id);
    h.expectOk(await h.api('post', '/notifications/read-all', { as: 'gv.chi' }));
    await new Promise((r) => setTimeout(r, 20));
    fake.fail = false;
  });
});

describe.skipIf(!hasDatabase)('Notifications khi chưa cấu hình Pusher', () => {
  const h = createHarness();

  beforeAll(async () => {
    await h.start();
    await h.login('gv.an');
    await h.login('ph.huong');
  });
  afterAll(() => h.stop());

  it('vẫn lưu thông báo trong app (SKIPPED), realtime tắt, auth => 503', async () => {
    expect(h.app.locals.dispatcher).toBeFalsy();
    h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: {
          studentId: h.ids.HS001,
          fromDate: '2025-10-20',
          toDate: '2025-10-20',
          fromSession: 'SANG',
          reason: 'Việc gia đình',
        },
      }),
      201,
    );
    const [n] = h.expectOk(await h.api('get', '/notifications', { as: 'gv.an' }));
    expect(n.type).toBe('LEAVE_SUBMITTED');
    const { delivery_status } = await h.one(
      'SELECT delivery_status FROM notifications WHERE id = $1',
      [n.id],
    );
    expect(delivery_status).toBe('SKIPPED');
    expect(
      h.expectOk(await h.api('get', '/notifications/realtime/config', { as: 'gv.an' })),
    ).toEqual({ enabled: false });
    h.expectError(
      await h.api('post', '/notifications/realtime/auth', {
        as: 'gv.an',
        body: { socket_id: '1.1', channel_name: `private-user-${h.ids['user:gv.an']}` },
      }),
      503,
    );
    expect(
      h.expectOk(await h.api('post', `/notifications/${n.id}/read`, { as: 'gv.an' })).unreadCount,
    ).toBe(0);
  });
});

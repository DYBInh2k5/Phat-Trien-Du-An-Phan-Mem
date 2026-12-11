import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/** PBI-53: Trung tâm cảnh báo — OPEN → ACKNOWLEDGED → DISMISSED, có audit. */
describe.skipIf(!hasDatabase)('Alerts (PBI-53)', () => {
  const h = createHarness();
  let bghAlert;

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'HS001', 'ph.huong']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  it('Chỉ BGH/ADMIN tạo cảnh báo; gửi theo role', async () => {
    const body = {
      alertType: 'ATTENDANCE_RISK',
      severity: 'CRITICAL',
      title: 'HS001 vắng nhiều',
      message: 'Vắng 5 buổi không phép',
      studentId: h.ids.HS001,
      recipientRoles: ['BGH'],
    };
    h.expectError(await h.api('post', '/alerts', { as: 'gv.an', body }), 403);
    h.expectError(
      await h.api('post', '/alerts', { as: 'admin', body: { ...body, recipientRoles: [] } }),
      422,
    );
    h.expectError(
      await h.api('post', '/alerts', { as: 'admin', body: { ...body, alertType: 'bad' } }),
      422,
    );
    bghAlert = h.expectOk(await h.api('post', '/alerts', { as: 'admin', body }), 201);
    expect(bghAlert.recipients).toBe(1);
    const second = h.expectOk(
      await h.api('post', '/alerts', {
        as: 'bgh.lan',
        body: {
          alertType: 'GRADE_MISSING',
          title: 'Thiếu điểm',
          message: 'Nhắc nhập điểm',
          recipientUserIds: [h.ids['user:gv.an'], h.ids['user:bgh.lan']],
        },
      }),
      201,
    );
    expect(second.recipients).toBe(2);
  });

  it('HS/PH bị chặn (403); GV không xử lý được cảnh báo của BGH (403)', async () => {
    for (const u of ['HS001', 'ph.huong']) {
      h.expectError(await h.api('get', '/alerts', { as: u }), 403);
      h.expectError(await h.api('post', `/alerts/${bghAlert.id}/acknowledge`, { as: u }), 403);
    }
    h.expectError(await h.api('post', `/alerts/${bghAlert.id}/acknowledge`, { as: 'gv.an' }), 403);
    h.expectError(await h.api('post', `/alerts/${bghAlert.id}/dismiss`, { as: 'gv.an' }), 403);
    h.expectError(await h.api('post', `/alerts/${h.ids.HS001}/dismiss`, { as: 'gv.an' }), 404);
    const gvAlerts = h.expectOk(await h.api('get', '/alerts', { as: 'gv.an' }));
    expect(gvAlerts.map((a) => a.alertType)).toEqual(['GRADE_MISSING']);
  });

  it('Acknowledge → Dismiss; chuyển sai trạng thái => 409; có audit', async () => {
    const ack = h.expectOk(
      await h.api('post', `/alerts/${bghAlert.id}/acknowledge`, { as: 'bgh.lan' }),
    );
    expect(ack.status).toBe('ACKNOWLEDGED');
    expect(ack.acknowledgedAt).toBeTruthy();
    h.expectError(
      await h.api('post', `/alerts/${bghAlert.id}/acknowledge`, { as: 'bgh.lan' }),
      409,
      'INVALID_STATE',
    );
    const dismissed = h.expectOk(
      await h.api('post', `/alerts/${bghAlert.id}/dismiss`, { as: 'bgh.lan' }),
    );
    expect(dismissed.status).toBe('DISMISSED');
    h.expectError(await h.api('post', `/alerts/${bghAlert.id}/dismiss`, { as: 'bgh.lan' }), 409);

    const { rows } = await h.query(
      "SELECT action FROM audit_logs WHERE entity_table = 'system_alerts' AND entity_id = $1 ORDER BY created_at",
      [bghAlert.id],
    );
    expect(rows.map((r) => r.action)).toEqual(
      expect.arrayContaining(['ALERT_CREATE', 'ALERT_ACKNOWLEDGE', 'ALERT_DISMISS']),
    );
  });

  it('Lọc theo trạng thái + Dismiss all', async () => {
    const open = await h.api('get', '/alerts', {
      as: 'bgh.lan',
      query: { status: 'OPEN', severity: 'WARNING' },
    });
    expect(h.expectOk(open)).toHaveLength(1);
    expect(open.body.meta.total).toBe(1);
    expect(h.expectOk(await h.api('post', '/alerts/dismiss-all', { as: 'bgh.lan' }))).toEqual({
      dismissed: 1,
    });
    expect(h.expectOk(await h.api('post', '/alerts/dismiss-all', { as: 'bgh.lan' }))).toEqual({
      dismissed: 0,
    });
    const all = h.expectOk(
      await h.api('get', '/alerts', { as: 'bgh.lan', query: { status: 'DISMISSED' } }),
    );
    expect(all).toHaveLength(2);
    // gv.an vẫn còn cảnh báo OPEN của riêng mình (trạng thái theo từng người nhận)
    const gv = h.expectOk(
      await h.api('get', '/alerts', { as: 'gv.an', query: { status: 'OPEN' } }),
    );
    expect(gv).toHaveLength(1);
  });

  it('Gửi theo role mà không còn ai đang hoạt động => 400 (không tạo cảnh báo rỗng)', async () => {
    await h.query("UPDATE users SET status = 'LOCKED' WHERE username = 'ph.huong'");
    try {
      const before = await h.one('SELECT count(*)::int AS n FROM system_alerts');
      h.expectError(
        await h.api('post', '/alerts', {
          as: 'admin',
          body: {
            alertType: 'GRADE_MISSING',
            title: 'Gửi phụ huynh',
            message: 'Không còn PH nào hoạt động',
            recipientRoles: ['PH'],
          },
        }),
        400,
        'BAD_REQUEST',
      );
      expect((await h.one('SELECT count(*)::int AS n FROM system_alerts')).n).toBe(before.n);
    } finally {
      await h.query("UPDATE users SET status = 'ACTIVE' WHERE username = 'ph.huong'");
    }
  });
});

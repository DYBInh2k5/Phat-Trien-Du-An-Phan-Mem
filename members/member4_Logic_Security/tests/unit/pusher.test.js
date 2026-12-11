import { describe, expect, it, vi } from 'vitest';
import {
  createPusherClient,
  signChannelAuth,
  signRestRequest,
  userChannel,
} from '../../src/common/realtime/pusher.js';
import { loadConfig } from '../../src/config/env.js';

// Bộ số liệu mẫu trong tài liệu chính thức của Pusher
const DOC = { key: '278d425bdf160c739803', secret: '7ad3773142a6692b25b8' };

describe('Pusher: chữ ký', () => {
  it('channel auth khớp ví dụ tài liệu Pusher', () => {
    expect(signChannelAuth(DOC.secret, '1234.1234', 'private-foobar')).toBe(
      '58df8b0c36d6982b82c3ecf6b4662e34fe8c25bba48f5369f135bf843651c3a4',
    );
  });

  it('REST auth_signature khớp ví dụ tài liệu Pusher', () => {
    const body = '{"name":"foo","channels":["project-3"],"data":"{\\"some\\":\\"data\\"}"}';
    const query = signRestRequest(DOC, 'POST', '/apps/3/events', body, 1353088179);
    expect(query).toBe(
      'auth_key=278d425bdf160c739803&auth_timestamp=1353088179&auth_version=1.0' +
        '&body_md5=ec365a775a4cd0599faeb73354201b6f' +
        '&auth_signature=da454824c97ba181a32ccc17a72625ba02771f50b50e1e7430e47a1f3f457e6c',
    );
  });
});

describe('Pusher: client', () => {
  const config = { appId: '42', key: 'k', secret: 's', cluster: 'ap1' };
  const ok = () => ({ ok: true, status: 200, text: async () => '{}' });

  it('triggerBatch gửi đúng host/path, data là chuỗi JSON, có chữ ký', async () => {
    const fetchImpl = vi.fn(async () => ok());
    const client = createPusherClient(config, { fetchImpl, now: () => 1_700_000_000_000 });
    await client.triggerBatch([
      { channel: userChannel('u1'), name: 'notification.created', data: { a: 1 } },
    ]);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toMatch(
      /^https:\/\/api-ap1\.pusher\.com\/apps\/42\/batch_events\?auth_key=k&auth_timestamp=1700000000&/,
    );
    expect(url).toMatch(/&auth_signature=[0-9a-f]{64}$/);
    expect(JSON.parse(init.body)).toEqual({
      batch: [{ channel: 'private-user-u1', name: 'notification.created', data: '{"a":1}' }],
    });
  });

  it('rỗng => không gọi; > 10 event => lỗi; Pusher trả lỗi => ném lỗi kèm status', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 401,
      text: async () => 'Invalid signature',
    }));
    const client = createPusherClient(config, { fetchImpl });
    await client.triggerBatch([]);
    expect(fetchImpl).not.toHaveBeenCalled();
    const many = Array.from({ length: 11 }, () => ({ channel: 'c', name: 'n', data: {} }));
    await expect(client.triggerBatch(many)).rejects.toThrow(/tối đa 10/);
    await expect(client.triggerBatch([{ channel: 'c', name: 'n', data: {} }])).rejects.toThrow(
      /Pusher 401: Invalid signature/,
    );
  });

  it('authorizeChannel: chỉ đúng kênh của mình; socket_id sai dạng => 422', () => {
    const client = createPusherClient(config);
    const actor = { id: 'u1' };
    expect(client.authorizeChannel(actor, '123.456', 'private-user-u1')).toEqual({
      auth: `k:${signChannelAuth('s', '123.456', 'private-user-u1')}`,
    });
    expect(() => client.authorizeChannel(actor, '123.456', 'private-user-u2')).toThrow(
      expect.objectContaining({ status: 403 }),
    );
    expect(() => client.authorizeChannel(actor, '123.456', 'presence-x')).toThrow(
      expect.objectContaining({ status: 403 }),
    );
    expect(() => client.authorizeChannel(actor, 'abc', 'private-user-u1')).toThrow(
      expect.objectContaining({ status: 422 }),
    );
  });
});

describe('Pusher: cấu hình', () => {
  const base = {
    DATABASE_URL: 'postgres://x',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
  };
  it('đủ 4 biến => bật; không có => tắt; thiếu 1 => dừng khởi động', () => {
    expect(loadConfig(base).pusher).toBeNull();
    const full = { PUSHER_APP_ID: '1', PUSHER_KEY: 'k', PUSHER_SECRET: 's', PUSHER_CLUSTER: 'ap1' };
    expect(loadConfig({ ...base, ...full }).pusher).toEqual({
      appId: '1',
      key: 'k',
      secret: 's',
      cluster: 'ap1',
    });
    expect(() => loadConfig({ ...base, ...full, PUSHER_SECRET: undefined })).toThrow(
      /PUSHER_SECRET/,
    );
    const blank = { PUSHER_APP_ID: '', PUSHER_KEY: ' ', PUSHER_SECRET: '', PUSHER_CLUSTER: '' };
    expect(loadConfig({ ...base, ...blank }).pusher).toBeNull();
    expect(() => loadConfig({ ...base, ...full, PUSHER_APP_ID: 'abc' })).toThrow(/PUSHER_APP_ID/);
  });
});

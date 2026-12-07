import { createHash, createHmac } from 'node:crypto';
import { Errors } from '../errors/app-error.js';

/**
 * Pusher Channels không cần SDK:
 *   - Gửi event: REST POST /apps/{app_id}/batch_events, ký HMAC-SHA256 (auth_signature).
 *   - Cho client vào kênh private: auth = "<key>:" + HMAC-SHA256(secret, "<socket_id>:<channel>").
 * Mỗi người dùng có 1 kênh riêng: private-user-<userId>. Chỉ chính người đó lấy được chữ ký vào kênh.
 */

export const userChannel = (userId) => `private-user-${userId}`;
/** Giới hạn của Pusher: 10 event mỗi batch, data mỗi event <= 10KB. */
export const BATCH_LIMIT = 10;
export const MAX_EVENT_BYTES = 10_240;

const SOCKET_ID = /^\d+\.\d+$/;
const hmac = (secret, text) => createHmac('sha256', secret).update(text).digest('hex');

/** Chữ ký vào kênh private (đúng thuật toán trong tài liệu Pusher). */
export function signChannelAuth(secret, socketId, channel) {
  return hmac(secret, `${socketId}:${channel}`);
}

/** Query đã ký cho REST API của Pusher. */
export function signRestRequest({ key, secret }, method, path, body, timestamp) {
  const params = {
    auth_key: key,
    auth_timestamp: String(timestamp),
    auth_version: '1.0',
    body_md5: createHash('md5').update(body).digest('hex'),
  };
  const query = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return `${query}&auth_signature=${hmac(secret, `${method}\n${path}\n${query}`)}`;
}

/**
 * @param {{ appId: string, key: string, secret: string, cluster: string }} config
 * @param {{ fetchImpl?: typeof fetch, now?: () => number, timeoutMs?: number }} [options]
 */
export function createPusherClient(
  config,
  { fetchImpl = fetch, now = Date.now, timeoutMs = 5000 } = {},
) {
  const host = `https://api-${config.cluster}.pusher.com`;
  const path = `/apps/${config.appId}/batch_events`;

  return {
    enabled: true,
    key: config.key,
    cluster: config.cluster,

    /** @param {{ channel: string, name: string, data: unknown }[]} events  (tối đa 10) */
    async triggerBatch(events) {
      if (events.length === 0) {
        return;
      }
      if (events.length > BATCH_LIMIT) {
        throw new Error(`Pusher chỉ nhận tối đa ${BATCH_LIMIT} event mỗi batch`);
      }
      const body = JSON.stringify({
        batch: events.map((e) => ({
          channel: e.channel,
          name: e.name,
          data: JSON.stringify(e.data),
        })),
      });
      const query = signRestRequest(config, 'POST', path, body, Math.floor(now() / 1000));
      const res = await fetchImpl(`${host}${path}?${query}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Pusher ${res.status}: ${text.slice(0, 200)}`);
      }
    },

    /** Chỉ cho vào ĐÚNG kênh của chính mình; kênh khác => 403. */
    authorizeChannel(actor, socketId, channel) {
      if (!SOCKET_ID.test(socketId)) {
        throw Errors.validation([
          { in: 'body', field: 'socket_id', message: 'socket_id không hợp lệ' },
        ]);
      }
      if (channel !== userChannel(actor.id)) {
        throw Errors.forbidden('Chỉ được nghe kênh thông báo của chính mình');
      }
      return { auth: `${config.key}:${signChannelAuth(config.secret, socketId, channel)}` };
    },
  };
}

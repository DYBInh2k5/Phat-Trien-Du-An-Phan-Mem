/**
 * Upstash Redis qua REST (không cần SDK, chạy được cả môi trường serverless).
 *   POST {url}/pipeline  body: [["INCR","k"],["PTTL","k"]]  =>  [{ result }, { error }]
 * Token chỉ nằm trong header Authorization, không bao giờ ghi log.
 */

/**
 * @param {{ url: string, token: string }} config
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [options]
 */
export function createUpstashClient(config, { fetchImpl = fetch, timeoutMs = 2000 } = {}) {
  const base = config.url.replace(/\/+$/, '');

  /** @param {(string|number)[][]} commands @returns {Promise<unknown[]>} */
  async function pipeline(commands) {
    const res = await fetchImpl(`${base}/pipeline`, {
      method: 'POST',
      headers: { authorization: `Bearer ${config.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(commands.map((c) => c.map(String))),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Upstash ${res.status}: ${text.slice(0, 200)}`);
    }
    const items = await res.json();
    return items.map((item) => {
      if (item.error) {
        throw new Error(`Upstash: ${item.error}`);
      }
      return item.result;
    });
  }

  return {
    pipeline,
    async ping() {
      const [pong] = await pipeline([['PING']]);
      return pong === 'PONG';
    },
  };
}

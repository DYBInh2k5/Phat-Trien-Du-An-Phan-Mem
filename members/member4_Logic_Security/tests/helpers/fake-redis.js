/** Redis giả trong RAM, đủ các lệnh rate limit dùng; cùng dạng `pipeline()` như client Upstash. */
export function createFakeRedis({ now = Date.now } = {}) {
  const data = new Map();
  const live = (k) => {
    const e = data.get(k);
    if (e && e.expiresAt !== null && e.expiresAt <= now()) {
      data.delete(k);
      return undefined;
    }
    return e;
  };
  const exec = ([cmd, k, ...args]) => {
    const e = live(k);
    switch (cmd) {
      case 'PING':
        return 'PONG';
      case 'GET':
        return e ? String(e.value) : null;
      case 'INCR':
      case 'DECR': {
        const value = Number(e?.value ?? 0) + (cmd === 'INCR' ? 1 : -1);
        data.set(k, { value, expiresAt: e?.expiresAt ?? null });
        return value;
      }
      case 'PEXPIRE': {
        if (!e || (args[1] === 'NX' && e.expiresAt !== null)) {
          return 0;
        }
        e.expiresAt = now() + Number(args[0]);
        return 1;
      }
      case 'PTTL':
        if (!e) {
          return -2;
        }
        return e.expiresAt === null ? -1 : e.expiresAt - now();
      case 'DEL':
        return data.delete(k) ? 1 : 0;
      default:
        throw new Error(`fake redis: chưa hỗ trợ ${cmd}`);
    }
  };
  return {
    data,
    calls: [],
    failing: false,
    async pipeline(commands) {
      this.calls.push(commands);
      if (this.failing) {
        throw new Error('Upstash 503: down');
      }
      return commands.map((c) => exec(c.map(String)));
    },
  };
}

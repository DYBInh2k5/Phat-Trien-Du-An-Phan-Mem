import pino from 'pino';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createPool } from './db/pool.js';

const config = loadConfig();
const logger = pino({
  level: config.logLevel,
  redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.refreshToken'],
});
const pool = createPool({ databaseUrl: config.databaseUrl, max: config.databasePoolMax });
// Neon có thể đóng kết nối rảnh (scale-to-zero): log rồi để pool tự tạo kết nối mới.
pool.on('error', (err) => logger.warn({ err }, 'kết nối Postgres rảnh bị đóng'));

const app = createApp({ config, pool, logger });
app.locals.dispatcher?.start();
const server = app.listen(config.port, () => {
  logger.info(
    {
      port: config.port,
      docs: config.swaggerEnabled ? '/api/v1/docs' : null,
      realtime: app.locals.dispatcher ? 'pusher' : 'off',
      googleSignIn: config.google ? 'on' : 'off',
      rateLimitStore: config.rateLimitEnabled ? (config.redis ? 'upstash' : 'memory') : 'off',
    },
    'API ready',
  );
});

function shutdown(signal) {
  logger.info({ signal }, 'shutting down');
  server.close(async () => {
    await app.locals.dispatcher?.stop().catch(() => {});
    pool.end().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'unhandledRejection');
  process.exit(1);
});

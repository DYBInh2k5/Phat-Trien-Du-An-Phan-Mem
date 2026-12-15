import { readFileSync } from 'node:fs';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { buildRouter } from './common/http/route.js';
import { createErrorHandler } from './common/middleware/error-handler.js';
import { notFoundHandler } from './common/middleware/not-found.js';
import { requestId } from './common/middleware/request-id.js';
import { buildContainer } from './container.js';
import { buildOpenApi } from './docs/openapi.js';

export const API_PREFIX = '/api/v1';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

/** Tạo express app (KHÔNG listen) để dễ test. */
export function createApp({ config, pool, logger, pusher, redis, google }) {
  const app = express();
  const container = buildContainer({ config, pool, logger, pusher, redis, google });
  // server.js start/stop dispatcher; test gọi app.locals.dispatcher.runNow()
  app.locals.dispatcher = container.dispatcher;

  app.disable('x-powered-by');
  app.set('trust proxy', config.nodeEnv === 'production' ? 1 : false);

  // Thứ tự: requestId -> log -> bảo mật -> body -> routes -> notFound -> errorHandler
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      quietReqLogger: true,
      autoLogging: { ignore: (req) => req.url === '/health' },
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(helmet());
  // Dữ liệu điểm / hồ sơ học sinh là dữ liệu cá nhân: trình duyệt và proxy dùng chung không được lưu cache.
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(cors({ origin: config.corsOrigins.length > 0 ? config.corsOrigins : false }));
  app.use(express.json({ limit: '1mb' }));
  if (container.dispatcher) {
    // Request ghi thành công có thể vừa tạo thông báo => đánh thức dispatcher (không poll DB liên tục).
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.on('finish', () => res.statusCode < 400 && container.dispatcher.kick());
      }
      next();
    });
  }

  const health = async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ success: true, data: { status: 'ok', database: 'up', version } });
    } catch {
      res.status(503).json({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'Database không sẵn sàng' },
        requestId: req.id,
      });
    }
  };
  app.get('/health', health);
  app.get(`${API_PREFIX}/health`, health);

  if (config.swaggerEnabled) {
    const spec = buildOpenApi(container.modules, { apiPrefix: API_PREFIX, version });
    app.get(`${API_PREFIX}/openapi.json`, (_req, res) => res.json(spec));
    app.get('/', (_req, res) => res.redirect(`${API_PREFIX}/docs/`));
    app.use(
      `${API_PREFIX}/docs`,
      swaggerUi.serve,
      swaggerUi.setup(spec, {
        customSiteTitle: 'HTQLLH API',
        swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
      }),
    );
  }

  for (const module of container.modules) {
    app.use(`${API_PREFIX}${module.prefix}`, buildRouter(module, container));
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler({ logger, isProduction: config.nodeEnv === 'production' }));
  return app;
}

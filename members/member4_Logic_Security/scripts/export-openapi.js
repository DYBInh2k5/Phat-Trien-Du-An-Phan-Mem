// Xuất OpenAPI spec ra docs/openapi.json (không cần database):  npm run openapi
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import pino from 'pino';
import { API_PREFIX } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { buildContainer } from '../src/container.js';
import { buildOpenApi } from '../src/docs/openapi.js';

const config = loadConfig({
  DATABASE_URL: 'postgres://offline/offline',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  JWT_REFRESH_SECRET: 'y'.repeat(32),
});
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
// Pool giả: chỉ dựng route, không truy vấn.
const container = buildContainer({ config, pool: {}, logger: pino({ level: 'silent' }) });
const spec = buildOpenApi(container.modules, { apiPrefix: API_PREFIX, version });

mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('../docs/openapi.json', import.meta.url),
  `${JSON.stringify(spec, null, 2)}\n`,
);
console.log(`Đã ghi docs/openapi.json (${Object.keys(spec.paths).length} path)`);

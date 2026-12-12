// Sinh docs/hoc/06-danh-sach-api.md từ khai báo route (không cần database):  npm run docs:api
// Giống OpenAPI/Postman: tài liệu sinh từ CÙNG một nguồn với code nên không bao giờ lệch.
import { mkdirSync, writeFileSync } from 'node:fs';
import pino from 'pino';
import { API_PREFIX } from '../src/app.js';
import { PERMISSIONS } from '../src/common/auth/permissions.js';
import { loadConfig } from '../src/config/env.js';
import { buildContainer } from '../src/container.js';

const config = loadConfig({
  DATABASE_URL: 'postgres://offline/offline',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  JWT_REFRESH_SECRET: 'y'.repeat(32),
});
const { modules } = buildContainer({ config, pool: {}, logger: pino({ level: 'silent' }) });

const ROLE_ORDER = ['ADMIN', 'BGH', 'GV', 'HS', 'PH'];
const cell = (text) =>
  String(text ?? '')
    .replaceAll('|', '\\|')
    .replaceAll('\n', ' ');
const fullPath = (module, def) =>
  `${module.prefix}${def.path === '/' ? '' : def.path}`.replace(/:([A-Za-z]+)/g, '{$1}') || '/';

function who(def) {
  if (def.auth === false) {
    return 'Công khai';
  }
  if (!def.permission) {
    return 'Mọi người đã đăng nhập';
  }
  const roles = PERMISSIONS[def.permission];
  return roles.length === ROLE_ORDER.length
    ? 'Mọi vai trò'
    : ROLE_ORDER.filter((r) => roles.includes(r)).join(', ');
}

function limit(def) {
  if (def.rateLimit) {
    const { limit: n, windowMs } = def.rateLimit;
    const minutes = windowMs / 60_000;
    return `${n} / ${minutes >= 60 ? `${minutes / 60} giờ` : `${minutes} phút`} / người`;
  }
  return def.before?.length ? 'Theo IP' : '';
}

// Gom theo tag (2 module có thể chung tag, vd Students + điểm học sinh)
const groups = new Map();
for (const module of modules) {
  const list = groups.get(module.tag) ?? [];
  list.push(...module.routes.map((def) => ({ module, def })));
  groups.set(module.tag, list);
}

const total = modules.reduce((n, m) => n + m.routes.length, 0);
const lines = [
  '# 6. Danh sách API',
  '',
  '> File này **sinh tự động** từ khai báo route (`npm run docs:api`), đừng sửa tay. Mô tả đầy đủ, schema request/response',
  `> và nút "Try it out" có ở Swagger: \`http://localhost:3000${API_PREFIX}/docs\`.`,
  '',
  `Tổng cộng **${total} endpoint** trong **${groups.size} nhóm**. Mọi đường dẫn bên dưới đều nằm sau tiền tố \`${API_PREFIX}\``,
  `(ví dụ \`POST /auth/login\` là \`POST ${API_PREFIX}/auth/login\`).`,
  '',
  'Cách đọc bảng:',
  '',
  '- **Ai gọi được**: tầng 1 phân quyền (role). Tầng 2 (chỉ dữ liệu của mình / lớp mình) nằm trong service, xem',
  '  [chương 3](03-xac-thuc-phan-quyen.md).',
  '- **Giới hạn**: rate limit. "Theo IP" là giới hạn trước khi đăng nhập; "N / phút / người" là theo tài khoản.',
  '- `{id}` là tham số đường dẫn (uuid).',
  '',
  '## Mục lục',
  '',
  ...[...groups.keys()].map(
    (tag) =>
      `- [${tag}](#${tag
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/-$/, '')})`,
  ),
  '',
];

for (const [tag, routes] of groups) {
  lines.push(
    `## ${tag}`,
    '',
    '| Method | Đường dẫn | Việc | Ai gọi được | Giới hạn |',
    '| --- | --- | --- | --- | --- |',
  );
  for (const { module, def } of routes) {
    lines.push(
      `| \`${def.method.toUpperCase()}\` | \`${cell(fullPath(module, def))}\` | ${cell(def.summary)} | ${who(def)} | ${limit(def)} |`,
    );
  }
  lines.push('');
}

lines.push(
  '## Ma trận quyền (permission → role)',
  '',
  'Định nghĩa ở `src/common/auth/permissions.js`. ✅ = role được gọi các route khai báo permission đó.',
  '',
  `| Permission | ${ROLE_ORDER.join(' | ')} |`,
  `| --- | ${ROLE_ORDER.map(() => ':---:').join(' | ')} |`,
  ...Object.entries(PERMISSIONS).map(
    ([name, roles]) =>
      `| \`${name}\` | ${ROLE_ORDER.map((r) => (roles.includes(r) ? '✅' : '')).join(' | ')} |`,
  ),
  '',
);

mkdirSync(new URL('../docs/hoc/', import.meta.url), { recursive: true });
writeFileSync(new URL('../docs/hoc/06-danh-sach-api.md', import.meta.url), lines.join('\n'));
console.log(`Đã ghi docs/hoc/06-danh-sach-api.md (${total} endpoint)`);

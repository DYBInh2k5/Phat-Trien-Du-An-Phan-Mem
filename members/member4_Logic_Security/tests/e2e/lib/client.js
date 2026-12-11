import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect } from 'vitest';

/**
 * Client E2E "hộp đen": chỉ gọi HTTP thật tới server đang chạy (không import code src/).
 * Mọi response đều được kiểm "hợp đồng" (contract) chung:
 *  - Content-Type application/json; header X-Request-Id có mặt
 *  - Thành công: { success: true, data, meta? }
 *  - Lỗi:       { success: false, error: { code, message, details? }, requestId } và requestId == header
 *  - Status code phải nằm trong danh sách response mà OpenAPI khai báo cho route đó (+401/429/500 chung)
 *  - Không bao giờ lộ password_hash / stack trace
 * Thời gian từng request được ghi lại để làm báo cáo độ trễ.
 */
export const BASE_URL = (process.env.E2E_BASE_URL ?? 'http://localhost:4999').replace(/\/$/, '');
export const API = `${BASE_URL}/api/v1`;
export const ADMIN_USERNAME = process.env.E2E_ADMIN_USERNAME ?? 'admin';
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'E2e@Admin2026';
export const DEMO_PASSWORD = process.env.E2E_DEMO_PASSWORD ?? 'Demo@12345';
export const NEW_PASSWORD = 'E2e@Strong#2026';
export const FAKE_ID = '01900000-0000-7000-8000-000000000000';
export const RBAC_MESSAGE = 'Bạn không có quyền thực hiện thao tác này';

export const stats = { calls: [], violations: [] };
const tokens = new Map();
let spec;

/** Ghép path thật (/students/abc) với path mẫu trong OpenAPI (/students/{id}). */
function matchOperation(method, pathname) {
  if (!spec) {
    return null;
  }
  for (const [template, ops] of Object.entries(spec.paths)) {
    const pattern = new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/]+')}$`);
    if (pattern.test(pathname) && ops[method]) {
      return { template, op: ops[method] };
    }
  }
  return null;
}

function checkContract({ method, url, res, body, raw }) {
  const where = `${method.toUpperCase()} ${url.pathname} -> ${res.status}`;
  const problems = [];
  const rawOk = res.status < 400 && matchOperation(method, url.pathname)?.op['x-raw-response'];
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    problems.push(`content-type "${contentType}"`);
  }
  const headerId = res.headers.get('x-request-id');
  if (!headerId) {
    problems.push('thiếu header X-Request-Id');
  }
  if (/password_?hash|\bat [\w.]+ \(|node_modules/i.test(raw)) {
    problems.push('lộ password_hash/stack trace');
  }
  if (body && typeof body === 'object') {
    if (res.status < 400) {
      if (!rawOk && (body.success !== true || !('data' in body))) {
        problems.push('envelope thành công sai');
      }
      if (body.meta) {
        for (const key of ['page', 'limit', 'total', 'totalPages']) {
          if (!Number.isInteger(body.meta[key])) {
            problems.push(`meta.${key} không phải số nguyên`);
          }
        }
      }
    } else {
      if (body.success !== false || !body.error?.code || !body.error?.message) {
        problems.push('envelope lỗi sai');
      }
      if (body.requestId !== headerId) {
        problems.push('requestId body khác header');
      }
      // 503 = dịch vụ ngoài (Pusher/Cloudinary) chủ động báo chưa cấu hình, không phải server lỗi
      if (res.status >= 500 && res.status !== 503) {
        problems.push(`lỗi server ${res.status}: ${body.error?.message}`);
      }
    }
  } else {
    problems.push('body không phải JSON object');
  }
  const matched = matchOperation(method, url.pathname);
  if (matched) {
    const documented = Object.keys(matched.op.responses);
    if (![...documented, '401', '429'].includes(String(res.status))) {
      problems.push(`status ${res.status} không có trong OpenAPI (${documented.join(',')})`);
    }
  }
  for (const problem of problems) {
    stats.violations.push(`${where}: ${problem}`);
  }
  return matched?.template;
}

/**
 * Gọi API. path tương đối với /api/v1 (hoặc tuyệt đối nếu bắt đầu bằng http / "//root").
 * @returns {Promise<{status:number, body:any, headers:Headers, ms:number, data:any, error:any}>}
 */
export async function call(method, path, { as, token, body, query, headers = {}, rawBody } = {}) {
  const url = new URL(path.startsWith('//') ? `${BASE_URL}${path.slice(1)}` : `${API}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    url.searchParams.set(key, String(value));
  }
  const bearer = token ?? (as ? tokens.get(as)?.accessToken : undefined);
  const init = {
    method: method.toUpperCase(),
    headers: {
      accept: 'application/json',
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
    redirect: 'manual',
  };
  const started = performance.now();
  const res = await fetch(url, init);
  const raw = await res.text();
  const ms = performance.now() - started;
  let parsed;
  try {
    parsed = raw ? JSON.parse(raw) : undefined;
  } catch {
    parsed = undefined;
  }
  const template =
    res.status >= 300 && res.status < 400
      ? null
      : checkContract({ method, url, res, body: parsed, raw });
  stats.calls.push({
    key: `${method.toUpperCase()} ${template ?? url.pathname}`,
    status: res.status,
    ms,
  });
  return {
    status: res.status,
    body: parsed,
    headers: res.headers,
    ms,
    data: parsed?.data,
    error: parsed?.error,
  };
}

export function ok(res, status = 200) {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(res.body.success).toBe(true);
  return res.data;
}

export function fail(res, status, code) {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(res.body.success).toBe(false);
  if (code) {
    expect(res.error.code).toBe(code);
  }
  return res.error;
}

export async function login(username, password = DEMO_PASSWORD) {
  const res = await call('post', '/auth/login', { body: { username, password } });
  const data = ok(res);
  tokens.set(username, data);
  return data;
}

export const session = (username) => tokens.get(username);
export const setSession = (username, data) => tokens.set(username, data);
export const uid = () => randomUUID().slice(0, 6).toUpperCase();

export async function loadSpec() {
  const res = await fetch(`${API}/openapi.json`);
  spec = await res.json();
  return spec;
}

/** Vai trò được phép theo OpenAPI (mô tả "**Role:** ADMIN, BGH"). */
export function allowedRoles(op) {
  const match = (op.description ?? '').match(/\*\*Role:\*\* ([A-Z, ]+)/);
  return match ? match[1].split(',').map((r) => r.trim()) : null;
}

export function writeReport() {
  const groups = new Map();
  for (const call of stats.calls) {
    const list = groups.get(call.key) ?? [];
    list.push(call.ms);
    groups.set(call.key, list);
  }
  const pct = (sorted, p) =>
    sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
  const rows = [...groups.entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => a - b);
      return {
        endpoint: key,
        n: sorted.length,
        p50: +pct(sorted, 50).toFixed(1),
        p95: +pct(sorted, 95).toFixed(1),
        max: +sorted.at(-1).toFixed(1),
      };
    })
    .sort((a, b) => b.p95 - a.p95);
  const all = stats.calls.map((c) => c.ms).sort((a, b) => a - b);
  const statusCount = {};
  for (const c of stats.calls) {
    statusCount[c.status] = (statusCount[c.status] ?? 0) + 1;
  }
  const report = {
    baseUrl: BASE_URL,
    totalRequests: stats.calls.length,
    distinctEndpoints: rows.length,
    overall: {
      p50: +pct(all, 50).toFixed(1),
      p95: +pct(all, 95).toFixed(1),
      max: +all.at(-1).toFixed(1),
    },
    statusCount,
    contractViolations: stats.violations,
    slowest: rows.slice(0, 15),
    endpoints: rows,
  };
  mkdirSync('.tmp', { recursive: true });
  writeFileSync('.tmp/e2e-report.json', JSON.stringify(report, null, 2));
  return report;
}

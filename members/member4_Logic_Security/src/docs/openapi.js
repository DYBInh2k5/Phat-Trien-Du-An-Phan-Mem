import { z } from 'zod';
import { PERMISSIONS } from '../common/auth/permissions.js';

const toJsonSchema = (schema) => {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
  delete json.$schema;
  return json;
};

const json = (schema) => ({ 'application/json': { schema } });
const ref = (name) => ({ $ref: `#/components/responses/${name}` });

/** Mô tả lỗi theo status (mã `error.code` tương ứng). */
const ERRORS = {
  400: 'BAD_REQUEST / REASON_REQUIRED — body không phải JSON hợp lệ hoặc vi phạm luật nghiệp vụ',
  401: 'UNAUTHENTICATED / TOKEN_EXPIRED / INVALID_CREDENTIALS / REFRESH_TOKEN_INVALID',
  403: 'FORBIDDEN (thiếu quyền) / ADMIN_PROTECTED',
  404: 'NOT_FOUND — không tồn tại hoặc nằm ngoài phạm vi được xem',
  409: 'CONFLICT / INVALID_STATE — trùng dữ liệu hoặc sai trạng thái',
  413: 'PAYLOAD_TOO_LARGE — body > 1MB',
  422: 'VALIDATION_ERROR (details: [{ in, field, message }]) / BUSINESS_RULE_VIOLATION',
  429: 'TOO_MANY_REQUESTS — vượt giới hạn tần suất',
  500: 'INTERNAL_ERROR',
  503: 'SERVICE_UNAVAILABLE — tính năng chưa được cấu hình trên server',
};

const COMPONENTS = {
  securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
  schemas: {
    PageMeta: {
      type: 'object',
      required: ['page', 'limit', 'total', 'totalPages'],
      properties: {
        page: { type: 'integer' },
        limit: { type: 'integer' },
        total: { type: 'integer' },
        totalPages: { type: 'integer' },
      },
    },
    Success: {
      type: 'object',
      required: ['success', 'data'],
      properties: { success: { const: true }, data: {} },
    },
    SuccessPage: {
      type: 'object',
      required: ['success', 'data', 'meta'],
      properties: {
        success: { const: true },
        data: { type: 'array', items: {} },
        meta: { $ref: '#/components/schemas/PageMeta' },
      },
    },
    Error: {
      type: 'object',
      required: ['success', 'error', 'requestId'],
      properties: {
        success: { const: false },
        error: {
          type: 'object',
          required: ['code', 'message'],
          properties: { code: { type: 'string' }, message: { type: 'string' }, details: {} },
        },
        requestId: { type: 'string' },
      },
    },
  },
  responses: Object.fromEntries(
    Object.entries(ERRORS).map(([status, description]) => [
      `E${status}`,
      { description, content: json({ $ref: '#/components/schemas/Error' }) },
    ]),
  ),
};

/** Chỉ liệt kê lỗi route này thực sự có thể trả. */
function errorStatuses(def) {
  const statuses = [400, 404, 409, 422, 500];
  if (def.auth !== false || def.path === '/login' || def.path === '/refresh') {
    statuses.push(401);
  }
  if (def.auth !== false) {
    statuses.push(403);
  }
  if (def.schemas?.body) {
    statuses.push(413);
  }
  if (def.before?.length || def.rateLimit) {
    statuses.push(429);
  }
  statuses.push(...(def.errors ?? []));
  return statuses.sort((a, b) => a - b);
}

function describeLimit({ limit, windowMs }) {
  const minutes = windowMs / 60_000;
  const per = minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} giờ` : `${minutes} phút`;
  return `${limit} lần / ${per}`;
}

function parameters(schema, location) {
  if (!schema) {
    return [];
  }
  const json = toJsonSchema(schema);
  const required = new Set(json.required ?? []);
  return Object.entries(json.properties ?? {}).map(([name, property]) => ({
    name,
    in: location,
    required: location === 'path' || required.has(name),
    schema: property,
  }));
}

function operation(module, def) {
  const roles = def.permission ? PERMISSIONS[def.permission].join(', ') : null;
  const notes = [
    def.description,
    roles ? `**Role:** ${roles}` : null,
    def.rateLimit ? `**Giới hạn:** ${describeLimit(def.rateLimit)} mỗi người dùng` : null,
  ].filter(Boolean);
  const op = {
    tags: [module.tag],
    summary: def.summary,
    description: notes.join('\n\n') || undefined,
    operationId: `${def.method}_${module.prefix}${def.path}`.replace(/[^A-Za-z0-9]+/g, '_'),
    parameters: [
      ...parameters(def.schemas?.params, 'path'),
      ...parameters(def.schemas?.query, 'query'),
    ],
    responses: {
      [def.status ?? 200]: def.raw
        ? {
            description: 'Thành công (định dạng gốc, không bọc envelope)',
            content: json({ type: 'object' }),
          }
        : {
            description: def.list ? 'Thành công (có phân trang)' : 'Thành công',
            content: json({ $ref: `#/components/schemas/${def.list ? 'SuccessPage' : 'Success'}` }),
          },
      ...Object.fromEntries(errorStatuses(def).map((status) => [status, ref(`E${status}`)])),
    },
  };
  if (def.raw) {
    op['x-raw-response'] = true;
  }
  if (def.auth === false) {
    op.security = [];
  }
  if (def.schemas?.body) {
    op.requestBody = {
      required: true,
      content: {
        'application/json': { schema: toJsonSchema(def.schemas.body) },
        ...(def.form
          ? { 'application/x-www-form-urlencoded': { schema: toJsonSchema(def.schemas.body) } }
          : {}),
      },
    };
  }
  return op;
}

/**
 * Sinh OpenAPI 3.1 từ chính khai báo route (src/common/http/route.js).
 * @param {{ prefix: string, tag: string, routes: import('../common/http/route.js').RouteDef[] }[]} modules
 */
export function buildOpenApi(modules, { apiPrefix, version }) {
  const paths = {};
  for (const module of modules) {
    for (const def of module.routes) {
      const path = `${apiPrefix}${module.prefix}${def.path === '/' ? '' : def.path}`.replace(
        /:([A-Za-z]+)/g,
        '{$1}',
      );
      paths[path] ??= {};
      paths[path][def.method] = operation(module, def);
    }
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'HTQLLH School API',
      version,
      description:
        'API quản lý trường học. Response thành công: `{ success: true, data, meta? }`; lỗi: `{ success: false, error: { code, message, details? }, requestId }`.',
    },
    servers: [{ url: '/' }],
    security: [{ bearerAuth: [] }],
    components: COMPONENTS,
    tags: modules.map((module) => ({ name: module.tag })),
    paths,
  };
}

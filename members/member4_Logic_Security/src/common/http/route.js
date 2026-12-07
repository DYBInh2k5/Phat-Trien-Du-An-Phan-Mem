import express, { Router } from 'express';
import { can } from '../middleware/can.js';
import { validate } from '../middleware/validate.js';

/**
 * Khai báo route MỘT lần, dùng cho cả Express lẫn OpenAPI/Postman (docs luôn khớp code).
 * @typedef {object} RouteDef
 * @property {'get'|'post'|'put'|'patch'|'delete'} method
 * @property {string} path               đường dẫn tương đối với module, vd '/:id'
 * @property {string} summary
 * @property {string} [description]
 * @property {boolean} [auth=true]       false = public
 * @property {string} [permission]       tầng 1 RBAC (xem permissions.js)
 * @property {{ params?: import('zod').ZodType, query?: import('zod').ZodType, body?: import('zod').ZodType }} [schemas]
 * @property {201} [status]              mặc định 200
 * @property {boolean} [list]            handler trả { items, meta } => response có meta phân trang
 * @property {boolean} [form]           nhận thêm body application/x-www-form-urlencoded (vd pusher-js)
 * @property {boolean} [raw]            trả nguyên kết quả handler, KHÔNG bọc envelope (định dạng do bên thứ 3 quy định)
 * @property {number[]} [errors]         status lỗi riêng của route (ngoài bộ mặc định), vd [503]
 * @property {import('express').RequestHandler[]} [before]  middleware chạy TRƯỚC authenticate (rate limit theo IP...)
 * @property {{ limit: number, windowMs: number }} [rateLimit]  giới hạn theo người dùng (sau authenticate)
 * @property {(req: import('express').Request) => Promise<unknown> | unknown} handler
 */

/**
 * @param {{ prefix: string, tag: string, routes: RouteDef[] }} module
 * @param {{ authenticate: import('express').RequestHandler,
 *           routeLimiter?: (name: string, opts: { limit: number, windowMs: number }) => import('express').RequestHandler }} deps
 */
export function buildRouter(module, { authenticate, routeLimiter }) {
  const router = Router();
  for (const def of module.routes) {
    const chain = [...(def.before ?? [])];
    if (def.form) {
      chain.push(express.urlencoded({ extended: false, limit: '10kb' }));
    }
    if (def.auth !== false) {
      chain.push(authenticate);
    }
    if (def.rateLimit && routeLimiter) {
      chain.push(routeLimiter(`${def.method}:${module.prefix}${def.path}`, def.rateLimit));
    }
    if (def.permission) {
      chain.push(can(def.permission));
    }
    if (def.schemas) {
      chain.push(validate(def.schemas));
    }
    chain.push(async (req, res) => {
      const result = await def.handler(req);
      const status = def.status ?? 200;
      if (def.raw) {
        return res.status(status).json(result);
      }
      if (def.list) {
        return res.status(status).json({ success: true, data: result.items, meta: result.meta });
      }
      return res.status(status).json({ success: true, data: result ?? null });
    });
    router[def.method](def.path, ...chain);
  }
  return router;
}

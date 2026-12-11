import { z } from 'zod';

export const MAX_LIMIT = 100;

/** Spread vào query schema của mọi endpoint list. */
export const paginationShape = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(20),
};

export function toOffset({ page, limit }) {
  return (page - 1) * limit;
}

export function buildMeta({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

/** Parse "field" / "-field" theo whitelist => { column, direction } (không bao giờ nối chuỗi người dùng vào SQL). */
export function sortSchema(allowed, defaultSort) {
  return z
    .string()
    .default(defaultSort)
    .refine((value) => allowed.includes(value.replace(/^-/, '')), {
      message: `sort phải thuộc: ${allowed.join(', ')}`,
    });
}

export function parseSort(sort, columnMap) {
  const descending = sort.startsWith('-');
  const key = sort.replace(/^-/, '');
  return { column: columnMap[key], direction: descending ? 'DESC' : 'ASC' };
}

/**
 * Chạy truy vấn danh sách có phân trang: 1 câu lấy trang + 1 câu đếm trên CÙNG câu lọc
 * (total đúng cả khi trang vượt quá cuối). `sql` là SELECT đã có WHERE, chưa ORDER/LIMIT.
 * @param {{ query: Function }} db  pool hoặc client
 * @param {{ sql: string, params: unknown[], orderBy: string, limit: number, offset: number }} options
 * @returns {Promise<{ rows: any[], total: number }>}
 */
export async function pagedQuery(db, { sql, params, orderBy, limit, offset }) {
  const n = params.length;
  const [page, count] = await Promise.all([
    db.query(`${sql} ORDER BY ${orderBy} LIMIT $${n + 1} OFFSET $${n + 2}`, [
      ...params,
      limit,
      offset,
    ]),
    db.query(`SELECT count(*)::int AS total FROM (${sql}) AS filtered`, params),
  ]);
  return { rows: page.rows, total: count.rows[0].total };
}

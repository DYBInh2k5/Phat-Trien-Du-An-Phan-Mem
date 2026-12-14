/** Tầng truy cập PostgreSQL. Quản lý hồ kết nối, lược đồ khởi động và đơn vị giao dịch.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/config/db.js
 * Vai trò: Hồ Chứa Kết Nối Cơ Sở Dữ Liệu (Database Connection Pool & Schema DDL)
 * Kiến trúc: Clean Architecture - Tầng Hạ Tầng Cơ Sở Dữ Liệu (Database Infrastructure)
 * Hệ quản trị CSDL: PostgreSQL 15 (Docker Container trên cổng 5434)
 * Mô tả:
 *   - Khởi tạo hồ chứa kết nối pg.Pool với dung lượng tối đa 10 kết nối đồng thời.
 *   - Định nghĩa hàm query tổng quát hỗ trợ câu truy vấn tham số hóa ($1, $2) chống SQL Injection.
 *   - Tích hợp cơ chế kiên cường dự phòng (Graceful Memory Fallback): nếu CSDL Docker chưa bật,
 *     hệ thống tự động sử dụng kho dữ liệu bộ nhớ tạm thời mà không bị sập.
 *   - Khởi tạo tự động 8 bảng dữ liệu quan hệ chuẩn 3NF (DDL Schema Initialization).
 * ==============================================================================
 */

import { readFile } from 'node:fs/promises';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

/**
 * Hồ chứa kết nối cơ sở dữ liệu PostgreSQL (Connection Pool).
 * Sử dụng hồ chứa giúp tái sử dụng các kết nối TCP đã mở, loại bỏ chi phí
 * thiết lập kết nối tốn kém trong mỗi yêu cầu HTTP.
 */
export const pool = new Pool(
  process.env.DATABASE_URL
    ? {
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000
    }
    : {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5434', 10),
      database: process.env.DB_NAME || 'school_management',
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 2000
    }
);

/**
 * query() - Strict: throws nếu có lỗi DB. Dùng cho authentication (UserRepository).
 * @async
 * @param {string} text - Câu lệnh SQL (ví dụ: 'SELECT * FROM students WHERE id = $1')
 * @param {Array<any>} [params=[]] - Mảng giá trị tham số tương ứng với $1, $2, ...
 * @returns {Promise<import('pg').QueryResult>} Kết quả trả về từ PostgreSQL
 */
export async function query(text, params = []) {
  const res = await pool.query(text, params);
  return res;
}

/**
 * querySafe() - Soft: trả null nếu DB lỗi. Dùng cho các repository có in-memory fallback.
 */
export async function querySafe(text, params = []) {
  try {
    const res = await pool.query(text, params);
    return res;
  } catch (err) {
    // Khi CSDL chưa bật hoặc mất kết nối, ghi cảnh báo và trả về null
    // để tầng Repository kích hoạt kho nhớ dự phòng (in-memory fallback).
    // QUAN TRỌNG: phải trả null, KHÔNG trả { rows: [] } — vì các Repository
    // dùng mẫu `if (res && res.rows) return res.rows; return <fallback>;`,
    // object {rows:[]} là truthy nên sẽ bỏ qua fallback và trả dữ liệu rỗng.
    console.warn(`[DB WARN] PostgreSQL query failed ("${text.substring(0, 80).replace(/\n/g, ' ')}..."): ${err.message}. Using fallback memory store.`);
    return null;
  }
}

const schemaFiles = [
  new URL('../../../../../database/schema.sql', import.meta.url),
  new URL('../../database/schema.sql', import.meta.url),
];

/**
 * Đọc phần lược đồ vận hành từ mã nguồn hoặc bản đóng gói Docker.
 * @returns {Promise<string>} SQL của schema public dùng bởi máy chủ.
 * @throws {Error} Khi thiếu tệp schema, thiếu mốc phân đoạn hoặc không đọc được SQL.
 */
async function readPublicSchema() {
  for (const file of schemaFiles) {
    let schema;
    try {
      schema = await readFile(file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }

    // Máy chủ giữ cơ chế seed riêng. Chỉ dùng DDL, nâng cấp dữ liệu và danh mục kỳ học.
    const section = /-- BEGIN PUBLIC BOOTSTRAP\r?\n([\s\S]*?)-- END PUBLIC BOOTSTRAP/.exec(schema);
    const demoData = /-- BEGIN PUBLIC DEMO DATA\r?\n[\s\S]*?-- END PUBLIC DEMO DATA/;
    if (!section || !demoData.test(section[1])) {
      throw new Error('Thiếu mốc phân đoạn khởi tạo PostgreSQL trong database/schema.sql.');
    }
    return section[1].replace(demoData, '');
  }
  throw new Error('Không tìm thấy database/schema.sql trong mã nguồn hoặc bản đóng gói.');
}

/**
 * Nâng cấp schema public theo tệp chuẩn khi máy chủ khởi động.
 * @returns {Promise<void>} Hoàn tất sau khi giao dịch lược đồ được xác nhận.
 * @throws {Error} Khi không thể đọc hoặc áp dụng lược đồ.
 */
export async function initDatabaseSchema() {
  const schema = await readPublicSchema();
  await withTransaction(async (client) => {
    await client.query('SET LOCAL search_path TO public');
    // Các tiến trình dùng chung CSDL lần lượt nâng cấp, khóa tự nhả cuối giao dịch.
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [7281, 1]);
    await client.query(schema);
  });
  console.log('[DB INIT] PostgreSQL public schema initialized.');
}

/**
 * Chạy một đơn vị công việc trên cùng kết nối PostgreSQL và rollback khi có lỗi.
 * @param {Function} callback - Thao tác nhận client đang ở trong giao dịch.
 * @returns {Promise<*>} Kết quả sau khi giao dịch được xác nhận.
 * @throws {Error} Khi thao tác hoặc giao dịch PostgreSQL gặp lỗi.
 */
export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

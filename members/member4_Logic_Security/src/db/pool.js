import pg from 'pg';

// numeric (OID 1700) -> number. Điểm/tiền trong schema đều nằm trong phạm vi an toàn của double.
pg.types.setTypeParser(1700, (value) => (value === null ? null : Number(value)));
// date (OID 1082) -> giữ 'YYYY-MM-DD', tránh lệch múi giờ khi đổi sang Date.
pg.types.setTypeParser(1082, (value) => value);

/**
 * Pool cho Neon (serverless). Dùng connection string POOLED; Neon tự scale-to-zero nên
 * timeout kết nối để rộng hơn mặc định cho lần "đánh thức" compute.
 * @param {{ databaseUrl: string, max?: number }} options
 */
export function createPool({ databaseUrl, max = 10 }) {
  return new pg.Pool({
    connectionString: databaseUrl,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
}

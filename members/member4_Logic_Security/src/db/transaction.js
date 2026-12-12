/**
 * Chạy fn trong một transaction; ném lỗi => ROLLBACK.
 * Nếu có actor, truyền ngữ cảnh cho trigger qua set_config(..., true) — biến LOCAL của transaction,
 * an toàn với PgBouncer transaction mode của Neon (không dùng SET phiên).
 * @template T
 * @param {import('pg').Pool} pool
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn
 * @param {{ actorId?: string, impersonatedBy?: string | null, reason?: string | null, requestId?: string | null }} [context]
 * @returns {Promise<T>}
 */
export async function withTransaction(pool, fn, context) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (context) {
      await client.query(
        `SELECT set_config('app.actor_user_id', $1, true),
                set_config('app.impersonated_by', $2, true),
                set_config('app.change_reason', $3, true),
                set_config('app.request_id', $4, true)`,
        [
          context.actorId ?? '',
          context.impersonatedBy ?? '',
          context.reason ?? '',
          context.requestId ?? '',
        ],
      );
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Ngữ cảnh transaction lấy từ actor của request. */
export const actorContext = (actor, reason = null) => ({
  actorId: actor.id,
  impersonatedBy: actor.impersonatedBy ?? null,
  reason,
  requestId: actor.requestId ?? null,
});

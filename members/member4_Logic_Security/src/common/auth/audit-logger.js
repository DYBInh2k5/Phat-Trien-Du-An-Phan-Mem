/**
 * Ghi nhật ký kiểm toán vào bảng audit_logs (append-only, DB chặn UPDATE/DELETE/TRUNCATE).
 * Truyền client khi đang trong transaction để audit commit/rollback cùng nghiệp vụ.
 * Sự kiện bảo mật ngoài transaction (login...) ghi best-effort: lỗi ghi audit không làm hỏng request.
 */
export function createAuditLogger({ pool, logger }) {
  async function insert(executor, actor, action, detail) {
    await executor.query(
      `INSERT INTO audit_logs (actor_user_id, impersonated_by_user_id, action, entity_table, entity_id,
                               before_data, after_data, reason, request_id, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        actor?.id ?? null,
        actor?.id ? (actor.impersonatedBy ?? null) : null,
        action,
        detail.entity ?? null,
        detail.entityId ?? null,
        detail.before ?? null,
        detail.after ?? null,
        detail.reason ?? null,
        detail.requestId ?? actor?.requestId ?? null,
        detail.ip ?? null,
        detail.userAgent ?? null,
      ],
    );
  }

  return {
    /**
     * @param {{ id?: string | null, impersonatedBy?: string | null, requestId?: string } | null} actor
     * @param {string} action vd GRADEBOOK_CREATE
     * @param {{ entity?: string, entityId?: string | null, before?: object, after?: object, reason?: string, ip?: string, userAgent?: string, requestId?: string }} detail
     * @param {import('pg').PoolClient} [client]
     */
    async record(actor, action, detail = {}, client) {
      if (client) {
        await insert(client, actor, action, detail);
        return;
      }
      try {
        await insert(pool, actor, action, detail);
      } catch (err) {
        logger.error({ err, action }, 'ghi audit_logs thất bại');
      }
    },
  };
}

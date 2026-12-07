/** Liên kết tài khoản bên ngoài (Google) <-> tài khoản hệ thống. */
export function createIdentitiesRepository(pool) {
  const exec = (client) => client ?? pool;
  const toIdentity = (r) =>
    r && {
      id: r.id,
      userId: r.user_id,
      provider: r.provider,
      email: r.email,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at,
    };

  return {
    async findBySubject(provider, subject, client) {
      const { rows } = await exec(client).query(
        'SELECT * FROM user_identities WHERE provider = $1 AND subject = $2',
        [provider, subject],
      );
      return toIdentity(rows[0]);
    },
    async listForUser(userId, client) {
      const { rows } = await exec(client).query(
        'SELECT * FROM user_identities WHERE user_id = $1 ORDER BY provider',
        [userId],
      );
      return rows.map(toIdentity);
    },
    async findForUser(userId, provider, client) {
      const { rows } = await exec(client).query(
        'SELECT * FROM user_identities WHERE user_id = $1 AND provider = $2',
        [userId, provider],
      );
      return toIdentity(rows[0]);
    },
    /** @returns {Promise<object|null>} null nếu vi phạm unique (đã liên kết) */
    async insert({ userId, provider, subject, email }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO user_identities (user_id, provider, subject, email) VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING RETURNING *`,
        [userId, provider, subject, email],
      );
      return toIdentity(rows[0]) ?? null;
    },
    async remove(userId, provider, client) {
      const { rowCount } = await exec(client).query(
        'DELETE FROM user_identities WHERE user_id = $1 AND provider = $2',
        [userId, provider],
      );
      return rowCount > 0;
    },
    async touch(id, email, client) {
      await exec(client).query(
        'UPDATE user_identities SET last_used_at = now(), email = $2 WHERE id = $1',
        [id, email],
      );
    },
  };
}

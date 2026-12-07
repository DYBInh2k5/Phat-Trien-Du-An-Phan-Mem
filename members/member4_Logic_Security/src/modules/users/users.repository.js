import { parseSort } from '../../common/http/pagination.js';

const SELECT_USER = `
  SELECT u.id, u.username, u.password_hash, u.full_name, u.email, u.phone, u.avatar_url, u.status,
         u.has_password, u.last_login_at, u.created_at, u.updated_at,
         coalesce(array_agg(ur.role ORDER BY ur.role) FILTER (WHERE ur.role IS NOT NULL), '{}') AS roles,
         s.student_code
  FROM users u
  LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.deleted_at IS NULL
  LEFT JOIN students s ON s.user_id = u.id AND s.deleted_at IS NULL`;

const GROUP = 'GROUP BY u.id, s.student_code';

const toUser = (row) =>
  row && {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    avatarUrl: row.avatar_url,
    status: row.status,
    // false = tài khoản tạo từ Google, chỉ đăng nhập được bằng Google
    hasPassword: row.has_password ?? true,
    roles: row.roles,
    studentCode: row.student_code ?? null,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

/** Không bao giờ trả passwordHash ra ngoài. */
export const toPublicUser = ({ passwordHash: _omit, ...user }) => user;

const SORT_COLUMNS = {
  username: 'u.username',
  fullName: 'u.full_name COLLATE "vi-x-icu"', // thứ tự chữ cái tiếng Việt (Đ sau D)
  createdAt: 'u.created_at',
};
const escapeLike = (value) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

export function createUsersRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    async findById(id, client) {
      const { rows } = await exec(client).query(
        `${SELECT_USER} WHERE u.id = $1 AND u.deleted_at IS NULL ${GROUP}`,
        [id],
      );
      return toUser(rows[0]);
    },

    /** Có tài khoản (chưa xóa) dùng email này không — khớp unique index lower(email). */
    async emailInUse(email, client) {
      const { rows } = await exec(client).query(
        'SELECT 1 FROM users WHERE lower(email) = lower($1) AND deleted_at IS NULL LIMIT 1',
        [email],
      );
      return rows.length > 0;
    },

    /** Không phân biệt hoa/thường (khớp unique index lower(username)). */
    async findByUsername(username, client) {
      const { rows } = await exec(client).query(
        `${SELECT_USER} WHERE lower(u.username) = lower($1) AND u.deleted_at IS NULL ${GROUP}`,
        [username],
      );
      return toUser(rows[0]);
    },

    async findFirstByRole(role, client) {
      const { rows } = await exec(client).query(
        `${SELECT_USER}
         WHERE u.deleted_at IS NULL AND u.status = 'ACTIVE'
           AND EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = $1 AND r.deleted_at IS NULL)
         ${GROUP} ORDER BY u.created_at, u.id LIMIT 1`,
        [role],
      );
      return toUser(rows[0]);
    },

    async create({ username, passwordHash, fullName, email, phone, hasPassword = true }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO users (username, password_hash, full_name, email, phone, has_password)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [username, passwordHash, fullName, email ?? null, phone ?? null, hasPassword],
      );
      return rows[0].id;
    },

    async grantRole(userId, role, grantedBy, client) {
      await exec(client).query(
        `INSERT INTO user_roles (user_id, role, granted_by) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, role) WHERE deleted_at IS NULL DO NOTHING`,
        [userId, role, grantedBy ?? null],
      );
    },

    async revokeRole(userId, role, client) {
      const { rowCount } = await exec(client).query(
        `UPDATE user_roles SET deleted_at = now()
         WHERE user_id = $1 AND role = $2 AND deleted_at IS NULL`,
        [userId, role],
      );
      return rowCount === 1;
    },

    async updatePassword(id, passwordHash, client) {
      await exec(client).query(
        'UPDATE users SET password_hash = $2, has_password = true WHERE id = $1',
        [id, passwordHash],
      );
    },

    /** Chỉ cập nhật field được gửi (undefined = giữ nguyên, null = xóa giá trị). */
    async updateProfile(id, patch, client) {
      const columns = {
        fullName: 'full_name',
        email: 'email',
        phone: 'phone',
        avatarUrl: 'avatar_url',
      };
      const sets = [];
      const values = [id];
      for (const [key, column] of Object.entries(columns)) {
        if (patch[key] !== undefined) {
          values.push(patch[key]);
          sets.push(`${column} = $${values.length}`);
        }
      }
      await exec(client).query(`UPDATE users SET ${sets.join(', ')} WHERE id = $1`, values);
    },

    async touchLastLogin(id, client) {
      await exec(client).query('UPDATE users SET last_login_at = now() WHERE id = $1', [id]);
    },

    async softDelete(id, client) {
      await exec(client).query(
        `UPDATE users SET deleted_at = now(), status = 'DISABLED' WHERE id = $1 AND deleted_at IS NULL`,
        [id],
      );
      await exec(client).query(
        'UPDATE user_roles SET deleted_at = now() WHERE user_id = $1 AND deleted_at IS NULL',
        [id],
      );
    },

    async list({ role, q, sort, limit, offset }, client) {
      const { column, direction } = parseSort(sort, SORT_COLUMNS);
      const { rows } = await exec(client).query(
        `${SELECT_USER}
         WHERE u.deleted_at IS NULL
           AND ($1::text IS NULL OR EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = $1 AND r.deleted_at IS NULL))
           AND ($2::text IS NULL OR u.username ILIKE $2 ESCAPE '\\' OR u.full_name COLLATE "und-x-icu" ILIKE $2 ESCAPE '\\')
         ${GROUP}
         ORDER BY ${column} ${direction}, u.id
         LIMIT $3 OFFSET $4`,
        [role ?? null, q ? `%${escapeLike(q)}%` : null, limit, offset],
      );
      const { rows: count } = await exec(client).query(
        `SELECT count(*)::int AS total FROM users u
         WHERE u.deleted_at IS NULL
           AND ($1::text IS NULL OR EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = $1 AND r.deleted_at IS NULL))
           AND ($2::text IS NULL OR u.username ILIKE $2 ESCAPE '\\' OR u.full_name COLLATE "und-x-icu" ILIKE $2 ESCAPE '\\')`,
        [role ?? null, q ? `%${escapeLike(q)}%` : null],
      );
      return { items: rows.map(toUser), total: count[0].total };
    },

    // --- Liên kết hồ sơ (students / guardians / teachers) ---

    async findStudentForRegistration(studentCode, client) {
      const { rows } = await exec(client).query(
        `SELECT id, student_code, full_name, date_of_birth, status, user_id
         FROM students WHERE student_code = $1 AND deleted_at IS NULL`,
        [studentCode],
      );
      return rows[0] ?? null;
    },

    async findGuardianOfStudentByPhone(studentId, phone, client) {
      const { rows } = await exec(client).query(
        `SELECT g.id, g.full_name, g.phone, g.email, g.user_id
         FROM guardians g
         JOIN student_guardians sg ON sg.guardian_id = g.id AND sg.deleted_at IS NULL
         WHERE sg.student_id = $1 AND g.phone = $2 AND g.deleted_at IS NULL
         LIMIT 1`,
        [studentId, phone],
      );
      return rows[0] ?? null;
    },

    async findGuardianById(id, client) {
      const { rows } = await exec(client).query(
        'SELECT id, full_name, phone, email, user_id FROM guardians WHERE id = $1 AND deleted_at IS NULL',
        [id],
      );
      return rows[0] ?? null;
    },

    async linkStudent(studentId, userId, client) {
      await exec(client).query('UPDATE students SET user_id = $2 WHERE id = $1', [
        studentId,
        userId,
      ]);
    },

    async linkGuardian(guardianId, userId, client) {
      await exec(client).query('UPDATE guardians SET user_id = $2 WHERE id = $1', [
        guardianId,
        userId,
      ]);
    },

    async createTeacher({ userId, staffCode, specializationSubjectId }, client) {
      await exec(client).query(
        'INSERT INTO teachers (user_id, staff_code, specialization_subject_id) VALUES ($1, $2, $3)',
        [userId, staffCode, specializationSubjectId ?? null],
      );
    },
  };
}

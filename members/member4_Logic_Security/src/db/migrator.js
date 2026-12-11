import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Tên file: <version>_<mô_tả>.sql, version = YYYYMMDDHHmmss (tránh trùng giữa các thành viên). */
const FILE_PATTERN = /^(\d{14})_([a-z0-9_]+)\.sql$/;
/** Khóa advisory: 2 tiến trình migrate cùng lúc thì một bên phải chờ. */
const LOCK_KEY = 72_026_120_6;

export const MIGRATIONS_TABLE = 'schema_migrations';

const checksumOf = (sql) => createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');

/** Đọc + sắp xếp migration trong thư mục. File sai tên => lỗi ngay (không bỏ qua âm thầm). */
export async function loadMigrations(dir) {
  const files = (await readdir(dir)).filter((file) => file.endsWith('.sql')).sort();
  const migrations = [];
  for (const file of files) {
    const match = FILE_PATTERN.exec(file);
    if (!match) {
      throw new Error(`Tên migration không hợp lệ: ${file} (cần dạng YYYYMMDDHHmmss_mo_ta.sql)`);
    }
    const sql = await readFile(join(dir, file), 'utf8');
    migrations.push({ version: match[1], name: match[2], file, sql, checksum: checksumOf(sql) });
  }
  const versions = new Set(migrations.map((m) => m.version));
  if (versions.size !== migrations.length) {
    throw new Error('Có 2 migration trùng version');
  }
  return migrations;
}

/** Tên file migration mới từ mô tả tự do. */
export function migrationFileName(description, now = new Date()) {
  const slug = description
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) {
    throw new Error('Cần mô tả cho migration, ví dụ: add_phone_to_teachers');
  }
  const stamp = now.toISOString().replace(/\D/g, '').slice(0, 14);
  return `${stamp}_${slug}.sql`;
}

/**
 * Chạy migration theo version, mỗi file một transaction (lỗi => rollback file đó, dừng lại).
 * Đã áp dụng mà nội dung file bị sửa => báo lỗi: muốn đổi schema thì tạo migration MỚI.
 * @param {{ client: import('pg').ClientBase, dir: string, log?: (msg: string) => void }} options
 */
export function createMigrator({ client, dir, log = () => {} }) {
  async function ensureTable() {
    await client.query(`
      CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
        version    text PRIMARY KEY,
        name       text NOT NULL,
        checksum   text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
  }

  async function applied() {
    const { rows } = await client.query(
      `SELECT version, name, checksum, applied_at FROM ${MIGRATIONS_TABLE} ORDER BY version`,
    );
    return new Map(rows.map((row) => [row.version, row]));
  }

  async function status() {
    await ensureTable();
    const [migrations, done] = await Promise.all([loadMigrations(dir), applied()]);
    const known = new Set(migrations.map((m) => m.version));
    const items = migrations.map((m) => {
      const row = done.get(m.version);
      return {
        version: m.version,
        name: m.name,
        state: !row ? 'pending' : row.checksum === m.checksum ? 'applied' : 'changed',
        appliedAt: row?.applied_at ?? null,
      };
    });
    for (const [version, row] of done) {
      if (!known.has(version)) {
        items.push({ version, name: row.name, state: 'missing', appliedAt: row.applied_at });
      }
    }
    return items.sort((a, b) => a.version.localeCompare(b.version));
  }

  async function up() {
    await ensureTable();
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    try {
      const [migrations, done] = await Promise.all([loadMigrations(dir), applied()]);
      const changed = migrations.filter(
        (m) => done.has(m.version) && done.get(m.version).checksum !== m.checksum,
      );
      if (changed.length > 0) {
        throw new Error(
          `Migration đã áp dụng nhưng file bị sửa: ${changed.map((m) => m.file).join(', ')}. ` +
            'Không sửa migration cũ — hãy tạo migration mới.',
        );
      }
      const pending = migrations.filter((m) => !done.has(m.version));
      for (const migration of pending) {
        log(`→ ${migration.file}`);
        await client.query('BEGIN');
        try {
          await client.query(migration.sql);
          await client.query(
            `INSERT INTO ${MIGRATIONS_TABLE} (version, name, checksum) VALUES ($1, $2, $3)`,
            [migration.version, migration.name, migration.checksum],
          );
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          error.message = `${migration.file}: ${error.message}`;
          throw error;
        }
      }
      return pending.map((m) => m.file);
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]);
    }
  }

  return { status, up };
}

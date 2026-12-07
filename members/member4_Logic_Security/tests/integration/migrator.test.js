import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMigrator, loadMigrations, migrationFileName } from '../../src/db/migrator.js';
import { databaseUrl, MIGRATIONS_DIR } from '../helpers/global-setup.js';
import { hasDatabase, TEST_DATABASE_URL } from '../helpers/harness.js';

describe('migrationFileName / loadMigrations', () => {
  it('đặt tên theo thời gian + bỏ dấu tiếng Việt', () => {
    const now = new Date('2026-12-06T08:09:10Z');
    expect(migrationFileName('Thêm cột điện thoại', now)).toBe(
      '20261206080910_them_cot_dien_thoai.sql',
    );
    expect(() => migrationFileName('  ')).toThrow(/mô tả/);
  });

  it('migration thật của repo đúng quy ước tên', async () => {
    const migrations = await loadMigrations(MIGRATIONS_DIR);
    expect(migrations[0]).toMatchObject({ version: '20261206000000', name: 'init_schema_v2' });
  });

  it('file sai tên hoặc trùng version => lỗi', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mig-'));
    await writeFile(join(dir, 'bad.sql'), 'SELECT 1;');
    await expect(loadMigrations(dir)).rejects.toThrow(/không hợp lệ/);
    await rm(join(dir, 'bad.sql'));
    await writeFile(join(dir, '20260101000000_a.sql'), 'SELECT 1;');
    await writeFile(join(dir, '20260101000000_b.sql'), 'SELECT 1;');
    await expect(loadMigrations(dir)).rejects.toThrow(/trùng version/);
    await rm(dir, { recursive: true });
  });
});

describe.skipIf(!hasDatabase)('Migrator trên Postgres', () => {
  const name = `htqllh_m_${randomBytes(4).toString('hex')}`;
  let client;
  let dir;

  beforeAll(async () => {
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    client = new pg.Client({ connectionString: databaseUrl(TEST_DATABASE_URL, name) });
    await client.connect();
    dir = await mkdtemp(join(tmpdir(), 'mig-'));
  });

  afterAll(async () => {
    await client?.end();
    await rm(dir, { recursive: true, force: true });
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.end();
  });

  it('áp theo thứ tự, chạy lại không làm gì, có trạng thái', async () => {
    await writeFile(join(dir, '20260101000000_create_a.sql'), 'CREATE TABLE a (id int);');
    await writeFile(join(dir, '20260102000000_create_b.sql'), 'CREATE TABLE b (id int);');
    const logs = [];
    const migrator = createMigrator({ client, dir, log: (msg) => logs.push(msg) });
    expect((await migrator.status()).map((item) => item.state)).toEqual(['pending', 'pending']);
    expect(await migrator.up()).toEqual([
      '20260101000000_create_a.sql',
      '20260102000000_create_b.sql',
    ]);
    expect(logs).toHaveLength(2);
    expect(await migrator.up()).toEqual([]);
    expect((await migrator.status()).every((item) => item.state === 'applied')).toBe(true);
  });

  it('migration lỗi => rollback cả file, không ghi version', async () => {
    await writeFile(
      join(dir, '20260103000000_broken.sql'),
      'CREATE TABLE c (id int); SELECT * FROM khong_co_bang;',
    );
    const migrator = createMigrator({ client, dir });
    await expect(migrator.up()).rejects.toThrow(/20260103000000_broken\.sql/);
    const { rows } = await client.query("SELECT to_regclass('c') AS t");
    expect(rows[0].t).toBeNull();
    expect((await migrator.status()).at(-1).state).toBe('pending');
    await rm(join(dir, '20260103000000_broken.sql'));
  });

  it('sửa migration đã chạy => từ chối; xóa file đã chạy => báo missing', async () => {
    await writeFile(join(dir, '20260101000000_create_a.sql'), 'CREATE TABLE a (id bigint);');
    const migrator = createMigrator({ client, dir });
    expect((await migrator.status())[0].state).toBe('changed');
    await expect(migrator.up()).rejects.toThrow(/bị sửa/);
    await rm(join(dir, '20260101000000_create_a.sql'));
    expect((await migrator.status())[0].state).toBe('missing');
  });
});

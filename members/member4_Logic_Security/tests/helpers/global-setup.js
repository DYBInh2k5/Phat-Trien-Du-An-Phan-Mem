// Chạy MỘT lần trước mọi test: dựng database template bằng chính migrator (db/migrations).
// Cần TEST_DATABASE_URL trỏ tới một Postgres có quyền CREATE DATABASE (local/docker, KHÔNG dùng DB thật).
// Thiếu biến này => integration test tự bỏ qua, unit test vẫn chạy.
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createMigrator } from '../../src/db/migrator.js';

export const TEMPLATE_DB = 'htqllh_test_template';
export const MIGRATIONS_DIR = fileURLToPath(new URL('../../db/migrations/', import.meta.url));

export function databaseUrl(base, name) {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
}

export default async function setup() {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) {
    return;
  }
  const admin = new pg.Client({ connectionString: base });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${TEMPLATE_DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${TEMPLATE_DB}`);
  } finally {
    await admin.end();
  }
  const template = new pg.Client({ connectionString: databaseUrl(base, TEMPLATE_DB) });
  await template.connect();
  try {
    await createMigrator({ client: template, dir: MIGRATIONS_DIR }).up();
  } finally {
    await template.end();
  }
}

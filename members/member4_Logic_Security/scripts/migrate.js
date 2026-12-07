// Migration theo version (bảng schema_migrations). Neon: chạy qua DIRECT_DATABASE_URL.
//   npm run db:migrate                      áp các migration chưa chạy
//   npm run db:migrate:status               xem trạng thái
//   npm run db:migrate:create -- add_x_to_y tạo file migration mới trong db/migrations
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createMigrator, migrationFileName } from '../src/db/migrator.js';

const dir = fileURLToPath(new URL('../db/migrations/', import.meta.url));
const [command = 'up', ...args] = process.argv.slice(2);

if (command === 'create') {
  const file = migrationFileName(args.join(' '));
  await writeFile(
    new URL(file, new URL('../db/migrations/', import.meta.url)),
    `-- ${file}\n-- Migrator tự bọc file trong transaction: KHÔNG viết BEGIN/COMMIT.\n-- Đã chạy trên môi trường chung thì KHÔNG sửa file này nữa, hãy tạo migration mới.\n\n`,
    { flag: 'wx' },
  );
  console.log(`Đã tạo db/migrations/${file}`);
  process.exit(0);
}

const databaseUrl = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Thiếu DIRECT_DATABASE_URL hoặc DATABASE_URL');
  process.exit(1);
}
if (!process.env.DIRECT_DATABASE_URL && /-pooler\./.test(databaseUrl)) {
  console.warn('Cảnh báo: đang chạy DDL qua pooled connection. Nên đặt DIRECT_DATABASE_URL.');
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
const migrator = createMigrator({ client, dir, log: (msg) => console.log(msg) });
try {
  if (command === 'status') {
    for (const item of await migrator.status()) {
      const when = item.appliedAt ? new Date(item.appliedAt).toISOString() : '';
      console.log(`${item.state.padEnd(8)} ${item.version}_${item.name} ${when}`);
    }
  } else if (command === 'up') {
    const applied = await migrator.up();
    console.log(
      applied.length > 0 ? `Đã áp dụng ${applied.length} migration` : 'Database đã mới nhất',
    );
  } else {
    console.error(`Lệnh không hỗ trợ: ${command} (up | status | create <tên>)`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}

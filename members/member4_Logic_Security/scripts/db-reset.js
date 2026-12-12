// XÓA SẠCH schema public rồi tạo lại rỗng (chỉ dùng cho DB dev/demo). Sau đó: npm run db:setup
//   npm run db:reset -- --yes
// Chặn khi NODE_ENV=production hoặc thiếu --yes. Audit log cũng bị xóa theo => KHÔNG dùng với dữ liệu thật.
import pg from 'pg';

const databaseUrl = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Thiếu DIRECT_DATABASE_URL hoặc DATABASE_URL');
  process.exit(1);
}
if (process.env.NODE_ENV === 'production') {
  console.error('Không reset database khi NODE_ENV=production.');
  process.exit(1);
}
const { hostname, pathname } = new URL(databaseUrl);
if (!process.argv.includes('--yes')) {
  console.error(
    `Lệnh này XÓA TOÀN BỘ dữ liệu của database ${pathname.slice(1)} @ ${hostname}.\n` +
      'Chạy lại với --yes nếu chắc chắn:  npm run db:reset -- --yes',
  );
  process.exit(1);
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query('DROP SCHEMA public CASCADE');
  await client.query('CREATE SCHEMA public');
  console.log(`Đã reset ${pathname.slice(1)} @ ${hostname}. Tiếp theo: npm run db:setup`);
} finally {
  await client.end();
}

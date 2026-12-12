// Trang thử "Đăng nhập bằng Google" cho dev. Chạy: npm run google:test  => http://localhost:5173
// Đọc GOOGLE_CLIENT_ID từ .env và chèn vào trang (Client ID không phải bí mật, nhưng không ghi cứng vào file).
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const PORT = Number(process.env.GOOGLE_TEST_PORT ?? 5173);
// Không dùng PORT: trình chạy preview đặt PORT = cổng của chính trang này
const API_BASE = process.env.GOOGLE_TEST_API ?? 'http://localhost:3999/api/v1';
const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? '';
const page = await readFile(new URL('./index.html', import.meta.url), 'utf8');

createServer((req, res) => {
  if (req.method !== 'GET' || !['/', '/index.html'].includes(req.url.split('?')[0])) {
    res.writeHead(404).end('Not found');
    return;
  }
  const config = JSON.stringify({ clientId, apiBase: API_BASE }).replaceAll('<', '\\u003c');
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    // Google Identity Services cần referrer để kiểm tra origin trên localhost
    'referrer-policy': 'no-referrer-when-downgrade',
  });
  res.end(page.replace('/*__CONFIG__*/null', config));
}).listen(PORT, 'localhost', () => {
  console.log(
    `Trang thử Google: http://localhost:${PORT}  (API: ${API_BASE}, Client ID: ${clientId ? 'có' : 'THIẾU'})`,
  );
});

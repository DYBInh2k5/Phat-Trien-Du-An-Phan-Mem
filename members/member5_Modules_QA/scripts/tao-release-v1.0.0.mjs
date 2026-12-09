#!/usr/bin/env node
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/scripts/tao-release-v1.0.0.mjs
 * Vai trò: Tự động hoá tạo Release Tag v1.0.0 (KAN-156 / PBI-39)
 * Kiến trúc: Tầng DevOps / QA Automation — phần việc của Member 5
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead)
 * Ngày tạo: 08/12/2026
 * Jira: KAN-156 (PBI-39) — Thiết lập CI/CD GitHub Actions & Gắn Release Tag v1.0.0
 *
 * Mô tả:
 *   KAN-156 gồm 2 phần:
 *     (a) Tạo .github/workflows/ci.yml  → đã xong, CI đã chạy 205+ lần
 *     (b) Gắn Release Tag v1.0.0        → script này thực hiện
 *
 *   Script dùng GitHub REST API (không cần git binary) để:
 *     1. Đọc HEAD hiện tại của nhánh main
 *     2. Tạo annotated tag v1.0.0 trỏ vào commit đó
 *     3. Tạo GitHub Release kèm release note tiếng Việt
 *
 *   IDEMPOTENT: tag đã tồn tại thì bỏ qua, không lỗi.
 *
 * Cách dùng:
 *   # Xem trước (không gửi gì lên GitHub)
 *   node members/member5_Modules_QA/scripts/tao-release-v1.0.0.mjs
 *
 *   # Thực thi thật
 *   GITHUB_TOKEN=<token> node members/member5_Modules_QA/scripts/tao-release-v1.0.0.mjs --apply
 *
 * Token cần quyền: `repo` (hoặc `contents: write` nếu là fine-grained PAT).
 * ==============================================================================
 */

import process from 'node:process';

const OWNER = 'DYBInh2k5';
const REPO = 'Phat-Trien-Du-An-Phan-Mem';
const TAG = 'v1.0.0';
const API = 'https://api.github.com';

/**
 * Token GitHub lấy từ biến môi trường `GITHUB_TOKEN`.
 * Không hardcode token trong mã nguồn (quy tắc bảo mật).
 */
const TOKEN = process.env.GITHUB_TOKEN || '';
const APPLY = process.argv.includes('--apply');

/**
 * Gọi GitHub REST API.
 * @param {string} method Phương thức HTTP (GET/POST).
 * @param {string} path Đường dẫn API, ví dụ `/repos/owner/repo/branches/main`.
 * @param {Object} [payload] Body JSON nếu có.
 * @returns {Promise<{ok: boolean, data?: Object, code?: number, body?: string}>}
 */
async function callApi(method, path, payload) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'htqllh-member5-release-script',
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    /* response không phải JSON */
  }
  if (!res.ok) return { ok: false, code: res.status, body: text.slice(0, 500) };
  return { ok: true, data };
}

/**
 * Soạn nội dung release note tiếng Việt cho bản v1.0.0.
 * @param {string} commitMsg Tiêu đề commit được gắn tag.
 * @returns {string} Markdown của release.
 */
function buildReleaseBody(commitMsg) {
  return [
    '## HTQLLH v1.0.0 — Bản phát hành nghiệm thu',
    '',
    'Phiên bản chính thức đầu tiên của **Hệ thống Quản lý Lớp học & Học vụ THPT (HTQLLH)**,',
    'đánh dấu mốc hoàn thành đồ án môn SW320DV01 — Đại học Hoa Sen.',
    '',
    '### Phạm vi phát hành',
    '',
    '| Hạng mục | Nội dung |',
    '| :--- | :--- |',
    '| Kiến trúc | Clean Architecture (Backend) · React 18 + Vite (Frontend) · PostgreSQL |',
    '| Phân quyền | RBAC 5 vai trò: BGH · GVCN · GVBM · HS · PH |',
    '| Use Case | 43 Use Case theo chuẩn Cockburn/RUP |',
    '| Nghiệp vụ | Thông tư 22/2021/TT-BGDĐT, khoá sổ 2 cấp, audit trail bất biến |',
    '| Báo cáo | Export Engine: Excel (SheetJS), PDF (HTML/A4), VietQR, biên lai |',
    '',
    '### Kiểm thử tự động',
    '',
    '| Tầng | Số ca | Kết quả |',
    '| :--- | :---: | :---: |',
    '| Backend unit (Node test runner) | 103 | PASS |',
    '| QA Suite (member5) | 258 | 242 PASS · 16 SKIP |',
    '| E2E Playwright (Chrome) | 23 | PASS |',
    '| Truy xuất Use Case | 43 UC | 43 OK |',
    '',
    '### CI/CD',
    '',
    '- `.github/workflows/ci.yml` — 6 job: backend test · QA suite · Vitest+build · Playwright E2E · Docker build · summary gate',
    '- Kích hoạt trên `push` / `pull_request` vào nhánh `main`',
    '- CodeQL Security Scan chạy song song',
    '',
    '---',
    `*Tag gắn tại commit: \`${commitMsg}\`*`,
    '',
    '*Release tạo tự động theo KAN-156 / PBI-39 — Gắn Release Tag v1.0.0.*',
  ].join('\n');
}

async function main() {
  if (!TOKEN) {
    console.error('[RELEASE] Thiếu biến môi trường GITHUB_TOKEN.');
    console.error('          Ví dụ: GITHUB_TOKEN=ghp_xxx node .../tao-release-v1.0.0.mjs --apply');
    process.exit(1);
  }

  console.log('='.repeat(70));
  console.log('[RELEASE] KAN-156 / PBI-39 — Gắn Release Tag v1.0.0');
  console.log('='.repeat(70));

  // ── 1. HEAD của main ────────────────────────────────────────────────────
  const br = await callApi('GET', `/repos/${OWNER}/${REPO}/branches/main`);
  if (!br.ok) {
    console.error('[RELEASE] Không đọc được nhánh main:', br.code, br.body);
    process.exit(1);
  }
  const headSha = br.data.commit.sha;
  const commitMsg = br.data.commit.commit.message.split('\n')[0];
  console.log(`  main HEAD : ${headSha}`);
  console.log(`  commit    : ${commitMsg}`);

  // ── 2. Tag đã tồn tại? ─────────────────────────────────────────────────
  const existing = await callApi('GET', `/repos/${OWNER}/${REPO}/git/ref/tags/${TAG}`);
  if (existing.ok) {
    console.log(`\n  ✔ Tag ${TAG} ĐÃ TỒN TẠI → ${existing.data.object.sha.slice(0, 12)}`);
    console.log('  (idempotent — không tạo lại)');
    return;
  }
  console.log(`  Tag ${TAG} : chưa có, sẽ tạo`);

  if (!APPLY) {
    console.log('\n[DRY-RUN] Chưa gửi gì lên GitHub. Thêm --apply để thực thi.');
    return;
  }

  // ── 3. Tạo annotated tag ───────────────────────────────────────────────
  const tagObj = await callApi('POST', `/repos/${OWNER}/${REPO}/git/tags`, {
    tag: TAG,
    message: `HTQLLH v1.0.0 — Bản phát hành nghiệm thu (KAN-156 / PBI-39)\n\n${commitMsg}`,
    object: headSha,
    type: 'commit',
  });
  if (!tagObj.ok) {
    console.error('[RELEASE] Lỗi tạo tag object:', tagObj.code, tagObj.body);
    process.exit(1);
  }
  console.log(`  ✔ tag object : ${tagObj.data.sha.slice(0, 12)}`);

  const ref = await callApi('POST', `/repos/${OWNER}/${REPO}/git/refs`, {
    ref: `refs/tags/${TAG}`,
    sha: tagObj.data.sha,
  });
  if (!ref.ok) {
    console.error('[RELEASE] Lỗi tạo ref tag:', ref.code, ref.body);
    process.exit(1);
  }
  console.log(`  ✔ ref        : refs/tags/${TAG}`);

  // ── 4. Tạo GitHub Release ──────────────────────────────────────────────
  const rel = await callApi('POST', `/repos/${OWNER}/${REPO}/releases`, {
    tag_name: TAG,
    name: 'HTQLLH v1.0.0 — Bản phát hành nghiệm thu',
    body: buildReleaseBody(commitMsg),
    draft: false,
    prerelease: false,
  });
  if (!rel.ok) {
    console.error('[RELEASE] Lỗi tạo release:', rel.code, rel.body);
    process.exit(1);
  }

  console.log('\n' + '='.repeat(70));
  console.log(`✅ TAG     : https://github.com/${OWNER}/${REPO}/releases/tag/${TAG}`);
  console.log(`✅ RELEASE : ${rel.data.html_url}`);
  console.log('='.repeat(70));
}

main().catch((err) => {
  console.error('[RELEASE] Lỗi không mong đợi:', err.message);
  process.exit(1);
});

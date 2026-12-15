/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/tests/gapDetection.test.js
 * Vai trò: Bộ Kiểm Thử Phát Hiện Khoảng Trống Chức Năng (Gap Detection Suite)
 * Kiến trúc: Tầng QA Automation — phân tích tĩnh (static analysis), không cần DB
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead)
 * Ngày tạo: 29/11/2026
 * Cập nhật: 14/12/2026 — bổ sung nhóm G33–G42 cho KAN-199 / PBI-81
 *           (rà soát các bản vá siết RBAC và luồng Tổng kết Cả năm TT22).
 * Jira: KAN-156 / KAN-159 / KAN-166 / KAN-171 / KAN-177 / KAN-199
 * Mô tả:
 *   Bộ test này KHÔNG kiểm tra "code chạy đúng hay sai" mà kiểm tra
 *   "chức năng đã tồn tại trong hệ thống hay chưa". Mỗi ca đối chiếu một
 *   năng lực nghiệp vụ (bảng CSDL / API route / màn hình UI) với mã nguồn thực tế.
 *
 *   Kết quả in ra theo 2 dạng:
 *     OK    : [Gxx] <tên chức năng>            → đã có
 *     THIẾU : [Gxx] <tên chức năng> | lý do   → chưa có (đây là phần cần làm)
 *
 *   Vì là bộ "phát hiện thiếu", khi chức năng còn thiếu test vẫn KHÔNG ném lỗi
 *   (exit 0) — mục đích là xuất bản báo cáo khoảng trống, không chặn CI.
 * ==============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..', '..');

/** Đường dẫn gốc các tệp sẽ đọc để đối chiếu. */
const P = {
  server:      path.join(REPO, 'members', 'member3_Backend_DB', 'school-management-nodejs', 'server.js'),
  dbjs:        path.join(REPO, 'members', 'member3_Backend_DB', 'school-management-nodejs', 'src', 'config', 'db.js'),
  schema:      path.join(REPO, 'database', 'schema.sql'),
  gradebook:   path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'gv', 'GradebookPage.jsx'),
  attendance:  path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'bgh', 'BGHAttendanceMonitorPage.jsx'),
  gvcn:        path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'gv', 'GVCNDashboardPage.jsx'),
  gv:          path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'gv', 'GVDashboardPage.jsx'),
  exams:       path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'student', 'StudentExamsPage.jsx'),
  profile:     path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'profile', 'ProfilePage.jsx'),
  tuition:     path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'bgh', 'BGHTuitionPage.jsx'),
  settings:    path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'bgh', 'SystemSettingsPage.jsx'),
  // KAN-199: các màn hình liên quan tới luồng Cả năm / khóa sổ / xếp TKB
  reports:     path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'bgh', 'BGHReportCenterPage.jsx'),
  studentGradebook: path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'student', 'StudentGradebookPage.jsx'),
  scheduleAdmin: path.join(REPO, 'members', 'member2_Frontend', 'src', 'pages', 'bgh', 'ScheduleAdminPage.jsx'),
  stubs:       path.join(REPO, 'members', 'member2_Frontend', 'src', 'api', 'stubs.js'),
  fePkg:       path.join(REPO, 'members', 'member2_Frontend', 'package.json'),
  ci:          path.join(REPO, '.github', 'workflows', 'ci.yml'),
};

/**
 * Đọc nội dung một tệp; trả chuỗi rỗng nếu không tồn tại (để ca test báo THIẾU).
 * @param {string} p Đường dẫn tuyệt đối.
 * @returns {string} Nội dung tệp hoặc ''.
 */
function read(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return '';
  }
}

const SRC = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, read(v)]));

/**
 * Lấy dòng khai báo một route trong server.js để kiểm tra middleware bảo vệ.
 * Dùng cho nhóm KAN-199: xác minh route nhạy cảm còn gắn requireBGH /
 * authorizeRoles / verifyCronOrBGH hay không.
 * @param {'get'|'post'|'put'|'delete'|'patch'} method Phương thức HTTP.
 * @param {string} routePath Đường dẫn route, ví dụ '/api/schedules'.
 * @returns {string} Dòng khai báo route (chuỗi rỗng nếu chưa có).
 */
function serverRouteLine(method, routePath) {
  return SRC.server
    .split('\n')
    .find((line) => line.includes("app." + method + "('" + routePath + "'")) || '';
}

/**
 * Ghép nội dung các màn hình Frontend liên quan để tìm dấu hiệu của một tính năng.
 * @returns {string} Nội dung gộp của các trang được rà soát.
 */
function frontendPages() {
  return [SRC.gradebook, SRC.reports, SRC.studentGradebook]
    .filter(Boolean)
    .join('\n');
}

/**
 * Một ca kiểm tra khoảng trống.
 * @typedef {Object} GapCheck
 * @property {string} id      Mã ca, ví dụ 'G01'.
 * @property {string} jira    PBI / Jira liên quan.
 * @property {string} name    Tên chức năng cần có.
 * @property {string} where   Vị trí kỳ vọng (bảng CSDL / route / UI).
 * @property {string} [why]   Ghi chú thêm.
 * @property {() => boolean} present Hàm trả true nếu chức năng ĐÃ tồn tại.
 */

/** @type {GapCheck[]} */
const CHECKS = [
  // ─── NHÓM 1: 4 tính năng Jira còn "To Do" (phần UI/API, member5 chỉ làm engine) ───
  {
    id: 'G01', jira: 'KAN-159 / PBI-42', name: 'Import bảng điểm từ Excel trên trang Sổ điểm',
    where: 'UI GradebookPage.jsx (nút tải file mẫu + input .xlsx)',
    present: () => /\bxlsx\b|type=["']file["']|FileReader/i.test(SRC.gradebook),
  },
  {
    id: 'G02', jira: 'KAN-166 / PBI-49', name: 'Bảng CSDL lịch thi (exams)',
    where: 'database/schema.sql + src/config/db.js',
    present: () => /CREATE TABLE IF NOT EXISTS\s+exams/i.test(SRC.dbjs),
  },
  {
    id: 'G03', jira: 'KAN-166 / PBI-49', name: 'API lịch thi thật (/api/exams)',
    where: 'server.js — thay cho mảng EXAMS hardcode',
    present: () => /['"]\/api\/exams/.test(SRC.server),
  },
  {
    id: 'G04', jira: 'KAN-166 / PBI-49', name: 'Trang Lịch thi đọc API thay vì mock',
    where: 'UI StudentExamsPage.jsx',
    present: () => /api\/exams|\/exams/.test(SRC.exams) && !/^const EXAMS = \[/m.test(SRC.exams),
  },
  {
    id: 'G05', jira: 'KAN-166 / PBI-49', name: 'API đổi mật khẩu (/api/auth/change-password)',
    where: 'server.js + AuthController',
    present: () => /change-password/.test(SRC.server),
  },
  {
    id: 'G06', jira: 'KAN-166 / PBI-49', name: 'Giao diện Đổi mật khẩu (form thật)',
    where: 'UI ProfilePage.jsx — form nhập mật khẩu hiện tại + mật khẩu mới',
    why: 'Hiện chỉ có nhãn "Mật khẩu" và liên kết sang trang Quên mật khẩu, không phải đổi mật khẩu tại chỗ',
    present: () => /currentPassword|matKhauCu|mật khẩu hiện tại/i.test(SRC.profile),
  },
  {
    id: 'G07', jira: 'KAN-171 / PBI-54', name: '4 thẻ KPI chuyên cần (Có mặt / Vắng / Đi muộn / Tỷ lệ)',
    where: 'UI BGHAttendanceMonitorPage.jsx',
    present: () => ['Có mặt', 'Vắng', 'Đi muộn', 'Tỷ lệ chuyên cần']
      .every((k) => new RegExp(k, 'i').test(SRC.attendance)),
  },
  {
    id: 'G08', jira: 'KAN-171 / PBI-54', name: 'Biểu đồ đa đường (Recharts) cho chuyên cần',
    where: 'UI BGHAttendanceMonitorPage.jsx',
    present: () => /recharts|LineChart/.test(SRC.attendance),
  },
  {
    id: 'G09', jira: 'KAN-171 / PBI-54', name: 'Thanh Progress Bar % chuyên cần nội tuyến',
    where: 'UI BGHAttendanceMonitorPage.jsx',
    present: () => /Progress|style=\{\{\s*width/.test(SRC.attendance),
  },
  {
    id: 'G10', jira: 'KAN-177 / PBI-60', name: 'Bảng CSDL nhật ký rèn luyện (conduct_records)',
    where: 'database/schema.sql + src/config/db.js',
    present: () => /CREATE TABLE IF NOT EXISTS\s+conduct_records/i.test(SRC.dbjs),
  },
  {
    id: 'G11', jira: 'KAN-177 / PBI-60', name: 'API nhật ký rèn luyện (/api/conduct-records)',
    where: 'server.js',
    present: () => /['"]\/api\/conduct-records/.test(SRC.server),
  },
  {
    id: 'G12', jira: 'KAN-177 / PBI-60', name: 'Tab Rèn luyện trên dashboard GVCN',
    where: 'UI GVCNDashboardPage.jsx',
    present: () => /Rèn luyện|conduct-records/i.test(SRC.gvcn),
  },

  // ─── NHÓM 2: API có sẵn nhưng UI KHÔNG có đường dùng (chức năng bị "mồ côi") ───
  {
    id: 'G13', jira: 'PBI-68', name: 'UI BGH duyệt / từ chối thanh toán học phí',
    where: 'BGHTuitionPage.jsx phải gọi /tuition/payments/pending + /approve + /reject',
    why: 'Backend đã có 3 API nhưng UI không gọi → phụ huynh chuyển khoản xong không ai duyệt được trên giao diện',
    present: () => /payments\/pending/.test(SRC.tuition) && /payments\/.*(approve|reject)/.test(SRC.tuition),
  },
  {
    id: 'G14', jira: 'PBI-46', name: 'Bảng CSDL đơn phúc khảo điểm (grade_review_requests)',
    where: 'src/config/db.js',
    present: () => /CREATE TABLE IF NOT EXISTS\s+grade_review_requests/i.test(SRC.dbjs),
  },
  {
    id: 'G15', jira: 'PBI-46', name: 'Màn hình xem/duyệt đơn phúc khảo điểm',
    where: 'UI gọi GET /api/gradebook/review-requests',
    why: 'Hiện chỉ có chức năng GỬI yêu cầu; không nơi nào hiển thị để BGH/GV xử lý',
    present: () => /review-requests/.test(SRC.stubs) && /fetchReviewRequests/.test(SRC.stubs),
  },
  {
    id: 'G16', jira: 'PBI-52', name: 'UI gửi phiếu điểm qua email',
    where: 'UI gọi POST /api/gradebook/send-report-email',
    present: () => /send-report-email/.test(SRC.stubs) || /send-report-email/.test(SRC.gradebook),
  },
  {
    id: 'G17', jira: 'PBI-48', name: 'UI tính lại GPA cho học sinh',
    where: 'UI gọi POST /api/students/:id/calculate-gpa',
    present: () => /calculate-gpa/.test(SRC.stubs),
  },

  // ─── NHÓM 3: Năng lực nghiệp vụ còn thiếu hoàn toàn (theo backlog) ──────────
  {
    id: 'G18', jira: 'PBI-36', name: 'Xoá mềm (soft delete) bảo tồn học bạ',
    where: 'cột deleted_at trên các bảng nghiệp vụ',
    present: () => /deleted_at/.test(SRC.dbjs),
  },
  {
    id: 'G19', jira: 'PBI-62', name: 'Quản lý Năm học & Học kỳ động (academic_terms)',
    where: 'bảng academic_terms thay cho hằng số hardcode',
    present: () => /CREATE TABLE IF NOT EXISTS\s+academic_terms/i.test(SRC.dbjs),
  },
  {
    id: 'G20', jira: 'PBI-56', name: 'Phân công giảng dạy (teaching_assignments)',
    where: 'bảng CSDL + API CRUD + ràng buộc trùng tiết',
    present: () => /CREATE TABLE IF NOT EXISTS\s+teaching_assignments/i.test(SRC.dbjs),
  },
  {
    id: 'G21', jira: 'PBI-53', name: 'Trung tâm cảnh báo hệ thống (System Alerts)',
    where: 'bảng + UI Acknowledge / Dismiss',
    present: () => /system_alert/i.test(SRC.dbjs),
  },
  {
    id: 'G22', jira: 'PBI-65', name: 'Trigger CSDL bất biến cho audit_logs',
    where: 'database/schema.sql — chặn UPDATE/DELETE trên audit_logs',
    present: () => /TRIGGER/i.test(SRC.schema),
  },
  {
    id: 'G23', jira: 'PBI-57', name: 'API quản lý liên kết Phụ huynh – Học sinh',
    where: 'server.js route /api/parent-students (1 PH nhiều con)',
    present: () => /['"]\/api\/parent-students/.test(SRC.server),
  },
  {
    id: 'G24', jira: 'PBI-58', name: 'Nghiệp vụ Chuyển lớp / Lên lớp hàng loạt',
    where: 'API + UI kết chuyển cuối năm học',
    present: () => /promote|chuyển lớp|lên lớp/i.test(SRC.server),
  },
  {
    id: 'G25', jira: 'PBI-43', name: 'CRUD Khoản thu học phí trên UI BGH',
    where: 'BGHTuitionPage.jsx — tạo/sửa/xoá khoản thu',
    present: () => /POST|method:\s*['"]POST['"]/.test(SRC.tuition) && /tuition/.test(SRC.tuition),
  },
  {
    id: 'G26', jira: 'PBI-44', name: 'CRUD Lớp học & Môn học trên UI (tạo/sửa/xoá)',
    where: 'SystemSettingsPage.jsx — chỉ đang ĐỌC danh sách, chưa có form thêm/sửa/xoá',
    present: () => /method:\s*['"](POST|PUT|DELETE)['"]/.test(SRC.settings)
      || /createClass|updateClass|deleteClass|createSubject/i.test(SRC.settings),
  },

  // ─── NHÓM 4: Tích hợp hạ tầng/Vercel chưa có ───────────────────────────────
  {
    id: 'G27', jira: 'PBI-70', name: 'Vercel Speed Insights / Web Analytics',
    where: 'frontend package.json + entry',
    present: () => /speed-insights|web-analytics/i.test(SRC.fePkg),
  },
  {
    id: 'G28', jira: 'PBI-73', name: 'Trợ lý AI (Vercel AI SDK / Gemini)',
    where: 'frontend dependency + API route',
    present: () => /\bai\b.*sdk|@ai-sdk|gemini/i.test(SRC.fePkg) || /gemini/i.test(SRC.server),
  },
  {
    id: 'G29', jira: 'PBI-74', name: 'Cache Redis (Upstash) cho bảng điểm & rate limit',
    where: 'dependency upstash/redis + cấu hình',
    present: () => /upstash|ioredis|redis/i.test(SRC.fePkg) || /upstash/i.test(SRC.server),
  },
  {
    id: 'G30', jira: 'PBI-71', name: 'Cron job cảnh báo chuyên cần hàng ngày',
    where: 'vercel.json crons',
    present: () => /crons/i.test(read(path.join(REPO, 'vercel.json'))),
  },

  // ─── NHÓM 5: Đã bàn giao — dùng làm đối chứng (phải OK) ────────────────────
  {
    id: 'G31', jira: 'KAN-156 / PBI-39', name: 'Đường ống CI/CD GitHub Actions',
    where: '.github/workflows/ci.yml',
    present: () => /jobs:/i.test(SRC.ci),
  },
  {
    id: 'G32', jira: 'KAN-156 / PBI-39', name: 'Bộ E2E Cypress 7 spec',
    where: 'cypress/e2e/',
    present: () => fs.existsSync(path.join(REPO, 'cypress', 'e2e'))
      && fs.readdirSync(path.join(REPO, 'cypress', 'e2e')).filter((f) => f.endsWith('.cy.js')).length >= 7,
  },

  // ─── NHÓM 6: KAN-199 / PBI-81 — Bản vá siết RBAC & Tổng kết Cả năm TT22 ───
  // Nhóm này "khóa" các bản vá phân quyền mới. Nếu ai đó gỡ middleware khỏi
  // route nhạy cảm, bộ gap detection sẽ báo THIẾU ngay ở đây.
  {
    id: 'G33', jira: 'KAN-199 / PBI-81', name: 'POST /api/schedules chỉ Ban Giám Hiệu',
    where: 'server.js — app.post(\'/api/schedules\') kèm requireBGH',
    why: 'Học sinh/Phụ huynh không được tự thêm tiết vào thời khóa biểu.',
    present: () => /requireBGH/.test(serverRouteLine('post', '/api/schedules')),
  },
  {
    id: 'G34', jira: 'KAN-199 / PBI-81', name: 'DELETE /api/schedules chỉ Ban Giám Hiệu',
    where: 'server.js — app.delete(\'/api/schedules\') kèm requireBGH',
    why: 'Xóa tiết học là thao tác quản trị, phải chặn vai trò không đủ quyền.',
    present: () => /requireBGH/.test(serverRouteLine('delete', '/api/schedules')),
  },
  {
    id: 'G35', jira: 'KAN-199 / PBI-81', name: 'POST /api/reports/bgh/approve chỉ BGH',
    where: 'server.js — app.post(\'/api/reports/bgh/approve\') kèm requireBGH',
    why: 'Ký duyệt sổ điểm là quyền của Ban Giám Hiệu, không thể để GVCN tự duyệt.',
    present: () => /requireBGH/.test(serverRouteLine('post', '/api/reports/bgh/approve')),
  },
  {
    id: 'G36', jira: 'KAN-199 / PBI-81', name: 'POST /api/reports/bgh/lock-all chỉ BGH',
    where: 'server.js — app.post(\'/api/reports/bgh/lock-all\') kèm requireBGH',
    why: 'Khóa sổ toàn trường ảnh hưởng toàn bộ học kỳ, phải giới hạn ở BGH.',
    present: () => /requireBGH/.test(serverRouteLine('post', '/api/reports/bgh/lock-all')),
  },
  {
    id: 'G37', jira: 'KAN-199 / PBI-81', name: 'POST /api/gradebook/lock chặn GV/HS/PH',
    where: 'server.js — authorizeRoles(\'BGH\', \'GVCN\'), không có GV/HS/PH',
    why: 'Khóa sổ môn học thuộc về giáo viên chủ nhiệm và BGH; GV bộ môn / HS / PH chỉ được đọc.',
    present: () => {
      const line = serverRouteLine('post', '/api/gradebook/lock');
      // Chính sách hiện hành (14/12/2026): chỉ BGH và GVCN được chốt sổ môn học.
      return /authorizeRoles\('BGH',\s*'GVCN'\)/.test(line) && !/'(GV|HS|PH)'/.test(line);
    },
  },
  {
    id: 'G38', jira: 'KAN-199 / PBI-71', name: 'GET /api/cron/daily-alerts bảo vệ CRON_SECRET/BGH',
    where: 'server.js — verifyCronOrBGH (CRON_SECRET hoặc JWT BGH)',
    why: 'Cron gửi cảnh báo không được để lộ cho người dùng thường gọi tay.',
    present: () => /verifyCronOrBGH/.test(serverRouteLine('get', '/api/cron/daily-alerts'))
      && /const verifyCronOrBGH[\s\S]{0,400}CRON_SECRET/.test(SRC.server),
  },
  {
    id: 'G39', jira: 'KAN-199 / PBI-48', name: 'API tổng kết điểm Cả năm TT22',
    where: 'server.js — GET /api/gradebooks/annual-summary',
    why: 'Công thức (ĐTBmhk1 + 2×ĐTBmhk2)/3 là chuẩn Thông tư 22 cho cả năm.',
    present: () => /\/api\/gradebooks\/annual-summary/.test(SRC.server),
  },
  {
    id: 'G40', jira: 'KAN-199 / PBI-48', name: 'Màn hình hiển thị bảng điểm Cả năm cho HS/PH',
    where: 'frontend pages — gọi fetchAnnualGradebookSummary hoặc có chọn "Cả năm"',
    why: 'Hiện API đã có nhưng chưa trang nào hiển thị: phụ huynh chưa xem được điểm cả năm.',
    present: () => /fetchAnnualGradebookSummary|annual-summary|Cả năm/.test(frontendPages()),
  },
  {
    id: 'G41', jira: 'KAN-199 / PBI-81', name: 'Spec E2E kiểm thử RBAC siết chặt (Playwright)',
    where: 'members/member5_Modules_QA/playwright/specs/08-*.spec.js',
    present: () => {
      const dir = path.join(__dirname, '..', 'playwright', 'specs');
      if (!fs.existsSync(dir)) return false;
      return fs.readdirSync(dir).some((f) => /^08-.+\.spec\.js$/.test(f));
    },
  },
  {
    id: 'G42', jira: 'KAN-199 / PBI-81', name: 'Bộ QA Suite có ca hồi quy KAN-199',
    where: 'members/member5_Modules_QA/tests/unitTestingSuite.test.js',
    present: () => /KAN-199/.test(read(path.join(__dirname, 'unitTestingSuite.test.js'))),
  },
];

/**
 * Chạy toàn bộ ca phát hiện khoảng trống và in báo cáo ra console.
 * @returns {{total: number, ok: number, missing: number, gaps: Array}} Kết quả tổng hợp.
 */
export function runGapDetection() {
  console.log('=============================================================');
  console.log('[GAP DETECTION] Rà soát khoảng trống chức năng của hệ thống');
  console.log('=============================================================');

  const gaps = [];
  let ok = 0;

  for (const c of CHECKS) {
    let exists = false;
    try {
      exists = Boolean(c.present());
    } catch {
      exists = false;
    }
    if (exists) {
      ok += 1;
      console.log(`OK    : [${c.id}] ${c.name}`);
    } else {
      gaps.push(c);
      console.log(`THIẾU : [${c.id}] ${c.name}`);
      console.log(`        ↳ Vị trí kỳ vọng : ${c.where}`);
      console.log(`        ↳ Jira/PBI       : ${c.jira}`);
      if (c.why) console.log(`        ↳ Vì sao quan trọng: ${c.why}`);
    }
  }

  const total = CHECKS.length;
  const missing = gaps.length;
  console.log('=============================================================');
  console.log(`[GAP SUMMARY] Tổng: ${total} | Đã có: ${ok} | Còn THIẾU: ${missing}`);
  console.log('=============================================================');

  if (missing > 0) {
    console.log('\nDANH SÁCH CHỨC NĂNG CÒN THIẾU (tóm tắt):');
    gaps.forEach((c, i) => console.log(`  ${i + 1}. [${c.jira}] ${c.name}`));
  }

  return { total, ok, missing, gaps };
}

// Chạy trực tiếp: `node members/member5_Modules_QA/tests/gapDetection.test.js`
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  runGapDetection();
}

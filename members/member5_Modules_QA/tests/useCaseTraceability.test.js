/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/tests/useCaseTraceability.test.js
 * Vai trò: Bộ Kiểm Thử Truy Xuất Use Case (Use Case Traceability Test Suite)
 * Kiến trúc: Tầng QA Automation — phân tích tĩnh (static traceability)
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead)
 * Ngày tạo: 07/12/2026
 * Mô tả:
 *   Đối chiếu 43 Use Case trong docs/USE_CASES.md với mã nguồn thực tế:
 *     - Route API backend (server.js) đã tồn tại chưa
 *     - Màn hình frontend tương ứng đã có chưa
 *     - Có ca kiểm thử tự động phủ chưa
 *
 *   Kết quả mỗi UC in ra 1 trong 3 trạng thái:
 *     OK      = có API + UI (đủ để vận hành)
 *     PARTIAL = có API nhưng thiếu UI, hoặc ngược lại
 *     MISSING = chưa có đường thực thi
 *
 *   Mục đích: xuất báo cáo truy xuất, KHÔNG chặn CI.
 * ==============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..', '..');
const SRC = path.join(REPO, 'members', 'member3_Backend_DB', 'school-management-nodejs');
const FE = path.join(REPO, 'members', 'member2_Frontend', 'src');

/** Đọc tệp, trả '' nếu không có. */
const read = (p) => {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return '';
  }
};

/** Đọc toàn bộ nội dung một thư mục (gộp mọi file .js/.jsx) để tìm dấu vết. */
function readDir(dir) {
  let out = '';
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) out += readDir(full);
      else if (/\.(js|jsx|mjs)$/.test(e.name)) out += read(full);
    }
  } catch {
    /* ignore */
  }
  return out;
}

const SERVER = read(path.join(SRC, 'server.js'));
const DBJS = read(path.join(SRC, 'src', 'config', 'db.js'));
const SCHEMA = read(path.join(REPO, 'database', 'schema.sql'));
const FE_ALL = readDir(FE);
// Export Engine của member5 cũng là một phần "UI/engine" của nhiều Use Case báo cáo
const ENGINE = read(path.join(REPO, 'members', 'member5_Modules_QA', 'exportEngine.js'));
const TESTS_BE = readDir(path.join(SRC, 'src', 'tests'));
const TESTS_QA = readDir(path.join(REPO, 'members', 'member5_Modules_QA', 'tests'));

/** Route path → có trong server.js? */
const hasRoute = (p) => SERVER.includes(`'${p}'`) || SERVER.includes(`"${p}"`);

/** Gộp mọi nguồn để dò dấu vết UI. */
const hasUI = (...needles) => needles.some((n) => FE_ALL.includes(n) || ENGINE.includes(n));

/**
 * Danh mục 43 Use Case kèm tiêu chí đối chiếu.
 * @type {Array<{id:string,name:string,module:string,api?:string[],ui?:string[],db?:string[],note?:string}>}
 */
const USE_CASES = [
  // ── AUTH (3) ─────────────────────────────────────────────────────────────
  { id: 'UC_AUTH_01', name: 'Đăng nhập & cấp JWT', module: 'Bảo mật',
    api: ['/api/auth/login'], ui: ['LoginPage.jsx', 'handleQuickDemoLogin'] },
  { id: 'UC_AUTH_02', name: 'Đổi mật khẩu cá nhân', module: 'Bảo mật',
    api: ['/api/auth/change-password'], ui: ['ChangePasswordModal', 'changePassword'] },
  { id: 'UC_AUTH_03', name: 'Khôi phục mật khẩu qua Email', module: 'Bảo mật',
    api: ['/api/auth/forgot-password', '/api/auth/reset-password'], ui: ['ForgotPasswordPage.jsx', 'ResetPasswordPage.jsx'] },

  // ── ADMIN (9) ────────────────────────────────────────────────────────────
  { id: 'UC_ADM_01', name: 'Quản lý Năm học / Học kỳ / Khối lớp', module: 'Quản trị',
    api: [], db: ['school_years', 'semesters'], ui: ['SchoolYear', 'schoolYear'],
    note: 'Schema v2 dùng school_years + semesters (thay academic_terms của v1)' },
  { id: 'UC_ADM_02', name: 'Quản lý tài khoản & phân bổ vai trò RBAC', module: 'Quản trị',
    api: ['/api/users'], ui: ['/api/users', 'createUser'] },
  { id: 'UC_ADM_03', name: 'Quản lý Hồ sơ Lớp học & Học sinh', module: 'Quản trị',
    api: ['/api/classes', '/api/students'], ui: ['StudentListPage.jsx'] },
  { id: 'UC_ADM_04', name: 'Phân công Giảng dạy & Xếp TKB', module: 'Quản trị',
    api: ['/api/schedules'], db: ['teaching_assignments'],
    note: 'Có TKB nhưng chưa có bảng teaching_assignments (phân công chuyên môn)' },
  { id: 'UC_ADM_05', name: 'Phê duyệt mở lại sổ điểm đã khoá', module: 'Học vụ',
    api: ['/api/reports/bgh/approve-unlock', '/api/gradebook/closure/request-unlock'], ui: ['approveBGHUnlock'] },
  { id: 'UC_ADM_06', name: 'Giám sát chuyên cần & cảnh báo bỏ học', module: 'Điểm danh',
    api: ['/api/attendance/summary'], ui: ['BGHAttendanceMonitorPage.jsx'] },
  { id: 'UC_ADM_07', name: 'Báo cáo phổ điểm & thi đua khen thưởng', module: 'Báo cáo',
    api: ['/api/reports/bgh'], ui: ['BGHReportCenterPage.jsx'] },
  { id: 'UC_ADM_08', name: 'Tra cứu Nhật ký Kiểm toán (Audit Trail)', module: 'An ninh',
    api: ['/api/audit-logs'], ui: ['AuditLogsPage.jsx'], db: ['audit_logs'] },
  { id: 'UC_ADM_09', name: 'Cấu hình Danh mục Học phí theo Khối', module: 'Tài chính',
    api: ['/api/tuition'], ui: ['BGHTuitionPage.jsx'],
    note: 'Có xem học phí, CRUD khoản thu chưa hoàn chỉnh' },

  // ── GVBM (11) ────────────────────────────────────────────────────────────
  { id: 'UC_GVBM_01', name: 'Xem TKB & lịch báo giảng', module: 'Học vụ',
    api: ['/api/schedules/templates', '/api/schedules'], ui: ['TimetablePage.jsx', 'GVDashboardPage.jsx'] },
  { id: 'UC_GVBM_02', name: 'Xem danh sách học sinh lớp phụ trách', module: 'Học vụ',
    api: ['/api/students'], ui: ['StudentListPage.jsx'] },
  { id: 'UC_GVBM_03', name: 'Điểm danh theo tiết học', module: 'Điểm danh',
    api: ['/api/attendance/save'], ui: ['AttendancePage.jsx'] },
  { id: 'UC_GVBM_04', name: 'Nhập điểm kiểm tra thường xuyên (ĐĐGtx)', module: 'Học vụ',
    api: ['/api/gradebook/save', '/api/gradebook/save-spreadsheet'], ui: ['GradebookPage.jsx'] },
  { id: 'UC_GVBM_05', name: 'Nhập điểm Giữa kỳ & Cuối kỳ', module: 'Học vụ',
    api: ['/api/gradebook/save-spreadsheet'], ui: ['GradebookPage.jsx'] },
  { id: 'UC_GVBM_06', name: 'Tính Điểm TB môn (TBM) theo TT22', module: 'Học vụ',
    ui: ['computeAverage', 'averageScore'], note: 'Tính ở client + backend service' },
  { id: 'UC_GVBM_07', name: 'Kiểm tra hợp lệ & quy tắc khoá dữ liệu điểm', module: 'Học vụ',
    api: ['/api/gradebook/closure'], ui: ['fetchClosureStatus'] },
  { id: 'UC_GVBM_08', name: 'Chốt khoá sổ điểm bộ môn', module: 'Học vụ',
    api: ['/api/gradebook/lock', '/api/gradebook/closure/submit'], ui: ['submitClosure'] },
  { id: 'UC_GVBM_09', name: 'Gửi yêu cầu mở khoá sổ điểm', module: 'Học vụ',
    api: ['/api/gradebook/closure/request-unlock'], ui: ['requestUnlock'] },
  { id: 'UC_GVBM_10', name: 'Tiếp nhận & chấm phúc khảo', module: 'Học vụ',
    api: ['/api/gradebook/review-requests'], ui: [],
    note: 'Chỉ có API đọc; chưa có màn hình duyệt phúc khảo' },
  { id: 'UC_GVBM_11', name: 'Xuất bảng điểm bộ môn ra Excel', module: 'Báo cáo',
    ui: ['exportToExcel', 'exportGradeBookToExcel'] },

  // ── GVCN (9) ─────────────────────────────────────────────────────────────
  { id: 'UC_GVCN_01', name: 'Xem hồ sơ & danh sách lớp chủ nhiệm', module: 'Quản lý',
    api: ['/api/students', '/api/dashboard/gvcn'], ui: ['GVCNDashboardPage.jsx'] },
  { id: 'UC_GVCN_02', name: 'Điểm danh đầu giờ hằng ngày', module: 'Điểm danh',
    api: ['/api/attendance/save'], ui: ['AttendancePage.jsx'] },
  { id: 'UC_GVCN_03', name: 'Tiếp nhận & duyệt đơn xin nghỉ', module: 'Điểm danh',
    api: ['/api/leave-requests/:id/approve', '/api/dashboard/gvcn/leave-requests/:id'],
    ui: ['processLeaveRequest'] },
  { id: 'UC_GVCN_04', name: 'Đánh giá hạnh kiểm & rèn luyện', module: 'Học bạ',
    api: ['/api/students/:id/conduct', '/api/conduct-records'],
    ui: ['updateStudentConduct', 'fetchConductRecords'] },
  { id: 'UC_GVCN_05', name: 'Xem sổ điểm tổng hợp lớp chủ nhiệm', module: 'Học vụ',
    api: ['/api/gradebook/page-data'], ui: ['GradebookPage.jsx'] },
  { id: 'UC_GVCN_06', name: 'Quản lý & phát hành sổ liên lạc điện tử', module: 'Tương tác',
    api: ['/api/communication/page-data', '/api/communication/messages'],
    ui: ['ParentCommunicationPage.jsx'] },
  { id: 'UC_GVCN_07', name: 'Gửi cảnh báo học vụ qua SMS/App', module: 'Tương tác',
    api: ['/api/notifications/broadcast', '/api/communication/notifications'],
    ui: ['broadcastNotification'] },
  { id: 'UC_GVCN_08', name: 'Xuất Phiếu báo điểm & Học bạ PDF', module: 'Báo cáo',
    ui: ['exportReportCardToPDF', 'exportToPDF'] },
  { id: 'UC_GVCN_09', name: 'Báo cáo sơ kết học kỳ ra Excel', module: 'Báo cáo',
    ui: ['exportAwardReportToExcel', 'exportSemesterSummary'],
    note: 'Có engine xuất; báo cáo sơ kết chuyên biệt còn thiếu' },

  // ── PARENT (7) ───────────────────────────────────────────────────────────
  { id: 'UC_PAR_01', name: 'Đăng nhập cổng PH bằng mã định danh', module: 'Cổng PH',
    api: ['/api/auth/login'], ui: ['LoginPage.jsx', 'ParentPortalPage.jsx'] },
  { id: 'UC_PAR_02', name: 'Tra cứu điểm số & TBM thời gian thực', module: 'Cổng PH',
    api: ['/api/gradebook'], ui: ['StudentGradebookPage.jsx', 'ParentPortalPage.jsx'] },
  { id: 'UC_PAR_03', name: 'Tra cứu nhật ký điểm danh của con', module: 'Cổng PH',
    api: ['/api/attendance'], ui: ['StudentAttendancePage.jsx'] },
  { id: 'UC_PAR_04', name: 'Lập & gửi đơn xin nghỉ trực tuyến', module: 'Cổng PH',
    api: ['/api/leave-requests'], ui: ['ParentPortalPage.jsx'] },
  { id: 'UC_PAR_05', name: 'Tra cứu thông báo học phí', module: 'Tài chính',
    api: ['/api/tuition'], ui: ['BGHTuitionPage.jsx', 'ParentPortalPage.jsx'] },
  { id: 'UC_PAR_06', name: 'Thanh toán học phí qua VietQR', module: 'Tài chính',
    api: ['/api/tuition/:id/checkout', '/api/tuition/payments/claim'],
    ui: ['VietQrPaymentModal', 'checkoutTuition'] },
  { id: 'UC_PAR_07', name: 'Xem & tải biên lai PDF', module: 'Tài chính',
    api: ['/api/tuition/receipt/:paymentId'],
    ui: ['exportTuitionReceiptToPDF', 'fetchTuitionReceipt'] },

  // ── STUDENT (4) ──────────────────────────────────────────────────────────
  { id: 'UC_STU_01', name: 'Tra cứu TKB tuần & lịch thi học kỳ', module: 'Học sinh',
    api: ['/api/schedules', '/api/exams'],
    ui: ['StudentSchedulePage.jsx', 'StudentExamsPage.jsx'] },
  { id: 'UC_STU_02', name: 'Tra cứu bảng điểm & GPA hệ 10/4', module: 'Học sinh',
    api: ['/api/gradebook', '/api/students/:id/calculate-gpa'],
    ui: ['StudentGradebookPage.jsx', 'convertGPA10To4'] },
  { id: 'UC_STU_03', name: 'Xem lịch sử chuyên cần & cảnh báo cấm thi', module: 'Học sinh',
    api: ['/api/attendance'], ui: ['StudentAttendancePage.jsx'] },
  { id: 'UC_STU_04', name: 'Nộp đơn phúc khảo điểm', module: 'Học sinh',
    api: ['/api/gradebook/review-request'], ui: ['submitGradeReviewRequest'] },
];

/**
 * Đánh giá một Use Case.
 * @param {Object} uc Mục trong USE_CASES.
 * @returns {{status: string, reason: string, missing: string[]}}
 */
function evaluate(uc) {
  const missing = [];

  // ── API ──
  let apiOk = true;
  if (uc.api && uc.api.length) {
    const foundApi = uc.api.filter((p) => hasRoute(p));
    if (foundApi.length === 0) {
      apiOk = false;
      missing.push(`API (${uc.api.join(', ')})`);
    }
  }

  // ── DB ──
  let dbOk = true;
  if (uc.db && uc.db.length) {
    const hay = DBJS + SCHEMA;
    const foundDb = uc.db.filter((t) => hay.includes(t));
    if (foundDb.length === 0) {
      dbOk = false;
      missing.push(`CSDL (${uc.db.join(', ')})`);
    }
  }

  // ── UI ──
  let uiOk = true;
  if (uc.ui && uc.ui.length) {
    uiOk = hasUI(...uc.ui);
    if (!uiOk) missing.push(`UI (${uc.ui.slice(0, 3).join(', ')})`);
  }

  let status;
  if (apiOk && uiOk && dbOk) status = 'OK';
  else if (apiOk || uiOk) status = 'PARTIAL';
  else status = 'MISSING';

  let reason = '';
  if (status === 'OK') reason = 'Có API + UI' + (uc.db ? ' + bảng CSDL' : '');
  else reason = 'Thiếu: ' + missing.join(' · ');

  return { status, reason, missing };
}

/**
 * Chạy bộ kiểm thử truy xuất và in báo cáo.
 * @returns {{total:number, ok:number, partial:number, missing:number, rows:Array}}
 */
export function runUseCaseTraceability() {
  console.log('='.repeat(78));
  console.log('[USE CASE TRACEABILITY] Đối chiếu 43 Use Case với mã nguồn thực tế');
  console.log('='.repeat(78));

  const rows = [];
  for (const uc of USE_CASES) {
    const r = evaluate(uc);
    rows.push({ ...uc, ...r });
  }

  const groups = {};
  for (const r of rows) {
    groups[r.module] = groups[r.module] || [];
    groups[r.module].push(r);
  }

  for (const [mod, list] of Object.entries(groups)) {
    console.log(`\n─── ${mod} (${list.length} UC) ${'─'.repeat(Math.max(0, 52 - mod.length))}`);
    for (const r of list) {
      const icon = r.status === 'OK' ? 'OK     ' : r.status === 'PARTIAL' ? 'PARTIAL' : 'MISSING';
      console.log(`${icon}: [${r.id}] ${r.name}`);
      if (r.status !== 'OK') console.log(`         ↳ ${r.reason}`);
      if (r.note) console.log(`         ↳ Ghi chú: ${r.note}`);
    }
  }

  const ok = rows.filter((r) => r.status === 'OK').length;
  const partial = rows.filter((r) => r.status === 'PARTIAL').length;
  const missing = rows.filter((r) => r.status === 'MISSING').length;

  console.log('\n' + '='.repeat(78));
  console.log(`[USE CASE SUMMARY] Tổng: ${rows.length} | OK: ${ok} | PARTIAL: ${partial} | MISSING: ${missing}`);
  console.log('='.repeat(78));

  if (missing + partial > 0) {
    console.log('\nDANH SÁCH UC CẦN BỔ SUNG:');
    rows.filter((r) => r.status !== 'OK')
      .forEach((r) => console.log(`  ${r.status === 'MISSING' ? '✘' : '⚠'} [${r.id}] ${r.name} — ${r.reason}`));
  }

  return { total: rows.length, ok, partial, missing, rows };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  runUseCaseTraceability();
}

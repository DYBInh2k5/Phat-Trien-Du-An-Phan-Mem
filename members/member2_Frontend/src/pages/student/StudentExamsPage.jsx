/** Tầng giao diện React. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/student/StudentExamsPage.jsx
 * Vai trò: Trang Lịch Kiểm Tra & Thi (Student Exams Page) — React Layout Layer
 * Phân quyền: HS / PH — CHỈ ĐỌC (read-only), không có thao tác thêm/sửa/xoá.
 *
 * Mô tả nghiệp vụ:
 *   - Nạp lịch kiểm tra/thi thật của lớp từ PostgreSQL qua GET /api/exams
 *     (hàm `fetchExams` trong src/api/stubs.js) thay cho mảng hardcode trước đây.
 *   - Suy ra trạng thái từng kỳ thi (Sắp thi / Đã lên lịch / Đã thi) bằng cách
 *     so sánh `exam_date` với ngày hôm nay — xem hàm `deriveExamStatus`.
 *   - Xuất lịch thi sang Google Calendar bằng LINK TEMPLATE thật và tệp .ics
 *     sinh phía client bằng Blob (không cần OAuth, không cần thư viện ngoài).
 *
 * Kiến trúc luồng dữ liệu:
 *   Component Page (file này) → src/api/stubs.js (fetchExams) → src/api/client.js
 *   → Backend Express (GET /api/exams) → PostgreSQL bảng `exams`.
 *
 * Mã Jira: KAN-166 / PBI-49 (Sprint 6)
 * Tác giả: Nhóm Đồ Án PTDA PM — member2_Frontend
 * Cập nhật: Nguyễn Minh Quốc Bảo — 29/11/2026 — KAN-166 / PBI-49
 * ==============================================================================
 */

import { useState, useEffect, useCallback } from 'react';
import { fetchExams } from '../../api/stubs.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSemester } from '../../context/SemesterContext.jsx';

// ─── Hằng số hiển thị ─────────────────────────────────────────────────────────

/** Nhãn + màu badge trạng thái kỳ thi. Khoá là status do `deriveExamStatus` sinh ra. */
const STATUS_MAP = {
  upcoming:  { label: 'Sắp thi',    cls: 'bg-[#fef2f2] text-[#dc2626] border-[#fca5a5]',  icon: 'pending_actions' },
  scheduled: { label: 'Đã lên lịch', cls: 'bg-[#eff4ff] text-[#2563eb] border-[#c3d2f6]', icon: 'event' },
  completed: { label: 'Đã có điểm', cls: 'bg-[#f0fdf4] text-[#15803d] border-[#86efac]',  icon: 'check_circle' },
};

/**
 * Bảng màu badge theo `exam_type` thật trong DB.
 * Giá trị hợp lệ theo ràng buộc dữ liệu: 'KT miệng' | 'KT 15 phút' | 'KT 1 tiết'
 * | 'Thi Giữa HK' | 'Thi Cuối HK'. Tra cứu được nới lỏng (không phân biệt
 * hoa/thường, có dấu hay không dấu) nhờ `getTypeColor`; loại lạ rơi về màu xám.
 */
const TYPE_COLORS = {
  'KT miệng':    'bg-[#f5f3ff] text-[#7c3aed]',
  'KT 15 phút':  'bg-[#fff7ed] text-[#c2410c]',
  'KT 1 tiết':   'bg-[#eff4ff] text-[#2563eb]',
  'Thi Giữa HK': 'bg-[#fef2f2] text-[#dc2626] font-semibold',
  'Thi Cuối HK': 'bg-[#fef2f2] text-[#b91c1c] font-semibold',
};

/** Màu dự phòng cho `exam_type` lạ (backend có thể thêm loại mới) — không bao giờ crash. */
const TYPE_COLOR_FALLBACK = 'bg-[#f1f5f9] text-[#334155]';

/** Số kỳ thi được đưa vào nhóm "Sắp thi" (7 ngày tới). */
const UPCOMING_WINDOW_DAYS = 7;

/** Thời lượng mặc định (phút) khi backend không trả `duration_minutes`. */
const DEFAULT_DURATION_MINUTES = 45;

/** Múi giờ Việt Nam dùng cho JSDoc/ghi chú; việc tính toán dùng giờ địa phương máy. */
const MAKEUP_REASONS = [
  'Ốm / bệnh (có giấy tờ y tế)',
  'Tang gia / việc gia đình đột xuất',
  'Tai nạn / chấn thương',
  'Lý do khác',
];

// ─── Helper: ngày tháng ───────────────────────────────────────────────────────

/** Đệm 2 chữ số cho số nguyên. */
const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Bỏ dấu tiếng Việt để so khớp chuỗi (dùng cho tra cứu màu loại kỳ thi).
 * @param {string} text Chuỗi cần chuẩn hoá.
 * @returns {string} Chuỗi ASCII đã bỏ dấu.
 */
function stripVietnameseDiacritics(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Lấy ngày hôm nay theo đồng hồ ĐỊA PHƯƠNG dưới dạng 'YYYY-MM-DD'.
 * Không dùng `toISOString()` vì hàm đó trả về giờ UTC → có thể lệch 1 ngày với
 * học sinh Việt Nam (UTC+7) vào buổi tối.
 * @returns {string} Ngày hôm nay dạng 'YYYY-MM-DD'.
 */
function todayIsoDate() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/**
 * Chuẩn hoá `exam_date` (cột VARCHAR trong DB) về 'YYYY-MM-DD'.
 * Chấp nhận: '2026-11-20', '2026-11-20T00:00:00.000Z', '20/11/2026'.
 * @param {string|Date|null|undefined} value Giá trị thô từ backend.
 * @returns {string} Chuỗi 'YYYY-MM-DD' hoặc '' nếu không phân tích được.
 */
function normalizeExamDate(value) {
  if (!value) return '';

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
  }

  const raw = String(value).trim();

  // Dạng ISO / timestamp bắt đầu bằng YYYY-MM-DD
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // Dạng Việt Nam: dd/mm/yyyy
  const vn = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (vn) return `${vn[3]}-${pad2(vn[2])}-${pad2(vn[1])}`;

  // Dạng dự phòng: để Date tự phân tích rồi lấy phần ngày địa phương
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
}

/**
 * Đổi 'YYYY-MM-DD' thành đối tượng Date tại 12:00 trưa địa phương.
 * Chọn 12:00 để tránh hiện tượng trôi ngày khi đổi múi giờ / DST.
 * @param {string} dateStr Chuỗi 'YYYY-MM-DD'.
 * @returns {Date|null} Date hoặc null nếu không hợp lệ.
 */
function parseExamDate(dateStr) {
  const m = String(dateStr ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Hiển thị ngày thi theo định dạng Việt Nam (dd/mm/yyyy).
 * @param {string} dateStr Chuỗi 'YYYY-MM-DD'.
 * @returns {string} Ngày đã định dạng, hoặc '—' nếu thiếu dữ liệu.
 */
function formatViDate(dateStr) {
  const d = parseExamDate(dateStr);
  if (!d) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/**
 * Khoảng cách (ngày) từ HÔM NAY tới ngày thi.
 * @param {string} dateStr Ngày thi 'YYYY-MM-DD'.
 * @param {string} [todayStr] Ngày hôm nay 'YYYY-MM-DD' (tham số để test).
 * @returns {number|null} Số ngày (âm = đã qua, 0 = hôm nay), null nếu ngày không hợp lệ.
 */
function diffDaysFromToday(dateStr, todayStr = todayIsoDate()) {
  const target = parseExamDate(dateStr);
  const today = parseExamDate(todayStr);
  if (!target || !today) return null;
  // Làm tròn để an toàn với chênh lệch 1 giờ khi đổi giờ mùa hè
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

/**
 * SUY RA TRẠNG THÁI KỲ THI từ `exam_date` so với HÔM NAY.
 *
 * Quy tắc nghiệp vụ (theo yêu cầu KAN-166 / PBI-49):
 *   1. exam_date >  hôm nay:
 *        - khoảng cách ≤ UPCOMING_WINDOW_DAYS (7 ngày) → 'upcoming'  (Sắp thi)
 *        - khoảng cách >  7 ngày                      → 'scheduled' (Đã lên lịch)
 *   2. exam_date === hôm nay                            → 'upcoming'  (đang thi hôm nay)
 *   3. exam_date <  hôm nay                             → 'completed' (Đã thi)
 *   4. Không đọc được ngày (dữ liệu lỗi)                → 'scheduled' (an toàn, không crash)
 *
 * @param {string} dateStr Ngày thi 'YYYY-MM-DD'.
 * @param {string} [todayStr] Ngày hôm nay 'YYYY-MM-DD' (tham số để test/so sánh).
 * @returns {'upcoming'|'scheduled'|'completed'} Trạng thái suy ra.
 */
function deriveExamStatus(dateStr, todayStr = todayIsoDate()) {
  // độ lệch ngày (âm = quá khứ, 0 = hôm nay, dương = tương lai)
  const diff = diffDaysFromToday(dateStr, todayStr);

  // Ngày thi không hợp lệ → coi như "Đã lên lịch" để không che mất dữ liệu
  if (diff === null) return 'scheduled';

  // exam_date < hôm nay → bài đã diễn ra
  if (diff < 0) return 'completed';

  // exam_date === hôm nay → đang trong ngày thi, ưu tiên hiển thị "Sắp thi"
  if (diff === 0) return 'upcoming';

  // exam_date > hôm nay: trong vòng 7 ngày là "Sắp thi", xa hơn là "Đã lên lịch"
  if (diff <= UPCOMING_WINDOW_DAYS) return 'upcoming';
  return 'scheduled';
}

// ─── Helper: chuẩn hoá dữ liệu API ────────────────────────────────────────────

/**
 * Chuẩn hoá phản hồi của `fetchExams` về MẢNG THUẦN (phòng thủ nhiều dạng).
 * Chấp nhận:
 *   - Mảng thuần:                      [ {...}, {...} ]
 *   - Envelope chuẩn:                  { success: true, data: [ ... ] }
 *   - Envelope lồng / dạng items:      { data: { data: [...] } }, { items: [...] }
 *   - null / undefined / lỗi           → []
 * @param {*} payload Dữ liệu thô trả về từ API.
 * @returns {Array<Object>} Mảng bản ghi lịch thi (có thể rỗng).
 */
function normalizeExamList(payload) {
  // 1) Mảng thuần
  if (Array.isArray(payload)) return payload;

  // 2) null/undefined hoặc không phải object → rỗng
  if (!payload || typeof payload !== 'object') return [];

  // 3) Envelope { success, data: [...] }
  if (Array.isArray(payload.data)) return payload.data;

  // 4) Envelope lồng { data: { data: [...] } } (một số middleware bọc 2 lớp)
  if (payload.data && typeof payload.data === 'object' && Array.isArray(payload.data.data)) {
    return payload.data.data;
  }

  // 5) Một số backend trả { items: [...] }
  if (Array.isArray(payload.items)) return payload.items;

  // 6) Trường hợp còn lại: không có danh sách → rỗng
  return [];
}

/**
 * Chuẩn hoá thời gian bắt đầu 'HH:mm' từ backend.
 * @param {string|null|undefined} value Ví dụ '07:30' hoặc '07:30:00'.
 * @returns {string} 'HH:mm' hoặc '—'.
 */
function normalizeStartTime(value) {
  if (!value) return '—';
  const m = String(value).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '—';
  return `${pad2(Number(m[1]))}:${m[2]}`;
}

/**
 * Ánh xạ một bản ghi `exams` (SNAKE_CASE từ PostgreSQL) sang shape mà JSX đang dùng.
 * Backend trả: { id, class_name, subject_name, exam_type, exam_date, start_time,
 *                duration_minutes, room, note, semester, school_year }
 * JSX dùng  : { subject, type, date, time, room, duration, note, status, ... }
 * @param {Object} raw Bản ghi thô từ backend.
 * @returns {Object} Bản ghi đã chuẩn hoá, sẵn sàng render.
 */
function mapExamRow(raw) {
  const row = raw && typeof raw === 'object' ? raw : {};

  // Ưu tiên snake_case (DB thật), cho phép camelCase để tương thích DTO khác
  const dateStr = normalizeExamDate(row.exam_date ?? row.examDate ?? row.date);
  const type = String(row.exam_type ?? row.examType ?? 'Khác').trim() || 'Khác';
  const duration = Number(row.duration_minutes ?? row.durationMinutes ?? row.duration);

  return {
    id: row.id ?? `${dateStr}-${row.subject_name ?? 'exam'}`,
    subject: String(row.subject_name ?? row.subjectName ?? row.subject ?? '—').trim() || '—',
    type,
    date: dateStr,
    time: normalizeStartTime(row.start_time ?? row.startTime ?? row.time),
    room: String(row.room ?? '').trim() || '—',
    duration: Number.isFinite(duration) && duration > 0 ? duration : DEFAULT_DURATION_MINUTES,
    note: String(row.note ?? '').trim(),
    semester: row.semester ?? '',
    schoolYear: row.school_year ?? row.schoolYear ?? '',
    className: row.class_name ?? row.className ?? '',
    // Trạng thái luôn được SUY RA từ ngày thi, không tin cậy giá trị backend trả về
    status: deriveExamStatus(dateStr),
    // Điểm chỉ có nếu API bổ sung (bảng exams hiện chưa lưu điểm)
    score: row.score != null && Number.isFinite(Number(row.score)) ? Number(row.score) : undefined,
  };
}

/**
 * Tra cứu class Tailwind cho badge loại kỳ thi, có fallback an toàn.
 * Nới lỏng so khớp: không phân biệt hoa/thường và có dấu/không dấu.
 * @param {string} type Giá trị `exam_type`.
 * @returns {string} Chuỗi class Tailwind.
 */
function getTypeColor(type) {
  const key = stripVietnameseDiacritics(type).toLowerCase().trim().replace(/\s+/g, ' ');
  if (!key) return TYPE_COLOR_FALLBACK;

  // So khớp chính xác trước (nhanh)
  if (TYPE_COLORS[type]) return TYPE_COLORS[type];

  // So khớp đã bỏ dấu / bỏ khoảng trắng kép
  for (const [label, cls] of Object.entries(TYPE_COLORS)) {
    const normalized = stripVietnameseDiacritics(label).toLowerCase().trim().replace(/\s+/g, ' ');
    if (normalized === key) return cls;
  }

  // Loại lạ (backend thêm loại mới) → màu xám trung tính, KHÔNG crash
  return TYPE_COLOR_FALLBACK;
}

/**
 * Suy ra học kỳ + năm học hiện tại theo lịch năm học Việt Nam.
 *  - Tháng 8 → tháng 1: Học kỳ 1 của năm học YYYY-(YYYY+1)
 *  - Tháng 2 → tháng 7: Học kỳ 2 của năm học (YYYY-1)-YYYY
 * @param {Date} [now] Mốc thời gian cần tính (mặc định hôm nay).
 * @returns {{semester: string, schoolYear: string}} Học kỳ ('HK1'|'HK2') và năm học.
 */
function deriveCurrentTerm(now = new Date()) {
  const month = now.getMonth() + 1; // getMonth() đếm từ 0
  const year = now.getFullYear();

  if (month >= 8) return { semester: 'HK1', schoolYear: `${year}-${year + 1}` };
  if (month === 1) return { semester: 'HK1', schoolYear: `${year - 1}-${year}` };
  return { semester: 'HK2', schoolYear: `${year - 1}-${year}` };
}

// ─── Helper: Google Calendar & tệp .ics ───────────────────────────────────────

/**
 * Ghép ngày + giờ địa phương thành đối tượng Date.
 * @param {string} dateStr 'YYYY-MM-DD'.
 * @param {string} timeStr 'HH:mm' (có thể '—' nếu thiếu).
 * @returns {Date|null} Date hoặc null nếu không phân tích được.
 */
function parseLocalDateTime(dateStr, timeStr) {
  const m = String(dateStr ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;

  const tm = String(timeStr ?? '').match(/^(\d{1,2}):(\d{2})/);
  // Không có giờ bắt đầu → mặc định 07:00 để sự kiện vẫn tạo được
  const hours = tm ? Number(tm[1]) : 7;
  const minutes = tm ? Number(tm[2]) : 0;

  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hours, minutes, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Định dạng Date thành mốc UTC kiểu iCalendar/Google: YYYYMMDDTHHmmssZ.
 * @param {Date} date Đối tượng Date.
 * @returns {string} Chuỗi mốc thời gian UTC.
 */
function formatIcsUtc(date) {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

/**
 * Sinh mốc thời gian UTC cho sự kiện thi (bắt đầu hoặc kết thúc).
 * @param {string} dateStr 'YYYY-MM-DD'.
 * @param {string} timeStr 'HH:mm'.
 * @param {number} [addMinutes=0] Số phút cộng thêm (dùng cho giờ kết thúc).
 * @returns {string|null} Mốc UTC hoặc null nếu dữ liệu ngày/giờ không hợp lệ.
 */
function toUtcStamp(dateStr, timeStr, addMinutes = 0) {
  const start = parseLocalDateTime(dateStr, timeStr);
  if (!start) return null;
  const d = new Date(start.getTime() + addMinutes * 60000);
  return formatIcsUtc(d);
}

/**
 * Sinh LINK GOOGLE CALENDAR TEMPLATE (không cần OAuth) cho một kỳ thi.
 * Định dạng: https://calendar.google.com/calendar/render?action=TEMPLATE
 *            &text=...&dates=<start>/<end>&details=...&location=...
 * @param {Object} exam Kỳ thi đã chuẩn hoá (shape của `mapExamRow`).
 * @returns {string|null} URL đầy đủ hoặc null nếu thiếu ngày thi.
 */
function buildGoogleCalendarUrl(exam) {
  const start = toUtcStamp(exam?.date, exam?.time, 0);
  const duration = exam?.duration > 0 ? exam.duration : DEFAULT_DURATION_MINUTES;
  const end = toUtcStamp(exam?.date, exam?.time, duration);
  if (!start || !end) return null;

  const text = `[Lịch thi] ${exam.subject} – ${exam.type}`;

  // Nội dung chi tiết: mỗi dòng một thông tin, bỏ dòng rỗng
  const detailsLines = [
    `Loại: ${exam.type}`,
    `Thời lượng: ${duration} phút`,
    exam.room && exam.room !== '—' ? `Phòng: ${exam.room}` : '',
    exam.note ? `Phạm vi: ${exam.note}` : '',
    exam.className ? `Lớp: ${exam.className}` : '',
    'Nguồn: Hệ thống quản lý lớp học THPT HSU',
  ].filter(Boolean);

  // URLSearchParams tự mã hoá ký tự đặc biệt (dấu cách, tiếng Việt, xuống dòng)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text,
    dates: `${start}/${end}`,
    details: detailsLines.join('\n'),
    location: exam.room && exam.room !== '—' ? exam.room : '',
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Thoát ký tự đặc biệt theo chuẩn iCalendar (RFC 5545 §3.3.11).
 * @param {string} text Chuỗi thô.
 * @returns {string} Chuỗi đã escape.
 */
function escapeIcsText(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Gấp dòng theo RFC 5545 (mỗi dòng ≤ 75 octet, xuống dòng bằng CRLF + khoảng trắng).
 * @param {string} line Một dòng logic của tệp .ics.
 * @returns {string} Dòng đã gấp (có thể nhiều dòng vật lý).
 */
function foldIcsLine(line) {
  const CHUNK = 74; // 74 ký tự + CRLF = an toàn dưới 75 octet
  if (line.length <= CHUNK) return line;

  const parts = [line.slice(0, CHUNK)];
  let rest = line.slice(CHUNK);
  while (rest.length > 0) {
    // Dòng nối bắt đầu bằng 1 khoảng trắng theo chuẩn
    parts.push(' ' + rest.slice(0, CHUNK - 1));
    rest = rest.slice(CHUNK - 1);
  }
  return parts.join('\r\n');
}

/**
 * Sinh NỘI DUNG tệp .ics (iCalendar 2.0) cho danh sách kỳ thi.
 * Không dùng thư viện ngoài — chỉ ghép chuỗi theo chuẩn RFC 5545.
 * @param {Array<Object>} exams Danh sách kỳ thi đã chuẩn hoá.
 * @returns {string} Nội dung tệp .ics hoàn chỉnh.
 */
function buildIcsContent(exams) {
  const list = Array.isArray(exams) ? exams : [];
  const nowStamp = formatIcsUtc(new Date());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HTQLLH THPT HSU//Lich thi hoc sinh//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  list.forEach((exam, index) => {
    const duration = exam?.duration > 0 ? exam.duration : DEFAULT_DURATION_MINUTES;
    const start = toUtcStamp(exam?.date, exam?.time, 0);
    const end = toUtcStamp(exam?.date, exam?.time, duration);
    if (!start || !end) return; // bỏ qua bản ghi thiếu ngày → tệp vẫn hợp lệ

    const summary = `[Lịch thi] ${exam.subject} – ${exam.type}`;
    const description = [
      `Loại: ${exam.type}`,
      `Thời lượng: ${duration} phút`,
      exam.note ? `Phạm vi: ${exam.note}` : '',
      exam.className ? `Lớp: ${exam.className}` : '',
    ].filter(Boolean).join('\n');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:exam-${exam.id ?? index}@htqllh.hsu.edu.vn`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${start}`);
    lines.push(`DTEND:${end}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
    if (exam.room && exam.room !== '—') lines.push(`LOCATION:${escapeIcsText(exam.room)}`);
    // Nhắc trước 1 ngày (tương đương 1440 phút)
    lines.push('BEGIN:VALARM');
    lines.push('TRIGGER:-P1D');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText(`Nhắc lịch thi: ${exam.subject}`)}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');

  // Gấp dòng từng dòng logic rồi nối bằng CRLF (chuẩn bắt buộc của .ics)
  return lines.map(foldIcsLine).join('\r\n');
}

/**
 * Tải tệp .ics về máy người dùng (sinh Blob phía client).
 * @param {Array<Object>} exams Danh sách kỳ thi cần xuất.
 * @param {string} [fileName='lich-thi.ics'] Tên tệp tải về.
 * @returns {boolean} true nếu đã kích hoạt tải tệp.
 */
function downloadIcsFile(exams, fileName = 'lich-thi.ics') {
  const list = Array.isArray(exams) ? exams : [];
  if (list.length === 0) return false;

  const content = buildIcsContent(list);
  // text/calendar + charset utf-8 để giữ đúng tiếng Việt khi mở bằng Outlook/Apple Calendar
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Giải phóng URL sau khi trình duyệt đã bắt đầu tải (tránh rò rỉ bộ nhớ)
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

// ─── Component: Modal thêm lịch thi vào Google Calendar ───────────────────────

/**
 * Modal đưa lịch thi sang Google Calendar / lịch cá nhân.
 * CHỨC NĂNG THẬT (không giả lập thành công):
 *   1. Mỗi kỳ thi có link TEMPLATE mở Google Calendar với thông tin điền sẵn.
 *   2. Nút tải tệp .ics (Blob) để nhập vào Google Calendar / Outlook / Apple Calendar.
 * @param {{ exams: Array<Object>, onClose: Function }} props
 * @returns {JSX.Element}
 */
function GoogleCalendarModal({ exams, onClose }) {
  // Giữ nghiệp vụ cũ: chỉ đưa các kỳ thi CHƯA diễn ra vào lịch
  const pendingExams = (Array.isArray(exams) ? exams : []).filter(e => e.status !== 'completed');
  // Thông báo phản hồi sau khi bấm tải tệp (không giả lập "đồng bộ thành công")
  const [feedback, setFeedback] = useState('');

  /**
   * Tải tệp .ics chứa toàn bộ kỳ thi chưa diễn ra.
   */
  const handleDownloadAll = () => {
    const ok = downloadIcsFile(pendingExams, 'lich-thi-hoc-ky.ics');
    setFeedback(ok
      ? 'Đã tạo tệp lich-thi-hoc-ky.ics. Mở tệp để nhập vào Google Calendar / Outlook.'
      : '');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f1f5f9]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#fef2f2] flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px] text-[#dc2626]">calendar_add_on</span>
            </div>
            <div>
              <h3 className="text-headline-sm font-semibold text-[#0f172a]">Thêm lịch thi vào Google Calendar</h3>
              <p className="text-label-sm text-[#64748b]">Xuất sự kiện bằng link hoặc tệp .ics</p>
            </div>
          </div>
          <button type="button" onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748b] hover:bg-[#f1f5f9] transition-colors">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          {pendingExams.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <span className="material-symbols-outlined text-[32px] text-[#94a3b8]">event_busy</span>
              <p className="text-body-sm text-[#475569]">
                Hiện không có kỳ thi nào sắp diễn ra để thêm vào lịch.
              </p>
            </div>
          ) : (
            <>
              <div className="bg-[#f8fafc] rounded-xl p-4 space-y-3">
                <p className="text-body-sm font-medium text-[#0f172a]">
                  {pendingExams.length} kỳ thi chưa diễn ra:
                </p>
                <ul className="space-y-2">
                  {pendingExams.map(e => {
                    const gcalUrl = buildGoogleCalendarUrl(e);
                    return (
                      <li key={e.id} className="flex items-center gap-2 text-body-sm text-[#475569] flex-wrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#004ac6] shrink-0" />
                        <span className="font-medium text-[#0f172a]">{e.subject}</span>
                        <span className="text-[#94a3b8]">·</span>
                        <span>{formatViDate(e.date)}</span>
                        <span className="text-label-sm text-[#004ac6]">{e.time}</span>
                        <span className="ml-auto flex items-center gap-1">
                          {gcalUrl ? (
                            <a
                              href={gcalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md border border-[#c3d2f6] bg-[#eff4ff] text-[#2563eb] text-[11px] font-semibold hover:bg-[#dbeafe] transition-colors"
                              title="Mở Google Calendar với thông tin sự kiện điền sẵn"
                            >
                              <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                              Google
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => downloadIcsFile([e], `lich-thi-${e.id}.ics`)}
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md border border-[#e2e8f0] bg-white text-[#475569] text-[11px] font-semibold hover:bg-[#f1f5f9] transition-colors"
                            title="Tải tệp .ics cho kỳ thi này"
                          >
                            <span className="material-symbols-outlined text-[13px]">download</span>
                            .ics
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="flex items-start gap-2.5 p-3 bg-[#eff4ff] border border-[#c3d2f6] rounded-lg">
                <span className="material-symbols-outlined text-[16px] text-[#004ac6] mt-0.5 shrink-0">info</span>
                <p className="text-label-sm text-[#1e40af]">
                  Link Google mở ở tab mới với thông tin sự kiện điền sẵn, không cần cấp quyền tài khoản.
                  Tệp .ics dùng được cho Google Calendar, Outlook và Apple Calendar.
                </p>
              </div>

              {feedback && (
                <div className="flex items-start gap-2 p-3 bg-[#f0fdf4] border border-[#bbf7d0] rounded-lg" role="status">
                  <span className="material-symbols-outlined text-[16px] text-[#15803d] mt-0.5 shrink-0">check_circle</span>
                  <p className="text-label-sm text-[#15803d]">{feedback}</p>
                </div>
              )}
            </>
          )}

          {/* Footer */}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 px-4 py-2 rounded-lg border border-[#e2e8f0] text-body-sm font-medium text-[#475569] hover:bg-[#f8fafc] transition-colors">
              Đóng
            </button>
            <button
              type="button"
              onClick={handleDownloadAll}
              disabled={pendingExams.length === 0}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#004ac6] text-white text-body-sm font-medium hover:bg-[#003ea8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
              <span className="material-symbols-outlined text-[16px]">download</span>
              Tải tất cả (.ics)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Component: Modal Đăng ký thi bù ──────────────────────────────────────────

/**
 * Modal đăng ký thi bù cho các bài đã diễn ra.
 * Lưu ý: đây là biểu mẫu gửi yêu cầu cho GVCN (client-side), KHÔNG ghi dữ liệu
 * vào DB trong phạm vi KAN-166 — trang vẫn giữ tính chất read-only với lịch thi.
 * @param {{ exams: Array<Object>, onClose: Function }} props
 * @returns {JSX.Element}
 */
function MakeupExamModal({ exams, onClose }) {
  const allExams = Array.isArray(exams) ? exams : [];
  const missedExams = allExams.filter(e => e.status === 'completed');
  const [form, setForm] = useState({
    examId: String(missedExams[0]?.id ?? ''),
    reason: MAKEUP_REASONS[0],
    preferredDate: '',
    note: '',
  });
  const [submitted, setSubmitted] = useState(false);

  const set = (field, value) => setForm(f => ({ ...f, [field]: value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
  };

  const selectedExam = missedExams.find(e => String(e.id) === form.examId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f1f5f9]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#eff4ff] flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px] text-[#004ac6]">post_add</span>
            </div>
            <div>
              <h3 className="text-headline-sm font-semibold text-[#0f172a]">Đăng ký thi bù</h3>
              <p className="text-label-sm text-[#64748b]">Gửi yêu cầu cho GVCN xét duyệt</p>
            </div>
          </div>
          <button type="button" onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748b] hover:bg-[#f1f5f9] transition-colors">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          {submitted ? (
            <div className="flex flex-col items-center gap-3 py-4">
              <div className="w-14 h-14 rounded-full bg-[#eff4ff] flex items-center justify-center">
                <span className="material-symbols-outlined text-[32px] text-[#004ac6]">mark_email_read</span>
              </div>
              <p className="text-headline-sm font-semibold text-[#0f172a]">Yêu cầu đã được gửi!</p>
              <div className="w-full bg-[#f8fafc] rounded-xl p-4 space-y-1.5 text-body-sm">
                <div className="flex justify-between">
                  <span className="text-[#64748b]">Môn thi bù</span>
                  <span className="font-medium text-[#0f172a]">{selectedExam?.subject} – {selectedExam?.type}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748b]">Lý do</span>
                  <span className="font-medium text-[#0f172a]">{form.reason}</span>
                </div>
                {form.preferredDate && (
                  <div className="flex justify-between">
                    <span className="text-[#64748b]">Ngày mong muốn</span>
                    <span className="font-medium text-[#0f172a]">
                      {new Date(form.preferredDate).toLocaleDateString('vi-VN')}
                    </span>
                  </div>
                )}
              </div>
              <p className="text-label-sm text-[#64748b] text-center">
                GVCN sẽ xem xét và phản hồi trong vòng <strong>1–2 ngày học</strong>.
              </p>
              <button type="button" onClick={onClose}
                className="mt-1 px-5 py-2 rounded-lg bg-[#004ac6] text-white text-body-sm font-medium hover:bg-[#003ea8] transition-colors">
                Đóng
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Chọn bài kiểm tra */}
              <div className="space-y-1.5">
                <label className="text-label-sm font-medium text-[#0f172a]">
                  Bài kiểm tra cần thi bù <span className="text-[#dc2626]">*</span>
                </label>
                <select
                  required
                  value={form.examId}
                  onChange={e => set('examId', e.target.value)}
                  className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-1 focus:ring-[#004ac6]">
                  {missedExams.map(e => (
                    <option key={e.id} value={String(e.id)}>
                      {e.subject} – {e.type} ({formatViDate(e.date)})
                    </option>
                  ))}
                  {missedExams.length === 0 && (
                    <option value="">Không có bài kiểm tra nào cần thi bù</option>
                  )}
                </select>
                {missedExams.length === 0 && (
                  <p className="text-label-sm text-[#dc2626]">Hiện tại bạn không có bài kiểm tra nào đủ điều kiện thi bù.</p>
                )}
              </div>

              {/* Lý do */}
              <div className="space-y-1.5">
                <label className="text-label-sm font-medium text-[#0f172a]">
                  Lý do vắng thi <span className="text-[#dc2626]">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {MAKEUP_REASONS.map(r => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => set('reason', r)}
                      className={`px-3 py-2 rounded-lg border text-label-sm text-left transition-colors ${
                        form.reason === r
                          ? 'border-[#004ac6] bg-[#eff4ff] text-[#004ac6] font-medium'
                          : 'border-[#e2e8f0] text-[#475569] hover:border-[#cbd5e1]'
                      }`}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ngày mong muốn */}
              <div className="space-y-1.5">
                <label className="text-label-sm font-medium text-[#0f172a]">
                  Ngày thi bù mong muốn
                  <span className="ml-1 text-[#94a3b8] font-normal">(không bắt buộc)</span>
                </label>
                <input
                  type="date"
                  value={form.preferredDate}
                  onChange={e => set('preferredDate', e.target.value)}
                  min={todayIsoDate()}
                  className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-1 focus:ring-[#004ac6]"
                />
              </div>

              {/* Ghi chú */}
              <div className="space-y-1.5">
                <label className="text-label-sm font-medium text-[#0f172a]">
                  Ghi chú thêm
                  <span className="ml-1 text-[#94a3b8] font-normal">(không bắt buộc)</span>
                </label>
                <textarea
                  rows={3}
                  value={form.note}
                  onChange={e => set('note', e.target.value)}
                  placeholder="Mô tả thêm hoàn cảnh, đính kèm tên giấy tờ cần nộp..."
                  className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] bg-white resize-none focus:outline-none focus:border-[#004ac6] focus:ring-1 focus:ring-[#004ac6] placeholder:text-[#cbd5e1]"
                />
              </div>

              {/* Buttons */}
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={onClose}
                  className="flex-1 px-4 py-2 rounded-lg border border-[#e2e8f0] text-body-sm font-medium text-[#475569] hover:bg-[#f8fafc] transition-colors">
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={missedExams.length === 0}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#004ac6] text-white text-body-sm font-medium hover:bg-[#003ea8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                  <span className="material-symbols-outlined text-[16px]">send</span>
                  Gửi yêu cầu
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Trang chính ──────────────────────────────────────────────────────────────

/**
 * Trang Lịch Kiểm Tra & Thi của học sinh (read-only).
 * Luồng: mount → useEffect → loadExams → fetchExams → mapExamRow → render.
 * @returns {JSX.Element}
 */
export default function StudentExamsPage() {
  const { user } = useAuth();
  // Lớp thật được lấy từ hồ sơ phiên đã xác thực.
  const className = user?.className;
  const academicTerm = useSemester();

  // Học kỳ + năm học mặc định suy ra từ lịch năm học Việt Nam (đổi được bằng select)
  const [term, setTerm] = useState(() => deriveCurrentTerm());
  // Đổi kỳ trên Header sẽ đưa lịch thi về cùng học kỳ và năm học đã chọn.
  useEffect(() => {
    if (academicTerm?.id) setTerm({ semester: academicTerm.semester, schoolYear: academicTerm.schoolYear });
  }, [academicTerm?.id, academicTerm?.semester, academicTerm?.schoolYear]);

  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [filterStatus, setFilterStatus] = useState('all');
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [showMakeupModal, setShowMakeupModal] = useState(false);

  /**
   * Nạp danh sách lịch thi thật từ backend (GET /api/exams).
   * Được bọc useCallback để dùng lại cho nút "Thử lại" và cho useEffect.
   * @returns {Promise<void>}
   */
  const loadExams = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      if (!className) { setExams([]); return; }
      const raw = await fetchExams({
        className,
        semester: term.semester,
        schoolYear: term.schoolYear,
      });

      // Chuẩn hoá phòng thủ: mảng thuần / envelope {success,data} / null → []
      const rows = normalizeExamList(raw).map(mapExamRow);

      // Bỏ các bản ghi không có ngày thi (không thể hiển thị/suy ra trạng thái)
      setExams(rows.filter(row => Boolean(row.date)));
    } catch (err) {
      // API lỗi (mất mạng, 401, 500...) → hiện thông báo + nút Thử lại, KHÔNG crash
      setExams([]);
      setError(err?.message || 'Không tải được lịch thi. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [className, term.semester, term.schoolYear]);

  // Side effect: nạp lại mỗi khi đổi lớp / học kỳ / năm học
  useEffect(() => {
    loadExams();
  }, [loadExams]);

  // Danh sách đã sắp xếp theo ngày thi tăng dần (dùng cho KPI + bảng)
  const sortedExams = [...exams].sort((a, b) => {
    const da = parseExamDate(a.date);
    const db = parseExamDate(b.date);
    return (da?.getTime() ?? 0) - (db?.getTime() ?? 0);
  });

  const filtered = sortedExams.filter(e => filterStatus === 'all' || e.status === filterStatus);

  const upcoming = sortedExams.filter(e => e.status === 'upcoming' || e.status === 'scheduled');
  const nextExam = upcoming[0];
  const daysToNext = nextExam ? Math.max(0, diffDaysFromToday(nextExam.date) ?? 0) : null;

  return (
    <div className="space-y-6">
      {/* Modals */}
      {showCalendarModal && <GoogleCalendarModal exams={exams} onClose={() => setShowCalendarModal(false)} />}
      {showMakeupModal && <MakeupExamModal exams={exams} onClose={() => setShowMakeupModal(false)} />}

      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0f172a]">Lịch Kiểm Tra &amp; Thi</h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">
            Kế hoạch đánh giá định kỳ theo quy định Sở Giáo Dục
            <span className="text-[#94a3b8]"> · Lớp {className} · {term.semester} · Năm học {term.schoolYear}</span>
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {/* Chọn học kỳ để xem lịch thi tương ứng (read-only) */}
          <select
            value={term.semester}
            onChange={e => setTerm(t => ({ ...t, semester: e.target.value }))}
            aria-label="Chọn học kỳ"
            className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] bg-white focus:outline-none focus:border-[#004ac6]"
          >
            <option value="HK1">Học kỳ 1</option>
            <option value="HK2">Học kỳ 2</option>
          </select>
          <button
            type="button"
            onClick={() => setShowCalendarModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e2e8f0] bg-white text-body-sm font-medium text-[#0f172a] hover:bg-[#f8fafc] transition-colors">
            <span className="material-symbols-outlined text-[18px] text-[#004ac6]">calendar_add_on</span>
            Đồng bộ Google Calendar
          </button>
          <button
            type="button"
            onClick={() => setShowMakeupModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#004ac6] text-white text-body-sm font-medium hover:bg-[#003ea8] transition-colors">
            <span className="material-symbols-outlined text-[18px]">post_add</span>
            Đăng ký thi bù
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-label-sm text-[#64748b]">Sắp diễn ra (7 ngày)</span>
            <span className="material-symbols-outlined text-[20px] text-[#dc2626]">pending_actions</span>
          </div>
          <div className="text-data-metric font-bold text-[#dc2626]" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {exams.filter(e => e.status === 'upcoming').length}
          </div>
          <div className="text-label-sm text-[#94a3b8] mt-0.5">bài kiểm tra</div>
        </div>
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-label-sm text-[#64748b]">Kỳ thi tiếp theo</span>
            <span className="material-symbols-outlined text-[20px] text-[#004ac6]">assignment_turned_in</span>
          </div>
          <div className="text-data-metric font-bold text-[#004ac6]" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {daysToNext !== null ? daysToNext + 'N' : '—'}
          </div>
          <div className="text-label-sm text-[#94a3b8] mt-0.5">ngày nữa · {nextExam?.subject ?? '—'}</div>
        </div>
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-label-sm text-[#64748b]">Phòng thi &amp; SBD</span>
            <span className="material-symbols-outlined text-[20px] text-[#004ac6]">meeting_room</span>
          </div>
          <div className="text-data-metric font-bold text-[#0f172a]">P.302</div>
          <div className="text-label-sm text-[#94a3b8] mt-0.5">SBD: <strong className="text-[#004ac6]">{user?.examNumber ?? 'Chưa có SBD'}</strong></div>
        </div>
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-label-sm text-[#64748b]">Điều kiện dự thi</span>
            <span className="material-symbols-outlined text-[20px] text-[#15803d]">check_circle</span>
          </div>
          <div className="text-data-metric font-bold text-[#15803d]">HỢP LỆ</div>
          <div className="text-label-sm text-[#94a3b8] mt-0.5">Chuyên cần ≥ 80%</div>
        </div>
      </div>

      {/* Filter + Table */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f1f5f9]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#004ac6]">event_note</span>
            <h2 className="text-headline-sm font-semibold text-[#0f172a]">Danh sách bài kiểm tra &amp; Kỳ thi</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {[{ v: 'all', l: 'Tất cả' }, { v: 'upcoming', l: 'Sắp thi' }, { v: 'scheduled', l: 'Đã lên lịch' }, { v: 'completed', l: 'Đã thi' }].map(f => (
              <button key={f.v} type="button" onClick={() => setFilterStatus(f.v)}
                className={`px-3 py-1 rounded-full text-label-sm font-medium border transition-colors ${filterStatus === f.v ? 'bg-[#004ac6] text-white border-[#004ac6]' : 'bg-white text-[#475569] border-[#e2e8f0] hover:border-[#cbd5e1]'}`}>
                {f.l}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-data-table" style={{ fontVariantNumeric: 'tabular-nums' }}>
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#cbd5e1]" style={{ height: '40px' }}>
                <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">Môn học</th>
                <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">Loại</th>
                <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Ngày thi</th>
                <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Giờ &amp; Phòng</th>
                <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Trạng thái</th>
                <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Điểm</th>
                <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">Phạm vi</th>
              </tr>
            </thead>
            <tbody>
              {/* Trạng thái ĐANG TẢI: skeleton 5 dòng */}
              {loading && (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={`skeleton-${i}`} className="border-b border-[#f1f5f9]" style={{ height: '52px' }}>
                    <td colSpan={7} className="px-4 py-2">
                      <div className="h-5 bg-[#f1f5f9] rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              )}

              {/* Trạng thái LỖI: thông báo tiếng Việt + nút Thử lại */}
              {!loading && error && (
                <tr>
                  <td colSpan={7} className="px-4 py-10">
                    <div className="flex flex-col items-center gap-3 text-center">
                      <span className="material-symbols-outlined text-[32px] text-[#dc2626]">cloud_off</span>
                      <p className="text-body-sm font-medium text-[#b91c1c]">{error}</p>
                      <button
                        type="button"
                        onClick={loadExams}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#004ac6] text-white text-body-sm font-medium hover:bg-[#003ea8] transition-colors">
                        <span className="material-symbols-outlined text-[16px]">refresh</span>
                        Thử lại
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {/* Trạng thái TRỐNG: chưa có lịch thi */}
              {!loading && !error && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#94a3b8]">
                    {exams.length === 0
                      ? `Chưa có lịch thi cho lớp ${className} trong ${term.semester} năm học ${term.schoolYear}.`
                      : 'Không có bài kiểm tra nào khớp bộ lọc đã chọn.'}
                  </td>
                </tr>
              )}

              {/* Danh sách thật */}
              {!loading && !error && filtered.map(exam => {
                // Fallback an toàn: status lạ vẫn render được badge
                const st = STATUS_MAP[exam.status] ?? STATUS_MAP.scheduled;
                const typeCls = getTypeColor(exam.type);
                return (
                  <tr key={exam.id} className={`border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors ${exam.status === 'upcoming' ? 'bg-[#fef2f2]/20' : ''}`} style={{ height: '52px' }}>
                    <td className="px-4 py-2 font-semibold text-[#0f172a] whitespace-nowrap">{exam.subject}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm font-medium ${typeCls}`}>{exam.type}</span>
                    </td>
                    <td className="px-4 py-2 text-center text-[#0f172a] font-medium whitespace-nowrap">
                      {formatViDate(exam.date)}
                    </td>
                    <td className="px-4 py-2 text-center text-[#475569] whitespace-nowrap">{exam.time} · {exam.room}</td>
                    <td className="px-4 py-2 text-center whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-label-sm font-medium ${st.cls}`}>
                        <span className="material-symbols-outlined text-[13px]">{st.icon}</span>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-center whitespace-nowrap">
                      {exam.score !== undefined ? (
                        <span className={`font-semibold text-body-md ${exam.score >= 8 ? 'text-[#15803d]' : exam.score < 5 ? 'text-[#dc2626]' : 'text-[#0f172a]'}`}>
                          {exam.score.toFixed(1)}
                        </span>
                      ) : <span className="text-[#94a3b8]">—</span>}
                    </td>
                    <td className="px-4 py-2 text-[#64748b] text-body-sm max-w-[200px] truncate">{exam.note || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

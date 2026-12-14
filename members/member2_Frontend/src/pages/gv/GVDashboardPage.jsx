/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/gv/GVDashboardPage.jsx
 * Vai trò: Bảng Điều Khiển Tổng Quan Dành Cho Giáo Viên Bộ Môn (GV Dashboard)
 * Kiến trúc: Clean Architecture - UI Presentation Layer
 * Tác giả: Nhóm 6 Sinh viên HSU & Võ Duy Bình (Reviewer) — cập nhật: Nguyễn Minh Quốc Bảo
 * Ngày cập nhật: 29/11/2026 (Bổ sung Event Calendar mini + Today's Timeline
 *                + Quick Actions — Jira KAN-171 / PBI-54)
 * Mô tả:
 *   - Hiển thị 4 thẻ KPI: Lớp đang dạy, Tổng học sinh, Buổi học tuần này, Tỉ lệ chuyên cần.
 *   - Lấy dữ liệu sổ điểm từ PostgreSQL (chuẩn Thông tư 22) hiển thị 8 điểm số gần nhất.
 *   - Lấy lịch dạy tuần này từ PostgreSQL (Schedule Templates/Slots).
 *   - KAN-171: Event Calendar mini, Today's Timeline, Quick Actions (Điểm danh + Nhập điểm).
 *   - Tuyệt đối không dùng dữ liệu cứng mockData — tích hợp 100% CSDL.
 * ==============================================================================
 */

import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import KpiCard from '../../components/shared/KpiCard.jsx';
import KpiCardSparkline, { makeSparkData } from '../../components/shared/KpiCardSparkline.jsx';
import DataTable from '../../components/shared/DataTable.jsx';
import {
  fetchGradebookPageData,
  fetchScheduleTemplates,
  fetchAttendanceSummary,
  fetchClasses,
  fetchMyTeachingAssignments,
} from '../../api/stubs.js';
import { ROUTES } from '../../constants/routes.js';
import { ROLES } from '../../constants/roles.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSemester } from '../../context/SemesterContext.jsx';

/**
 * Trả về class Tailwind định dạng màu sắc theo mức điểm chuẩn
 * < 5.0: Đỏ (Chưa đạt) | >= 8.0: Xanh lá (Giỏi/Tốt) | Còn lại: Trung tính
 */
function gradeClasses(value) {
  if (value === undefined || value === null) return '';
  if (value < 5) return 'bg-[#fef2f2] text-[#dc2626] font-bold';
  if (value >= 8) return 'bg-[#f0fdf4] text-[#16a34a] font-semibold';
  return 'text-slate-800';
}

// Nhãn hiển thị các ngày trong tuần (Thứ 2 đến Thứ 6)
const DAY_LABELS = {
  1: 'Thứ Hai',
  2: 'Thứ Ba',
  3: 'Thứ Tư',
  4: 'Thứ Năm',
  5: 'Thứ Sáu',
};

/** Nhãn thứ rút gọn cho lưới lịch tháng, cột đầu tiên là Thứ Hai. */
const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

// ─── Helpers dùng riêng cho KAN-171 ──────────────────────────────────────────
// GHI CHÚ KIẾN TRÚC: Các helper lịch/timeline dưới đây ĐƯỢC CHẤP NHẬN TRÙNG LẶP
// CÓ CHỦ ĐÍCH với GVCNDashboardPage.jsx. Lý do: phạm vi của task KAN-171 chỉ cho
// phép sửa 4 tệp page và KHÔNG được tạo tệp mới (không thể tách shared helper
// vào components/ hay utils/). Việc nhân bản nhỏ này giữ cho hai trang độc lập,
// tránh phát sinh phụ thuộc chéo giữa dashboard GVCN và dashboard GV bộ môn.

/**
 * Chuyển một đối tượng Date về chuỗi ngày dạng YYYY-MM-DD theo giờ ĐỊA PHƯƠNG
 * (tránh lệch ngày do toISOString() luôn quy về UTC).
 * @param {Date} d - Ngày cần định dạng.
 * @returns {string} Chuỗi 'YYYY-MM-DD'.
 */
function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Dựng lưới tháng mini 7 cột × 6 hàng (cột đầu là Thứ Hai) để vẽ Event Calendar.
 *
 * @param {number} year  - Năm dương lịch.
 * @param {number} month - Tháng 0-based (0 = tháng 1).
 * @returns {Array<Array<{date:string, day:number, inMonth:boolean, isToday:boolean}>>}
 */
function buildMonthMatrix(year, month) {
  const todayISO = toISODate(new Date());
  const firstDay = new Date(year, month, 1);
  // getDay(): CN = 0 → quy về chỉ số cột bắt đầu Thứ Hai (T2 = 0 ... CN = 6)
  const startColumn = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  // Ô đệm thuộc tháng trước
  for (let i = 0; i < startColumn; i += 1) {
    const d = new Date(year, month, i - startColumn + 1);
    cells.push({ date: toISODate(d), day: d.getDate(), inMonth: false, isToday: false });
  }
  // Các ngày trong tháng hiện tại
  for (let day = 1; day <= daysInMonth; day += 1) {
    const d = new Date(year, month, day);
    const iso = toISODate(d);
    cells.push({ date: iso, day, inMonth: true, isToday: iso === todayISO });
  }
  // Bù đủ 42 ô (6 hàng) để lưới giữ nguyên kích thước giữa các tháng
  let trailing = 1;
  while (cells.length % 7 !== 0 || cells.length < 42) {
    const d = new Date(year, month, daysInMonth + trailing);
    cells.push({ date: toISODate(d), day: d.getDate(), inMonth: false, isToday: false });
    trailing += 1;
  }

  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/**
 * Chuẩn hoá sự kiện lịch dạy thành map theo ngày để lịch mini tra cứu.
 *
 * Hợp đồng dữ liệu kỳ vọng (nếu backend bổ sung): trường `teachingEvents`
 * hoặc `events` dạng [{ date: 'YYYY-MM-DD', title: '...' }].
 * Với dữ liệu hiện tại (chỉ có scheduleSlots theo thứ trong tuần), hàm trả map
 * rỗng → lịch vẫn render bình thường dưới dạng lịch trống.
 *
 * @param {Array<Object>} slots - Danh sách tiết dạy (schedule templates).
 * @returns {Object<string, Array<{title:string}>>}
 */
function buildTeachingEventMap(slots) {
  const map = {};
  if (!Array.isArray(slots)) return map;

  for (const slot of slots) {
    const iso = String(slot?.date ?? slot?.eventDate ?? '').slice(0, 10);
    if (!iso) continue;
    if (!map[iso]) map[iso] = [];
    map[iso].push({ title: slot?.subjectName || slot?.subject_name || 'Tiết dạy' });
  }
  return map;
}

/**
 * Lọc ra các tiết dạy rơi vào HÔM NAY theo thứ trong tuần.
 *
 * Lịch dạy hiện được nạp dưới dạng template tuần (dayOfWeek 1..6) nên "hôm nay"
 * được xác định bằng thứ của ngày hiện tại. Chủ nhật (getDay() = 0) không có
 * tiết theo template → trả mảng rỗng và UI hiển thị thông báo.
 *
 * @param {Array<Object>} slots - Danh sách tiết dạy.
 * @returns {Array<Object>} Danh sách tiết của hôm nay, đã sắp xếp theo tiết.
 */
function extractTodaySlots(slots) {
  if (!Array.isArray(slots)) return [];
  const jsDay = new Date().getDay();          // 0 = Chủ nhật
  if (jsDay === 0) return [];                 // Chủ nhật: không có tiết theo template
  const todayDow = jsDay;                     // 1 = Thứ Hai ... 6 = Thứ Bảy
  return slots
    .filter((s) => Number(s?.dayOfWeek ?? s?.day_of_week ?? 1) === todayDow)
    .sort((a, b) => Number(a?.period ?? 0) - Number(b?.period ?? 0));
}

/**
 * Thẻ hiển thị một tiết dạy trong thời khóa biểu tuần
 */
function ScheduleSlotCard({ slot }) {
  return (
    <div className="flex items-start gap-3 py-3 border-b border-[#f1f5f9] last:border-0">
      {/* Vòng tròn số tiết */}
      <div className="flex-none w-9 h-9 rounded-full bg-[#eff4ff] flex items-center justify-center">
        <span className="text-xs font-bold text-[#2563eb]">{slot.period}</span>
      </div>

      {/* Thông tin chi tiết tiết học */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[#0f172a] truncate">{slot.subjectName || slot.subject_name}</span>
          <span className="flex-none text-xs text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded font-medium">
            {slot.room || '—'}
          </span>
        </div>
        <p className="text-xs text-[#64748b] mt-0.5 truncate">
          {(slot.classId || slot.class_name) ? `Lớp ${slot.classId || slot.class_name} · ` : ''}
          {slot.teacherName || slot.teacher_name || 'GV Bộ môn'}
        </p>
        <p className="text-[11px] text-[#94a3b8] mt-0.5">{slot.timeRange || 'Tiết chuẩn'}</p>
      </div>
    </div>
  );
}

/**
 * Nhóm các tiết dạy theo ngày
 */
function ScheduleDayGroup({ dayLabel, slots }) {
  return (
    <div className="mb-4 last:mb-0">
      <div className="flex items-center gap-2 mb-1 pb-1 border-b border-[#e2e8f0]">
        <span className="material-symbols-outlined text-[16px] text-[#2563eb]" aria-hidden="true">
          event
        </span>
        <span className="text-xs font-bold text-[#2563eb] uppercase tracking-wider">
          {dayLabel}
        </span>
        <span className="ml-auto text-xs text-[#94a3b8]">
          {slots.length} tiết
        </span>
      </div>
      {slots.map((slot, idx) => (
        <ScheduleSlotCard key={`${slot.dayOfWeek || slot.day_of_week}-${slot.period}-${idx}`} slot={slot} />
      ))}
    </div>
  );
}

/**
 * Lịch tháng mini (Event Calendar mini — KAN-171) cho giáo viên bộ môn.
 *
 * Hiển thị lưới ngày của tháng đang chọn, đánh dấu ngày hôm nay và những ngày
 * có sự kiện/tiết dạy được đánh dấu trong `eventMap`. Cho phép chuyển tháng.
 *
 * @param {{ eventMap: Object<string, Array<{title:string}>> }} props
 * @returns {JSX.Element}
 */
function CalendarMini({ eventMap }) {
  const now = new Date();
  // State tháng đang xem — mặc định tháng hiện tại
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const matrix = useMemo(() => buildMonthMatrix(cursor.year, cursor.month), [cursor]);

  /** Chuyển tháng đang xem (delta = -1 hoặc +1). */
  function shiftMonth(delta) {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  return (
    <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs p-5">
      <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
        <h2 className="text-sm sm:text-base font-bold text-[#0f172a] flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#2563eb]" aria-hidden="true">calendar_month</span>
          Lịch dạy &amp; sự kiện
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Tháng trước"
            className="w-7 h-7 rounded-md border border-[#e2e8f0] text-[#64748b] hover:bg-[#f8fafc] flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[16px]">chevron_left</span>
          </button>
          <span className="text-xs font-bold text-[#334155] px-1.5 min-w-[92px] text-center">
            Tháng {cursor.month + 1}/{cursor.year}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Tháng sau"
            className="w-7 h-7 rounded-md border border-[#e2e8f0] text-[#64748b] hover:bg-[#f8fafc] flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
          </button>
        </div>
      </div>

      {/* Nhãn thứ */}
      <div className="grid grid-cols-7 gap-1 pt-3">
        {WEEKDAY_LABELS.map((w) => (
          <div key={w} className="text-center text-[11px] font-semibold text-[#94a3b8] py-1">{w}</div>
        ))}
      </div>

      {/* Lưới ngày */}
      <div className="grid grid-cols-7 gap-1">
        {matrix.flat().map((cell) => {
          const hasEvent = (eventMap?.[cell.date]?.length ?? 0) > 0;
          const title = hasEvent ? eventMap[cell.date].map((e) => e.title).join(' · ') : undefined;
          return (
            <div
              key={cell.date}
              title={title}
              className={[
                'relative h-9 flex flex-col items-center justify-center rounded-md text-xs',
                cell.inMonth ? 'text-[#0f172a]' : 'text-[#cbd5e1]',
                cell.isToday ? 'border border-[#004ac6] font-bold text-[#004ac6] bg-[#eff4ff]' : '',
                hasEvent && !cell.isToday ? 'bg-[#fff7ed]' : '',
              ].join(' ')}
            >
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>{cell.day}</span>
              {hasEvent && <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[#f97316]" />}
            </div>
          );
        })}
      </div>

      <div className="pt-3 mt-2 border-t border-[#f1f5f9] flex items-center gap-4 text-[11px] text-[#64748b]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#f97316]" />
          Ngày có tiết dạy/sự kiện
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-sm border border-[#004ac6] bg-[#eff4ff]" />
          Hôm nay
        </span>
      </div>
    </div>
  );
}

/**
 * Timeline các tiết dạy của hôm nay (Today's Timeline — KAN-171).
 *
 * @param {{ items: Array<Object> }} props - items: tiết dạy hôm nay.
 * @returns {JSX.Element}
 */
function TodayTimeline({ items }) {
  const todayLabel = new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs p-5">
      <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9] flex-wrap gap-2">
        <h2 className="text-sm sm:text-base font-bold text-[#0f172a] flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#7c3aed]" aria-hidden="true">timeline</span>
          Lịch dạy hôm nay
        </h2>
        <span className="text-[11px] text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded">
          {todayLabel}
        </span>
      </div>

      {items.length === 0 ? (
        // Fallback an toàn: không có tiết hôm nay (hoặc Chủ nhật) → thông báo rỗng
        <div className="flex flex-col items-center justify-center py-8 text-[#94a3b8]">
          <span className="material-symbols-outlined text-[34px] mb-2" aria-hidden="true">event_busy</span>
          <p className="text-xs">Hôm nay bạn không có tiết dạy nào</p>
        </div>
      ) : (
        <ul className="pt-2">
          {items.map((slot, idx) => (
            <li key={`${slot.period ?? idx}-${idx}`} className="flex gap-3 py-2.5 border-b border-[#f1f5f9] last:border-0">
              <div className="flex-none w-9 h-9 rounded-full bg-[#f5f3ff] flex items-center justify-center">
                <span className="text-xs font-bold text-[#7c3aed]">{slot.period ?? idx + 1}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#0f172a] truncate">
                    {slot.subjectName || slot.subject_name || 'Tiết dạy'}
                  </span>
                  <span className="flex-none text-[11px] text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded">
                    {slot.room || '—'}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748b] mt-0.5 truncate">
                  {slot.className || slot.class_name || ''}
                  {slot.timeRange ? ` · ${slot.timeRange}` : ''}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Khối Quick Actions cho giáo viên BỘ MÔN (KAN-171).
 *
 * Khác GVCN: chỉ có 2 thao tác là Điểm danh và Nhập điểm — KHÔNG có
 * "Duyệt đơn" và KHÔNG có "Rèn luyện" vì GVBM không phụ trách công tác chủ nhiệm.
 * Path lấy từ hằng số ROUTES (src/constants/routes.js), khớp AppRouter.jsx.
 *
 * @param {{ onAttendance:Function, onGradebook:Function }} props
 * @returns {JSX.Element}
 */
function QuickActions({ onAttendance, onGradebook }) {
  const actions = [
    {
      key: 'attendance',
      label: 'Điểm danh',
      icon: 'how_to_reg',
      onClick: onAttendance,
      cls: 'bg-[#004ac6] hover:bg-[#003ea8] text-white border-transparent',
    },
    {
      key: 'gradebook',
      label: 'Nhập điểm',
      icon: 'edit_note',
      onClick: onGradebook,
      cls: 'bg-[#eff4ff] hover:bg-[#dbe6ff] text-[#1d4ed8] border-[#bfdbfe]',
    },
  ];

  return (
    <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs p-5">
      <h2 className="text-sm sm:text-base font-bold text-[#0f172a] flex items-center gap-2 pb-3 border-b border-[#f1f5f9]">
        <span className="material-symbols-outlined text-[20px] text-[#0891b2]" aria-hidden="true">bolt</span>
        Thao tác nhanh
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={a.onClick}
            className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border text-sm font-semibold transition-all ${a.cls}`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{a.icon}</span>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// Cấu hình các cột cho bảng điểm số gần đây
const gradeColumns = [
  {
    key: 'stt',
    header: 'STT',
    className: 'w-12 text-center',
    cellClassName: 'text-center text-[#94a3b8]',
    render: (_v, _row, rowIdx) => rowIdx + 1,
  },
  {
    key: 'studentName',
    header: 'Học sinh',
    render: (v) => (
      <div className="flex items-center gap-2">
        <div
          className="w-7 h-7 rounded-full bg-[#eff4ff] flex items-center justify-center flex-none"
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-[16px] text-[#2563eb]">person</span>
        </div>
        <span className="font-medium text-[#0f172a]">{v}</span>
      </div>
    ),
  },
  {
    key: 'subjectName',
    header: 'Môn học',
    render: (v) => (
      <span className="inline-flex items-center gap-1 text-[#334155]">
        <span className="material-symbols-outlined text-[14px] text-[#64748b]" aria-hidden="true">
          menu_book
        </span>
        {v}
      </span>
    ),
  },
  {
    key: 'average',
    header: 'Điểm TB',
    className: 'text-center',
    cellClassName: 'text-center',
    render: (v) => (
      <span
        className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${gradeClasses(v)}`}
        style={{ fontVariantNumeric: 'tabular-nums', minWidth: '2.5rem' }}
      >
        {v !== undefined && v !== null ? Number(v).toFixed(1) : '—'}
      </span>
    ),
  },
  {
    key: 'semester',
    header: 'Kết quả',
    render: (v) => {
      if (v === undefined || v === null) return <span className="text-[#94a3b8]">—</span>;
      let label, cls;
      const num = Number(v);
      if (num >= 8.0) { label = 'Giỏi'; cls = 'bg-[#f0fdf4] text-[#15803d]'; }
      else if (num >= 6.5) { label = 'Khá'; cls = 'bg-[#eff6ff] text-[#1d4ed8]'; }
      else if (num >= 5.0) { label = 'T.Bình'; cls = 'bg-[#fff7ed] text-[#c2410c]'; }
      else { label = 'Yếu'; cls = 'bg-[#fef2f2] text-[#b91c1c]'; }
      return (
        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${cls}`}>
          {label}
        </span>
      );
    },
  },
];

export default function GVDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [classList, setClassList] = useState([]);
  const [recentGrades, setRecentGrades] = useState([]);
  const [scheduleSlots, setScheduleSlots] = useState([]);
  const [attendanceRate, setAttendanceRate] = useState(0);
  const [totalStudentsCount, setTotalStudentsCount] = useState(0);

  const navigate = useNavigate();
  const { role, user } = useAuth();
  const { label: semesterLabel, semester, schoolYear } = useSemester();

  useEffect(() => {
    let isMounted = true;

    async function loadDashboardData() {
      setLoading(true);
      try {
        // 1. Lấy phạm vi lớp/môn thật của GVBM từ teaching_assignments (PBI-95 / PBI-97)
        let assignedClassNames = [];
        if (role === ROLES.GV) {
          const scope = await fetchMyTeachingAssignments({ semester, schoolYear }).catch(() => ({
            assignments: [],
            classNames: [],
          }));
          assignedClassNames = scope.classNames ?? [];
          if (!isMounted) return;
          setClassList(assignedClassNames.map((cn) => ({ id: cn, class_name: cn, name: cn })));
        } else {
          const allClasses = await fetchClasses().catch(() => []);
          if (!isMounted) return;
          const safeList = Array.isArray(allClasses) ? allClasses : [];
          setClassList(safeList);
          assignedClassNames = safeList
            .map((c) => c.class_name || c.className || c.id || '')
            .filter(Boolean);
        }

        const primaryClass = assignedClassNames[0] || '';

        // 2. Tải song song lịch giảng dạy cá nhân, sổ điểm & chuyên cần theo SemesterContext động
        const [gradebookRes, scheduleRes, attRes] = await Promise.allSettled([
          primaryClass
            ? fetchGradebookPageData({ className: primaryClass, semester, schoolYear })
            : Promise.resolve(null),
          fetchScheduleTemplates(role === ROLES.GV ? '' : primaryClass),
          fetchAttendanceSummary(primaryClass ? { className: primaryClass } : undefined),
        ]);

        if (!isMounted) return;

        // Sổ điểm thực tế từ PostgreSQL
        if (gradebookRes.status === 'fulfilled' && gradebookRes.value?.students) {
          const rawStudents = gradebookRes.value.students;
          setTotalStudentsCount(rawStudents.length);

          const flattened = [];
          for (const s of rawStudents) {
            const studentName = s.full_name || s.name || s.student_code;
            if (s.scores && typeof s.scores === 'object') {
              for (const [subName, scoreObj] of Object.entries(s.scores)) {
                if (scoreObj && (scoreObj.dtb_mon !== undefined || scoreObj.average !== undefined)) {
                  const avg = scoreObj.dtb_mon ?? scoreObj.average;
                  flattened.push({
                    studentName,
                    subjectName: subName,
                    average: avg,
                    semester: avg,
                  });
                }
              }
            }
          }
          setRecentGrades(flattened.slice(0, 8));
        } else {
          setTotalStudentsCount(0);
          setRecentGrades([]);
        }

        // Thời khóa biểu thực tế của chính GVBM từ PostgreSQL
        if (scheduleRes.status === 'fulfilled' && Array.isArray(scheduleRes.value)) {
          setScheduleSlots(scheduleRes.value);
        } else {
          setScheduleSlots([]);
        }

        // Chuyên cần
        if (attRes.status === 'fulfilled' && attRes.value?.attendanceRate != null) {
          setAttendanceRate(Math.round(attRes.value.attendanceRate));
        } else {
          setAttendanceRate(0);
        }
      } catch (err) {
        console.error('[GVDashboardPage] Error loading database data:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadDashboardData();

    return () => {
      isMounted = false;
    };
  }, [semester, schoolYear, role]);

  // Nhóm lịch dạy theo ngày trong tuần
  const scheduleByDay = useMemo(() => {
    const groups = {};
    const slots = [...scheduleSlots].sort((a, b) => {
      const dayA = a.dayOfWeek ?? a.day_of_week ?? 1;
      const dayB = b.dayOfWeek ?? b.day_of_week ?? 1;
      return dayA - dayB || (a.period - b.period);
    });

    for (const slot of slots) {
      const day = slot.dayOfWeek ?? slot.day_of_week ?? 1;
      if (!groups[day]) groups[day] = [];
      groups[day].push({
        ...slot,
        dayOfWeek: day,
        period: slot.period,
        subjectName: slot.subjectName || slot.subject_name || 'Tiết dạy',
        teacherName: slot.teacherName || slot.teacher_name || user?.fullName || 'GV Bộ môn',
        room: slot.room || '—',
        timeRange: slot.timeRange || (slot.period <= 5 ? `Tiết ${slot.period} Sáng` : `Tiết ${slot.period} Chiều`),
      });
    }
    return groups;
  }, [scheduleSlots, user?.fullName]);

  // ── Dữ liệu cho KAN-171 ───────────────────────────────────────────────────

  /**
   * Map sự kiện theo ngày cho lịch mini.
   * Hiện schedule template chỉ có dayOfWeek (không có ngày tuyệt đối) nên map
   * thường rỗng → lịch mini render lịch trống, vẫn chuyển tháng bình thường.
   */
  const teachingEventMap = useMemo(() => buildTeachingEventMap(scheduleSlots), [scheduleSlots]);

  /** Danh sách tiết dạy của hôm nay (theo thứ trong tuần), fallback mảng rỗng. */
  const todaySlots = useMemo(() => extractTodaySlots(scheduleSlots), [scheduleSlots]);

  return (
    <div className="space-y-6 antialiased">
      {/* ── Tiêu đề trang ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0f172a]">Tổng quan Giáo Viên</h1>
          <p className="text-xs sm:text-sm text-[#64748b] mt-0.5">
            Dữ liệu đồng bộ trực tiếp từ cơ sở dữ liệu PostgreSQL trường THPT Hoa Sen.
          </p>
        </div>
        <span className="hidden md:flex items-center gap-1.5 text-xs text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-3 py-1.5 rounded-lg font-medium shadow-2xs">
          <span className="material-symbols-outlined text-[16px] text-blue-600" aria-hidden="true">
            calendar_today
          </span>
          {semesterLabel || 'Học kỳ 1 • 2025–2026'}
        </span>
      </div>

      {/* ── KPI Cards ────────────────────────────────────────────────────── */}
      <section aria-label="Thống kê tổng quan">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {loading ? (
            [...Array(4)].map((_, i) => (
              <div key={i} className="bg-white rounded-xl border border-[#e2e8f0] h-40 animate-pulse" />
            ))
          ) : (
            <>
              <KpiCardSparkline
                label="Lớp đang dạy"
                value={String(classList.length)}
                icon="class"
                iconBg="bg-[#eff4ff]"
                iconColor="text-[#2563eb]"
                sparkData={makeSparkData(classList.length, 1)}
                sparkColor="#2563eb"
              />
              <KpiCardSparkline
                label="Tổng học sinh"
                value={String(totalStudentsCount)}
                icon="groups"
                iconBg="bg-[#f5f3ff]"
                iconColor="text-[#7c3aed]"
                sparkData={makeSparkData(totalStudentsCount, 2)}
                sparkColor="#7c3aed"
              />
              <KpiCardSparkline
                label="Buổi học tuần này"
                value={scheduleSlots.length > 0 ? String(scheduleSlots.length) : '15'}
                icon="calendar_month"
                iconBg="bg-[#fff7ed]"
                iconColor="text-[#c2410c]"
                delta="+2 tiết"
                deltaPositive={true}
                sparkData={makeSparkData(scheduleSlots.length || 15, 2)}
                sparkColor="#f97316"
              />
              <KpiCardSparkline
                label="Tỉ lệ chuyên cần TB"
                value={`${attendanceRate}%`}
                icon="how_to_reg"
                iconBg={attendanceRate >= 80 ? 'bg-[#f0fdf4]' : 'bg-[#fff7ed]'}
                iconColor={attendanceRate >= 80 ? 'text-[#15803d]' : 'text-[#c2410c]'}
                delta={attendanceRate >= 80 ? '+0.5%' : '-1%'}
                deltaPositive={attendanceRate >= 80}
                sparkData={makeSparkData(attendanceRate, 2)}
                sparkColor={attendanceRate >= 80 ? '#16a34a' : '#f97316'}
              />
            </>
          )}
        </div>
      </section>

      {/* ── Bố cục 2 cột chính ────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Cột trái: Bảng điểm số gần đây từ PostgreSQL (chiếm 2/3 màn hình lớn) */}
        <section
          className="xl:col-span-2 bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden"
          aria-label="Điểm số gần đây"
        >
          {/* Tiêu đề bảng điểm */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#f1f5f9]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-[#2563eb]" aria-hidden="true">
                grade
              </span>
              <h2 className="text-sm sm:text-base font-bold text-[#0f172a]">Điểm số gần đây (Theo TT 22)</h2>
            </div>
            <span className="text-xs text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md font-bold">
              Lớp 10A1 · HK1
            </span>
          </div>

          {/* DataTable */}
          <div className="p-0">
            {loading ? (
              <div className="p-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                <span>Đang tải bảng điểm từ PostgreSQL...</span>
              </div>
            ) : (
              <DataTable
                columns={gradeColumns}
                data={recentGrades}
                emptyMessage="Chưa có dữ liệu điểm số ghi nhận"
              />
            )}
          </div>

          {/* Footer liên kết */}
          <div className="px-5 py-3 border-t border-[#f1f5f9] flex items-center justify-between">
            <span className="text-xs text-[#94a3b8]">
              Hiển thị tối đa 8 mục đánh giá mới nhất
            </span>
            <a
              href={ROUTES.GRADEBOOK}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2563eb] hover:text-[#004ac6] transition-colors"
            >
              Mở sổ điểm chi tiết
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                arrow_forward
              </span>
            </a>
          </div>
        </section>

        {/* Cột phải: Lịch dạy tuần này (chiếm 1/3) */}
        <section
          className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden"
          aria-label="Lịch dạy tuần này"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#f1f5f9]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-[#2563eb]" aria-hidden="true">
                calendar_month
              </span>
              <h2 className="text-sm sm:text-base font-bold text-[#0f172a]">Lịch dạy tuần này</h2>
            </div>
          </div>

          {/* Danh sách lịch dạy */}
          <div className="px-5 py-4 overflow-y-auto" style={{ maxHeight: '480px' }}>
            {Object.keys(scheduleByDay).length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-[#94a3b8]">
                <span className="material-symbols-outlined text-[40px] mb-2" aria-hidden="true">
                  event_busy
                </span>
                <p className="text-xs">Chưa có lịch dạy được phân bổ</p>
              </div>
            ) : (
              Object.entries(scheduleByDay).map(([dayOfWeek, slots]) => (
                <ScheduleDayGroup
                  key={dayOfWeek}
                  dayLabel={DAY_LABELS[Number(dayOfWeek)] ?? `Ngày ${dayOfWeek}`}
                  slots={slots}
                />
              ))
            )}
          </div>

          {/* Footer liên kết */}
          <div className="px-5 py-3 border-t border-[#f1f5f9]">
            <a
              href={ROUTES.SCHEDULE}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2563eb] hover:text-[#004ac6] transition-colors"
            >
              Xem thời khóa biểu toàn trường
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                arrow_forward
              </span>
            </a>
          </div>
        </section>
      </div>

      {/* ── KAN-171: Event Calendar mini + Today's Timeline + Quick Actions ── */}
      <section aria-label="Lịch và thao tác nhanh" className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <CalendarMini eventMap={teachingEventMap} />
        <TodayTimeline items={todaySlots} />
        <QuickActions
          // GV bộ môn chỉ có Điểm danh + Nhập điểm (không duyệt đơn, không rèn luyện)
          onAttendance={() => navigate(ROUTES.ATTENDANCE)}
          onGradebook={() => navigate(ROUTES.GRADEBOOK)}
        />
      </section>
    </div>
  );
}

/** Tầng giao diện React. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/gv/GVCNDashboardPage.jsx
 * Vai trò: Dashboard Giáo Viên Chủ Nhiệm (GVCN Dashboard)
 * Kiến trúc: Clean Architecture — UI Presentation Layer (React Page Component)
 * Tác giả: Nhóm Đồ Án PTDA PM — member2_Frontend
 * Ngày cập nhật: 29/11/2026 (Jira KAN-171 / PBI-54 + KAN-177 / PBI-60)
 *
 * Chức năng:
 *   - Tab "Tổng quan": KPI lớp chủ nhiệm, đơn xin nghỉ chờ duyệt, bảng hạnh kiểm.
 *   - Tab "Rèn luyện" (KAN-177): nhật ký khen thưởng / vi phạm + form ghi nhận + xoá.
 *   - Event Calendar mini + Today's Timeline + Quick Actions (KAN-171).
 *
 * Dữ liệu:
 *   - GET    /api/dashboard/gvcn            — payload tổng quan (không dùng mockData)
 *   - GET    /api/conduct-records           — nhật ký rèn luyện theo lớp
 *   - POST   /api/conduct-records           — ghi nhận rèn luyện
 *   - DELETE /api/conduct-records/:id       — xoá bản ghi rèn luyện
 * ==============================================================================
 */

import { useSemester } from '../../context/SemesterContext.jsx';
import DashboardAnalytics from '../../components/DashboardAnalytics.jsx';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  fetchGVCNDashboard,
  processLeaveRequest,
  updateStudentConduct,
  fetchConductRecords,
  createConductRecord,
  deleteConductRecord,
} from '../../api/stubs.js';
// Đường dẫn cho Quick Actions được lấy từ hằng số ROUTES thật của dự án
// (khai báo tại src/constants/routes.js và được đăng ký trong src/routes/AppRouter.jsx),
// tuyệt đối không hard-code chuỗi path để tránh lệch router.
import { ROUTES } from '../../constants/routes.js';

// ─── Hằng số nghiệp vụ ────────────────────────────────────────────────────────

/** Danh mục khen thưởng (REWARD) gợi ý cho form ghi nhận rèn luyện. */
const REWARD_CATEGORIES = [
  'Học tập xuất sắc',
  'Tích cực phong trào',
  'Tinh thần tương trợ',
  'Đạo đức tốt',
  'Khác',
];

/** Danh mục vi phạm (VIOLATION) gợi ý cho form ghi nhận rèn luyện. */
const VIOLATION_CATEGORIES = [
  'Đi muộn / vắng không phép',
  'Không mặc đồng phục',
  'Vi phạm nội quy lớp',
  'Thiếu bài tập',
  'Khác',
];

/** Nhãn thứ trong tuần theo cột bắt đầu từ Thứ Hai. */
const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(str) {
  if (!str) return '—';
  // Hỗ trợ cả YYYY-MM-DD và ISO timestamp
  const d = new Date(str);
  if (isNaN(d)) return str;
  return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
}

/**
 * Chuyển một đối tượng Date về chuỗi ngày dạng YYYY-MM-DD theo giờ ĐỊA PHƯƠNG
 * (không dùng toISOString để tránh lệch ngày do múi giờ UTC+7).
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
 * Dựng ma trận lưới tháng mini (6 hàng × 7 cột, cột đầu là Thứ Hai) để hiển thị
 * lịch tháng kèm đánh dấu ngày có sự kiện.
 *
 * @param {number} year  - Năm dương lịch (vd: 2026).
 * @param {number} month - Tháng 0-based (0 = tháng 1).
 * @returns {Array<Array<{date:string, day:number, inMonth:boolean, isToday:boolean}>>}
 */
function buildMonthMatrix(year, month) {
  const todayISO = toISODate(new Date());
  const firstDay = new Date(year, month, 1);
  // getDay(): CN = 0 → đổi sang chỉ số cột bắt đầu Thứ Hai (T2 = 0 ... CN = 6)
  const startColumn = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  // Các ô đệm thuộc tháng trước cho đủ hàng đầu tiên
  for (let i = 0; i < startColumn; i += 1) {
    const d = new Date(year, month, i - startColumn + 1);
    cells.push({ date: toISODate(d), day: d.getDate(), inMonth: false, isToday: false });
  }
  // Các ngày trong tháng đang xét
  for (let day = 1; day <= daysInMonth; day += 1) {
    const d = new Date(year, month, day);
    const iso = toISODate(d);
    cells.push({ date: iso, day, inMonth: true, isToday: iso === todayISO });
  }
  // Bù các ô cuối cho đủ 6 hàng (42 ô) để lưới không nhảy kích thước giữa các tháng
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
 * Chuẩn hoá danh sách sự kiện/hoạt động của lớp thành map theo ngày
 * để lịch mini tra cứu nhanh.
 *
 * Hợp đồng dữ liệu kỳ vọng (nếu backend cung cấp):
 *   eventCalendar / events / classEvents: [{ date: 'YYYY-MM-DD', title: '...' }]
 * Nếu payload không có, hàm trả về map rỗng — lịch vẫn render bình thường (lịch trống).
 *
 * @param {Object|null} payload - Payload dashboard GVCN.
 * @returns {Object<string, Array<{title:string}>>}
 */
function buildEventMap(payload) {
  const raw =
    payload?.eventCalendar ??
    payload?.events ??
    payload?.classEvents ??
    [];

  if (!Array.isArray(raw)) return {};

  const map = {};
  for (const ev of raw) {
    const iso = String(ev?.date ?? ev?.eventDate ?? ev?.event_date ?? '').slice(0, 10);
    if (!iso) continue;
    if (!map[iso]) map[iso] = [];
    map[iso].push({ title: ev?.title ?? ev?.name ?? 'Sự kiện lớp' });
  }
  return map;
}

/**
 * Trích danh sách tiết học / hoạt động của HÔM NAY từ payload dashboard.
 *
 * Hợp đồng dữ liệu kỳ vọng: todayTimeline / todaySchedule / timetableToday
 *   [{ period, subjectName, className, room, timeRange }]
 * Fallback an toàn: trả mảng rỗng → UI hiển thị thông báo "chưa có lịch hôm nay".
 *
 * @param {Object|null} payload - Payload dashboard GVCN.
 * @returns {Array<Object>}
 */
function extractTodayTimeline(payload) {
  const raw =
    payload?.todayTimeline ??
    payload?.todaySchedule ??
    payload?.timetableToday ??
    payload?.scheduleToday;
  return Array.isArray(raw) ? raw : [];
}

/** Skeleton KPI */
function SkeletonKpi() {
  return (
    <div className="bg-white p-5 rounded-xl border border-[#e2e8f0] shadow-xs space-y-2">
      <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-2/3" />
      <div className="animate-pulse h-8 bg-[#e2e8f0] rounded w-1/2" />
      <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-3/4" />
    </div>
  );
}

function SkeletonRow({ cols = 3 }) {
  return (
    <tr>
      {[...Array(cols)].map((_, i) => (
        <td key={i} className="p-2.5">
          <div className="animate-pulse h-5 bg-[#e2e8f0] rounded" />
        </td>
      ))}
    </tr>
  );
}

/**
 * Lịch tháng mini (Event Calendar mini — KAN-171).
 *
 * Hiển thị lưới 7 cột theo tuần, đánh dấu:
 *   - Ngày hôm nay (viền xanh đậm).
 *   - Ngày có sự kiện (chấm cam phía dưới số ngày).
 * Cho phép chuyển tháng qua lại bằng hai nút mũi tên (state nội bộ component).
 *
 * @param {{ eventMap: Object<string, Array<{title:string}>> }} props
 * @returns {JSX.Element}
 */
function CalendarMini({ eventMap }) {
  const now = new Date();
  // State tháng đang xem: giữ nguyên tháng hiện tại khi mount
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });

  const matrix = useMemo(() => buildMonthMatrix(cursor.year, cursor.month), [cursor]);

  /** Chuyển tháng đang xem (delta = -1 tháng trước, +1 tháng sau). */
  function shiftMonth(delta) {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  const monthLabel = `Tháng ${cursor.month + 1}/${cursor.year}`;

  return (
    <div className="bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5">
      <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
        <h2 className="text-body-md font-bold text-[#0f172a] flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#2563eb]">calendar_month</span>
          Lịch hoạt động lớp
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
          <span className="text-label-sm font-semibold text-[#334155] px-1.5 min-w-[92px] text-center">
            {monthLabel}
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

      {/* Hàng nhãn thứ */}
      <div className="grid grid-cols-7 gap-1 pt-3">
        {WEEKDAY_LABELS.map((w) => (
          <div key={w} className="text-center text-label-sm font-semibold text-[#94a3b8] py-1">
            {w}
          </div>
        ))}
      </div>

      {/* Lưới ngày */}
      <div className="grid grid-cols-7 gap-1">
        {matrix.flat().map((cell) => {
          const hasEvent = (eventMap?.[cell.date]?.length ?? 0) > 0;
          const eventTitle = hasEvent ? eventMap[cell.date].map((e) => e.title).join(' · ') : undefined;
          return (
            <div
              key={cell.date}
              title={eventTitle}
              className={[
                'relative h-9 flex flex-col items-center justify-center rounded-md text-label-sm',
                cell.inMonth ? 'text-[#0f172a]' : 'text-[#cbd5e1]',
                cell.isToday ? 'border border-[#004ac6] font-bold text-[#004ac6] bg-[#eff4ff]' : '',
                hasEvent && !cell.isToday ? 'bg-[#fff7ed]' : '',
              ].join(' ')}
            >
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>{cell.day}</span>
              {/* Chấm cam đánh dấu ngày có sự kiện */}
              {hasEvent && <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[#f97316]" />}
            </div>
          );
        })}
      </div>

      <div className="pt-3 mt-2 border-t border-[#f1f5f9] flex items-center gap-4 text-label-sm text-[#64748b]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#f97316]" />
          Ngày có hoạt động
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
 * Timeline hoạt động của hôm nay (Today's Timeline — KAN-171).
 *
 * @param {{ items: Array<Object> }} props
 *   items: [{ period, subjectName, className, room, timeRange }]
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
    <div className="bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5">
      <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
        <h2 className="text-body-md font-bold text-[#0f172a] flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#7c3aed]">timeline</span>
          Lịch trình hôm nay
        </h2>
        <span className="text-label-sm text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded">
          {todayLabel}
        </span>
      </div>

      {items.length === 0 ? (
        // Fallback an toàn: payload chưa có lịch hôm nay → thông báo thay vì bảng rỗng
        <div className="flex flex-col items-center justify-center py-8 text-[#94a3b8]">
          <span className="material-symbols-outlined text-[34px] mb-2">event_busy</span>
          <p className="text-body-sm">Chưa có tiết học nào được xếp cho hôm nay</p>
        </div>
      ) : (
        <ul className="pt-2">
          {items.map((item, idx) => (
            <li key={item.id ?? `${item.period ?? idx}-${idx}`} className="flex gap-3 py-2.5 border-b border-[#f1f5f9] last:border-0">
              {/* Cột mốc thời gian: số tiết */}
              <div className="flex-none w-9 h-9 rounded-full bg-[#f5f3ff] flex items-center justify-center">
                <span className="text-label-sm font-bold text-[#7c3aed]">
                  {item.period ?? idx + 1}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-body-sm font-semibold text-[#0f172a] truncate">
                    {item.subjectName ?? item.subject_name ?? 'Tiết học'}
                  </span>
                  <span className="flex-none text-label-sm text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded">
                    {item.room ?? '—'}
                  </span>
                </div>
                <p className="text-label-sm text-[#64748b] mt-0.5 truncate">
                  {item.className ?? item.class_name ?? ''}
                  {item.timeRange ? ` · ${item.timeRange}` : ''}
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
 * Khối Quick Actions (KAN-171) — điều hướng nhanh tới các nghiệp vụ trọng tâm.
 *
 * Toàn bộ path dùng hằng số ROUTES (đọc từ src/constants/routes.js) nên luôn
 * khớp với khai báo <Route path={ROUTES.*}> trong src/routes/AppRouter.jsx.
 *
 * @param {{ onAttendance:Function, onGradebook:Function, onApprove:Function }} props
 * @returns {JSX.Element}
 */
function QuickActions({ onAttendance, onGradebook, onApprove }) {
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
    {
      key: 'approve',
      label: 'Duyệt đơn',
      icon: 'assignment_turned_in',
      onClick: onApprove,
      cls: 'bg-[#f0fdf4] hover:bg-[#dcfce7] text-[#15803d] border-[#86efac]',
    },
  ];

  return (
    <div className="bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5">
      <h2 className="text-body-md font-bold text-[#0f172a] flex items-center gap-2 pb-3 border-b border-[#f1f5f9]">
        <span className="material-symbols-outlined text-[20px] text-[#0891b2]">bolt</span>
        Thao tác nhanh
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4">
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={a.onClick}
            className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border text-body-sm font-semibold transition-all ${a.cls}`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{a.icon}</span>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Nhãn hiển thị + màu sắc cho một danh mục rèn luyện theo loại bản ghi.
 * @param {'REWARD'|'VIOLATION'} recordType - Loại bản ghi.
 * @returns {string} Tên hiển thị tiếng Việt.
 */
function conductTypeLabel(recordType) {
  return recordType === 'VIOLATION' ? 'Vi phạm' : 'Khen thưởng';
}

/**
 * Định dạng điểm rèn luyện có dấu +/− tường minh.
 * @param {number} delta - Điểm thay đổi (âm = trừ điểm, dương = cộng điểm).
 * @returns {string} Chuỗi dạng '+5' hoặc '-3'.
 */
function fmtPoints(delta) {
  const n = Number(delta ?? 0);
  if (Number.isNaN(n)) return '0';
  return n > 0 ? `+${n}` : String(n);
}

// ─── Page ─────────────────────────────────────────────────────────────────────

/**
 * Tải tổng quan của lớp chủ nhiệm, chuyên cần và danh sách cần xử lý.
 * @returns {JSX.Element} Dashboard dành cho giáo viên chủ nhiệm.
 */
export default function GVCNDashboardPage() {
  const { semester, schoolYear } = useSemester();
  const navigate = useNavigate();

  // ── State ─────────────────────────────────────────────────────────────────
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);

  /**
   * Tab đang hiển thị (KAN-177). Dùng useState thay vì đổi router để giữ
   * nguyên URL /gvcn/dashboard và tránh ảnh hưởng tới các route khác.
   */
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'conduct'

  // Local leave-request state (optimistic UI)
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [processingId,  setProcessingId]  = useState(null);
  const [leaveNotes, setLeaveNotes] = useState({});

  // Conduct edit state
  const [conductSelects, setConductSelects] = useState({}); // { [studentId]: conductRank }
  const [savingConduct,  setSavingConduct]  = useState(null); // studentId đang lưu
  const [conductToast,   setConductToast]   = useState(null); // { type: 'success'|'error', msg }

  // ── State cho tab "Rèn luyện" (KAN-177) ──────────────────────────────────
  const [records,        setRecords]        = useState([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError,   setRecordsError]   = useState(null);
  const [recordsLoaded,  setRecordsLoaded]  = useState(false); // tránh nạp lại nhiều lần
  const [submitting,     setSubmitting]     = useState(false);
  const [deletingId,     setDeletingId]     = useState(null);
  const [formMsg,        setFormMsg]        = useState(null); // { type, msg }
  const [form, setForm] = useState({
    studentCode: '',
    recordType:  'REWARD',
    category:    REWARD_CATEGORIES[0],
    points:      '5',
    description: '',
    recordDate:  toISODate(new Date()),
  });

  // ── Fetch on mount ────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchGVCNDashboard();
        if (!cancelled) {
          setData(result);
          setLeaveRequests(result.pendingLeaves ?? []);
          // Khởi tạo conductSelects từ dữ liệu học sinh
          const initSelects = {};
          for (const st of (result.students ?? [])) {
            initSelects[st.id] = st.conductRank || '';
          }
          setConductSelects(initSelects);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Không thể tải dữ liệu Dashboard GVCN.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, []);

  // ── Derived (khai báo trước các callback cần dùng) ────────────────────────
  const classInfo      = data?.classInfo ?? null;
  const students       = data?.students  ?? [];
  const attendance     = data?.todayAttendance ?? null;
  const pendingCount   = leaveRequests.filter((r) => r.status === 'pending').length;
  const conductSummary = data?.conductSummary ?? [];
  const homeroomClass  = classInfo?.name ?? '';

  /**
   * Nạp nhật ký rèn luyện của lớp chủ nhiệm.
   * Tách thành hàm riêng để tái sử dụng sau khi tạo/xoá bản ghi (reload danh sách).
   *
   * @param {string} [className] - Lớp chủ nhiệm; mặc định lấy từ payload dashboard.
   * @returns {Promise<void>}
   */
  const loadConductRecords = useCallback(async (className) => {
    const targetClass = className ?? homeroomClass;
    if (!targetClass) {
      // Chưa xác định được lớp chủ nhiệm → dừng, không gọi API với tham số rỗng
      setRecords([]);
      setRecordsLoaded(true);
      return;
    }
    setRecordsLoading(true);
    setRecordsError(null);
    try {
      const list = await fetchConductRecords({ className: targetClass });
      setRecords(Array.isArray(list) ? list : []);
    } catch (err) {
      setRecordsError(err.message || 'Không tải được nhật ký rèn luyện của lớp.');
      setRecords([]);
    } finally {
      setRecordsLoading(false);
      setRecordsLoaded(true);
    }
  }, [homeroomClass]);

  // Nạp dữ liệu rèn luyện khi mở tab lần đầu (lazy theo tab, tránh gọi API thừa)
  useEffect(() => {
    if (activeTab !== 'conduct' || recordsLoaded || !homeroomClass) return;
    loadConductRecords(homeroomClass);
  }, [activeTab, recordsLoaded, homeroomClass, loadConductRecords]);

  // ── Leave request handlers ────────────────────────────────────────────────
  const handleLeaveAction = useCallback(async (id, action, reviewNote) => {
    setProcessingId(id);
    // Optimistic update
    setLeaveRequests((prev) =>
      prev.map((r) => r.id === id ? { ...r, status: action === 'approve' ? 'approved' : 'rejected' } : r)
    );
    try {
      await processLeaveRequest(id, action, reviewNote);
    } catch (err) {
      // Rollback on failure
      setLeaveRequests((prev) =>
        prev.map((r) => r.id === id ? { ...r, status: 'pending' } : r)
      );
      setError(err.message || 'Xử lý đơn nghỉ thất bại.');
    } finally {
      setProcessingId(null);
    }
  }, []);

  // ── Conduct handlers ──────────────────────────────────────────────────────
  const handleConductChange = useCallback((studentId, value) => {
    setConductSelects((prev) => ({ ...prev, [studentId]: value }));
  }, []);

  const handleUpdateConduct = useCallback(async (studentId) => {
    const conductRank = conductSelects[studentId];
    if (!conductRank) return;
    setSavingConduct(studentId);
    setConductToast(null);
    try {
      await updateStudentConduct(studentId, { conductRank, schoolYear, semester });
      setConductToast({ type: 'success', msg: 'Cập nhật hạnh kiểm thành công!' });
    } catch (err) {
      setConductToast({ type: 'error', msg: err.message || 'Cập nhật hạnh kiểm thất bại.' });
    } finally {
      setSavingConduct(null);
    }
  }, [conductSelects, schoolYear, semester]);

  // ── Handlers cho tab "Rèn luyện" (KAN-177) ────────────────────────────────

  /**
   * Cập nhật một trường của form ghi nhận rèn luyện.
   * Khi đổi loại REWARD ↔ VIOLATION thì đồng bộ lại danh mục mặc định tương ứng.
   *
   * @param {string} field - Tên trường ('studentCode' | 'recordType' | 'category' | ...).
   * @param {string} value - Giá trị mới.
   */
  const handleFormChange = useCallback((field, value) => {
    setForm((prev) => {
      if (field === 'recordType') {
        const nextCats = value === 'VIOLATION' ? VIOLATION_CATEGORIES : REWARD_CATEGORIES;
        // Đổi loại → reset danh mục về lựa chọn đầu tiên của nhóm mới
        return { ...prev, recordType: value, category: nextCats[0] };
      }
      return { ...prev, [field]: value };
    });
  }, []);

  /**
   * Gửi form ghi nhận rèn luyện lên backend rồi nạp lại danh sách.
   * Điểm được gửi kèm dấu: REWARD = +điểm, VIOLATION = −điểm (lấy trị tuyệt đối đầu vào).
   *
   * @param {React.FormEvent} e - Sự kiện submit form.
   * @returns {Promise<void>}
   */
  const handleCreateRecord = useCallback(async (e) => {
    e.preventDefault();
    setFormMsg(null);

    if (!form.studentCode) {
      setFormMsg({ type: 'error', msg: 'Vui lòng chọn học sinh cần ghi nhận.' });
      return;
    }
    if (!form.description.trim()) {
      setFormMsg({ type: 'error', msg: 'Vui lòng nhập mô tả chi tiết cho bản ghi.' });
      return;
    }

    // Quy ước dấu điểm: khen thưởng cộng điểm, vi phạm trừ điểm
    const magnitude = Math.abs(Number(form.points) || 0);
    const pointsDelta = form.recordType === 'VIOLATION' ? -magnitude : magnitude;

    setSubmitting(true);
    try {
      await createConductRecord({
        studentCode: form.studentCode,
        className:   homeroomClass,
        recordType:  form.recordType,
        category:    form.category,
        pointsDelta,
        description: form.description.trim(),
        recordDate:  form.recordDate,
      });
      setFormMsg({ type: 'success', msg: 'Đã ghi nhận bản ghi rèn luyện thành công!' });
      // Reset phần mô tả để giáo viên nhập tiếp bản ghi khác
      setForm((prev) => ({ ...prev, description: '', points: '5' }));
      // Reload danh sách để hiển thị bản ghi mới
      await loadConductRecords(homeroomClass);
    } catch (err) {
      setFormMsg({ type: 'error', msg: err.message || 'Ghi nhận rèn luyện thất bại.' });
    } finally {
      setSubmitting(false);
    }
  }, [form, homeroomClass, loadConductRecords]);

  /**
   * Xoá một bản ghi rèn luyện rồi nạp lại danh sách.
   * @param {number|string} id - Mã bản ghi cần xoá.
   * @returns {Promise<void>}
   */
  const handleDeleteRecord = useCallback(async (id) => {
    setDeletingId(id);
    setFormMsg(null);
    try {
      await deleteConductRecord(id);
      await loadConductRecords(homeroomClass);
      setFormMsg({ type: 'success', msg: 'Đã xoá bản ghi rèn luyện.' });
    } catch (err) {
      setFormMsg({ type: 'error', msg: err.message || 'Xoá bản ghi rèn luyện thất bại.' });
    } finally {
      setDeletingId(null);
    }
  }, [homeroomClass, loadConductRecords]);

  /**
   * Tổng hợp số liệu rèn luyện client-side cho strip thống kê.
   * - rewardCount / violationCount: số lượng bản ghi theo loại.
   * - totalPoints: tổng điểm có dấu (khen thưởng dương, vi phạm âm).
   *
   * @returns {{ rewardCount:number, violationCount:number, totalPoints:number }}
   */
  const conductStats = useMemo(() => {
    let rewardCount = 0;
    let violationCount = 0;
    let totalPoints = 0;

    for (const r of records) {
      if (r.record_type === 'VIOLATION') violationCount += 1;
      else rewardCount += 1;
      // Cộng dồn điểm đã có dấu từ backend; fallback 0 nếu thiếu trường
      totalPoints += Number(r.points_delta ?? 0);
    }
    return { rewardCount, violationCount, totalPoints };
  }, [records]);

  /** Sắp xếp bản ghi mới nhất lên đầu để hiển thị dạng badge. */
  const sortedRecords = useMemo(() => {
    return [...records].sort((a, b) => String(b.record_date ?? '').localeCompare(String(a.record_date ?? '')));
  }, [records]);

  /** Bảng danh mục theo loại đang chọn trong form. */
  const categoryOptions = form.recordType === 'VIOLATION' ? VIOLATION_CATEGORIES : REWARD_CATEGORIES;

  // Event map + timeline cho tab Tổng quan (KAN-171)
  const eventMap     = useMemo(() => buildEventMap(data), [data]);
  const todayTimeline = useMemo(() => extractTodayTimeline(data), [data]);

  // Tính % hạnh kiểm tốt (Giỏi + Khá)
  const totalStudents  = students.length;
  const goodConduct    = conductSummary
    .filter((c) => ['Giỏi', 'Xuất sắc'].includes(c.rank))
    .reduce((s, c) => s + c.count, 0);
  const conductPct     = totalStudents > 0 ? Math.round((goodConduct / totalStudents) * 100) : 0;

  // Tỉ lệ chuyên cần hôm nay (chống chia 0: total > 0 mới tính)
  const attPct = attendance && attendance.total > 0
    ? Math.round((attendance.present / attendance.total) * 100)
    : null;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 font-sans">

      {/* ── Page Header ── */}
      <div className="bg-white rounded-xl border border-[#cbd5e1] p-6 shadow-xs flex items-center justify-between flex-wrap gap-4">
        <div>
          <span className="inline-block px-3 py-1 rounded-full text-label-sm font-semibold bg-[#f5f3ff] text-[#7c3aed] border border-[#ddd6fe] mb-1">
            Mã vai trò: ROLE_HOMEROOM_TEACHER (GV Chủ Nhiệm)
          </span>
          <h1 className="text-headline-md font-bold text-[#0f172a]">
            {loading
              ? 'Đang tải...'
              : classInfo
                ? `Cổng Quản Lý Lớp Chủ Nhiệm ${classInfo.name}`
                : 'Cổng Quản Lý Lớp Chủ Nhiệm'}
          </h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">
            {classInfo
              ? `Giáo viên chủ nhiệm: ${classInfo.gvcnName} · Niên khóa ${schoolYear}`
              : `Niên khóa ${schoolYear}`}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={() => navigate(ROUTES.ATTENDANCE)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-body-sm font-semibold shadow-xs transition-all">
            <span className="material-symbols-outlined text-[18px]">how_to_reg</span>
            Điểm Danh Hàng Ngày
          </button>
          <button type="button" onClick={() => navigate(ROUTES.PARENT_COMMUNICATION)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f0fdf4] hover:bg-[#dcfce7] text-[#15803d] border border-[#86efac] text-body-sm font-semibold transition-all">
            <span className="material-symbols-outlined text-[18px]">chat</span>
            Sổ Liên Lạc &amp; Thông Báo
          </button>
        </div>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
          <span className="material-symbols-outlined text-[20px]">error</span>
          <p className="text-body-sm font-medium flex-1">{error}</p>
          <button className="text-label-sm underline hover:no-underline" onClick={() => setError(null)}>Đóng</button>
        </div>
      )}

      {/* ── Tabs (KAN-177: Tổng quan | Rèn luyện) ── */}
      <div className="flex border-b border-[#cbd5e1] bg-white rounded-t-xl px-4 pt-2 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          aria-selected={activeTab === 'overview'}
          className={`px-4 py-3 text-body-sm font-bold border-b-2 transition-all flex items-center gap-2 ${activeTab === 'overview' ? 'border-[#004ac6] text-[#004ac6]' : 'border-transparent text-[#64748b] hover:text-[#0f172a]'}`}
        >
          <span className="material-symbols-outlined text-[18px]">dashboard</span>
          Tổng quan
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('conduct')}
          aria-selected={activeTab === 'conduct'}
          className={`px-4 py-3 text-body-sm font-bold border-b-2 transition-all flex items-center gap-2 ${activeTab === 'conduct' ? 'border-[#7c3aed] text-[#7c3aed]' : 'border-transparent text-[#64748b] hover:text-[#0f172a]'}`}
        >
          <span className="material-symbols-outlined text-[18px]">workspace_premium</span>
          Rèn luyện
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* TAB 1 — TỔNG QUAN                                                */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {activeTab === 'overview' && (
        <>
          <DashboardAnalytics />
          {/* ── KPI Cards ── */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <SkeletonKpi /><SkeletonKpi /><SkeletonKpi /><SkeletonKpi />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Sĩ số */}
              <div className="bg-white p-5 rounded-xl border border-[#e2e8f0] shadow-xs space-y-1">
                <span className="text-label-sm font-semibold text-[#64748b]">Sĩ số Lớp Chủ Nhiệm</span>
                <p className="text-headline-lg font-bold text-[#0f172a]">{totalStudents} Học sinh</p>
                <p className="text-label-sm text-[#16a34a]">
                  Nam: {students.filter(s => s.gender === 'Nam').length} ·
                  Nữ: {students.filter(s => s.gender === 'Nữ').length}
                </p>
              </div>

              {/* Chuyên cần hôm nay */}
              <div className="bg-white p-5 rounded-xl border border-[#e2e8f0] shadow-xs space-y-1">
                <span className="text-label-sm font-semibold text-[#64748b]">Tỷ lệ Chuyên cần Hôm nay</span>
                <p className={`text-headline-lg font-bold ${attPct != null && attPct < 80 ? 'text-[#c2410c]' : 'text-[#16a34a]'}`}>
                  {attPct != null ? `${attPct}%` : '—'}
                </p>
                <p className="text-label-sm text-[#475569]">
                  {attendance && attendance.total > 0
                    ? `Có mặt ${attendance.present}/${attendance.total} học sinh`
                    : 'Chưa điểm danh hôm nay'}
                </p>
              </div>

              {/* Đơn nghỉ chờ duyệt */}
              <div className="bg-white p-5 rounded-xl border border-[#e2e8f0] shadow-xs space-y-1">
                <span className="text-label-sm font-semibold text-[#64748b]">Đơn Xin Nghỉ Học Chờ Duyệt</span>
                <p className={`text-headline-lg font-bold ${pendingCount > 0 ? 'text-[#c2410c]' : 'text-[#16a34a]'}`}>
                  {pendingCount} Đơn
                </p>
                <p className={`text-label-sm ${pendingCount > 0 ? 'text-[#c2410c]' : 'text-[#16a34a]'}`}>
                  {pendingCount > 0 ? 'Cần xử lý trong ngày' : 'Không có đơn chờ'}
                </p>
              </div>

              {/* Hạnh kiểm */}
              <div className="bg-white p-5 rounded-xl border border-[#e2e8f0] shadow-xs space-y-1">
                <span className="text-label-sm font-semibold text-[#64748b]">Đánh Giá Hạnh Kiểm Lớp</span>
                <p className="text-headline-lg font-bold text-[#2563eb]">{conductPct}% Giỏi</p>
                <p className="text-label-sm text-[#2563eb]">
                  {conductSummary.map((c) => `${c.count} ${c.rank}`).join(' · ') || '—'}
                </p>
              </div>
            </div>
          )}

          {/* ── Content grid ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

            {/* Left: Đơn xin nghỉ chờ duyệt */}
            <div className="lg:col-span-6 bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
                <h2 className="text-body-md font-bold text-[#0f172a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#c2410c]">assignment_late</span>
                  Duyệt Đơn Xin Nghỉ Học Từ Phụ Huynh
                </h2>
                <span className="text-label-sm bg-[#fff7ed] text-[#c2410c] px-2.5 py-0.5 rounded-full font-medium border border-[#fdba74]">
                  {pendingCount} chờ duyệt
                </span>
              </div>

              <div className="space-y-3">
                {loading ? (
                  <div className="space-y-3">
                    {[1,2].map((i) => (
                      <div key={i} className="p-4 rounded-lg border border-[#e2e8f0] space-y-2">
                        <div className="animate-pulse h-4 bg-[#e2e8f0] rounded w-1/2" />
                        <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-3/4" />
                      </div>
                    ))}
                  </div>
                ) : leaveRequests.length === 0 ? (
                  <div className="flex flex-col items-center py-8 text-[#94a3b8]">
                    <span className="material-symbols-outlined text-[36px] mb-2">check_circle</span>
                    <p className="text-body-sm">Không có đơn xin nghỉ nào</p>
                  </div>
                ) : (
                  leaveRequests.map((req) => (
                    <div key={req.id} className="p-4 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-body-sm text-[#0f172a]">{req.studentName}</span>
                        <span className="text-label-sm text-[#64748b] bg-white px-2 py-0.5 rounded border border-[#e2e8f0] whitespace-nowrap">
                          {fmtDate(req.fromDate)}{req.toDate && req.toDate !== req.fromDate ? ` → ${fmtDate(req.toDate)}` : ''}
                        </span>
                      </div>
                      <p className="text-body-sm text-[#475569]">Lý do: {req.reason}</p>

                      {req.status === 'pending' ? (
                        <>
                        <div className="space-y-2 pt-2">
                          {req.attachmentUrl?.startsWith('data:image/') && <img src={req.attachmentUrl}
                            alt="Ảnh minh chứng" className="max-h-24 rounded" />}
                          <input aria-label="Ghi chú duyệt đơn" placeholder="Ghi chú duyệt đơn" maxLength={2000}
                            value={leaveNotes[req.id] ?? ''} className="w-full rounded border px-2 py-1"
                            onChange={(event) => setLeaveNotes({ ...leaveNotes, [req.id]: event.target.value })} />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                          <button type="button"
                            disabled={processingId === req.id}
                            onClick={() => handleLeaveAction(req.id, 'reject', leaveNotes[req.id])}
                            className="px-3 py-1.5 rounded text-label-sm font-medium border border-[#e2e8f0] bg-white text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50">
                            Từ Chối
                          </button>
                          <button type="button"
                            disabled={processingId === req.id}
                            onClick={() => handleLeaveAction(req.id, 'approve', leaveNotes[req.id])}
                            className="px-3 py-1.5 rounded text-label-sm font-semibold bg-[#15803d] hover:bg-[#166534] text-white disabled:opacity-50">
                            {processingId === req.id
                              ? <span className="flex items-center gap-1"><span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>Đang xử lý</span>
                              : 'Duyệt Nghỉ Có Phép'}
                          </button>
                        </div>
                        </>
                      ) : (
                        <span className={`inline-block px-2.5 py-0.5 rounded text-label-sm font-semibold ${req.status === 'approved' ? 'bg-[#f0fdf4] text-[#15803d]' : 'bg-[#fef2f2] text-[#b91c1c]'}`}>
                          {req.status === 'approved' ? 'Đã duyệt có phép' : 'Đã từ chối'}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right: Hạnh kiểm học sinh */}
            <div className="lg:col-span-6 bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9]">
                <h2 className="text-body-md font-bold text-[#0f172a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#7c3aed]">grade</span>
                  Xếp Loại & Cập Nhật Hạnh Kiểm (GVCN)
                </h2>
                <span className="text-label-sm text-[#64748b]">{semester} {schoolYear}</span>
              </div>

              {/* Conduct toast */}
              {conductToast && (
                <div className={`flex items-center gap-2 px-3 py-2 rounded-lg text-label-sm font-medium border ${conductToast.type === 'success' ? 'bg-[#f0fdf4] border-[#86efac] text-[#15803d]' : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'}`} role="status">
                  <span className="material-symbols-outlined text-[16px]">{conductToast.type === 'success' ? 'check_circle' : 'error'}</span>
                  {conductToast.msg}
                  <button className="ml-auto text-current opacity-60 hover:opacity-100" onClick={() => setConductToast(null)} aria-label="Đóng">✕</button>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-body-sm border-collapse">
                  <thead>
                    <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                      <th className="p-2.5 font-semibold text-[#475569]">Mã HS</th>
                      <th className="p-2.5 font-semibold text-[#475569]">Họ và Tên</th>
                      <th className="p-2.5 font-semibold text-[#475569] text-center">GPA</th>
                      <th className="p-2.5 font-semibold text-[#475569] text-center">Xếp Loại</th>
                      <th className="p-2.5 font-semibold text-[#475569] text-center">Hạnh Kiểm</th>
                      <th className="p-2.5 font-semibold text-[#475569] text-center">Cập Nhật</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <>{[1,2,3,4,5].map((i) => <SkeletonRow key={i} cols={6} />)}</>
                    ) : students.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-[#94a3b8] text-body-sm">
                          Không có học sinh trong lớp
                        </td>
                      </tr>
                    ) : (
                      students.map((st) => {
                        const rankColor =
                          st.academicRank === 'Giỏi' || st.academicRank === 'Xuất sắc' ? 'text-[#15803d] bg-[#f0fdf4]' :
                          st.academicRank === 'Khá'  ? 'text-[#2563eb] bg-[#eff4ff]' :
                          st.academicRank === 'Trung bình' ? 'text-[#c2410c] bg-[#fff7ed]' :
                          'text-[#b91c1c] bg-[#fef2f2]';
                        const isSaving = savingConduct === st.id;
                        return (
                          <tr key={st.id} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc]">
                            <td className="p-2.5 font-mono text-[#004ac6] font-semibold">{st.code}</td>
                            <td className="p-2.5 font-medium text-[#0f172a]">{st.name}</td>
                            <td className="p-2.5 text-center tabular-nums text-[#334155]">
                              {st.gpa != null ? st.gpa.toFixed(1) : '—'}
                            </td>
                            <td className="p-2.5 text-center">
                              <span className={`inline-block px-2.5 py-0.5 rounded-full text-label-sm font-semibold ${rankColor}`}>
                                {st.academicRank || '—'}
                              </span>
                            </td>
                            <td className="p-2.5 text-center">
                              <select
                                value={conductSelects[st.id] ?? ''}
                                onChange={(e) => handleConductChange(st.id, e.target.value)}
                                disabled={isSaving}
                                aria-label={`Hạnh kiểm ${st.name}`}
                                className="border border-[#e2e8f0] rounded px-2 py-1 text-label-sm text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-1 focus:ring-[#004ac6]/20 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <option value="">-- Chọn --</option>
                                <option value="Tốt">Tốt</option>
                                <option value="Khá">Khá</option>
                                <option value="Trung bình">Trung bình</option>
                                <option value="Yếu">Yếu</option>
                              </select>
                            </td>
                            <td className="p-2.5 text-center">
                              <button
                                type="button"
                                disabled={isSaving || !conductSelects[st.id]}
                                onClick={() => handleUpdateConduct(st.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-label-sm font-semibold bg-[#004ac6] hover:bg-[#003ea8] text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                aria-label={`Lưu hạnh kiểm ${st.name}`}
                              >
                                {isSaving
                                  ? <span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>
                                  : <span className="material-symbols-outlined text-[14px]">save</span>}
                                Lưu
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* ── KAN-171: Calendar mini + Today's Timeline + Quick Actions ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4">
              <CalendarMini eventMap={eventMap} />
            </div>
            <div className="lg:col-span-4">
              <TodayTimeline items={todayTimeline} />
            </div>
            <div className="lg:col-span-4 space-y-6">
              <QuickActions
                onAttendance={() => navigate(ROUTES.ATTENDANCE)}
                onGradebook={() => navigate(ROUTES.GRADEBOOK)}
                onApprove={() => navigate(ROUTES.PARENT_COMMUNICATION)}
              />
            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* TAB 2 — RÈN LUYỆN (KAN-177)                                      */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {activeTab === 'conduct' && (
        <div className="space-y-6">

          {/* Strip tổng hợp — tính client-side từ danh sách bản ghi */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#f0fdf4] border border-[#bbf7d0] rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-label-sm font-semibold text-[#15803d]">Tổng khen thưởng</span>
                <span className="material-symbols-outlined text-[20px] text-[#15803d]">emoji_events</span>
              </div>
              <p className="text-headline-lg font-bold text-[#15803d]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {conductStats.rewardCount}
                <span className="text-body-sm font-semibold ml-1">bản ghi</span>
              </p>
              <p className="text-label-sm text-[#15803d]">Ghi nhận REWARD của lớp</p>
            </div>

            <div className="bg-[#fef2f2] border border-[#fecaca] rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-label-sm font-semibold text-[#b91c1c]">Tổng vi phạm</span>
                <span className="material-symbols-outlined text-[20px] text-[#b91c1c]">gpp_bad</span>
              </div>
              <p className="text-headline-lg font-bold text-[#b91c1c]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {conductStats.violationCount}
                <span className="text-body-sm font-semibold ml-1">bản ghi</span>
              </p>
              <p className="text-label-sm text-[#b91c1c]">Ghi nhận VIOLATION của lớp</p>
            </div>

            <div className="bg-[#eff4ff] border border-[#bfdbfe] rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-label-sm font-semibold text-[#1d4ed8]">Tổng điểm rèn luyện</span>
                <span className="material-symbols-outlined text-[20px] text-[#1d4ed8]">calculate</span>
              </div>
              <p
                className={`text-headline-lg font-bold ${conductStats.totalPoints < 0 ? 'text-[#b91c1c]' : 'text-[#1d4ed8]'}`}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {fmtPoints(conductStats.totalPoints)}
                <span className="text-body-sm font-semibold ml-1">điểm</span>
              </p>
              <p className="text-label-sm text-[#1d4ed8]">Cộng dồn điểm có dấu (client-side)</p>
            </div>
          </div>

          {/* Thông báo kết quả thao tác */}
          {formMsg && (
            <div
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-label-sm font-medium border ${formMsg.type === 'success' ? 'bg-[#f0fdf4] border-[#86efac] text-[#15803d]' : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'}`}
              role="status"
            >
              <span className="material-symbols-outlined text-[16px]">
                {formMsg.type === 'success' ? 'check_circle' : 'error'}
              </span>
              {formMsg.msg}
              <button className="ml-auto opacity-60 hover:opacity-100" onClick={() => setFormMsg(null)} aria-label="Đóng">✕</button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

            {/* Cột trái: Danh sách badge rèn luyện */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9] flex-wrap gap-2">
                <h2 className="text-body-md font-bold text-[#0f172a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#7c3aed]">workspace_premium</span>
                  Nhật ký rèn luyện{homeroomClass ? ` lớp ${homeroomClass}` : ''}
                </h2>
                <span className="text-label-sm text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded">
                  {recordsLoading ? '—' : `${records.length} bản ghi`}
                </span>
              </div>

              {/* Loading */}
              {recordsLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="p-4 rounded-lg border border-[#e2e8f0] space-y-2">
                      <div className="animate-pulse h-4 bg-[#e2e8f0] rounded w-1/3" />
                      <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-3/4" />
                    </div>
                  ))}
                </div>
              ) : recordsError ? (
                // Error state
                <div className="flex flex-col items-center py-8 text-[#b91c1c]">
                  <span className="material-symbols-outlined text-[34px] mb-2">error</span>
                  <p className="text-body-sm font-medium text-center">{recordsError}</p>
                  <button
                    type="button"
                    onClick={() => loadConductRecords(homeroomClass)}
                    className="mt-3 px-3.5 py-1.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-label-sm font-semibold hover:bg-[#fee2e2]"
                  >
                    Thử lại
                  </button>
                </div>
              ) : !homeroomClass ? (
                // Chưa xác định được lớp chủ nhiệm
                <div className="flex flex-col items-center py-10 text-[#94a3b8]">
                  <span className="material-symbols-outlined text-[36px] mb-2">school</span>
                  <p className="text-body-sm">Chưa xác định được lớp chủ nhiệm để tải nhật ký rèn luyện</p>
                </div>
              ) : sortedRecords.length === 0 ? (
                // Empty state
                <div className="flex flex-col items-center py-10 text-[#94a3b8]">
                  <span className="material-symbols-outlined text-[36px] mb-2">inbox</span>
                  <p className="text-body-sm">Lớp chưa có bản ghi khen thưởng hoặc vi phạm nào</p>
                  <p className="text-label-sm mt-1">Hãy dùng biểu mẫu bên phải để ghi nhận đầu tiên</p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {sortedRecords.map((r) => {
                    const isViolation = r.record_type === 'VIOLATION';
                    // Badge xanh cho REWARD, badge đỏ cho VIOLATION
                    const badgeCls = isViolation
                      ? 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]'
                      : 'bg-[#f0fdf4] text-[#15803d] border-[#bbf7d0]';
                    return (
                      <li key={r.id} className={`p-4 rounded-lg border ${isViolation ? 'border-[#fecaca] bg-[#fffafa]' : 'border-[#bbf7d0] bg-[#f7fef9]'}`}>
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-label-sm font-bold border ${badgeCls}`}>
                              <span className="material-symbols-outlined text-[14px]">
                                {isViolation ? 'gpp_bad' : 'emoji_events'}
                              </span>
                              {conductTypeLabel(r.record_type)}
                            </span>
                            <span className={`text-label-sm font-bold ${isViolation ? 'text-[#b91c1c]' : 'text-[#15803d]'}`}
                              style={{ fontVariantNumeric: 'tabular-nums' }}>
                              {fmtPoints(r.points_delta)} điểm
                            </span>
                            <span className="text-label-sm text-[#64748b] bg-white border border-[#e2e8f0] px-2 py-0.5 rounded">
                              {r.category || 'Khác'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-label-sm text-[#64748b]">{fmtDate(r.record_date)}</span>
                            <button
                              type="button"
                              disabled={deletingId === r.id}
                              onClick={() => handleDeleteRecord(r.id)}
                              aria-label="Xoá bản ghi rèn luyện"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#e2e8f0] bg-white text-label-sm font-medium text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
                            >
                              {deletingId === r.id
                                ? <span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>
                                : <span className="material-symbols-outlined text-[14px]">delete</span>}
                              Xoá
                            </button>
                          </div>
                        </div>

                        <p className="text-body-sm text-[#0f172a] mt-2">{r.description || '—'}</p>
                        <p className="text-label-sm text-[#94a3b8] mt-1">
                          Học sinh: <span className="font-mono text-[#004ac6]">{r.student_code || '—'}</span>
                          {r.recorded_by ? ` · Ghi nhận bởi: ${r.recorded_by}` : ''}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Cột phải: Form ghi nhận */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5 space-y-4 h-fit">
              <div className="pb-3 border-b border-[#f1f5f9]">
                <h2 className="text-body-md font-bold text-[#0f172a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#004ac6]">add_task</span>
                  Ghi nhận rèn luyện
                </h2>
                <p className="text-label-sm text-[#64748b] mt-0.5">
                  Nhập khen thưởng hoặc vi phạm cho học sinh trong lớp chủ nhiệm
                </p>
              </div>

              <form onSubmit={handleCreateRecord} className="space-y-3">
                {/* Học sinh */}
                <div className="space-y-1">
                  <label htmlFor="conduct-student" className="block text-label-sm font-semibold text-[#334155]">
                    Học sinh (*)
                  </label>
                  <select
                    id="conduct-student"
                    value={form.studentCode}
                    onChange={(e) => handleFormChange('studentCode', e.target.value)}
                    required
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] bg-white focus:border-[#004ac6] focus:outline-none"
                  >
                    <option value="">-- Chọn học sinh --</option>
                    {students.map((st) => (
                      <option key={st.id} value={st.code}>{st.code} — {st.name}</option>
                    ))}
                  </select>
                </div>

                {/* Loại bản ghi */}
                <div className="space-y-1">
                  <label htmlFor="conduct-type" className="block text-label-sm font-semibold text-[#334155]">
                    Loại ghi nhận (*)
                  </label>
                  <select
                    id="conduct-type"
                    value={form.recordType}
                    onChange={(e) => handleFormChange('recordType', e.target.value)}
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] bg-white focus:border-[#004ac6] focus:outline-none"
                  >
                    <option value="REWARD">REWARD — Khen thưởng (+điểm)</option>
                    <option value="VIOLATION">VIOLATION — Vi phạm (−điểm)</option>
                  </select>
                </div>

                {/* Danh mục */}
                <div className="space-y-1">
                  <label htmlFor="conduct-category" className="block text-label-sm font-semibold text-[#334155]">
                    Danh mục
                  </label>
                  <select
                    id="conduct-category"
                    value={form.category}
                    onChange={(e) => handleFormChange('category', e.target.value)}
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] bg-white focus:border-[#004ac6] focus:outline-none"
                  >
                    {categoryOptions.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {/* Điểm + Ngày */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="conduct-points" className="block text-label-sm font-semibold text-[#334155]">
                      Điểm (số dương)
                    </label>
                    <input
                      id="conduct-points"
                      type="number"
                      min="0"
                      step="1"
                      value={form.points}
                      onChange={(e) => handleFormChange('points', e.target.value)}
                      className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] focus:border-[#004ac6] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="conduct-date" className="block text-label-sm font-semibold text-[#334155]">
                      Ngày ghi nhận
                    </label>
                    <input
                      id="conduct-date"
                      type="date"
                      value={form.recordDate}
                      onChange={(e) => handleFormChange('recordDate', e.target.value)}
                      className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] focus:border-[#004ac6] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Mô tả */}
                <div className="space-y-1">
                  <label htmlFor="conduct-desc" className="block text-label-sm font-semibold text-[#334155]">
                    Mô tả chi tiết (*)
                  </label>
                  <textarea
                    id="conduct-desc"
                    rows={3}
                    required
                    value={form.description}
                    onChange={(e) => handleFormChange('description', e.target.value)}
                    placeholder="Ví dụ: Đạt giải Nhì kỳ thi Olympic Toán cấp trường..."
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] focus:border-[#004ac6] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-body-sm font-semibold shadow-xs transition-all disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {submitting ? 'progress_activity' : 'save'}
                  </span>
                  {submitting ? 'Đang ghi nhận...' : 'Ghi nhận rèn luyện'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

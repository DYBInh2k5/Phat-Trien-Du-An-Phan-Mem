/** Tầng giao diện React. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/bgh/BGHAttendanceMonitorPage.jsx
 * Vai trò: Giám sát chuyên cần toàn trường (BGH Attendance Monitor)
 * Kiến trúc: Clean Architecture — UI Presentation Layer (React Page Component)
 * Tác giả: Nhóm Đồ Án PTDA PM — member2_Frontend
 * Ngày cập nhật: 29/11/2026 (Nâng cấp KPI + biểu đồ đa đường — Jira KAN-171 / PBI-54)
 *
 * Chức năng:
 *   - Filter: from/to date + class dropdown
 *   - 4 thẻ KPI tổng hợp: Có mặt / Vắng / Đi muộn / Tỷ lệ chuyên cần (%)
 *   - Biểu đồ đa đường (recharts LineChart): Present — Absent — Late
 *   - DataTable các lớp với tỉ lệ chuyên cần + Progress Bar
 *   - Row highlight vàng khi tileChuyenCan < 80%
 *
 * Dữ liệu: GET /api/attendance/summary — không dùng mockData.
 * Requirements: 6.1, 6.2, 6.3 + KAN-171
 * ==============================================================================
 */

import { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';
import { AttendanceWarnings } from '../../components/LeaveHistory.jsx';
import { useSemester } from '../../context/SemesterContext.jsx';
import { fetchAttendanceSummary } from '../../api/stubs.js';
import { exportToExcel } from '../../utils/exportEngine.js';

// ─── Hằng số trình bày ────────────────────────────────────────────────────────

/**
 * Bảng màu dùng thống nhất cho biểu đồ và các thẻ KPI.
 * Present = xanh lá (có mặt), Absent = đỏ (vắng), Late = cam (đi muộn).
 */
const CHART_COLORS = {
  present: '#16a34a',
  absent: '#dc2626',
  late: '#f97316',
};

/** Ngưỡng tỉ lệ chuyên cần tối thiểu theo quy định nội bộ nhà trường (%). */
const ATTENDANCE_THRESHOLD = 80;

/** Bảng class Tailwind theo "tone" màu của thẻ KPI (tránh ghép chuỗi động). */
const KPI_TONES = {
  green:  { wrap: 'border-[#bbf7d0] bg-[#f0fdf4]', icon: 'text-[#15803d]', value: 'text-[#15803d]' },
  red:    { wrap: 'border-[#fecaca] bg-[#fef2f2]', icon: 'text-[#b91c1c]', value: 'text-[#b91c1c]' },
  orange: { wrap: 'border-[#fdba74] bg-[#fff7ed]', icon: 'text-[#c2410c]', value: 'text-[#c2410c]' },
  blue:   { wrap: 'border-[#bfdbfe] bg-[#eff4ff]', icon: 'text-[#1d4ed8]', value: 'text-[#1d4ed8]' },
  slate:  { wrap: 'border-[#e2e8f0] bg-white',     icon: 'text-[#64748b]', value: 'text-[#0f172a]' },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Ngày hôm nay và 7 ngày trước định dạng YYYY-MM-DD */
function defaultDateRange() {
  const to   = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - 6);
  const fmt = (d) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

/** Skeleton placeholder khi loading */
function SkeletonRow() {
  return (
    <tr>
      {[...Array(5)].map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="animate-pulse h-4 bg-[#e2e8f0] rounded" />
        </td>
      ))}
    </tr>
  );
}

/**
 * Skeleton placeholder cho một thẻ KPI khi đang tải dữ liệu.
 * @returns {JSX.Element}
 */
function SkeletonKpiTile() {
  return (
    <div className="bg-white p-4 rounded-xl border border-[#e2e8f0] shadow-xs space-y-2">
      <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-2/3" />
      <div className="animate-pulse h-7 bg-[#e2e8f0] rounded w-1/2" />
      <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-3/4" />
    </div>
  );
}

/**
 * Thẻ KPI chuyên cần (Có mặt / Vắng / Đi muộn / Tỷ lệ %).
 *
 * @param {Object} props
 * @param {string} props.label   - Nhãn chỉ số (tiếng Việt).
 * @param {string|number} props.value - Giá trị định lượng hiển thị nổi bật.
 * @param {string} [props.suffix] - Đơn vị nối sau giá trị (vd: '%', 'lượt').
 * @param {string} [props.icon]   - Tên Material Symbol.
 * @param {'green'|'red'|'orange'|'blue'|'slate'} [props.tone='slate'] - Tông màu.
 * @param {string} [props.hint]   - Dòng ghi chú nhỏ dưới giá trị.
 * @returns {JSX.Element}
 */
function KpiTile({ label, value, suffix = '', icon, tone = 'slate', hint }) {
  const t = KPI_TONES[tone] ?? KPI_TONES.slate;
  return (
    <div className={`p-4 rounded-xl border shadow-xs space-y-1 ${t.wrap}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-label-sm font-semibold text-[#475569]">{label}</span>
        {icon && (
          <span className={`material-symbols-outlined text-[20px] ${t.icon}`} aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <p className={`text-headline-lg font-bold leading-none ${t.value}`} style={{ fontVariantNumeric: 'tabular-nums' }}>
        {value}
        {suffix && <span className="text-body-sm font-semibold ml-0.5">{suffix}</span>}
      </p>
      {hint && <p className="text-label-sm text-[#64748b]">{hint}</p>}
    </div>
  );
}

/**
 * Tách một dòng summary của BGH thành bộ 3 số liệu (present / absent / late)
 * phục vụ cả thẻ KPI và biểu đồ đa đường.
 *
 * Hợp đồng dữ liệu: mỗi summary được backend trả về dạng
 *   { className, gvcnName, totalStudents, totalRecords, presentCount, tileChuyenCan }
 * Trong đó:
 *   - presentCount: số lượt CÓ MẶT (đã loại đi muộn/vắng theo trạng thái PRESENT).
 *   - totalRecords: tổng số lượt điểm danh (mẫu số) trong khoảng ngày đã chọn.
 *
 * Fallback an toàn khi backend cũ chưa trả `presentCount`:
 *   ước lượng presentCount = round(totalRecords * tileChuyenCan / 100).
 *
 * @param {Object} row - Một phần tử trong mảng `summaries`.
 * @returns {{ present: number, absent: number, late: number, total: number }}
 */
function normalizeSummaryCounts(row) {
  const total = Number(row?.totalRecords ?? 0);
  const tile  = Number(row?.tileChuyenCan ?? 0);

  // Chống chia 0: chỉ ước lượng khi total > 0, ngược lại coi như 0 lượt có mặt.
  const present = Number(
    row?.presentCount ?? (total > 0 ? Math.round((total * tile) / 100) : 0),
  );

  // Hiện payload summary CHƯA có trường `late` (đi muộn) → mặc định 0.
  // Khi backend bổ sung `lateCount` / `late`, biểu đồ và KPI sẽ tự động có số liệu.
  const late = Number(row?.lateCount ?? row?.late ?? 0);

  // Vắng = tổng lượt - có mặt - đi muộn, chặn cận dưới 0 để tránh số âm sai lệch.
  const absent = Math.max(0, total - present - late);

  return { present, absent, late, total };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

/**
 * Tổng hợp chuyên cần và cảnh báo học sinh theo bộ lọc của BGH.
 * @returns {JSX.Element} Màn hình giám sát chuyên cần.
 */
export default function BGHAttendanceMonitorPage() {
  const defaults = useMemo(defaultDateRange, []);

  const term = useSemester();
  const [dateFrom,      setDateFrom]      = useState(defaults.from);
  const [dateTo,        setDateTo]        = useState(defaults.to);
  const [selectedClass, setSelectedClass] = useState('all');

  // Data from API
  const [summaries,   setSummaries]   = useState([]);
  const [classNames,  setClassNames]  = useState([]);
  /**
   * Series theo ngày (nếu backend hỗ trợ) — hợp đồng dữ liệu kỳ vọng:
   *   series: [{ date: '2026-11-25', present: 120, absent: 8, late: 3 }]
   * Hiện `fetchAttendanceSummary` chỉ trả { summaries, classNames } nên biến này
   * thường rỗng; khi rỗng, biểu đồ tự tổng hợp theo LỚP từ `summaries`.
   */
  const [series,      setSeries]      = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState(null);

  // ── Fetch khi filter thay đổi ─────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchAttendanceSummary({
          dateFrom,
          dateTo,
          className: selectedClass,
        });
        if (!cancelled) {
          setSummaries(result.summaries);
          setClassNames(result.classNames);
          // Giữ tương thích ngược: backend cũ không có `series` → mảng rỗng.
          setSeries(Array.isArray(result?.series) ? result.series : []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Không thể tải dữ liệu chuyên cần. Vui lòng thử lại.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [dateFrom, dateTo, selectedClass]);

  // ── Derived ───────────────────────────────────────────────────────────────
  const totalBelow = useMemo(
    () => summaries.filter((r) => r.tileChuyenCan < ATTENDANCE_THRESHOLD).length,
    [summaries],
  );

  /**
   * Tổng hợp 4 chỉ số KPI từ toàn bộ `summaries` đang hiển thị.
   * - present/absent/late: cộng dồn theo từng lớp (đã chuẩn hoá ở normalizeSummaryCounts).
   * - rate: tỉ lệ chuyên cần = present / total * 100, làm tròn; total = 0 → 0 (chống chia 0).
   * @returns {{ present:number, absent:number, late:number, total:number, rate:number }}
   */
  const kpi = useMemo(() => {
    let present = 0;
    let absent  = 0;
    let late    = 0;
    let total   = 0;

    for (const row of summaries) {
      const c = normalizeSummaryCounts(row);
      present += c.present;
      absent  += c.absent;
      late    += c.late;
      total   += c.total;
    }

    // Chống chia 0: khi chưa có lượt điểm danh nào thì tỉ lệ = 0, không phải NaN.
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;

    return { present, absent, late, total, rate };
  }, [summaries]);

  /**
   * Dữ liệu cho biểu đồ đa đường.
   *
   * Ưu tiên series theo ngày do backend trả (`series: [{date, present, absent, late}]`).
   * Fallback an toàn: khi payload chưa có series, tổng hợp theo LỚP từ `summaries`
   * và dùng tên lớp làm trục X (đảm bảo biểu đồ luôn có dữ liệu để vẽ).
   *
   * @returns {Array<{ label:string, present:number, absent:number, late:number }>}
   */
  const chartData = useMemo(() => {
    if (Array.isArray(series) && series.length > 0) {
      return series.map((s, idx) => ({
        // Ưu tiên nhãn ngày, fallback chỉ số thứ tự để trục X không bị rỗng.
        label:   String(s?.date ?? s?.label ?? `#${idx + 1}`),
        present: Number(s?.present ?? 0),
        absent:  Number(s?.absent  ?? 0),
        late:    Number(s?.late    ?? 0),
      }));
    }

    // Fallback: trục X = tên lớp, mỗi điểm là số liệu tổng hợp của lớp đó.
    return summaries.map((row) => {
      const c = normalizeSummaryCounts(row);
      return {
        label:   row.className ?? '—',
        present: c.present,
        absent:  c.absent,
        late:    c.late,
      };
    });
  }, [series, summaries]);

  /** true khi biểu đồ đang ở chế độ fallback (tổng hợp theo lớp thay vì theo ngày). */
  const usingFallbackSeries = !(Array.isArray(series) && series.length > 0);

  function retry() {
    setError(null);
    setLoading(true);
    fetchAttendanceSummary({ dateFrom, dateTo, className: selectedClass })
      .then((r) => {
        setSummaries(r.summaries);
        setClassNames(r.classNames);
        setSeries(Array.isArray(r?.series) ? r.series : []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  return (
    <div className="space-y-6">

      {/* ── Page header ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0f172a]">Giám sát chuyên cần toàn trường</h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">
            Theo dõi tỉ lệ chuyên cần theo lớp, phát hiện sớm nguy cơ học sinh bỏ học
          </p>
        </div>
        <button
          type="button"
          disabled={loading || summaries.length === 0}
          onClick={() => {
            const headers = ['Lớp', 'Sĩ số / Tổng lượt', 'Có mặt', 'Vắng', 'Đi muộn', 'Tỉ lệ chuyên cần (%)', 'Trạng thái'];
            const rows = summaries.map((row) => {
              const c = normalizeSummaryCounts(row);
              return [
                row.className || row.class_name || '',
                c.total,
                c.present,
                c.absent,
                c.late,
                `${row.tileChuyenCan ?? 0}%`,
                (row.tileChuyenCan ?? 0) < ATTENDANCE_THRESHOLD ? 'Dưới ngưỡng' : 'Đạt chuẩn',
              ];
            });
            exportToExcel(`BaoCao_ChuyenCan_BGH_${dateFrom}_${dateTo}`, 'Chuyên cần toàn trường', headers, rows);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-50 text-white text-body-sm font-medium shadow-xs transition cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">download</span>
          Xuất Excel Chuyên cần
        </button>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">error</span>
          <p className="text-body-sm font-medium flex-1">{error}</p>
          <button
            className="text-label-sm underline hover:no-underline"
            onClick={retry}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ── Filter bar ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-4">
        <div className="flex flex-wrap gap-4 items-end">

          {/* Date from */}
          <div className="flex flex-col gap-1.5 min-w-[160px]">
            <label className="text-label-sm font-medium text-[#434655]">
              <span className="material-symbols-outlined text-[14px] align-middle mr-1">calendar_today</span>
              Từ ngày
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all"
            />
          </div>

          {/* Date to */}
          <div className="flex flex-col gap-1.5 min-w-[160px]">
            <label className="text-label-sm font-medium text-[#434655]">
              <span className="material-symbols-outlined text-[14px] align-middle mr-1">event</span>
              Đến ngày
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all"
            />
          </div>

          {/* Class filter */}
          <div className="flex flex-col gap-1.5 min-w-[160px]">
            <label className="text-label-sm font-medium text-[#434655]">
              <span className="material-symbols-outlined text-[14px] align-middle mr-1">groups</span>
              Lớp học
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all"
            >
              <option value="all">Tất cả lớp</option>
              {classNames.map((cn) => (
                <option key={cn} value={cn}>{cn}</option>
              ))}
            </select>
          </div>

          {/* Summary badge */}
          {!loading && !error && totalBelow > 0 && (
            <div className="flex items-end pb-0.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#fff7ed] text-[#c2410c] border border-[#fdba74] text-body-sm font-medium">
                <span className="material-symbols-outlined text-[16px]">warning</span>
                {totalBelow} lớp dưới ngưỡng {ATTENDANCE_THRESHOLD}%
              </span>
            </div>
          )}
          {!loading && !error && totalBelow === 0 && summaries.length > 0 && (
            <div className="flex items-end pb-0.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f0fdf4] text-[#15803d] border border-[#86efac] text-body-sm font-medium">
                <span className="material-symbols-outlined text-[16px]">check_circle</span>
                Tất cả lớp đạt ngưỡng
              </span>
            </div>
          )}
        </div>
      </div>

      <AttendanceWarnings schoolYear={term?.id ? term.schoolYear : undefined} />
      {/* ── KPI Cards (KAN-171) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          <>
            <SkeletonKpiTile />
            <SkeletonKpiTile />
            <SkeletonKpiTile />
            <SkeletonKpiTile />
          </>
        ) : (
          <>
            {/* Có mặt: tổng lượt có mặt trên toàn bộ lớp trong khoảng ngày */}
            <KpiTile
              label="Có mặt"
              value={kpi.present.toLocaleString('vi-VN')}
              suffix="lượt"
              icon="how_to_reg"
              tone="green"
              hint={`Trên tổng ${kpi.total.toLocaleString('vi-VN')} lượt điểm danh`}
            />

            {/* Vắng: tổng lượt - có mặt - đi muộn */}
            <KpiTile
              label="Vắng"
              value={kpi.absent.toLocaleString('vi-VN')}
              suffix="lượt"
              icon="person_off"
              tone="red"
              hint={kpi.total > 0 ? `Chiếm ${Math.round((kpi.absent / kpi.total) * 100)}% tổng lượt` : 'Chưa có dữ liệu điểm danh'}
            />

            {/* Đi muộn: payload summary hiện chưa có trường `late` → hiển thị 0 */}
            <KpiTile
              label="Đi muộn"
              value={kpi.late.toLocaleString('vi-VN')}
              suffix="lượt"
              icon="schedule"
              tone="orange"
              hint="Payload chuyên cần chưa trả số đi muộn — tạm ghi nhận 0"
            />

            {/* Tỷ lệ chuyên cần: present/total, chống chia 0 → 0% */}
            <KpiTile
              label="Tỷ lệ chuyên cần"
              value={kpi.rate}
              suffix="%"
              icon="percent"
              tone={kpi.rate >= ATTENDANCE_THRESHOLD ? 'green' : 'red'}
              hint={
                kpi.total > 0
                  ? `Ngưỡng an toàn ≥ ${ATTENDANCE_THRESHOLD}% vào/đi học đầy đủ`
                  : 'Chưa có dữ liệu để tính tỉ lệ'
              }
            />
          </>
        )}
      </div>

      {/* ── Biểu đồ đa đường (KAN-171) ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#f1f5f9] flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#2563eb]" aria-hidden="true">show_chart</span>
            <h2 className="text-headline-sm font-semibold text-[#0f172a]">Xu hướng Có mặt — Vắng — Đi muộn</h2>
          </div>
          <span className="text-label-sm text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-2.5 py-1 rounded">
            {usingFallbackSeries ? 'Tổng hợp theo lớp' : 'Theo ngày'}
          </span>
        </div>

        <div className="px-3 py-4">
          {loading ? (
            // Skeleton biểu đồ khi đang tải dữ liệu
            <div className="animate-pulse h-[280px] bg-[#f1f5f9] rounded-lg" aria-hidden="true" />
          ) : chartData.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-[#94a3b8]">
              <span className="material-symbols-outlined text-[36px] mb-2" aria-hidden="true">query_stats</span>
              <p className="text-body-sm">Chưa có dữ liệu để vẽ biểu đồ chuyên cần</p>
            </div>
          ) : (
            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 24, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                  />
                  <Tooltip
                    contentStyle={{
                      fontSize: 12,
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    }}
                    labelStyle={{ fontWeight: 600, color: '#0f172a' }}
                    formatter={(value, name) => [`${Number(value).toLocaleString('vi-VN')} lượt`, name]}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                    iconType="line"
                  />
                  {/* 3 đường: Present (xanh) / Absent (đỏ) / Late (cam) */}
                  <Line
                    type="monotone"
                    dataKey="present"
                    name="Có mặt"
                    stroke={CHART_COLORS.present}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="absent"
                    name="Vắng"
                    stroke={CHART_COLORS.absent}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="late"
                    name="Đi muộn"
                    stroke={CHART_COLORS.late}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Ghi chú hợp đồng dữ liệu */}
        <div className="px-5 py-3 border-t border-[#f1f5f9] text-label-sm text-[#64748b] flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">info</span>
          {usingFallbackSeries
            ? 'Backend chưa trả series theo ngày (series: [{date, present, absent, late}]) — biểu đồ đang tổng hợp an toàn theo từng lớp.'
            : 'Đang hiển thị chuỗi số liệu theo ngày do backend cung cấp.'}
        </div>
      </div>

      {/* ── Table ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#f1f5f9]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#2563eb]" aria-hidden="true">bar_chart</span>
            <h2 className="text-headline-sm font-semibold text-[#0f172a]">Tỉ lệ chuyên cần theo lớp</h2>
          </div>
          <span className="text-label-sm text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-2.5 py-1 rounded">
            {loading ? '—' : `${summaries.length} lớp`}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table
            className="w-full border-collapse text-data-table"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#cbd5e1]" style={{ height: '40px' }}>
                <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">Lớp</th>
                <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">GVCN</th>
                <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Tổng HS</th>
                <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider whitespace-nowrap">Tỉ lệ CC (%)</th>
                <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider whitespace-nowrap">HS dưới ngưỡng</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <>
                  <SkeletonRow />
                  <SkeletonRow />
                  <SkeletonRow />
                </>
              ) : summaries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-[#94a3b8] text-body-sm">
                    <span className="material-symbols-outlined text-[36px] block mb-2" aria-hidden="true">
                      search_off
                    </span>
                    Không có dữ liệu điểm danh trong khoảng thời gian này
                  </td>
                </tr>
              ) : (
                summaries.map((row) => {
                  const isLow = row.tileChuyenCan < ATTENDANCE_THRESHOLD;
                  return (
                    <tr
                      key={row.classId}
                      className={`border-b border-[#f1f5f9] ${isLow ? '' : 'hover:bg-[#f8fafc]'} transition-colors`}
                      style={{ height: '44px', ...(isLow ? { backgroundColor: '#fff7ed' } : {}) }}
                    >
                      {/* Lớp */}
                      <td className="px-4 py-2 whitespace-nowrap">
                        <span className="font-semibold text-[#0f172a]">{row.className}</span>
                      </td>
                      {/* GVCN */}
                      <td className="px-4 py-2 text-[#334155] whitespace-nowrap">
                        {row.gvcnName}
                      </td>
                      {/* Tổng HS */}
                      <td className="px-4 py-2 text-center whitespace-nowrap" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {row.totalStudents}
                      </td>
                      {/* Tỉ lệ CC + Progress Bar */}
                      <td className="px-4 py-2 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-20 h-2 bg-[#f1f5f9] rounded-full overflow-hidden flex-none">
                            <div
                              className={`h-full rounded-full ${isLow ? 'bg-[#f97316]' : 'bg-[#22c55e]'}`}
                              style={{ width: `${row.tileChuyenCan}%` }}
                              role="presentation"
                            />
                          </div>
                          <span
                            className={`text-label-sm font-semibold w-10 tabular-nums ${isLow ? 'text-[#c2410c]' : 'text-[#15803d]'}`}
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {row.tileChuyenCan}%
                          </span>
                          {isLow && (
                            <span className="material-symbols-outlined text-[16px] text-[#f97316]" aria-label="Dưới ngưỡng">
                              warning
                            </span>
                          )}
                        </div>
                      </td>
                      {/* HS dưới ngưỡng */}
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        {row.soHSduoiNguong === 0 ? (
                          <span className="inline-flex items-center gap-1 text-label-sm text-[#15803d]">
                            <span className="material-symbols-outlined text-[14px]">check_circle</span>0
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#fef2f2] text-[#b91c1c] text-label-sm font-bold"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {row.soHSduoiNguong}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Legend */}
        <div className="px-5 py-3 border-t border-[#f1f5f9] flex items-center gap-6 text-label-sm text-[#64748b]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-1.5 rounded-full bg-[#22c55e]" />
            ≥ {ATTENDANCE_THRESHOLD}%
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-1.5 rounded-full bg-[#f97316]" />
            &lt; {ATTENDANCE_THRESHOLD}% (hàng nền vàng)
          </span>
        </div>
      </div>
    </div>
  );
}

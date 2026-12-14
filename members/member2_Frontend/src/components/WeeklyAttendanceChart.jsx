/**
 * Biểu đồ chuyên cần từng ngày của BGH, tầng hiển thị React.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 13/12/2026.
 */
import { useEffect, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceDot, ReferenceLine, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import { useSemester } from '../context/SemesterContext.jsx';
import { attendanceToday, attendanceWeekStart, loadWeeklyAttendance, shiftAttendanceDate } from '../utils/weeklyAttendance.js';

// Ngưỡng hiện dùng của AttendanceService và màn hình Giám sát chuyên cần BGH.
const attendanceThreshold = 80;
const blue = '#2563eb';
const lowColor = '#c2410c';
const thresholdColor = '#f97316';
const percent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });
const fullDate = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const missingMarkers = {
  off: { label: 'Không có lịch học', fill: '#fff', stroke: '#94a3b8' },
  future: { label: 'Chưa diễn ra', fill: '#cbd5e1', stroke: '#64748b' },
  unmarked: { label: 'Chưa điểm danh', fill: '#fff', stroke: lowColor },
};
const states = {
  ...Object.fromEntries(Object.entries(missingMarkers).map(([key, value]) => [key, value.label])),
  outside: 'Ngoài học kỳ', partial: 'Điểm danh chưa đủ', unverified: 'Chưa đối soát được sĩ số', complete: 'Đủ theo sĩ số hiện tại',
};
const buttonClass = 'inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#e2e8f0] text-[#475569] hover:bg-[#f1f5f9] disabled:opacity-40 disabled:hover:bg-transparent';
const emptyClass = 'flex min-h-32 items-center justify-center rounded-lg bg-[#f8fafc] px-4 text-center text-sm text-[#64748b]';

/**
 * Định dạng tỷ lệ hoặc ký hiệu chưa xác định, giữ nguyên điểm 0%.
 * @param {number|null} value - Tỷ lệ theo thang 0–100.
 * @returns {string} Phần trăm hoặc dấu gạch ngang.
 */
function formatRate(value) {
  return value == null ? '—' : percent.format(value / 100);
}

/**
 * Định dạng ngày lịch, giữ dấu gạch chéo nhất quán giữa nhãn tuần và trục.
 * @param {string} isoDate - Ngày dạng YYYY-MM-DD.
 * @param {boolean} [includeYear=false] - Hiện thêm năm.
 * @returns {string} Ngày dạng DD/MM hoặc DD/MM/YYYY.
 */
function dateLabel(isoDate, includeYear = false) {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}${includeYear ? `/${year}` : ''}`;
}

/**
 * Vẽ nhãn ngày trên hai dòng để có thể giữ đủ bảy ngày ở khung hẹp.
 * @param {Object} props - Tọa độ trục và ngày của nhãn do Recharts cung cấp.
 * @returns {JSX.Element} Nhãn thứ và ngày.
 */
function AttendanceDayTick({ x, y, payload }) {
  const date = new Date(`${payload.value}T00:00:00Z`);
  return (
    <text x={x} y={y} textAnchor="middle" fill="#64748b" fontSize={10}>
      <tspan x={x} dy={4}>{weekdays[date.getUTCDay()]}</tspan>
      <tspan x={x} dy={12}>{dateLabel(payload.value)}</tspan>
    </text>
  );
}

/**
 * Hiển thị số lượt điểm danh của ngày đang được trỏ tới hoặc chọn qua bàn phím.
 * @param {Object} props - Trạng thái và dữ liệu điểm do Recharts cung cấp.
 * @returns {JSX.Element|null} Chi tiết ngày nếu có lựa chọn.
 */
function AttendanceTooltip({ active, payload }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const values = row.recorded == null ? [] : [
    ['Dự kiến (sĩ số hiện tại)', row.expected],
    ['Có mặt (gồm đi muộn)', row.present],
    ['Trong đó đi muộn', row.late],
    ['Vắng có phép', row.excused],
    ['Vắng không phép', row.unexcused],
    ...(row.unclassified ? [['Vắng chưa phân loại', row.unclassified]] : []),
    ['Chưa điểm danh (ước tính)', row.missing],
    ['Tỷ lệ chuyên cần', formatRate(row.rate)],
  ];
  return (
    <div className="max-w-[230px] rounded-lg border border-[#e2e8f0] bg-white p-2.5 text-xs leading-5 text-[#475569] shadow-sm">
      <p className="font-semibold text-[#0f172a]">{fullDate.format(new Date(`${row.date}T00:00:00Z`))}</p>
      <p>{states[row.state]}</p>
      {values.length > 0 && (
        <dl className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-t border-[#f1f5f9] pt-1">
          {values.map(([label, value]) => (
            <div key={label} className="contents">
              <dt>{label}</dt>
              <dd className="text-right font-semibold text-[#0f172a]">{value ?? '—'}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/**
 * Vẽ tỷ lệ từng ngày và các dấu cho ngày chưa có tỷ lệ.
 * @param {Object} props - Kết quả thống kê của tuần đang xem.
 * @returns {JSX.Element} Biểu đồ cột và chú giải các trạng thái xuất hiện trong tuần.
 */
function AttendanceBars({ rows }) {
  const markers = rows.filter(row => missingMarkers[row.state]);
  const legend = new Set(markers.map(row => row.state));
  return (
    <>
      <ResponsiveContainer width="100%" minWidth={0} height={224}>
        <BarChart data={rows} margin={{ top: 19, right: 8, left: 0, bottom: 2 }} accessibilityLayer>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date" axisLine={false} tickLine={false} interval={0} tick={<AttendanceDayTick />} height={32} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} axisLine={false} tickLine={false} width={39}
            tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={formatRate} />
          <Tooltip filterNull={false} content={<AttendanceTooltip />} cursor={{ fill: '#f1f5f9' }} />
          <Bar dataKey="rate" maxBarSize={42} minPointSize={value => value === 0 ? 3 : 0} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {rows.map(row => <Cell key={row.date} fill={row.rate !== null && row.rate < attendanceThreshold ? lowColor : blue} />)}
            <LabelList dataKey="rate" position="top" fontSize={10} fill="#0f172a" formatter={formatRate} />
          </Bar>
          <ReferenceLine y={attendanceThreshold} stroke={thresholdColor} strokeWidth={1.5} strokeDasharray="5 4" />
          {/* Dấu nằm sát trục để người xem nhận ra ngày thiếu dữ liệu, độc lập với giá trị của cột. */}
          {markers.map(row => <ReferenceDot key={row.date} x={row.date} y={3} r={3.5}
            fill={missingMarkers[row.state].fill} stroke={missingMarkers[row.state].stroke} strokeWidth={1.5} />)}
        </BarChart>
      </ResponsiveContainer>
      <ul aria-label="Chú giải biểu đồ" className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-[#64748b]">
        <li className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-[#2563eb]" />Tỷ lệ chuyên cần</li>
        <li className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t-2 border-dashed border-[#f97316]" />Ngưỡng {attendanceThreshold}%</li>
        {[...legend].map(key => (
          <li key={key} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2 rounded-full border" style={{ borderColor: missingMarkers[key].stroke, background: missingMarkers[key].fill }} />
            {missingMarkers[key].label}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Điều hướng và tải dữ liệu trong giới hạn của học kỳ đang chọn.
 * @param {Object} props - Ngày đầu, ngày cuối kỳ và ngày địa phương của trường.
 * @returns {JSX.Element} Bộ chuyển tuần, chỉ số và biểu đồ chuyên cần.
 */
function AttendanceWithinTerm({ startDate, endDate, today }) {
  const currentWeek = attendanceWeekStart(today);
  const firstWeek = attendanceWeekStart(startDate);
  const lastWeek = attendanceWeekStart(endDate < today ? endDate : today);
  const [week, setWeek] = useState(lastWeek);
  const [request, setRequest] = useState(null);
  const [revision, setRevision] = useState(0);
  const result = request?.week === week && request.revision === revision ? request : null;

  useEffect(() => {
    const controller = new AbortController();
    loadWeeklyAttendance({ weekStart: week, startDate, endDate, today }, controller.signal)
      .then(data => { if (!controller.signal.aborted) setRequest({ week, revision, data }); })
      .catch(() => { if (!controller.signal.aborted) setRequest({ week, revision, error: true }); });
    return () => controller.abort();
  }, [week, revision, startDate, endDate, today]);

  const data = result?.data;
  const lastDay = shiftAttendanceDate(week, 6);
  const weekLabel = `${dateLabel(week, week.slice(0, 4) !== lastDay.slice(0, 4))} – ${dateLabel(lastDay, true)}`;
  return (
    <div className="space-y-3 px-3 py-3 sm:px-4">
      <nav aria-label="Chuyển tuần chuyên cần" className="flex items-center justify-between gap-2">
        <button type="button" className={buttonClass} disabled={week <= firstWeek} aria-label="Tuần trước"
          onClick={() => setWeek(value => value > firstWeek ? shiftAttendanceDate(value, -7) : value)}>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>
        </button>
        <p aria-live="polite" className="text-center text-sm font-semibold text-[#0f172a]">
          {weekLabel}
          {week === currentWeek && <span className="mt-0.5 block text-[11px] font-normal text-[#64748b]">Tuần hiện tại</span>}
        </p>
        <button type="button" className={buttonClass} disabled={week >= lastWeek} aria-label="Tuần sau"
          onClick={() => setWeek(value => value < lastWeek ? shiftAttendanceDate(value, 7) : value)}>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
        </button>
      </nav>
      {!result && <p role="status" className={emptyClass}>Đang tải chuyên cần…</p>}
      {result?.error && (
        <div className={`${emptyClass} flex-col gap-2`}>
          <p role="alert">Không tải được dữ liệu chuyên cần.</p>
          <button type="button" className="rounded-md border border-[#bfdbfe] px-3 py-1.5 font-semibold text-[#1d4ed8]" onClick={() => setRevision(value => value + 1)}>Tải lại</button>
        </div>
      )}
      {data && !data.hasSchedule && <p className={emptyClass}>Chưa có thời khóa biểu được lưu cho tuần này.</p>}
      {data?.hasSchedule && (
        <>
          <dl className="grid grid-cols-3 gap-2 rounded-lg bg-[#f8fafc] px-2.5 py-2 sm:px-3">
            {[['Chuyên cần cả tuần', data.rate], ['Cao nhất', data.high], ['Thấp nhất', data.low]].map(([label, value]) => (
              <div key={label}>
                <dt className="text-[11px] leading-4 text-[#64748b]">{label}</dt>
                <dd className={`text-base font-semibold ${value !== null && value < attendanceThreshold ? 'text-[#c2410c]' : 'text-[#1d4ed8]'}`}>{formatRate(value)}</dd>
              </div>
            ))}
          </dl>
          {data.incomplete && <p role="status" className="text-xs text-[#9a3412]">Điểm danh tuần này chưa hoàn tất.</p>}
          {data.unverified && <p className="text-xs text-[#64748b]">Chưa đối soát được sĩ số của một số ngày.</p>}
          <AttendanceBars rows={data.rows} />
        </>
      )}
    </div>
  );
}

/**
 * Lấy giới hạn học kỳ từ header và đặt lại điều hướng khi thay đổi kỳ.
 * @returns {JSX.Element} Nội dung chuyên cần theo tuần của BGH.
 */
export default function WeeklyAttendanceChart() {
  const { id, startDate, endDate, termError } = useSemester() ?? {};
  const today = attendanceToday();
  const validDates = [startDate, endDate].every(date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) && startDate <= endDate;
  if (!validDates || startDate > today) {
    const message = termError ? 'Không tải được lịch học kỳ.' : !validDates ? 'Đang chờ lịch học kỳ.' : 'Học kỳ chưa bắt đầu.';
    return <p role="status" className={`${emptyClass} m-3`}>{message}</p>;
  }
  return <AttendanceWithinTerm key={`${id}:${startDate}:${endDate}`} startDate={startDate} endDate={endDate} today={today} />;
}

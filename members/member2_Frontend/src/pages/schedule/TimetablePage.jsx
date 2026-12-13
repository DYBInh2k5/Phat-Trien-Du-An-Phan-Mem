/** Tầng giao diện React. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * TimetablePage — Thời khóa biểu lớp học
 *
 * Hiển thị lưới 5 cột (Thứ 2–6) × 10 hàng (tiết 1–10).
 * Mỗi ô khớp slot → subjectName, teacherName, room, timeRange.
 * Header row và cột "Tiết" được sticky.
 *
 * GVCN: chỉ xem lớp chủ nhiệm của mình (chip read-only, không có nút add/edit/delete)
 * GVBM: chỉ xem các tiết được giao cho tài khoản trong tuần đang chọn.
 * Requirements: 4.1, 4.2, 4.3, 4.4
 */

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSemester } from '../../context/SemesterContext.jsx';
import { ROLES } from '../../constants/roles.js';
import { fetchSchedulePageData } from '../../api/stubs.js';
import { schoolToday, schoolWeekOptions, schoolWeekStart, shiftSchoolDate } from '../../utils/schoolCalendar.js';

// ─── Constants ────────────────────────────────────────────────────────────────

const DAYS = [
  { dayOfWeek: 1, label: 'Thứ Hai' },
  { dayOfWeek: 2, label: 'Thứ Ba' },
  { dayOfWeek: 3, label: 'Thứ Tư' },
  { dayOfWeek: 4, label: 'Thứ Năm' },
  { dayOfWeek: 5, label: 'Thứ Sáu' },
];

const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const PERIOD_TIMES = {
  1:  '07:00 – 07:45',
  2:  '07:50 – 08:35',
  3:  '08:40 – 09:25',
  4:  '09:35 – 10:20',
  5:  '10:25 – 11:10',
  6:  '13:00 – 13:45',
  7:  '13:50 – 14:35',
  8:  '14:40 – 15:25',
  9:  '15:30 – 16:15',
  10: '16:20 – 17:05',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Định dạng ngày hiển thị của một cột lịch tuần.
 * @param {string} weekStart - Ngày thứ Hai.
 * @param {number} dayOfWeek - Chỉ số thứ, bắt đầu từ 1.
 * @returns {string} Ngày dạng DD/MM.
 */
function getDateLabel(weekStart, dayOfWeek) {
  const [, month, day] = shiftSchoolDate(weekStart, dayOfWeek - 1).split('-');
  return day + '/' + month;
}

/**
 * Hiển thị một tiết học theo lớp hoặc theo giáo viên.
 * @param {Object} props - Tiết học và chế độ xem hiện tại.
 * @returns {JSX.Element} Nội dung ô lịch.
 */
function SlotCell({ slot, isTeacherView = false }) {
  if (!slot) {
    return (
      <div className="h-full bg-[#f8fafc] rounded flex items-center justify-center min-h-[80px]">
        <span className="text-[#cbd5e1] text-[11px]">—</span>
      </div>
    );
  }
  return (
    <div className="h-full bg-[#eff4ff] border border-[#bfdbfe] rounded p-2 flex flex-col gap-1 min-h-[80px]">
      <p className="text-label-sm font-semibold text-[#1e40af] leading-tight line-clamp-2">{slot.subjectName}</p>
      <p className="text-[11px] font-medium text-[#334155] leading-tight line-clamp-1">
        {isTeacherView && slot.classId ? `Lớp ${slot.classId}` : slot.teacherName}
      </p>
      <div className="flex items-center gap-1 mt-auto flex-wrap">
        <span className="inline-block text-[10px] font-medium bg-white text-[#334155] border border-[#e2e8f0] px-1.5 py-0.5 rounded leading-none">{slot.room}</span>
        <span className="text-[10px] text-[#64748b] leading-none">{slot.timeRange}</span>
      </div>
    </div>
  );
}

/**
 * Hiển thị lịch tuần theo lớp học hoặc giáo viên đang đăng nhập.
 * @returns {JSX.Element} Bộ chọn tuần và lưới thời khóa biểu.
 */
export default function TimetablePage() {
  const { role, user } = useAuth();
  const term = useSemester();
  const isGV = role === ROLES.GV;
  const thisWeek = schoolWeekStart(schoolToday());
  const weekOptions = useMemo(() => schoolWeekOptions(term?.startDate, term?.endDate, thisWeek),
    [term?.startDate, term?.endDate, thisWeek]);
  const defaultWeek = weekOptions.find((week) => week.value === thisWeek)?.value ?? weekOptions[0]?.value ?? thisWeek;
  const [weekChoice, setSelectedWeek] = useState('');
  const [result, setResult] = useState(null);
  const selectedWeek = weekOptions.some(({ value }) => value === weekChoice) ? weekChoice : defaultWeek;
  const activeResult = result?.week === selectedWeek && result?.userId === user?.id ? result : null;
  const isLoading = !activeResult;
  const error = activeResult?.error;
  const displayClass = activeResult?.data?.classId;

  const slotMap = useMemo(() => {
    const map = {};
    for (const slot of activeResult?.data?.slots ?? []) {
      const date = shiftSchoolDate(selectedWeek, slot.dayOfWeek - 1);
      if ((term?.startDate && date < term.startDate) || (term?.endDate && date > term.endDate)) continue;
      const key = slot.dayOfWeek + '_' + slot.period;
      // Giữ cả hai tiết nếu lịch cũ có nhiều lớp cùng một ô giờ.
      (map[key] ??= []).push({ ...slot, timeRange: slot.timeRange || PERIOD_TIMES[slot.period] });
    }
    return map;
  }, [activeResult, selectedWeek, term?.startDate, term?.endDate]);

  useEffect(() => {
    let cancelled = false;
    const userId = user?.id;
    // Máy chủ tự lấy phạm vi theo tài khoản đăng nhập, không gửi tên giáo viên hay lớp từ trình duyệt.
    fetchSchedulePageData('', selectedWeek)
      .then((data) => { if (!cancelled) setResult({ week: selectedWeek, userId, data }); })
      .catch((err) => {
        if (!cancelled) setResult({ week: selectedWeek, userId, error: err.message || 'Lỗi khi tải thời khóa biểu' });
      });
    return () => { cancelled = true; };
  }, [selectedWeek, user?.id, role]);

  return (
    <div className="space-y-5">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0f172a]">
            {isGV ? 'Lịch giảng dạy của tôi' : 'Thời khóa biểu'}
          </h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">
            {isGV
              ? 'Chỉ hiển thị các tiết và lớp bạn được phân công giảng dạy trong tuần'
              : 'Lịch học theo lớp và tuần học'}
          </p>
        </div>
      </div>

      {/* ── Controls ─────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">

          {/* Class / Teacher scope indicator */}
          <div className="flex items-center gap-2">
            <span className="text-label-sm font-medium text-[#475569] whitespace-nowrap">
              {isGV ? 'Giáo viên:' : 'Lớp học:'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#eff4ff] text-[#004ac6] border border-[#c3c6d7] text-body-sm font-semibold">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">lock</span>
              {isGV ? (user?.fullName || user?.name || 'Giáo viên bộ môn') : (displayClass || '—')}
            </span>
          </div>

          {/* Week selector */}
          <div className="flex items-center gap-2">
            <label htmlFor="week-select" className="text-label-sm font-medium text-[#475569] whitespace-nowrap">
              Tuần học:
            </label>
            <div className="relative">
              <select
                id="week-select"
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(e.target.value)}
                className="appearance-none pl-3 pr-8 py-2 text-body-sm text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition cursor-pointer"
              >
                {weekOptions.map((w) => (
                  <option key={w.value} value={w.value}>{w.label}</option>
                ))}
              </select>
              <span
                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 material-symbols-outlined text-[16px] text-[#94a3b8]"
                aria-hidden="true"
              >
                expand_more
              </span>
            </div>
          </div>

          {/* Meta badge */}
          {displayClass && (
            <div className="ml-auto flex items-center gap-1.5 text-label-sm text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-3 py-1.5 rounded-lg">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">class</span>
              Lớp {displayClass}
            </div>
          )}
        </div>
      </div>

      {/* ── Error state ──────────────────────────────────────────────────── */}
      {error && (
        <div role="alert" className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]">
          <span className="material-symbols-outlined text-[20px]">error</span>
          <p className="text-body-sm font-medium">{error}</p>
        </div>
      )}

      {/* ── Timetable grid ───────────────────────────────────────────────── */}
      <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
        {isLoading ? (
          <div className="px-5 py-10 text-center text-body-md text-[#64748b]">
            <span className="material-symbols-outlined text-[32px] animate-spin block mx-auto mb-2 text-[#004ac6]">progress_activity</span>
            Đang tải thời khóa biểu...
          </div>
        ) : (
          <div className="overflow-auto" style={{maxHeight: 'calc(100vh - 280px)'}}>
            <table className="w-full border-collapse text-body-sm" style={{minWidth: '700px'}}>
              <thead>
                <tr className="bg-[#f8fafc] border-b-2 border-[#e2e8f0]">
                  <th
                    className="sticky left-0 z-20 bg-[#f8fafc] px-3 py-3 text-left text-label-sm font-semibold text-[#475569] uppercase tracking-wider whitespace-nowrap border-r border-[#e2e8f0]"
                    style={{minWidth: '80px'}}
                  >
                    Tiết
                  </th>
                  {DAYS.map((day) => (
                    <th
                      key={day.dayOfWeek}
                      className="px-3 py-3 text-center border-r border-[#e2e8f0] last:border-r-0"
                      style={{minWidth: '140px'}}
                    >
                      <div className="text-label-sm font-semibold text-[#0f172a]">{day.label}</div>
                      <div className="text-[11px] text-[#94a3b8] mt-0.5 font-normal">
                        {getDateLabel(selectedWeek, day.dayOfWeek)}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERIODS.map((period, periodIdx) => (
                  <tr
                    key={period}
                    className={`border-b border-[#f1f5f9] ${periodIdx % 2 === 1 ? 'bg-[#fafbfc]' : 'bg-white'}`}
                  >
                    <td
                      className={`sticky left-0 z-10 border-r border-[#e2e8f0] px-3 py-2 ${periodIdx % 2 === 1 ? 'bg-[#fafbfc]' : 'bg-white'}`}
                    >
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="w-7 h-7 rounded-full bg-[#eff4ff] flex items-center justify-center">
                          <span className="text-label-sm font-semibold text-[#2563eb]">{period}</span>
                        </span>
                        <span className="text-[10px] text-[#94a3b8] whitespace-nowrap text-center leading-tight">
                          {PERIOD_TIMES[period].split(' – ')[0]}
                        </span>
                      </div>
                    </td>
                    {DAYS.map((day) => {
                      const cellSlots = slotMap[`${day.dayOfWeek}_${period}`] ?? [];
                      return (
                        <td
                          key={day.dayOfWeek}
                          className="px-2 py-2 border-r border-[#f1f5f9] last:border-r-0 align-top"
                        >
                          {cellSlots.length ? (
                            <div className="space-y-1.5">
                              {cellSlots.map((slot) => <SlotCell key={slot.id} slot={slot} isTeacherView={isGV} />)}
                            </div>
                          ) : <SlotCell slot={null} isTeacherView={isGV} />}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!isLoading && Object.keys(slotMap).length === 0 && !error && (
          <div className="px-5 py-6 text-center text-body-md text-[#64748b] border-t border-[#f1f5f9]">
            <span className="material-symbols-outlined text-[32px] block mx-auto mb-2 text-[#94a3b8]">calendar_today</span>
            Không có tiết học nào trong tuần này
          </div>
        )}
      </div>

      {/* ── Legend ───────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-4 text-label-sm text-[#64748b]">
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded bg-[#eff4ff] border border-[#bfdbfe]" />
          <span>Có tiết học</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded bg-[#f8fafc] border border-[#e2e8f0]" />
          <span>Không có tiết</span>
        </div>
      </div>

    </div>
  );
}

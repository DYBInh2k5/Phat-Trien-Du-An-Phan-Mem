/**
 * Tầng giao diện React. Lịch tuần của học sinh và các hồ sơ phụ huynh được phép xem.
 * Tác giả: Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
import { useState, useEffect, useMemo } from 'react';
import { fetchSchedulePageData } from '../../api/stubs.js';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSemester } from '../../context/SemesterContext.jsx';
import { ROLES } from '../../constants/roles.js';
import { schoolToday, schoolWeekOptions, schoolWeekStart, shiftSchoolDate } from '../../utils/schoolCalendar.js';

const DAYS = [
  { dayOfWeek: 1, label: 'Thứ Hai' },
  { dayOfWeek: 2, label: 'Thứ Ba' },
  { dayOfWeek: 3, label: 'Thứ Tư' },
  { dayOfWeek: 4, label: 'Thứ Năm' },
  { dayOfWeek: 5, label: 'Thứ Sáu' },
];
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const PERIOD_TIMES = {
  1: '07:00 – 07:45', 2: '07:50 – 08:35', 3: '08:40 – 09:25',
  4: '09:35 – 10:20', 5: '10:25 – 11:10', 6: '13:00 – 13:45',
  7: '13:50 – 14:35', 8: '14:40 – 15:25', 9: '15:30 – 16:15', 10: '16:20 – 17:05',
};

/**
 * Định dạng ngày cho cột lịch.
 * @param {string} weekStart - Ngày thứ Hai của tuần.
 * @param {number} dayOfWeek - Chỉ số ngày, thứ Hai là 1.
 * @returns {string} Ngày và tháng.
 */
function getDateLabel(weekStart, dayOfWeek) {
  const [, month, day] = shiftSchoolDate(weekStart, dayOfWeek - 1).split('-');
  return day + '/' + month;
}

/**
 * Hiển thị và in thời khóa biểu của lớp được máy chủ xác định.
 * @returns {JSX.Element} Lịch tuần, bộ chọn học sinh khi là phụ huynh và thao tác in.
 */
export default function StudentSchedulePage() {
  const { role, user } = useAuth();
  const { startDate, endDate } = useSemester() ?? {};
  const isParent = role === ROLES.PH;
  const currentWeek = schoolWeekStart(schoolToday());
  const weekOptions = useMemo(() => schoolWeekOptions(startDate, endDate, currentWeek),
    [startDate, endDate, currentWeek]);
  const [weekChoice, setWeekChoice] = useState('');
  const [studentChoice, setStudentChoice] = useState('');
  const [links, setLinks] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const selectedWeek = weekOptions.some(({ value }) => value === weekChoice) ? weekChoice
    : weekOptions.find(({ value }) => value === currentWeek)?.value ?? weekOptions[0]?.value ?? currentWeek;

  const activeLinks = links?.userId === user?.id ? links : null;
  const students = activeLinks?.students ?? [];
  const studentCode = students.find((student) => student.studentCode === studentChoice)?.studentCode ?? students[0]?.studentCode;
  const activeSchedule = schedule?.userId === user?.id && schedule?.week === selectedWeek
    && schedule?.studentCode === studentCode ? schedule : null;
  const error = activeLinks?.error || activeSchedule?.error;
  const noStudent = isParent && activeLinks && !students.length;
  const loading = !error && !noStudent && !activeSchedule;
  const classId = activeSchedule?.data?.classId;
  const weekLabel = weekOptions.find(({ value }) => value === selectedWeek)?.label ?? '';

  useEffect(() => {
    if (!isParent) return;
    let active = true;
    const userId = user?.id;
    apiClient('/parents/me/students')
      .then(({ data }) => { if (active) setLinks({ userId, students: data }); })
      .catch((err) => { if (active) setLinks({ userId, error: err.message }); });
    return () => { active = false; };
  }, [isParent, user?.id]);

  useEffect(() => {
    if (isParent && !studentCode) return;
    let active = true;
    const request = { userId: user?.id, week: selectedWeek, studentCode };
    fetchSchedulePageData('', selectedWeek, studentCode)
      .then((data) => { if (active) setSchedule({ ...request, data }); })
      .catch((err) => { if (active) setSchedule({ ...request, error: err.message }); });
    return () => { active = false; };
  }, [selectedWeek, studentCode, isParent, user?.id]);

  const slotMap = useMemo(() => {
    const map = {};
    for (const slot of activeSchedule?.data?.slots ?? []) {
      const date = shiftSchoolDate(selectedWeek, slot.dayOfWeek - 1);
      if ((startDate && date < startDate) || (endDate && date > endDate)) continue;
      map[slot.dayOfWeek + '_' + slot.period] = {
        ...slot,
        timeRange: slot.timeRange || PERIOD_TIMES[slot.period] || '',
      };
    }
    return map;
  }, [activeSchedule, selectedWeek, startDate, endDate]);

  const totalSlots = Object.keys(slotMap).length;
  const rooms = new Set(Object.values(slotMap).map((slot) => slot.room).filter(Boolean));

  /**
   * In lịch hiện tại với tiêu đề dùng đúng lớp và tuần.
   * @returns {void}
   */
  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = 'Thời khóa biểu – Lớp ' + classId + ' – ' + weekLabel;
    window.print();
    document.title = prevTitle;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3 no-print">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0f172a]">Thời Khóa Biểu</h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">{classId ? 'Lớp ' + classId : 'Lịch học do nhà trường xếp theo tuần'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isParent && students.length > 0 && (
            <select aria-label="Học sinh đang xem" value={studentCode}
              onChange={(event) => setStudentChoice(event.target.value)}
              className="max-w-full min-w-0 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-body-sm">
              {students.map((student) => (
                <option key={student.studentCode} value={student.studentCode}>{student.studentName} · {student.className}</option>
              ))}
            </select>
          )}
          <select aria-label="Tuần học" value={selectedWeek} onChange={e => setWeekChoice(e.target.value)}
            className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] bg-white focus:outline-none focus:border-[#004ac6]">
            {weekOptions.map(w => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
          <button type="button" onClick={handlePrint} disabled={!classId}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e2e8f0] bg-white text-body-sm font-medium text-[#0f172a] hover:bg-[#f8fafc] transition-colors">
            <span className="material-symbols-outlined text-[18px] text-[#004ac6]">print</span>
            In lịch biểu
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 no-print">
        {[
          { label: 'Tổng tiết tuần', value: totalSlots, icon: 'hourglass_top', sub: 'tiết học' },
          { label: 'Tiết sáng', value: Object.values(slotMap).filter(s => s.period <= 5).length, icon: 'wb_sunny', sub: 'tiết (1–5)' },
          { label: 'Tiết chiều', value: Object.values(slotMap).filter(s => s.period > 5).length, icon: 'wb_twilight', sub: 'tiết (6–10)' },
          { label: 'Phòng học', value: rooms.size === 1 ? [...rooms][0] : rooms.size || '—', icon: 'meeting_room', sub: rooms.size > 1 ? 'phòng trong tuần' : '' },
        ].map(k => (
          <div key={k.label} className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-label-sm text-[#64748b]">{k.label}</span>
              <span className="material-symbols-outlined text-[18px] text-[#004ac6]">{k.icon}</span>
            </div>
            <div className="text-data-metric font-bold text-[#0f172a]" style={{ fontVariantNumeric: 'tabular-nums' }}>{k.value}</div>
            <div className="text-label-sm text-[#94a3b8] mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Timetable grid */}
      <div className="print-area bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
        {/* Print-only header */}
        <div className="hidden print:block px-6 py-4 border-b border-[#e2e8f0]">
          <h2 className="text-lg font-bold text-[#0f172a]">THỜI KHÓA BIỂU – LỚP {classId}</h2>
          <p className="text-sm text-[#475569] mt-0.5">{weekLabel}</p>
        </div>

        {error || noStudent ? (
          <p role={error ? 'alert' : 'status'} className="px-5 py-8 text-center text-body-sm text-[#475569]">
            {error || 'Tài khoản chưa có học sinh được cấp quyền xem thời khóa biểu.'}
          </p>
        ) : loading ? (
          /* Loading skeleton */
          <div className="p-6 space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-10 bg-[#f1f5f9] rounded animate-pulse" />
            ))}
          </div>
        ) : !totalSlots ? (
          <p role="status" className="px-5 py-8 text-center text-body-sm text-[#475569]">Không có tiết học nào trong tuần này.</p>
        ) : (
          <div className="overflow-auto print:overflow-visible" style={{ maxHeight: 'calc(100vh - 280px)' }}>
            <table className="w-full border-collapse text-body-sm" style={{ minWidth: '700px' }}>
              <thead>
                <tr className="bg-[#f8fafc] border-b-2 border-[#e2e8f0]">
                  <th className="sticky left-0 z-20 bg-[#f8fafc] px-3 py-3 text-left text-label-sm font-semibold text-[#475569] uppercase tracking-wider border-r border-[#e2e8f0]" style={{ minWidth: '80px' }}>Tiết</th>
                  {DAYS.map(day => (
                    <th key={day.dayOfWeek} className="px-3 py-3 text-center border-r border-[#e2e8f0] last:border-r-0" style={{ minWidth: '140px' }}>
                      <div className="text-label-sm font-semibold text-[#0f172a]">{day.label}</div>
                      <div className="text-[11px] text-[#94a3b8] mt-0.5">{getDateLabel(selectedWeek, day.dayOfWeek)}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERIODS.map((period, pi) => (
                  <tr key={period} className={`border-b border-[#f1f5f9] ${pi % 2 === 1 ? 'bg-[#fafbfc]' : 'bg-white'}`}>
                    <td className={`sticky left-0 z-10 border-r border-[#e2e8f0] px-3 py-2 ${pi % 2 === 1 ? 'bg-[#fafbfc]' : 'bg-white'}`}>
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="w-7 h-7 rounded-full bg-[#eff4ff] flex items-center justify-center">
                          <span className="text-label-sm font-semibold text-[#2563eb]">{period}</span>
                        </span>
                        <span className="text-[10px] text-[#94a3b8] text-center leading-tight">{PERIOD_TIMES[period].split(' – ')[0]}</span>
                      </div>
                    </td>
                    {DAYS.map(day => {
                      const slot = slotMap[`${day.dayOfWeek}_${period}`];
                      return (
                        <td key={day.dayOfWeek} className="px-2 py-2 border-r border-[#f1f5f9] last:border-r-0 align-top">
                          {slot ? (
                            <div className="bg-[#eff4ff] border border-[#bfdbfe] rounded p-2 flex flex-col gap-1 min-h-[80px]">
                              <p className="text-label-sm font-semibold text-[#1e40af] leading-tight">{slot.subjectName}</p>
                              <p className="text-[11px] text-[#475569] leading-tight">{slot.teacherName}</p>
                              <div className="flex items-center gap-1 mt-auto flex-wrap">
                                <span className="text-[10px] font-medium bg-white text-[#334155] border border-[#e2e8f0] px-1.5 py-0.5 rounded">{slot.room}</span>
                                <span className="text-[10px] text-[#64748b]">{slot.timeRange}</span>
                              </div>
                            </div>
                          ) : (
                            <div className="h-full bg-[#f8fafc] rounded flex items-center justify-center min-h-[80px]">
                              <span className="text-[#cbd5e1] text-[11px]">—</span>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Print-only footer */}
        <div className="hidden print:flex items-center justify-between px-6 py-3 border-t border-[#e2e8f0] text-[11px] text-[#64748b]">
          <span>HTQLLH · Cổng Học Vụ GD&amp;ĐT</span>
          <span>In ngày: {new Date().toLocaleDateString('vi-VN')}</span>
        </div>
      </div>
    </div>
  );
}

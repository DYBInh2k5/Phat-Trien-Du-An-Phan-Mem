/**
 * TimetablePage — Thời khóa biểu lớp học
 *
 * Hiển thị lưới 5 cột (Thứ 2–6) × 10 hàng (tiết 1–10).
 * Mỗi ô khớp slot → subjectName, teacherName, room, timeRange.
 * Header row và cột "Tiết" được sticky.
 *
 * GVCN: chỉ xem lớp chủ nhiệm của mình (chip read-only, không có nút add/edit/delete)
 * BGH/GV: dropdown chọn lớp bình thường
 * Requirements: 4.1, 4.2, 4.3, 4.4
 */

import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { ROLES } from '../../constants/roles.js';
import { fetchScheduleTemplates, fetchClasses, fetchExams } from '../../api/stubs.js';
import { buildExamSlotMap } from '../../utils/examScheduleHelper.js';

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

/** Trả về ngày Thứ Hai của tuần chứa date (Date object hoặc Date hiện tại) */
function getMondayOfWeek(date) {
  const d = date ? new Date(date) : new Date();
  const day = d.getDay(); // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day; // khoảng cách tới thứ 2
  d.setDate(d.getDate() + diff);
  return d;
}

/** Format YYYY-MM-DD từ Date object */
function formatDateISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Format DD/MM từ Date object */
function formatDDMM(d) {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Sinh danh sách 8 tuần từ tuần hiện tại */
function generateWeekOptions() {
  const today = new Date();
  const monday = getMondayOfWeek(today);
  const options = [];
  for (let i = 0; i < 8; i++) {
    const start = new Date(monday);
    start.setDate(monday.getDate() + i * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 4); // Thứ Sáu
    const value = formatDateISO(start);
    const label = `Tuần ${formatDDMM(start)} – ${formatDDMM(end)}/${end.getFullYear()}`;
    options.push({ value, label });
  }
  return options;
}

/** Lấy ngày hiển thị của một ngày trong tuần (dayOfWeek: 1=Thứ2..5=Thứ6) */
function getDateLabel(weekStart, dayOfWeek) {
  const [y, m, d] = weekStart.split('-').map(Number);
  const base = new Date(y, m - 1, d);
  base.setDate(base.getDate() + (dayOfWeek - 1));
  return `${String(base.getDate()).padStart(2, '0')}/${String(base.getMonth() + 1).padStart(2, '0')}`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SlotCell({ slot, exams = [], isTeacherView = false }) {
  const hasExams = Array.isArray(exams) && exams.length > 0;
  if (!slot && !hasExams) {
    return (
      <div className="h-full bg-[#f8fafc] rounded flex items-center justify-center min-h-[80px]">
        <span className="text-[#cbd5e1] text-[11px]">—</span>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-1.5 min-h-[80px]">
      {slot && (
        <div className="bg-[#eff4ff] border border-[#bfdbfe] rounded p-2 flex flex-col gap-1 flex-1">
          <p className="text-label-sm font-semibold text-[#1e40af] leading-tight line-clamp-2">
            {slot.subjectName}
          </p>
          <p className="text-[11px] font-medium text-[#334155] leading-tight line-clamp-1">
            {isTeacherView && slot.classId ? `Lớp ${slot.classId}` : slot.teacherName}
          </p>
          <div className="flex items-center gap-1 mt-auto flex-wrap">
            <span className="inline-block text-[10px] font-medium bg-white text-[#334155] border border-[#e2e8f0] px-1.5 py-0.5 rounded leading-none">
              {slot.room}
            </span>
            <span className="text-[10px] text-[#64748b] leading-none">
              {slot.timeRange}
            </span>
          </div>
        </div>
      )}
      {hasExams && exams.map((exam) => (
        <div
          key={exam.id ?? `${exam.subject_name}-${exam.exam_date}`}
          className="bg-[#fef2f2] border border-[#fca5a5] rounded p-2 flex flex-col gap-0.5"
        >
          <span className="text-[10px] font-bold uppercase text-[#b91c1c] leading-none">
            {exam.exam_type || exam.examType || 'Kiểm tra / Thi'}
          </span>
          <p className="text-label-sm font-semibold text-[#991b1b] leading-tight line-clamp-2">
            {exam.subject_name || exam.subjectName}
          </p>
          <div className="flex items-center gap-1 flex-wrap text-[10px] text-[#7f1d1d]">
            {(exam.class_name || exam.className) && isTeacherView && (
              <span className="font-semibold">Lớp {exam.class_name || exam.className} ·</span>
            )}
            <span>{String(exam.start_time || exam.startTime || '').slice(0, 5)}</span>
            {exam.room && <span>· {exam.room}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function TimetablePage() {
  const { role, user } = useAuth();
  const isGVCN = role === ROLES.GVCN;
  const isGV = role === ROLES.GV;

  const WEEK_OPTIONS = useMemo(() => generateWeekOptions(), []);
  const defaultWeek = WEEK_OPTIONS[0]?.value ?? formatDateISO(getMondayOfWeek(new Date()));

  const [selectedClass, setSelectedClass] = useState(isGVCN ? (user?.className ?? '') : '');
  const [selectedWeek, setSelectedWeek]   = useState(defaultWeek);
  const [classes, setClasses]             = useState([]);
  const [slotMap, setSlotMap]             = useState({});
  const [exams, setExams]                 = useState([]);
  const [isLoading, setIsLoading]         = useState(false);
  const [error, setError]                 = useState(null);

  // Cập nhật selectedClass cho GVCN khi user được restore
  useEffect(() => {
    if (isGVCN && user?.className && !selectedClass) {
      setSelectedClass(user.className);
    }
  }, [isGVCN, user?.className]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch data khi class hoặc week thay đổi (GVBM tự động lấy lịch giảng dạy cá nhân)
  useEffect(() => {
    const classId = isGV ? '' : (selectedClass || (isGVCN ? user?.className : null));
    if (!isGV && (!classId || !selectedWeek)) return;
    if (!selectedWeek) return;

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    Promise.all([
      fetchScheduleTemplates(classId),
      // Nạp đồng thời lịch kiểm tra & thi để hiển thị trực tiếp lên lưới TKB tuần
      fetchExams({ className: classId || undefined }).catch(() => []),
    ])
      .then(([templates, examList]) => {
        if (cancelled) return;
        const map = {};
        (Array.isArray(templates) ? templates : []).forEach((s) => {
          map[`${s.dayOfWeek ?? s.day_of_week}_${s.period}`] = {
            classId:     s.class_id || s.classId || '',
            subjectName: s.subject_name || s.subjectName || '',
            teacherName: s.teacher_name || s.teacherName || '',
            room:        s.room || '',
            timeRange:   PERIOD_TIMES[s.period] || '',
          };
        });
        setSlotMap(map);
        setExams(Array.isArray(examList) ? examList : []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Lỗi khi tải thời khóa biểu');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => { cancelled = true; };
  }, [selectedClass, selectedWeek, isGV]); // eslint-disable-line react-hooks/exhaustive-deps

  // Chỉ BGH cần tải danh sách toàn bộ lớp để chọn trên dropdown
  useEffect(() => {
    if (isGVCN || isGV) return;
    fetchClasses()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setClasses(data);
          if (!selectedClass) {
            const first = data[0];
            setSelectedClass(first.class_name || first.className || first.id || '');
          }
        }
      })
      .catch(() => {});
  }, [isGVCN, isGV]); // eslint-disable-line react-hooks/exhaustive-deps

  const displayClass = isGVCN ? (user?.className ?? selectedClass) : selectedClass;
  const examSlotMap = useMemo(() => buildExamSlotMap(exams, selectedWeek), [exams, selectedWeek]);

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
            <label htmlFor="class-select" className="text-label-sm font-medium text-[#475569] whitespace-nowrap">
              {isGV ? 'Giáo viên:' : 'Lớp học:'}
            </label>
            {isGV ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#eff4ff] text-[#004ac6] border border-[#c3c6d7] text-body-sm font-semibold">
                <span className="material-symbols-outlined text-[16px]">lock</span>
                {user?.fullName || 'Giáo viên bộ môn'}
              </span>
            ) : isGVCN ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#eff4ff] text-[#004ac6] border border-[#c3c6d7] text-body-sm font-semibold">
                <span className="material-symbols-outlined text-[16px]">lock</span>
                {displayClass || 'Chưa phân công'}
              </span>
            ) : (
              <div className="relative">
                <select
                  id="class-select"
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-2 text-body-sm text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition cursor-pointer"
                >
                  {classes.length === 0 && <option value="">Đang tải...</option>}
                  {classes.map((c) => {
                    const val = c.class_name || c.className || c.id || '';
                    return <option key={val} value={val}>{c.name || val}</option>;
                  })}
                </select>
                <span
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 material-symbols-outlined text-[16px] text-[#94a3b8]"
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </div>
            )}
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
                {WEEK_OPTIONS.map((w) => (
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
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]">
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
                      const key = `${day.dayOfWeek}_${period}`;
                      const slot = slotMap[key] ?? null;
                      const cellExams = examSlotMap[key] ?? [];
                      return (
                        <td
                          key={day.dayOfWeek}
                          className="px-2 py-2 border-r border-[#f1f5f9] last:border-r-0 align-top"
                        >
                          <SlotCell slot={slot} exams={cellExams} isTeacherView={isGV} />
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
      <div className="flex items-center gap-4 text-label-sm text-[#64748b] flex-wrap">
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded bg-[#eff4ff] border border-[#bfdbfe]" />
          <span>Có tiết học</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded bg-[#fef2f2] border border-[#fca5a5]" />
          <span>Lịch kiểm tra / Thi</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded bg-[#f8fafc] border border-[#e2e8f0]" />
          <span>Không có tiết</span>
        </div>
      </div>

    </div>
  );
}

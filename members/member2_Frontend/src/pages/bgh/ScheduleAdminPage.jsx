/** Tầng giao diện React. Quản lý thời khóa biểu theo lớp và chỉ ra tài nguyên bị trùng.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * ScheduleAdminPage — Xếp thời khóa biểu Admin (BGH)
 *
 * Chức năng:
 *   - Timetable grid có thể click vào từng cell
 *   - Click ô trống → Modal form trống để thêm slot
 *   - Click ô có slot → Modal pre-populated để sửa, có nút xóa
 *   - Conflict detection: cùng teacherName hoặc room + dayOfWeek + period → highlight đỏ
 *   - Submit → POST /api/schedules (upsert), Delete → DELETE /api/schedules
 *
 * Dữ liệu: GET /api/schedules — không dùng mockData.
 * Requirements: 7.1, 7.2, 7.3, 7.4, 7.5
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSemester } from '../../context/SemesterContext.jsx';
import { schoolToday, schoolWeekStart as mondayOf, shiftSchoolDate as addDays } from '../../utils/schoolCalendar.js';
import Modal from '../../components/shared/Modal.jsx';
import ExamManagementTab from '../../components/ExamManagementTab.jsx';
import {
  fetchSchedulePageData,
  handleSaveScheduleSlot,
  handleDeleteScheduleSlot,
  fetchExams,
} from '../../api/stubs.js';
import { buildExamSlotMap, getWeekDateIso } from '../../utils/examScheduleHelper.js';

// ─── Constants ────────────────────────────────────────────────────────────────

const DAY_LABELS = { 1: 'Thứ Hai', 2: 'Thứ Ba', 3: 'Thứ Tư', 4: 'Thứ Năm', 5: 'Thứ Sáu' };
const DAYS    = [1, 2, 3, 4, 5];
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Định dạng Date object sang YYYY-MM-DD theo múi giờ local (tránh lệch ngày UTC+7) */
function toLocalIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Format YYYY-MM-DD → DD/MM/YYYY */
function fmtDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Format YYYY-MM-DD → DD/MM */
function fmtShortDate(iso) {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

/** Tính ngày cuối tuần (Sunday) từ weekStart */
function weekEnd(weekStart) {
  const [y, m, d] = weekStart.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + 6);
  return toLocalIso(dt);
}

const EMPTY_FORM = { subjectName: '', teacherName: '', teacherUserId: '', room: '' };

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonCell() {
  return (
    <div className="animate-pulse h-[76px] rounded-lg bg-[#e2e8f0]" />
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

/**
 * Tải lịch từng tuần và hiển thị lớp, phòng hoặc giáo viên bị trùng.
 * @returns {JSX.Element} Lưới thời khóa biểu và biểu mẫu chỉnh tiết học.
 */
export default function ScheduleAdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Cho phép chuyển giữa tab Xếp thời khóa biểu và tab Quản lý Lịch kiểm tra & Thi (PBI-83)
  const [activeTab, setActiveTab] = useState(
    searchParams.get('tab') === 'exams' ? 'exams' : 'schedule'
  );
  const { startDate, endDate } = useSemester() ?? {};
  const today = schoolToday();
  const firstWeek = startDate ? mondayOf(startDate) : null;
  const lastWeek = endDate ? mondayOf(endDate) : null;
  const todayWeek = mondayOf(today);
  const [weekStart, setWeekStart] = useState(() => {
    if (firstWeek && (todayWeek < firstWeek || (lastWeek && todayWeek > lastWeek))) return firstWeek;
    return todayWeek;
  });
  const [selectedClass, setSelectedClass] = useState('');

  // Tự động đưa tuần đang xem về trong phạm vi học kỳ mới khi người dùng đổi học kỳ
  useEffect(() => {
    if (!firstWeek && !lastWeek) return;
    setWeekStart((current) => {
      if (firstWeek && current < firstWeek) return firstWeek;
      if (lastWeek && current > lastWeek) return firstWeek || lastWeek;
      return current;
    });
  }, [firstWeek, lastWeek]);

  /** Đồng bộ tab đang mở lên query string (?tab=exams) */
  function handleSwitchTab(tabKey) {
    setActiveTab(tabKey);
    if (tabKey === 'exams') setSearchParams({ tab: 'exams' }, { replace: true });
    else setSearchParams({}, { replace: true });
  }

  // Master state từ API
  const [slots,        setSlots]        = useState([]);   // slots của class đang chọn
  const [allWeekSlots, setAllWeekSlots] = useState([]);   // tất cả slots trong tuần (conflict detection)
  const [exams,        setExams]        = useState([]);   // lịch kiểm tra & thi của lớp đang chọn
  const [classes,      setClasses]      = useState([]);
  const [subjects,     setSubjects]     = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const [clickedCell, setClickedCell] = useState(null);
  const [modalForm,   setModalForm]   = useState(EMPTY_FORM);
  const [isSaving,    setIsSaving]    = useState(false);
  const [isDeleting,  setIsDeleting]  = useState(false);
  const [modalError,  setModalError]  = useState(null);

  // Tên lớp chuẩn dùng để đồng bộ bộ lọc API /api/exams (khớp class_name)
  const selectedClassName = useMemo(() => {
    const found = classes.find((c) => c.id === selectedClass);
    return found?.className || found?.class_name || found?.name || selectedClass;
  }, [classes, selectedClass]);

  // ── Fetch khi class, tuần hoặc quay lại tab Thời khóa biểu ────────────────
  useEffect(() => {
    if (!selectedClass || activeTab !== 'schedule') return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [data, examList] = await Promise.all([
          fetchSchedulePageData(selectedClass, weekStart),
          // Nạp đồng thời lịch kiểm tra & thi để hiển thị trực tiếp lên lưới TKB của BGH
          fetchExams({ className: selectedClassName || undefined }).catch(() => []),
        ]);
        if (!cancelled) {
          setSlots(data.slots ?? []);
          setAllWeekSlots(data.allWeekSlots ?? []);
          setExams(Array.isArray(examList) ? examList : []);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Không thể tải thời khóa biểu.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [selectedClass, selectedClassName, weekStart, activeTab]);

  // ── Fetch danh mục (1 lần) ────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    /**
     * Tải dữ liệu chọn lớp, môn, giáo viên cho màn hình và bỏ phản hồi từ kỳ cũ.
     * @returns {Promise<void>} Danh mục được cập nhật nếu màn hình vẫn còn mở.
     */
    async function loadMeta() {
      try {
        // Dùng class đầu tiên nếu chưa có; chỉ cần lấy meta, slot sẽ load sau
        const tmpClass = selectedClass || '__meta__';
        const data = await fetchSchedulePageData(tmpClass, weekStart);
        if (cancelled) return;
        setClasses(data.classes ?? []);
        setSubjects(data.subjects ?? []);
        setTeachers(data.teachers ?? []);
        // Set class mặc định là class đầu tiên
        if (!selectedClass && data.classes?.length > 0) {
          setSelectedClass(data.classes[0].id);
        }
      } catch {
        // ignore — main fetch sẽ báo lỗi
      }
    }
    loadMeta();
    return () => { cancelled = true; };
    // Chỉ tải danh mục một lần khi mở kỳ học.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Lookup map: `${dayOfWeek}-${period}` → slot ───────────────────────────
  const slotMap = useMemo(() => {
    const map = {};
    for (const s of slots) {
      map[`${s.dayOfWeek}-${s.period}`] = s;
    }
    return map;
  }, [slots]);

  // ── Ánh xạ lịch thi vào từng ô lưới `${dayOfWeek}_${period}` theo tuần ────
  const examSlotMap = useMemo(
    () => buildExamSlotMap(exams, weekStart),
    [exams, weekStart],
  );

  // ── Conflict detection (cross-class) ──────────────────────────────────────
  const conflictKeys = useMemo(() => {
    const keys = new Map();
    const mySlots = allWeekSlots.filter((s) => s.classId === selectedClass);
    for (const slot of mySlots) {
      const sameCell = allWeekSlots.filter(
        (s) =>
          s.dayOfWeek === slot.dayOfWeek &&
          s.period    === slot.period &&
          s.classId   !== slot.classId,
      );
      // Mỗi lý do chỉ rõ lớp đối chiếu để BGH xác minh ngay trên ô tiết.
      const reasons = sameCell.flatMap((other) => {
        const shared = [];
        if (other.teacherUserId && other.teacherUserId === slot.teacherUserId) shared.push('giáo viên');
        if (other.room && other.room === slot.room) shared.push('phòng');
        return shared.length ? [other.classId + ': trùng ' + shared.join(' và ')] : [];
      });
      if (reasons.length) keys.set(`${slot.dayOfWeek}-${slot.period}`, reasons.join('\n'));
    }
    return keys;
  }, [allWeekSlots, selectedClass]);

  // ── Modal handlers ────────────────────────────────────────────────────────

  const openModal = useCallback((day, period) => {
    const existing = slotMap[`${day}-${period}`];
    setClickedCell({ classId: selectedClass, dayOfWeek: day, period });
    setModalError(null);
    if (existing) {
      setEditingSlot(existing);
      setModalForm({
        subjectName: existing.subjectName,
        teacherUserId: teachers.some((teacher) => teacher.id === existing.teacherUserId)
          ? String(existing.teacherUserId) : '',
        room:        existing.room,
      });
    } else {
      setEditingSlot(null);
      setModalForm(EMPTY_FORM);
    }
    setIsModalOpen(true);
  }, [slotMap, selectedClass, teachers]);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setEditingSlot(null);
    setClickedCell(null);
    setModalForm(EMPTY_FORM);
    setModalError(null);
  }, []);

  const handleFormChange = (field, value) =>
    setModalForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!clickedCell) return;
    setIsSaving(true);
    setModalError(null);

    const slotPayload = {
      classId:     clickedCell.classId,
      weekStart,
      dayOfWeek:   clickedCell.dayOfWeek,
      period:      clickedCell.period,
      subjectName: modalForm.subjectName,
      teacherUserId: Number(modalForm.teacherUserId),
      room:        modalForm.room,
      timeRange:   '',
    };

    try {
      const saved = await handleSaveScheduleSlot(slotPayload);

      // Cập nhật slots và allWeekSlots
      const upsertInList = (list, newSlot) => [
        ...list.filter(
          (s) => !(s.classId === newSlot.classId && s.weekStart === newSlot.weekStart &&
                   s.dayOfWeek === newSlot.dayOfWeek && s.period === newSlot.period)
        ),
        newSlot,
      ];
      setSlots((prev) => upsertInList(prev, saved));
      setAllWeekSlots((prev) => upsertInList(prev, saved));
      closeModal();
    } catch (err) {
      setModalError(err.message || 'Lưu thất bại. Vui lòng thử lại.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!clickedCell || !editingSlot) return;
    setIsDeleting(true);
    setModalError(null);
    try {
      await handleDeleteScheduleSlot({
        classId:   clickedCell.classId,
        weekStart,
        dayOfWeek: clickedCell.dayOfWeek,
        period:    clickedCell.period,
      });
      const removeFromList = (list) =>
        list.filter(
          (s) => !(s.classId === clickedCell.classId && s.weekStart === weekStart &&
                   s.dayOfWeek === clickedCell.dayOfWeek && s.period === clickedCell.period)
        );
      setSlots(removeFromList);
      setAllWeekSlots(removeFromList);
      closeModal();
    } catch (err) {
      setModalError(err.message || 'Xóa thất bại. Vui lòng thử lại.');
    } finally {
      setIsDeleting(false);
    }
  };

  // ── Navigation tuần ───────────────────────────────────────────────────────
  /**
   * Chuyển tuần trong phạm vi kỳ, kể cả khi người dùng thao tác liên tiếp.
   * @param {number} delta - Số tuần dịch từ tuần đang xem.
   * @returns {void}
   */
  const shiftWeek = (delta) => {
    setWeekStart((current) => {
      const next = addDays(current, delta * 7);
      if ((firstWeek && next < firstWeek) || (lastWeek && next > lastWeek)) return current;
      return next;
    });
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">

      {/* ── Page header ── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0f172a]">Xếp Thời Khóa Biểu</h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">
            Quản lý và chỉnh sửa thời khóa biểu — click vào ô để thêm hoặc sửa tiết học
          </p>
        </div>

        {/* Week navigation (chỉ hiện ở tab Xếp thời khóa biểu) */}
        {activeTab === 'schedule' && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftWeek(-1)}
            disabled={Boolean(firstWeek && weekStart <= firstWeek)}
            className="p-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] transition-colors"
            aria-label="Tuần trước"
          >
            <span className="material-symbols-outlined text-[18px] text-[#64748b]">chevron_left</span>
          </button>
          <span className="flex items-center gap-1.5 text-label-sm text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-3 py-1.5 rounded-lg">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">calendar_today</span>
            Tuần {fmtDate(weekStart)} – {fmtDate(addDays(weekStart, 6))}
          </span>
          <button
            type="button"
            onClick={() => shiftWeek(1)}
            disabled={Boolean(lastWeek && weekStart >= lastWeek)}
            className="p-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] transition-colors"
            aria-label="Tuần sau"
          >
            <span className="material-symbols-outlined text-[18px] text-[#64748b]">chevron_right</span>
          </button>
        </div>
        )}
      </div>

      {/* ── Thanh Tab: Xếp thời khóa biểu | Quản lý Lịch kiểm tra & Thi (PBI-83) ── */}
      <div className="flex border-b border-[#e2e8f0] bg-white rounded-t-xl px-4 pt-1 gap-1">
        {[
          { key: 'schedule', icon: 'edit_calendar', label: 'Xếp thời khóa biểu' },
          { key: 'exams', icon: 'assignment', label: 'Quản lý Lịch kiểm tra & Thi' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => handleSwitchTab(tab.key)}
            className={`px-4 py-3 text-[13px] font-semibold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === tab.key
                ? 'border-[#004ac6] text-[#004ac6]'
                : 'border-transparent text-[#64748b] hover:text-[#0f172a]'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab Quản lý Lịch kiểm tra & Thi ── */}
      {activeTab === 'exams' && (
        <ExamManagementTab initialClasses={classes} initialSubjects={subjects} />
      )}

      {/* ── Tab Xếp Thời Khóa Biểu ── */}
      {activeTab === 'schedule' && (
        <>
      {/* ── Error Banner ── */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
          <span className="material-symbols-outlined text-[20px]">error</span>
          <p className="text-body-sm font-medium flex-1">{error}</p>
          <button
            className="text-label-sm underline hover:no-underline"
            onClick={() => { setError(null); setLoading(true); fetchSchedulePageData(selectedClass, weekStart).then((d) => { setSlots(d.slots); setAllWeekSlots(d.allWeekSlots); }).catch((e) => setError(e.message)).finally(() => setLoading(false)); }}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ── Toolbar ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-4 flex flex-wrap gap-4 items-end">
        {/* Class selector */}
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
            {classes.length === 0 && <option value="">Đang tải...</option>}
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>{cls.name}</option>
            ))}
          </select>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 flex-wrap text-label-sm text-[#64748b] pb-0.5">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded bg-[#eff4ff] border border-[#c3c6d7]" />
            Có tiết
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded bg-[#fef2f2] border border-[#fca5a5]" />
            Xung đột
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded bg-[#fef2f2] border border-[#f87171]" />
            Lịch kiểm tra / Thi
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded bg-[#f8fafc] border border-[#e2e8f0] border-dashed" />
            Trống (click để thêm)
          </span>
        </div>
      </div>

      {/* ── Timetable grid ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 overflow-x-auto">
        <table className="w-full border-collapse min-w-[640px]">
          <thead>
            <tr className="bg-[#f8fafc] border-b border-[#cbd5e1]">
              <th className="sticky left-0 z-10 bg-[#f8fafc] px-4 py-3 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider w-24 border-r border-[#e2e8f0]">
                Tiết
              </th>
              {DAYS.map((day) => (
                <th key={day} className="px-3 py-3 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider min-w-[140px]">
                  <div>{DAY_LABELS[day]}</div>
                  <div className="text-[11px] font-normal text-[#94a3b8] normal-case mt-0.5">
                    {fmtShortDate(getWeekDateIso(weekStart, day))}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERIODS.map((period) => (
              <tr key={period} className="border-b border-[#f1f5f9]">
                {/* Period label */}
                <td className="sticky left-0 z-10 bg-white px-4 py-2.5 border-r border-[#e2e8f0]">
                  <span className="text-label-sm font-semibold text-[#475569]">Tiết {period}</span>
                </td>

                {DAYS.map((day) => {
                  const date = addDays(weekStart, day - 1);
                  if ((startDate && date < startDate) || (endDate && date > endDate)) {
                    return <td key={day} className="bg-[#f8fafc] px-2 py-2 text-center text-xs text-[#64748b]">Ngoài học kỳ</td>;
                  }
                  const key  = `${day}-${period}`;
                  const slot = slotMap[key];
                  const hasConflict = conflictKeys.has(key);
                  const cellExams = examSlotMap[`${day}_${period}`] ?? [];

                  if (loading) {
                    return (
                      <td key={day} className="px-2 py-2">
                        <SkeletonCell />
                      </td>
                    );
                  }

                  return (
                    <td key={day} className="px-2 py-2 align-top">
                      <div className="flex flex-col gap-1.5">
                        {slot ? (
                          <button
                            type="button"
                            onClick={() => openModal(day, period)}
                            className={`w-full text-left rounded-lg p-2.5 border transition-all ${
                              hasConflict
                                ? 'bg-[#fef2f2] border-[#fca5a5] hover:border-[#ef4444]'
                                : 'bg-[#eff4ff] border-[#c3c6d7] hover:border-[#004ac6]'
                            }`}
                            title="Click để chỉnh sửa"
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span className="text-label-sm font-semibold text-[#0f172a] leading-tight truncate">
                                {slot.subjectName}
                              </span>
                              {hasConflict && (
                                <span className="material-symbols-outlined text-[14px] text-[#ef4444] flex-none" aria-label="Xung đột">
                                  warning
                                </span>
                              )}
                            </div>
                            <p className="text-label-sm text-[#64748b] mt-0.5 truncate">{slot.teacherName}</p>
                            <span className="inline-flex items-center gap-0.5 mt-1 px-1.5 py-0.5 bg-white/70 rounded text-label-sm text-[#334155] border border-[#e2e8f0]">
                              <span className="material-symbols-outlined text-[12px]">door_open</span>
                              {slot.room}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openModal(day, period)}
                            className={`w-full ${cellExams.length > 0 ? 'h-[40px]' : 'h-[76px]'} rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] hover:border-[#004ac6] hover:bg-[#eff4ff] transition-all flex items-center justify-center group`}
                            title="Click để thêm tiết học"
                            aria-label={`Thêm tiết ${period} ngày ${DAY_LABELS[day]}`}
                          >
                            <span className="material-symbols-outlined text-[20px] text-[#cbd5e1] group-hover:text-[#004ac6] transition-colors">
                              add
                            </span>
                          </button>
                        )}

                        {/* Thẻ lịch kiểm tra / thi trùng ngày & tiết (nhấn để chuyển sang tab Quản lý Lịch thi) */}
                        {cellExams.map((exam) => (
                          <button
                            key={exam.id ?? `${exam.subject_name}-${exam.exam_date}`}
                            type="button"
                            onClick={() => handleSwitchTab('exams')}
                            title="Nhấn để quản lý lịch kiểm tra & thi"
                            className="w-full text-left bg-[#fef2f2] border border-[#f87171] hover:border-[#dc2626] rounded-lg p-2 flex flex-col gap-0.5 transition-colors"
                          >
                            <span className="text-[10px] font-bold uppercase text-[#b91c1c] leading-none">
                              {exam.exam_type || exam.examType || 'Kiểm tra / Thi'}
                            </span>
                            <span className="text-label-sm font-semibold text-[#991b1b] leading-tight line-clamp-2">
                              {exam.subject_name || exam.subjectName}
                            </span>
                            <span className="text-[10px] text-[#7f1d1d]">
                              {String(exam.start_time || exam.startTime || '').slice(0, 5)}
                              {exam.room ? ` · ${exam.room}` : ''}
                            </span>
                          </button>
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
        </>
      )}

      {/* ── Add/Edit Modal ── */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={
          editingSlot
            ? `Chỉnh sửa tiết học — ${DAY_LABELS[clickedCell?.dayOfWeek]} Tiết ${clickedCell?.period}`
            : `Thêm tiết học — ${clickedCell ? `${DAY_LABELS[clickedCell.dayOfWeek]} Tiết ${clickedCell.period}` : ''}`
        }
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Context info */}
          {clickedCell && (
            <div className="flex items-center gap-2 px-3 py-2 bg-[#eff4ff] rounded-lg border border-[#c3c6d7] text-body-sm text-[#004ac6]">
              <span className="material-symbols-outlined text-[16px]">info</span>
              Lớp {selectedClass} · {DAY_LABELS[clickedCell.dayOfWeek]} · Tiết {clickedCell.period}
            </div>
          )}

          {clickedCell && conflictKeys.has(clickedCell.dayOfWeek + '-' + clickedCell.period) && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p className="font-semibold">Xung đột của tiết đang lưu</p>
              <p className="mt-1 whitespace-pre-line">{conflictKeys.get(clickedCell.dayOfWeek + '-' + clickedCell.period)}</p>
            </div>
          )}

          {/* Modal error */}
          {modalError && (
            <div className="flex items-center gap-2 px-3 py-2 bg-[#fef2f2] rounded-lg border border-[#fecaca] text-body-sm text-[#b91c1c]">
              <span className="material-symbols-outlined text-[16px]">error</span>
              {modalError}
            </div>
          )}

          {/* Subject */}
          <div className="flex flex-col gap-1.5">
            <label className="text-label-sm font-medium text-[#434655]">
              Môn học <span className="text-[#ef4444]">*</span>
            </label>
            <select
              value={modalForm.subjectName}
              onChange={(e) => handleFormChange('subjectName', e.target.value)}
              required
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all"
            >
              <option value="">Chọn môn học...</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>

          {/* Teacher */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="schedule-teacher" className="text-label-sm font-medium text-[#434655]">
              Tài khoản giáo viên <span className="text-[#ef4444]">*</span>
            </label>
            <select
              id="schedule-teacher"
              value={modalForm.teacherUserId}
              onChange={(e) => handleFormChange('teacherUserId', e.target.value)}
              required
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all"
            >
              <option value="">Chọn tài khoản giáo viên...</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>{teacher.full_name} · {teacher.username}</option>
              ))}
            </select>
            {editingSlot && !modalForm.teacherUserId && editingSlot.teacherName && (
              <p className="text-label-sm text-[#64748b]">Lịch cũ ghi {editingSlot.teacherName}. Chọn tài khoản nhận tiết để cập nhật phân công.</p>
            )}
          </div>

          {/* Room */}
          <div className="flex flex-col gap-1.5">
            <label className="text-label-sm font-medium text-[#434655]">
              Phòng học <span className="text-[#ef4444]">*</span>
            </label>
            <input
              type="text"
              value={modalForm.room}
              onChange={(e) => handleFormChange('room', e.target.value)}
              placeholder="Ví dụ: P201, PTN1, SG..."
              required
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#f1f5f9]">
            {/* Delete button — chỉ hiện khi đang sửa */}
            <div>
              {editingSlot && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isDeleting || isSaving}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#fca5a5] text-[#b91c1c] text-body-sm font-medium hover:bg-[#fef2f2] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {isDeleting ? (
                    <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                  ) : (
                    <span className="material-symbols-outlined text-[16px]">delete</span>
                  )}
                  Xóa tiết
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 rounded-lg border border-[#e2e8f0] text-[#475569] text-body-sm font-medium hover:bg-[#f8fafc] transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-body-sm shadow-elevation-1 transition-all"
              >
                {isSaving ? (
                  <>
                    <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                    Đang lưu...
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[18px]">save</span>
                    {editingSlot ? 'Cập nhật' : 'Thêm tiết học'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}

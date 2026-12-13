/**
 * Tầng dữ liệu giao diện cho biểu đồ chuyên cần theo ngày của BGH.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 13/12/2026.
 */
import { apiClient } from '../api/client.js';
import { schoolToday as attendanceToday, schoolWeekStart as attendanceWeekStart, shiftSchoolDate as shiftAttendanceDate } from './schoolCalendar.js';
export { attendanceToday, attendanceWeekStart, shiftAttendanceDate };

const statusKeys = new Map([
  ['PRESENT', 'present'], ['LATE', 'late'],
  ['EXCUSED', 'excused'], ['ABSENT_PERMISSION', 'excused'],
  ['UNEXCUSED', 'unexcused'], ['ABSENT_NO_PERMISSION', 'unexcused'],
  ['ABSENT', 'unclassified'],
]);

/**
 * Xác định các ngày trong tuần và các lớp có tiết đã lưu vào từng ngày.
 * @param {Object} scope - Thứ Hai của tuần và ngày bắt đầu, kết thúc học kỳ.
 * @param {Array<Object>} slots - Các tiết học thực tế của tuần, có chỉ số ngày từ 1 đến 7.
 * @returns {Array<Object>} Bảy ngày, kèm tập lớp có lịch và trạng thái trong kỳ.
 */
export function attendanceDays({ weekStart, startDate, endDate }, slots) {
  const days = Array.from({ length: 7 }, (_, offset) => {
    const date = shiftAttendanceDate(weekStart, offset);
    return { date, inTerm: startDate <= date && date <= endDate, classes: new Set() };
  });
  for (const { classId, dayOfWeek, subjectName, period } of slots) {
    const day = days[Number(dayOfWeek) - 1];
    if (day?.inTerm && classId && subjectName?.trim() && Number(period) > 0) day.classes.add(classId);
  }
  return days;
}

/**
 * Tính số lượt và tỷ lệ ngày từ bản ghi đầu giờ. Sĩ số hiện tại chỉ dùng để đối soát tuần này.
 * @param {Array<Object>} days - Các ngày và lớp theo thời khóa biểu.
 * @param {Map<string, Array<Object>>} recordsByDate - Bản ghi đầu giờ theo ngày.
 * @param {Array<Object>|null} activeStudents - Danh sách đang học hiện tại, hoặc null nếu không đối soát được.
 * @param {string} today - Ngày hiện tại theo múi giờ nhà trường.
 * @returns {Object} Chuỗi thống kê ngày và các chỉ số tuần.
 */
export function summarizeAttendanceWeek(days, recordsByDate, activeStudents, today) {
  const rosterByClass = new Map();
  for (const student of activeStudents ?? []) {
    if (!rosterByClass.has(student.class_name)) rosterByClass.set(student.class_name, new Set());
    rosterByClass.get(student.class_name).add(student.student_code);
  }

  const rows = days.map(({ date, inTerm, classes }) => {
    const row = { date, rate: null, expected: null, missing: null };
    if (!inTerm) return { ...row, state: 'outside' };
    if (!classes.size) return { ...row, state: 'off' };
    if (date > today) return { ...row, state: 'future' };

    const counts = { present: 0, late: 0, excused: 0, unexcused: 0, unclassified: 0 };
    const seen = new Map([...classes].map(className => [className, new Set()]));
    let rosterMatches = activeStudents !== null;
    for (const record of recordsByDate.get(date) ?? []) {
      const students = seen.get(record.class_name);
      const key = statusKeys.get(String(record.status).toUpperCase());
      if (!students || !record.student_code || !key || students.has(record.student_code) ||
        record.period == null || Number(record.period) !== 0 || record.att_date !== date) continue;
      students.add(record.student_code);
      counts[key] += 1;
      if (!rosterByClass.get(record.class_name)?.has(record.student_code)) rosterMatches = false;
    }

    // Thống kê Dashboard tính đi muộn là có mặt. Bản ghi vắng cũ chưa phân loại vẫn là một lượt hợp lệ.
    const present = counts.present + counts.late;
    const recorded = present + counts.excused + counts.unexcused + counts.unclassified;
    const expected = rosterMatches ? [...classes].reduce((total, name) => total + (rosterByClass.get(name)?.size ?? 0), 0) : null;
    const missing = expected == null ? null : expected - recorded;
    const state = !recorded ? 'unmarked' : expected == null ? 'unverified' : missing ? 'partial' : 'complete';
    return { ...row, ...counts, date, present, recorded, expected, missing, state,
      rate: recorded ? present / recorded * 100 : null };
  });

  const measured = rows.filter(row => row.rate !== null);
  const weekly = measured.reduce((total, row) => ({
    present: total.present + row.present,
    recorded: total.recorded + row.recorded,
  }), { present: 0, recorded: 0 });
  return {
    rows,
    rate: weekly.recorded ? weekly.present / weekly.recorded * 100 : null,
    high: measured.length ? Math.max(...measured.map(row => row.rate)) : null,
    low: measured.length ? Math.min(...measured.map(row => row.rate)) : null,
    incomplete: rows.some(row => row.state === 'unmarked' || row.state === 'partial'),
    unverified: rows.some(row => row.recorded != null && row.expected == null),
  };
}

/**
 * Kết hợp các API hiện có, với tối đa một truy vấn điểm danh cho mỗi ngày học đã đến.
 * @param {Object} scope - Tuần và giới hạn của kỳ cần đọc.
 * @param {string} scope.today - Ngày hiện tại của nhà trường.
 * @param {AbortSignal} signal - Hủy yêu cầu khi chuyển tuần hoặc học kỳ.
 * @returns {Promise<Object>} Dữ liệu biểu đồ và trạng thái đã có lịch hay chưa.
 * @throws {Error} Khi thời khóa biểu hoặc dữ liệu điểm danh không hợp lệ.
 */
export async function loadWeeklyAttendance({ weekStart, startDate, endDate, today }, signal) {
  const schedule = await apiClient(`/schedules?${new URLSearchParams({ classId: '__meta__', weekStart })}`, { signal });
  if (!schedule?.success || !Array.isArray(schedule.allWeekSlots)) {
    throw new Error('Dữ liệu thời khóa biểu không hợp lệ.');
  }
  const days = attendanceDays({ weekStart, startDate, endDate }, schedule.allWeekSlots);
  const schoolDays = days.filter(day => day.classes.size > 0);
  const passedDays = schoolDays.filter(day => day.date <= today);
  const [dates, roster] = await Promise.all([
    Promise.all(passedDays.map(async ({ date }) => {
      const records = await apiClient(`/attendance?${new URLSearchParams({ attDate: date, period: 0 })}`, { signal });
      if (!Array.isArray(records)) throw new Error('Dữ liệu điểm danh không hợp lệ.');
      return [date, records];
    })),
    passedDays.length && weekStart === attendanceWeekStart(today)
      ? apiClient('/students?page=1&limit=0&status=ACTIVE', { signal }).catch(() => null)
      : null,
  ]);
  const activeStudents = roster?.success && Array.isArray(roster.data) && roster.total === roster.data.length
    ? roster.data : null;
  return { ...summarizeAttendanceWeek(days, new Map(dates), activeStudents, today), hasSchedule: schoolDays.length > 0 };
}

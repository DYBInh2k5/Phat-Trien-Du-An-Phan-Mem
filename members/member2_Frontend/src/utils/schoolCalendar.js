/**
 * Tầng tiện ích giao diện. Chuẩn hóa ngày lịch và tuần học theo múi giờ nhà trường.
 * Tác giả: Nhóm HTQLLH / Codex, 13/12/2026.
 */
const schoolDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

/** @param {Date} [now] - Thời điểm hiện tại. @returns {string} Ngày tại Việt Nam dạng YYYY-MM-DD. */
export function schoolToday(now = new Date()) {
  return schoolDate.format(now);
}

/**
 * Dịch ngày lịch bằng UTC để không lệch khi thiết bị dùng múi giờ khác.
 * @param {string} day - Ngày dạng YYYY-MM-DD.
 * @param {number} offset - Số ngày dịch.
 * @returns {string} Ngày sau khi dịch.
 */
export function shiftSchoolDate(day, offset) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** @param {string} day - Ngày dạng YYYY-MM-DD. @returns {string} Thứ Hai của tuần đó. */
export function schoolWeekStart(day) {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return shiftSchoolDate(day, -((weekday + 6) % 7));
}

/**
 * Sinh danh sách tuần giao với kỳ học. Khi chưa tải được mốc kỳ, dùng tuần hiện tại.
 * @param {string} [startDate] - Ngày đầu kỳ.
 * @param {string} [endDate] - Ngày cuối kỳ.
 * @param {string} currentWeek - Thứ Hai của tuần hiện tại.
 * @returns {{value: string, label: string}[]} Tuần học theo khóa API và nhãn giao diện.
 */
export function schoolWeekOptions(startDate, endDate, currentWeek) {
  const first = startDate && endDate ? schoolWeekStart(startDate) : currentWeek;
  const last = startDate && endDate ? schoolWeekStart(endDate) : currentWeek;
  const weeks = [];
  for (let value = first; value <= last; value = shiftSchoolDate(value, 7)) {
    const end = shiftSchoolDate(value, 6);
    const [year, month, day] = value.split('-');
    const [endYear, endMonth, endDay] = end.split('-');
    const startLabel = year === endYear ? `${day}/${month}` : `${day}/${month}/${year}`;
    weeks.push({ value, label: `Tuần ${startLabel} – ${endDay}/${endMonth}/${endYear}` });
  }
  return weeks;
}

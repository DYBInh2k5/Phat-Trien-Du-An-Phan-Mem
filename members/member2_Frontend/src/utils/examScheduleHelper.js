/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/utils/examScheduleHelper.js
 * Vai trò: Hàm tiện ích ánh xạ lịch kiểm tra & thi (GET /api/exams) lên lưới Thời khóa biểu tuần
 * Kiến trúc: Frontend Utility Layer (dùng chung cho TimetablePage & StudentSchedulePage)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * ==============================================================================
 */

/** Mốc phút bắt đầu chuẩn của 10 tiết học trong ngày (dùng để quy đổi start_time -> tiết 1..10) */
const PERIOD_START_MINUTES = [
  { period: 1,  minutes: 7 * 60 + 0  }, // 07:00
  { period: 2,  minutes: 7 * 60 + 50 }, // 07:50
  { period: 3,  minutes: 8 * 60 + 40 }, // 08:40
  { period: 4,  minutes: 9 * 60 + 35 }, // 09:35
  { period: 5,  minutes: 10 * 60 + 25 }, // 10:25
  { period: 6,  minutes: 13 * 60 + 0  }, // 13:00
  { period: 7,  minutes: 13 * 60 + 50 }, // 13:50
  { period: 8,  minutes: 14 * 60 + 40 }, // 14:40
  { period: 9,  minutes: 15 * 60 + 30 }, // 15:30
  { period: 10, minutes: 16 * 60 + 20 }, // 16:20
];

/**
 * Quy đổi chuỗi giờ bắt đầu ("07:30", "13:15:00") sang số thứ tự tiết học gần nhất (1..10).
 * @param {string} [startTime='07:30'] - Giờ bắt đầu kỳ thi từ API
 * @returns {number} Số thứ tự tiết học (1..10)
 */
export function mapStartTimeToPeriod(startTime = '07:30') {
  const parts = String(startTime || '07:30').trim().split(':');
  const hour = Number(parts[0]);
  const minute = Number(parts[1] || 0);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return 1;

  const target = hour * 60 + minute;
  let best = PERIOD_START_MINUTES[0];
  let minDiff = Math.abs(target - best.minutes);

  for (const item of PERIOD_START_MINUTES) {
    const diff = Math.abs(target - item.minutes);
    if (diff < minDiff) {
      minDiff = diff;
      best = item;
    }
  }
  return best.period;
}

/**
 * Tính chuỗi ngày YYYY-MM-DD của một thứ trong tuần đang chọn.
 * @param {string} weekStart - Ngày Thứ Hai đầu tuần (YYYY-MM-DD)
 * @param {number} dayOfWeek - 1 (Thứ Hai) .. 5 (Thứ Sáu)
 * @returns {string} Ngày dạng YYYY-MM-DD
 */
export function getWeekDateIso(weekStart, dayOfWeek) {
  const [y, m, d] = String(weekStart).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + (dayOfWeek - 1));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/**
 * Xây dựng bản đồ ánh xạ lịch thi vào từng ô lưới thời khóa biểu theo tuần đang chọn.
 * Khóa: `${dayOfWeek}_${period}` (ví dụ: `"1_2"` là Thứ Hai, Tiết 2).
 * @param {Array<Object>} exams - Danh sách lịch thi trả về từ GET /api/exams
 * @param {string} weekStart - Ngày Thứ Hai đầu tuần (YYYY-MM-DD)
 * @returns {Record<string, Array<Object>>} Map ô thời khóa biểu -> danh sách kỳ thi
 */
export function buildExamSlotMap(exams = [], weekStart) {
  if (!weekStart || !Array.isArray(exams) || exams.length === 0) return {};

  // Tạo map ngày YYYY-MM-DD -> dayOfWeek (1..5) cho tuần đang chọn
  const dateToDay = {};
  for (let day = 1; day <= 5; day++) {
    dateToDay[getWeekDateIso(weekStart, day)] = day;
  }

  const map = {};
  for (const exam of exams) {
    const isoDate = String(exam.exam_date || exam.examDate || '').slice(0, 10);
    const dayOfWeek = dateToDay[isoDate];
    if (!dayOfWeek) continue;

    const period = mapStartTimeToPeriod(exam.start_time || exam.startTime);
    const key = `${dayOfWeek}_${period}`;
    if (!map[key]) map[key] = [];
    map[key].push(exam);
  }
  return map;
}

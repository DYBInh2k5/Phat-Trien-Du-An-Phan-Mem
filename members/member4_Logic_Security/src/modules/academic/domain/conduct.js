import { RESULT_LEVELS } from './ranking.js';

/** Ngưỡng GỢI Ý rèn luyện từ chuyên cần (cấu hình được). Duyệt từ trên xuống. */
export const CONDUCT_RULES = Object.freeze([
  Object.freeze({ level: RESULT_LEVELS.TOT, maxUnexcused: 2, maxLate: 3 }),
  Object.freeze({ level: RESULT_LEVELS.KHA, maxUnexcused: 5, maxLate: 8 }),
  Object.freeze({ level: RESULT_LEVELS.DAT, maxUnexcused: 10, maxLate: 15 }),
]);

/**
 * Gom số buổi theo trạng thái điểm danh (khớp CHECK của attendance_records).
 * @param {{ status: string, total: number }[]} rows
 */
export function summarizeAttendance(rows) {
  const summary = { present: 0, excused: 0, unexcused: 0, late: 0 };
  const map = {
    PRESENT: 'present',
    ABSENT_EXCUSED: 'excused',
    ABSENT_UNEXCUSED: 'unexcused',
    LATE: 'late',
  };
  for (const { status, total } of rows) {
    const key = map[status];
    if (key) {
      summary[key] += total;
    }
  }
  return summary;
}

/** GỢI Ý mức rèn luyện. Kết quả chính thức do GVCN quyết định. */
export function suggestConduct({ unexcused, late }, rules = CONDUCT_RULES) {
  const matched = rules.find((rule) => unexcused <= rule.maxUnexcused && late <= rule.maxLate);
  return matched ? matched.level : RESULT_LEVELS.CHUA_DAT;
}

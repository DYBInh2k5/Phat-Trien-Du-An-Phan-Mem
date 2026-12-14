/**
 * Kiểm thử dữ liệu của biểu đồ chuyên cần tại tầng giao diện BGH.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 13/12/2026.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client.js';
import { attendanceDays, attendanceToday, attendanceWeekStart, loadWeeklyAttendance, summarizeAttendanceWeek } from '../utils/weeklyAttendance.js';

vi.mock('../api/client.js', () => ({ apiClient: vi.fn() }));

const scope = { weekStart: '2026-12-07', startDate: '2026-09-05', endDate: '2027-01-15', today: '2026-12-10' };
const classA = '10A1';

/**
 * Tạo tiết mẫu ở ngày đã chọn, dùng cấu trúc trả về của API thời khóa biểu.
 * @param {number} dayOfWeek - Ngày từ thứ Hai đến Chủ Nhật.
 * @param {number} [period=1] - Tiết học.
 * @returns {Object} Tiết của lớp đang kiểm thử.
 */
function slot(dayOfWeek, period = 1) {
  return { classId: classA, dayOfWeek, period, subjectName: 'Toán' };
}

/**
 * Tạo bản ghi đầu giờ hoặc theo tiết cho một ngày kiểm thử.
 * @param {string} date - Ngày học.
 * @param {string} code - Mã học sinh.
 * @param {string} status - Trạng thái lưu trong API.
 * @param {number} [period=0] - Đầu giờ hoặc tiết.
 * @returns {Object} Bản ghi điểm danh mẫu.
 */
function record(date, code, status, period = 0) {
  return { class_name: classA, att_date: date, student_code: code, status, period };
}

beforeEach(() => vi.resetAllMocks());

it('đổi ngày theo giờ Việt Nam và nhận cả lịch cuối tuần trong giới hạn học kỳ', () => {
  expect(attendanceToday(new Date('2026-12-06T17:01:00Z'))).toBe('2026-12-07');
  expect(attendanceWeekStart('2026-12-06')).toBe('2026-11-30');
  const days = attendanceDays({ ...scope, startDate: '2026-12-08' }, [slot(1), slot(2), slot(2, 2), slot(6)]);
  expect(days[0]).toMatchObject({ inTerm: false, classes: new Set() });
  expect(days[1].classes).toEqual(new Set([classA]));
  expect(days[5].classes).toEqual(new Set([classA]));
  expect(days[6].classes.size).toBe(0);
});

it('tính tỷ lệ tuần theo lượt, phân biệt 0%, lịch trống, chưa điểm danh và ngày chưa đến', () => {
  const monday = '2026-12-07';
  const tuesday = '2026-12-08';
  const days = attendanceDays(scope, [slot(1), slot(2), slot(4), slot(5)]);
  const roster = ['A', 'B', 'C', 'D', 'E'].map(student_code => ({ student_code, class_name: classA }));
  const data = new Map([
    [monday, [record(monday, 'A', 'ABSENT_NO_PERMISSION'), record(monday, 'B', 'PRESENT', 1)]],
    [tuesday, [record(tuesday, 'A', 'PRESENT'), record(tuesday, 'B', 'LATE'), record(tuesday, 'C', 'PRESENT'),
      record(tuesday, 'D', 'ABSENT_PERMISSION'), record(tuesday, 'D', 'ABSENT_PERMISSION'), record(tuesday, 'E', 'UNKNOWN')]],
    ['2026-12-09', [record('2026-12-09', 'A', 'PRESENT')]],
  ]);
  const result = summarizeAttendanceWeek(days, data, roster, scope.today);
  expect(result.rows[0]).toMatchObject({ state: 'partial', rate: 0, missing: 4, unexcused: 1 });
  expect(result.rows[1]).toMatchObject({ state: 'partial', rate: 75, present: 3, late: 1, excused: 1, missing: 1 });
  expect(result.rows.slice(2, 5).map(({ state, rate }) => [state, rate])).toEqual([['off', null], ['unmarked', null], ['future', null]]);
  expect(result).toMatchObject({ rate: 60, high: 75, low: 0, incomplete: true, unverified: false });
});

it('giữ số lượt thực tế khi thiếu sĩ số lịch sử hoặc trạng thái vắng cũ chưa được phân loại', () => {
  const date = '2026-12-07';
  const days = attendanceDays(scope, [slot(1)]);
  const data = new Map([[date, [record(date, 'A', 'ABSENT')]]]);
  const result = summarizeAttendanceWeek(days, data, null, scope.today);
  expect(result.rows[0]).toMatchObject({ state: 'unverified', rate: 0, expected: null, missing: null, unclassified: 1 });
  expect(result.unverified).toBe(true);
});

it('chỉ gọi điểm danh đầu giờ cho ngày có lịch và đã đến, không lấy sĩ số hiện tại để tính tuần cũ', async () => {
  apiClient.mockImplementation(async path => {
    if (path.startsWith('/schedules')) return { success: true, allWeekSlots: [slot(1), slot(4), slot(5), slot(6)] };
    if (path.startsWith('/students')) return { success: true, data: [], total: 0 };
    return [];
  });
  const signal = new AbortController().signal;
  await loadWeeklyAttendance(scope, signal);
  expect(apiClient.mock.calls.map(([path]) => path)).toEqual([
    '/schedules?classId=__meta__&weekStart=2026-12-07', '/attendance?attDate=2026-12-07&period=0',
    '/attendance?attDate=2026-12-10&period=0', '/students?page=1&limit=0&status=ACTIVE',
  ]);
  expect(apiClient.mock.calls.every(([, options]) => options.signal === signal)).toBe(true);
  apiClient.mockClear();
  await loadWeeklyAttendance({ ...scope, weekStart: '2026-11-30' }, signal);
  expect(apiClient.mock.calls.some(([path]) => path.startsWith('/students'))).toBe(false);
});

it('báo lỗi khi API trả sai cấu trúc thay vì biến ngày lỗi thành ngày chưa điểm danh', async () => {
  apiClient.mockResolvedValue(null)
    .mockResolvedValueOnce({ success: true, allWeekSlots: [slot(1)] })
    .mockResolvedValueOnce({ data: [] });
  await expect(loadWeeklyAttendance(scope, new AbortController().signal)).rejects.toThrow('Dữ liệu điểm danh không hợp lệ.');
});

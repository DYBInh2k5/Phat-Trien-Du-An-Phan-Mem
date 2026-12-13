/**
 * AttendancePage.test.jsx
 * Tests: class lock GVCN, ngày có lịch học, ngày không có lịch, toggle trạng thái
 * Tầng kiểm thử React, Nhóm HTQLLH / Codex, cập nhật 13/12/2026 cho các trạng thái vắng lưu trong API.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { apiClient } from '../api/client.js';
import AttendancePage from '../pages/gv/AttendancePage.jsx';

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock('../api/client.js', () => ({ apiClient: vi.fn() }));

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
  default: { Provider: ({ children }) => children },
  AuthProvider: ({ children }) => children,
}));

vi.mock('../api/stubs.js', () => ({
  fetchAttendance: vi.fn(),
  fetchClasses: vi.fn(),
  handleSaveAttendance: vi.fn(),
  fetchSchedulePageData: vi.fn(),
  fetchStudents: vi.fn(),
}));

import { useAuth } from '../context/AuthContext.jsx';
import {
  fetchAttendance,
  fetchClasses,
  fetchSchedulePageData,
  fetchStudents,
  handleSaveAttendance,
} from '../api/stubs.js';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** @returns {Object} Lịch lớp chủ nhiệm có tiết vào ngày thứ Hai cố định của ca kiểm thử. */
function makeScheduleWithToday() {
  return {
    success: true,
    slots: [{ classId: '10A1', dayOfWeek: 1, period: 1, subjectName: 'Toán', teacherName: 'GV Test' }],
    allWeekSlots: [],
  };
}

function makeScheduleEmpty() {
  return { success: true, slots: [], allWeekSlots: [] };
}

const gvcnAuth = {
  user: { id: 1, name: 'GV Chủ Nhiệm', role: 'GVCN', className: '10A1' },
  role: 'GVCN',
  className: '10A1',
  isAuthenticated: true,
  isRestoringSession: false,
};

function renderPage() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AttendancePage />
    </MemoryRouter>
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('AttendancePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.mockResolvedValue([]);
    // Dùng thứ Hai theo lịch Việt Nam để ca có tiết chạy được cả khi CI chạy cuối tuần.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T08:00:00+07:00'));
    fetchAttendance.mockResolvedValue([]); // API đã xác nhận chưa có điểm danh
    handleSaveAttendance.mockResolvedValue({ success: true });
  });
  afterEach(() => vi.useRealTimers());

  it('hiện cảnh báo cấm thi của lớp chủ nhiệm khi vượt ngưỡng năm học', async () => {
    useAuth.mockReturnValue(gvcnAuth);
    fetchSchedulePageData.mockResolvedValue(makeScheduleWithToday());
    fetchStudents.mockResolvedValue([]);
    apiClient.mockResolvedValue([{ studentCode: 'HS01', studentName: 'Học sinh A', absentSessions: 46 }]);
    renderPage();
    expect(await screen.findByText(/Cảnh báo cấm thi/)).toBeVisible();
    expect(screen.getByText('Học sinh A · 46 buổi')).toBeVisible();
  });

  it('đọc lại các mã vắng hiện tại và lịch sử, giữ trạng thái đi trễ', async () => {
    useAuth.mockReturnValue(gvcnAuth);
    fetchSchedulePageData.mockResolvedValue(makeScheduleWithToday());
    const statuses = ['ABSENT', 'EXCUSED', 'UNEXCUSED', 'ABSENT_NO_PERMISSION', 'ABSENT_PERMISSION', 'LATE'];
    const roster = statuses.map((_, index) => ({ student_code: `HS${index}`, full_name: `Học sinh ${index}` }));
    fetchStudents.mockResolvedValue(roster);
    fetchAttendance.mockResolvedValue(roster.map((student, index) => ({
      ...student, status: statuses[index], late_minutes: statuses[index] === 'LATE' ? 7 : 0,
    })));

    const { unmount } = renderPage();
    /**
     * Đối chiếu các nút trạng thái và số phút đi trễ trước và sau khi tải lại.
     * @returns {Promise<void>} Hoàn tất khi mọi dòng hiển thị đúng trạng thái đã lưu.
     * @throws {Error} Khi thiếu dòng hoặc trạng thái hiển thị sai.
     */
    const assertStatuses = async () => {
      const rows = await screen.findAllByRole('listitem');
      expect(rows).toHaveLength(statuses.length);
      rows.slice(0, -1).forEach((row) => {
        expect(within(row).getByRole('button', { name: 'Vắng' })).toHaveAttribute('aria-pressed', 'true');
      });
      expect(within(rows.at(-1)).getByRole('button', { name: 'Đi trễ' })).toHaveAttribute('aria-pressed', 'true');
      expect(within(rows.at(-1)).getByRole('spinbutton')).toHaveValue(7);
    };
    await assertStatuses();
    fireEvent.click(screen.getByRole('button', { name: /Lưu Đầu giờ/i }));
    await waitFor(() => expect(handleSaveAttendance).toHaveBeenCalledWith(expect.objectContaining({
      entries: expect.arrayContaining([{ studentCode: 'HS0', studentName: 'Học sinh 0', status: 'absent', lateMinutes: 0 }]),
    })));
    unmount();
    renderPage();
    await assertStatuses();
  });

  it('khóa lưu khi không đọc được bản ghi điểm danh đã có', async () => {
    useAuth.mockReturnValue(gvcnAuth);
    fetchSchedulePageData.mockResolvedValue(makeScheduleWithToday());
    fetchStudents.mockResolvedValue([{ student_code: 'HS001', full_name: 'Học sinh kiểm thử' }]);
    fetchAttendance.mockRejectedValue(new Error('Không thể kết nối dữ liệu điểm danh.'));

    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể kết nối dữ liệu điểm danh.');
    expect(screen.getByRole('button', { name: /Lưu Đầu giờ/i })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Có mặt' })).toBeNull();
  });

  // A. GVCN class lock — chip cố định, không có dropdown lớp học
  it('A. GVCN: hiển thị chip lớp cố định, không có dropdown lớp học', async () => {
    useAuth.mockReturnValue(gvcnAuth);
    fetchSchedulePageData.mockResolvedValue(makeScheduleEmpty());
    fetchStudents.mockResolvedValue([]);

    renderPage();

    // Chip lớp phải xuất hiện
    await waitFor(() => {
      expect(screen.getByText('10A1')).toBeInTheDocument();
    });

    // Không có select dropdown cho lớp học (GVCN class is fixed)
    const selects = document.querySelectorAll('select');
    // Nếu có select thì không phải là select chứa option '10A1'
    const classSelect = Array.from(selects).find((s) =>
      Array.from(s.options).some((o) => o.value === '10A1')
    );
    expect(classSelect).toBeUndefined();
  });

  // B. Ngày có lịch học → hiển thị danh sách học sinh và nút lưu
  it('B. Ngày có lịch học: hiển thị học sinh và nút Lưu điểm danh enabled', async () => {
    useAuth.mockReturnValue(gvcnAuth);
    fetchSchedulePageData.mockResolvedValue(makeScheduleWithToday());
    fetchStudents.mockResolvedValue([
      { student_code: 'HS001', full_name: 'Nguyễn Thị Ánh', class_name: '10A1' },
    ]);

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Thị Ánh')).toBeInTheDocument();
    });

    const saveBtn = screen.getByRole('button', { name: /Lưu (điểm danh|Đầu giờ|Tiết)/i });
    expect(saveBtn).not.toBeDisabled();
  });

  // C. Ngày không có lịch học → text "không có lịch học", nút lưu disabled
  it('C. Ngày không có lịch học: hiển thị thông báo và nút lưu bị disabled', async () => {
    useAuth.mockReturnValue(gvcnAuth);
    fetchSchedulePageData.mockResolvedValue(makeScheduleEmpty());
    fetchStudents.mockResolvedValue([]);

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/không có (tiết|lịch) học/i)).toBeInTheDocument();
    });

    const saveBtn = screen.getByRole('button', { name: /Lưu (điểm danh|Đầu giờ|Tiết)/i });
    expect(saveBtn).toBeDisabled();
  });

  // D. Toggle trạng thái điểm danh — click nút "Vắng" → aria-pressed="true"
  it('D. Toggle trạng thái: click Vắng → button có aria-pressed=true', async () => {
    useAuth.mockReturnValue(gvcnAuth);
    fetchSchedulePageData.mockResolvedValue(makeScheduleWithToday());
    fetchStudents.mockResolvedValue([
      { student_code: 'HS001', full_name: 'Nguyễn Thị Ánh', class_name: '10A1' },
    ]);

    renderPage();

    // Chờ học sinh xuất hiện
    await waitFor(() => {
      expect(screen.getByText('Nguyễn Thị Ánh')).toBeInTheDocument();
    });

    // Tìm button "Vắng" (aria-label="Vắng")
    const absentBtn = screen.getByRole('button', { name: 'Vắng' });

    // Ban đầu "Có mặt" là active, "Vắng" chưa active
    expect(absentBtn).toHaveAttribute('aria-pressed', 'false');

    // Click vắng
    fireEvent.click(absentBtn);

    // Sau click: "Vắng" phải có aria-pressed="true"
    expect(absentBtn).toHaveAttribute('aria-pressed', 'true');
  });
});

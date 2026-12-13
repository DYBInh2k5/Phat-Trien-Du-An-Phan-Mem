/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/tests/StudentSchedulePage.test.jsx
 * Vai trò: Kiểm thử giao diện Thời khóa biểu HS/PH (PBI-96)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * ==============================================================================
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import StudentSchedulePage from '../pages/student/StudentSchedulePage.jsx';

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../api/stubs.js', () => ({
  fetchScheduleTemplates: vi.fn(),
  fetchExams: vi.fn(),
}));

import { useAuth } from '../context/AuthContext.jsx';
import { fetchScheduleTemplates, fetchExams } from '../api/stubs.js';

describe('StudentSchedulePage — Bỏ hardcode 10A1/2024-11-11 & map snake_case/camelCase (PBI-96)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('đọc đúng user.className (11B1), map snake_case từ API và hiển thị phòng học động', async () => {
    useAuth.mockReturnValue({
      user: { id: 10, role: 'HS', className: '11B1' },
      isRestoringSession: false,
    });
    fetchScheduleTemplates.mockResolvedValue([
      {
        id: 1,
        class_id: '11B1',
        day_of_week: 1,
        period: 1,
        subject_name: 'Vật lý',
        teacher_name: 'Đỗ Văn Long',
        room: 'P.205',
      },
    ]);
    fetchExams.mockResolvedValue([]);

    render(<StudentSchedulePage />);

    await waitFor(() => {
      expect(fetchScheduleTemplates).toHaveBeenCalledWith('11B1');
      expect(fetchExams).toHaveBeenCalledWith({ className: '11B1' });
    });

    expect(screen.getByText('Vật lý')).toBeInTheDocument();
    expect(screen.getByText('Đỗ Văn Long')).toBeInTheDocument();
    expect(screen.getAllByText('P.205').length).toBeGreaterThan(0);
    expect(screen.queryByText(/P\.302/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Lớp 10A1/)).not.toBeInTheDocument();
  });

  it('hiển thị thông báo lỗi khi tài khoản chưa được liên kết lớp học', async () => {
    useAuth.mockReturnValue({
      user: { id: 20, role: 'PH', className: '' },
      isRestoringSession: false,
    });

    render(<StudentSchedulePage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Tài khoản chưa được liên kết với lớp học nào.');
    expect(fetchScheduleTemplates).not.toHaveBeenCalled();
  });
});

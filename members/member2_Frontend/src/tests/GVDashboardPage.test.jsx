/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/tests/GVDashboardPage.test.jsx
 * Vai trò: Kiểm thử GVDashboardPage bỏ hardcode 10A1 & năm học 2024-2025 (PBI-97)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * ==============================================================================
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import GVDashboardPage from '../pages/gv/GVDashboardPage.jsx';

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../context/SemesterContext.jsx', () => ({
  useSemester: vi.fn(),
}));

vi.mock('../api/stubs.js', () => ({
  fetchMyTeachingAssignments: vi.fn(),
  fetchGradebookPageData: vi.fn(),
  fetchScheduleTemplates: vi.fn(),
  fetchAttendanceSummary: vi.fn(),
  fetchClasses: vi.fn(),
}));

import { useAuth } from '../context/AuthContext.jsx';
import { useSemester } from '../context/SemesterContext.jsx';
import {
  fetchMyTeachingAssignments,
  fetchGradebookPageData,
  fetchScheduleTemplates,
  fetchAttendanceSummary,
} from '../api/stubs.js';

describe('GVDashboardPage — Dùng SemesterContext động & lịch GVBM thật (PBI-97)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('gọi API bằng học kỳ/năm học động và lớp phân công thật thay vì 10A1/2024-2025', async () => {
    useAuth.mockReturnValue({
      role: 'GV',
      user: { id: 10, role: 'GV', fullName: 'Đỗ Văn Long' },
    });
    useSemester.mockReturnValue({
      semester: 'HK2',
      schoolYear: '2025-2026',
      label: 'Học kỳ 2 • 2025–2026',
    });

    fetchMyTeachingAssignments.mockResolvedValue({
      assignments: [{ id: 1, className: '12A1', subjectName: 'Vật lý' }],
      classNames: ['12A1'],
      subjectsByClass: { '12A1': ['Vật lý'] },
    });
    fetchGradebookPageData.mockResolvedValue({ students: [] });
    fetchScheduleTemplates.mockResolvedValue([
      { dayOfWeek: 1, period: 1, classId: '12A1', subjectName: 'Vật lý', teacherName: 'Đỗ Văn Long', room: 'P.401' },
    ]);
    fetchAttendanceSummary.mockResolvedValue({ attendanceRate: 96 });

    render(
      <MemoryRouter>
        <GVDashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(fetchMyTeachingAssignments).toHaveBeenCalledWith({ semester: 'HK2', schoolYear: '2025-2026' });
      expect(fetchGradebookPageData).toHaveBeenCalledWith({
        className: '12A1',
        semester: 'HK2',
        schoolYear: '2025-2026',
      });
      expect(fetchScheduleTemplates).toHaveBeenCalledWith('');
      expect(fetchAttendanceSummary).toHaveBeenCalledWith({ className: '12A1' });
    });
  });
});

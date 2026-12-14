/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/tests/ExamManagementTab.test.jsx
 * Vai trò: Kiểm thử đơn vị (Vitest) cho component Quản lý Lịch kiểm tra & Thi (PBI-83)
 * Kiến trúc: Frontend Testing Layer (Vitest + React Testing Library)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * ==============================================================================
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import ExamManagementTab from '../components/ExamManagementTab.jsx';

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../api/stubs.js', () => ({
  fetchExams: vi.fn(),
  createExam: vi.fn(),
  updateExam: vi.fn(),
  deleteExam: vi.fn(),
  fetchClasses: vi.fn(),
  fetchSubjects: vi.fn(),
}));

import { useAuth } from '../context/AuthContext.jsx';
import {
  fetchExams,
  createExam,
  deleteExam,
  fetchClasses,
  fetchSubjects,
} from '../api/stubs.js';

const mockExams = [
  {
    id: 1,
    class_name: '10A1',
    subject_name: 'Toán',
    exam_type: 'Thi Giữa HK',
    exam_date: '2026-12-20',
    start_time: '07:30:00',
    duration_minutes: 90,
    room: 'P.201',
    semester: 'HK1',
    note: 'Ôn chương 1-3',
  },
];

describe('ExamManagementTab — Quản lý Lịch kiểm tra & Thi (PBI-83)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuth.mockReturnValue({ role: 'BGH' });
    fetchExams.mockResolvedValue(mockExams);
    fetchClasses.mockResolvedValue([{ name: '10A1' }, { name: '10A2' }]);
    fetchSubjects.mockResolvedValue([{ name: 'Toán' }, { name: 'Ngữ văn' }]);
  });

  it('hiển thị danh sách lịch thi và phân quyền nút Xóa chỉ cho BGH', async () => {
    const { rerender } = render(<ExamManagementTab />);

    await waitFor(() => {
      expect(screen.getByText('Toán')).toBeInTheDocument();
    });
    expect(screen.getByTitle('Xóa lịch thi')).toBeInTheDocument();

    useAuth.mockReturnValue({ role: 'GV' });
    rerender(<ExamManagementTab />);
    expect(screen.queryByTitle('Xóa lịch thi')).not.toBeInTheDocument();
    expect(screen.getByTitle('Sửa lịch thi')).toBeInTheDocument();
  });

  it('tạo lịch thi mới gọi POST /api/exams (createExam) đúng payload và tải lại danh sách', async () => {
    createExam.mockResolvedValue({ id: 2 });
    render(<ExamManagementTab />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Thêm lịch thi/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Thêm lịch thi/i }));

    fireEvent.change(screen.getByLabelText(/Lớp học \*/i), { target: { value: '10A2' } });
    fireEvent.change(screen.getByLabelText(/Môn học \*/i), { target: { value: 'Ngữ văn' } });
    fireEvent.change(screen.getByLabelText(/Ngày thi \*/i), { target: { value: '2026-12-25' } });
    fireEvent.change(screen.getByLabelText(/Phòng thi/i), { target: { value: 'P.305' } });

    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch thi/i }));

    await waitFor(() => {
      expect(createExam).toHaveBeenCalledWith(
        expect.objectContaining({
          className: '10A2',
          subjectName: 'Ngữ văn',
          examDate: '2026-12-25',
          room: 'P.305',
        })
      );
      expect(screen.getByText(/Đã tạo lịch kiểm tra\/thi mới/i)).toBeInTheDocument();
    });
    expect(fetchExams).toHaveBeenCalledTimes(2);
  });

  it('BGH xóa lịch thi gọi deleteExam sau khi xác nhận', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    deleteExam.mockResolvedValue({ success: true });
    render(<ExamManagementTab />);

    await waitFor(() => {
      expect(screen.getByTitle('Xóa lịch thi')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Xóa lịch thi'));

    await waitFor(() => {
      expect(deleteExam).toHaveBeenCalledWith(1);
      expect(screen.getByText(/Đã xóa lịch kiểm tra\/thi/i)).toBeInTheDocument();
    });
  });
});

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/tests/StudentListPage.test.jsx
 * Vai trò: Kiểm thử đơn vị (Vitest) cho nút Tính lại GPA và Modal Kết chuyển lên lớp BGH
 * Kiến trúc: Frontend Testing Layer (Vitest + React Testing Library)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * ==============================================================================
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StudentListPage from '../pages/students/StudentListPage.jsx';

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../api/stubs.js', () => ({
  fetchStudentsPaginated: vi.fn(),
  fetchStudentListData: vi.fn(),
  fetchClasses: vi.fn(),
  createStudent: vi.fn(),
  updateStudent: vi.fn(),
  deleteStudent: vi.fn(),
  importStudents: vi.fn(),
  recalculateStudentGPA: vi.fn(),
  promoteStudents: vi.fn(),
}));

vi.mock('../utils/exportEngine.js', () => ({
  exportStudentsToExcel: vi.fn(),
  downloadStudentImportTemplate: vi.fn(),
  parseStudentImportFile: vi.fn(),
}));

import { useAuth } from '../context/AuthContext.jsx';
import {
  fetchStudentsPaginated,
  fetchClasses,
  recalculateStudentGPA,
  promoteStudents,
} from '../api/stubs.js';

const mockStudents = [
  { id: 1, student_code: 'HS001', full_name: 'Nguyễn Thị Ánh', class_name: '10A1', status: 'ACTIVE', gpa: 7.5, academic_rank: 'Khá' },
  { id: 2, student_code: 'HS002', full_name: 'Trần Văn Bảo', class_name: '10A2', status: 'ACTIVE', gpa: 8.1, academic_rank: 'Tốt' },
];

function renderPage() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <StudentListPage />
    </MemoryRouter>
  );
}

describe('StudentListPage — Tính lại GPA & Kết chuyển lên lớp', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuth.mockReturnValue({ role: 'BGH' });
    fetchClasses.mockResolvedValue([
      { id: '10A1', className: '10A1', name: '10A1' },
      { id: '10A2', className: '10A2', name: '10A2' },
      { id: '11A1', className: '11A1', name: '11A1' },
    ]);
    fetchStudentsPaginated.mockResolvedValue({
      data: mockStudents,
      total: 2,
      page: 1,
      totalPages: 1,
    });
  });

  it('hiển thị nút Kết chuyển lên lớp và link Quản lý Lớp & Môn cho BGH, ẩn với GV', async () => {
    const { rerender } = renderPage();

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Thị Ánh')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Kết chuyển lên lớp/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Quản lý Lớp & Môn/i })).toHaveAttribute('href', '/bgh/settings');

    useAuth.mockReturnValue({ role: 'GV' });
    rerender(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <StudentListPage />
      </MemoryRouter>
    );
    expect(screen.queryByRole('button', { name: /Kết chuyển lên lớp/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Quản lý Lớp & Môn/i })).not.toBeInTheDocument();
  });

  it('tính lại GPA cập nhật điểm và xếp loại ngay trên card học sinh', async () => {
    recalculateStudentGPA.mockResolvedValue({ gpa: 8.8, academicRank: 'Tốt' });
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Thị Ánh')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Tính lại GPA Nguyễn Thị Ánh/i }));

    await waitFor(() => {
      expect(recalculateStudentGPA).toHaveBeenCalledWith('HS001');
      expect(screen.getByText('8.8')).toBeInTheDocument();
    });
  });

  it('mở modal Kết chuyển lên lớp và gọi promoteStudents đúng payload', async () => {
    promoteStudents.mockResolvedValue({ success: true, message: 'Đã kết chuyển 2 học sinh sang lớp 11A1.' });
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Thị Ánh')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Kết chuyển lên lớp/i }));

    const selectTarget = screen.getByLabelText(/Lớp đích/i);
    fireEvent.change(selectTarget, { target: { value: '11A1' } });
    fireEvent.click(screen.getByRole('button', { name: /Kết chuyển \(2\)/i }));

    await waitFor(() => {
      expect(promoteStudents).toHaveBeenCalledWith({
        studentCodes: ['HS001', 'HS002'],
        targetClassName: '11A1',
      });
      expect(screen.getByText(/Đã kết chuyển 2 học sinh sang lớp 11A1/i)).toBeInTheDocument();
    });
  });
});

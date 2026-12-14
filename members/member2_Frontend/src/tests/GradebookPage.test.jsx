/**
 * GradebookPage.test.jsx
 * Tầng giao diện — kiểm thử phân quyền và trạng thái chốt sổ.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 13/12/2026 cho bộ lọc phân công GVBM.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SemesterProvider } from '../context/SemesterContext.jsx';
import GradebookPage from '../pages/gv/GradebookPage.jsx';

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
  default: { Provider: ({ children }) => children },
  AuthProvider: ({ children }) => children,
}));

vi.mock('../api/stubs.js', () => ({
  fetchGradebookPageData: vi.fn(),
  fetchClosureStatus: vi.fn(),
  saveGradebookSpreadsheet: vi.fn(),
  fetchMyTeachingAssignments: vi.fn().mockResolvedValue({
    assignments: [{ id: 1, className: '10A1', subjectName: 'Toán' }],
    classNames: ['10A1'],
    subjectsByClass: { '10A1': ['Toán'] },
  }),
}));

// Cấp danh mục học kỳ rỗng tại biên HTTP để kiểm thử dùng kỳ mặc định mà không gọi backend.
vi.mock('../api/client.js', () => ({
  apiClient: vi.fn().mockResolvedValue({ data: [] }),
}));

vi.mock('../utils/exportEngine.js', () => ({
  exportToExcel: vi.fn(),
  exportToPDF: vi.fn(),
}));

import { useAuth } from '../context/AuthContext.jsx';
import { fetchGradebookPageData, fetchClosureStatus } from '../api/stubs.js';

// ── Helpers ───────────────────────────────────────────────────────────────────

const successData = {
  success: true,
  classes: [{ id: '10A1', name: '10A1' }],
  subjects: [],
  students: [],
  gradeRows: [],
};

function renderPage() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <SemesterProvider><GradebookPage /></SemesterProvider>
    </MemoryRouter>
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('GradebookPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchClosureStatus.mockResolvedValue(null);
  });

  it('GVBM chỉ chọn được môn của lớp hiện tại, cập nhật danh sách môn khi đổi lớp', async () => {
    useAuth.mockReturnValue({ role: 'GV', user: { id: 42, role: 'GV' } });
    const classes = [...successData.classes, { id: '10A2', name: '10A2' }];
    fetchGradebookPageData.mockImplementation(async ({ className }) => ({
      ...successData,
      classes,
      subjects: className === '10A1' ? [{ id: 'TOAN', name: 'Toán' }]
        : className === '10A2' ? [{ id: 'ANH', name: 'Tiếng Anh' }] : [],
    }));

    renderPage();
    const subjects = screen.getByRole('combobox', { name: 'Môn học' });
    await waitFor(() => expect(subjects).toHaveValue('TOAN'));
    expect(within(subjects).queryByRole('option', { name: 'Tiếng Anh' })).toBeNull();
    expect(within(subjects).queryByRole('option', { name: 'Tất cả môn' })).toBeNull();

    fireEvent.change(screen.getByRole('combobox', { name: 'Lớp học' }), { target: { value: '10A2' } });
    await waitFor(() => expect(subjects).toHaveValue('ANH'));
    expect(within(subjects).queryByRole('option', { name: 'Toán' })).toBeNull();
  });

  it('GV xem được trạng thái chốt và không có nút lưu điểm', async () => {
    useAuth.mockReturnValue({ user: { role: 'GV' }, role: 'GV' });
    fetchGradebookPageData.mockResolvedValue(successData);
    fetchClosureStatus.mockResolvedValue({ status: 'submitted' });

    renderPage();
    await waitFor(() => expect(fetchClosureStatus).toHaveBeenCalled());
    expect(await screen.findByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /lưu điểm/i })).not.toBeInTheDocument();
  });

  // A. GVCN class lock — chip hiển thị, KHÔNG có select dropdown cho lớp
  it('A. GVCN: hiển thị chip lớp cố định, không có dropdown lớp học', async () => {
    useAuth.mockReturnValue({
      user: { id: 1, name: 'GV', role: 'GVCN', className: '10A1' },
      role: 'GVCN',
      className: '10A1',
      isAuthenticated: true,
      isRestoringSession: false,
    });
    fetchGradebookPageData.mockResolvedValue(successData);

    renderPage();

    // Chip phải xuất hiện với text '10A1'
    await waitFor(() => {
      expect(screen.getByText('10A1')).toBeInTheDocument();
    });

    // Không có select với options chứa '10A1' (select dropdown chọn lớp)
    // Phải không có element nào là select trong filter lớp học
    // (subject select và semester select vẫn có, nhưng không có class select)
    const selects = document.querySelectorAll('select');
    const classSelect = Array.from(selects).find((s) =>
      Array.from(s.options).some((o) => o.value === '10A1')
    );
    expect(classSelect).toBeUndefined();
  });

  // B. BGH — có dropdown select cho lớp học
  it('B. BGH: hiển thị dropdown lớp học', async () => {
    useAuth.mockReturnValue({
      user: { id: 2, role: 'BGH', className: null },
      role: 'BGH',
      className: null,
      isAuthenticated: true,
      isRestoringSession: false,
    });
    fetchGradebookPageData.mockResolvedValue(successData);

    renderPage();

    await waitFor(() => {
      // Ít nhất 1 select phải tồn tại (lớp học dropdown)
      const selects = document.querySelectorAll('select');
      expect(selects.length).toBeGreaterThan(0);
    });
  });

  // C. BGH read-only — KHÔNG render nút 'Lưu điểm'
  it('C. BGH: không hiển thị nút Lưu điểm (chế độ xem)', async () => {
    useAuth.mockReturnValue({
      user: { id: 2, role: 'BGH', className: null },
      role: 'BGH',
      className: null,
      isAuthenticated: true,
      isRestoringSession: false,
    });
    fetchGradebookPageData.mockResolvedValue(successData);

    renderPage();

    await waitFor(() => {
      expect(fetchGradebookPageData).toHaveBeenCalled();
    });

    // Không có nút lưu điểm (text "Lưu điểm")
    expect(screen.queryByText(/Lưu điểm/i)).not.toBeInTheDocument();
  });

  // D. GVCN — có nút 'Lưu điểm'
  it('D. GVCN: hiển thị nút Lưu điểm', async () => {
    useAuth.mockReturnValue({
      user: { id: 1, name: 'GV', role: 'GVCN', className: '10A1' },
      role: 'GVCN',
      className: '10A1',
      isAuthenticated: true,
      isRestoringSession: false,
    });
    fetchGradebookPageData.mockResolvedValue(successData);

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Lưu điểm/i)).toBeInTheDocument();
    });
  });

  // E. API error → error banner
  it('E. Khi API lỗi, hiển thị thông báo lỗi', async () => {
    useAuth.mockReturnValue({
      user: { id: 1, name: 'GV', role: 'GVCN', className: '10A1' },
      role: 'GVCN',
      className: '10A1',
      isAuthenticated: true,
      isRestoringSession: false,
    });
    fetchGradebookPageData.mockRejectedValue(new Error('Server error'));

    renderPage();

    await waitFor(() => {
      // Error banner hoặc text lỗi xuất hiện
      const errorEl =
        screen.queryByRole('alert') ||
        screen.queryByText(/Server error/i) ||
        screen.queryByText(/Không thể tải/i) ||
        screen.queryByText(/Lỗi/i);
      expect(errorEl).toBeInTheDocument();
    });
  });
});

/**
 * Kiểm thử tầng React cho điều hướng tuần xếp lịch theo kỳ học.
 * Nhóm HTQLLH / Codex, 13/12/2026.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import ScheduleAdminPage from '../pages/bgh/ScheduleAdminPage.jsx';
import { fetchSchedulePageData } from '../api/stubs.js';
import { useSemester } from '../context/SemesterContext.jsx';

vi.mock('../context/SemesterContext.jsx', () => ({ useSemester: vi.fn() }));
vi.mock('../api/stubs.js', () => ({
  fetchSchedulePageData: vi.fn(),
  handleSaveScheduleSlot: vi.fn(),
  handleDeleteScheduleSlot: vi.fn(),
  fetchExams: vi.fn().mockResolvedValue([]),
}));

it('giới hạn tuần và ô chỉnh lịch theo kỳ đang chọn, làm mới khi đổi kỳ', async () => {
  useSemester.mockReturnValue({ id: 1, startDate: '2024-09-04', endDate: '2024-09-10' });
  fetchSchedulePageData.mockResolvedValue({ classes: [{ id: '10A1', name: '10A1' }, { id: '10A2', name: '10A2' }], slots: [], allWeekSlots: [] });
  const { rerender } = render(<MemoryRouter><ScheduleAdminPage /></MemoryRouter>);

  await waitFor(() => expect(fetchSchedulePageData).toHaveBeenCalledWith('10A1', '2024-09-02'));
  await screen.findByRole('button', { name: 'Thêm tiết 1 ngày Thứ Tư' });
  expect(screen.getByRole('button', { name: 'Tuần trước' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Thêm tiết 1 ngày Thứ Hai' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Tuần sau' }));
  await waitFor(() => expect(fetchSchedulePageData).toHaveBeenCalledWith('10A1', '2024-09-09'));
  expect(screen.getByRole('button', { name: 'Tuần sau' })).toBeDisabled();

  fireEvent.change(screen.getByRole('combobox'), { target: { value: '10A2' } });
  useSemester.mockReturnValue({ id: 2, startDate: '2025-01-13', endDate: '2025-01-17' });
  rerender(<MemoryRouter><ScheduleAdminPage /></MemoryRouter>);
  await waitFor(() => expect(fetchSchedulePageData).toHaveBeenCalledWith('10A2', '2025-01-13'));
  expect(screen.getByRole('button', { name: 'Tuần trước' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Tuần sau' })).toBeDisabled();
});

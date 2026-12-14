/**
 * Kiểm thử tầng React cho quản lý đợt của BGH và quyết định của người duyệt được phân công.
 * Nhóm HTQLLH / Codex, 13/12/2026.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import GradeReviewWorkflow from '../components/GradeReviewWorkflow.jsx';
import { gradeReviewApi } from '../api/gradeReviews.js';

vi.mock('../api/gradeReviews.js', async (importOriginal) => ({
  ...(await importOriginal()),
  gradeReviewApi: vi.fn(),
}));

beforeEach(() => vi.resetAllMocks());

it('BGH phải giải thích quyết định trước khi công bố điểm', async () => {
  gradeReviewApi.mockImplementation(async (path) => path === '/requests'
    ? [{ id: 18, workflow_state: 'GRADED', subject_name: 'Toán' }] : []);
  render(<GradeReviewWorkflow role="BGH" />);
  const note = await screen.findByLabelText('Ghi chú quyết định');
  expect(note).toBeRequired();
  fireEvent.change(note, { target: { value: '   ' } });
  expect(note).toBeInvalid();
  fireEvent.change(note, { target: { value: 'Đã kiểm tra bài chấm lại' } });
  expect(note).toBeValid();
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và công bố' }));
  await waitFor(() => expect(gradeReviewApi).toHaveBeenCalledWith('/requests/18', {
    method: 'PATCH', body: { action: 'publish', note: 'Đã kiểm tra bài chấm lại' },
  }));
});

it('hiện nút quyết định cho người duyệt, giữ lý do khi gửi PATCH', async () => {
  gradeReviewApi.mockResolvedValueOnce([
    { id: 8, workflow_state: 'GRADED', subject_name: 'Toán', canDecide: true, canGrade: false },
  ]).mockResolvedValueOnce({ id: 8, workflow_state: 'REJECTED' }).mockResolvedValue([]);
  render(<GradeReviewWorkflow role="GVCN" />);
  const reject = await screen.findByRole('button', { name: 'Từ chối kết quả' });
  expect(screen.getByRole('button', { name: 'Duyệt và công bố' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Gửi kết quả chấm lại' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Ghi chú quyết định'), { target: { value: 'Chưa đủ minh chứng' } });
  fireEvent.click(reject);

  await waitFor(() => expect(gradeReviewApi).toHaveBeenCalledWith('/requests/8', {
    method: 'PATCH', body: { action: 'reject', note: 'Chưa đủ minh chứng' },
  }));
});

it('BGH vẫn xem và tạo đợt khi API danh sách đơn và giáo viên lỗi', async () => {
  const campaigns = [{ id: 1, title: 'Đợt hiện có', semester: 'HK1', school_year: '2026-2027',
    subject_names: ['Toán'], opens_at: '2026-12-01T01:00:00Z', closes_at: '2026-12-20T10:00:00Z' }];
  gradeReviewApi.mockImplementation(async (path, options) => {
    // Giữ các API của đợt hoạt động trong khi lỗi dữ liệu thuộc tab danh sách đơn.
    if (path === '/requests' || path === '/graders') throw new Error('Vui lòng thử lại.');
    if (path === '/subjects') return ['Toán'];
    if (options?.method === 'POST') campaigns.push({ ...campaigns[0], id: 2, title: options.body.title });
    return [...campaigns];
  });

  render(<GradeReviewWorkflow role="BGH" schoolYear="2026-2027" />);
  expect(await screen.findByText('Danh sách đơn: Vui lòng thử lại.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Đợt phúc khảo' }));
  expect(screen.getByText('Đợt hiện có')).toBeVisible();
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Mở đợt phúc khảo' }));
  fireEvent.change(screen.getByLabelText('Tên đợt'), { target: { value: 'Đợt mới' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Toán' }));
  fireEvent.click(screen.getByRole('button', { name: 'Tạo đợt' }));

  expect(await screen.findByText('Đợt mới')).toBeVisible();
  expect(gradeReviewApi).toHaveBeenCalledWith('/campaigns', {
    method: 'POST', body: expect.objectContaining({ title: 'Đợt mới', subjectNames: ['Toán'] }),
  });
});

it('BGH vẫn xem đợt khi danh mục môn lỗi và tạo được sau khi tải lại danh mục', async () => {
  let subjectError = true;
  gradeReviewApi.mockImplementation(async (path) => {
    if (path === '/subjects') {
      if (subjectError) throw new Error('Vui lòng thử lại.');
      return ['Toán'];
    }
    return [];
  });
  render(<GradeReviewWorkflow role="BGH" />);
  fireEvent.click(screen.getByRole('button', { name: 'Đợt phúc khảo' }));
  expect(await screen.findByText('Danh mục môn: Vui lòng thử lại.')).toBeVisible();
  expect(screen.getByText('Chưa có đợt phúc khảo.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Mở đợt phúc khảo' })).toBeNull();

  subjectError = false;
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
  expect(await screen.findByRole('button', { name: 'Mở đợt phúc khảo' })).toBeEnabled();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('BGH thấy người chấm ban đầu cố định và chỉ giao khi có nguồn gốc xác thực', async () => {
  gradeReviewApi.mockImplementation(async (path, options) => {
    if (options?.method === 'PATCH') return { id: 10, workflow_state: 'ASSIGNED' };
    if (path === '/graders') return [
      { id: 11, username: 'original', full_name: 'Giáo viên ban đầu' },
      { id: 12, username: 'second', full_name: 'Giáo viên chấm lại' },
    ];
    if (path !== '/requests') return [];
    return [
      { id: 10, campaign_id: 1, workflow_state: 'PENDING', subject_name: 'Toán',
        original_grader_id: 11, original_grader_name: 'Giáo viên ban đầu', original_grader_username: 'original' },
      { id: 20, campaign_id: 1, workflow_state: 'PENDING', subject_name: 'Toán', original_grader_id: null },
    ];
  });

  render(<GradeReviewWorkflow role="BGH" />);
  const current = within((await screen.findByRole('heading', { name: /^PK10/ })).closest('article'));
  const legacy = within(screen.getByRole('heading', { name: /^PK20/ }).closest('article'));
  expect(current.getByText('Giáo viên ban đầu (original)')).toBeVisible();
  expect(current.queryByLabelText('Người chấm ban đầu')).toBeNull();
  expect(current.queryByRole('option', { name: /Giáo viên ban đầu/ })).toBeNull();
  expect(legacy.getByText('Chưa xác định')).toBeVisible();
  expect(legacy.queryByRole('button', { name: 'Tiếp nhận và giao chấm' })).toBeNull();
  expect(legacy.getByRole('button', { name: 'Từ chối tiếp nhận' })).toBeEnabled();

  fireEvent.change(current.getByLabelText('Người chấm lại'), { target: { value: '12' } });
  fireEvent.change(current.getByLabelText('Liên kết bài thi đã ẩn danh'), { target: { value: 'https://example.com/bai-thi' } });
  fireEvent.click(current.getByRole('button', { name: 'Tiếp nhận và giao chấm' }));
  await waitFor(() => expect(gradeReviewApi).toHaveBeenCalledWith('/requests/10', {
    method: 'PATCH', body: { action: 'assign', graderId: '12', reviewerId: '', anonymizedWork: 'https://example.com/bai-thi' },
  }));
});

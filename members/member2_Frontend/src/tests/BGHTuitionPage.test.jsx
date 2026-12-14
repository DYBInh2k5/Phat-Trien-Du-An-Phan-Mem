/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/tests/BGHTuitionPage.test.jsx
 * Vai trò: Kiểm thử đơn vị (Vitest) cho luồng BGH duyệt & từ chối thanh toán học phí thủ công
 * Kiến trúc: Frontend Testing Layer (Vitest + React Testing Library)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * Mô tả:
 *   - Xác minh trang BGHTuitionPage tải số lượng giao dịch chờ duyệt ngay khi mở trang.
 *   - Xác minh BGH xem danh sách chờ duyệt, bấm Duyệt -> gọi approveTuitionPayment và đồng bộ lại 2 danh sách.
 *   - Xác minh BGH bấm Từ chối, nhập lý do, xác nhận -> gọi rejectTuitionPayment đúng tham số và đồng bộ lại.
 * ==============================================================================
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import BGHTuitionPage from '../pages/bgh/BGHTuitionPage.jsx';

// ── Mock API helpers & modal phụ thuộc ───────────────────────────────────────

vi.mock('../api/stubs.js', () => ({
  fetchTuitions: vi.fn(),
  checkoutTuition: vi.fn(),
  fetchPendingPayments: vi.fn(),
  approveTuitionPayment: vi.fn(),
  rejectTuitionPayment: vi.fn(),
}));

vi.mock('../api/client.js', () => ({
  apiClient: vi.fn(),
}));

vi.mock('../components/VietQrPaymentModal.jsx', () => ({
  default: () => null,
}));

import {
  fetchTuitions,
  fetchPendingPayments,
  approveTuitionPayment,
  rejectTuitionPayment,
} from '../api/stubs.js';

// ── Dữ liệu mẫu kiểm thử ─────────────────────────────────────────────────────

const mockTuitions = [
  {
    id: 10,
    student_code: 'HS001',
    student_name: 'Nguyễn Thị Ánh',
    class_name: '10A1',
    item_name: 'Học phí HK1',
    amount_due: 1500000,
    amount_paid: 0,
    status: 'unpaid',
    receipt_no: null,
  },
];

const mockPendingPayments = [
  {
    id: 501,
    tuition_id: 10,
    order_code: 'HP20261213001',
    student_code: 'HS001',
    class_name: '10A1',
    item_name: 'Học phí HK1',
    amount: 1500000,
    note: 'Chuyển khoản VietQR',
    created_at: '2026-12-13T07:00:00.000Z',
  },
];

describe('BGHTuitionPage — Duyệt & từ chối thanh toán thủ công (G13)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fetchTuitions.mockResolvedValue(mockTuitions);
    fetchPendingPayments.mockResolvedValue(mockPendingPayments);
  });

  it('tải số lượng giao dịch chờ duyệt ngay khi mở trang và hiển thị badge trên tab', async () => {
    render(<BGHTuitionPage />);

    await waitFor(() => {
      expect(fetchTuitions).toHaveBeenCalledTimes(1);
      expect(fetchPendingPayments).toHaveBeenCalledTimes(1);
    });

    // Hiển thị pill cảnh báo ở header và badge trên tab "Chờ duyệt (1)"
    expect(screen.getByRole('button', { name: /1 giao dịch chờ duyệt/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chờ duyệt \(1\)/i })).toBeInTheDocument();
  });

  it('duyệt giao dịch thành công gọi approveTuitionPayment và đồng bộ lại 2 danh sách', async () => {
    approveTuitionPayment.mockResolvedValue({ success: true });
    render(<BGHTuitionPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Chờ duyệt \(1\)/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Chờ duyệt \(1\)/i }));

    await waitFor(() => {
      expect(screen.getByText('HP20261213001')).toBeInTheDocument();
    });

    // Sau khi duyệt, giả lập backend trả về danh sách rỗng chờ duyệt và hóa đơn đã PAID
    fetchPendingPayments.mockResolvedValue([]);
    fetchTuitions.mockResolvedValue([
      { ...mockTuitions[0], amount_paid: 1500000, status: 'paid', receipt_no: 'HP20261213001' },
    ]);

    fireEvent.click(screen.getByTitle('Duyệt'));

    await waitFor(() => {
      expect(approveTuitionPayment).toHaveBeenCalledWith(501);
      expect(screen.getByText(/Đã duyệt giao dịch HP20261213001/i)).toBeInTheDocument();
    });

    // Xác minh đã gọi đồng bộ lại cả danh sách học phí lẫn danh sách chờ duyệt
    await waitFor(() => {
      expect(fetchTuitions).toHaveBeenCalledTimes(2);
    });
    expect(screen.getByText(/Không có giao dịch nào chờ duyệt/i)).toBeInTheDocument();
  });

  it('từ chối giao dịch kèm lý do gọi rejectTuitionPayment đúng tham số', async () => {
    rejectTuitionPayment.mockResolvedValue({ success: true });
    render(<BGHTuitionPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Chờ duyệt \(1\)/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Chờ duyệt \(1\)/i }));

    await waitFor(() => {
      expect(screen.getByText('HP20261213001')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Từ chối'));

    const reasonInput = screen.getByLabelText(/Lý do/i);
    fireEvent.change(reasonInput, { target: { value: 'Sai nội dung chuyển khoản' } });

    fetchPendingPayments.mockResolvedValue([]);
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối/i }));

    await waitFor(() => {
      expect(rejectTuitionPayment).toHaveBeenCalledWith(501, 'Sai nội dung chuyển khoản');
      expect(screen.getByText(/Đã từ chối giao dịch HP20261213001/i)).toBeInTheDocument();
    });
  });
});

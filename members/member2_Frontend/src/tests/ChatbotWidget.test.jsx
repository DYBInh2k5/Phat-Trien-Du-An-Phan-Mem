/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/tests/ChatbotWidget.test.jsx
 * Vai trò: Kiểm thử đơn vị (Unit Test) cho bong bóng Chatbot Trợ lý AI (PBI-73)
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 12/12/2026
 * ==============================================================================
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ChatbotWidget from '../components/shared/ChatbotWidget.jsx';

const mockAskTT22Assistant = vi.fn();

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { fullName: 'Hiệu phó Nguyễn Văn Minh', role: 'BGH' },
  }),
}));

vi.mock('../api/stubs.js', () => ({
  askTT22Assistant: (...args) => mockAskTT22Assistant(...args),
}));

describe('ChatbotWidget (PBI-73)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAskTT22Assistant.mockResolvedValue({
      reply: 'Theo Thông tư 22/2021/TT-BGDĐT, ĐTBmhk tính theo hệ số 1-2-3.',
      provider: 'tt22-rule-engine',
    });
  });

  it('A. Mở khung Chatbot và hiển thị lời chào theo vai trò', () => {
    render(<ChatbotWidget />);
    const openBtn = screen.getByRole('button', { name: /Mở Trợ lý Học đường AI/i });
    fireEvent.click(openBtn);

    expect(screen.getByRole('dialog', { name: /Trợ lý Học đường AI HTQLLH/i })).toBeInTheDocument();
    expect(screen.getByText(/Xin chào Hiệu phó Nguyễn Văn Minh/i)).toBeInTheDocument();
  });

  it('B. Bấm câu hỏi gợi ý nhanh gọi askTT22Assistant và hiển thị phản hồi', async () => {
    render(<ChatbotWidget />);
    fireEvent.click(screen.getByRole('button', { name: /Mở Trợ lý Học đường AI/i }));

    const quickPromptBtn = screen.getByRole('button', {
      name: /Điều kiện xếp loại Tốt\/Khá theo Thông tư 22/i,
    });
    fireEvent.click(quickPromptBtn);

    await waitFor(() => {
      expect(mockAskTT22Assistant).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText(/ĐTBmhk tính theo hệ số 1-2-3/i)
    ).toBeInTheDocument();
  });

  it('C. Nhập câu hỏi tùy chỉnh và gửi thành công', async () => {
    render(<ChatbotWidget />);
    fireEvent.click(screen.getByRole('button', { name: /Mở Trợ lý Học đường AI/i }));

    const input = screen.getByLabelText(/Nhập câu hỏi cho Trợ lý AI/i);
    fireEvent.change(input, { target: { value: 'Cách tính tổng kết cả năm?' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    await waitFor(() => {
      expect(mockAskTT22Assistant).toHaveBeenCalledWith(
        expect.objectContaining({ prompt: 'Cách tính tổng kết cả năm?' })
      );
    });
  });
});

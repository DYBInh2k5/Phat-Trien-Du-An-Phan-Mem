/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/tests/ProfilePage.test.jsx
 * Vai trò: Kiểm thử cập nhật Avatar, SĐT, Địa chỉ & Tiểu sử trên ProfilePage (PBI-100)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * ==============================================================================
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfilePage from '../pages/profile/ProfilePage.jsx';

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../api/client.js', () => ({
  apiClient: vi.fn(),
}));

vi.mock('../api/stubs.js', () => ({
  changePassword: vi.fn(),
}));

import { useAuth } from '../context/AuthContext.jsx';
import { apiClient } from '../api/client.js';

describe('ProfilePage — Cập nhật Avatar, SĐT, Địa chỉ & Tiểu sử (PBI-100)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('gửi đủ avatarUrl, phone, address, bio lên PUT /api/auth/profile và đồng bộ AuthContext', async () => {
    const updateUser = vi.fn();
    useAuth.mockReturnValue({
      role: 'GV',
      user: {
        id: 7,
        username: 'gv.an',
        name: 'Nguyễn Văn An',
        email: 'an.nv@hsu.edu.vn',
        phone: '0901234567',
        avatarUrl: '',
        address: '',
        bio: '',
      },
      updateUser,
    });

    apiClient.mockResolvedValue({
      success: true,
      user: {
        id: 7,
        username: 'gv.an',
        name: 'Nguyễn Văn An',
        email: 'an.nv@hsu.edu.vn',
        phone: '0987654321',
        avatarUrl: 'https://example.com/an.jpg',
        address: '08 Nguyễn Văn Tráng, Q.1',
        bio: 'GV Toán THPT Hoa Sen',
      },
    });

    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa/i }));
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: '0987654321' } });
    fireEvent.change(screen.getByLabelText(/Ảnh đại diện/i), { target: { value: 'https://example.com/an.jpg' } });
    fireEvent.change(screen.getByLabelText(/Địa chỉ$/i), { target: { value: '08 Nguyễn Văn Tráng, Q.1' } });
    fireEvent.change(screen.getByLabelText(/Tiểu sử/i), { target: { value: 'GV Toán THPT Hoa Sen' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(apiClient).toHaveBeenCalledWith('/auth/profile', {
        method: 'PUT',
        body: {
          fullName: 'Nguyễn Văn An',
          email: 'an.nv@hsu.edu.vn',
          phone: '0987654321',
          avatarUrl: 'https://example.com/an.jpg',
          address: '08 Nguyễn Văn Tráng, Q.1',
          bio: 'GV Toán THPT Hoa Sen',
        },
      });
      expect(updateUser).toHaveBeenCalledWith(
        expect.objectContaining({
          phone: '0987654321',
          avatarUrl: 'https://example.com/an.jpg',
          avatar: 'https://example.com/an.jpg',
          address: '08 Nguyễn Văn Tráng, Q.1',
          bio: 'GV Toán THPT Hoa Sen',
        })
      );
    });
  });
});

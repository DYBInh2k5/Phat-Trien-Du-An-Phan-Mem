/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/auth/ForgotPasswordPage.jsx
 * Vai trò: Trang Quên Mật Khẩu — chuẩn Split-Screen HSU Digital Campus
 * Tác giả: member2_Frontend
 * Ngày cập nhật: 29/11/2026
 * ==============================================================================
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../api/client.js';
import { ROUTES } from '../../constants/routes.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const [email,       setEmail]       = useState('');
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState('');
  const [sentMessage, setSentMessage] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const value = email.trim();
    if (!EMAIL_REGEX.test(value)) {
      setError('Email chưa đúng định dạng. Ví dụ: ten@example.com');
      return;
    }
    setLoading(true);
    try {
      const data = await apiClient('/auth/forgot-password', {
        method: 'POST',
        body: { email: value },
      });
      setSentMessage(
        data?.message ||
        'Nếu email này đã đăng ký, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu.'
      );
    } catch (err) {
      setError(err?.message || 'Không gửi được yêu cầu. Kiểm tra kết nối mạng rồi thử lại.');
    } finally {
      setLoading(false);
    }
  }

  /* ── Trạng thái đã gửi email thành công ── */
  if (sentMessage) {
    return (
      <div className="min-h-screen flex" style={{ background: 'linear-gradient(135deg,#0a2d6e 0%,#1a56db 100%)' }}>
        {/* Panel trái — branding */}
        <LeftPanel />

        {/* Panel phải — thông báo */}
        <div className="flex-1 flex items-center justify-center p-6 bg-white">
          <div className="w-full max-w-md space-y-6">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-full bg-[#f0fdf4] border-2 border-[#86efac] flex items-center justify-center mb-4">
                <span className="material-symbols-outlined text-[32px] text-[#15803d]">mark_email_read</span>
              </div>
              <h1 className="text-[22px] font-bold text-[#0f172a]">Kiểm tra hộp thư</h1>
              <p className="text-[13px] text-[#64748b] mt-2 leading-relaxed max-w-sm">
                {sentMessage}
              </p>
              <p className="text-[12px] text-[#94a3b8] mt-2">
                Liên kết có hiệu lực trong <strong>15 phút</strong> và chỉ dùng được một lần.
                Chưa thấy? Kiểm tra mục <strong>Spam</strong> hoặc gửi lại.
              </p>
            </div>

            <button type="button"
              onClick={() => { setSentMessage(''); setEmail(''); }}
              className="w-full py-3 rounded-xl bg-[#f1f5f9] text-[#334155] text-[14px] font-semibold hover:bg-[#e2e8f0] transition-colors">
              Nhập email khác
            </button>

            <p className="text-center text-[13px] text-[#94a3b8]">
              <Link to={ROUTES.LOGIN} className="text-[#2563eb] font-semibold hover:underline">
                ← Quay lại đăng nhập
              </Link>
            </p>
          </div>
        </div>
      </div>
    );
  }

  /* ── Form nhập email ── */
  return (
    <div className="min-h-screen flex" style={{ background: 'linear-gradient(135deg,#0a2d6e 0%,#1a56db 100%)' }}>
      {/* Panel trái */}
      <LeftPanel />

      {/* Panel phải — form */}
      <div className="flex-1 flex items-center justify-center p-6 bg-white">
        <div className="w-full max-w-md space-y-6">

          {/* Logo mobile */}
          <div className="flex items-center gap-2 lg:hidden mb-2">
            <img src="/logo-hsu.svg" alt="HSU" className="w-8 h-8" />
            <span className="font-bold text-[#0a2d6e] text-[15px]">HOA SEN UNIVERSITY</span>
          </div>

          {/* Header */}
          <div>
            <h1 className="text-[26px] font-bold text-[#0f172a]">Quên mật khẩu</h1>
            <p className="text-[13px] text-[#64748b] mt-1">
              Nhập email đã đăng ký. Chúng tôi sẽ gửi liên kết đặt mật khẩu mới.
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[13px]" role="alert">
              <span className="material-symbols-outlined text-[17px]">error</span>
              {error}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="fp-email" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                Địa chỉ email
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-[#94a3b8]">mail</span>
                <input
                  id="fp-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={255}
                  placeholder="ten@hsu.edu.vn"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  disabled={loading}
                  required
                  autoFocus
                  className="w-full pl-10 pr-4 py-3 text-[14px] text-[#0f172a] border border-[#e2e8f0] rounded-xl bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition disabled:opacity-60"
                />
              </div>
            </div>

            <button type="submit" disabled={loading}
              className="w-full py-3 rounded-xl text-[14px] font-semibold text-white transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg,#0a2d6e,#1a56db)' }}>
              {loading
                ? <span className="flex items-center justify-center gap-2"><span className="animate-spin inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full" />Đang gửi…</span>
                : 'Gửi liên kết đặt lại'
              }
            </button>
          </form>

          <p className="text-center text-[13px] text-[#94a3b8]">
            Nhớ mật khẩu rồi?{' '}
            <Link to={ROUTES.LOGIN} className="text-[#2563eb] font-semibold hover:underline">Đăng nhập</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── Panel trái chung cho cả 2 trang auth ── */
function LeftPanel() {
  return (
    <div className="hidden lg:flex lg:w-[45%] xl:w-[42%] flex-col justify-between p-10 relative overflow-hidden"
      style={{ background: 'linear-gradient(160deg,#0a2d6e 0%,#1e4db7 60%,#1a56db 100%)' }}>
      {/* Decorative circles */}
      <div className="absolute top-0 right-0 w-72 h-72 rounded-full opacity-10"
        style={{ background: 'radial-gradient(circle,#60a5fa,transparent)', transform: 'translate(30%,-30%)' }} />
      <div className="absolute bottom-0 left-0 w-56 h-56 rounded-full opacity-5"
        style={{ background: 'radial-gradient(circle,#93c5fd,transparent)', transform: 'translate(-30%,30%)' }} />

      {/* Logo */}
      <div className="flex items-center gap-3 relative z-10">
        <div className="w-11 h-11 rounded-xl bg-white flex items-center justify-center shadow-lg">
          <img src="/logo-hsu.svg" alt="HSU" className="w-8 h-8 object-contain" />
        </div>
        <div>
          <p className="text-white font-bold text-[14px] tracking-tight leading-tight">HOA SEN UNIVERSITY</p>
          <p className="text-white/60 text-[11px]">Digital Campus HTQLLH</p>
        </div>
      </div>

      {/* Center content */}
      <div className="relative z-10 space-y-6">
        <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
          <span className="material-symbols-outlined text-[28px] text-white">lock_reset</span>
        </div>
        <div>
          <h2 className="text-white text-[28px] font-bold leading-tight">
            Khôi phục<br />quyền truy cập
          </h2>
          <p className="text-white/70 text-[13px] mt-3 leading-relaxed max-w-xs">
            Hệ thống sẽ gửi email xác nhận kèm liên kết an toàn tới địa chỉ email đã đăng ký với tài khoản của bạn.
          </p>
        </div>

        {/* Feature chips */}
        <div className="space-y-2.5">
          {[
            { icon: 'security',   text: 'Liên kết mã hoá HMAC-SHA256' },
            { icon: 'schedule',   text: 'Hiệu lực 15 phút, dùng một lần' },
            { icon: 'verified',   text: 'Vô hiệu hóa phiên cũ tự động' },
          ].map(f => (
            <div key={f.icon} className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center flex-none">
                <span className="material-symbols-outlined text-[15px] text-white/80">{f.icon}</span>
              </div>
              <span className="text-white/75 text-[12px]">{f.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <p className="relative z-10 text-white/40 text-[11px]">
        © 2024–2026 Hoa Sen University · HTQLLH
      </p>
    </div>
  );
}

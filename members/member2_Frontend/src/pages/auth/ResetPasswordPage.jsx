/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/auth/ResetPasswordPage.jsx
 * Vai trò: Trang Đặt Lại Mật Khẩu — chuẩn Split-Screen HSU Digital Campus
 * Tác giả: member2_Frontend
 * Ngày cập nhật: 29/11/2026
 * ==============================================================================
 */

import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { ROUTES } from '../../constants/routes.js';

const PASSWORD_MIN = 6;
const PASSWORD_MAX = 24;
const TOKEN_REGEX  = /^[a-f0-9]{64}$/;

export default function ResetPasswordPage() {
  const { logout } = useAuth();
  const navigate   = useNavigate();
  const location   = useLocation();
  const [searchParams] = useSearchParams();

  const [token] = useState(() => searchParams.get('token') || '');
  const [newPassword,     setNewPassword]     = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword,    setShowPassword]    = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [done,     setDone]     = useState(false);
  // Strength meter (0–4)
  const strength = calcStrength(newPassword);

  // Xóa token khỏi URL để không bị lịch sử trình duyệt ghi lại
  useEffect(() => {
    if (searchParams.has('token')) {
      navigate(location.pathname, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (newPassword.length < PASSWORD_MIN || newPassword.length > PASSWORD_MAX) {
      setError(`Mật khẩu phải từ ${PASSWORD_MIN} đến ${PASSWORD_MAX} ký tự.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Hai mật khẩu chưa khớp. Hãy nhập lại cho đúng.');
      return;
    }
    setLoading(true);
    try {
      await apiClient('/auth/reset-password', { method: 'POST', body: { token, newPassword } });
      logout();
      setDone(true);
    } catch (err) {
      setError(err?.message || 'Không đặt lại được mật khẩu. Thử lại hoặc yêu cầu liên kết mới.');
    } finally {
      setLoading(false);
    }
  }

  /* ── Token không hợp lệ ── */
  if (!TOKEN_REGEX.test(token) && !done) {
    return (
      <div className="min-h-screen flex" style={{ background: 'linear-gradient(135deg,#0a2d6e 0%,#1a56db 100%)' }}>
        <LeftPanel />
        <div className="flex-1 flex items-center justify-center p-6 bg-white">
          <div className="w-full max-w-md space-y-5 text-center">
            <div className="w-16 h-16 rounded-full bg-[#fef2f2] border-2 border-[#fecaca] flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-[30px] text-[#b91c1c]">link_off</span>
            </div>
            <h1 className="text-[22px] font-bold text-[#0f172a]">Liên kết không hợp lệ</h1>
            <p className="text-[13px] text-[#64748b] leading-relaxed">
              Liên kết thiếu thông tin hoặc đã bị cắt ngắn khi sao chép. Hãy mở lại email mới nhất hoặc yêu cầu liên kết mới.
            </p>
            <Link to={ROUTES.FORGOT_PASSWORD}
              className="block w-full py-3 rounded-xl text-[14px] font-semibold text-white text-center transition"
              style={{ background: 'linear-gradient(135deg,#0a2d6e,#1a56db)' }}>
              Yêu cầu liên kết mới
            </Link>
            <Link to={ROUTES.LOGIN} className="block text-[13px] text-[#2563eb] font-semibold hover:underline">
              ← Quay lại đăng nhập
            </Link>
          </div>
        </div>
      </div>
    );
  }

  /* ── Đặt mật khẩu thành công ── */
  if (done) {
    return (
      <div className="min-h-screen flex" style={{ background: 'linear-gradient(135deg,#0a2d6e 0%,#1a56db 100%)' }}>
        <LeftPanel />
        <div className="flex-1 flex items-center justify-center p-6 bg-white">
          <div className="w-full max-w-md space-y-5 text-center">
            <div className="w-16 h-16 rounded-full bg-[#f0fdf4] border-2 border-[#86efac] flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-[30px] text-[#15803d]">check_circle</span>
            </div>
            <h1 className="text-[22px] font-bold text-[#0f172a]">Đã đổi mật khẩu!</h1>
            <p className="text-[13px] text-[#64748b] leading-relaxed" role="status">
              Mọi thiết bị đang đăng nhập bằng tài khoản này đã bị đăng xuất. Hãy đăng nhập lại bằng mật khẩu mới.
            </p>
            <Link to={ROUTES.LOGIN}
              className="block w-full py-3 rounded-xl text-[14px] font-semibold text-white text-center transition"
              style={{ background: 'linear-gradient(135deg,#0a2d6e,#1a56db)' }}>
              Đến trang đăng nhập
            </Link>
          </div>
        </div>
      </div>
    );
  }

  /* ── Form đặt mật khẩu mới ── */
  const inputType = showPassword ? 'text' : 'password';

  return (
    <div className="min-h-screen flex" style={{ background: 'linear-gradient(135deg,#0a2d6e 0%,#1a56db 100%)' }}>
      <LeftPanel />

      <div className="flex-1 flex items-center justify-center p-6 bg-white">
        <div className="w-full max-w-md space-y-6">

          {/* Logo mobile */}
          <div className="flex items-center gap-2 lg:hidden mb-2">
            <img src="/logo-hsu.svg" alt="HSU" className="w-8 h-8" />
            <span className="font-bold text-[#0a2d6e] text-[15px]">HOA SEN UNIVERSITY</span>
          </div>

          {/* Header */}
          <div>
            <h1 className="text-[26px] font-bold text-[#0f172a]">Đặt mật khẩu mới</h1>
            <p className="text-[13px] text-[#64748b] mt-1">
              Chọn mật khẩu từ {PASSWORD_MIN}–{PASSWORD_MAX} ký tự. Sau khi lưu, đăng nhập lại trên tất cả thiết bị.
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[13px]" role="alert">
              <span className="material-symbols-outlined text-[17px]">error</span>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Mật khẩu mới */}
            <div>
              <label htmlFor="rp-new" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                Mật khẩu mới
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-[#94a3b8]">lock</span>
                <input id="rp-new" type={inputType} name="newPassword"
                  autoComplete="new-password" minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX}
                  value={newPassword} onChange={e => setNewPassword(e.target.value)}
                  disabled={loading} required autoFocus
                  className="w-full pl-10 pr-11 py-3 text-[14px] text-[#0f172a] border border-[#e2e8f0] rounded-xl bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition disabled:opacity-60" />
                <button type="button" onClick={() => setShowPassword(p => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94a3b8] hover:text-[#475569]"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                  <span className="material-symbols-outlined text-[18px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              {/* Strength meter */}
              {newPassword && (
                <div className="mt-2 space-y-1">
                  <div className="flex gap-1">
                    {[0,1,2,3].map(i => (
                      <div key={i} className="h-1 flex-1 rounded-full transition-colors"
                        style={{ background: i < strength ? STRENGTH_COLORS[strength - 1] : '#e2e8f0' }} />
                    ))}
                  </div>
                  <p className="text-[11px]" style={{ color: STRENGTH_COLORS[Math.max(0, strength - 1)] }}>
                    {STRENGTH_LABELS[strength]}
                  </p>
                </div>
              )}
            </div>

            {/* Xác nhận mật khẩu */}
            <div>
              <label htmlFor="rp-confirm" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                Nhập lại mật khẩu mới
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-[#94a3b8]">lock_reset</span>
                <input id="rp-confirm" type={inputType} name="confirmPassword"
                  autoComplete="new-password" maxLength={PASSWORD_MAX}
                  value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
                  disabled={loading} required
                  className="w-full pl-10 pr-4 py-3 text-[14px] text-[#0f172a] border border-[#e2e8f0] rounded-xl bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition disabled:opacity-60" />
                {confirmPassword && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px]"
                    style={{ color: confirmPassword === newPassword ? '#15803d' : '#dc2626' }}>
                    {confirmPassword === newPassword ? 'check_circle' : 'cancel'}
                  </span>
                )}
              </div>
            </div>

            <button type="submit" disabled={loading}
              className="w-full py-3 rounded-xl text-[14px] font-semibold text-white transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg,#0a2d6e,#1a56db)' }}>
              {loading
                ? <span className="flex items-center justify-center gap-2"><span className="animate-spin inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full" />Đang lưu…</span>
                : 'Lưu mật khẩu mới'
              }
            </button>
          </form>

          <div className="flex items-center justify-between text-[13px] text-[#94a3b8]">
            <Link to={ROUTES.FORGOT_PASSWORD} className="text-[#2563eb] hover:underline font-medium">
              Yêu cầu liên kết mới
            </Link>
            <Link to={ROUTES.LOGIN} className="text-[#2563eb] hover:underline font-medium">
              ← Đăng nhập
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Helpers strength meter ── */
function calcStrength(pwd) {
  if (!pwd) return 0;
  let s = 0;
  if (pwd.length >= 8)  s++;
  if (/[A-Z]/.test(pwd)) s++;
  if (/[0-9]/.test(pwd)) s++;
  if (/[^A-Za-z0-9]/.test(pwd)) s++;
  return Math.max(1, s);
}
const STRENGTH_COLORS = ['#dc2626','#f97316','#eab308','#15803d'];
const STRENGTH_LABELS = ['','Yếu','Trung bình','Khá mạnh','Mạnh'];

/* ── Panel trái (tái dùng từ ForgotPasswordPage) ── */
function LeftPanel() {
  return (
    <div className="hidden lg:flex lg:w-[45%] xl:w-[42%] flex-col justify-between p-10 relative overflow-hidden"
      style={{ background: 'linear-gradient(160deg,#0a2d6e 0%,#1e4db7 60%,#1a56db 100%)' }}>
      <div className="absolute top-0 right-0 w-72 h-72 rounded-full opacity-10"
        style={{ background: 'radial-gradient(circle,#60a5fa,transparent)', transform: 'translate(30%,-30%)' }} />
      <div className="absolute bottom-0 left-0 w-56 h-56 rounded-full opacity-5"
        style={{ background: 'radial-gradient(circle,#93c5fd,transparent)', transform: 'translate(-30%,30%)' }} />

      <div className="flex items-center gap-3 relative z-10">
        <div className="w-11 h-11 rounded-xl bg-white flex items-center justify-center shadow-lg">
          <img src="/logo-hsu.svg" alt="HSU" className="w-8 h-8 object-contain" />
        </div>
        <div>
          <p className="text-white font-bold text-[14px] tracking-tight">HOA SEN UNIVERSITY</p>
          <p className="text-white/60 text-[11px]">Digital Campus HTQLLH</p>
        </div>
      </div>

      <div className="relative z-10 space-y-6">
        <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
          <span className="material-symbols-outlined text-[28px] text-white">password</span>
        </div>
        <div>
          <h2 className="text-white text-[28px] font-bold leading-tight">
            Tạo mật khẩu<br />bảo mật hơn
          </h2>
          <p className="text-white/70 text-[13px] mt-3 leading-relaxed max-w-xs">
            Chọn mật khẩu kết hợp chữ hoa, số và ký tự đặc biệt để bảo vệ tài khoản học vụ của bạn tốt hơn.
          </p>
        </div>
        <div className="space-y-2.5">
          {[
            { icon: 'key',         text: 'Mật khẩu mới có hiệu lực ngay lập tức' },
            { icon: 'devices',     text: 'Đăng xuất tất cả thiết bị đang dùng' },
            { icon: 'shield_lock', text: 'Phiên JWT cũ bị vô hiệu hoá tự động' },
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

      <p className="relative z-10 text-white/40 text-[11px]">
        © 2024–2026 Hoa Sen University · HTQLLH
      </p>
    </div>
  );
}

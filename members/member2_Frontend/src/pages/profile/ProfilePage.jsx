/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/profile/ProfilePage.jsx
 * Vai trò: Trang Hồ Sơ Cá Nhân (User Profile Page) — React Layout Layer
 * Phân quyền: Tất cả 5 vai trò (BGH, GVCN, GV, HS, PH) đều truy cập được
 * Tính năng:
 *   - Xem thông tin cá nhân (tên, username, vai trò, email, SĐT)
 *   - Chỉnh sửa họ tên, email, SĐT
 *   - Avatar đại diện (hiển thị chữ cái đầu, chưa hỗ trợ upload)
 *   - Gọi PUT /api/auth/profile → cập nhật AuthContext ngay lập tức
 *   - ĐỔI MẬT KHẨU TẠI CHỖ (KAN-166 / PBI-49): modal 3 ô mật khẩu, gọi
 *     POST /api/auth/change-password qua `changePassword` (src/api/stubs.js).
 *     Giữ nguyên link /forgot-password cũ cho trường hợp người dùng quên mật khẩu.
 * Tác giả: Nhóm Đồ Án PTDA PM — member2_Frontend
 * Ngày tạo: 28/11/2026
 * Cập nhật: Nguyễn Minh Quốc Bảo — 29/11/2026 — KAN-166 / PBI-49
 * ==============================================================================
 */

import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { ROLES, ROLE_LABELS } from '../../constants/roles.js';
import { apiClient } from '../../api/client.js';
import { changePassword } from '../../api/stubs.js';

// ─── Hằng số ──────────────────────────────────────────────────────────────────

/** Độ dài tối thiểu của mật khẩu mới (ràng buộc nghiệp vụ KAN-166). */
const PASSWORD_MIN_LENGTH = 8;

/** Độ dài tối đa của mật khẩu mới (chặn bcrypt 72 byte của backend). */
const PASSWORD_MAX_LENGTH = 72;

/**
 * Lọc và xác thực URL ảnh đại diện an toàn để ngăn chặn XSS qua DOM (CodeQL js/xss-through-dom).
 * Chỉ chấp nhận: http(s) URL hợp lệ, đường dẫn tương đối bắt đầu bằng '/', hoặc ảnh base64 raster (PNG/JPG/WebP/GIF).
 * @param {string} raw - Chuỗi URL hoặc Data URL cần kiểm tra
 * @returns {string} URL an toàn hoặc chuỗi rỗng nếu không hợp lệ
 */
function sanitizeAvatarUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
    return val;
  }
  if (val.startsWith('/') && !val.startsWith('//')) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

/** Màu nền avatar theo vai trò */
const ROLE_AVATAR_BG = {
  BGH:  'from-[#f97316] to-[#ea580c]',
  GVCN: 'from-[#7c3aed] to-[#6d28d9]',
  GV:   'from-[#2563eb] to-[#1d4ed8]',
  HS:   'from-[#0891b2] to-[#0e7490]',
  PH:   'from-[#16a34a] to-[#15803d]',
};

/** Màu badge theo vai trò */
const ROLE_BADGE = {
  BGH:  'bg-[#fff7ed] text-[#c2410c] border-[#fed7aa]',
  GVCN: 'bg-[#f5f3ff] text-[#7c3aed] border-[#ddd6fe]',
  GV:   'bg-[#eff4ff] text-[#2563eb] border-[#bfdbfe]',
  HS:   'bg-[#ecfeff] text-[#0891b2] border-[#a5f3fc]',
  PH:   'bg-[#f0fdf4] text-[#16a34a] border-[#bbf7d0]',
};

// ─── Sub-components ───────────────────────────────────────────────────────────

/**
 * Dòng thông tin chỉ đọc (nhãn + giá trị).
 */
function InfoRow({ label, value, icon }) {
  return (
    <div className="flex items-start gap-3 py-3 border-b border-[#f1f5f9] last:border-b-0">
      <span className="flex-none w-8 h-8 rounded-lg bg-[#f1f5f9] flex items-center justify-center mt-0.5" aria-hidden="true">
        <span className="material-symbols-outlined text-[17px] text-[#64748b]">{icon}</span>
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-semibold text-[#94a3b8] uppercase tracking-wide">{label}</p>
        <p className="text-[14px] font-medium text-[#0f172a] mt-0.5 break-words">{value || <span className="text-[#cbd5e1] italic">Chưa cập nhật</span>}</p>
      </div>
    </div>
  );
}

/**
 * Ô nhập mật khẩu có nút ẩn/hiện (giữ đúng idiom `showPassword` của LoginPage:
 * icon material `visibility` / `visibility_off`).
 * @param {Object} props
 * @param {string} props.id Mã ô nhập (dùng cho label htmlFor).
 * @param {string} props.label Nhãn hiển thị tiếng Việt.
 * @param {string} props.value Giá trị hiện tại.
 * @param {Function} props.onChange Hàm xử lý khi thay đổi giá trị.
 * @param {string} [props.placeholder] Gợi ý trong ô nhập.
 * @param {string} [props.autoComplete] Gợi ý autocomplete của trình duyệt.
 * @param {boolean} [props.disabled] Vô hiệu hoá khi đang gửi request.
 * @returns {JSX.Element}
 */
function PasswordField({ id, label, value, onChange, placeholder, autoComplete, disabled }) {
  // Trạng thái hiện/ẩn mật khẩu riêng cho từng ô
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="block text-[12px] font-semibold text-[#334155] mb-1.5">
        {label} <span className="text-[#dc2626]">*</span>
      </label>
      <div className="relative flex items-center">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          className="w-full pl-3 pr-10 py-2 text-[14px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition disabled:opacity-60 disabled:cursor-not-allowed"
        />
        <button
          type="button"
          onClick={() => setVisible(v => !v)}
          disabled={disabled}
          className="absolute right-2 p-1 rounded text-[#94a3b8] hover:text-[#475569] transition-colors disabled:opacity-50"
          aria-label={visible ? `Ẩn ${label}` : `Hiện ${label}`}
          title={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        >
          <span className="material-symbols-outlined text-[18px]">
            {visible ? 'visibility_off' : 'visibility'}
          </span>
        </button>
      </div>
    </div>
  );
}

/**
 * Modal ĐỔI MẬT KHẨU tại chỗ (không rời khỏi trang Hồ sơ).
 *
 * Nghiệp vụ (KAN-166 / PBI-49):
 *   1. Validate client: bắt buộc cả 3 ô; mật khẩu mới 8–72 ký tự; xác nhận khớp;
 *      mật khẩu mới phải KHÁC mật khẩu hiện tại.
 *   2. Gọi `changePassword({ currentPassword, newPassword })`
 *      → POST /api/auth/change-password (kèm Bearer token do apiClient tự gắn).
 *   3. Thành công → thông báo XANH tiếng Việt + reset sạch form.
 *   4. Sai mật khẩu cũ (backend trả HTTP 400) → hiện thông báo ĐỎ đúng nội dung
 *      lỗi backend trả về (stubs.changePassword đã throw Error với message đó).
 *
 * @param {{ onClose: Function }} props `onClose` đóng modal.
 * @returns {JSX.Element}
 */
function ChangePasswordModal({ onClose }) {
  // State 3 ô mật khẩu — không lưu ra ngoài component, tự xoá khi đóng modal
  const [form, setForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);   // lỗi validate / lỗi API (đỏ)
  const [successMsg, setSuccessMsg] = useState('');   // thông báo thành công (xanh)

  /** Cập nhật một trường của form. */
  const set = (field, value) => setForm(f => ({ ...f, [field]: value }));

  /**
   * Validate phía client trước khi gọi API (tránh round-trip không cần thiết).
   * @returns {string|null} Thông báo lỗi tiếng Việt hoặc null nếu hợp lệ.
   */
  function validatePasswordForm() {
    const current = form.currentPassword;
    const next = form.newPassword;
    const confirm = form.confirmPassword;

    // 1) Bắt buộc nhập đủ 3 ô
    if (!current || !next || !confirm) return 'Vui lòng nhập đầy đủ cả 3 ô mật khẩu.';

    // 2) Độ dài mật khẩu mới 8–72 ký tự
    if (next.length < PASSWORD_MIN_LENGTH || next.length > PASSWORD_MAX_LENGTH) {
      return `Mật khẩu mới phải có từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự.`;
    }

    // 3) Xác nhận phải trùng khớp mật khẩu mới
    if (next !== confirm) return 'Xác nhận mật khẩu không khớp. Vui lòng nhập lại.';

    // 4) Mật khẩu mới phải khác mật khẩu hiện tại
    if (next === current) return 'Mật khẩu mới phải khác mật khẩu hiện tại.';

    return null;
  }

  /**
   * Xử lý submit form đổi mật khẩu.
   * @param {React.FormEvent} e Sự kiện submit.
   * @returns {Promise<void>}
   */
  async function handleSubmit(e) {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg('');

    const err = validatePasswordForm();
    if (err) { setFormError(err); return; }

    setSubmitting(true);
    try {
      // Gọi API thật. `changePassword` throw Error (message tiếng Việt từ backend)
      // khi mật khẩu cũ sai (HTTP 400) hoặc khi mất kết nối.
      await changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });

      // Thành công → thông báo xanh + reset form để không giữ mật khẩu trong RAM UI
      setSuccessMsg('Đổi mật khẩu thành công! Hãy dùng mật khẩu mới cho lần đăng nhập sau.');
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (apiErr) {
      // Hiển thị ĐÚNG nội dung backend trả (vd: "Mật khẩu hiện tại không đúng.")
      setFormError(apiErr?.message || 'Đổi mật khẩu thất bại. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="change-password-title">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={submitting ? undefined : onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#f1f5f9]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#eff4ff] flex items-center justify-center" aria-hidden="true">
              <span className="material-symbols-outlined text-[20px] text-[#2563eb]">key</span>
            </div>
            <div>
              <h3 id="change-password-title" className="text-[15px] font-semibold text-[#0f172a]">Đổi mật khẩu</h3>
              <p className="text-[11px] text-[#64748b]">Cập nhật mật khẩu đăng nhập của bạn</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-lg text-[#64748b] hover:bg-[#f1f5f9] transition-colors disabled:opacity-50"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} noValidate>
          <div className="px-5 py-5 space-y-4">
            {/* Lỗi: validate client hoặc message backend (sai mật khẩu cũ) */}
            {formError && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[13px]" role="alert">
                <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">error</span>
                <span>{formError}</span>
              </div>
            )}

            {/* Thành công */}
            {successMsg && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-[#f0fdf4] border border-[#bbf7d0] text-[#15803d] text-[13px]" role="status">
                <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">check_circle</span>
                <span>{successMsg}</span>
              </div>
            )}

            {/* 3 ô mật khẩu */}
            <PasswordField
              id="currentPassword"
              label="Mật khẩu hiện tại"
              value={form.currentPassword}
              onChange={e => set('currentPassword', e.target.value)}
              placeholder="Nhập mật khẩu đang dùng"
              autoComplete="current-password"
              disabled={submitting}
            />

            <PasswordField
              id="newPassword"
              label="Mật khẩu mới"
              value={form.newPassword}
              onChange={e => set('newPassword', e.target.value)}
              placeholder={`Từ ${PASSWORD_MIN_LENGTH} đến ${PASSWORD_MAX_LENGTH} ký tự`}
              autoComplete="new-password"
              disabled={submitting}
            />

            <PasswordField
              id="confirmPassword"
              label="Xác nhận mật khẩu mới"
              value={form.confirmPassword}
              onChange={e => set('confirmPassword', e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              autoComplete="new-password"
              disabled={submitting}
            />

            <p className="text-[11px] text-[#94a3b8]">
              Mật khẩu mới cần {PASSWORD_MIN_LENGTH}–{PASSWORD_MAX_LENGTH} ký tự và khác mật khẩu hiện tại.
            </p>
          </div>

          {/* Footer */}
          <div className="px-5 py-4 bg-[#f8fafc] border-t border-[#f1f5f9] flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f1f5f9] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {successMsg ? 'Đóng' : 'Hủy'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-[13px] font-semibold text-white bg-[#2563eb] hover:bg-[#1d4ed8] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting && (
                <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full" aria-hidden="true" />
              )}
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">lock_reset</span>
              {submitting ? 'Đang lưu...' : 'Đổi mật khẩu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const { user, role, updateUser } = useAuth();

  // ── Form state ────────────────────────────────────────────────────────────
  const [editing,   setEditing]   = useState(false);
  const [saving,    setSaving]    = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saveOk,    setSaveOk]    = useState(false);

  // Trạng thái mở modal Đổi mật khẩu tại chỗ (KAN-166)
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const [form, setForm] = useState({
    fullName:  '',
    email:     '',
    phone:     '',
    avatarUrl: '',
    address:   '',
    bio:       '',
  });

  // Khởi tạo form từ user hiện tại khi mở chỉnh sửa (PBI-100: gồm avatarUrl, address, bio)
  useEffect(() => {
    if (editing && user) {
      setForm({
        fullName:  user.name || user.fullName || '',
        email:     user.email || '',
        phone:     user.phone || '',
        avatarUrl: user.avatarUrl || user.avatar || '',
        address:   user.address || '',
        bio:       user.bio || '',
      });
      setSaveError(null);
      setSaveOk(false);
    }
  }, [editing, user]);

  /**
   * Đọc file ảnh từ máy và chuyển thành Data URL base64 (giới hạn ~300KB để khớp backend).
   * @param {import('react').ChangeEvent<HTMLInputElement>} e
   */
  function handleAvatarFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSaveError('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP...).');
      return;
    }
    if (file.size > 300 * 1024) {
      setSaveError('Ảnh đại diện vượt quá 300KB. Vui lòng chọn ảnh nhỏ hơn hoặc dán URL ảnh.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((f) => ({ ...f, avatarUrl: reader.result }));
        setSaveError(null);
      }
    };
    reader.readAsDataURL(file);
  }

  /**
   * Validate client-side trước khi gửi lên API.
   * @returns {string|null} thông báo lỗi hoặc null nếu hợp lệ
   */
  function validate() {
    if (!form.fullName.trim()) return 'Họ tên không được để trống.';
    if (form.fullName.trim().length > 100) return 'Họ tên không quá 100 ký tự.';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      return 'Địa chỉ email không hợp lệ.';
    if (form.phone && !/^[0-9+\s-]{7,20}$/.test(form.phone.trim()))
      return 'Số điện thoại không hợp lệ (7–20 chữ số).';
    if (form.avatarUrl && String(form.avatarUrl).length > 500000)
      return 'Dữ liệu ảnh đại diện vượt quá giới hạn cho phép.';
    if (form.avatarUrl.trim() && !sanitizeAvatarUrl(form.avatarUrl))
      return 'URL ảnh đại diện không hợp lệ (chỉ hỗ trợ http/https, đường dẫn /... hoặc ảnh base64 PNG/JPG/WebP/GIF).';
    return null;
  }

  /**
   * Gửi dữ liệu cập nhật lên PUT /api/auth/profile.
   */
  async function handleSave(e) {
    e.preventDefault();
    const err = validate();
    if (err) { setSaveError(err); return; }

    setSaving(true);
    setSaveError(null);
    setSaveOk(false);

    try {
      const res = await apiClient('/auth/profile', {
        method: 'PUT',
        body: {
          fullName:  form.fullName.trim(),
          email:     form.email.trim(),
          phone:     form.phone.trim(),
          avatarUrl: form.avatarUrl.trim(),
          address:   form.address.trim(),
          bio:       form.bio.trim(),
        },
      });

      if (!res?.success) throw new Error(res?.message || 'Cập nhật thất bại.');

      const u = res.user ?? {};
      const nextAvatar = u.avatarUrl ?? u.avatar_url ?? form.avatarUrl.trim();
      // Cập nhật AuthContext + localStorage ngay lập tức để Header & Sidebar đồng bộ ảnh mới
      updateUser({
        name:      u.name ?? form.fullName.trim(),
        email:     u.email ?? form.email.trim(),
        phone:     u.phone ?? form.phone.trim(),
        avatarUrl: nextAvatar || null,
        avatar:    nextAvatar || null,
        address:   u.address ?? form.address.trim(),
        bio:       u.bio ?? form.bio.trim(),
      });
      setSaveOk(true);
      setEditing(false);
    } catch (apiErr) {
      setSaveError(apiErr.message || 'Đã có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  // ── Avatar (chỉ hiển thị URL đã lưu & xác thực an toàn — chặn DOM XSS CodeQL js/xss-through-dom) ─
  const displayName  = user?.name || user?.fullName || user?.username || 'Người dùng';
  const avatarSrc    = sanitizeAvatarUrl(user?.avatarUrl || user?.avatar);
  const avatarLetter = displayName[0]?.toUpperCase() ?? 'U';
  const avatarBg     = ROLE_AVATAR_BG[role] || 'from-[#64748b] to-[#475569]';
  const badgeCls     = ROLE_BADGE[role]     || 'bg-[#f1f5f9] text-[#334155] border-[#e2e8f0]';

  const inputCls = 'w-full px-3 py-2 text-[14px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition';

  return (
    <div className="max-w-2xl mx-auto space-y-6">

      {/* Modal Đổi mật khẩu tại chỗ (KAN-166 / PBI-49) */}
      {showPasswordModal && <ChangePasswordModal onClose={() => setShowPasswordModal(false)} />}

      {/* ── Page header ── */}
      <div>
        <h1 className="text-[22px] font-bold text-[#0f172a]">Hồ sơ cá nhân</h1>
        <p className="text-[13px] text-[#64748b] mt-0.5">
          Xem và cập nhật thông tin tài khoản của bạn
        </p>
      </div>

      {/* ── Avatar card ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-sm p-6 flex items-center gap-5">
        {/* Avatar */}
        <div className={`flex-none w-20 h-20 rounded-2xl bg-gradient-to-br ${avatarBg} flex items-center justify-center text-white font-bold text-[32px] shadow-lg overflow-hidden`}>
          {avatarSrc
            ? <img src={avatarSrc} alt={displayName} className="w-full h-full rounded-2xl object-cover" />
            : avatarLetter
          }
        </div>

        <div className="flex-1 min-w-0">
          <h2 className="text-[18px] font-bold text-[#0f172a] truncate">{displayName}</h2>
          <p className="text-[13px] text-[#64748b] mt-0.5">@{user?.username}</p>
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[12px] font-semibold border ${badgeCls}`}>
              {ROLE_LABELS[role] || role}
            </span>
            {user?.className && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium bg-[#f1f5f9] text-[#475569] border border-[#e2e8f0]">
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">class</span>
                Lớp {user.className}
              </span>
            )}
          </div>
        </div>

        {/* Nút chỉnh sửa */}
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex-none flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-[#2563eb] bg-[#eff4ff] border border-[#bfdbfe] hover:bg-[#dbeafe] transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">edit</span>
            Chỉnh sửa
          </button>
        )}
      </div>

      {/* ── Toast thành công ── */}
      {saveOk && !editing && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-[#f0fdf4] border border-[#bbf7d0] text-[#15803d] text-[13px]" role="status">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
          Cập nhật hồ sơ thành công!
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* CHẾ ĐỘ XEM                                                            */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {!editing && (
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#64748b]" aria-hidden="true">badge</span>
            <h3 className="text-[14px] font-semibold text-[#0f172a]">Thông tin tài khoản</h3>
          </div>
          <div className="px-5 py-2">
            <InfoRow label="Họ và tên"       icon="person"       value={displayName} />
            <InfoRow label="Tên đăng nhập"   icon="account_circle" value={user?.username} />
            <InfoRow label="Vai trò"         icon="shield"       value={ROLE_LABELS[role] || role} />
            <InfoRow label="Email"           icon="mail"         value={user?.email} />
            <InfoRow label="Số điện thoại"   icon="phone"        value={user?.phone} />
            <InfoRow label="Địa chỉ"         icon="location_on"  value={user?.address} />
            <InfoRow label="Tiểu sử"         icon="notes"        value={user?.bio} />
            {user?.className && (
              <InfoRow label="Lớp"           icon="class"        value={user.className} />
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* CHẾ ĐỘ CHỈNH SỬA                                                      */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {editing && (
        <form onSubmit={handleSave} noValidate>
          <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-[#2563eb]" aria-hidden="true">edit_note</span>
              <h3 className="text-[14px] font-semibold text-[#0f172a]">Chỉnh sửa thông tin</h3>
              <p className="text-[11px] text-[#94a3b8] ml-1">· Không thể thay đổi username và vai trò</p>
            </div>

            <div className="px-5 py-5 space-y-4">
              {/* Lỗi API */}
              {saveError && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[13px]" role="alert">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">error</span>
                  {saveError}
                </div>
              )}

              {/* Trường chỉ đọc: username */}
              <div>
                <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                  Tên đăng nhập <span className="text-[#94a3b8] font-normal">(không thể thay đổi)</span>
                </label>
                <input type="text" value={user?.username || ''} disabled
                  className="w-full px-3 py-2 text-[14px] text-[#94a3b8] bg-[#f8fafc] border border-[#e2e8f0] rounded-lg cursor-not-allowed" />
              </div>

              {/* Họ và tên */}
              <div>
                <label htmlFor="fullName" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                  Họ và tên <span className="text-[#dc2626]">*</span>
                </label>
                <input
                  id="fullName"
                  type="text"
                  value={form.fullName}
                  onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))}
                  placeholder="Nhập họ và tên đầy đủ"
                  className={inputCls}
                  required
                />
              </div>

              {/* Email */}
              <div>
                <label htmlFor="email" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                  Địa chỉ Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="example@hsu.edu.vn"
                  className={inputCls}
                />
              </div>

              {/* Số điện thoại */}
              <div>
                <label htmlFor="phone" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                  Số điện thoại
                </label>
                <input
                  id="phone"
                  type="tel"
                  value={form.phone}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  placeholder="VD: 0912345678"
                  className={inputCls}
                />
              </div>

              {/* Ảnh đại diện (URL hoặc tải ảnh lên ≤ 300KB) */}
              <div>
                <label htmlFor="avatarUrl" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                  Ảnh đại diện (URL hoặc tải ảnh từ máy)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="avatarUrl"
                    type="text"
                    value={form.avatarUrl}
                    onChange={e => setForm(f => ({ ...f, avatarUrl: e.target.value }))}
                    placeholder="https://example.com/avatar.jpg"
                    className={`${inputCls} flex-1`}
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#bfdbfe] bg-[#eff4ff] text-[#2563eb] text-[12px] font-semibold cursor-pointer hover:bg-[#dbeafe] transition-colors whitespace-nowrap">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">upload</span>
                    Tải ảnh
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                    />
                  </label>
                  {form.avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setForm(f => ({ ...f, avatarUrl: '' }))}
                      className="px-3 py-2 rounded-lg border border-[#e2e8f0] text-[#64748b] hover:bg-[#fef2f2] hover:text-[#dc2626] text-[12px] font-medium transition-colors"
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#94a3b8] mt-1">Hỗ trợ dán đường dẫn ảnh hoặc tải tệp PNG/JPG/WebP tối đa 300KB.</p>
              </div>

              {/* Địa chỉ */}
              <div>
                <label htmlFor="address" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                  Địa chỉ
                </label>
                <input
                  id="address"
                  type="text"
                  value={form.address}
                  onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                  placeholder="VD: 08 Nguyễn Văn Tráng, Q.1, TP.HCM"
                  className={inputCls}
                />
              </div>

              {/* Tiểu sử */}
              <div>
                <label htmlFor="bio" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                  Tiểu sử / Giới thiệu ngắn
                </label>
                <textarea
                  id="bio"
                  rows={3}
                  value={form.bio}
                  onChange={e => setForm(f => ({ ...f, bio: e.target.value }))}
                  placeholder="Giới thiệu ngắn gọn về bản thân..."
                  className={inputCls}
                />
              </div>
            </div>

            {/* Footer form */}
            <div className="px-5 py-4 bg-[#f8fafc] border-t border-[#f1f5f9] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setEditing(false); setSaveError(null); }}
                className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f1f5f9] transition-colors"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-[13px] font-semibold text-white bg-[#2563eb] hover:bg-[#1d4ed8] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {saving && (
                  <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full" aria-hidden="true" />
                )}
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">save</span>
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ── Thông tin bảo mật: đổi mật khẩu tại chỗ + link quên mật khẩu ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-[#64748b]" aria-hidden="true">security</span>
          <h3 className="text-[14px] font-semibold text-[#0f172a]">Bảo mật tài khoản</h3>
        </div>
        <div className="px-5 py-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#f0fdf4] flex items-center justify-center" aria-hidden="true">
              <span className="material-symbols-outlined text-[17px] text-[#15803d]">lock</span>
            </div>
            <div>
              <p className="text-[13px] font-medium text-[#0f172a]">Mật khẩu</p>
              <p className="text-[11px] text-[#64748b]">Đổi mật khẩu ngay tại trang này, không cần đăng xuất</p>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {/* Mở modal đổi mật khẩu tại chỗ (gọi POST /api/auth/change-password) */}
            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white bg-[#2563eb] hover:bg-[#1d4ed8] transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">key</span>
              Đổi mật khẩu
            </button>
            {/* Giữ nguyên link cũ cho trường hợp người dùng QUÊN mật khẩu hiện tại */}
            <a href="/forgot-password"
              className="flex items-center gap-1 text-[12px] font-semibold text-[#64748b] hover:text-[#2563eb] hover:underline transition-colors">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">help</span>
              Quên mật khẩu?
            </a>
          </div>
        </div>
      </div>

    </div>
  );
}

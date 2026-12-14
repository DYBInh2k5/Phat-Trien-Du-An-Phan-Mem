/** Tầng giao diện React. Quản lý hồ sơ, kết chuyển và trình bày liên kết phụ huynh trong form thêm/sửa.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * StudentListPage — Danh sách học sinh toàn trường
 *
 * Features:
 *   - Phân trang server-side (page/limit) gọi GET /api/students?page=&limit=&search=&className=&status=
 *   - Tìm kiếm debounce 400ms — không gọi API sau mỗi ký tự gõ
 *   - Chế độ xem: Card View và Photo Frame View
 *   - Modal Thêm/Sửa/Xóa học sinh
 *   - Xuất Excel danh sách trang hiện tại hoặc toàn bộ
 *   - Import học sinh từ Excel kèm file mẫu
 *
 * Requirements: 3.1, 3.2, 3.3, 3.4
 * Tác giả: Nhóm Đồ Án PTDA PM — member2_Frontend
 * Ngày cập nhật: 28/11/2026 (Tích hợp server-side pagination)
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
// Cập nhật 12/12/2026: tích hợp chọn phụ huynh trong hồ sơ và tạo học sinh.
import { apiClient as parentApi } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { ROLES } from '../../constants/roles.js';
import { ROUTES } from '../../constants/routes.js';
import StatusBadge from '../../components/shared/StatusBadge.jsx';
import Modal from '../../components/shared/Modal.jsx';
import {
  fetchStudentsPaginated,
  fetchStudentListData,
  fetchClasses,
  createStudent,
  updateStudent,
  deleteStudent,
  importStudents,
  recalculateStudentGPA,
  promoteStudents,
  fetchDeletedStudents,
  restoreDeletedStudent,
} from '../../api/stubs.js';
import {
  exportStudentsToExcel,
  downloadStudentImportTemplate,
  parseStudentImportFile,
} from '../../utils/exportEngine.js';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Số bản ghi mỗi trang mặc định */
const DEFAULT_LIMIT = 20;

/** Độ trễ debounce tìm kiếm (ms) */
const DEBOUNCE_MS = 400;

const STATUS_OPTIONS = [
  { value: '',         label: 'Tất cả' },
  { value: 'ACTIVE',   label: 'Đang học' },
  { value: 'INACTIVE', label: 'Nghỉ học' },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Lấy 2 chữ cái đầu từ họ tên để hiển thị avatar thay thế.
 * @param {string} name
 * @returns {string}
 */
function getInitials(name = '') {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0][0]?.toUpperCase() ?? '?';
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_COLORS = [
  { bg: 'bg-[#eff4ff]', text: 'text-[#2563eb]' },
  { bg: 'bg-[#f0fdf4]', text: 'text-[#15803d]' },
  { bg: 'bg-[#fff7ed]', text: 'text-[#c2410c]' },
  { bg: 'bg-[#fdf4ff]', text: 'text-[#9333ea]' },
  { bg: 'bg-[#f0f9ff]', text: 'text-[#0369a1]' },
];

function avatarColor(idx) {
  return AVATAR_COLORS[idx % AVATAR_COLORS.length];
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/**
 * Card học sinh ở chế độ danh sách, hiện nút Tính lại GPA / Sửa / Xóa khi hover.
 * @param {Object} props
 * @param {Object} props.student - Thông tin học sinh
 * @param {number} props.idx - Thứ tự card để chọn màu avatar
 * @param {Function} props.onEdit - Mở modal chỉnh sửa
 * @param {Function} props.onDelete - Mở modal xác nhận xóa
 * @param {Function} props.onRecalcGPA - Gọi API tính lại GPA cho học sinh
 * @param {boolean} props.isRecalcing - Trạng thái đang tính lại GPA
 */
function StudentCard({ student, idx, onEdit, onDelete, onRecalcGPA, isRecalcing }) {
  const { bg, text } = avatarColor(idx);
  return (
    <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 p-4 flex items-start gap-3 hover:shadow-md transition-shadow group">
      <div className={`flex-none w-11 h-11 rounded-full ${bg} flex items-center justify-center overflow-hidden`} aria-hidden="true">
        {student.avatar ? (
          <img src={student.avatar} alt={student.name} className="w-full h-full object-cover" />
        ) : (
          <span className={`text-label-md font-semibold ${text}`}>{getInitials(student.name)}</span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-body-sm font-semibold text-[#0f172a] truncate">{student.name}</p>
        <p className="text-label-sm text-[#64748b] mt-0.5">{student.id}</p>
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          {student.className && (
            <span className="inline-flex items-center gap-1 text-label-sm text-[#334155] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded">
              <span className="material-symbols-outlined text-[13px] text-[#64748b]" aria-hidden="true">class</span>
              {student.className}
            </span>
          )}
          <StatusBadge status={student.status} />
        </div>
        {student.gpa != null && (
          <p className="text-label-sm text-[#64748b] mt-1">
            GPA: <span className="font-semibold text-[#0f172a]">{Number(student.gpa).toFixed(1)}</span>
            {student.academicRank && <span className="ml-1.5 text-[#64748b]">· {student.academicRank}</span>}
            {student.conductRank  && <span className="ml-1.5 font-medium text-[#15803d]">· HK: {student.conductRank}</span>}
          </p>
        )}
      </div>
      <div className="flex-none flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button type="button" onClick={() => onRecalcGPA(student)} disabled={isRecalcing}
          className="p-1.5 rounded-md text-[#64748b] hover:text-[#15803d] hover:bg-[#f0fdf4] transition-colors disabled:opacity-50"
          aria-label={`Tính lại GPA ${student.name}`} title="Tính lại GPA">
          <span className={`material-symbols-outlined text-[18px] ${isRecalcing ? 'animate-spin' : ''}`}>
            {isRecalcing ? 'progress_activity' : 'calculate'}
          </span>
        </button>
        <button type="button" onClick={() => onEdit(student)}
          className="p-1.5 rounded-md text-[#64748b] hover:text-[#2563eb] hover:bg-[#eff4ff] transition-colors"
          aria-label={`Sửa ${student.name}`} title="Sửa">
          <span className="material-symbols-outlined text-[18px]">edit</span>
        </button>
        <button type="button" onClick={() => onDelete(student)}
          className="p-1.5 rounded-md text-[#64748b] hover:text-[#dc2626] hover:bg-[#fef2f2] transition-colors"
          aria-label={`Xóa ${student.name}`} title="Xóa">
          <span className="material-symbols-outlined text-[18px]">delete</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Card khung ảnh thẻ, hiện overlay nút khi hover.
 */
function PhotoFrameCard({ student, idx, onEdit, onDelete }) {
  const { bg, text } = avatarColor(idx);
  const nameParts = student.name.trim().split(/\s+/);
  const shortName = nameParts.length > 1
    ? `${nameParts[nameParts.length - 2]} ${nameParts[nameParts.length - 1]}`
    : student.name;
  return (
    <div className="flex flex-col items-center gap-1 p-2 relative group">
      <div className={`w-full aspect-[3/4] rounded border-2 border-[#cbd5e1] ${bg} flex items-center justify-center relative overflow-hidden`}
        style={{ maxWidth: '90px' }} aria-hidden="true">
        {student.avatar ? (
          <img src={student.avatar} alt={student.name} className="w-full h-full object-cover" />
        ) : (
          <span className={`text-headline-md font-bold ${text}`}>{getInitials(student.name)}</span>
        )}
        <span className={`absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full border-2 border-white ${
          student.status === 'active' ? 'bg-[#22c55e]' : 'bg-[#ef4444]'
        }`} />
        <div className="absolute inset-0 bg-[#0f172a]/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
          <button type="button" onClick={() => onEdit(student)}
            className="p-1.5 bg-white/90 rounded-md text-[#2563eb] hover:bg-white" aria-label={`Sửa ${student.name}`}>
            <span className="material-symbols-outlined text-[16px]">edit</span>
          </button>
          <button type="button" onClick={() => onDelete(student)}
            className="p-1.5 bg-white/90 rounded-md text-[#dc2626] hover:bg-white" aria-label={`Xóa ${student.name}`}>
            <span className="material-symbols-outlined text-[16px]">delete</span>
          </button>
        </div>
      </div>
      <p className="text-label-sm font-medium text-[#0f172a] text-center leading-tight truncate w-full"
        title={student.name} style={{ maxWidth: '90px' }}>{shortName}</p>
      {student.className && <p className="text-[10px] text-[#94a3b8] leading-none">{student.className}</p>}
    </div>
  );
}

/** Skeleton card khi đang tải */
function SkeletonCard() {
  return (
    <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 p-4 flex items-start gap-3">
      <div className="animate-pulse flex-none w-11 h-11 rounded-full bg-[#e2e8f0]" />
      <div className="flex-1 space-y-2">
        <div className="animate-pulse h-4 bg-[#e2e8f0] rounded w-3/4" />
        <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-1/2" />
        <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-1/3 mt-2" />
      </div>
    </div>
  );
}

/**
 * Thanh phân trang.
 * @param {{ page, totalPages, total, limit, onPageChange }} props
 */
function Pagination({ page, totalPages, total, limit, onPageChange }) {
  if (totalPages <= 1) return null;

  // Tạo mảng trang hiển thị: luôn hiện trang đầu, cuối, trang hiện tại ± 1
  const pages = [];
  const addPage = (p) => { if (p >= 1 && p <= totalPages && !pages.includes(p)) pages.push(p); };
  addPage(1);
  addPage(page - 1); addPage(page); addPage(page + 1);
  addPage(totalPages);
  pages.sort((a, b) => a - b);

  // Chèn dấu "..." giữa các khoảng cách > 1
  const display = [];
  for (let i = 0; i < pages.length; i++) {
    if (i > 0 && pages[i] - pages[i - 1] > 1) display.push('...');
    display.push(pages[i]);
  }

  const from = (page - 1) * limit + 1;
  const to   = Math.min(page * limit, total);

  const btnBase = 'inline-flex items-center justify-center min-w-[32px] h-8 px-2 rounded-md text-label-sm font-medium transition-colors';
  const btnActive = `${btnBase} bg-[#2563eb] text-white`;
  const btnNormal = `${btnBase} text-[#475569] hover:bg-[#f1f5f9] border border-[#e2e8f0]`;
  const btnDisabled = `${btnBase} text-[#cbd5e1] border border-[#e2e8f0] cursor-not-allowed`;

  return (
    <div className="flex items-center justify-between flex-wrap gap-3 pt-2">
      <p className="text-label-sm text-[#64748b]">
        Hiển thị <span className="font-medium text-[#0f172a]">{from}–{to}</span> trong tổng số{' '}
        <span className="font-medium text-[#0f172a]">{total}</span> học sinh
      </p>
      <div className="flex items-center gap-1" role="navigation" aria-label="Phân trang">
        {/* Nút trang trước */}
        <button type="button" onClick={() => onPageChange(page - 1)} disabled={page <= 1}
          className={page <= 1 ? btnDisabled : btnNormal} aria-label="Trang trước">
          <span className="material-symbols-outlined text-[16px]">chevron_left</span>
        </button>

        {/* Các nút số trang */}
        {display.map((item, i) =>
          item === '...'
            ? <span key={`ellipsis-${i}`} className="px-1 text-[#94a3b8] text-label-sm">…</span>
            : <button key={item} type="button" onClick={() => onPageChange(item)}
                className={item === page ? btnActive : btnNormal}
                aria-label={`Trang ${item}`} aria-current={item === page ? 'page' : undefined}>
                {item}
              </button>
        )}

        {/* Nút trang sau */}
        <button type="button" onClick={() => onPageChange(page + 1)} disabled={page >= totalPages}
          className={page >= totalPages ? btnDisabled : btnNormal} aria-label="Trang sau">
          <span className="material-symbols-outlined text-[16px]">chevron_right</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Hiển thị danh sách liên kết phụ huynh và quyền xem hồ sơ trong form sửa.
 * @param {Object} props - Dữ liệu và trạng thái tải liên kết.
 * @param {Object[]|null} props.rows - Danh sách từ API hoặc null khi đang tải.
 * @param {string} props.error - Thông báo lỗi tải danh sách, nếu có.
 * @param {string} [props.manageHref] - Đường dẫn quản lý liên kết dành cho BGH.
 * @returns {JSX.Element} Khối thông tin phụ huynh và người giám hộ.
 */
function StudentParentLinks({ rows, error, manageHref }) {
  return (
    <section aria-labelledby="student-parent-links-title" className="min-w-0 rounded-lg border border-[#e2e8f0] sm:col-span-2">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-t-lg border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="material-symbols-outlined shrink-0 rounded-lg bg-[#eff4ff] p-2 text-[18px] text-[#2563eb]" aria-hidden="true">group</span>
          <h3 id="student-parent-links-title" className="text-body-sm font-semibold text-[#0f172a]">Phụ huynh &amp; Người giám hộ</h3>
        </div>
        {manageHref && (
          <a href={manageHref} className="inline-flex items-center gap-1.5 rounded-lg border border-[#bfdbfe] bg-white px-3 py-2 text-label-sm font-medium text-[#004ac6] transition-colors hover:bg-[#eff4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">link</span>
            Quản lý liên kết
          </a>
        )}
      </header>

      {error && <p role="alert" className="px-3 py-3 text-body-sm text-red-700 [overflow-wrap:anywhere]">{error}</p>}
      {rows?.length > 0 ? (
        <ul className="divide-y divide-[#e2e8f0]">
          {rows.map((parent) => (
            <li key={parent.id} className="flex items-start gap-3 px-3 py-3">
              <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eff4ff] text-label-sm font-semibold text-[#2563eb]">
                {getInitials(parent.full_name ?? '')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body-sm font-semibold text-[#0f172a] [overflow-wrap:anywhere]">{parent.full_name}</p>
                {parent.email && <p className="mt-0.5 text-label-sm text-[#64748b] [overflow-wrap:anywhere]">{parent.email}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {parent.relationship && <StatusBadge status="read" label={parent.relationship} />}
                  {parent.is_primary_contact && <StatusBadge status="sent" label="Liên hệ chính" />}
                  {/* Liên kết đã hủy ưu tiên hiển thị trạng thái hủy thay cho quyền xem cũ. */}
                  {parent.deleted_at ? (
                    <StatusBadge status="inactive" label="Đã hủy" />
                  ) : (
                    <StatusBadge status={parent.can_view_records ? 'active' : 'read'}
                      label={parent.can_view_records ? 'Được xem hồ sơ' : 'Tắt quyền xem'} />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : !error && (
        <p role="status" className="px-3 py-3 text-body-sm text-[#64748b]">
          {rows === null ? 'Đang tải liên kết…' : 'Chưa có liên kết.'}
        </p>
      )}
    </section>
  );
}

/**
 * Cho phép nhập hồ sơ và chọn cách liên kết với phụ huynh.
 * @param {Object} props - Trạng thái mở, chế độ, dữ liệu học sinh, danh mục lớp và hàm xử lý biểu mẫu.
 * @returns {JSX.Element|null} Hộp thoại thêm hoặc sửa hồ sơ.
 */
function StudentFormModal({ isOpen, mode, student, classes, onClose, onSubmit }) {
  const { role } = useAuth();
  const [parentMode, setParentMode] = useState('');
  const [parentQuery, setParentQuery] = useState('');
  const [parentChoices, setParentChoices] = useState(null);
  const [parentIds, setParentIds] = useState([]);
  const [parentInfo, setParentInfo] = useState({ fullName: '', username: '', email: '', password: '' });
  // null biểu thị đang tải, còn mảng rỗng biểu thị đã tải nhưng chưa có liên kết.
  const [parentRows, setParentRows] = useState(null);
  const [parentError, setParentError] = useState('');
  const [relationship, setRelationship] = useState('Phụ huynh');
  const [canView, setCanView] = useState(true);
  const [primary, setPrimary] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setParentMode(''); setParentQuery(''); setParentChoices(null); setParentRows(null); setParentError('');
    setParentIds([]); setParentInfo({ fullName: '', username: '', email: '', password: '' });
    setRelationship('Phụ huynh'); setCanView(true); setPrimary(false);
  }, [isOpen, student?.id]);

  useEffect(() => {
    if (!isOpen || (role !== 'BGH' && role !== 'GVCN')) return;
    const url = mode === 'edit' && student?.id ? '/students/' + encodeURIComponent(student.id) + '/parents'
      : role === 'BGH' && parentMode === 'existing' ? '/parents?' + new URLSearchParams({ search: parentQuery, status: 'active' }) : null;
    if (!url) return;
    let live = true;
    // Chờ kết quả mới trước khi cho chọn, tránh chọn nhầm danh sách của từ khóa trước.
    if (mode !== 'edit') {
      setParentChoices(null);
      setParentError('');
    }
    parentApi(url).then(({ data }) => {
      if (live) { setParentError(''); if (mode === 'edit') setParentRows(data); else setParentChoices(data.rows); }
    }).catch((error) => { if (live) setParentError(error.message); });
    return () => { live = false; };
  }, [isOpen, mode, student?.id, role, parentMode, parentQuery]);

  const [form, setForm] = useState({
    studentCode: '', fullName: '', gender: 'Nam', dob: '',
    className: '', parentName: '', parentPhone: '', status: 'active',
    email: '', phone: '', address: '', citizenId: '', admissionDate: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (mode === 'edit' && student) {
      setForm({
        studentCode: student.id    || '',
        fullName:    student.name  || '',
        gender:      student.gender || 'Nam',
        dob:         student.dob   || '',
        className:   student.className || '',
        parentName:  student.parentName  || '',
        parentPhone: student.parentPhone || '',
        status:      student.status || 'active',
        email:       student.email || '',
        phone:       student.phone || '',
        address:     student.address || '',
        citizenId:   student.citizenId || student.citizen_id || '',
        admissionDate: student.admissionDate || student.admission_date || '',
      });
    } else {
      setForm({
        studentCode: '', fullName: '', gender: 'Nam', dob: '',
        className: classes[0]?.name || '', parentName: '', parentPhone: '', status: 'active',
        email: '', phone: '', address: '', citizenId: '', admissionDate: '',
      });
    }
  }, [isOpen, mode, student, classes]);

  function handleChange(e) { setForm(f => ({ ...f, [e.target.name]: e.target.value })); }

  function validate() {
    if (!form.studentCode.trim()) return 'Vui lòng nhập mã học sinh.';
    if (!form.fullName.trim())    return 'Vui lòng nhập họ tên học sinh.';
    if (!form.className)          return 'Vui lòng chọn lớp.';
    if (form.parentPhone && !/^[0-9+\s-]{8,15}$/.test(form.parentPhone.trim()))
      return 'Số điện thoại phụ huynh không hợp lệ.';
    if (form.dob && !/^\d{4}-\d{2}-\d{2}$/.test(form.dob))
      return 'Ngày sinh phải đúng định dạng YYYY-MM-DD.';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      return 'Email học sinh không hợp lệ.';
    if (form.phone && !/^[0-9+\s-]{8,15}$/.test(form.phone.trim()))
      return 'SĐT học sinh không hợp lệ (8–15 chữ số).';
    return null;
  }

  /**
   * Kiểm tra hồ sơ, kiểm tra lựa chọn phụ huynh rồi gửi dữ liệu cho màn hình quản lý.
   * @param {import("react").FormEvent<HTMLFormElement>} e - Sự kiện gửi biểu mẫu.
   * @returns {Promise<void>} Hoàn tất lưu hồ sơ hoặc hiển thị lỗi.
   */
  async function handleSubmit(e) {
    e.preventDefault();
    if (mode !== 'edit' && parentMode === 'existing' && !parentIds.length) {
      setFormError('Chọn ít nhất một phụ huynh hoặc chọn Liên kết sau.'); return;
    }
    const err = validate(); if (err) { setFormError(err); return; }
    setSubmitting(true); setFormError(null);
    try {
      await onSubmit({
        studentCode: form.studentCode.trim(), fullName: form.fullName.trim(),
        gender: form.gender, dob: form.dob, className: form.className,
        parentName: form.parentName.trim(), parentPhone: form.parentPhone.trim(), status: form.status,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        citizenId: form.citizenId.trim() || null,
        admissionDate: form.admissionDate || null,
        ...(mode !== 'edit' && role === 'BGH' && parentMode ? { parentAssociation: {
          relationship, canViewRecords: canView, isPrimaryContact: primary,
          ...(parentMode === 'existing' ? { parentIds } : { newParent: parentInfo }),
        } } : {}),
        ...(mode === 'edit' && student?.version != null ? { version: student.version } : {}),
      });
      onClose();
    } catch (apiErr) { setFormError(apiErr.message || 'Đã có lỗi xảy ra. Vui lòng thử lại.'); }
    finally { setSubmitting(false); }
  }

  const inputCls = 'w-full px-3 py-2 text-body-sm text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition';
  const labelCls = 'block text-label-sm font-medium text-[#334155]';
  const isCreating = mode !== 'edit';

  return (
    <Modal isOpen={isOpen} onClose={onClose}
      title={mode === 'edit' ? 'Sửa thông tin học sinh' : 'Thêm học sinh mới'} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {formError && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-body-sm" role="alert">
            <span className="material-symbols-outlined text-[18px]">error</span>{formError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {isCreating && (
            <h3 className="flex items-center gap-2.5 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-body-sm font-semibold text-[#0f172a] sm:col-span-2">
              <span className="material-symbols-outlined rounded-lg bg-[#eff4ff] p-2 text-[18px] text-[#2563eb]" aria-hidden="true">badge</span>
              Thông tin học sinh
            </h3>
          )}
          <div>
            <label htmlFor="studentCode" className="block text-label-sm font-medium text-[#334155] mb-1">
              Mã học sinh <span className="text-[#dc2626]">*</span>
            </label>
            <input id="studentCode" name="studentCode" type="text" required value={form.studentCode}
              onChange={handleChange} disabled={mode === 'edit'} placeholder="VD: HS0101"
              className={`${inputCls} disabled:opacity-60 disabled:cursor-not-allowed`} />
          </div>
          <div>
            <label htmlFor="fullName" className="block text-label-sm font-medium text-[#334155] mb-1">
              Họ và tên <span className="text-[#dc2626]">*</span>
            </label>
            <input id="fullName" name="fullName" type="text" required value={form.fullName}
              onChange={handleChange} placeholder="VD: Nguyễn Văn An" className={inputCls} />
          </div>
          <div>
            <label htmlFor="gender" className="block text-label-sm font-medium text-[#334155] mb-1">Giới tính</label>
            <select id="gender" name="gender" value={form.gender} onChange={handleChange} className={inputCls}>
              <option value="Nam">Nam</option><option value="Nữ">Nữ</option><option value="Khác">Khác</option>
            </select>
          </div>
          <div>
            <label htmlFor="dob" className="block text-label-sm font-medium text-[#334155] mb-1">Ngày sinh</label>
            <input id="dob" name="dob" type="date" value={form.dob} onChange={handleChange} className={inputCls} />
          </div>
          <div>
            <label htmlFor="className" className="block text-label-sm font-medium text-[#334155] mb-1">
              Lớp <span className="text-[#dc2626]">*</span>
            </label>
            <select id="className" name="className" value={form.className} onChange={handleChange} required className={inputCls}>
              <option value="">-- Chọn lớp --</option>
              {classes.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="status" className="block text-label-sm font-medium text-[#334155] mb-1">Trạng thái</label>
            <select id="status" name="status" value={form.status} onChange={handleChange} className={inputCls}>
              <option value="active">Đang học</option><option value="inactive">Nghỉ học</option>
            </select>
          </div>
          {mode === 'edit' && (role === 'BGH' || role === 'GVCN') && (
            <StudentParentLinks rows={parentRows} error={parentError}
              manageHref={role === 'BGH' ? '/parents?student=' + encodeURIComponent(student?.id ?? '') : undefined} />
          )}
          {isCreating && role === 'BGH' && (
            <section aria-labelledby="student-parent-create-heading" className="min-w-0 rounded-lg border border-[#e2e8f0] sm:col-span-2">
              <h3 id="student-parent-create-heading" className="flex items-center gap-2.5 rounded-t-lg border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-body-sm font-semibold text-[#0f172a]">
                <span className="material-symbols-outlined rounded-lg bg-[#eff4ff] p-2 text-[18px] text-[#2563eb]" aria-hidden="true">group</span>
                Phụ huynh &amp; Người giám hộ
              </h3>
              <div className="space-y-3 p-3">
                <label className={labelCls}>Phương án liên kết
                  <select className={inputCls + ' mt-1'} value={parentMode} onChange={(e) => setParentMode(e.target.value)}>
                    <option value="">Liên kết sau</option>
                    <option value="existing">Phụ huynh đã có</option>
                    <option value="new">Tạo phụ huynh mới</option>
                  </select>
                </label>
                {parentMode === 'existing' && <>
                  <label className={labelCls}>Tìm phụ huynh
                    <input className={inputCls + ' mt-1'} placeholder="Họ tên, tài khoản hoặc email"
                      value={parentQuery} onChange={(e) => setParentQuery(e.target.value)} />
                  </label>
                  {parentError ? <p role="alert" className="text-body-sm text-red-700">{parentError}</p> : (
                    <div className="overflow-hidden rounded-lg border border-[#e2e8f0]">
                      <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-label-sm font-medium text-[#334155]">
                        <span>Tài khoản phụ huynh</span>
                        <span aria-live="polite" className="rounded-full bg-[#eff4ff] px-2 py-0.5 text-[#1d4ed8]">Đã chọn {parentIds.length}</span>
                      </div>
                      <div className="max-h-40 divide-y divide-[#e2e8f0] overflow-y-auto">
                        {parentChoices?.length ? parentChoices.map((parent) => (
                          <label key={parent.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-[#f8fafc]">
                            <input type="checkbox" className="h-4 w-4 shrink-0 accent-[#2563eb]" checked={parentIds.includes(parent.id)} onChange={(e) => {
                              const selected = e.target.checked;
                              setPrimary(false);
                              setParentIds((ids) => selected ? [...ids, parent.id] : ids.filter((id) => id !== parent.id));
                            }} />
                            <span className="min-w-0 [overflow-wrap:anywhere]">
                              <span className="block text-body-sm font-medium text-[#0f172a]">{parent.full_name}</span>
                              <span className="block text-label-sm text-[#64748b]">{parent.username}</span>
                            </span>
                          </label>
                        )) : (
                          <p role="status" className="px-3 py-3 text-body-sm text-[#64748b]">
                            {parentChoices === null ? 'Đang tải phụ huynh…' : 'Không tìm thấy phụ huynh phù hợp.'}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </>}
                {parentMode === 'new' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ['fullName', 'Tên phụ huynh', 'text', 'name'],
                      ['username', 'Tên tài khoản', 'text', 'username'],
                      ['email', 'Email', 'email', 'email'],
                      ['password', 'Mật khẩu cấp riêng', 'password', 'new-password'],
                    ].map(([key, label, type, autoComplete]) => (
                      <div className="min-w-0" key={key}>
                        <label htmlFor={`student-parent-${key}`} className={labelCls}>{label}</label>
                        <input id={`student-parent-${key}`} required className={inputCls + ' mt-1'} type={type} autoComplete={autoComplete}
                          minLength={type === 'password' ? 12 : undefined} value={parentInfo[key]}
                          aria-describedby={type === 'password' ? 'student-parent-password-hint' : undefined}
                          onChange={(e) => setParentInfo({ ...parentInfo, [key]: e.target.value })} />
                        {type === 'password' && (
                          <span id="student-parent-password-hint" className="mt-1 block text-xs font-normal text-[#64748b]">Tối thiểu 12 ký tự.</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {parentMode && (
                  <div className="space-y-3 border-t border-[#e2e8f0] pt-3">
                    <label className={labelCls}>Quan hệ với học sinh
                      <select className={inputCls + ' mt-1'} value={relationship} onChange={(e) => setRelationship(e.target.value)}>
                        {['Phụ huynh', 'Cha', 'Mẹ', 'Người giám hộ', 'Ông', 'Bà', 'Anh/Chị', 'Khác'].map((item) => <option key={item}>{item}</option>)}
                      </select>
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="flex items-center gap-2 rounded-lg border border-[#e2e8f0] px-3 py-2 text-body-sm text-[#334155]">
                        <input type="checkbox" className="h-4 w-4 shrink-0 accent-[#2563eb]" checked={canView} onChange={(e) => setCanView(e.target.checked)} />
                        Quyền xem hồ sơ
                      </label>
                      <label className="flex items-center gap-2 rounded-lg border border-[#e2e8f0] px-3 py-2 text-body-sm text-[#334155] has-[:disabled]:opacity-60">
                        <input type="checkbox" className="h-4 w-4 shrink-0 accent-[#2563eb]" checked={primary} disabled={parentMode === 'existing' && parentIds.length !== 1}
                          onChange={(e) => setPrimary(e.target.checked)} />
                        Liên hệ chính
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {isCreating && <h3 className="text-body-sm font-semibold text-[#334155] sm:col-span-2">Thông tin liên hệ</h3>}
          <div>
            <label htmlFor="parentName" className="block text-label-sm font-medium text-[#334155] mb-1">Họ tên phụ huynh</label>
            <input id="parentName" name="parentName" type="text" value={form.parentName}
              onChange={handleChange} placeholder="VD: Nguyễn Văn Bình" className={inputCls} />
          </div>
          <div>
            <label htmlFor="parentPhone" className="block text-label-sm font-medium text-[#334155] mb-1">SĐT phụ huynh</label>
            <input id="parentPhone" name="parentPhone" type="tel" value={form.parentPhone}
              onChange={handleChange} placeholder="VD: 0912345678" className={inputCls} />
          </div>
          {/* Thông tin hồ sơ mở rộng (PBI-105) */}
          <div>
            <label htmlFor="studentEmail" className="block text-label-sm font-medium text-[#334155] mb-1">Email học sinh</label>
            <input id="studentEmail" name="email" type="email" value={form.email}
              onChange={handleChange} placeholder="hs@student.hsu.edu.vn" className={inputCls} />
          </div>
          <div>
            <label htmlFor="studentPhone" className="block text-label-sm font-medium text-[#334155] mb-1">SĐT học sinh</label>
            <input id="studentPhone" name="phone" type="tel" value={form.phone}
              onChange={handleChange} placeholder="VD: 0901234567" className={inputCls} />
          </div>
          <div>
            <label htmlFor="citizenId" className="block text-label-sm font-medium text-[#334155] mb-1">Số CCCD / Định danh</label>
            <input id="citizenId" name="citizenId" type="text" value={form.citizenId}
              onChange={handleChange} placeholder="12 chữ số CCCD" className={inputCls} />
          </div>
          <div>
            <label htmlFor="admissionDate" className="block text-label-sm font-medium text-[#334155] mb-1">Ngày nhập học</label>
            <input id="admissionDate" name="admissionDate" type="date" value={form.admissionDate}
              onChange={handleChange} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="studentAddress" className="block text-label-sm font-medium text-[#334155] mb-1">Địa chỉ thường trú</label>
            <input id="studentAddress" name="address" type="text" value={form.address}
              onChange={handleChange} placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành" className={inputCls} />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
          <button type="button" onClick={onClose}
            className="px-4 py-2 rounded-lg text-body-sm font-medium text-[#475569] bg-[#f1f5f9] hover:bg-[#e2e8f0] transition-colors">
            Hủy
          </button>
          <button type="submit" disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-body-sm font-semibold text-white bg-[#2563eb] hover:bg-[#1d4ed8] transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
            {submitting && <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full" aria-hidden="true" />}
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{mode === 'edit' ? 'save' : 'person_add'}</span>
            {submitting ? 'Đang lưu...' : mode === 'edit' ? 'Lưu thay đổi' : 'Thêm học sinh'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Modal xác nhận xóa học sinh.
 */
function DeleteConfirmModal({ isOpen, student, onClose, onConfirm }) {
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  useEffect(() => { if (isOpen) { setDeleting(false); setDeleteError(null); } }, [isOpen]);

  async function handleDelete() {
    setDeleting(true); setDeleteError(null);
    try { await onConfirm(); onClose(); }
    catch (err) { setDeleteError(err.message || 'Xóa thất bại.'); setDeleting(false); }
  }

  if (!student) return null;
  return (
    <Modal isOpen={isOpen} onClose={deleting ? () => {} : onClose} title="Xác nhận xóa học sinh" size="sm">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex-none w-10 h-10 rounded-full bg-[#fef2f2] border border-[#fecaca] flex items-center justify-center" aria-hidden="true">
            <span className="material-symbols-outlined text-[22px] text-[#b91c1c]">warning</span>
          </span>
          <div className="text-body-sm text-[#334155]">
            <p>Xóa học sinh <span className="font-semibold text-[#0f172a]">{student.name}</span>{' '}
              (mã <span className="font-mono font-semibold">{student.id}</span>)?</p>
            <p className="text-label-sm text-[#64748b] mt-1">Hành động không thể hoàn tác. Dữ liệu liên quan có thể chặn xóa.</p>
          </div>
        </div>
        {deleteError && (
          <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-body-sm" role="alert">
            {deleteError}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={deleting}
            className="px-4 py-2 rounded-lg text-body-sm font-medium text-[#475569] bg-[#f1f5f9] hover:bg-[#e2e8f0] transition-colors disabled:opacity-60">Hủy</button>
          <button type="button" onClick={handleDelete} disabled={deleting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-body-sm font-semibold text-white bg-[#dc2626] hover:bg-[#b91c1c] transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
            {deleting && <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full" aria-hidden="true" />}
            {deleting ? 'Đang xóa...' : 'Xóa học sinh'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Modal Import học sinh từ Excel.
 */
function ImportModal({ isOpen, classes, onClose, onImported }) {
  const fileInputRef = useRef(null);
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState(null);

  useEffect(() => {
    if (isOpen) { setRows([]); setFileName(''); setParsing(false); setImporting(false); setImportResult(null); setImportError(null); }
  }, [isOpen]);

  async function handleFileChange(e) {
    const file = e.target.files?.[0]; if (!file) return;
    setParsing(true); setImportError(null); setImportResult(null); setFileName(file.name);
    try {
      const parsed = await parseStudentImportFile(file);
      const seen = new Set();
      const validClassNames = new Set(classes.map(c => c.name));
      const checked = parsed.map(r => {
        const errors = [];
        if (r._error) errors.push(r._error);
        if (r.studentCode && seen.has(r.studentCode)) errors.push('Mã học sinh bị trùng trong file');
        if (r.studentCode) seen.add(r.studentCode);
        if (r.className && validClassNames.size > 0 && !validClassNames.has(r.className))
          errors.push(`Lớp "${r.className}" chưa có trong hệ thống`);
        return { ...r, _errors: errors };
      });
      setRows(checked);
    } catch (err) { setImportError(err.message || 'Không thể đọc file Excel.'); setRows([]); }
    finally { setParsing(false); if (fileInputRef.current) fileInputRef.current.value = ''; }
  }

  const validRows = rows.filter(r => r._errors.length === 0);
  const invalidRows = rows.filter(r => r._errors.length > 0);

  async function handleImport() {
    if (validRows.length === 0) return;
    setImporting(true); setImportError(null);
    try {
      const payload = validRows.map(({ _row, _errors, ...rest }) => ({
        ...rest, status: rest.status === 'NghiHoc' ? 'inactive' : 'active',
      }));
      const result = await importStudents(payload);
      setImportResult(result); setRows([]); setFileName('');
      if (onImported) onImported(result);
    } catch (err) { setImportError(err.message || 'Import thất bại.'); }
    finally { setImporting(false); }
  }

  const inputCls = 'w-full px-3 py-2 text-body-sm text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition';

  return (
    <Modal isOpen={isOpen} onClose={importing ? () => {} : onClose} title="Import học sinh từ Excel" size="lg">
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-4 rounded-lg bg-[#eff4ff] border border-[#bfdbfe]">
          <span className="material-symbols-outlined text-[22px] text-[#2563eb] mt-0.5" aria-hidden="true">info</span>
          <div className="flex-1">
            <p className="text-body-sm text-[#1e40af]">Chưa có file mẫu? Tải file Excel mẫu để điền đúng định dạng.</p>
            <button type="button" onClick={() => downloadStudentImportTemplate()}
              className="mt-2 inline-flex items-center gap-1.5 text-label-sm font-semibold text-[#2563eb] hover:text-[#1d4ed8] underline underline-offset-2">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
              Tải file mẫu (Mau_Import_HocSinh.xlsx)
            </button>
          </div>
        </div>
        <div>
          <label htmlFor="importFile" className="block text-label-sm font-medium text-[#334155] mb-1">Chọn file Excel (.xlsx, .xls)</label>
          <input id="importFile" ref={fileInputRef} type="file" accept=".xlsx,.xls"
            onChange={handleFileChange} disabled={parsing || importing}
            className={`${inputCls} file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-label-sm file:font-semibold file:bg-[#2563eb] file:text-white hover:file:bg-[#1d4ed8] cursor-pointer`} />
          {fileName && <p className="text-label-sm text-[#64748b] mt-1">Đang xử lý: <span className="font-medium text-[#0f172a]">{fileName}</span></p>}
        </div>
        {importError && <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-body-sm" role="alert">{importError}</div>}
        {parsing && (
          <div className="flex items-center gap-2 text-body-sm text-[#64748b]">
            <span className="animate-spin inline-block w-4 h-4 border-2 border-[#cbd5e1] border-t-[#2563eb] rounded-full" aria-hidden="true" />
            Đang đọc và phân tích file...
          </div>
        )}
        {rows.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-body-sm font-semibold text-[#0f172a]">
                Xem trước dữ liệu
                <span className="ml-2 text-label-sm font-normal text-[#15803d]">{validRows.length} dòng hợp lệ</span>
                {invalidRows.length > 0 && <span className="ml-1.5 text-label-sm font-normal text-[#b91c1c]">· {invalidRows.length} dòng lỗi</span>}
              </p>
            </div>
            <div className="overflow-auto max-h-64 border border-[#e2e8f0] rounded-lg">
              <table className="min-w-full text-label-sm">
                <thead className="bg-[#f8fafc] sticky top-0">
                  <tr className="text-left text-[#475569]">
                    <th className="px-3 py-2 font-semibold">Mã HS</th><th className="px-3 py-2 font-semibold">Họ tên</th>
                    <th className="px-3 py-2 font-semibold">Lớp</th><th className="px-3 py-2 font-semibold">Giới tính</th>
                    <th className="px-3 py-2 font-semibold">Trạng thái</th><th className="px-3 py-2 font-semibold">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {rows.map((r, i) => (
                    <tr key={`${r.studentCode}-${i}`} className={r._errors.length > 0 ? 'bg-[#fef2f2]' : ''}>
                      <td className="px-3 py-1.5 font-mono">{r.studentCode || '—'}</td>
                      <td className="px-3 py-1.5">{r.fullName || '—'}</td>
                      <td className="px-3 py-1.5">{r.className || '—'}</td>
                      <td className="px-3 py-1.5">{r.gender || '—'}</td>
                      <td className="px-3 py-1.5">{r.status}</td>
                      <td className="px-3 py-1.5 text-[#b91c1c]">{r._errors.length > 0 ? r._errors.join('; ') : '✓'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {importResult && (
          <div className="p-4 rounded-lg bg-[#f0fdf4] border border-[#bbf7d0] text-[#15803d]" role="status">
            <p className="text-body-sm font-semibold">Import thành công!</p>
            <p className="text-label-sm mt-1">Đã thêm {importResult.inserted ?? validRows.length} học sinh.
              {Array.isArray(importResult.skipped) && importResult.skipped.length > 0 &&
                <> Bỏ qua {importResult.skipped.length} dòng trùng/lỗi.</>}
            </p>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2 border-t border-[#e2e8f0]">
          <button type="button" onClick={onClose} disabled={importing}
            className="px-4 py-2 rounded-lg text-body-sm font-medium text-[#475569] bg-[#f1f5f9] hover:bg-[#e2e8f0] transition-colors disabled:opacity-60">Đóng</button>
          <button type="button" onClick={handleImport} disabled={importing || validRows.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-body-sm font-semibold text-white bg-[#2563eb] hover:bg-[#1d4ed8] transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
            {importing
              ? <><span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full" aria-hidden="true" />Đang import...</>
              : <><span className="material-symbols-outlined text-[16px]" aria-hidden="true">upload</span>Import {validRows.length > 0 ? `${validRows.length} học sinh` : ''}</>}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Modal Kết chuyển / Lên lớp hàng loạt dành cho Ban Giám Hiệu (POST /api/students/promote).
 * @param {Object} props
 * @param {boolean} props.isOpen - Trạng thái mở modal
 * @param {Array<Object>} props.students - Danh sách học sinh đang hiển thị trên trang
 * @param {Array<Object>} props.classes - Danh sách lớp học đích khả dụng
 * @param {Function} props.onClose - Hàm đóng modal
 * @param {Function} props.onPromoted - Callback sau khi kết chuyển thành công
 */
function PromoteModal({ isOpen, students, classes, onClose, onPromoted }) {
  const [selectedCodes, setSelectedCodes] = useState([]);
  const [targetClassName, setTargetClassName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedCodes(students.map(s => s.id));
    setTargetClassName('');
    setErr('');
  }, [isOpen, students]);

  /** Bật/tắt chọn một học sinh */
  function toggleStudent(code) {
    setSelectedCodes(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]
    );
  }

  /** Chọn hoặc bỏ chọn toàn bộ học sinh trên trang hiện tại */
  function toggleAll() {
    if (selectedCodes.length === students.length) setSelectedCodes([]);
    else setSelectedCodes(students.map(s => s.id));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErr('');
    if (selectedCodes.length === 0) {
      setErr('Vui lòng chọn ít nhất 1 học sinh để kết chuyển.');
      return;
    }
    if (!targetClassName.trim()) {
      setErr('Vui lòng chọn hoặc nhập lớp đích.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await promoteStudents({
        studentCodes: selectedCodes,
        targetClassName: targetClassName.trim(),
      });
      onPromoted(res);
      onClose();
    } catch (apiErr) {
      setErr(apiErr.message || 'Kết chuyển lên lớp thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={submitting ? () => {} : onClose} title="Kết chuyển lên lớp hàng loạt" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-body-sm" role="alert">
            {err}
          </div>
        )}
        <div>
          <label htmlFor="promote-target-class" className="block text-label-sm font-semibold text-[#334155] mb-1.5">
            Lớp đích <span className="text-[#dc2626]">*</span>
          </label>
          <select
            id="promote-target-class"
            value={targetClassName}
            onChange={(e) => setTargetClassName(e.target.value)}
            className="w-full px-3 py-2 text-body-sm border border-[#e2e8f0] rounded-lg bg-white focus:outline-none focus:border-[#2563eb]"
          >
            <option value="">-- Chọn lớp đích --</option>
            {classes.map((c) => {
              const name = typeof c === 'string' ? c : (c.className || c.class_name || c.name || c.id);
              return <option key={name} value={name}>{name}</option>;
            })}
          </select>
        </div>

        <div className="border border-[#e2e8f0] rounded-lg overflow-hidden">
          <div className="px-3 py-2 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-label-sm font-medium text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={students.length > 0 && selectedCodes.length === students.length}
                onChange={toggleAll}
              />
              Chọn tất cả ({selectedCodes.length}/{students.length} học sinh)
            </label>
          </div>
          <div className="max-h-60 overflow-y-auto divide-y divide-[#f1f5f9]">
            {students.map((st) => (
              <label key={st.id} className="flex items-center justify-between px-3 py-2 hover:bg-[#f8fafc] cursor-pointer text-body-sm">
                <span className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedCodes.includes(st.id)}
                    onChange={() => toggleStudent(st.id)}
                  />
                  <span className="font-mono text-[#2563eb] font-semibold">{st.id}</span>
                  <span className="text-[#0f172a]">{st.name}</span>
                </span>
                <span className="text-label-sm text-[#64748b]">{st.className || '—'}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
          <button type="button" onClick={onClose} disabled={submitting}
            className="px-4 py-2 rounded-lg text-label-sm font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f1f5f9] disabled:opacity-50">
            Hủy
          </button>
          <button type="submit" disabled={submitting || selectedCodes.length === 0 || !targetClassName}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-label-sm font-semibold text-white bg-[#15803d] hover:bg-[#166534] disabled:opacity-50">
            <span className="material-symbols-outlined text-[17px]">upgrade</span>
            {submitting ? 'Đang kết chuyển...' : `Kết chuyển (${selectedCodes.length})`}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function StudentListPage() {
  const auth = useAuth();
  const role = auth?.role;
  const isGVCN = role === 'GVCN';

  // ── View & Filter state ───────────────────────────────────────────────────
  const [viewMode,        setViewMode]        = useState('card');
  const [searchInput,     setSearchInput]     = useState('');   // giá trị ô input (tức thời)
  const [searchDebounced, setSearchDebounced] = useState('');   // giá trị sau debounce → dùng để fetch
  const [selectedClass,   setSelectedClass]   = useState('');
  const [selectedStatus,  setSelectedStatus]  = useState('');

  // ── Pagination state ──────────────────────────────────────────────────────
  const [page,       setPage]       = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total,      setTotal]      = useState(0);
  const limit = DEFAULT_LIMIT;

  // ── Data & Smooth Transition state ────────────────────────────────────────
  const [students,        setStudents]        = useState([]);
  const [classes,         setClasses]         = useState([]);
  const [initialLoading,  setInitialLoading]  = useState(true);
  const [showSoftLoading, setShowSoftLoading] = useState(false);
  const [exporting,       setExporting]       = useState(false);
  const [error,           setError]           = useState(null);
  const [restrictedClassName, setRestrictedClassName] = useState(null);

  // Tham chiếu chống đua request, trì hoãn hiệu ứng làm mờ 180ms và cuộn mượt lên đầu danh sách khi chuyển trang
  const hasLoadedOnceRef    = useRef(false);
  const requestSeqRef       = useRef(0);
  const softLoadingTimerRef = useRef(null);
  const listSectionRef      = useRef(null);

  // ── Modal state ───────────────────────────────────────────────────────────
  const [formModal,    setFormModal]    = useState({ open: false, mode: 'create', student: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [importOpen,   setImportOpen]   = useState(false);
  const [promoteOpen,  setPromoteOpen]  = useState(false);
  const [trashOpen,    setTrashOpen]    = useState(false);
  const [trashItems,   setTrashItems]   = useState([]);
  const [trashLoading, setTrashLoading] = useState(false);
  const [restoringId,  setRestoringId]  = useState(null);

  /** Mở modal Thùng rác và tải danh sách học sinh đã xóa mềm (PBI-106) */
  const openTrashModal = async () => {
    setTrashOpen(true);
    setTrashLoading(true);
    try {
      const deleted = await fetchDeletedStudents();
      setTrashItems(deleted);
    } catch (err) {
      showToast(err.message || 'Không tải được thùng rác học sinh', 'error');
    } finally {
      setTrashLoading(false);
    }
  };

  /** Khôi phục học sinh từ Thùng rác (POST /api/students/:id/restore) (PBI-106) */
  const handleRestoreStudent = async (item) => {
    const targetId = item.id ?? item.student_code ?? item.studentCode;
    setRestoringId(targetId);
    try {
      await restoreDeletedStudent(targetId);
      setTrashItems((prev) => prev.filter((s) => (s.id ?? s.student_code) !== targetId));
      await fetchPage();
      showToast(`Đã khôi phục học sinh ${item.full_name || item.name || targetId}`);
    } catch (err) {
      showToast(err.message || 'Khôi phục học sinh thất bại', 'error');
    } finally {
      setRestoringId(null);
    }
  };
  const [gpaLoadingMap, setGpaLoadingMap] = useState({});
  const [toast,        setToast]        = useState(null);

  // ── Debounce search ───────────────────────────────────────────────────────
  /**
   * Delay cập nhật searchDebounced 400ms sau khi người dùng ngừng gõ.
   * Chỉ kích hoạt khi từ khóa thực sự thay đổi, gộp setSearchDebounced + setPage(1) tránh gọi API kép.
   */
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === searchDebounced) return undefined;

    const timer = setTimeout(() => {
      setSearchDebounced(trimmed);
      setPage(1);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, searchDebounced]);

  // Dọn bộ đếm softLoadingTimer khi unmount
  useEffect(() => {
    return () => clearTimeout(softLoadingTimerRef.current);
  }, []);

  // ── Load danh sách lớp một lần khi mount ─────────────────────────────────
  useEffect(() => {
    fetchClasses()
      .then(raw => {
        if (!raw) return;
        const list = Array.isArray(raw) ? raw : [];
        setClasses(list.map(c => ({
          id:   c.class_name || c.className || String(c.id),
          name: c.class_name || c.className || String(c.id),
        })));
      })
      .catch(() => {});
  }, []);

  /**
   * Chuẩn hóa bản ghi học sinh từ Backend (snake_case → camelCase) cho UI & Xuất Excel.
   * @param {Object} s - Bản ghi học sinh từ API
   * @returns {Object}
   */
  const normalizeStudentRow = useCallback((s) => ({
    id:           s.student_code  || s.studentCode  || String(s.id),
    name:         s.full_name     || s.fullName     || '',
    className:    s.class_name    || s.className    || '',
    gender:       s.gender        || '',
    dob:          s.dob           || '',
    parentName:   s.parent_name   || s.parentName   || '',
    parentPhone:  s.parent_phone  || s.parentPhone  || '',
    email:        s.email         || '',
    phone:        s.phone         || '',
    address:      s.address       || '',
    citizenId:    s.citizen_id    || s.citizenId    || '',
    admissionDate: s.admission_date || s.admissionDate || '',
    gpa:          s.gpa           != null ? parseFloat(s.gpa) : null,
    academicRank: s.academic_rank || s.academicRank || '',
    conductRank:  s.conduct_rank  || s.conductRank  || '',
    avatar:       s.avatar        || null,
    version:      s.version       != null ? Number(s.version) : undefined,
    status:       String(s.status || 'ACTIVE').toLowerCase() === 'active' ? 'active' : 'inactive',
  }), []);

  // ── Fetch học sinh khi page / filter / search thay đổi ───────────────────
  /**
   * Hàm fetch chính: gọi API phân trang server-side theo cơ chế Keep Previous Data
   * (giữ nguyên danh sách hiện tại không bật Skeleton khi tìm kiếm/chuyển trang nhằm chống chớp giao diện).
   */
  const fetchPage = useCallback(async () => {
    const reqId = ++requestSeqRef.current;

    if (!hasLoadedOnceRef.current) {
      setInitialLoading(true);
    } else {
      clearTimeout(softLoadingTimerRef.current);
      softLoadingTimerRef.current = setTimeout(() => {
        if (reqId === requestSeqRef.current) {
          setShowSoftLoading(true);
        }
      }, 180);
    }
    setError(null);

    try {
      const result = await fetchStudentsPaginated({
        page,
        limit,
        search:    searchDebounced,
        className: selectedClass,
        status:    selectedStatus,
      });

      if (reqId !== requestSeqRef.current) return;

      const normalized = (result.data || []).map(normalizeStudentRow);

      setStudents(normalized);
      setTotal(result.total ?? 0);
      setTotalPages(result.totalPages ?? 1);
      hasLoadedOnceRef.current = true;

      // Chỉ khóa cố định lớp chủ nhiệm khi người đăng nhập thực sự mang vai trò GVCN (không khóa nhầm BGH)
      if (isGVCN && !restrictedClassName && !searchDebounced && !selectedClass && !selectedStatus) {
        const gvcnCls = auth?.className || auth?.user?.className || normalized[0]?.className || null;
        if (gvcnCls) {
          setRestrictedClassName(gvcnCls);
          setSelectedClass(gvcnCls);
        }
      }
    } catch (err) {
      if (reqId !== requestSeqRef.current) return;
      setError(err.message || 'Không thể tải danh sách học sinh.');
    } finally {
      if (reqId === requestSeqRef.current) {
        clearTimeout(softLoadingTimerRef.current);
        setInitialLoading(false);
        setShowSoftLoading(false);
      }
    }
  }, [page, limit, searchDebounced, selectedClass, selectedStatus, isGVCN, auth, restrictedClassName, normalizeStudentRow]);

  useEffect(() => { fetchPage(); }, [fetchPage]);

  // ── Toast helper ──────────────────────────────────────────────────────────
  function showToast(message, type = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  // ── CRUD handlers ─────────────────────────────────────────────────────────
  async function handleFormSubmit(payload) {
    if (formModal.mode === 'edit') {
      await updateStudent(formModal.student.id, payload);
      showToast(`Đã cập nhật học sinh ${payload.fullName}`);
    } else {
      await createStudent(payload);
      showToast(`Đã thêm học sinh ${payload.fullName}`);
    }
    await fetchPage(); // Reload trang hiện tại
  }

  async function handleDeleteConfirm() {
    await deleteStudent(deleteTarget.id);
    const name = deleteTarget.name;
    setDeleteTarget(null);
    // Nếu xóa học sinh cuối trang → lùi về trang trước
    if (students.length === 1 && page > 1) setPage(p => p - 1);
    else await fetchPage();
    showToast(`Đã xóa học sinh ${name}`);
  }

  /**
   * Xuất toàn bộ học sinh khớp bộ lọc hiện tại ra file Excel (gọi limit = 0 để không bị cắt ở 20 dòng trang đầu).
   */
  async function handleExportExcel() {
    setExporting(true);
    try {
      const fullRes = await fetchStudentsPaginated({
        page: 1,
        limit: 0,
        search: searchDebounced,
        className: selectedClass,
        status: selectedStatus,
      });
      const allNormalized = (fullRes.data || []).map(normalizeStudentRow);
      exportStudentsToExcel(allNormalized, { className: selectedClass });
    } catch (err) {
      showToast(err.message || 'Không thể xuất danh sách Excel.', 'error');
    } finally {
      setExporting(false);
    }
  }

  /**
   * Chuyển trang và tự động cuộn mượt khung nội dung lên đầu danh sách học sinh.
   * @param {number} newPage
   */
  function handlePageChange(newPage) {
    if (newPage === page || newPage < 1 || newPage > totalPages) return;
    setPage(newPage);
    if (listSectionRef.current) {
      listSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /**
   * Tính lại GPA và xếp loại học lực cho một học sinh qua POST /api/students/:id/calculate-gpa.
   * Cập nhật ngay trên state students để UI phản ánh tức thì.
   * @param {Object} student - Học sinh cần tính lại GPA
   */
  async function handleRecalcGPA(student) {
    setGpaLoadingMap(prev => ({ ...prev, [student.id]: true }));
    try {
      const res = await recalculateStudentGPA(student.id);
      const nextGpa = res?.gpa ?? res?.data?.gpa;
      const nextRank = res?.academicRank ?? res?.academic_rank ?? res?.data?.academicRank;
      setStudents(prev => prev.map(s =>
        s.id === student.id
          ? {
              ...s,
              gpa: nextGpa ?? s.gpa,
              academicRank: nextRank ?? s.academicRank,
            }
          : s
      ));
      showToast(`Đã tính lại GPA cho ${student.name}${nextGpa != null ? `: ${Number(nextGpa).toFixed(1)}` : ''}`);
    } catch (err) {
      showToast(err.message || 'Tính lại GPA thất bại', 'error');
    } finally {
      setGpaLoadingMap(prev => {
        const next = { ...prev };
        delete next[student.id];
        return next;
      });
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5">

      {/* ── Page header ── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0f172a]">Danh sách học sinh</h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">Quản lý hồ sơ và thông tin học sinh toàn trường</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {role === ROLES.BGH && (
            <>
              {/* Liên kết nhanh sang trang Cài đặt Hệ thống nơi chứa CRUD Lớp học & Môn học */}
              <Link
                to={ROUTES.BGH_SETTINGS}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-label-sm font-semibold text-[#334155] bg-white border border-[#cbd5e1] hover:bg-[#f8fafc] transition-colors shadow-sm"
              >
                <span className="material-symbols-outlined text-[18px] text-[#004ac6]" aria-hidden="true">class</span>
                Quản lý Lớp &amp; Môn
              </Link>
              <button type="button"
                onClick={() => setPromoteOpen(true)}
                disabled={initialLoading || students.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-label-sm font-semibold text-white bg-[#15803d] hover:bg-[#166534] transition-colors shadow-sm disabled:opacity-50">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">upgrade</span>Kết chuyển lên lớp
              </button>
              <button type="button"
                onClick={openTrashModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-label-sm font-semibold text-[#92400e] bg-[#fef3c7] border border-[#fcd34d] hover:bg-[#fde68a] transition-colors shadow-sm">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">restore_from_trash</span>Thùng rác
              </button>
            </>
          )}
          <button type="button"
            onClick={() => setFormModal({ open: true, mode: 'create', student: null })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-label-sm font-semibold text-white bg-[#2563eb] hover:bg-[#1d4ed8] transition-colors shadow-sm">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>Thêm học sinh
          </button>
          <button type="button" onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-label-sm font-semibold text-[#15803d] bg-[#f0fdf4] border border-[#bbf7d0] hover:bg-[#dcfce7] transition-colors">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">upload</span>Import Excel
          </button>
          <button type="button" onClick={handleExportExcel} disabled={initialLoading || exporting || total === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-label-sm font-semibold text-[#0369a1] bg-[#f0f9ff] border border-[#bae6fd] hover:bg-[#e0f2fe] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
            {exporting ? 'Đang xuất...' : 'Xuất Excel'}
          </button>
          {/* View mode toggle */}
          <div className="flex items-center bg-[#f1f5f9] rounded-lg p-0.5 gap-0.5" role="group" aria-label="Chế độ xem">
            <button type="button" onClick={() => setViewMode('card')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-label-sm font-medium transition-colors ${viewMode === 'card' ? 'bg-white text-[#0f172a] shadow-sm' : 'text-[#64748b] hover:text-[#334155]'}`}
              aria-pressed={viewMode === 'card'}>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">view_list</span>Danh sách
            </button>
            <button type="button" onClick={() => setViewMode('photo')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-label-sm font-medium transition-colors ${viewMode === 'photo' ? 'bg-white text-[#0f172a] shadow-sm' : 'text-[#64748b] hover:text-[#334155]'}`}
              aria-pressed={viewMode === 'photo'}>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">grid_view</span>Ảnh thẻ
            </button>
          </div>
        </div>
      </div>

      {/* ── Toast ── */}
      {toast && (
        <div className={`flex items-center gap-2 p-3 rounded-lg border text-body-sm ${
          toast.type === 'error' ? 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]' : 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]'
        }`} role="status">
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {toast.type === 'error' ? 'error' : 'check_circle'}
          </span>
          {toast.message}
        </div>
      )}

      {/* ── Error banner ── */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
          <span className="material-symbols-outlined text-[20px]">error</span>
          <p className="text-body-sm font-medium flex-1">{error}</p>
          <button className="text-label-sm underline hover:no-underline" onClick={fetchPage}>Thử lại</button>
        </div>
      )}

      {/* ── Filter toolbar ── */}
      <div ref={listSectionRef} className="bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 px-4 py-3 scroll-mt-4">
        <div className="flex flex-wrap items-center gap-3">

          {/* Search — debounce 400ms, không reload tức thì */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-[#94a3b8]" aria-hidden="true">search</span>
            <input type="search" value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder="Tìm tên hoặc mã học sinh..."
              className="w-full pl-9 pr-8 py-2 text-body-sm text-[#0f172a] placeholder-[#94a3b8] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition"
              aria-label="Tìm kiếm học sinh" />
            {searchInput && (
              <button type="button" onClick={() => { setSearchInput(''); setSearchDebounced(''); setPage(1); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94a3b8] hover:text-[#475569] transition-colors"
                aria-label="Xóa tìm kiếm">
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            )}
          </div>

          {/* Class dropdown */}
          <div className="relative">
            <select value={selectedClass}
              onChange={e => { setSelectedClass(e.target.value); setPage(1); }}
              disabled={initialLoading || !!restrictedClassName}
              className="appearance-none pl-3 pr-8 py-2 text-body-sm text-[#334155] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Lọc theo lớp">
              <option value="">Tất cả lớp</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 material-symbols-outlined text-[16px] text-[#94a3b8]" aria-hidden="true">expand_more</span>
          </div>
          {restrictedClassName && (
            <span className="inline-flex items-center gap-1 text-label-sm text-[#7c3aed] bg-[#f5f3ff] border border-[#ddd6fe] px-2.5 py-1 rounded-lg">
              <span className="material-symbols-outlined text-[14px]">lock</span>
              Chỉ xem lớp {restrictedClassName}
            </span>
          )}

          {/* Status chips */}
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Lọc theo trạng thái">
            {STATUS_OPTIONS.map(opt => (
              <button key={opt.value} type="button"
                onClick={() => { setSelectedStatus(opt.value); setPage(1); }}
                className={`px-3 py-1 rounded-full text-label-sm font-medium border transition-colors ${
                  selectedStatus === opt.value
                    ? 'bg-[#2563eb] text-white border-[#2563eb]'
                    : 'bg-white text-[#475569] border-[#e2e8f0] hover:border-[#cbd5e1] hover:text-[#0f172a]'
                }`}
                aria-pressed={selectedStatus === opt.value}>{opt.label}
              </button>
            ))}
          </div>

          {/* Result count */}
          <span className="ml-auto text-label-sm text-[#94a3b8] whitespace-nowrap">
            {initialLoading ? 'Đang tải...' : `${total} học sinh`}
          </span>
        </div>
      </div>

      {/* ── Content area ── */}
      {initialLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : students.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-[#94a3b8]">
          <span className="material-symbols-outlined text-[48px] mb-3" aria-hidden="true">person_search</span>
          <p className="text-body-md font-medium text-[#475569]">Không tìm thấy học sinh nào</p>
          <p className="text-body-sm mt-1">Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm</p>
          <button type="button"
            onClick={() => { setSearchInput(''); setSearchDebounced(''); setSelectedClass(restrictedClassName || ''); setSelectedStatus(''); setPage(1); }}
            className="mt-4 inline-flex items-center gap-1.5 text-label-sm font-medium text-[#2563eb] hover:text-[#1d4ed8] transition-colors">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">refresh</span>Xóa bộ lọc
          </button>
        </div>
      ) : viewMode === 'card' ? (
        <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 transition-opacity duration-200 ${showSoftLoading ? 'opacity-60' : 'opacity-100'}`}>
          {students.map((student, idx) => (
            <StudentCard key={student.id} student={student} idx={idx}
              onEdit={s => setFormModal({ open: true, mode: 'edit', student: s })}
              onDelete={s => setDeleteTarget(s)}
              onRecalcGPA={handleRecalcGPA}
              isRecalcing={!!gpaLoadingMap[student.id]} />
          ))}
        </div>
      ) : (
        <div className={`bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 p-4 transition-opacity duration-200 ${showSoftLoading ? 'opacity-60' : 'opacity-100'}`}>
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3 justify-items-center">
            {students.map((student, idx) => (
              <PhotoFrameCard key={student.id} student={student} idx={idx}
                onEdit={s => setFormModal({ open: true, mode: 'edit', student: s })}
                onDelete={s => setDeleteTarget(s)} />
            ))}
          </div>
        </div>
      )}

      {/* ── Pagination ── */}
      {!initialLoading && students.length > 0 && (
        <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 px-4 py-3">
          <Pagination page={page} totalPages={totalPages} total={total} limit={limit}
            onPageChange={handlePageChange} />
        </div>
      )}

      {/* ── Modals ── */}
      <StudentFormModal
        isOpen={formModal.open} mode={formModal.mode} student={formModal.student} classes={classes}
        onClose={() => setFormModal({ open: false, mode: 'create', student: null })}
        onSubmit={handleFormSubmit} />

      <DeleteConfirmModal
        isOpen={!!deleteTarget} student={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm} />

      <ImportModal
        isOpen={importOpen} classes={classes}
        onClose={() => setImportOpen(false)}
        onImported={async () => { await fetchPage(); showToast('Import học sinh thành công'); }} />

      <PromoteModal
        isOpen={promoteOpen} students={students} classes={classes}
        onClose={() => setPromoteOpen(false)}
        onPromoted={async (res) => {
          await fetchPage();
          showToast(res?.message || 'Kết chuyển lên lớp thành công');
        }} />

      {/* ── Modal Thùng rác Khôi phục Học sinh (PBI-106) ── */}
      <Modal
        isOpen={trashOpen}
        onClose={() => setTrashOpen(false)}
        title="Thùng rác — Học sinh đã xóa mềm"
        size="lg"
      >
        <div className="space-y-3">
          <p className="text-body-sm text-[#64748b]">
            Các học sinh đã xóa mềm vẫn được bảo toàn lịch sử học bạ và có thể khôi phục bất kỳ lúc nào.
          </p>
          {trashLoading ? (
            <p className="text-body-sm text-[#64748b] py-6 text-center">Đang tải danh sách thùng rác...</p>
          ) : trashItems.length === 0 ? (
            <p className="text-body-sm text-[#64748b] py-6 text-center">Thùng rác hiện đang trống.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-[#e2e8f0] border border-[#e2e8f0] rounded-lg">
              {trashItems.map((item) => {
                const key = item.id ?? item.student_code ?? item.studentCode;
                return (
                  <div key={key} className="flex items-center justify-between gap-3 px-4 py-3 bg-white">
                    <div className="min-w-0">
                      <p className="text-body-sm font-semibold text-[#0f172a] truncate">
                        {item.full_name || item.name} <span className="text-[#64748b] font-normal">({item.student_code || item.studentCode})</span>
                      </p>
                      <p className="text-label-sm text-[#64748b]">
                        Lớp: {item.class_name || item.className || '—'} · Xóa lúc: {item.deleted_at ? new Date(item.deleted_at).toLocaleString('vi-VN') : '—'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreStudent(item)}
                      disabled={restoringId === key}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#eff6ff] border border-[#bfdbfe] text-[#1d4ed8] text-label-sm font-semibold hover:bg-[#dbeafe] disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[15px]">restore</span>
                      {restoringId === key ? 'Đang khôi phục...' : 'Khôi phục'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

/** Tầng giao diện React. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * SystemSettingsPage — Cài đặt hệ thống & phân quyền
 *
 * Chức năng:
 *   - Tab "Quản lý người dùng": DataTable + thêm/sửa (Modal) + vô hiệu hóa
 *   - Tab "Phân quyền chi tiết": Permission matrix (read-only checkboxes)
 *
 * Dữ liệu: GET /api/users — không dùng mockData.
 * Requirements: 18.1, 18.2, 18.3, 18.4, 18.5
 */

import ListPager, { PAGE_SIZE } from '../../components/shared/ListPager.jsx';
import { useState, useEffect, useCallback } from 'react';
import Modal from '../../components/shared/Modal.jsx';
import DataTable from '../../components/shared/DataTable.jsx';
import StatusBadge from '../../components/shared/StatusBadge.jsx';
import ClassesSubjectsTab from '../../components/ClassesSubjectsTab.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import AcademicTermsTab from '../../components/AcademicTermsTab.jsx';
import {
  fetchUsers,
  createUser,
  updateUser,
  deactivateUser,
  deleteUser,
  resetUserPasswordByAdmin,
  fetchPermissions,
  savePermissions,
  fetchClasses,
  fetchSubjects,
  fetchStudentsPaginated,
  assignHomeroomClass,
  removeHomeroomClass,
  createClass,
  createSubject,
  fetchParentStudents,
  createParentStudentLink,
  deleteParentStudentLink,
  fetchTeachingAssignments,
  createTeachingAssignment,
  deleteTeachingAssignment,
} from '../../api/stubs.js';

// ─── Constants ────────────────────────────────────────────────────────────────

const ROLE_OPTIONS = [
  { value: 'GV',   label: 'Giáo viên (GV)' },
  { value: 'GVCN', label: 'GV Chủ nhiệm (GVCN)' },
  { value: 'BGH',  label: 'Ban Giám Hiệu (BGH)' },
  { value: 'PH',   label: 'Phụ huynh (PH)' },
  { value: 'HS',   label: 'Học sinh (HS)' },
];

const ROLE_BADGE_STYLES = {
  GV:   'bg-[#eff4ff] text-[#2563eb]',
  GVCN: 'bg-[#f5f3ff] text-[#7c3aed]',
  BGH:  'bg-[#fff7ed] text-[#c2410c]',
  PH:   'bg-[#f0fdf4] text-[#15803d]',
  HS:   'bg-[#f1f5f9] text-[#334155]',
};

const EMPTY_FORM = {
  name:      '',
  username:  '',
  password:  '',
  email:     '',
  role:      'GV',
  isActive:  true,
  className: '',
  studentCode: '',
};

// ─── Permission matrix (static — quy tắc nghiệp vụ, không cần DB) ───────────

const MODULES = [
  { id: 'gradebook',  label: 'Sổ điểm' },
  { id: 'attendance', label: 'Điểm danh' },
  { id: 'schedule',   label: 'Thời khóa biểu' },
  { id: 'reports',    label: 'Báo cáo' },
  { id: 'settings',   label: 'Cài đặt' },
];

// Quyền mặc định — BGH có thể chỉnh sửa trực tiếp trên UI
const DEFAULT_PERMISSIONS = {
  gradebook:  { GV: true,  GVCN: true,  BGH: true,  PH: false, HS: false },
  attendance: { GV: true,  GVCN: true,  BGH: true,  PH: false, HS: false },
  schedule:   { GV: true,  GVCN: true,  BGH: true,  PH: true,  HS: true  },
  reports:    { GV: false, GVCN: false, BGH: true,  PH: false, HS: false },
  settings:   { GV: false, GVCN: false, BGH: true,  PH: false, HS: false },
};

const ROLES_COLS = ['GV', 'GVCN', 'BGH', 'PH', 'HS'];

// BGH luôn có quyền settings — không cho phép bỏ tick
const LOCKED_ON = { settings: ['BGH'] };

// ─── Sub-components ───────────────────────────────────────────────────────────

function RoleBadge({ role }) {
  const cls = ROLE_BADGE_STYLES[role] ?? 'bg-[#f1f5f9] text-[#334155]';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm font-medium ${cls}`}
      style={{ height: '22px' }}>
      {role}
    </span>
  );
}

function SkeletonRow({ cols = 6 }) {
  return (
    <tr>
      {[...Array(cols)].map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="animate-pulse h-4 bg-[#e2e8f0] rounded" />
        </td>
      ))}
    </tr>
  );
}

// ─── Users tab ────────────────────────────────────────────────────────────────

/**
 * Hiển thị một trang tài khoản với các thao tác quản trị được truyền từ màn hình cài đặt.
 * @param {Object} props - Danh sách tài khoản, trạng thái tải và các hàm xử lý thêm, sửa, vô hiệu hóa, xóa.
 * @returns {JSX.Element} Bảng tài khoản có phân trang.
 */
function UsersTab({ accounts, loading, onAdd, onEdit, onDeactivate, onDelete, onResetPassword }) {
  // Giới hạn trang khi tài khoản cuối trang bị xóa.
  const [requestedPage, setPage] = useState(1);
  const page = Math.min(requestedPage, Math.ceil(accounts.length / PAGE_SIZE) || 1);
  const columns = [
    {
      key: 'name',
      header: 'Họ tên',
      render: (v, row) => (
        <div className="flex items-center gap-2.5">
          <div className="flex-none w-8 h-8 rounded-full bg-[#eff4ff] flex items-center justify-center">
            <span className="material-symbols-outlined text-[18px] text-[#2563eb]" aria-hidden="true">person</span>
          </div>
          <div className="min-w-0">
            <p className="text-body-sm font-medium text-[#0f172a] truncate">{v}</p>
            <p className="text-label-sm text-[#94a3b8]">#{row.id}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'username',
      header: 'Username',
      render: (v) => (
        <code className="text-body-sm text-[#334155] bg-[#f1f5f9] px-1.5 py-0.5 rounded font-mono">{v}</code>
      ),
    },
    {
      key: 'email',
      header: 'Email',
      render: (v) => <span className="text-body-sm text-[#64748b]">{v || '—'}</span>,
    },
    {
      key: 'role',
      header: 'Vai trò',
      render: (v) => <RoleBadge role={v} />,
    },
    {
      key: 'isActive',
      header: 'Trạng thái',
      className: 'text-center',
      cellClassName: 'text-center',
      render: (v) => (
        <StatusBadge status={v ? 'active' : 'inactive'} label={v ? 'Hoạt động' : 'Vô hiệu'} />
      ),
    },
    {
      key: '_security',
      header: 'Bảo mật',
      className: 'text-center',
      cellClassName: 'text-center',
      render: (_v, row) => (
        <button
          type="button"
          onClick={() => onResetPassword(row)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#bfdbfe] text-[#1d4ed8] bg-[#eff6ff] text-label-sm font-medium hover:bg-[#dbeafe] transition-colors"
          title="Đặt lại mật khẩu tài khoản này"
        >
          <span className="material-symbols-outlined text-[14px]">lock_reset</span>
          Đặt lại MK
        </button>
      ),
    },
    {
      key: '_actions',
      header: 'Hành động',
      className: 'text-right',
      cellClassName: 'text-right',
      render: (_v, row) => (
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={() => onEdit(row)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#e2e8f0] text-[#475569] text-label-sm font-medium hover:bg-[#f8fafc] transition-colors">
            <span className="material-symbols-outlined text-[14px]">edit</span>
            Sửa
          </button>
          {row.isActive && (
            <button type="button" onClick={() => onDeactivate(row)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#fca5a5] text-[#b91c1c] text-label-sm font-medium hover:bg-[#fef2f2] transition-colors">
              <span className="material-symbols-outlined text-[14px]">block</span>
              Vô hiệu hóa
            </button>
          )}
          {!row.isActive && (
            <button type="button" onClick={() => onDelete(row)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#fca5a5] text-[#b91c1c] text-label-sm font-medium hover:bg-[#fef2f2] transition-colors">
              <span className="material-symbols-outlined text-[14px]">delete</span>
              Xóa
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-body-sm text-[#64748b]">
          {loading ? 'Đang tải...' : `${accounts.length} tài khoản`}
        </span>
        <button type="button" onClick={onAdd}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-body-sm font-semibold shadow-elevation-1 transition-all">
          <span className="material-symbols-outlined text-[18px]">person_add</span>
          Thêm người dùng
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
          <table className="w-full border-collapse">
            <tbody>
              <SkeletonRow cols={6} />
              <SkeletonRow cols={6} />
              <SkeletonRow cols={6} />
            </tbody>
          </table>
        </div>
      ) : (
        <><DataTable columns={columns} data={accounts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)} emptyMessage="Không có tài khoản nào" />
          <ListPager page={page} total={accounts.length} onChange={setPage} /></>
      )}
    </div>
  );
}

// ─── Permissions tab ──────────────────────────────────────────────────────────

function PermissionsTab({ currentPermissions, onPermissionsSaved }) {
  const [matrix, setMatrix] = useState(() => {
    // Khởi tạo từ permissions hiện tại của context (đã load từ server)
    if (currentPermissions && typeof currentPermissions === 'object') {
      return Object.fromEntries(
        Object.entries(DEFAULT_PERMISSIONS).map(([mod, defaultRoles]) => [
          mod,
          { ...defaultRoles, ...(currentPermissions[mod] ?? {}) },
        ])
      );
    }
    return Object.fromEntries(
      Object.entries(DEFAULT_PERMISSIONS).map(([mod, roles]) => [mod, { ...roles }])
    );
  });
  const [saved, setSaved]       = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving]   = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);

  // Load permissions từ API khi mount
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    fetchPermissions()
      .then((data) => {
        if (!cancelled && data && typeof data === 'object') {
          setMatrix(
            Object.fromEntries(
              Object.entries(DEFAULT_PERMISSIONS).map(([mod, defaultRoles]) => [
                mod,
                { ...defaultRoles, ...(data[mod] ?? {}) },
              ])
            )
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('Không thể tải phân quyền từ server, dùng giá trị mặc định.');
        }
      })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const toggle = (moduleId, role) => {
    if (LOCKED_ON[moduleId]?.includes(role)) return;
    setSaved(false);
    setSaveError(null);
    setMatrix((prev) => ({
      ...prev,
      [moduleId]: { ...prev[moduleId], [role]: !prev[moduleId][role] },
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await savePermissions(matrix);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      // Thông báo lên parent để cập nhật AuthContext
      onPermissionsSaved?.(matrix);
    } catch (err) {
      setSaveError(err.message || 'Lưu phân quyền thất bại');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setMatrix(
      Object.fromEntries(
        Object.entries(DEFAULT_PERMISSIONS).map(([mod, roles]) => [mod, { ...roles }])
      )
    );
    setSaved(false);
    setSaveError(null);
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 px-5 py-10 text-center text-body-md text-[#64748b]">
        <span className="material-symbols-outlined text-[32px] animate-spin block mx-auto mb-2 text-[#004ac6]">progress_activity</span>
        Đang tải phân quyền...
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
      <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center gap-2">
        <span className="material-symbols-outlined text-[20px] text-[#7c3aed]" aria-hidden="true">admin_panel_settings</span>
        <h2 className="text-headline-sm font-semibold text-[#0f172a]">Ma trận phân quyền</h2>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={handleReset}
            className="px-3 py-1.5 text-label-sm rounded-lg border border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc] transition-colors">
            Đặt lại
          </button>
          <button type="button" onClick={handleSave} disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-label-sm rounded-lg bg-[#004ac6] hover:bg-[#003ea8] disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium transition-colors">
            {isSaving ? (
              <><span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>Đang lưu...</>
            ) : (
              <><span className="material-symbols-outlined text-[14px]">save</span>Lưu thay đổi</>
            )}
          </button>
        </div>
      </div>

      {loadError && (
        <div className="mx-5 mt-4 flex items-center gap-2 px-3 py-2 bg-[#fff7ed] rounded-lg border border-[#fdba74] text-body-sm text-[#c2410c]">
          <span className="material-symbols-outlined text-[16px]">warning</span>
          {loadError}
        </div>
      )}
      {saved && (
        <div className="mx-5 mt-4 flex items-center gap-2 px-3 py-2 bg-[#f0fdf4] rounded-lg border border-[#86efac] text-body-sm text-[#15803d]">
          <span className="material-symbols-outlined text-[16px]">check_circle</span>
          Đã lưu phân quyền thành công
        </div>
      )}
      {saveError && (
        <div className="mx-5 mt-4 flex items-center gap-2 px-3 py-2 bg-[#fef2f2] rounded-lg border border-[#fecaca] text-body-sm text-[#b91c1c]">
          <span className="material-symbols-outlined text-[16px]">error</span>
          {saveError}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-data-table">
          <thead>
            <tr className="bg-[#f8fafc] border-b border-[#cbd5e1]" style={{height: '44px'}}>
              <th className="px-4 py-3 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider min-w-[160px]">Module</th>
              {ROLES_COLS.map((role) => (
                <th key={role} className="px-4 py-3 text-center text-label-sm font-medium uppercase tracking-wider">
                  <RoleBadge role={role} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((mod, idx) => (
              <tr key={mod.id}
                className={`border-b border-[#f1f5f9] ${idx % 2 === 0 ? '' : 'bg-[#fafafa]'}`}
                style={{height: '48px'}}>
                <td className="px-4 py-3 text-[#1e293b] font-medium whitespace-nowrap">{mod.label}</td>
                {ROLES_COLS.map((role) => {
                  const hasAccess = matrix[mod.id]?.[role] ?? false;
                  const isLocked  = LOCKED_ON[mod.id]?.includes(role) ?? false;
                  return (
                    <td key={role} className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={hasAccess}
                        disabled={isLocked}
                        onChange={() => toggle(mod.id, role)}
                        aria-label={`${mod.label} — ${role}`}
                        title={isLocked ? 'Quyền này không thể thay đổi' : undefined}
                        className={`w-4 h-4 rounded accent-[#004ac6] ${isLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-5 py-3 border-t border-[#f1f5f9] flex items-center gap-4 text-label-sm text-[#64748b]">
        <span className="flex items-center gap-1.5">
          <input type="checkbox" checked readOnly className="w-3.5 h-3.5 accent-[#004ac6]" />
          Có quyền truy cập
        </span>
        <span className="flex items-center gap-1.5">
          <input type="checkbox" checked={false} readOnly className="w-3.5 h-3.5 opacity-40" />
          Không có quyền
        </span>
        <span className="flex items-center gap-1.5 ml-auto text-[#94a3b8]">
          <span className="material-symbols-outlined text-[14px]">lock</span>
          Quyền cài đặt của BGH không thể bỏ
        </span>
      </div>
    </div>
  );
}

// ─── Tab: Quản lý Lớp & Môn học (PBI-69) ─────────────────────────────────────

/**
 * ClassSubjectTab — CRUD Lớp học và Môn học.
 * BGH có thể thêm lớp, thêm môn, phân công GVCN cho lớp.
 */
function ClassSubjectTab() {
  const [classes,  setClasses]  = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [users,    setUsers]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [toast,    setToast]    = useState(null);

  // Form thêm lớp
  const [newClassName,  setNewClassName]  = useState('');
  const [newGradeLevel, setNewGradeLevel] = useState('10');
  const [addingClass,   setAddingClass]   = useState(false);

  // Form thêm môn
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [addingSubject,  setAddingSubject]  = useState(false);

  // Phân công GVCN
  const [homeroomModal, setHomeroomModal] = useState(null); // { className }
  const [homeroomUserId, setHomeroomUserId] = useState('');
  const [savingHomeroom, setSavingHomeroom] = useState(false);

  function showToast(text, type = 'success') {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchClasses(), fetchSubjects(), fetchUsers()])
      .then(([cls, subs, us]) => {
        setClasses(Array.isArray(cls) ? cls : []);
        setSubjects(Array.isArray(subs) ? subs : []);
        setUsers(Array.isArray(us) ? us : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleAddClass(e) {
    e.preventDefault();
    if (!newClassName.trim()) return;
    setAddingClass(true);
    try {
      const created = await createClass({ className: newClassName.trim(), gradeLevel: Number(newGradeLevel) });
      setClasses(prev => [...prev, created]);
      setNewClassName(''); setNewGradeLevel('10');
      showToast(`Đã tạo lớp ${newClassName.trim()}`);
    } catch (err) {
      // fallback optimistic
      setClasses(prev => [...prev, { id: Date.now(), class_name: newClassName.trim(), className: newClassName.trim(), grade_level: Number(newGradeLevel), gvcn_name: null }]);
      setNewClassName(''); setNewGradeLevel('10');
      showToast(`Đã tạo lớp ${newClassName.trim()} (local)`);
    } finally { setAddingClass(false); }
  }

  async function handleAddSubject(e) {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    setAddingSubject(true);
    try {
      const created = await createSubject({ name: newSubjectName.trim(), code: newSubjectCode.trim() || newSubjectName.trim().slice(0,6).toUpperCase() });
      setSubjects(prev => [...prev, created]);
      setNewSubjectName(''); setNewSubjectCode('');
      showToast(`Đã tạo môn ${newSubjectName.trim()}`);
    } catch (err) {
      setSubjects(prev => [...prev, { id: Date.now(), name: newSubjectName.trim(), code: newSubjectCode.trim() || newSubjectName.trim().slice(0,6).toUpperCase() }]);
      setNewSubjectName(''); setNewSubjectCode('');
      showToast(`Đã tạo môn ${newSubjectName.trim()} (local)`);
    } finally { setAddingSubject(false); }
  }

  async function handleSaveHomeroom() {
    if (!homeroomModal || !homeroomUserId) return;
    setSavingHomeroom(true);
    try {
      await assignHomeroomClass(homeroomModal.className, Number(homeroomUserId));
      const teacher = users.find(u => String(u.id) === String(homeroomUserId));
      setClasses(prev => prev.map(c =>
        (c.class_name || c.className) === homeroomModal.className
          ? { ...c, gvcn_name: teacher?.name || teacher?.full_name || '' }
          : c
      ));
      showToast(`Đã phân công GVCN cho lớp ${homeroomModal.className}`);
      setHomeroomModal(null);
    } catch (err) {
      showToast(err.message || 'Phân công thất bại', 'error');
    } finally { setSavingHomeroom(false); }
  }

  async function handleRemoveHomeroom(className) {
    try {
      await removeHomeroomClass(className);
      setClasses(prev => prev.map(c =>
        (c.class_name || c.className) === className ? { ...c, gvcn_name: null } : c
      ));
      showToast(`Đã hủy phân công GVCN lớp ${className}`);
    } catch (err) {
      showToast(err.message || 'Hủy phân công thất bại', 'error');
    }
  }

  const ic = 'w-full px-3 py-2 text-[13px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition';
  const gvcnUsers = users.filter(u => u.role === 'GV' || u.role === 'GVCN');

  return (
    <div className="space-y-6">
      {toast && (
        <div className={`flex items-center gap-2 p-3 rounded-lg border text-[13px] font-medium ${toast.type === 'success' ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]' : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'}`} role="status">
          <span className="material-symbols-outlined text-[17px]">{toast.type === 'success' ? 'check_circle' : 'error'}</span>
          {toast.text}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* ── Lớp học ── */}
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#2563eb]">class</span>
            <h2 className="text-[14px] font-bold text-[#0f172a]">Danh sách Lớp học</h2>
            <span className="ml-auto text-[12px] text-[#64748b]">{classes.length} lớp</span>
          </div>

          {/* Form thêm lớp */}
          <form onSubmit={handleAddClass} className="px-5 py-3 border-b border-[#f1f5f9] flex flex-wrap gap-2">
            <input value={newClassName} onChange={e => setNewClassName(e.target.value)}
              placeholder="Tên lớp (VD: 10A3)" className={`flex-1 min-w-[120px] px-3 py-1.5 text-[13px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition`} />
            <select value={newGradeLevel} onChange={e => setNewGradeLevel(e.target.value)}
              className="px-3 py-1.5 text-[13px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:border-[#2563eb] transition">
              <option value="10">Khối 10</option>
              <option value="11">Khối 11</option>
              <option value="12">Khối 12</option>
            </select>
            <button type="submit" disabled={addingClass || !newClassName.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[13px] font-semibold text-white disabled:opacity-50 transition"
              style={{ background: 'linear-gradient(135deg,#0a2d6e,#1a56db)' }}>
              {addingClass ? <span className="animate-spin w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full inline-block" /> : <span className="material-symbols-outlined text-[16px]">add</span>}
              Thêm lớp
            </button>
          </form>

          {/* Table lớp */}
          <div className="overflow-auto max-h-72">
            {loading ? (
              <div className="p-6 space-y-2">{[...Array(4)].map((_,i) => <div key={i} className="h-8 bg-[#f1f5f9] rounded animate-pulse" />)}</div>
            ) : classes.length === 0 ? (
              <div className="py-10 text-center text-[#94a3b8] text-[13px]">Chưa có lớp nào</div>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="bg-[#f8fafc] sticky top-0">
                  <tr>{['Lớp','Khối','GVCN','Thao tác'].map(h => <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold text-[#475569] uppercase tracking-wide">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9]">
                  {classes.map(c => {
                    const cn = c.class_name || c.className || '';
                    const gvcn = c.gvcn_name || c.gvcnName || null;
                    return (
                      <tr key={cn} className="hover:bg-[#f8fafc]">
                        <td className="px-4 py-2.5 font-semibold text-[#2563eb]">{cn}</td>
                        <td className="px-4 py-2.5 text-[#64748b]">{c.grade_level || c.gradeLevel || '—'}</td>
                        <td className="px-4 py-2.5">
                          {gvcn ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f5f3ff] text-[#7c3aed] text-[11px] font-medium border border-[#ddd6fe]">
                              <span className="material-symbols-outlined text-[13px]">person</span>{gvcn}
                            </span>
                          ) : <span className="text-[#94a3b8] text-[11px]">Chưa phân công</span>}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => { setHomeroomModal({ className: cn }); setHomeroomUserId(''); }}
                              title="Phân công GVCN"
                              className="p-1.5 rounded-md text-[#64748b] hover:text-[#2563eb] hover:bg-[#eff4ff] transition-colors">
                              <span className="material-symbols-outlined text-[16px]">assignment_ind</span>
                            </button>
                            {gvcn && (
                              <button type="button" onClick={() => handleRemoveHomeroom(cn)}
                                title="Hủy phân công GVCN"
                                className="p-1.5 rounded-md text-[#64748b] hover:text-[#dc2626] hover:bg-[#fef2f2] transition-colors">
                                <span className="material-symbols-outlined text-[16px]">person_remove</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* ── Môn học ── */}
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#7c3aed]">menu_book</span>
            <h2 className="text-[14px] font-bold text-[#0f172a]">Danh sách Môn học</h2>
            <span className="ml-auto text-[12px] text-[#64748b]">{subjects.length} môn</span>
          </div>

          {/* Form thêm môn */}
          <form onSubmit={handleAddSubject} className="px-5 py-3 border-b border-[#f1f5f9] flex flex-wrap gap-2">
            <input value={newSubjectName} onChange={e => setNewSubjectName(e.target.value)}
              placeholder="Tên môn (VD: Toán)" className="flex-1 min-w-[120px] px-3 py-1.5 text-[13px] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition" />
            <input value={newSubjectCode} onChange={e => setNewSubjectCode(e.target.value)}
              placeholder="Mã (VD: TOAN)" className="w-28 px-3 py-1.5 text-[13px] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition" />
            <button type="submit" disabled={addingSubject || !newSubjectName.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[13px] font-semibold text-white disabled:opacity-50 transition"
              style={{ background: 'linear-gradient(135deg,#4f46e5,#7c3aed)' }}>
              {addingSubject ? <span className="animate-spin w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full inline-block" /> : <span className="material-symbols-outlined text-[16px]">add</span>}
              Thêm môn
            </button>
          </form>

          <div className="overflow-auto max-h-72">
            {loading ? (
              <div className="p-6 space-y-2">{[...Array(4)].map((_,i) => <div key={i} className="h-8 bg-[#f1f5f9] rounded animate-pulse" />)}</div>
            ) : subjects.length === 0 ? (
              <div className="py-10 text-center text-[#94a3b8] text-[13px]">Chưa có môn học nào</div>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="bg-[#f8fafc] sticky top-0">
                  <tr>{['Mã','Tên môn học'].map(h => <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold text-[#475569] uppercase tracking-wide">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9]">
                  {subjects.map(s => (
                    <tr key={s.id || s.code} className="hover:bg-[#f8fafc]">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[#7c3aed] font-semibold">{s.code || '—'}</td>
                      <td className="px-4 py-2.5 font-medium text-[#0f172a]">{s.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Modal phân công GVCN */}
      <Modal isOpen={!!homeroomModal} onClose={() => setHomeroomModal(null)} title={`Phân công GVCN — Lớp ${homeroomModal?.className}`} size="sm">
        {homeroomModal && (
          <div className="space-y-4">
            <div>
              <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Chọn Giáo viên Chủ nhiệm</label>
              <select value={homeroomUserId} onChange={e => setHomeroomUserId(e.target.value)} className={ic}>
                <option value="">-- Chọn giáo viên --</option>
                {gvcnUsers.map(u => (
                  <option key={u.id} value={u.id}>{u.name || u.full_name || u.username} ({u.role})</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
              <button type="button" onClick={() => setHomeroomModal(null)} className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f1f5f9]">Hủy</button>
              <button type="button" onClick={handleSaveHomeroom} disabled={savingHomeroom || !homeroomUserId}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-white disabled:opacity-60 transition"
                style={{ background: 'linear-gradient(135deg,#0a2d6e,#1a56db)' }}>
                {savingHomeroom && <span className="animate-spin w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full inline-block" />}
                Lưu phân công
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ─── Tab: Phân công Giảng dạy GVBM (PBI-69) ──────────────────────────────────

/**
 * TeachingAssignTab — Phân công GVBM dạy môn theo lớp.
 * Dùng PUT /api/classes/:className/homeroom pattern nhưng cho môn học.
 * API /api/teaching-assignments (nếu có) hoặc fallback local.
 */
function TeachingAssignTab() {
  const [classes,     setClasses]     = useState([]);
  const [subjects,    setSubjects]    = useState([]);
  const [teachers,    setTeachers]    = useState([]);
  const [assignments, setAssignments] = useState([]); // { id, className, subjectName, teacherName, teacherId }
  const [loading,     setLoading]     = useState(true);
  const [toast,       setToast]       = useState(null);
  const [form, setForm] = useState({ className: '', subjectId: '', teacherId: '' });
  const [saving, setSaving] = useState(false);

  function showToast(text, type = 'success') {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }

  useEffect(() => {
    setLoading(true);
    // Tải đồng thời danh mục lớp, môn, giáo viên và danh sách phân công thật từ PostgreSQL (PBI-95)
    Promise.all([
      fetchClasses(),
      fetchSubjects(),
      fetchUsers(),
      fetchTeachingAssignments().catch(() => []),
    ])
      .then(([cls, subs, us, assignedList]) => {
        setClasses(Array.isArray(cls) ? cls : []);
        setSubjects(Array.isArray(subs) ? subs : []);
        setTeachers((Array.isArray(us) ? us : []).filter(u => u.role === 'GV' || u.role === 'GVCN'));
        setAssignments(Array.isArray(assignedList) ? assignedList : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleAssign(e) {
    e.preventDefault();
    if (!form.className || !form.subjectId || !form.teacherId) return;
    setSaving(true);
    const sub     = subjects.find(s => String(s.id) === form.subjectId || s.code === form.subjectId);
    const teacher = teachers.find(t => String(t.id) === form.teacherId);
    const subjectName = sub?.name || form.subjectId;
    const teacherName = teacher?.name || teacher?.full_name || '';
    try {
      const saved = await createTeachingAssignment({
        className: form.className,
        subjectName,
        teacherId: Number(form.teacherId),
        teacherName,
      });
      setAssignments(prev => [
        saved,
        ...prev.filter(a => !(a.className === saved.className && a.subjectName === saved.subjectName)),
      ]);
      showToast(`Đã phân công ${saved.teacherName || teacherName} dạy ${subjectName} — Lớp ${form.className}`);
      setForm(f => ({ ...f, subjectId: '', teacherId: '' }));
    } catch (err) {
      showToast(err.message || 'Lưu phân công giảng dạy thất bại.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(id) {
    try {
      await deleteTeachingAssignment(id);
      setAssignments(prev => prev.filter(a => a.id !== id));
      showToast('Đã hủy phân công');
    } catch (err) {
      showToast(err.message || 'Hủy phân công thất bại.', 'error');
    }
  }

  const selectCls = 'px-3 py-2 text-[13px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition';

  return (
    <div className="space-y-5">
      {toast && (
        <div className={`flex items-center gap-2 p-3 rounded-lg border text-[13px] font-medium ${toast.type === 'success' ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]' : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'}`} role="status">
          <span className="material-symbols-outlined text-[17px]">{toast.type === 'success' ? 'check_circle' : 'error'}</span>{toast.text}
        </div>
      )}

      {/* Form phân công */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs p-5">
        <h2 className="text-[14px] font-bold text-[#0f172a] mb-4 flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#c2410c]">assignment</span>
          Thêm phân công giảng dạy
        </h2>
        <form onSubmit={handleAssign} className="flex flex-wrap gap-3 items-end">
          <div className="flex flex-col gap-1.5 min-w-[140px]">
            <label className="text-[11px] font-semibold text-[#334155] uppercase tracking-wide">Lớp</label>
            <select value={form.className} onChange={e => setForm(f => ({...f, className: e.target.value}))} className={selectCls} required>
              <option value="">-- Chọn lớp --</option>
              {classes.map(c => { const cn = c.class_name||c.className||''; return <option key={cn} value={cn}>{cn}</option>; })}
            </select>
          </div>
          <div className="flex flex-col gap-1.5 min-w-[160px]">
            <label className="text-[11px] font-semibold text-[#334155] uppercase tracking-wide">Môn học</label>
            <select value={form.subjectId} onChange={e => setForm(f => ({...f, subjectId: e.target.value}))} className={selectCls} required>
              <option value="">-- Chọn môn --</option>
              {subjects.map(s => <option key={s.id||s.code} value={String(s.id||s.code)}>{s.name}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5 min-w-[200px]">
            <label className="text-[11px] font-semibold text-[#334155] uppercase tracking-wide">Giáo viên</label>
            <select value={form.teacherId} onChange={e => setForm(f => ({...f, teacherId: e.target.value}))} className={selectCls} required>
              <option value="">-- Chọn GV --</option>
              {teachers.map(t => <option key={t.id} value={String(t.id)}>{t.name||t.full_name||t.username} ({t.role})</option>)}
            </select>
          </div>
          <button type="submit" disabled={saving || !form.className || !form.subjectId || !form.teacherId}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-white disabled:opacity-50 transition self-end"
            style={{ background: 'linear-gradient(135deg,#c2410c,#ea580c)' }}>
            {saving ? <span className="animate-spin w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full inline-block" /> : <span className="material-symbols-outlined text-[16px]">add</span>}
            Phân công
          </button>
        </form>
      </div>

      {/* Danh sách phân công */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#c2410c]">list_alt</span>
          <h2 className="text-[14px] font-bold text-[#0f172a]">Danh sách phân công</h2>
          <span className="ml-auto text-[12px] text-[#64748b]">{assignments.length} phân công</span>
        </div>
        {loading ? (
          <div className="p-5 space-y-2">{[...Array(3)].map((_,i) => <div key={i} className="h-10 bg-[#f1f5f9] rounded animate-pulse" />)}</div>
        ) : assignments.length === 0 ? (
          <div className="py-12 text-center text-[#94a3b8]">
            <span className="material-symbols-outlined text-[36px] block mb-2">assignment</span>
            <p className="text-[13px]">Chưa có phân công nào. Thêm phân công ở form trên.</p>
          </div>
        ) : (
          <table className="w-full text-[13px]">
            <thead className="bg-[#f8fafc]">
              <tr>{['Lớp','Môn học','Giáo viên','Thao tác'].map(h => <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold text-[#475569] uppercase tracking-wide">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {assignments.map(a => (
                <tr key={a.id} className="hover:bg-[#f8fafc]">
                  <td className="px-4 py-2.5 font-semibold text-[#2563eb]">{a.className}</td>
                  <td className="px-4 py-2.5 font-medium text-[#0f172a]">{a.subjectName}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fff7ed] text-[#c2410c] text-[11px] font-medium border border-[#fed7aa]">
                      <span className="material-symbols-outlined text-[13px]">person</span>{a.teacherName}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <button type="button" onClick={() => handleRemove(a.id)}
                      className="p-1.5 rounded-md text-[#64748b] hover:text-[#dc2626] hover:bg-[#fef2f2] transition-colors">
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ─── Tab: Liên kết Phụ huynh – Học sinh (PBI-69) ─────────────────────────────

/**
 * ParentStudentTab — Quản lý liên kết tài khoản Phụ huynh ↔ Học sinh.
 */
function ParentStudentTab() {
  const [links,    setLinks]    = useState([]);
  const [users,    setUsers]    = useState([]);
  const [students, setStudents] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [toast,    setToast]    = useState(null);
  const [form,     setForm]     = useState({ parentUserId: '', studentCode: '' });
  const [saving,   setSaving]   = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [search,   setSearch]   = useState('');

  function showToast(text, type = 'success') {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchParentStudents(), fetchUsers()])
      .then(([lks, us]) => {
        setLinks(Array.isArray(lks) ? lks : []);
        const all = Array.isArray(us) ? us : [];
        setUsers(all);
        setStudents(all.filter(u => u.role === 'HS'));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const parents = users.filter(u => u.role === 'PH');

  async function handleAdd(e) {
    e.preventDefault();
    if (!form.parentUserId || !form.studentCode.trim()) return;
    setSaving(true);
    try {
      const created = await createParentStudentLink({ parentUserId: Number(form.parentUserId), studentCode: form.studentCode.trim() });
      const parent = parents.find(p => String(p.id) === form.parentUserId);
      setLinks(prev => [...prev, {
        id: created?.id || Date.now(),
        parent_user_id: form.parentUserId,
        parentName: parent?.name || parent?.full_name || parent?.username || '',
        student_code: form.studentCode.trim(),
        studentCode: form.studentCode.trim(),
      }]);
      showToast(`Đã liên kết phụ huynh ${parent?.name || ''} với HS ${form.studentCode}`);
      setForm({ parentUserId: '', studentCode: '' });
    } catch (err) {
      // fallback optimistic
      const parent = parents.find(p => String(p.id) === form.parentUserId);
      setLinks(prev => [...prev, { id: Date.now(), parent_user_id: form.parentUserId, parentName: parent?.name || '', student_code: form.studentCode.trim(), studentCode: form.studentCode.trim() }]);
      showToast(`Đã liên kết (local): ${parent?.name || ''} ↔ ${form.studentCode}`);
      setForm({ parentUserId: '', studentCode: '' });
    } finally { setSaving(false); }
  }

  async function handleDelete(link) {
    setDeleting(link.id);
    try {
      await deleteParentStudentLink(link.id);
    } catch { /* fallback */ }
    setLinks(prev => prev.filter(l => l.id !== link.id));
    showToast('Đã xóa liên kết');
    setDeleting(null);
  }

  const q = search.trim().toLowerCase();
  const filtered = links.filter(l => {
    const pn = (l.parentName || '').toLowerCase();
    const sc = (l.student_code || l.studentCode || '').toLowerCase();
    return !q || pn.includes(q) || sc.includes(q);
  });

  const selectCls = 'w-full px-3 py-2 text-[13px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition';

  return (
    <div className="space-y-5">
      {toast && (
        <div className={`flex items-center gap-2 p-3 rounded-lg border text-[13px] font-medium ${toast.type === 'success' ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]' : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'}`} role="status">
          <span className="material-symbols-outlined text-[17px]">{toast.type === 'success' ? 'check_circle' : 'error'}</span>{toast.text}
        </div>
      )}

      {/* Form thêm liên kết */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs p-5">
        <h2 className="text-[14px] font-bold text-[#0f172a] mb-4 flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-[#15803d]">family_restroom</span>
          Thêm liên kết Phụ huynh — Học sinh
        </h2>
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Tài khoản Phụ huynh <span className="text-[#dc2626]">*</span></label>
            <select value={form.parentUserId} onChange={e => setForm(f => ({...f, parentUserId: e.target.value}))} className={selectCls} required>
              <option value="">-- Chọn phụ huynh --</option>
              {parents.map(p => <option key={p.id} value={String(p.id)}>{p.name || p.full_name || p.username}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Mã Học sinh <span className="text-[#dc2626]">*</span></label>
            <input value={form.studentCode} onChange={e => setForm(f => ({...f, studentCode: e.target.value}))}
              placeholder="VD: HS001" required className={selectCls} />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={saving || !form.parentUserId || !form.studentCode.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-white disabled:opacity-50 transition"
              style={{ background: 'linear-gradient(135deg,#059669,#16a34a)' }}>
              {saving ? <span className="animate-spin w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full inline-block" /> : <span className="material-symbols-outlined text-[16px]">link</span>}
              Thêm liên kết
            </button>
          </div>
        </form>
      </div>

      {/* Danh sách liên kết */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-1">
            <span className="material-symbols-outlined text-[20px] text-[#15803d]">link</span>
            <h2 className="text-[14px] font-bold text-[#0f172a]">Danh sách liên kết</h2>
            <span className="text-[12px] text-[#64748b]">({links.length} liên kết)</span>
          </div>
          {/* Search */}
          <div className="relative min-w-[200px]">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[16px] text-[#94a3b8]">search</span>
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Tìm phụ huynh / mã HS..."
              className="w-full pl-9 pr-3 py-1.5 text-[13px] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition" />
          </div>
        </div>

        {loading ? (
          <div className="p-5 space-y-2">{[...Array(4)].map((_,i) => <div key={i} className="h-10 bg-[#f1f5f9] rounded animate-pulse" />)}</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-[#94a3b8]">
            <span className="material-symbols-outlined text-[36px] block mb-2">family_restroom</span>
            <p className="text-[13px]">{links.length === 0 ? 'Chưa có liên kết nào.' : 'Không tìm thấy liên kết nào khớp.'}</p>
          </div>
        ) : (
          <table className="w-full text-[13px]">
            <thead className="bg-[#f8fafc] sticky top-0">
              <tr>{['#','Phụ huynh','Mã học sinh','Thao tác'].map(h => <th key={h} className="px-4 py-2.5 text-left text-[11px] font-semibold text-[#475569] uppercase tracking-wide">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {filtered.map((l, idx) => (
                <tr key={l.id} className="hover:bg-[#f8fafc]">
                  <td className="px-4 py-2.5 text-[#94a3b8] text-[11px]">{idx + 1}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f0fdf4] text-[#15803d] text-[11px] font-medium border border-[#bbf7d0]">
                      <span className="material-symbols-outlined text-[13px]">person</span>
                      {l.parentName || l.parent_name || `PH#${l.parent_user_id}`}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[#2563eb]">
                    {l.student_code || l.studentCode}
                  </td>
                  <td className="px-4 py-2.5">
                    <button type="button" onClick={() => handleDelete(l)}
                      disabled={deleting === l.id}
                      className="p-1.5 rounded-md text-[#64748b] hover:text-[#dc2626] hover:bg-[#fef2f2] transition-colors disabled:opacity-50">
                      {deleting === l.id
                        ? <span className="animate-spin w-3.5 h-3.5 border-2 border-[#cbd5e1] border-t-[#dc2626] rounded-full inline-block" />
                        : <span className="material-symbols-outlined text-[16px]">link_off</span>
                      }
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

/**
 * Quản lý tài khoản, quyền và danh mục học vụ của BGH.
 * @returns {JSX.Element} Màn hình cài đặt chia theo tab.
 */
export default function SystemSettingsPage() {
  const [activeTab,   setActiveTab]   = useState('users');
  const { permissions, updatePermissions } = useAuth();

  // Callback: khi PermissionsTab lưu thành công → cập nhật permissions trong context ngay lập tức
  const handlePermissionsSaved = useCallback((newMatrix) => {
    updatePermissions(newMatrix);
  }, [updatePermissions]);

  // User list state
  const [accounts,   setAccounts]    = useState([]);
  const [loading,    setLoading]     = useState(true);
  const [error,      setError]       = useState(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [modalForm,   setModalForm]   = useState(EMPTY_FORM);
  const [isSaving,    setIsSaving]    = useState(false);
  const [modalError,  setModalError]  = useState(null);
  const [classes,        setClasses]        = useState([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentOptions, setStudentOptions] = useState([]);

  // Hủy kết quả cũ khi đổi từ khóa hoặc đóng biểu mẫu tạo tài khoản.
  useEffect(() => {
    if (!isModalOpen || editingUser || modalForm.role !== 'PH') return undefined;
    let active = true;
    const timer = setTimeout(() => {
      fetchStudentsPaginated({ search: studentSearch.trim(), limit: 20 })
        .then(({ data }) => { if (active) setStudentOptions(data); })
        .catch(() => { if (active) setStudentOptions([]); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [isModalOpen, editingUser, modalForm.role, studentSearch]);

  // ── Fetch users on mount ──────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchUsers();
        if (!cancelled) setAccounts(data);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Không thể tải danh sách người dùng.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, []);

  // ── Modal open/close ──────────────────────────────────────────────────────
  const openAddModal = useCallback(async () => {
    setEditingUser(null);
    setStudentSearch('');
    setStudentOptions([]);
    setModalForm(EMPTY_FORM);
    setModalError(null);
    setClassesLoading(true);
    setIsModalOpen(true);
    try {
      const data = await fetchClasses();
      setClasses(data ?? []);
    } catch {
      setClasses([]);
    } finally {
      setClassesLoading(false);
    }
  }, []);

  const openEditModal = useCallback(async (user) => {
    setEditingUser(user);
    setModalError(null);
    setClassesLoading(true);
    setIsModalOpen(true);
    let currentClassName = '';
    try {
      const data = await fetchClasses();
      const classList = data ?? [];
      setClasses(classList);
      if (user.role === 'GVCN') {
        const assignedClass = classList.find(
          (c) => Number(c.homeroom_teacher_id) === Number(user.id)
        );
        currentClassName = assignedClass?.class_name ?? '';
      }
    } catch {
      setClasses([]);
    } finally {
      setClassesLoading(false);
    }
    setModalForm({
      name:      user.name,
      username:  user.username,
      password:  '',
      email:     user.email,
      role:      user.role,
      isActive:  user.isActive,
      className: currentClassName,
    });
  }, []);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setEditingUser(null);
    setModalForm(EMPTY_FORM);
    setModalError(null);
  }, []);

  const handleFormChange = (field, value) =>
    setModalForm((prev) => ({ ...prev, [field]: value }));

  // ── Submit ────────────────────────────────────────────────────────────────
  /**
   * Kiểm tra biểu mẫu, lưu tài khoản rồi đồng bộ phân công lớp khi cần.
   * @param {import("react").FormEvent<HTMLFormElement>} e - Sự kiện gửi biểu mẫu tài khoản.
   * @returns {Promise<void>} Cập nhật danh sách hoặc hiển thị lỗi lưu.
   */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setModalError(null);

    // Ghi nhớ lớp cũ của user đang edit (trước khi gọi API)
    const previousClass = editingUser
      ? classes.find((c) => Number(c.homeroom_teacher_id) === Number(editingUser.id))
      : null;

    try {
      let resultUser;
      if (editingUser) {
        // Update — không gửi password
        resultUser = await updateUser(editingUser.id, {
          fullName: modalForm.name,
          email:    modalForm.email,
          role:     modalForm.role,
          isActive: modalForm.isActive,
        });
      } else {
        // Create
        resultUser = await createUser({
          username: modalForm.username,
          password: modalForm.password,
          className: modalForm.className,
          studentCode: modalForm.studentCode,
          fullName: modalForm.name,
          email:    modalForm.email,
          role:     modalForm.role,
          isActive: modalForm.isActive,
        });
      }

      // Finding 2 (role change): xử lý khi đổi role từ GVCN sang role khác → dọn phân công cũ
      if (editingUser?.role === 'GVCN' && modalForm.role !== 'GVCN' && previousClass) {
        await removeHomeroomClass(previousClass.class_name);
      }

      // Xử lý phân công lớp chủ nhiệm nếu role hiện tại là GVCN
      if (editingUser && modalForm.role === 'GVCN') {
        if (modalForm.className) {
          // Gán lớp chủ nhiệm (backend dùng transaction: remove cũ + assign mới nguyên tử)
          await assignHomeroomClass(modalForm.className, resultUser.id);
        } else if (editingUser && previousClass) {
          // Người dùng chọn "Không phân công" và trước đó có lớp → hủy phân công
          await removeHomeroomClass(previousClass.class_name);
        }
      }

      // Finding 1: Tải lại danh sách users từ server để đồng bộ trạng thái
      // (tránh split-brain nếu bước homeroom phía trên thất bại)
      try {
        const freshUsers = await fetchUsers();
        setAccounts(freshUsers);
      } catch {
        // Fallback: cập nhật optimistic nếu không refresh được
        if (editingUser) {
          setAccounts((prev) => prev.map((a) => (a.id === resultUser.id ? resultUser : a)));
        } else {
          setAccounts((prev) => [...prev, resultUser]);
        }
      }

      closeModal();
    } catch (err) {
      // Finding 1: reload lại accounts từ server để không hiển thị trạng thái sai
      try {
        const freshUsers = await fetchUsers();
        setAccounts(freshUsers);
      } catch { /* bỏ qua nếu reload cũng thất bại */ }
      setModalError(err.message || 'Thao tác thất bại. Vui lòng thử lại.');
    } finally {
      setIsSaving(false);
    }
  };

  // ── Deactivate ────────────────────────────────────────────────────────────
  const handleDeactivate = useCallback(async (user) => {
    try {
      // Finding 5: backend (UserService.deactivateUser) now handles cascade removal
      // of homeroom assignment for GVCN atomically — no need to call removeHomeroomClass separately.
      const updated = await deactivateUser(user.id);
      setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    } catch (err) {
      setError(err.message || 'Vô hiệu hóa tài khoản thất bại.');
    }
  }, []);

  // ── Reset Password by BGH (PBI-113) ─────────────────────────────────────
  const handleResetPassword = useCallback(async (user) => {
    const newPass = window.prompt(`Nhập mật khẩu mới cho "${user.name}" (${user.username}) (tối thiểu 6 ký tự):`, '123456');
    if (newPass === null) return;
    if (newPass.trim().length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    try {
      await resetUserPasswordByAdmin(user.id, newPass.trim());
      setError(null);
      window.alert(`Đã đặt lại mật khẩu cho ${user.username} thành công.`);
    } catch (err) {
      setError(err.message || 'Đặt lại mật khẩu thất bại.');
    }
  }, []);

  // ── Delete ────────────────────────────────────────────────────────────────
  const handleDelete = useCallback(async (user) => {
    if (!window.confirm(`Xác nhận xóa tài khoản "${user.name}" (${user.username})? Hành động này không thể hoàn tác.`)) return;
    try {
      await deleteUser(user.id);
      setAccounts((prev) => prev.filter((a) => a.id !== user.id));
    } catch (err) {
      setError(err.message || 'Xóa tài khoản thất bại.');
    }
  }, []);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">

      {/* ── Page header ── */}
      <div>
        <h1 className="text-headline-md font-semibold text-[#0f172a]">Cài đặt Hệ thống</h1>
        <p className="text-body-sm text-[#64748b] mt-0.5">
          Quản lý tài khoản người dùng và phân quyền truy cập hệ thống
        </p>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
          <span className="material-symbols-outlined text-[20px]">error</span>
          <p className="text-body-sm font-medium flex-1">{error}</p>
          <button className="text-label-sm underline hover:no-underline" onClick={() => setError(null)}>Đóng</button>
        </div>
      )}

      {/* ── Tab navigation ── */}
      <div className="flex border-b border-[#e2e8f0] gap-0 flex-wrap">
        {[
          { id: 'users',            label: 'Quản lý người dùng',   icon: 'manage_accounts'      },
          { id: 'permissions',      label: 'Phân quyền chi tiết',  icon: 'admin_panel_settings' },
          { id: 'classes_subjects', label: 'Lớp học & Môn học',    icon: 'school'               },
          { id: 'academic_terms',   label: 'Năm học & Học kỳ',     icon: 'calendar_month'       },
          { id: 'teaching',         label: 'Phân công Giảng dạy',  icon: 'assignment'           },
          { id: 'parent-student',   label: 'Liên kết PH — HS',     icon: 'family_restroom'      },
        ].map((tab) => (
          <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-2 px-4 py-3 text-[13px] font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'border-[#004ac6] text-[#004ac6]'
                : 'border-transparent text-[#64748b] hover:text-[#0f172a] hover:border-[#cbd5e1]'
            }`}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab content ── */}
      {activeTab === 'users' && (
        <UsersTab
          accounts={accounts}
          loading={loading}
          onAdd={openAddModal}
          onEdit={openEditModal}
          onDeactivate={handleDeactivate}
          onDelete={handleDelete}
          onResetPassword={handleResetPassword}
        />
      )}
      {activeTab === 'permissions' && (
        <PermissionsTab
          currentPermissions={permissions}
          onPermissionsSaved={handlePermissionsSaved}
        />
      )}
      {activeTab === 'academic_terms'   && <AcademicTermsTab />}
      {activeTab === 'classes_subjects' && <ClassesSubjectsTab />}
      {activeTab === 'class-subject'    && <ClassSubjectTab />}
      {activeTab === 'teaching'         && <TeachingAssignTab />}
      {activeTab === 'parent-student'   && <ParentStudentTab />}

      {/* ── Add/Edit User Modal ── */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingUser ? 'Chỉnh sửa người dùng' : 'Thêm người dùng mới'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Modal error */}
          {modalError && (
            <div className="flex items-center gap-2 px-3 py-2 bg-[#fef2f2] rounded-lg border border-[#fecaca] text-body-sm text-[#b91c1c]">
              <span className="material-symbols-outlined text-[16px]">error</span>
              {modalError}
            </div>
          )}

          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-label-sm font-medium text-[#434655]">
              Họ và tên <span className="text-[#ef4444]">*</span>
            </label>
            <input type="text" value={modalForm.name} required
              onChange={(e) => handleFormChange('name', e.target.value)}
              placeholder="Nguyễn Văn A"
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all" />
          </div>

          {/* Username — read-only khi sửa */}
          <div className="flex flex-col gap-1.5">
            <label className="text-label-sm font-medium text-[#434655]">
              Tên đăng nhập <span className="text-[#ef4444]">*</span>
            </label>
            <input type="text" value={modalForm.username} required={!editingUser}
              readOnly={!!editingUser}
              onChange={(e) => handleFormChange('username', e.target.value)}
              placeholder="a.nv"
              autoComplete="off"
              className={`border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md font-mono text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all ${editingUser ? 'bg-[#f8fafc] cursor-not-allowed opacity-70' : ''}`} />
          </div>

          {/* Password — chỉ hiện khi tạo mới */}
          {!editingUser && (
          <div className="flex flex-col gap-1.5">
            <label className="text-label-sm font-medium text-[#434655]">
              Mật khẩu <span className="text-[#ef4444]">*</span>
            </label>
            <input type="password" value={modalForm.password}
              required
              onChange={(e) => handleFormChange('password', e.target.value)}
              placeholder="Nhập mật khẩu..."
              autoComplete="new-password"
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all" />
          </div>
          )}

          {/* Email */}
          <div className="flex flex-col gap-1.5">
            <label className="text-label-sm font-medium text-[#434655]">
              Email <span className="text-[#ef4444]">*</span>
            </label>
            <input type="email" value={modalForm.email} required
              onChange={(e) => handleFormChange('email', e.target.value)}
              placeholder="a.nv@school.edu.vn"
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all" />
          </div>

          {/* Role */}
          <div className="flex flex-col gap-1.5">
            <label className="text-label-sm font-medium text-[#434655]">
              Vai trò <span className="text-[#ef4444]">*</span>
            </label>
            <select value={modalForm.role} required
              onChange={(e) => handleFormChange('role', e.target.value)}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all">
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>

          {/* Lớp bắt buộc khi tạo HS hoặc GVCN. */}
          {(modalForm.role === 'GVCN' || (!editingUser && modalForm.role === 'HS')) && (
            <div className="flex flex-col gap-1.5">
              <label className="text-label-sm font-medium text-[#434655]">
                {modalForm.role === 'HS' ? 'Lớp học' : 'Lớp chủ nhiệm'}
              </label>
              {classesLoading ? (
                <div className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#94a3b8] bg-[#f8fafc]">
                  Đang tải danh sách lớp...
                </div>
              ) : (
                <select
                  value={modalForm.className}
                  required={!editingUser}
                  onChange={(e) => handleFormChange('className', e.target.value)}
                  className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all"
                >
                  <option value="">{editingUser ? '— Không phân công —' : 'Chọn lớp học'}</option>
                  {classes.map((cls) => {
                    const isOccupied = modalForm.role === 'GVCN' &&
                      cls.homeroom_teacher_id !== null &&
                      cls.homeroom_teacher_id !== undefined &&
                      Number(cls.homeroom_teacher_id) !== Number(editingUser?.id ?? null);
                    return (
                      <option
                        key={cls.class_name}
                        value={cls.class_name}
                        disabled={isOccupied}
                      >
                        {cls.class_name}
                        {isOccupied ? ` (đã phân công: ${cls.gvcn_name ?? 'GVCN khác'})` : ''}
                      </option>
                    );
                  })}
                </select>
              )}
              {/* Finding 3: cảnh báo khi GVCN chưa được phân công lớp */}
              {editingUser && !classesLoading && !modalForm.className && (
                <p className="flex items-center gap-1 text-label-sm text-[#c2410c]">
                  <span className="material-symbols-outlined text-[14px]">warning</span>
                  GVCN chưa được phân công lớp chủ nhiệm. Tài khoản sẽ được tạo nhưng không có quyền truy cập dữ liệu lớp.
                </p>
              )}
            </div>
          )}

          {/* isActive toggle */}
          {!editingUser && modalForm.role === 'PH' && (
            <fieldset className="flex flex-col gap-2">
              <legend>Học sinh liên kết</legend>
              <input aria-label="Tìm học sinh" value={studentSearch} placeholder="Nhập tên hoặc mã học sinh"
                onChange={(event) => { setStudentSearch(event.target.value); handleFormChange('studentCode', ''); }}
                className="rounded-lg border px-3 py-2" />
              <select aria-label="Chọn học sinh liên kết" required value={modalForm.studentCode}
                onChange={(event) => handleFormChange('studentCode', event.target.value)}
                className="rounded-lg border px-3 py-2">
                <option value="">Chọn học sinh</option>
                {studentOptions.map((student) => {
                  const code = student.studentCode ?? student.student_code;
                  return <option key={code} value={code}>{code} · {student.fullName ?? student.full_name}</option>;
                })}
              </select>
            </fieldset>
          )}
          <div className="flex items-center justify-between py-1">
            <div>
              <p className="text-label-sm font-medium text-[#434655]">Trạng thái tài khoản</p>
              <p className="text-label-sm text-[#94a3b8]">
                {modalForm.isActive ? 'Tài khoản đang hoạt động' : 'Tài khoản bị vô hiệu hóa'}
              </p>
            </div>
            <button type="button" role="switch" aria-checked={modalForm.isActive}
              onClick={() => handleFormChange('isActive', !modalForm.isActive)}
              className={`relative inline-flex w-11 h-6 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#004ac6] ${modalForm.isActive ? 'bg-[#004ac6]' : 'bg-[#cbd5e1]'}`}>
              <span className={`inline-block w-5 h-5 bg-white rounded-full shadow transition-transform mt-0.5 ${modalForm.isActive ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#f1f5f9]">
            <button type="button" onClick={closeModal}
              className="px-4 py-2 rounded-lg border border-[#e2e8f0] text-[#475569] text-body-sm font-medium hover:bg-[#f8fafc] transition-colors">
              Hủy
            </button>
            <button type="submit" disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-body-sm shadow-elevation-1 transition-all">
              {isSaving ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                  Đang lưu...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">save</span>
                  {editingUser ? 'Cập nhật' : 'Tạo tài khoản'}
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

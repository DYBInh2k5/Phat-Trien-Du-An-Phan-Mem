/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/components/ClassesSubjectsTab.jsx
 * Vai trò: Tab Quản lý CRUD Lớp học & Môn học dành cho BGH (PBI-44)
 * Kiến trúc: Clean Architecture - UI Presentation Layer
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 04/12/2026
 * ==============================================================================
 */

import { useState, useEffect, useCallback } from 'react';
import Modal from './shared/Modal.jsx';
import {
  fetchClasses, createClass, updateClass, deleteClass,
  fetchSubjects, createSubject, updateSubject, deleteSubject,
} from '../api/stubs.js';

/**
 * Component hiển thị song song 2 bảng quản trị Danh mục Lớp học và Danh mục Môn học
 * @returns {JSX.Element}
 */
export default function ClassesSubjectsTab() {
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  // Modal Lớp học
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [classForm, setClassForm] = useState({ className: '', gradeLevel: 10, gvcnName: '', room: '', maxStudents: 45 });

  // Modal Môn học
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [subjectForm, setSubjectForm] = useState({ code: '', name: '', credits: 2 });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [clsRes, subRes] = await Promise.all([fetchClasses(), fetchSubjects()]);
      setClasses(Array.isArray(clsRes) ? clsRes : []);
      setSubjects(Array.isArray(subRes) ? subRes : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── CRUD Lớp học ──
  const openAddClass = () => {
    setEditingClass(null);
    setClassForm({ className: '', gradeLevel: 10, gvcnName: '', room: '', maxStudents: 45 });
    setClassModalOpen(true);
  };

  const openEditClass = (c) => {
    setEditingClass(c);
    setClassForm({
      className: c.class_name || c.className || '',
      gradeLevel: c.grade_level || c.gradeLevel || 10,
      gvcnName: c.gvcn_name || c.gvcnName || '',
      room: c.room || '',
      maxStudents: c.max_students ?? c.maxStudents ?? 45,
    });
    setClassModalOpen(true);
  };

  const handleSaveClass = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        className: classForm.className.trim(),
        gradeLevel: Number(classForm.gradeLevel) || 10,
        gvcnName: classForm.gvcnName.trim() || null,
        room: classForm.room.trim() || null,
        maxStudents: Number(classForm.maxStudents) || 45,
      };
      if (editingClass) {
        await updateClass(editingClass.id ?? editingClass.class_name, payload);
        setBanner({ type: 'success', text: `Đã cập nhật lớp ${payload.className}.` });
      } else {
        await createClass(payload);
        setBanner({ type: 'success', text: `Đã thêm lớp ${payload.className}.` });
      }
      setClassModalOpen(false);
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Lỗi khi lưu lớp học.' });
    }
  };

  const handleDeleteClass = async (c) => {
    const label = c.class_name || c.className;
    if (!window.confirm(`Xác nhận xóa lớp "${label}"?`)) return;
    try {
      await deleteClass(c.id ?? label);
      setBanner({ type: 'success', text: `Đã xóa lớp ${label}.` });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Không thể xóa lớp học.' });
    }
  };

  // ── CRUD Môn học ──
  const openAddSubject = () => {
    setEditingSubject(null);
    setSubjectForm({ code: '', name: '', credits: 2 });
    setSubjectModalOpen(true);
  };

  const openEditSubject = (s) => {
    setEditingSubject(s);
    setSubjectForm({
      code: s.code || '',
      name: s.name || '',
      credits: s.credits || 1,
    });
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        code: subjectForm.code.trim().toUpperCase(),
        name: subjectForm.name.trim(),
        credits: Number(subjectForm.credits) || 1,
      };
      if (editingSubject) {
        await updateSubject(editingSubject.id ?? editingSubject.code, payload);
        setBanner({ type: 'success', text: `Đã cập nhật môn ${payload.name}.` });
      } else {
        await createSubject(payload);
        setBanner({ type: 'success', text: `Đã thêm môn ${payload.name}.` });
      }
      setSubjectModalOpen(false);
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Lỗi khi lưu môn học.' });
    }
  };

  const handleDeleteSubject = async (s) => {
    if (!window.confirm(`Xác nhận xóa môn học "${s.name}" (${s.code})?`)) return;
    try {
      await deleteSubject(s.id ?? s.code);
      setBanner({ type: 'success', text: `Đã xóa môn ${s.name}.` });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Không thể xóa môn học.' });
    }
  };

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`flex items-center justify-between px-4 py-3 rounded-lg border text-body-sm font-medium ${
            banner.type === 'error'
              ? 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
              : 'bg-[#f0fdf4] border-[#86efac] text-[#15803d]'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline text-label-sm">
            Đóng
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ── Danh mục Lớp học ── */}
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-title-md font-semibold text-[#0f172a]">Danh mục Lớp học ({classes.length})</h2>
              <p className="text-body-sm text-[#64748b]">Thêm, chỉnh sửa, xóa lớp học trong trường</p>
            </div>
            <button
              type="button"
              onClick={openAddClass}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-body-sm font-medium cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Thêm lớp
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="border-b border-[#e2e8f0] text-[#434655] bg-[#f8fafc]">
                  <th className="py-2.5 px-3 font-semibold">Tên lớp</th>
                  <th className="py-2.5 px-3 font-semibold">Khối</th>
                  <th className="py-2.5 px-3 font-semibold">Phòng</th>
                  <th className="py-2.5 px-3 font-semibold">Sĩ số TĐ</th>
                  <th className="py-2.5 px-3 font-semibold">GVCN</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} className="py-6 text-center text-[#64748b]">Đang tải...</td></tr>
                ) : classes.length === 0 ? (
                  <tr><td colSpan={6} className="py-6 text-center text-[#64748b]">Chưa có lớp học nào.</td></tr>
                ) : (
                  classes.map((c) => (
                    <tr key={c.id || c.class_name} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc]">
                      <td className="py-2.5 px-3 font-semibold text-[#0f172a]">{c.class_name || c.className}</td>
                      <td className="py-2.5 px-3 text-[#475569]">Khối {c.grade_level || c.gradeLevel || 10}</td>
                      <td className="py-2.5 px-3 text-[#475569]">{c.room || '—'}</td>
                      <td className="py-2.5 px-3 text-[#475569]">{c.max_students ?? c.maxStudents ?? 45}</td>
                      <td className="py-2.5 px-3 text-[#475569]">{c.gvcn_name || c.gvcnName || '—'}</td>
                      <td className="py-2.5 px-3 text-right space-x-2">
                        <button type="button" onClick={() => openEditClass(c)} className="text-[#004ac6] hover:underline font-medium">Sửa</button>
                        <button type="button" onClick={() => handleDeleteClass(c)} className="text-[#dc2626] hover:underline font-medium">Xóa</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Danh mục Môn học ── */}
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-title-md font-semibold text-[#0f172a]">Danh mục Môn học ({subjects.length})</h2>
              <p className="text-body-sm text-[#64748b]">Thêm, chỉnh sửa, xóa môn học & số tiết</p>
            </div>
            <button
              type="button"
              onClick={openAddSubject}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-body-sm font-medium cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Thêm môn
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-body-sm">
              <thead>
                <tr className="border-b border-[#e2e8f0] text-[#434655] bg-[#f8fafc]">
                  <th className="py-2.5 px-3 font-semibold">Mã môn</th>
                  <th className="py-2.5 px-3 font-semibold">Tên môn học</th>
                  <th className="py-2.5 px-3 font-semibold">Hệ số / Tiết</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4} className="py-6 text-center text-[#64748b]">Đang tải...</td></tr>
                ) : subjects.length === 0 ? (
                  <tr><td colSpan={4} className="py-6 text-center text-[#64748b]">Chưa có môn học nào.</td></tr>
                ) : (
                  subjects.map((s) => (
                    <tr key={s.id || s.code} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc]">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#004ac6]">{s.code}</td>
                      <td className="py-2.5 px-3 font-medium text-[#0f172a]">{s.name}</td>
                      <td className="py-2.5 px-3 text-[#475569]">{s.credits || 1}</td>
                      <td className="py-2.5 px-3 text-right space-x-2">
                        <button type="button" onClick={() => openEditSubject(s)} className="text-[#004ac6] hover:underline font-medium">Sửa</button>
                        <button type="button" onClick={() => handleDeleteSubject(s)} className="text-[#dc2626] hover:underline font-medium">Xóa</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Lớp học */}
      <Modal
        isOpen={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        title={editingClass ? 'Chỉnh sửa lớp học' : 'Thêm lớp học mới'}
        size="sm"
      >
        <form onSubmit={handleSaveClass} className="space-y-4">
          <div>
            <label className="block text-label-sm font-medium text-[#434655] mb-1">Tên lớp *</label>
            <input
              type="text"
              required
              value={classForm.className}
              onChange={(e) => setClassForm({ ...classForm, className: e.target.value })}
              placeholder="Ví dụ: 10A4"
              className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md"
            />
          </div>
          <div>
            <label className="block text-label-sm font-medium text-[#434655] mb-1">Khối *</label>
            <select
              value={classForm.gradeLevel}
              onChange={(e) => setClassForm({ ...classForm, gradeLevel: Number(e.target.value) })}
              className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md bg-white"
            >
              <option value={10}>Khối 10</option>
              <option value={11}>Khối 11</option>
              <option value={12}>Khối 12</option>
            </select>
          </div>
          <div>
            <label className="block text-label-sm font-medium text-[#434655] mb-1">GVCN (tuỳ chọn)</label>
            <input
              type="text"
              value={classForm.gvcnName}
              onChange={(e) => setClassForm({ ...classForm, gvcnName: e.target.value })}
              placeholder="Họ tên giáo viên chủ nhiệm"
              className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-label-sm font-medium text-[#434655] mb-1">Phòng học</label>
              <input
                type="text"
                value={classForm.room}
                onChange={(e) => setClassForm({ ...classForm, room: e.target.value })}
                placeholder="VD: P.101"
                className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md"
              />
            </div>
            <div>
              <label className="block text-label-sm font-medium text-[#434655] mb-1">Sĩ số tối đa</label>
              <input
                type="number"
                min={1}
                max={80}
                value={classForm.maxStudents}
                onChange={(e) => setClassForm({ ...classForm, maxStudents: Number(e.target.value) })}
                className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setClassModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#e2e8f0] text-body-sm">Hủy</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#004ac6] text-white text-body-sm font-medium">Lưu lớp học</button>
          </div>
        </form>
      </Modal>

      {/* Modal Môn học */}
      <Modal
        isOpen={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        title={editingSubject ? 'Chỉnh sửa môn học' : 'Thêm môn học mới'}
        size="sm"
      >
        <form onSubmit={handleSaveSubject} className="space-y-4">
          <div>
            <label className="block text-label-sm font-medium text-[#434655] mb-1">Mã môn *</label>
            <input
              type="text"
              required
              value={subjectForm.code}
              onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
              placeholder="Ví dụ: TIN"
              className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md font-mono"
            />
          </div>
          <div>
            <label className="block text-label-sm font-medium text-[#434655] mb-1">Tên môn học *</label>
            <input
              type="text"
              required
              value={subjectForm.name}
              onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
              placeholder="Ví dụ: Tin học"
              className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md"
            />
          </div>
          <div>
            <label className="block text-label-sm font-medium text-[#434655] mb-1">Số tiết / Tín chỉ</label>
            <input
              type="number"
              min={1}
              max={10}
              value={subjectForm.credits}
              onChange={(e) => setSubjectForm({ ...subjectForm, credits: Number(e.target.value) })}
              className="w-full border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSubjectModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#e2e8f0] text-body-sm">Hủy</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#004ac6] text-white text-body-sm font-medium">Lưu môn học</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

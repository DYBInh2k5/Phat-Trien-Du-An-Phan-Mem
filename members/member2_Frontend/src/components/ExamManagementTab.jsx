/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/components/ExamManagementTab.jsx
 * Vai trò: Component Quản Lý Lịch Kiểm Tra & Thi (PBI-83 — BGH / GVCN / GV)
 * Kiến trúc: React Component - Presentation Layer (tái sử dụng cho cả Tab & Page)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * Mô tả:
 *   - Hiển thị danh sách lịch kiểm tra & thi từ GET /api/exams (lọc theo lớp, học kỳ).
 *   - Cho phép BGH / GVCN / GV tạo mới (POST /api/exams) và chỉnh sửa (PUT /api/exams/:id).
 *   - Chỉ Ban Giám Hiệu (BGH) mới có nút xóa lịch thi (DELETE /api/exams/:id) khớp RBAC Backend.
 *   - Đồng bộ dữ liệu tức thì với trang Lịch kiểm tra & Thi của Học sinh / Phụ huynh.
 * ==============================================================================
 */

import { useState, useEffect, useCallback } from 'react';
import Modal from './shared/Modal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLES } from '../constants/roles.js';
import {
  fetchExams,
  createExam,
  updateExam,
  deleteExam,
  fetchClasses,
  fetchSubjects,
} from '../api/stubs.js';

// ─── Hằng số loại kiểm tra & thi khớp StudentExamsPage.jsx ───────────────────
const EXAM_TYPES = [
  'KT miệng',
  'KT 15 phút',
  'KT 1 tiết',
  'Thi Giữa HK',
  'Thi Cuối HK',
];

const EMPTY_FORM = {
  className: '10A1',
  subjectName: '',
  examType: 'Thi Giữa HK',
  examDate: '',
  startTime: '07:30',
  durationMinutes: 45,
  room: '',
  semester: 'HK1',
  schoolYear: '2024-2025',
  note: '',
};

/**
 * Định dạng chuỗi ngày ISO (YYYY-MM-DD hoặc timestamp) sang DD/MM/YYYY.
 * @param {string} val - Giá trị ngày từ API
 * @returns {string} Chuỗi ngày định dạng Việt Nam
 */
function formatExamDate(val) {
  if (!val) return '—';
  const iso = String(val).slice(0, 10);
  const parts = iso.split('-');
  if (parts.length !== 3) return String(val);
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Component bảng & modal CRUD quản lý lịch kiểm tra/thi.
 * @param {Object} [props]
 * @param {Array<Object>} [props.initialClasses] - Danh sách lớp truyền sẵn từ trang cha (tùy chọn)
 * @param {Array<Object>} [props.initialSubjects] - Danh sách môn truyền sẵn từ trang cha (tùy chọn)
 */
export default function ExamManagementTab({ initialClasses = [], initialSubjects = [] }) {
  const { role } = useAuth();
  const canDelete = role === ROLES.BGH;

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState(initialClasses);
  const [subjects, setSubjects] = useState(initialSubjects);
  const [filterClass, setFilterClass] = useState('');
  const [filterSemester, setFilterSemester] = useState('HK1');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  // State modal thêm/sửa lịch thi
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  /** Hiển thị thông báo tạm thời 3.5 giây */
  function showToast(text, type = 'success') {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }

  // Nạp danh mục lớp & môn nếu trang cha chưa truyền sẵn
  useEffect(() => {
    if (initialClasses.length > 0) {
      setClasses(initialClasses);
    } else {
      fetchClasses()
        .then((d) => setClasses(Array.isArray(d) ? d : []))
        .catch(() => {});
    }
  }, [initialClasses]);

  useEffect(() => {
    if (initialSubjects.length > 0) {
      setSubjects(initialSubjects);
    } else {
      fetchSubjects()
        .then((d) => setSubjects(Array.isArray(d) ? d : []))
        .catch(() => {});
    }
  }, [initialSubjects]);

  /**
   * Tải danh sách lịch thi theo bộ lọc lớp và học kỳ (GET /api/exams).
   */
  const loadExams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchExams({
        className: filterClass || undefined,
        semester: filterSemester || undefined,
      });
      setExams(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách lịch kiểm tra & thi.');
    } finally {
      setLoading(false);
    }
  }, [filterClass, filterSemester]);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  /** Lấy tên hiển thị của lớp học từ object hoặc string */
  const classOptions = classes.map((c) =>
    typeof c === 'string' ? c : (c.className || c.class_name || c.name || c.id)
  ).filter(Boolean);

  /** Lấy tên hiển thị của môn học từ object hoặc string */
  const subjectOptions = subjects.map((s) =>
    typeof s === 'string' ? s : (s.name || s.subjectName || s.subject_name || s.id)
  ).filter(Boolean);

  /** Mở modal tạo lịch thi mới */
  function handleOpenCreate() {
    setEditingExam(null);
    setFormError('');
    setForm({
      ...EMPTY_FORM,
      className: filterClass || classOptions[0] || '10A1',
      subjectName: subjectOptions[0] || '',
      semester: filterSemester || 'HK1',
    });
    setIsModalOpen(true);
  }

  /**
   * Mở modal chỉnh sửa một lịch thi đã có.
   * @param {Object} exam - Bản ghi lịch thi cần sửa
   */
  function handleOpenEdit(exam) {
    setEditingExam(exam);
    setFormError('');
    setForm({
      className: exam.class_name || exam.className || '',
      subjectName: exam.subject_name || exam.subjectName || '',
      examType: exam.exam_type || exam.examType || 'Thi Giữa HK',
      examDate: String(exam.exam_date || exam.examDate || '').slice(0, 10),
      startTime: String(exam.start_time || exam.startTime || '07:30').slice(0, 5),
      durationMinutes: Number(exam.duration_minutes ?? exam.durationMinutes ?? 45),
      room: exam.room || '',
      semester: exam.semester || 'HK1',
      schoolYear: exam.school_year || exam.schoolYear || '2024-2025',
      note: exam.note || '',
    });
    setIsModalOpen(true);
  }

  /**
   * Lưu lịch thi (tạo mới hoặc cập nhật) lên backend.
   * @param {import('react').FormEvent} e
   */
  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    if (!form.className.trim() || !form.subjectName.trim() || !form.examDate) {
      setFormError('Vui lòng nhập đầy đủ Lớp, Môn học và Ngày thi.');
      return;
    }

    const payload = {
      className: form.className.trim(),
      subjectName: form.subjectName.trim(),
      examType: form.examType,
      examDate: form.examDate,
      startTime: form.startTime || '07:30',
      durationMinutes: Number(form.durationMinutes) || 45,
      room: form.room.trim() || null,
      semester: form.semester,
      schoolYear: form.schoolYear.trim() || '2024-2025',
      note: form.note.trim() || null,
    };

    setSaving(true);
    try {
      if (editingExam?.id) {
        await updateExam(editingExam.id, payload);
        showToast('Đã cập nhật lịch kiểm tra/thi.');
      } else {
        await createExam(payload);
        showToast('Đã tạo lịch kiểm tra/thi mới.');
      }
      setIsModalOpen(false);
      await loadExams();
    } catch (err) {
      setFormError(err.message || 'Không thể lưu lịch kiểm tra/thi.');
    } finally {
      setSaving(false);
    }
  }

  /**
   * Xóa lịch thi (chỉ BGH được phép gọi DELETE /api/exams/:id).
   * @param {Object} exam - Bản ghi lịch thi cần xóa
   */
  async function handleDelete(exam) {
    const label = `${exam.subject_name || exam.subjectName || 'Môn'} (${exam.class_name || exam.className || ''})`;
    if (!window.confirm(`Xác nhận xóa lịch thi "${label}"?`)) return;

    setDeletingId(exam.id);
    setError(null);
    try {
      await deleteExam(exam.id);
      showToast('Đã xóa lịch kiểm tra/thi.');
      await loadExams();
    } catch (err) {
      setError(err.message || 'Không thể xóa lịch kiểm tra/thi.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* ── Toast thông báo ── */}
      {toast && (
        <div
          role="status"
          className={`flex items-center gap-2 p-3 rounded-lg border text-body-sm font-medium ${
            toast.type === 'success'
              ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]'
              : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">
            {toast.type === 'success' ? 'check_circle' : 'error'}
          </span>
          {toast.text}
        </div>
      )}

      {/* ── Error Banner ── */}
      {error && (
        <div role="alert" className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]">
          <span className="material-symbols-outlined text-[20px]">error</span>
          <p className="text-body-sm font-medium flex-1">{error}</p>
          <button type="button" onClick={loadExams} className="text-label-sm underline">
            Thử lại
          </button>
        </div>
      )}

      {/* ── Thanh lọc & Nút thêm mới ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs p-4 flex flex-wrap gap-3 items-end justify-between">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex flex-col gap-1 min-w-[150px]">
            <label htmlFor="exam-filter-class" className="text-label-sm font-medium text-[#475569]">Lớp học</label>
            <select
              id="exam-filter-class"
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-sm bg-white focus:outline-none focus:border-[#004ac6]"
            >
              <option value="">Tất cả lớp</option>
              {classOptions.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1 min-w-[130px]">
            <label htmlFor="exam-filter-semester" className="text-label-sm font-medium text-[#475569]">Học kỳ</label>
            <select
              id="exam-filter-semester"
              value={filterSemester}
              onChange={(e) => setFilterSemester(e.target.value)}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-sm bg-white focus:outline-none focus:border-[#004ac6]"
            >
              <option value="">Tất cả</option>
              <option value="HK1">HK1</option>
              <option value="HK2">HK2</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-label-sm font-semibold shadow-xs transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Thêm lịch thi
        </button>
      </div>

      {/* ── Bảng danh sách lịch kiểm tra & thi ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-body-sm">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                {['Lớp', 'Môn học', 'Loại kiểm tra', 'Ngày thi', 'Giờ bắt đầu', 'Thời lượng', 'Phòng', 'Ghi chú', 'Thao tác'].map((h) => (
                  <th key={h} className="px-4 py-2.5 text-left text-label-sm font-semibold text-[#475569] uppercase tracking-wide whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-[#64748b]">Đang tải lịch kiểm tra &amp; thi...</td>
                </tr>
              ) : exams.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-[#94a3b8]">
                    <span className="material-symbols-outlined text-[36px] block mb-2">event_busy</span>
                    Chưa có lịch kiểm tra/thi nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                exams.map((exam) => (
                  <tr key={exam.id} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc]">
                    <td className="px-4 py-2.5 font-semibold text-[#004ac6] whitespace-nowrap">{exam.class_name || exam.className || '—'}</td>
                    <td className="px-4 py-2.5 font-medium text-[#0f172a] whitespace-nowrap">{exam.subject_name || exam.subjectName || '—'}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm font-medium bg-[#eff4ff] text-[#1d4ed8] border border-[#bfdbfe]">
                        {exam.exam_type || exam.examType || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatExamDate(exam.exam_date || exam.examDate)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{String(exam.start_time || exam.startTime || '—').slice(0, 5)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{exam.duration_minutes ?? exam.durationMinutes ?? 45} phút</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{exam.room || '—'}</td>
                    <td className="px-4 py-2.5 text-[#64748b] max-w-[180px] truncate">{exam.note || '—'}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(exam)}
                          title="Sửa lịch thi"
                          aria-label={`Sửa lịch thi ${exam.subject_name || exam.subjectName || ''}`}
                          className="p-1.5 rounded-md text-[#64748b] hover:text-[#2563eb] hover:bg-[#eff4ff] transition-colors"
                        >
                          <span className="material-symbols-outlined text-[17px]">edit</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(exam)}
                            disabled={deletingId === exam.id}
                            title="Xóa lịch thi"
                            aria-label={`Xóa lịch thi ${exam.subject_name || exam.subjectName || ''}`}
                            className="p-1.5 rounded-md text-[#64748b] hover:text-[#dc2626] hover:bg-[#fef2f2] transition-colors disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[17px]">delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Modal Thêm / Sửa lịch kiểm tra & thi ── */}
      <Modal
        isOpen={isModalOpen}
        onClose={saving ? () => {} : () => setIsModalOpen(false)}
        title={editingExam ? 'Chỉnh sửa lịch kiểm tra & thi' : 'Thêm lịch kiểm tra & thi mới'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div role="alert" className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-body-sm">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exam-class" className="block text-label-sm font-semibold text-[#334155] mb-1">Lớp học *</label>
              <input
                id="exam-class"
                list="exam-class-list"
                required
                value={form.className}
                onChange={(e) => setForm({ ...form, className: e.target.value })}
                placeholder="VD: 10A1"
                className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-body-sm focus:outline-none focus:border-[#004ac6]"
              />
              <datalist id="exam-class-list">
                {classOptions.map((name) => <option key={name} value={name} />)}
              </datalist>
            </div>

            <div>
              <label htmlFor="exam-subject" className="block text-label-sm font-semibold text-[#334155] mb-1">Môn học *</label>
              <input
                id="exam-subject"
                list="exam-subject-list"
                required
                value={form.subjectName}
                onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
                placeholder="VD: Toán"
                className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-body-sm focus:outline-none focus:border-[#004ac6]"
              />
              <datalist id="exam-subject-list">
                {subjectOptions.map((name) => <option key={name} value={name} />)}
              </datalist>
            </div>

            <div>
              <label htmlFor="exam-type" className="block text-label-sm font-semibold text-[#334155] mb-1">Loại kiểm tra</label>
              <select
                id="exam-type"
                value={form.examType}
                onChange={(e) => setForm({ ...form, examType: e.target.value })}
                className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-body-sm bg-white focus:outline-none focus:border-[#004ac6]"
              >
                {EXAM_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="exam-date" className="block text-label-sm font-semibold text-[#334155] mb-1">Ngày thi *</label>
              <input
                id="exam-date"
                type="date"
                required
                value={form.examDate}
                onChange={(e) => setForm({ ...form, examDate: e.target.value })}
                className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-body-sm focus:outline-none focus:border-[#004ac6]"
              />
            </div>

            <div>
              <label htmlFor="exam-time" className="block text-label-sm font-semibold text-[#334155] mb-1">Giờ bắt đầu</label>
              <input
                id="exam-time"
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-body-sm focus:outline-none focus:border-[#004ac6]"
              />
            </div>

            <div>
              <label htmlFor="exam-duration" className="block text-label-sm font-semibold text-[#334155] mb-1">Thời lượng (phút)</label>
              <input
                id="exam-duration"
                type="number"
                min="15"
                max="180"
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-body-sm focus:outline-none focus:border-[#004ac6]"
              />
            </div>

            <div>
              <label htmlFor="exam-room" className="block text-label-sm font-semibold text-[#334155] mb-1">Phòng thi</label>
              <input
                id="exam-room"
                type="text"
                value={form.room}
                onChange={(e) => setForm({ ...form, room: e.target.value })}
                placeholder="VD: P.201"
                className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-body-sm focus:outline-none focus:border-[#004ac6]"
              />
            </div>

            <div>
              <label htmlFor="exam-semester" className="block text-label-sm font-semibold text-[#334155] mb-1">Học kỳ</label>
              <select
                id="exam-semester"
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: e.target.value })}
                className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-body-sm bg-white focus:outline-none focus:border-[#004ac6]"
              >
                <option value="HK1">HK1</option>
                <option value="HK2">HK2</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="exam-note" className="block text-label-sm font-semibold text-[#334155] mb-1">Ghi chú</label>
            <textarea
              id="exam-note"
              rows={2}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Nội dung ôn tập, dụng cụ mang theo..."
              className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-body-sm focus:outline-none focus:border-[#004ac6] resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-[#e2e8f0] text-label-sm font-medium text-[#475569] hover:bg-[#f8fafc] disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-label-sm font-semibold disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[17px]">save</span>
              {saving ? 'Đang lưu...' : (editingExam ? 'Lưu thay đổi' : 'Tạo lịch thi')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

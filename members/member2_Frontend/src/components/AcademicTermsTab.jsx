/**
 * Quản trị danh mục học kỳ ở tầng giao diện React. Nhóm HTQLLH / Codex, 13/12/2026.
 */
import Modal from './shared/Modal.jsx';
import { useState } from 'react';
import { apiClient } from '../api/client.js';
import { useSemester } from '../context/SemesterContext.jsx';

const empty = { schoolYear: '', semester: 'HK1', label: '', startDate: '', endDate: '' };

/**
 * Hiển thị kỳ học và thao tác tạo, sửa, kích hoạt cho BGH.
 * @returns {JSX.Element} Danh sách và biểu mẫu học kỳ.
 */
export default function AcademicTermsTab() {
  const { options, reloadTerms, termError } = useSemester();
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  /**
   * Gửi thay đổi, đồng bộ lại kỳ hiện hành và cập nhật lỗi giao diện.
   * @param {Object} [activate] - Học kỳ được kích hoạt thay cho dữ liệu biểu mẫu.
   * @returns {Promise<void>} Hoàn tất sau khi nạp danh sách.
   */
  async function save(activate) {
    setBusy(true);
    setError('');
    try {
      if (activate) {
        await apiClient('/terms/' + activate.id + '/activate', { method: 'PUT' });
      } else {
        await apiClient('/academic-terms' + (form.id ? '/' + form.id : ''), {
          method: form.id ? 'PUT' : 'POST', body: form,
        });
        setForm(null);
      }
      await reloadTerms(Boolean(activate));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const terms = options.filter((term) => term.id);
  const primary = 'rounded-lg bg-[#004ac6] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50';
  const secondary = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50';
  const input = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal focus:border-blue-500';
  const alert = 'rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800';
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-elevation-1">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
      <div><h2 className="text-lg font-semibold text-slate-900">Năm học và học kỳ</h2>
        <p className="text-sm text-slate-500">{terms.length} học kỳ</p></div>
      <button type="button" className={primary} onClick={() => { setError(''); setForm(empty); }}>Thêm học kỳ</button>
    </header>
    {termError && <div role="alert" className={alert}>Không tải được danh mục học kỳ. <button
      type="button" className="underline" onClick={() => reloadTerms()}>Thử lại</button></div>}
    {error && !form && <p role="alert" className={alert}>{error}</p>}
    {terms.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>
        {['Học kỳ', 'Thời gian', 'Trạng thái', 'Thao tác'].map((label) =>
          <th key={label} className="px-5 py-3 font-medium">{label}</th>)}
      </tr></thead><tbody className="divide-y divide-slate-100">
      {terms.map((term) => <tr key={term.id} className="hover:bg-slate-50">
        <td className="px-5 py-4 font-semibold text-slate-900">{term.label}</td>
        <td className="whitespace-nowrap px-5 py-4 text-slate-600">{term.startDate.split('-').reverse().join('/')} – {term.endDate.split('-').reverse().join('/')}</td>
        <td className="px-5 py-4"><span className={term.isCurrent
          ? 'whitespace-nowrap rounded-full bg-green-50 px-3 py-1 text-green-700'
          : 'whitespace-nowrap rounded-full bg-slate-100 px-3 py-1 text-slate-600'}>
          {term.isCurrent ? 'Hiện hành' : term.status === 'CLOSED' ? 'Đã đóng' : 'Chưa kích hoạt'}</span></td>
        <td className="px-5 py-3"><div className="flex gap-2">
          <button type="button" className={secondary} disabled={busy} onClick={() => { setError(''); setForm(term); }}>Sửa</button>
          {!term.isCurrent && <button type="button" className={secondary} disabled={busy} onClick={() => save(term)}>Kích hoạt</button>}
        </div></td>
      </tr>)}</tbody></table></div> : !termError && <p className="p-6 text-sm text-slate-500">Chưa có học kỳ trong danh mục.</p>}
    {form && <Modal isOpen title={form.id ? 'Chỉnh sửa học kỳ' : 'Thêm học kỳ'} onClose={() => { if (!busy) setForm(null); }}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save(); }}>
        {error && <p className={alert + ' sm:col-span-2'} role="alert">{error}</p>}
        {[
          ['schoolYear', 'Năm học (YYYY-YYYY)', 'text'], ['label', 'Tên hiển thị', 'text'],
          ['startDate', 'Ngày bắt đầu', 'date'], ['endDate', 'Ngày kết thúc', 'date'],
        ].map(([key, label, type]) => <label key={key} className="grid gap-1 text-sm font-medium text-slate-700">{label}
          <input className={input} type={type} required value={form[key]} min={key === 'endDate' ? form.startDate : undefined}
            onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}
        <label className="grid gap-1 text-sm font-medium text-slate-700">Học kỳ
          <select className={input} value={form.semester} onChange={(event) => setForm({ ...form, semester: event.target.value })}>
            <option value="HK1">Học kỳ I</option><option value="HK2">Học kỳ II</option></select></label>
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2">
          <button className={secondary} disabled={busy} type="button" onClick={() => setForm(null)}>Hủy</button>
          <button className={primary} disabled={busy} type="submit">{busy ? 'Đang lưu…' : 'Lưu học kỳ'}</button>
        </div>
      </form></Modal>}
  </section>;
}

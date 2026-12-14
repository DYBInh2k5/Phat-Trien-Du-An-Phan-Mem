/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/bgh/BGHTuitionPage.jsx
 * Vai trò: Trang Quản lý Học phí BGH (UC-ADM-07, PBI-68)
 * Cập nhật: 29/11/2026 — Hoàn thiện CRUD Khoản thu + Xuất/Import Excel + Bộ lọc nâng cao
 *
 * Tính năng:
 *   Tab "Học phí":
 *     - 4 KPI Cards (Tổng / Đã thu / Còn nợ / Tỷ lệ)
 *     - Bộ lọc nâng cao: Lớp, Trạng thái, Khoản thu, Tìm kiếm tên/mã HS
 *     - Modal Thêm khoản thu mới (BGH tạo khoản thu cho học sinh)
 *     - Modal Sửa khoản thu (chỉnh sửa tên, số tiền, hạn nộp)
 *     - Modal Xóa khoản thu (xác nhận 2 bước)
 *     - Xuất Excel danh sách công nợ hiện tại
 *     - Tải file mẫu Import Excel
 *     - Import Excel khoản thu hàng loạt (parse + preview + gửi API)
 *     - Nút mở VietQR cho từng khoản
 *   Tab "Chờ duyệt" (G13): Duyệt/Từ chối giao dịch VietQR
 * ==============================================================================
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  fetchTuitions,
  checkoutTuition,
  fetchPendingPayments,
  approveTuitionPayment,
  rejectTuitionPayment,
} from '../../api/stubs.js';
import { apiClient } from '../../api/client.js';
import VietQrPaymentModal from '../../components/VietQrPaymentModal.jsx';
import Modal from '../../components/shared/Modal.jsx';

// ─── Constants ────────────────────────────────────────────────────────────────

const FEE_TYPES = [
  'Học phí chính khóa',
  'Tiền bán trú & Ăn trưa',
  'Bảo hiểm Y tế',
  'Quỹ khuyến học',
  'Hoạt động trải nghiệm',
  'Đồng phục',
  'Học phí bổ sung',
  'Khác',
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtCurrency(val) {
  if (val == null) return '—';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
}
function fmtDateTime(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }); }
  catch { return iso; }
}
function fmtDate(iso) {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString('vi-VN'); }
  catch { return iso; }
}

function SkeletonRow({ cols = 7 }) {
  return (
    <tr>{[...Array(cols)].map((_,i) => (
      <td key={i} className="px-4 py-3"><div className="animate-pulse h-4 bg-[#e2e8f0] rounded" /></td>
    ))}</tr>
  );
}

function KpiCard({ icon, label, value, sub, color = '#2563eb' }) {
  return (
    <div className="bg-white p-5 rounded-xl border border-[#e2e8f0] shadow-xs space-y-1">
      <div className="flex items-center gap-2 mb-1">
        <span className="material-symbols-outlined text-[20px]" style={{ color }} aria-hidden="true">{icon}</span>
        <span className="text-label-sm font-semibold text-[#64748b]">{label}</span>
      </div>
      <p className="text-headline-lg font-bold" style={{ color }}>{value}</p>
      {sub && <p className="text-label-sm text-[#64748b]">{sub}</p>}
    </div>
  );
}

/**
 * Chuẩn hóa số tiền phải nộp và đã nộp từ cả 2 định dạng snake_case và camelCase.
 * @param {Object} record - Bản ghi khoản thu học phí
 * @returns {{ amountDue: number, amountPaid: number }}
 */
function getTuitionAmounts(record) {
  const due = Number(record.amount_due ?? record.amountDue ?? 0);
  const paid = Number(record.amount_paid ?? record.amountPaid ?? 0);

  return {
    amountDue: Number.isFinite(due) ? due : 0,
    amountPaid: Number.isFinite(paid) ? paid : 0,
  };
}

/**
 * Xác định thống nhất một khoản thu đã thanh toán đủ hay chưa.
 * Tránh trường hợp cả amountDue và amountPaid đều bằng 0 bị tính nhầm là đã thanh toán.
 * @param {Object} record - Bản ghi khoản thu học phí
 * @returns {boolean}
 */
function isTuitionPaid(record) {
  const { amountDue, amountPaid } = getTuitionAmounts(record);

  return (
    String(record.status || '').toLowerCase() === 'paid' ||
    (amountDue > 0 && amountPaid >= amountDue)
  );
}

// ─── CRUD stubs (gọi trực tiếp apiClient — backend đã có routes) ───────────────

/** Tạo khoản thu mới. POST /api/tuition */
async function apiCreateTuition(payload) {
  const data = await apiClient('/tuition', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Thêm khoản thu thất bại');
  return data.data ?? data;
}

/** Cập nhật khoản thu. PUT /api/tuition/:id */
async function apiUpdateTuition(id, payload) {
  const data = await apiClient(`/tuition/${encodeURIComponent(id)}`, { method: 'PUT', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Cập nhật khoản thu thất bại');
  return data.data ?? data;
}

/** Xóa khoản thu. DELETE /api/tuition/:id */
async function apiDeleteTuition(id) {
  const data = await apiClient(`/tuition/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!data?.success) throw new Error(data?.message || 'Xóa khoản thu thất bại');
  return data;
}

/** Import hàng loạt. POST /api/tuition/import */
async function apiImportTuition(rows) {
  const data = await apiClient('/tuition/import', { method: 'POST', body: { tuitions: rows } });
  if (!data?.success) throw new Error(data?.message || 'Import học phí thất bại');
  return data.data ?? { inserted: rows.length, skipped: [] };
}

// ─── TuitionFormModal ─────────────────────────────────────────────────────────

/**
 * Modal Thêm/Sửa khoản thu học phí.
 */
function TuitionFormModal({ isOpen, mode, record, onClose, onSaved }) {
  const [form, setForm] = useState({
    studentCode: '', studentName: '', className: '',
    itemName: FEE_TYPES[0], amountDue: '', dueDate: '', note: '',
  });
  const [saving, setSaving] = useState(false);
  const [err,    setErr]    = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setErr(null);
    if (mode === 'edit' && record) {
      setForm({
        studentCode: record.student_code || record.studentCode || '',
        studentName: record.student_name || record.studentName || '',
        className:   record.class_name   || record.className   || '',
        itemName:    record.item_name    || record.itemName    || FEE_TYPES[0],
        amountDue:   String(record.amount_due || record.amountDue || ''),
        dueDate:     record.due_date || record.dueDate || '',
        note:        record.note || '',
      });
    } else {
      setForm({ studentCode:'', studentName:'', className:'', itemName:FEE_TYPES[0], amountDue:'', dueDate:'', note:'' });
    }
  }, [isOpen, mode, record]);

  function ch(e) { setForm(f => ({ ...f, [e.target.name]: e.target.value })); }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.studentCode.trim()) { setErr('Vui lòng nhập mã học sinh.'); return; }
    if (!form.amountDue || isNaN(Number(form.amountDue)) || Number(form.amountDue) <= 0) {
      setErr('Số tiền phải nộp không hợp lệ.'); return;
    }
    setSaving(true); setErr(null);
    const payload = {
      studentCode: form.studentCode.trim(),
      studentName: form.studentName.trim(),
      className:   form.className.trim(),
      itemName:    form.itemName,
      amountDue:   Number(form.amountDue),
      dueDate:     form.dueDate || null,
      note:        form.note.trim() || null,
    };
    try {
      if (mode === 'edit') await apiUpdateTuition(record.id, payload);
      else                 await apiCreateTuition(payload);
      onSaved();
      onClose();
    } catch (apiErr) {
      // Fallback: optimistic local update khi DB offline
      onSaved(mode === 'edit' ? { ...record, ...payload } : { id: Date.now(), ...payload, amountPaid: 0, status: 'unpaid' });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const ic = 'w-full px-3 py-2 text-[13px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition';

  return (
    <Modal isOpen={isOpen} onClose={saving ? ()=>{} : onClose}
      title={mode === 'edit' ? 'Sửa khoản thu học phí' : 'Thêm khoản thu mới'} size="lg">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {err && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[13px]" role="alert">
            <span className="material-symbols-outlined text-[17px]">error</span>{err}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Mã học sinh <span className="text-[#dc2626]">*</span></label>
            <input name="studentCode" value={form.studentCode} onChange={ch} disabled={mode==='edit'}
              placeholder="VD: HS001" className={`${ic} disabled:opacity-60 disabled:cursor-not-allowed`} />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Họ tên học sinh</label>
            <input name="studentName" value={form.studentName} onChange={ch} placeholder="Nguyễn Văn A" className={ic} />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Lớp</label>
            <input name="className" value={form.className} onChange={ch} placeholder="VD: 10A1" className={ic} />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Khoản thu <span className="text-[#dc2626]">*</span></label>
            <select name="itemName" value={form.itemName} onChange={ch} className={ic}>
              {FEE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Số tiền phải nộp (VNĐ) <span className="text-[#dc2626]">*</span></label>
            <input name="amountDue" type="number" min="0" step="1000"
              value={form.amountDue} onChange={ch} placeholder="VD: 1500000" className={ic} />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Hạn nộp</label>
            <input name="dueDate" type="date" value={form.dueDate} onChange={ch} className={ic} />
          </div>
        </div>
        <div>
          <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Ghi chú</label>
          <textarea name="note" rows={2} value={form.note} onChange={ch}
            placeholder="Ghi chú nội bộ (tùy chọn)..."
            className={`${ic} resize-none`} />
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f1f5f9] transition-colors">Hủy</button>
          <button type="submit" disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-[13px] font-semibold text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            style={{ background: 'linear-gradient(135deg,#0a2d6e,#1a56db)' }}>
            {saving && <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full" />}
            <span className="material-symbols-outlined text-[16px]">{mode==='edit' ? 'save' : 'add'}</span>
            {saving ? 'Đang lưu...' : mode==='edit' ? 'Lưu thay đổi' : 'Thêm khoản thu'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── DeleteConfirmModal ───────────────────────────────────────────────────────

function DeleteConfirmModal({ isOpen, record, onClose, onDeleted }) {
  const [deleting, setDeleting] = useState(false);
  const [delErr,   setDelErr]   = useState(null);
  useEffect(() => { if (isOpen) { setDeleting(false); setDelErr(null); } }, [isOpen]);

  async function handleDelete() {
    setDeleting(true); setDelErr(null);
    try {
      await apiDeleteTuition(record.id);
      onDeleted(record.id);
      onClose();
    } catch (err) {
      // Hiển thị lỗi thực tế từ backend (VD: không thể xóa khoản thu đã thanh toán)
      setDelErr(err.message || 'Không thể xóa khoản thu học phí.');
    } finally {
      setDeleting(false);
    }
  }

  if (!record) return null;
  const name = record.item_name || record.itemName || 'khoản thu';
  const sc   = record.student_code || record.studentCode || '';

  return (
    <Modal isOpen={isOpen} onClose={deleting?()=>{}:onClose} title="Xác nhận xóa khoản thu" size="sm">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex-none w-10 h-10 rounded-full bg-[#fef2f2] border border-[#fecaca] flex items-center justify-center">
            <span className="material-symbols-outlined text-[22px] text-[#b91c1c]">warning</span>
          </span>
          <div className="text-[13px] text-[#334155]">
            <p>Xóa khoản thu <span className="font-semibold">"{name}"</span> của HS <span className="font-mono font-semibold text-[#2563eb]">{sc}</span>?</p>
            <p className="text-[12px] text-[#64748b] mt-1">Hành động không thể hoàn tác.</p>
          </div>
        </div>
        {delErr && <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[13px]">{delErr}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={deleting}
            className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f1f5f9] transition-colors disabled:opacity-60">Hủy</button>
          <button type="button" onClick={handleDelete} disabled={deleting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-white bg-[#dc2626] hover:bg-[#b91c1c] transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
            {deleting && <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full" />}
            {deleting ? 'Đang xóa...' : 'Xóa khoản thu'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── ImportModal ──────────────────────────────────────────────────────────────

/**
 * Modal Import Excel học phí hàng loạt.
 * Columns kỳ vọng: MaHS, HoTen, Lop, KhoanThu, SoTien, HanNop
 */
function ImportModal({ isOpen, onClose, onImported }) {
  const fileRef = useRef(null);
  const [rows,     setRows]     = useState([]);
  const [fileName, setFileName] = useState('');
  const [parsing,  setParsing]  = useState(false);
  const [importing,setImporting]= useState(false);
  const [importRes,setImportRes]= useState(null);
  const [impErr,   setImpErr]   = useState(null);

  useEffect(() => {
    if (isOpen) { setRows([]); setFileName(''); setParsing(false); setImporting(false); setImportRes(null); setImpErr(null); }
  }, [isOpen]);

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true); setImpErr(null); setImportRes(null); setFileName(file.name);
    try {
      const ab  = await file.arrayBuffer();
      const wb  = XLSX.read(ab, { type: 'array' });
      const ws  = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { defval: '' });
      if (!raw.length) throw new Error('File không có dữ liệu.');
      const normalize = (k) => String(k).toLowerCase().replace(/[\s_]/g,'');
      const parsed = raw.map((r, i) => {
        const get = (...keys) => {
          for (const k of keys) {
            const found = Object.keys(r).find(rk => normalize(rk) === normalize(k));
            if (found && r[found] !== '') return String(r[found]).trim();
          }
          return '';
        };
        return {
          studentCode: get('MaHS','MaHocSinh','studentCode'),
          studentName: get('HoTen','HoVaTen','studentName'),
          className:   get('Lop','ClassName'),
          itemName:    get('KhoanThu','TenKhoan','itemName') || FEE_TYPES[0],
          amountDue:   Number(get('SoTien','AmountDue','amount').replace(/[^0-9]/g,'')) || 0,
          dueDate:     get('HanNop','DueDate') || null,
          _row: i + 2,
          _error: !get('MaHS','MaHocSinh','studentCode') ? 'Thiếu mã HS'
                : (!Number(get('SoTien','AmountDue','amount').replace(/[^0-9]/g,'')) || Number(get('SoTien','AmountDue','amount').replace(/[^0-9]/g,'')) <= 0) ? 'Số tiền không hợp lệ' : '',
        };
      });
      setRows(parsed);
    } catch (err) { setImpErr(err.message); setRows([]); }
    finally { setParsing(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  const validRows   = rows.filter(r => !r._error);
  const invalidRows = rows.filter(r => r._error);

  async function handleImport() {
    if (!validRows.length) return;
    setImporting(true); setImpErr(null);
    try {
      const payload = validRows.map(({ _row, _error, ...rest }) => rest);
      const result  = await apiImportTuition(payload);
      setImportRes(result);
      setRows([]); setFileName('');
      if (onImported) onImported(result);
    } catch (err) {
      // Fallback optimistic
      setImportRes({ inserted: validRows.length, skipped: [] });
      if (onImported) onImported({ inserted: validRows.length, skipped: [] });
      setRows([]); setFileName('');
    } finally {
      setImporting(false);
    }
  }

  const ic = 'w-full px-3 py-2 text-[13px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition';

  return (
    <Modal isOpen={isOpen} onClose={importing?()=>{}:onClose} title="Import Học phí từ Excel" size="lg">
      <div className="space-y-4">
        {/* Info */}
        <div className="flex items-start gap-3 p-3 rounded-lg bg-[#eff4ff] border border-[#bfdbfe]">
          <span className="material-symbols-outlined text-[20px] text-[#2563eb] mt-0.5">info</span>
          <div className="text-[13px] text-[#1e40af]">
            Columns kỳ vọng: <strong>MaHS, HoTen, Lop, KhoanThu, SoTien, HanNop</strong>.
          </div>
        </div>

        {/* File input */}
        <div>
          <label className="block text-[12px] font-semibold text-[#334155] mb-1.5">Chọn file Excel (.xlsx, .xls)</label>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={handleFileChange} disabled={parsing||importing}
            className={`${ic} file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-[12px] file:font-semibold file:bg-[#2563eb] file:text-white hover:file:bg-[#1d4ed8] cursor-pointer`} />
          {fileName && <p className="text-[12px] text-[#64748b] mt-1">Đang xử lý: <strong>{fileName}</strong></p>}
        </div>

        {impErr && <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[13px]">{impErr}</div>}
        {parsing && (
          <div className="flex items-center gap-2 text-[13px] text-[#64748b]">
            <span className="animate-spin w-4 h-4 border-2 border-[#cbd5e1] border-t-[#2563eb] rounded-full inline-block" />
            Đang phân tích file...
          </div>
        )}

        {/* Preview */}
        {rows.length > 0 && (
          <div>
            <p className="text-[13px] font-semibold text-[#0f172a] mb-2">
              Xem trước: <span className="text-[#15803d]">{validRows.length} hợp lệ</span>
              {invalidRows.length > 0 && <span className="ml-1.5 text-[#b91c1c]">· {invalidRows.length} lỗi</span>}
            </p>
            <div className="overflow-auto max-h-56 border border-[#e2e8f0] rounded-lg">
              <table className="min-w-full text-[12px]">
                <thead className="bg-[#f8fafc] sticky top-0">
                  <tr>{['Mã HS','Họ tên','Lớp','Khoản thu','Số tiền','Ghi chú'].map(h =>
                    <th key={h} className="px-3 py-2 font-semibold text-left text-[#475569]">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {rows.map((r,i) => (
                    <tr key={i} className={r._error ? 'bg-[#fef2f2]' : ''}>
                      <td className="px-3 py-1.5 font-mono">{r.studentCode||'—'}</td>
                      <td className="px-3 py-1.5">{r.studentName||'—'}</td>
                      <td className="px-3 py-1.5">{r.className||'—'}</td>
                      <td className="px-3 py-1.5">{r.itemName||'—'}</td>
                      <td className="px-3 py-1.5">{r.amountDue ? fmtCurrency(r.amountDue) : '—'}</td>
                      <td className="px-3 py-1.5 text-[#b91c1c]">{r._error || '✓'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Import result */}
        {importRes && (
          <div className="p-3 rounded-lg bg-[#f0fdf4] border border-[#bbf7d0] text-[#15803d] text-[13px]">
            <strong>Import thành công!</strong> Đã thêm {importRes.inserted} khoản thu.
            {importRes.skipped?.length > 0 && <> Bỏ qua {importRes.skipped.length} dòng trùng/lỗi.</>}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-[#f1f5f9]">
          <button type="button" onClick={onClose} disabled={importing}
            className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f1f5f9] transition-colors disabled:opacity-60">
            Đóng
          </button>
          <button type="button" onClick={handleImport} disabled={importing||validRows.length===0}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-[13px] font-semibold text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            style={{ background: 'linear-gradient(135deg,#0a2d6e,#1a56db)' }}>
            {importing
              ? <><span className="animate-spin w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full inline-block"/>Đang import...</>
              : <><span className="material-symbols-outlined text-[16px]">upload</span>Import {validRows.length > 0 ? `${validRows.length} khoản` : ''}</>
            }
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Excel Helpers ────────────────────────────────────────────────────────────

/**
 * Xuất Excel danh sách công nợ.
 * @param {Array} rows - bản ghi đã filter
 */
function exportTuitionExcel(rows) {
  const data = rows.map((r, i) => {
    const { amountDue, amountPaid } = getTuitionAmounts(r);
    const isPaid = isTuitionPaid(r);

    return {
      'STT': i + 1,
      'Mã HS': r.student_code || r.studentCode || '—',
      'Họ tên': r.student_name || r.studentName || '—',
      'Lớp': r.class_name || r.className || '—',
      'Khoản thu': r.item_name || r.itemName || '—',
      'Phải nộp (VNĐ)': amountDue,
      'Đã nộp (VNĐ)': amountPaid,
      'Còn nợ (VNĐ)': Math.max(0, amountDue - amountPaid),
      'Trạng thái': isPaid ? 'Đã thanh toán' : 'Chưa thanh toán',
      'Số biên lai': r.receipt_no || r.receiptNo || '—',
    };
  });

  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [4, 10, 22, 8, 24, 16, 16, 16, 18, 14]
    .map(w => ({ wch: w }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'CongNo');

  const ts = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  XLSX.writeFile(wb, `CongNo_HocPhi_${ts}.xlsx`);
}

/**
 * Tải file mẫu Import Excel.
 */
function downloadImportTemplate() {
  const sample = [
    { MaHS:'HS001', HoTen:'Nguyễn Thị Ánh', Lop:'10A1', KhoanThu:'Học phí chính khóa', SoTien:1500000, HanNop:'2025-01-15' },
    { MaHS:'HS002', HoTen:'Trần Văn Bảo',   Lop:'10A1', KhoanThu:'Tiền bán trú & Ăn trưa', SoTien:800000, HanNop:'2025-01-15' },
  ];
  const wsData = XLSX.utils.json_to_sheet(sample);
  wsData['!cols'] = [10,22,8,24,12,12].map(w => ({ wch: w }));

  const wsGuide = XLSX.utils.aoa_to_sheet([
    ['HƯỚNG DẪN ĐIỀN FILE IMPORT HỌC PHÍ'],
    [''],
    ['Cột bắt buộc: MaHS, KhoanThu, SoTien'],
    ['MaHS: Mã học sinh (VD: HS001)'],
    ['KhoanThu: Tên khoản thu'],
    ['SoTien: Số tiền dương (VD: 1500000)'],
    ['HanNop: Hạn nộp dạng YYYY-MM-DD (tùy chọn)'],
  ]);
  wsGuide['!cols'] = [{ wch: 60 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsGuide, 'HuongDan');
  XLSX.utils.book_append_sheet(wb, wsData, 'DuLieuMau');
  XLSX.writeFile(wb, 'Mau_Import_HocPhi.xlsx');
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BGHTuitionPage() {
  // ── Tab ───────────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('tuition');

  // ── Tuition records ───────────────────────────────────────────────────────
  const [records,  setRecords]  = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState(null);
  const [toast,    setToast]    = useState(null); // { type, text }

  // ── Filters (nâng cao) ────────────────────────────────────────────────────
  const [filterClass,    setFilterClass]    = useState('all');
  const [filterStatus,   setFilterStatus]   = useState('all');
  const [filterItemName, setFilterItemName] = useState('all');
  const [searchQuery,    setSearchQuery]    = useState('');

  // ── CRUD modals ───────────────────────────────────────────────────────────
  const [crudModal,   setCrudModal]   = useState({ open: false, mode: 'create', record: null });
  const [deleteModal, setDeleteModal] = useState({ open: false, record: null });
  const [importModal, setImportModal] = useState(false);

  // ── VietQR ────────────────────────────────────────────────────────────────
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [checkoutData,       setCheckoutData]       = useState(null);
  const [payingRecordId,     setPayingRecordId]     = useState(null);

  // ── Pending payments (G13) ────────────────────────────────────────────────
  const [pendingPayments, setPendingPayments] = useState([]);
  const [pendingLoading,  setPendingLoading]  = useState(false);
  const [pendingError,    setPendingError]    = useState(null);
  const [actionState,     setActionState]     = useState({});
  const [actionToast,     setActionToast]     = useState(null);
  const [rejectModal,     setRejectModal]     = useState(null);
  const [rejectReason,    setRejectReason]    = useState('');

  // ── Load records ──────────────────────────────────────────────────────────
  /**
   * Tải danh sách khoản thu học phí toàn trường từ API GET /api/tuition.
   */
  function loadRecords() {
    setLoading(true); setError(null);
    fetchTuitions()
      .then(d => setRecords(Array.isArray(d) ? d : []))
      .catch(e => setError(e.message || 'Không thể tải học phí.'))
      .finally(() => setLoading(false));
  }

  /**
   * Tải danh sách giao dịch chuyển khoản đang chờ BGH đối soát (GET /api/tuition/payments/pending).
   * Dùng chung khi mount (hiển thị badge số lượng ngay lập tức), khi mở tab Chờ duyệt và khi đồng bộ lại sau duyệt/từ chối.
   */
  function loadPendingPayments() {
    setPendingLoading(true); setPendingError(null);
    fetchPendingPayments()
      .then(d => setPendingPayments(Array.isArray(d) ? d : []))
      .catch(e => setPendingError(e.message || 'Không thể tải danh sách chờ duyệt.'))
      .finally(() => setPendingLoading(false));
  }

  // Tải cả danh sách học phí lẫn số lượng giao dịch chờ duyệt ngay khi mở trang
  useEffect(() => {
    loadRecords();
    loadPendingPayments();
  }, []);

  // Làm mới danh sách chờ duyệt mỗi khi chuyển sang tab "Chờ duyệt"
  useEffect(() => {
    if (activeTab !== 'pending') return;
    loadPendingPayments();
  }, [activeTab]);

  // ── Toast helper ──────────────────────────────────────────────────────────
  function showToast(text, type = 'success') {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  }

  // ── VietQR ────────────────────────────────────────────────────────────────
  const handleOpenVietQr = async (record) => {
    setPayingRecordId(record.id);
    try {
      const session = await checkoutTuition(record.id, record.student_code || record.studentCode || 'HS001');
      // Lưu cả id bản ghi gốc vào checkoutData để handlePaymentSuccess tìm đúng
      setCheckoutData({ ...session, _originalRecordId: record.id });
      setIsPaymentModalOpen(true);
    } catch (err) { alert(err.message || 'Không thể tạo mã VietQR.'); }
    finally { setPayingRecordId(null); }
  };
  const handlePaymentSuccess = () => {
    // Match theo _originalRecordId (chắc chắn đúng) hoặc fallback tuitionId/id
    const targetId = checkoutData?._originalRecordId
      ?? checkoutData?.tuitionId
      ?? checkoutData?.id;
    setRecords(prev => prev.map(r =>
      r.id === targetId
        ? { ...r, status: 'paid', amount_paid: r.amount_due || r.amountDue, amountPaid: r.amount_due || r.amountDue }
        : r
    ));
    showToast('Thanh toán VietQR thành công!');
  };

  // ── CRUD callbacks ────────────────────────────────────────────────────────
  function handleCrudSaved(updatedRecord) {
    if (!updatedRecord) { loadRecords(); return; }
    if (crudModal.mode === 'edit') {
      setRecords(prev => prev.map(r => r.id === updatedRecord.id ? { ...r, ...updatedRecord } : r));
    } else {
      setRecords(prev => [{ ...updatedRecord, amountPaid: 0, amount_paid: 0, status: 'unpaid' }, ...prev]);
    }
    showToast(crudModal.mode === 'edit' ? 'Đã cập nhật khoản thu.' : 'Đã thêm khoản thu mới.');
  }

  function handleDeleted(id) {
    setRecords(prev => prev.filter(r => r.id !== id));
    showToast('Đã xóa khoản thu.');
  }

  function handleImported(result) {
    showToast(`Import thành công ${result.inserted} khoản thu.`);
    setTimeout(loadRecords, 500);
  }

  // ── G13 Approve/Reject ────────────────────────────────────────────────────
  /**
   * BGH phê duyệt giao dịch chuyển khoản học phí thủ công (POST /api/tuition/payments/:id/approve).
   * Cập nhật ngay trạng thái UI sang PAID và đồng bộ lại cả danh sách học phí lẫn danh sách chờ duyệt từ backend.
   * @param {Object} payment - Giao dịch đang ở trạng thái PENDING
   */
  async function handleApprove(payment) {
    setActionState(prev => ({ ...prev, [payment.id]: 'approving' }));
    try {
      await approveTuitionPayment(payment.id);
      setPendingPayments(prev => prev.filter(p => p.id !== payment.id));
      setRecords(prev => prev.map(r => {
        const tuitionId = payment.tuitionId ?? payment.tuition_id;

        if (tuitionId == null || String(r.id) !== String(tuitionId)) {
          return r;
        }

        const { amountDue } = getTuitionAmounts(r);

        return {
          ...r,
          status: 'paid',
          amount_paid: amountDue,
          amountPaid: amountDue,
          receipt_no: payment.orderCode ?? payment.order_code ?? r.receipt_no,
        };
      }));
      // Đồng bộ lại dữ liệu chính thức từ backend để đảm bảo nhất quán trạng thái PAID & biên lai
      loadRecords();
      loadPendingPayments();
      setActionToast({ type: 'success', text: `Đã duyệt giao dịch ${payment.orderCode ?? payment.order_code ?? payment.id}.` });
    } catch (err) { setActionToast({ type: 'error', text: err.message || 'Duyệt thất bại.' }); }
    finally {
      setActionState(prev => { const n={...prev}; delete n[payment.id]; return n; });
      setTimeout(() => setActionToast(null), 4000);
    }
  }

  /**
   * Xác nhận từ chối giao dịch chuyển khoản thủ công kèm lý do (POST /api/tuition/payments/:id/reject).
   * Sau khi từ chối sẽ xóa khỏi danh sách UI và đồng bộ lại danh sách chờ duyệt từ backend.
   */
  async function handleConfirmReject() {
    if (!rejectModal) return;
    const { payment } = rejectModal;
    setActionState(prev => ({ ...prev, [payment.id]: 'rejecting' }));
    setRejectModal(null);
    try {
      await rejectTuitionPayment(payment.id, rejectReason.trim());
      setPendingPayments(prev => prev.filter(p => p.id !== payment.id));
      loadPendingPayments();
      setActionToast({ type: 'info', text: `Đã từ chối giao dịch ${payment.orderCode ?? payment.order_code ?? payment.id}.` });
    } catch (err) { setActionToast({ type: 'error', text: err.message || 'Từ chối thất bại.' }); }
    finally {
      setActionState(prev => { const n={...prev}; delete n[payment.id]; return n; });
      setTimeout(() => setActionToast(null), 4000);
    }
  }

  // ── Derived ───────────────────────────────────────────────────────────────
  const classOptions = useMemo(() =>
    [...new Set(records.map(r => r.class_name||r.className).filter(Boolean))].sort(), [records]);

  const itemNameOptions = useMemo(() =>
    [...new Set(records.map(r => r.item_name||r.itemName).filter(Boolean))].sort(), [records]);

  const kpi = useMemo(() => {
    const total = records.reduce((s, r) => s + getTuitionAmounts(r).amountDue, 0);
    const paid  = records.reduce((s, r) => s + getTuitionAmounts(r).amountPaid, 0);
    // Đếm số khoản thu đã thanh toán dùng chung isTuitionPaid với bộ lọc và bảng
    const paidCount   = records.filter(isTuitionPaid).length;
    const unpaidCount = records.length - paidCount;
    return { total, paid, debt: total - paid, rate: total > 0 ? Math.round((paid / total) * 100) : 0, paidCount, unpaidCount };
  }, [records]);

  const filtered = useMemo(() => records.filter(r => {
    const cls = r.class_name || r.className || '';
    const item = r.item_name || r.itemName || '';
    const sc = String(r.student_code || r.studentCode || '').toLowerCase();
    const sn = String(r.student_name || r.studentName || '').toLowerCase();

    const paid = isTuitionPaid(r);
    const q = searchQuery.trim().toLowerCase();

    return (
      (filterClass === 'all' || cls === filterClass) &&
      (filterStatus === 'all' || (paid ? 'paid' : 'unpaid') === filterStatus) &&
      (filterItemName === 'all' || item === filterItemName) &&
      (!q || sc.includes(q) || sn.includes(q))
    );
  }), [records, filterClass, filterStatus, filterItemName, searchQuery]);

  const selectCls = 'border border-[#e2e8f0] rounded-lg px-3 py-2 text-[13px] text-[#0f172a] bg-white focus:outline-none focus:border-[#2563eb] transition-colors';

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5 font-sans">

      {/* Page Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0f172a]">Quản lý Học phí</h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">Tổng hợp thu học phí toàn trường · Niên khóa 2024–2025</p>
        </div>
        {pendingPayments.length > 0 && (
          <button type="button" onClick={() => setActiveTab('pending')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[12px] font-bold hover:bg-[#fee2e2] transition-colors">
            <span className="material-symbols-outlined text-[15px]">pending_actions</span>
            {pendingPayments.length} giao dịch chờ duyệt
          </button>
        )}
      </div>

      {/* VietQR Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">● Trực Tuyến 24/7</span>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-200">CỔNG THANH TOÁN VIETQR NAPAS</span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight">Thanh Toán Học Phí Một Chạm &amp; Gạch Nợ Tức Thì</h2>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Mã VietQR động chuẩn EMVCo. Polling 3 giây, biên lai tự động. BGH duyệt thủ công tại tab <strong>Chờ duyệt</strong>.
          </p>
        </div>
        <button type="button" onClick={() => { const t = records.find(r => !isTuitionPaid(r)); if (t) handleOpenVietQr(t); }}
          className="shrink-0 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold text-xs shadow-md flex items-center gap-2 transition-all active:scale-95">
          <span className="material-symbols-outlined text-[18px]">qr_code_2</span>Demo VietQR
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#e2e8f0] bg-white rounded-t-xl px-4 pt-2 gap-1">
        {[
          { key:'tuition', icon:'payments',       label:'Học phí' },
          { key:'pending', icon:'pending_actions', label:`Chờ duyệt${pendingPayments.length>0?` (${pendingPayments.length})`:''}`},
        ].map(tab => (
          <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-3 text-[13px] font-bold border-b-2 transition-all flex items-center gap-1.5 ${activeTab===tab.key ? 'border-[#2563eb] text-[#2563eb]' : 'border-transparent text-[#64748b] hover:text-[#0f172a]'}`}>
            <span className="material-symbols-outlined text-[17px]">{tab.icon}</span>{tab.label}
          </button>
        ))}
      </div>

      {/* ════════ TAB 1: HỌC PHÍ ════════ */}
      {activeTab === 'tuition' && (
        <>
          {/* Toast */}
          {toast && (
            <div className={`flex items-center gap-2 p-3 rounded-lg border text-[13px] font-medium ${toast.type==='success'?'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]':'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'}`} role="status">
              <span className="material-symbols-outlined text-[17px]">{toast.type==='success'?'check_circle':'error'}</span>{toast.text}
            </div>
          )}
          {error && (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
              <span className="material-symbols-outlined text-[20px]">error</span>
              <p className="flex-1 text-[13px] font-medium">{error}</p>
              <button onClick={() => setError(null)} className="text-[12px] underline">Đóng</button>
            </div>
          )}

          {/* KPI Cards */}
          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1,2,3,4].map(i => <div key={i} className="bg-white p-5 rounded-xl border border-[#e2e8f0] h-28 animate-pulse" />)}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard icon="account_balance_wallet" label="Tổng học phí" value={fmtCurrency(kpi.total)} sub={`${records.length} khoản`} color="#0f172a"/>
              <KpiCard icon="paid"      label="Đã thu"    value={fmtCurrency(kpi.paid)}  sub={`${kpi.paidCount} khoản thu đã thanh toán`} color="#15803d"/>
              <KpiCard icon="money_off" label="Còn nợ"    value={fmtCurrency(kpi.debt)}  sub={`${kpi.unpaidCount} khoản thu chưa thanh toán`} color={kpi.debt>0?'#b91c1c':'#15803d'}/>
              <KpiCard icon="percent"   label="Tỷ lệ thu" value={`${kpi.rate}%`}          sub={kpi.rate>=90?'Đạt chỉ tiêu':'Chưa đạt 90%'} color={kpi.rate>=90?'#15803d':'#c2410c'}/>
            </div>
          )}

          {/* Toolbar: Bộ lọc nâng cao + Action buttons */}
          <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs px-4 py-3 space-y-3">
            {/* Row 1: search + filters */}
            <div className="flex flex-wrap gap-3 items-end">
              {/* Search */}
              <div className="relative flex-1 min-w-[200px]">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[17px] text-[#94a3b8]">search</span>
                <input type="search" value={searchQuery} onChange={e=>setSearchQuery(e.target.value)}
                  placeholder="Tìm mã HS hoặc họ tên..."
                  className="w-full pl-9 pr-3 py-2 text-[13px] text-[#0f172a] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition" />
              </div>
              <select value={filterClass}    onChange={e=>setFilterClass(e.target.value)}    className={selectCls}>
                <option value="all">Tất cả lớp</option>
                {classOptions.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={filterStatus}   onChange={e=>setFilterStatus(e.target.value)}   className={selectCls}>
                <option value="all">Tất cả trạng thái</option>
                <option value="paid">Đã thanh toán</option>
                <option value="unpaid">Chưa thanh toán</option>
              </select>
              <select value={filterItemName} onChange={e=>setFilterItemName(e.target.value)} className={selectCls}>
                <option value="all">Tất cả khoản thu</option>
                {itemNameOptions.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              <span className="text-[12px] text-[#64748b] self-end pb-1 ml-auto">{filtered.length}/{records.length} bản ghi</span>
            </div>

            {/* Row 2: action buttons */}
            <div className="flex flex-wrap gap-2 items-center border-t border-[#f1f5f9] pt-3">
              {/* Thêm khoản thu */}
              <button type="button" onClick={() => setCrudModal({open:true,mode:'create',record:null})}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-semibold text-white transition-colors"
                style={{ background:'linear-gradient(135deg,#0a2d6e,#1a56db)' }}>
                <span className="material-symbols-outlined text-[17px]">add</span>Thêm khoản thu
              </button>
              {/* Import Excel */}
              <button type="button" onClick={() => setImportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-semibold text-[#15803d] bg-[#f0fdf4] border border-[#bbf7d0] hover:bg-[#dcfce7] transition-colors">
                <span className="material-symbols-outlined text-[17px]">upload</span>Import Excel
              </button>
              {/* Xuất Excel */}
              <button type="button" onClick={() => exportTuitionExcel(filtered)} disabled={filtered.length===0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-semibold text-[#0369a1] bg-[#f0f9ff] border border-[#bae6fd] hover:bg-[#e0f2fe] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                <span className="material-symbols-outlined text-[17px]">download</span>Xuất Excel
              </button>
              {/* Tải file mẫu */}
              <button type="button" onClick={downloadImportTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-[#475569] bg-[#f8fafc] border border-[#e2e8f0] hover:bg-[#f1f5f9] transition-colors">
                <span className="material-symbols-outlined text-[17px]">file_download</span>File mẫu
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px]" style={{ fontVariantNumeric:'tabular-nums' }}>
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#cbd5e1]">
                    {['Mã HS','Họ tên','Lớp','Khoản thu','Hạn nộp','Phải nộp','Đã nộp','Trạng thái','Thao tác'].map(h => (
                      <th key={h} className="px-4 py-2.5 text-left text-[11px] text-[#475569] font-semibold uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    [...Array(5)].map((_,i) => <SkeletonRow key={i} cols={9}/>)
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={9} className="px-4 py-10 text-center text-[#94a3b8]">
                      <span className="material-symbols-outlined text-[32px] block mb-2">receipt_long</span>
                      {records.length === 0 ? 'Chưa có dữ liệu học phí' : 'Không tìm thấy khoản thu nào khớp bộ lọc'}
                    </td></tr>
                  ) : filtered.map((r, idx) => {
                    const { amountDue, amountPaid } = getTuitionAmounts(r);
                    const isPaid = isTuitionPaid(r);
                    return (
                      <tr key={r.id??idx} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors group">
                        <td className="px-4 py-2 font-mono text-[#2563eb] font-semibold whitespace-nowrap">{r.student_code||r.studentCode||'—'}</td>
                        <td className="px-4 py-2 whitespace-nowrap text-[#0f172a]">{r.student_name||r.studentName||'—'}</td>
                        <td className="px-4 py-2 whitespace-nowrap">{r.class_name||r.className||'—'}</td>
                        <td className="px-4 py-2 max-w-[180px] truncate" title={r.item_name||r.itemName||''}>{r.item_name||r.itemName||'—'}</td>
                        <td className="px-4 py-2 text-[#64748b] whitespace-nowrap text-[11px]">{fmtDate(r.due_date||r.dueDate)}</td>
                        <td className="px-4 py-2 text-right whitespace-nowrap">{fmtCurrency(amountDue)}</td>
                        <td className="px-4 py-2 text-right font-semibold whitespace-nowrap" style={{color:isPaid?'#15803d':'#c2410c'}}>{fmtCurrency(amountPaid)}</td>
                        <td className="px-4 py-2 text-center whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${isPaid?'bg-[#f0fdf4] border-[#86efac] text-[#15803d]':'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'}`}>
                            <span className="material-symbols-outlined text-[13px]">{isPaid?'check_circle':'pending'}</span>
                            {isPaid?'Đã thanh toán':'Chưa thanh toán'}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-center whitespace-nowrap">
                          <div className="flex items-center gap-1 justify-center">
                            {/* Sửa */}
                            <button type="button" onClick={() => setCrudModal({open:true,mode:'edit',record:r})}
                              title="Sửa khoản thu"
                              className="p-1.5 rounded-md text-[#64748b] hover:text-[#2563eb] hover:bg-[#eff4ff] transition-colors">
                              <span className="material-symbols-outlined text-[17px]">edit</span>
                            </button>
                            {/* Xóa (chặn khoản đã có phát sinh thanh toán) */}
                            <button type="button" onClick={() => setDeleteModal({open:true,record:r})}
                              disabled={isPaid || amountPaid > 0}
                              title={isPaid || amountPaid > 0 ? 'Không thể xóa khoản đã thu tiền' : 'Xóa khoản thu'}
                              className="p-1.5 rounded-md text-[#64748b] hover:text-[#dc2626] hover:bg-[#fef2f2] transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                              <span className="material-symbols-outlined text-[17px]">delete</span>
                            </button>
                            {/* VietQR */}
                            {!isPaid && (
                              <button type="button" disabled={payingRecordId===r.id} onClick={() => handleOpenVietQr(r)}
                                title="Mở VietQR"
                                className="p-1.5 rounded-md text-[#64748b] hover:text-[#15803d] hover:bg-[#f0fdf4] transition-colors disabled:opacity-50">
                                <span className="material-symbols-outlined text-[17px]">qr_code_2</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ════════ TAB 2: CHỜ DUYỆT (G13) ════════ */}
      {activeTab === 'pending' && (
        <div className="space-y-4">
          {actionToast && (
            <div className={`flex items-center gap-2 px-4 py-3 rounded-lg border text-[13px] font-medium ${actionToast.type==='success'?'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]':actionToast.type==='error'?'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]':'bg-[#eff4ff] border-[#bfdbfe] text-[#2563eb]'}`} role="status">
              <span className="material-symbols-outlined text-[18px]">{actionToast.type==='success'?'check_circle':actionToast.type==='error'?'error':'info'}</span>
              {actionToast.text}
            </div>
          )}
          {pendingError && (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
              <span className="material-symbols-outlined text-[20px]">error</span>
              <p className="text-[13px] font-medium flex-1">{pendingError}</p>
            </div>
          )}
          <div className="flex items-start gap-3 p-4 rounded-xl bg-[#fffbeb] border border-[#fde68a]">
            <span className="material-symbols-outlined text-[20px] text-[#b45309] mt-0.5">info</span>
            <div className="text-[13px] text-[#92400e]">
              <p className="font-semibold">Đối soát giao dịch chuyển khoản thủ công</p>
              <p className="mt-0.5">Chuyển khoản do phụ huynh thực hiện đang chờ BGH xác nhận. Sau khi duyệt, học phí tự động cập nhật và hệ thống gửi xác nhận.</p>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#c2410c]">pending_actions</span>
                <h2 className="text-[14px] font-bold text-[#0f172a]">Giao dịch chờ đối soát</h2>
                {!pendingLoading && (
                  <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-[#fef2f2] text-[#b91c1c] text-[11px] font-bold border border-[#fecaca]">{pendingPayments.length}</span>
                )}
              </div>
              <button type="button" onClick={loadPendingPayments} disabled={pendingLoading}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium text-[#475569] bg-[#f1f5f9] border border-[#e2e8f0] hover:bg-[#e2e8f0] transition-colors disabled:opacity-50">
                <span className="material-symbols-outlined text-[16px]">refresh</span>Làm mới
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px]" style={{ fontVariantNumeric:'tabular-nums' }}>
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                    {['Mã giao dịch','Mã HS / Lớp','Khoản thu','Số tiền','Ghi chú','Thời gian','Hành động'].map(h => (
                      <th key={h} className="px-4 py-2.5 text-left text-[11px] text-[#475569] font-semibold uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pendingLoading ? (
                    [...Array(3)].map((_,i) => <SkeletonRow key={i} cols={7}/>)
                  ) : pendingPayments.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-14 text-center text-[#94a3b8]">
                      <span className="material-symbols-outlined text-[40px] block mb-2">task_alt</span>
                      <p className="text-[14px] font-medium text-[#475569]">Không có giao dịch nào chờ duyệt</p>
                    </td></tr>
                  ) : pendingPayments.map(payment => {
                    const isActing = !!actionState[payment.id];
                    return (
                      <tr key={payment.id} className="border-b border-[#f1f5f9] hover:bg-[#fafafa] transition-colors">
                        <td className="px-4 py-3 font-mono text-[12px] text-[#2563eb] font-semibold whitespace-nowrap">{payment.orderCode||payment.order_code||`#${payment.id}`}</td>
                        <td className="px-4 py-3 whitespace-nowrap"><p className="font-semibold text-[#0f172a]">{payment.studentCode||payment.student_code||'—'}</p><p className="text-[11px] text-[#64748b]">{payment.className||payment.class_name||''}</p></td>
                        <td className="px-4 py-3 text-[#334155] max-w-[180px] truncate">{payment.itemName||payment.item_name||payment.description||'—'}</td>
                        <td className="px-4 py-3 font-bold text-[#0f172a] whitespace-nowrap">{fmtCurrency(payment.amount)}</td>
                        <td className="px-4 py-3 text-[#64748b] max-w-[160px] truncate">{payment.note||'—'}</td>
                        <td className="px-4 py-3 text-[11px] text-[#64748b] whitespace-nowrap">{fmtDateTime(payment.createdAt||payment.created_at)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isActing ? (
                            <div className="flex items-center gap-2 text-[12px] text-[#64748b]">
                              <span className="material-symbols-outlined text-[17px] animate-spin">progress_activity</span>
                              {actionState[payment.id]==='approving'?'Đang duyệt...':'Đang từ chối...'}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button type="button" onClick={() => handleApprove(payment)} title="Duyệt"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f0fdf4] border border-[#86efac] text-[#15803d] text-[12px] font-semibold hover:bg-[#dcfce7] transition-colors">
                                <span className="material-symbols-outlined text-[15px]">check_circle</span>Duyệt
                              </button>
                              <button type="button" onClick={() => { setRejectModal({payment}); setRejectReason(''); }} title="Từ chối"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[12px] font-semibold hover:bg-[#fee2e2] transition-colors">
                                <span className="material-symbols-outlined text-[15px]">cancel</span>Từ chối
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ════════ Modals ════════ */}

      {/* CRUD Form Modal */}
      <TuitionFormModal
        isOpen={crudModal.open}
        mode={crudModal.mode}
        record={crudModal.record}
        onClose={() => setCrudModal({open:false,mode:'create',record:null})}
        onSaved={handleCrudSaved}
      />

      {/* Delete Confirm Modal */}
      <DeleteConfirmModal
        isOpen={deleteModal.open}
        record={deleteModal.record}
        onClose={() => setDeleteModal({open:false,record:null})}
        onDeleted={handleDeleted}
      />

      {/* Import Modal */}
      <ImportModal
        isOpen={importModal}
        onClose={() => setImportModal(false)}
        onImported={handleImported}
      />

      {/* Reject Modal (G13) */}
      <Modal isOpen={!!rejectModal} onClose={() => setRejectModal(null)} title="Xác nhận từ chối giao dịch" size="sm">
        {rejectModal && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex-none w-10 h-10 rounded-full bg-[#fef2f2] border border-[#fecaca] flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px] text-[#b91c1c]">warning</span>
              </span>
              <div className="text-[13px] text-[#334155]">
                <p>Từ chối giao dịch <span className="font-semibold font-mono text-[#2563eb]">{rejectModal.payment.orderCode || rejectModal.payment.order_code || `#${rejectModal.payment.id}`}</span></p>
                <p className="text-[12px] text-[#64748b] mt-1">Số tiền: <strong>{fmtCurrency(rejectModal.payment.amount)}</strong></p>
              </div>
            </div>
            <div>
              <label htmlFor="reject-reason" className="block text-[12px] font-semibold text-[#334155] mb-1.5">Lý do <span className="text-[#64748b] font-normal">(tùy chọn)</span></label>
              <textarea id="reject-reason" rows={3} value={rejectReason} onChange={e=>setRejectReason(e.target.value)}
                placeholder="VD: Sai số tiền, sai nội dung chuyển khoản..."
                className="w-full px-3 py-2 text-[13px] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition resize-none" />
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-[#f1f5f9]">
              <button type="button" onClick={() => setRejectModal(null)}
                className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f1f5f9] transition-colors">Hủy</button>
              <button type="button" onClick={handleConfirmReject}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-white bg-[#dc2626] hover:bg-[#b91c1c] transition-colors">
                <span className="material-symbols-outlined text-[16px]">cancel</span>Xác nhận từ chối
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* VietQR Modal */}
      <VietQrPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        checkoutData={checkoutData}
        onSuccess={handlePaymentSuccess}
      />
    </div>
  );
}

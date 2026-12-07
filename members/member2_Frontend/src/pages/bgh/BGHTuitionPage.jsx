/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/bgh/BGHTuitionPage.jsx
 * Vai trò: Trang Quản Lý Học Phí Dành Cho Ban Giám Hiệu (UC-ADM-07 / KAN-160)
 * Kiến trúc: React Component - Presentation Layer
 * Cập nhật: 07/12/2026 (KAN-160 / PBI-43: Bổ sung CRUD khoản thu, Xuất & Import Excel)
 * Chức năng:
 *   - KPI cards: Tổng học phí, Đã thu, Còn nợ, Tỷ lệ thu
 *   - Bảng danh sách học phí với filter theo lớp & trạng thái
 *   - Modal Thêm / Chỉnh sửa khoản thu học phí (POST/PUT /api/tuition)
 *   - Xóa khoản thu chưa thanh toán (DELETE /api/tuition/:id)
 *   - Xuất báo cáo học phí Excel (.xlsx) & Import hàng loạt từ file Excel
 *   - Tích hợp thanh toán VietQR động (VietQrPaymentModal)
 * ==============================================================================
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  fetchTuitions,
  checkoutTuition,
  createTuition,
  updateTuition,
  deleteTuition,
  importTuitions,
} from '../../api/stubs.js';
import {
  exportTuitionsToExcel,
  downloadTuitionImportTemplate,
  parseTuitionImportFile,
} from '../../utils/exportEngine.js';
import VietQrPaymentModal from '../../components/VietQrPaymentModal.jsx';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtCurrency(val) {
  if (val == null) return '—';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
}

function SkeletonRow({ cols = 7 }) {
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

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({ icon, label, value, sub, color = '#2563eb', bgColor = '#eff4ff' }) {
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

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BGHTuitionPage() {
  const [records,        setRecords]        = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [error,          setError]          = useState(null);

  // Filters
  const [filterClass,  setFilterClass]  = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // VietQR Checkout Modal State
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [checkoutData, setCheckoutData] = useState(null);
  const [payingRecordId, setPayingRecordId] = useState(null);

  // State Modal Thêm / Sửa khoản thu học phí (CRUD)
  const [isCrudModalOpen, setIsCrudModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [crudSaving, setCrudSaving] = useState(false);
  const [crudError, setCrudError] = useState('');
  const [formData, setFormData] = useState({
    studentCode: '',
    studentName: '',
    className: '',
    itemName: 'Học phí học kỳ',
    semester: 'HK1',
    schoolYear: '2024-2025',
    amountDue: '',
    amountPaid: '0',
  });

  // State Modal Import Excel hàng loạt
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importRows, setImportRows] = useState([]);
  const [importFileName, setImportFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  /**
   * Tải lại danh sách khoản thu học phí từ API GET /api/tuition
   */
  const loadTuitions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTuitions();
      setRecords(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu học phí. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Mở modal thêm khoản thu học phí mới
   */
  const handleOpenCreateModal = () => {
    setEditingRecord(null);
    setCrudError('');
    setFormData({
      studentCode: '',
      studentName: '',
      className: '',
      itemName: 'Học phí học kỳ',
      semester: 'HK1',
      schoolYear: '2024-2025',
      amountDue: '',
      amountPaid: '0',
    });
    setIsCrudModalOpen(true);
  };

  /**
   * Mở modal chỉnh sửa khoản thu học phí hiện có
   * @param {Object} record - Bản ghi học phí cần chỉnh sửa
   */
  const handleOpenEditModal = (record) => {
    setEditingRecord(record);
    setCrudError('');
    setFormData({
      studentCode: record.student_code || record.studentCode || '',
      studentName: record.student_name || record.studentName || '',
      className:   record.class_name   || record.className   || '',
      itemName:    record.item_name    || record.itemName    || 'Học phí học kỳ',
      semester:    record.semester     || 'HK1',
      schoolYear:  record.school_year  || record.schoolYear  || '2024-2025',
      amountDue:   String(record.amount_due  ?? record.amountDue  ?? ''),
      amountPaid:  String(record.amount_paid ?? record.amountPaid ?? '0'),
    });
    setIsCrudModalOpen(true);
  };

  /**
   * Lưu khoản thu (tạo mới hoặc cập nhật) lên Backend
   * @param {import('react').FormEvent} e
   */
  const handleSaveTuition = async (e) => {
    e.preventDefault();
    setCrudError('');

    const amountDue = parseFloat(formData.amountDue);
    const amountPaid = parseFloat(formData.amountPaid || '0');
    if (!formData.studentCode.trim()) {
      setCrudError('Vui lòng nhập mã học sinh.');
      return;
    }
    if (!Number.isFinite(amountDue) || amountDue <= 0) {
      setCrudError('Số tiền phải nộp phải lớn hơn 0.');
      return;
    }

    setCrudSaving(true);
    try {
      const payload = {
        studentCode: formData.studentCode.trim().toUpperCase(),
        studentName: formData.studentName.trim() || undefined,
        className:   formData.className.trim() || undefined,
        itemName:    formData.itemName.trim() || 'Học phí học kỳ',
        semester:    formData.semester,
        schoolYear:  formData.schoolYear.trim() || '2024-2025',
        amountDue,
        amountPaid:  Number.isFinite(amountPaid) && amountPaid >= 0 ? amountPaid : 0,
      };

      if (editingRecord?.id) {
        await updateTuition(editingRecord.id, payload);
      } else {
        await createTuition(payload);
      }

      setIsCrudModalOpen(false);
      await loadTuitions();
    } catch (err) {
      setCrudError(err.message || 'Không thể lưu khoản thu học phí.');
    } finally {
      setCrudSaving(false);
    }
  };

  /**
   * Xóa khoản thu học phí (có xác nhận và chặn khoản thu đã thanh toán)
   * @param {Object} record - Bản ghi học phí cần xóa
   */
  const handleDeleteTuition = async (record) => {
    const code = record.student_code || record.studentCode || 'HS';
    const item = record.item_name || record.itemName || 'khoản thu';
    if (!window.confirm(`Xác nhận xóa "${item}" của học sinh ${code}?`)) return;

    setDeletingId(record.id);
    setError(null);
    try {
      await deleteTuition(record.id);
      await loadTuitions();
    } catch (err) {
      setError(err.message || 'Không thể xóa khoản thu học phí.');
    } finally {
      setDeletingId(null);
    }
  };

  /**
   * Xử lý chọn file Excel và parse dữ liệu xem trước khi Import
   * @param {import('react').ChangeEvent<HTMLInputElement>} e
   */
  const handleSelectImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    setImportResult(null);
    setImportFileName(file.name);
    try {
      const parsed = await parseTuitionImportFile(file);
      setImportRows(parsed);
    } catch (err) {
      setImportRows([]);
      setImportError(err.message || 'Không thể đọc file Excel.');
    }
  };

  /**
   * Gửi danh sách dòng hợp lệ từ Excel lên API POST /api/tuition/import
   */
  const handleConfirmImport = async () => {
    const validRows = importRows.filter((r) => !r._error);
    if (validRows.length === 0) {
      setImportError('Không có dòng hợp lệ nào để import.');
      return;
    }

    setImporting(true);
    setImportError('');
    try {
      const res = await importTuitions(validRows);
      setImportResult(res);
      await loadTuitions();
    } catch (err) {
      setImportError(err.message || 'Import khoản thu thất bại.');
    } finally {
      setImporting(false);
    }
  };

  // ── Mở modal thanh toán VietQR cho một bản ghi học phí ─────────────────────
  const handleOpenVietQr = async (record) => {
    setPayingRecordId(record.id);
    try {
      const tuitionId = record.id;
      const studentCode = record.student_code || record.studentCode || 'HS001';
      const session = await checkoutTuition(tuitionId, studentCode);
      setCheckoutData(session);
      setIsPaymentModalOpen(true);
    } catch (err) {
      alert(err.message || 'Không thể tạo mã VietQR cho khoản học phí này.');
    } finally {
      setPayingRecordId(null);
    }
  };

  // ── Nút dùng thử nhanh VietQR cho BGH/Tester ───────────────────────────────
  const handleQuickDemoVietQr = () => {
    const target = records.find(r => r.status !== 'paid' && (parseFloat(r.amount_paid || 0) < parseFloat(r.amount_due || 0))) || records[0];
    if (target) {
      handleOpenVietQr(target);
    }
  };

  const handlePaymentSuccess = (res) => {
    // Cập nhật trạng thái tức thì trên UI
    setRecords((prev) =>
      prev.map((r) =>
        r.id === checkoutData?.tuitionId
          ? { ...r, status: 'paid', amount_paid: r.amount_due, receipt_no: res.receiptNo }
          : r
      )
    );
  };

  // ── Fetch on mount ────────────────────────────────────────────────────────
  useEffect(() => {
    loadTuitions();
  }, [loadTuitions]);

  // ── Derived: class list ───────────────────────────────────────────────────
  const classOptions = useMemo(() => {
    const names = [...new Set(records.map((r) => r.class_name || r.className).filter(Boolean))].sort();
    return names;
  }, [records]);

  // ── Derived: KPIs ────────────────────────────────────────────────────────
  const kpi = useMemo(() => {
    const total   = records.reduce((s, r) => s + (parseFloat(r.amount_due  || r.amountDue  || 0)), 0);
    const paid    = records.reduce((s, r) => s + (parseFloat(r.amount_paid || r.amountPaid || 0)), 0);
    const debt    = total - paid;
    const rate    = total > 0 ? Math.round((paid / total) * 100) : 0;
    return { total, paid, debt, rate };
  }, [records]);

  // ── Derived: filtered records ─────────────────────────────────────────────
  const filtered = useMemo(() => {
    return records.filter((r) => {
      const cls = r.class_name || r.className || '';
      const due = parseFloat(r.amount_due || r.amountDue || 0);
      const paid = parseFloat(r.amount_paid || r.amountPaid || 0);
      const rawStatus = String(r.status || '').toLowerCase();
      const normalizedStatus = (rawStatus === 'paid' || (due > 0 && paid >= due)) ? 'paid' : 'unpaid';
      const passClass  = filterClass  === 'all' || cls === filterClass;
      const passStatus = filterStatus === 'all' || normalizedStatus === filterStatus;
      return passClass && passStatus;
    });
  }, [records, filterClass, filterStatus]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 font-sans">

      {/* ── Page Header & Công cụ CRUD / Excel (KAN-160) ── */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0f172a]">Quản lý Học phí</h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">
            Tổng hợp tình trạng thu học phí toàn trường — Niên khóa 2024–2025
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportTuitionsToExcel(filtered, { className: filterClass })}
            disabled={loading || filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-[#0f172a] text-label-sm font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px] text-[#15803d]">download</span>
            <span>Xuất Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportRows([]);
              setImportFileName('');
              setImportResult(null);
              setImportError('');
              setIsImportModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-[#0f172a] text-label-sm font-semibold shadow-xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px] text-[#004ac6]">upload_file</span>
            <span>Import Excel</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-label-sm font-semibold shadow-xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Thêm khoản thu</span>
          </button>
        </div>
      </div>

      {/* ── Cổng Thanh Toán VietQR Napas 24/7 Showcase Banner ── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
              ● Trực Tuyến 24/7
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-200">
              CỔNG THANH TOÁN VIETQR NAPAS ĐỐI SOÁT TỰ ĐỘNG
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
            Thanh Toán Học Phí Một Chạm &amp; Gạch Nợ Tức Thì
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl font-normal leading-relaxed">
            Hệ thống tự động sinh mã VietQR động chuẩn EMVCo kèm mã định danh học sinh và số tiền nợ. Polling thời gian thực 3 giây và tự động xuất biên lai điện tử ngay khi tiền về tài khoản nhà trường.
          </p>
        </div>

        <button
          type="button"
          onClick={handleQuickDemoVietQr}
          className="shrink-0 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold text-xs shadow-md shadow-emerald-500/25 flex items-center gap-2 transition-all cursor-pointer active:scale-95"
        >
          <span className="material-symbols-outlined text-[18px]">qr_code_2</span>
          <span>Trải Nghiệm Quét Mã VietQR</span>
        </button>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
          <span className="material-symbols-outlined text-[20px]">error</span>
          <p className="text-body-sm font-medium flex-1">{error}</p>
          <button className="text-label-sm underline hover:no-underline" onClick={() => setError(null)}>Đóng</button>
        </div>
      )}

      {/* ── KPI Cards ── */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map((i) => (
            <div key={i} className="bg-white p-5 rounded-xl border border-[#e2e8f0] shadow-xs space-y-2">
              <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-2/3" />
              <div className="animate-pulse h-8 bg-[#e2e8f0] rounded w-1/2" />
              <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-3/4" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            icon="account_balance_wallet"
            label="Tổng học phí"
            value={fmtCurrency(kpi.total)}
            sub={`${records.length} học sinh`}
            color="#0f172a"
          />
          <KpiCard
            icon="paid"
            label="Đã thu"
            value={fmtCurrency(kpi.paid)}
            sub={`${records.filter((r) => (r.status || '') === 'paid' || parseFloat(r.amount_paid || r.amountPaid || 0) >= parseFloat(r.amount_due || r.amountDue || 1)).length} HS đã thanh toán`}
            color="#15803d"
          />
          <KpiCard
            icon="money_off"
            label="Còn nợ"
            value={fmtCurrency(kpi.debt)}
            sub={`${records.filter((r) => (r.status || '') !== 'paid' && parseFloat(r.amount_paid || r.amountPaid || 0) < parseFloat(r.amount_due || r.amountDue || 1)).length} HS chưa thanh toán`}
            color={kpi.debt > 0 ? '#b91c1c' : '#15803d'}
          />
          <KpiCard
            icon="percent"
            label="Tỷ lệ thu"
            value={`${kpi.rate}%`}
            sub={kpi.rate >= 90 ? 'Đạt chỉ tiêu' : 'Chưa đạt chỉ tiêu 90%'}
            color={kpi.rate >= 90 ? '#15803d' : '#c2410c'}
          />
        </div>
      )}

      {/* ── Filter & Table ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">

        {/* Filter bar */}
        <div className="px-5 py-4 border-b border-[#f1f5f9] flex flex-wrap gap-4 items-end">
          <div className="flex flex-col gap-1.5 min-w-[160px]">
            <label className="text-label-sm font-medium text-[#434655]">Lớp</label>
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all"
            >
              <option value="all">Tất cả lớp</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5 min-w-[180px]">
            <label className="text-label-sm font-medium text-[#434655]">Trạng thái</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="paid">Đã thanh toán</option>
              <option value="unpaid">Chưa thanh toán</option>
            </select>
          </div>

          <p className="text-label-sm text-[#64748b] ml-auto self-end pb-2">
            Hiển thị {filtered.length} / {records.length} bản ghi
          </p>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-body-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#cbd5e1]" style={{ height: '40px' }}>
                <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">Mã HS</th>
                <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">Lớp</th>
                <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">Khoản thu</th>
                <th className="px-4 py-2.5 text-right text-label-sm text-[#475569] font-medium uppercase tracking-wider">Phải nộp</th>
                <th className="px-4 py-2.5 text-right text-label-sm text-[#475569] font-medium uppercase tracking-wider">Đã nộp</th>
                <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Trạng thái</th>
                <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">Số biên lai</th>
                <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Thao tác VietQR</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <>{[1,2,3,4,5,6].map((i) => <SkeletonRow key={i} cols={8} />)}</>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#94a3b8] text-body-sm">
                    <span className="material-symbols-outlined text-[32px] block mb-2">receipt_long</span>
                    Không có dữ liệu học phí
                  </td>
                </tr>
              ) : (
                filtered.map((r, idx) => {
                  const studentCode = r.student_code || r.studentCode || '—';
                  const className   = r.class_name   || r.className   || '—';
                  const itemName    = r.item_name     || r.itemName    || r.feeType || '—';
                  const amountDue   = parseFloat(r.amount_due  || r.amountDue  || 0);
                  const amountPaid  = parseFloat(r.amount_paid || r.amountPaid || 0);
                  const receiptNo   = r.receipt_no    || r.receiptNo   || r.receiptNumber || '—';
                  const isPaid      = String(r.status || '').toLowerCase() === 'paid' || (amountDue > 0 && amountPaid >= amountDue);

                  return (
                    <tr key={r.id ?? idx} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors" style={{ height: '44px' }}>
                      <td className="px-4 py-2 font-mono text-[#004ac6] font-semibold whitespace-nowrap">{studentCode}</td>
                      <td className="px-4 py-2 text-[#334155] whitespace-nowrap">{className}</td>
                      <td className="px-4 py-2 text-[#1e293b] whitespace-nowrap">{itemName}</td>
                      <td className="px-4 py-2 text-right text-[#334155] whitespace-nowrap">{fmtCurrency(amountDue)}</td>
                      <td className="px-4 py-2 text-right whitespace-nowrap font-semibold" style={{ color: isPaid ? '#15803d' : '#c2410c' }}>
                        {fmtCurrency(amountPaid)}
                      </td>
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-label-sm font-medium ${isPaid ? 'bg-[#f0fdf4] border-[#86efac] text-[#15803d]' : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'}`}>
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">{isPaid ? 'check_circle' : 'pending'}</span>
                          {isPaid ? 'Đã thanh toán' : 'Chưa thanh toán'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-[#64748b] text-label-sm whitespace-nowrap">{receiptNo}</td>
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          {!isPaid ? (
                            <button
                              type="button"
                              disabled={payingRecordId === r.id}
                              onClick={() => handleOpenVietQr(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                            >
                              <span className="material-symbols-outlined text-[14px]">qr_code_2</span>
                              <span>{payingRecordId === r.id ? 'Đang tạo...' : 'VietQR'}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-md">
                              <span className="material-symbols-outlined text-[14px]">verified</span>
                              Đã thu
                            </span>
                          )}

                          <button
                            type="button"
                            title="Chỉnh sửa khoản thu"
                            onClick={() => handleOpenEditModal(r)}
                            className="p-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#eff4ff] text-[#004ac6] transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">edit</span>
                          </button>

                          <button
                            type="button"
                            title={isPaid || amountPaid > 0 ? 'Không thể xóa khoản đã thu tiền' : 'Xóa khoản thu'}
                            disabled={isPaid || amountPaid > 0 || deletingId === r.id}
                            onClick={() => handleDeleteTuition(r)}
                            className="p-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#fef2f2] text-[#b91c1c] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Modal Thanh toán VietQR Động ── */}
      <VietQrPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        checkoutData={checkoutData}
        onSuccess={handlePaymentSuccess}
      />

      {/* ── Modal Thêm / Chỉnh sửa Khoản Thu Học Phí (KAN-160) ── */}
      {isCrudModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-[#e2e8f0] shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#e2e8f0] flex items-center justify-between bg-[#f8fafc]">
              <h3 className="text-base font-bold text-[#0f172a]">
                {editingRecord ? 'Chỉnh sửa khoản thu học phí' : 'Thêm khoản thu học phí mới'}
              </h3>
              <button
                type="button"
                onClick={() => setIsCrudModalOpen(false)}
                className="text-[#64748b] hover:text-[#0f172a] cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveTuition} className="p-6 space-y-4">
              {crudError && (
                <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-xs font-medium">
                  {crudError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">Mã học sinh *</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: HS001"
                    value={formData.studentCode}
                    onChange={(e) => setFormData({ ...formData, studentCode: e.target.value })}
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#004ac6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">Lớp</label>
                  <input
                    type="text"
                    placeholder="VD: 10A1 (tự tra nếu trống)"
                    value={formData.className}
                    onChange={(e) => setFormData({ ...formData, className: e.target.value })}
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#004ac6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569] mb-1">Tên khoản thu *</label>
                <input
                  type="text"
                  required
                  placeholder="VD: Học phí HK1 2024-2025"
                  value={formData.itemName}
                  onChange={(e) => setFormData({ ...formData, itemName: e.target.value })}
                  className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#004ac6]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">Học kỳ</label>
                  <select
                    value={formData.semester}
                    onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#004ac6]"
                  >
                    <option value="HK1">HK1</option>
                    <option value="HK2">HK2</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">Năm học</label>
                  <input
                    type="text"
                    placeholder="2024-2025"
                    value={formData.schoolYear}
                    onChange={(e) => setFormData({ ...formData, schoolYear: e.target.value })}
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#004ac6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">Số tiền phải nộp (VNĐ) *</label>
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    required
                    value={formData.amountDue}
                    onChange={(e) => setFormData({ ...formData, amountDue: e.target.value })}
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#004ac6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569] mb-1">Đã nộp ban đầu (VNĐ)</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.amountPaid}
                    onChange={(e) => setFormData({ ...formData, amountPaid: e.target.value })}
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#004ac6]"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCrudModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#cbd5e1] text-sm font-semibold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={crudSaving}
                  className="px-4 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {crudSaving ? 'Đang lưu...' : (editingRecord ? 'Cập nhật' : 'Tạo khoản thu')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Import Hàng Loạt Khoản Thu Từ Excel (KAN-160) ── */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-[#e2e8f0] shadow-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-[#e2e8f0] flex items-center justify-between bg-[#f8fafc]">
              <h3 className="text-base font-bold text-[#0f172a]">Import hàng loạt khoản thu học phí (Excel)</h3>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="text-[#64748b] hover:text-[#0f172a] cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#f8fafc] border border-[#e2e8f0]">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#0f172a]">Bước 1: Tải file mẫu chuẩn hoặc chọn file Excel (.xlsx)</p>
                  <p className="text-xs text-[#64748b]">Cột bắt buộc: MaHocSinh, PhaiNop. Tùy chọn: HoTen, Lop, KhoanThu, HocKy, NamHoc, DaNop.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={downloadTuitionImportTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] text-xs font-semibold text-[#0f172a] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">download</span>
                    Tải file mẫu
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-xs font-semibold text-white cursor-pointer">
                    <span className="material-symbols-outlined text-[16px]">folder_open</span>
                    <span>Chọn file Excel</span>
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      onChange={handleSelectImportFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {importFileName && (
                <p className="text-xs text-[#475569]">
                  File đã chọn: <strong>{importFileName}</strong> ({importRows.length} dòng)
                </p>
              )}

              {importError && (
                <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-xs font-medium">
                  {importError}
                </div>
              )}

              {importResult && (
                <div className="p-3 rounded-lg bg-[#f0fdf4] border border-[#86efac] text-[#15803d] text-xs font-medium">
                  Đã import thành công <strong>{importResult.inserted}</strong> khoản thu.
                  {importResult.skipped?.length > 0 && ` Bỏ qua ${importResult.skipped.length} dòng lỗi.`}
                </div>
              )}

              {importRows.length > 0 && (
                <div className="border border-[#e2e8f0] rounded-xl overflow-x-auto max-h-64">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                      <tr>
                        <th className="px-3 py-2 text-left">Dòng</th>
                        <th className="px-3 py-2 text-left">Mã HS</th>
                        <th className="px-3 py-2 text-left">Khoản thu</th>
                        <th className="px-3 py-2 text-right">Phải nộp</th>
                        <th className="px-3 py-2 text-left">Kiểm tra</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importRows.map((row, idx) => (
                        <tr key={idx} className="border-b border-[#f1f5f9]">
                          <td className="px-3 py-1.5 text-[#64748b]">{row._row}</td>
                          <td className="px-3 py-1.5 font-mono font-semibold">{row.studentCode || '—'}</td>
                          <td className="px-3 py-1.5">{row.itemName}</td>
                          <td className="px-3 py-1.5 text-right">{fmtCurrency(row.amountDue)}</td>
                          <td className="px-3 py-1.5">
                            {row._error ? (
                              <span className="text-[#b91c1c] font-medium">{row._error}</span>
                            ) : (
                              <span className="text-[#15803d] font-medium">Hợp lệ</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#e2e8f0] flex justify-end gap-2 bg-[#f8fafc]">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#cbd5e1] text-sm font-semibold text-[#475569] hover:bg-white cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={importing || importRows.filter((r) => !r._error).length === 0}
                onClick={handleConfirmImport}
                className="px-4 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {importing ? 'Đang import...' : `Import ${importRows.filter((r) => !r._error).length} dòng hợp lệ`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

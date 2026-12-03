/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/bgh/BGHTuitionPage.jsx
 * Vai trò: Trang Quản lý Học phí (UC-ADM-07) + Đối soát Thanh toán VietQR (G13)
 * Jira: PBI-68 / KAN-185
 * Cập nhật: 29/11/2026 — Bổ sung tab "Chờ duyệt" gọi 3 API đối soát:
 *   GET  /api/tuition/payments/pending
 *   POST /api/tuition/payments/:id/approve
 *   POST /api/tuition/payments/:id/reject
 * Chức năng:
 *   Tab "Học phí":   KPI cards, bảng học phí, nút mở VietQR, filter lớp/trạng thái
 *   Tab "Chờ duyệt": danh sách giao dịch chuyển khoản chờ BGH đối soát thủ công,
 *                    nút Duyệt (xanh lá) & Từ chối (đỏ) + modal xác nhận từ chối
 * ==============================================================================
 */

import { useState, useEffect, useMemo } from 'react';
import {
  fetchTuitions,
  checkoutTuition,
  fetchPendingPayments,
  approveTuitionPayment,
  rejectTuitionPayment,
} from '../../api/stubs.js';
import VietQrPaymentModal from '../../components/VietQrPaymentModal.jsx';
import Modal from '../../components/shared/Modal.jsx';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Định dạng số tiền VNĐ.
 * @param {number|string|null} val
 * @returns {string}
 */
function fmtCurrency(val) {
  if (val == null) return '—';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
}

/**
 * Định dạng ngày giờ tiếng Việt.
 * @param {string} iso
 * @returns {string}
 */
function fmtDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  } catch { return iso; }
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

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BGHTuitionPage() {
  // ── Tab state ─────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('tuition'); // 'tuition' | 'pending'

  // ── Tab 1: Học phí ────────────────────────────────────────────────────────
  const [records,       setRecords]       = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [error,         setError]         = useState(null);
  const [filterClass,   setFilterClass]   = useState('all');
  const [filterStatus,  setFilterStatus]  = useState('all');

  // VietQR Modal
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [checkoutData,       setCheckoutData]       = useState(null);
  const [payingRecordId,     setPayingRecordId]     = useState(null);

  // ── Tab 2: Chờ duyệt (G13) ────────────────────────────────────────────────
  const [pendingPayments, setPendingPayments]   = useState([]);
  const [pendingLoading,  setPendingLoading]    = useState(false);
  const [pendingError,    setPendingError]      = useState(null);
  // Map { paymentId → 'approving'|'rejecting'|null } trạng thái per-row
  const [actionState,     setActionState]       = useState({});
  // Toast per-row kết quả
  const [actionToast,     setActionToast]       = useState(null); // { type, text }
  // Modal xác nhận từ chối
  const [rejectModal,     setRejectModal]       = useState(null); // { payment }
  const [rejectReason,    setRejectReason]      = useState('');

  // ── Fetch tuition on mount ─────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchTuitions()
      .then(data => { if (!cancelled) setRecords(Array.isArray(data) ? data : []); })
      .catch(err  => { if (!cancelled) setError(err.message || 'Không thể tải học phí.'); })
      .finally(()  => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  // ── Fetch pending payments khi chuyển sang tab "Chờ duyệt" ────────────────
  useEffect(() => {
    if (activeTab !== 'pending') return;
    let cancelled = false;
    setPendingLoading(true);
    setPendingError(null);
    fetchPendingPayments()
      .then(data => { if (!cancelled) setPendingPayments(Array.isArray(data) ? data : []); })
      .catch(err  => { if (!cancelled) setPendingError(err.message || 'Không thể tải danh sách chờ duyệt.'); })
      .finally(()  => { if (!cancelled) setPendingLoading(false); });
    return () => { cancelled = true; };
  }, [activeTab]);

  // ── VietQR handlers ───────────────────────────────────────────────────────
  const handleOpenVietQr = async (record) => {
    setPayingRecordId(record.id);
    try {
      const session = await checkoutTuition(record.id, record.student_code || record.studentCode || 'HS001');
      setCheckoutData(session);
      setIsPaymentModalOpen(true);
    } catch (err) {
      alert(err.message || 'Không thể tạo mã VietQR.');
    } finally {
      setPayingRecordId(null);
    }
  };

  const handleQuickDemoVietQr = () => {
    const target = records.find(r => r.status !== 'paid') || records[0];
    if (target) handleOpenVietQr(target);
  };

  const handlePaymentSuccess = () => {
    setRecords(prev => prev.map(r =>
      r.id === checkoutData?.tuitionId
        ? { ...r, status: 'paid', amount_paid: r.amount_due }
        : r
    ));
  };

  // ── Approve / Reject handlers (G13) ───────────────────────────────────────

  /**
   * BGH duyệt một giao dịch chuyển khoản.
   * Optimistic: xóa khỏi danh sách ngay, rollback nếu lỗi.
   * @param {Object} payment
   */
  async function handleApprove(payment) {
    setActionState(prev => ({ ...prev, [payment.id]: 'approving' }));
    try {
      await approveTuitionPayment(payment.id);
      // Optimistic: bỏ khỏi danh sách chờ duyệt
      setPendingPayments(prev => prev.filter(p => p.id !== payment.id));
      setActionToast({ type: 'success', text: `Đã duyệt giao dịch ${payment.orderCode ?? payment.id}.` });
      // Cập nhật trạng thái bảng học phí nếu có
      setRecords(prev => prev.map(r =>
        (r.id === payment.tuitionId || r.id === payment.tuition_id)
          ? { ...r, status: 'paid', amount_paid: r.amount_due, receipt_no: payment.orderCode }
          : r
      ));
    } catch (err) {
      setActionToast({ type: 'error', text: err.message || 'Duyệt giao dịch thất bại.' });
    } finally {
      setActionState(prev => { const n = { ...prev }; delete n[payment.id]; return n; });
      setTimeout(() => setActionToast(null), 4000);
    }
  }

  /**
   * Mở modal xác nhận từ chối trước khi gọi API.
   * @param {Object} payment
   */
  function openRejectModal(payment) {
    setRejectModal({ payment });
    setRejectReason('');
  }

  /**
   * Xác nhận từ chối sau khi nhập lý do.
   */
  async function handleConfirmReject() {
    if (!rejectModal) return;
    const { payment } = rejectModal;
    setActionState(prev => ({ ...prev, [payment.id]: 'rejecting' }));
    setRejectModal(null);
    try {
      await rejectTuitionPayment(payment.id, rejectReason.trim());
      setPendingPayments(prev => prev.filter(p => p.id !== payment.id));
      setActionToast({ type: 'info', text: `Đã từ chối giao dịch ${payment.orderCode ?? payment.id}.` });
    } catch (err) {
      setActionToast({ type: 'error', text: err.message || 'Từ chối giao dịch thất bại.' });
    } finally {
      setActionState(prev => { const n = { ...prev }; delete n[payment.id]; return n; });
      setTimeout(() => setActionToast(null), 4000);
    }
  }

  // ── Derived ───────────────────────────────────────────────────────────────
  const classOptions = useMemo(() => {
    return [...new Set(records.map(r => r.class_name || r.className).filter(Boolean))].sort();
  }, [records]);

  const kpi = useMemo(() => {
    const total = records.reduce((s, r) => s + parseFloat(r.amount_due  || r.amountDue  || 0), 0);
    const paid  = records.reduce((s, r) => s + parseFloat(r.amount_paid || r.amountPaid || 0), 0);
    const debt  = total - paid;
    const rate  = total > 0 ? Math.round((paid / total) * 100) : 0;
    return { total, paid, debt, rate };
  }, [records]);

  const filtered = useMemo(() => records.filter(r => {
    const cls    = r.class_name || r.className || '';
    const isPaid = r.status === 'paid' || parseFloat(r.amount_paid || 0) >= parseFloat(r.amount_due || 1);
    const status = isPaid ? 'paid' : 'unpaid';
    return (filterClass  === 'all' || cls    === filterClass)
        && (filterStatus === 'all' || status === filterStatus);
  }), [records, filterClass, filterStatus]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5 font-sans">

      {/* ── Page Header ── */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0f172a]">Quản lý Học phí</h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">
            Tổng hợp thu học phí toàn trường · Niên khóa 2024–2025
          </p>
        </div>
        {/* Badge số chờ duyệt */}
        {pendingPayments.length > 0 && (
          <button type="button" onClick={() => setActiveTab('pending')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[12px] font-bold hover:bg-[#fee2e2] transition-colors">
            <span className="material-symbols-outlined text-[15px]">pending_actions</span>
            {pendingPayments.length} giao dịch chờ duyệt
          </button>
        )}
      </div>

      {/* ── VietQR Banner ── */}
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
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Hệ thống tự động sinh mã VietQR động chuẩn EMVCo. Polling 3 giây, xuất biên lai điện tử khi tiền về. BGH duyệt thủ công các giao dịch chuyển khoản trực tiếp tại tab <strong className="text-white">Chờ duyệt</strong>.
          </p>
        </div>
        <button type="button" onClick={handleQuickDemoVietQr}
          className="shrink-0 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold text-xs shadow-md flex items-center gap-2 transition-all active:scale-95">
          <span className="material-symbols-outlined text-[18px]">qr_code_2</span>
          Trải Nghiệm Quét Mã VietQR
        </button>
      </div>

      {/* ── Tabs ── */}
      <div className="flex border-b border-[#e2e8f0] bg-white rounded-t-xl px-4 pt-2 gap-1">
        {[
          { key: 'tuition', icon: 'payments',       label: 'Học phí' },
          { key: 'pending', icon: 'pending_actions', label: `Chờ duyệt${pendingPayments.length > 0 ? ` (${pendingPayments.length})` : ''}` },
        ].map(tab => (
          <button key={tab.key} type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-3 text-[13px] font-bold border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === tab.key
                ? 'border-[#2563eb] text-[#2563eb]'
                : 'border-transparent text-[#64748b] hover:text-[#0f172a]'
            }`}>
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: HỌC PHÍ                                                      */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'tuition' && (
        <>
          {/* Error */}
          {error && (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
              <span className="material-symbols-outlined text-[20px]">error</span>
              <p className="text-body-sm font-medium flex-1">{error}</p>
              <button className="text-label-sm underline" onClick={() => setError(null)}>Đóng</button>
            </div>
          )}

          {/* KPI Cards */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1,2,3,4].map(i => (
                <div key={i} className="bg-white p-5 rounded-xl border border-[#e2e8f0] shadow-xs space-y-2">
                  <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-2/3" />
                  <div className="animate-pulse h-8 bg-[#e2e8f0] rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard icon="account_balance_wallet" label="Tổng học phí"  value={fmtCurrency(kpi.total)} sub={`${records.length} học sinh`} color="#0f172a" />
              <KpiCard icon="paid"                   label="Đã thu"        value={fmtCurrency(kpi.paid)}  sub={`${records.filter(r => r.status==='paid').length} HS đã thanh toán`} color="#15803d" />
              <KpiCard icon="money_off"              label="Còn nợ"        value={fmtCurrency(kpi.debt)}  sub={`${records.filter(r => r.status!=='paid').length} HS chưa thanh toán`} color={kpi.debt > 0 ? '#b91c1c' : '#15803d'} />
              <KpiCard icon="percent"                label="Tỷ lệ thu"     value={`${kpi.rate}%`}         sub={kpi.rate >= 90 ? 'Đạt chỉ tiêu' : 'Chưa đạt 90%'} color={kpi.rate >= 90 ? '#15803d' : '#c2410c'} />
            </div>
          )}

          {/* Filter + Table */}
          <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-[#f1f5f9] flex flex-wrap gap-4 items-end">
              <div className="flex flex-col gap-1.5 min-w-[160px]">
                <label className="text-label-sm font-medium text-[#434655]">Lớp</label>
                <select value={filterClass} onChange={e => setFilterClass(e.target.value)}
                  className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md bg-white focus:outline-none focus:border-[#2563eb] transition-all">
                  <option value="all">Tất cả lớp</option>
                  {classOptions.map(cls => <option key={cls} value={cls}>{cls}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1.5 min-w-[180px]">
                <label className="text-label-sm font-medium text-[#434655]">Trạng thái</label>
                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                  className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md bg-white focus:outline-none focus:border-[#2563eb] transition-all">
                  <option value="all">Tất cả trạng thái</option>
                  <option value="paid">Đã thanh toán</option>
                  <option value="unpaid">Chưa thanh toán</option>
                </select>
              </div>
              <p className="text-label-sm text-[#64748b] ml-auto self-end pb-2">
                {filtered.length} / {records.length} bản ghi
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-body-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#cbd5e1]">
                    {['Mã HS','Lớp','Khoản thu','Phải nộp','Đã nộp','Trạng thái','Số biên lai','Thao tác'].map(h => (
                      <th key={h} className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    [...Array(5)].map((_, i) => <SkeletonRow key={i} cols={8} />)
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={8} className="px-4 py-10 text-center text-[#94a3b8]">
                      <span className="material-symbols-outlined text-[32px] block mb-2">receipt_long</span>
                      Không có dữ liệu học phí
                    </td></tr>
                  ) : filtered.map((r, idx) => {
                    const amountDue  = parseFloat(r.amount_due  || r.amountDue  || 0);
                    const amountPaid = parseFloat(r.amount_paid || r.amountPaid || 0);
                    const isPaid     = r.status === 'paid' || amountPaid >= amountDue;
                    return (
                      <tr key={r.id ?? idx} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors">
                        <td className="px-4 py-2 font-mono text-[#2563eb] font-semibold whitespace-nowrap">{r.student_code || r.studentCode || '—'}</td>
                        <td className="px-4 py-2 whitespace-nowrap">{r.class_name || r.className || '—'}</td>
                        <td className="px-4 py-2 whitespace-nowrap">{r.item_name || r.itemName || r.feeType || '—'}</td>
                        <td className="px-4 py-2 text-right whitespace-nowrap">{fmtCurrency(amountDue)}</td>
                        <td className="px-4 py-2 text-right font-semibold whitespace-nowrap" style={{ color: isPaid ? '#15803d' : '#c2410c' }}>{fmtCurrency(amountPaid)}</td>
                        <td className="px-4 py-2 text-center whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-label-sm font-medium ${isPaid ? 'bg-[#f0fdf4] border-[#86efac] text-[#15803d]' : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'}`}>
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">{isPaid ? 'check_circle' : 'pending'}</span>
                            {isPaid ? 'Đã thanh toán' : 'Chưa thanh toán'}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-label-sm text-[#64748b] whitespace-nowrap">{r.receipt_no || r.receiptNo || '—'}</td>
                        <td className="px-4 py-2 text-center whitespace-nowrap">
                          {!isPaid ? (
                            <button type="button" disabled={payingRecordId === r.id} onClick={() => handleOpenVietQr(r)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all disabled:opacity-50">
                              <span className="material-symbols-outlined text-[15px]">qr_code_2</span>
                              {payingRecordId === r.id ? 'Đang tạo...' : 'Mở VietQR'}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-md">
                              <span className="material-symbols-outlined text-[14px]">verified</span>
                              Đã thu đủ
                            </span>
                          )}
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

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: CHỜ DUYỆT — G13 (PBI-68 / KAN-185)                          */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'pending' && (
        <div className="space-y-4">
          {/* Toast kết quả duyệt/từ chối */}
          {actionToast && (
            <div className={`flex items-center gap-2 px-4 py-3 rounded-lg border text-[13px] font-medium ${
              actionToast.type === 'success' ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]'
              : actionToast.type === 'error'   ? 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
              : 'bg-[#eff4ff] border-[#bfdbfe] text-[#2563eb]'
            }`} role="status">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {actionToast.type === 'success' ? 'check_circle' : actionToast.type === 'error' ? 'error' : 'info'}
              </span>
              {actionToast.text}
            </div>
          )}

          {/* Error */}
          {pendingError && (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
              <span className="material-symbols-outlined text-[20px]">error</span>
              <p className="text-body-sm font-medium flex-1">{pendingError}</p>
            </div>
          )}

          {/* Info banner */}
          <div className="flex items-start gap-3 p-4 rounded-xl bg-[#fffbeb] border border-[#fde68a]">
            <span className="material-symbols-outlined text-[20px] text-[#b45309] mt-0.5" aria-hidden="true">info</span>
            <div className="text-[13px] text-[#92400e]">
              <p className="font-semibold">Đối soát giao dịch chuyển khoản thủ công</p>
              <p className="mt-0.5">Các giao dịch dưới đây là chuyển khoản ngân hàng do phụ huynh tự thực hiện và <strong>chờ BGH xác nhận</strong>. Sau khi duyệt, trạng thái học phí sẽ chuyển sang "Đã thanh toán" và hệ thống gửi xác nhận tự động.</p>
            </div>
          </div>

          {/* Bảng chờ duyệt */}
          <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[#c2410c]" aria-hidden="true">pending_actions</span>
                <h2 className="text-[14px] font-bold text-[#0f172a]">Giao dịch chờ đối soát</h2>
                {!pendingLoading && (
                  <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-[#fef2f2] text-[#b91c1c] text-[11px] font-bold border border-[#fecaca]">
                    {pendingPayments.length}
                  </span>
                )}
              </div>
              <button type="button"
                onClick={() => { setPendingLoading(true); fetchPendingPayments().then(setPendingPayments).catch(() => {}).finally(() => setPendingLoading(false)); }}
                disabled={pendingLoading}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium text-[#475569] bg-[#f1f5f9] border border-[#e2e8f0] hover:bg-[#e2e8f0] transition-colors disabled:opacity-50">
                <span className="material-symbols-outlined text-[16px]">refresh</span>
                Làm mới
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                    {['Mã giao dịch','Mã HS / Lớp','Khoản thu','Số tiền','Ghi chú phụ huynh','Thời gian','Hành động'].map(h => (
                      <th key={h} className="px-4 py-2.5 text-left text-[11px] text-[#475569] font-semibold uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pendingLoading ? (
                    [...Array(3)].map((_, i) => <SkeletonRow key={i} cols={7} />)
                  ) : pendingPayments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-14 text-center text-[#94a3b8]">
                        <span className="material-symbols-outlined text-[40px] block mb-2">task_alt</span>
                        <p className="text-[14px] font-medium text-[#475569]">Không có giao dịch nào chờ duyệt</p>
                        <p className="text-[12px] mt-1">Tất cả giao dịch đã được đối soát</p>
                      </td>
                    </tr>
                  ) : pendingPayments.map(payment => {
                    const isActing = !!actionState[payment.id];
                    return (
                      <tr key={payment.id} className="border-b border-[#f1f5f9] hover:bg-[#fafafa] transition-colors">
                        <td className="px-4 py-3 font-mono text-[12px] text-[#2563eb] font-semibold whitespace-nowrap">
                          {payment.orderCode || payment.order_code || `#${payment.id}`}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-semibold text-[#0f172a]">{payment.studentCode || payment.student_code || '—'}</p>
                          <p className="text-[11px] text-[#64748b]">{payment.className || payment.class_name || ''}</p>
                        </td>
                        <td className="px-4 py-3 text-[#334155] max-w-[200px] truncate" title={payment.itemName || payment.item_name || ''}>
                          {payment.itemName || payment.item_name || payment.description || '—'}
                        </td>
                        <td className="px-4 py-3 font-bold text-[#0f172a] whitespace-nowrap">
                          {fmtCurrency(payment.amount)}
                        </td>
                        <td className="px-4 py-3 text-[#64748b] max-w-[180px] truncate" title={payment.note || ''}>
                          {payment.note || '—'}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-[#64748b] whitespace-nowrap">
                          {fmtDateTime(payment.createdAt || payment.created_at)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isActing ? (
                            <div className="flex items-center gap-2 text-[12px] text-[#64748b]">
                              <span className="material-symbols-outlined text-[17px] animate-spin">progress_activity</span>
                              {actionState[payment.id] === 'approving' ? 'Đang duyệt...' : 'Đang từ chối...'}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              {/* Nút Duyệt */}
                              <button type="button"
                                onClick={() => handleApprove(payment)}
                                title="Duyệt giao dịch này (xác nhận đã nhận tiền)"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f0fdf4] border border-[#86efac] text-[#15803d] text-[12px] font-semibold hover:bg-[#dcfce7] transition-colors">
                                <span className="material-symbols-outlined text-[15px]">check_circle</span>
                                Duyệt
                              </button>
                              {/* Nút Từ chối */}
                              <button type="button"
                                onClick={() => openRejectModal(payment)}
                                title="Từ chối giao dịch này (sai số tiền, sai nội dung...)"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[12px] font-semibold hover:bg-[#fee2e2] transition-colors">
                                <span className="material-symbols-outlined text-[15px]">cancel</span>
                                Từ chối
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

      {/* ── Modal VietQR ── */}
      <VietQrPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        checkoutData={checkoutData}
        onSuccess={handlePaymentSuccess}
      />

      {/* ── Modal xác nhận Từ chối (G13) ── */}
      <Modal
        isOpen={!!rejectModal}
        onClose={() => setRejectModal(null)}
        title="Xác nhận từ chối giao dịch"
        size="sm"
      >
        {rejectModal && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex-none w-10 h-10 rounded-full bg-[#fef2f2] border border-[#fecaca] flex items-center justify-center" aria-hidden="true">
                <span className="material-symbols-outlined text-[22px] text-[#b91c1c]">warning</span>
              </span>
              <div className="text-[13px] text-[#334155]">
                <p>Từ chối giao dịch <span className="font-semibold font-mono text-[#2563eb]">{rejectModal.payment.orderCode || `#${rejectModal.payment.id}`}</span></p>
                <p className="text-[12px] text-[#64748b] mt-1">Số tiền: <strong>{fmtCurrency(rejectModal.payment.amount)}</strong></p>
              </div>
            </div>
            <div>
              <label htmlFor="reject-reason" className="block text-[12px] font-semibold text-[#334155] mb-1.5">
                Lý do từ chối <span className="text-[#64748b] font-normal">(tùy chọn)</span>
              </label>
              <textarea
                id="reject-reason"
                rows={3}
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="VD: Sai số tiền, sai nội dung chuyển khoản..."
                className="w-full px-3 py-2 text-[13px] border border-[#e2e8f0] rounded-lg bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30 focus:border-[#2563eb] transition resize-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-[#f1f5f9]">
              <button type="button" onClick={() => setRejectModal(null)}
                className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f1f5f9] transition-colors">
                Hủy
              </button>
              <button type="button" onClick={handleConfirmReject}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-semibold text-white bg-[#dc2626] hover:bg-[#b91c1c] transition-colors">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">cancel</span>
                Xác nhận từ chối
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

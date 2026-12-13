/**
 * Quy tắc hiển thị học phí cho BGH, phụ huynh và báo cáo Excel.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 12/12/2026. Tầng giao diện.
 */
export const tuitionStatuses = {
  paid: { label: 'Đã thanh toán', icon: 'check_circle', style: 'bg-[#f0fdf4] border-[#86efac] text-[#15803d]' },
  partial: { label: 'Đóng một phần', icon: 'pending', style: 'bg-[#fff7ed] border-[#fed7aa] text-[#9a3412]' },
  unpaid: { label: 'Chưa thanh toán', icon: 'pending', style: 'bg-[#f1f5f9] border-[#cbd5e1] text-[#475569]' },
  overdue: { label: 'Trễ thanh toán', icon: 'schedule', style: 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]' },
};

/**
 * Đọc trạng thái API và ưu tiên đã thanh toán nếu số tiền đã đủ.
 * @param {Object} row - Khoản thu từ API hoặc DTO báo cáo.
 * @returns {string} Khóa trạng thái để hiển thị.
 */
export function tuitionStatusKey(row) {
  const due = Number(row.amount_due ?? row.amountDue ?? row.amount ?? 0);
  const paid = Number(row.amount_paid ?? row.amountPaid ?? 0);
  const status = String(row.status ?? row.payment_status ?? '').toLowerCase();
  if (due > 0 && paid >= due) return 'paid';
  if (Object.hasOwn(tuitionStatuses, status)) return status;
  return paid > 0 ? 'partial' : 'unpaid';
}

/**
 * Định dạng ngày lịch trực tiếp để không bị lệch do múi giờ trình duyệt.
 * @param {string|null} value - Ngày YYYY-MM-DD.
 * @returns {string} Ngày DD/MM/YYYY hoặc dấu gạch.
 */
export function formatTuitionDueDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return '—';
  return value.slice(0, 10).split('-').reverse().join('/');
}

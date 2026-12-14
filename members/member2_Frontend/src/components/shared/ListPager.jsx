/** Điều hướng danh sách ở tầng React. Nhóm HTQLLH / Codex, 13/12/2026. */
export const PAGE_SIZE = 20;

/**
 * Chuyển trang và thông báo vị trí đang xem cho trình đọc màn hình.
 * @param {Object} props - Trang hiện tại, số bản ghi và hàm đổi trang.
 * @returns {JSX.Element|null} Thanh điều hướng khi có nhiều trang.
 */
export default function ListPager({ page, total, onChange }) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;
  const button = 'rounded-lg border border-slate-200 bg-white px-3 py-2 font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-40';
  return <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-end gap-3 text-sm text-slate-600">
    <button type="button" className={button} disabled={page <= 1} onClick={() => onChange(page - 1)}>Trang trước</button>
    <span aria-live="polite">Trang {page} / {pages}</span>
    <button type="button" className={button} disabled={page >= pages} onClick={() => onChange(page + 1)}>Trang sau</button>
  </nav>;
}

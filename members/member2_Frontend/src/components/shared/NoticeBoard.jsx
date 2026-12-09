/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/components/shared/NoticeBoard.jsx
 * Vai trò: Component Bảng Thông Báo Nội Bộ tái sử dụng (PBI-55 / KAN-172)
 * Kiến trúc: Clean Architecture - UI Presentation Layer
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 09/12/2026
 * ==============================================================================
 */

const PRIORITY_STYLES = {
  HIGH:   'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]',
  MEDIUM: 'bg-[#fff7ed] text-[#c2410c] border-[#fed7aa]',
  NORMAL: 'bg-[#eff4ff] text-[#1d4ed8] border-[#bfdbfe]',
};

/**
 * Hiển thị danh sách thông báo quan trọng của nhà trường trên Dashboard.
 * @param {Object} props
 * @param {string} [props.title='Bảng thông báo nội bộ'] - Tiêu đề widget
 * @param {Array<{ id: string|number, title: string, date: string, tag?: string, priority?: 'HIGH'|'MEDIUM'|'NORMAL' }>} [props.notices=[]]
 * @returns {JSX.Element}
 */
export default function NoticeBoard({ title = 'Bảng thông báo nội bộ', notices = [] }) {
  return (
    <section className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-title-sm font-semibold text-[#0f172a]">{title}</h3>
        <span className="text-label-sm text-[#64748b]">{notices.length} mục</span>
      </div>
      {notices.length === 0 ? (
        <p className="text-body-sm text-[#64748b]">Chưa có thông báo mới.</p>
      ) : (
        <ul className="divide-y divide-[#f1f5f9]">
          {notices.map((item) => {
            const tone = PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.NORMAL;
            return (
              <li key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-body-sm font-medium text-[#0f172a] truncate">{item.title}</p>
                  <p className="text-label-sm text-[#64748b] mt-0.5">{item.date}</p>
                </div>
                {item.tag && (
                  <span className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${tone}`}>
                    {item.tag}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

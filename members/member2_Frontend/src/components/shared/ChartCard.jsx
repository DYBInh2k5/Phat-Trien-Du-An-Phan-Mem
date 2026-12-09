/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/components/shared/ChartCard.jsx
 * Vai trò: Component khung chứa biểu đồ tái sử dụng (PBI-55 / KAN-172)
 * Kiến trúc: Clean Architecture - UI Presentation Layer
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 09/12/2026
 * ==============================================================================
 */

/**
 * Khung chứa biểu đồ chuẩn hóa tiêu đề, mô tả phụ, hành động góc phải và nội dung biểu đồ.
 * @param {Object} props
 * @param {string} props.title - Tiêu đề biểu đồ
 * @param {string} [props.subtitle] - Mô tả ngắn dưới tiêu đề
 * @param {import('react').ReactNode} [props.action] - Nút hoặc badge ở góc trên phải
 * @param {import('react').ReactNode} props.children - Nội dung biểu đồ (Recharts ResponsiveContainer...)
 * @returns {JSX.Element}
 */
export default function ChartCard({ title, subtitle, action, children }) {
  return (
    <section className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-title-sm font-semibold text-[#0f172a]">{title}</h3>
          {subtitle && <p className="text-label-sm text-[#64748b] mt-0.5">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="w-full">{children}</div>
    </section>
  );
}

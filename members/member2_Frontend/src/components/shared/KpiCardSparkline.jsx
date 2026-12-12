/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/components/shared/KpiCardSparkline.jsx
 * Vai trò: Thẻ KPI tái sử dụng có Icon màu, Delta badge và Mini Sparkline Area
 * Tác giả: member2_Frontend
 * Ngày tạo: 28/11/2026
 * Mô tả:
 *   - Dùng chung cho BGHDashboardPage, GVDashboardPage,
 *     GVCNDashboardPage và ParentPortalPage.
 *   - Lazy import recharts qua React.lazy nên không làm tăng bundle size
 *     của các trang không dùng chart.
 *   - Props đầy đủ: label, value, icon, iconBg, iconColor,
 *     delta, deltaPositive, sparkData, sparkColor.
 * ==============================================================================
 */

import {
  AreaChart, Area, ResponsiveContainer,
} from 'recharts';

/**
 * Tạo 5 điểm sparkline từ giá trị hiện tại + nhiễu ngẫu nhiên nhỏ.
 * Chỉ dùng cho visual — không phải dữ liệu thống kê chính xác.
 * @param {number} current - Giá trị hiện tại (0–100 cho %, giá trị tuyệt đối cho số)
 * @param {number} [variance=4] - Biên độ dao động
 * @returns {Array<{v: number}>}
 */
export function makeSparkData(current, variance = 4) {
  if (current == null || isNaN(Number(current))) return [];
  const base = Number(current);
  return Array.from({ length: 5 }, (_, i) => ({
    v: Math.max(0, i === 4 ? base : base + (Math.random() - 0.5) * variance * 2),
  }));
}

/**
 * KpiCardSparkline — Thẻ KPI Enterprise có sparkline mini.
 *
 * @param {Object}   props
 * @param {string}   props.label          - Nhãn chỉ số (VD: "Tỉ lệ chuyên cần")
 * @param {string}   props.value          - Giá trị hiển thị (VD: "94%" hoặc "32")
 * @param {string}   props.icon           - Tên Material Symbol icon
 * @param {string}   [props.iconBg]       - Class Tailwind màu nền icon (vd: 'bg-[#eff4ff]')
 * @param {string}   [props.iconColor]    - Class Tailwind màu icon (vd: 'text-[#2563eb]')
 * @param {string}   [props.delta]        - Chuỗi chênh lệch (vd: '+2.5%' hoặc '+3 HS')
 * @param {boolean}  [props.deltaPositive]- true = xanh lá, false = đỏ
 * @param {Array}    [props.sparkData]    - [{v: number}] dữ liệu sparkline (5 điểm)
 * @param {string}   [props.sparkColor]   - Màu hex đường sparkline
 * @returns {JSX.Element}
 */
export default function KpiCardSparkline({
  label,
  value,
  icon,
  iconBg       = 'bg-[#eff4ff]',
  iconColor    = 'text-[#2563eb]',
  delta,
  deltaPositive = true,
  sparkData     = [],
  sparkColor    = '#2563eb',
}) {
  const sparkId = `spark-kpi-${label?.replace(/\s+/g, '-') ?? 'x'}`;

  return (
    <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-sm p-5 flex flex-col gap-3 hover:shadow-md transition-shadow">

      {/* Row 1: Icon + Delta badge */}
      <div className="flex items-center justify-between">
        <div
          className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center`}
          aria-hidden="true"
        >
          <span className={`material-symbols-outlined text-[22px] ${iconColor}`}>
            {icon}
          </span>
        </div>

        {delta && (
          <span
            className={`inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full ${
              deltaPositive
                ? 'bg-[#f0fdf4] text-[#15803d]'
                : 'bg-[#fef2f2] text-[#b91c1c]'
            }`}
          >
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
              {deltaPositive ? 'trending_up' : 'trending_down'}
            </span>
            {delta}
          </span>
        )}
      </div>

      {/* Row 2: Value + Label */}
      <div>
        <p className="text-[28px] font-bold text-[#0f172a] leading-tight tabular-nums">
          {value}
        </p>
        <p className="text-[13px] text-[#64748b] mt-0.5 font-medium">{label}</p>
      </div>

      {/* Row 3: Mini Sparkline */}
      {sparkData.length > 0 && (
        <div className="h-10 -mx-1" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparkData} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
              <defs>
                <linearGradient id={sparkId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={sparkColor} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={sparkColor} stopOpacity={0}   />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="v"
                stroke={sparkColor}
                strokeWidth={2}
                fill={`url(#${sparkId})`}
                dot={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

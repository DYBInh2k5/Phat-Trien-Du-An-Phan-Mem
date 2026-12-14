/**
 * Trình bày thống kê và hoạt động của Ban Giám Hiệu và giáo viên ở tầng giao diện React.
 * Nhóm HTQLLH / Codex, 13/12/2026. Tách chuyên cần từng ngày cho BGH.
 */
import { useId } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import WeeklyAttendanceChart from './WeeklyAttendanceChart.jsx';

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const compactAmount = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});

const activityLabels = new Map([
  ['UPDATE_STUDENT', ['Cập nhật hồ sơ học sinh', 'edit_note']],
  ['CREATE_STUDENT', ['Thêm học sinh mới', 'person_add']],
  ['DELETE_STUDENT', ['Xóa hồ sơ học sinh', 'person_remove']],
  ['UPDATE_TUITION', ['Cập nhật học phí', 'edit_note']],
  ['CREATE_TUITION', ['Tạo khoản học phí', 'payments']],
  ['DELETE_TUITION', ['Xóa khoản học phí', 'delete_outline']],
  ['IMPORT_TUITIONS', ['Nhập danh sách học phí', 'upload_file']],
  ['PAYMENT_SUCCESS', ['Xác nhận thanh toán học phí', 'check_circle']],
  ['REJECT_PAYMENT', ['Từ chối xác nhận thanh toán', 'cancel']],
  ['PARENT_STUDENT_LINKED', ['Liên kết phụ huynh với học sinh', 'link']],
  ['PARENT_STUDENT_UNLINKED', ['Gỡ liên kết phụ huynh với học sinh', 'link_off']],
  ['PARENT_CREATED', ['Thêm phụ huynh mới', 'person_add']],
  ['UPDATE_SCORE', ['Cập nhật điểm', 'fact_check']],
  ['UPDATE_GRADE', ['Cập nhật điểm', 'fact_check']],
  ['GRADE_BATCH_UPDATE', ['Cập nhật bảng điểm', 'fact_check']],
  ['GRADE_REVIEW_ASSIGN', ['Phân công chấm phúc khảo', 'assignment_ind']],
  ['GRADE_REVIEW_GRADE', ['Chấm lại bài phúc khảo', 'fact_check']],
  ['GRADE_REVIEW_PUBLISH', ['Công bố kết quả phúc khảo', 'campaign']],
  ['GRADE_REVIEW_REJECT', ['Từ chối đơn phúc khảo', 'cancel']],
  ['LOCK_GRADEBOOK', ['Khóa sổ điểm', 'lock']],
  ['UNLOCK_GRADEBOOK', ['Mở khóa sổ điểm', 'lock_open']],
  ['APPROVE_LEAVE', ['Duyệt đơn nghỉ phép', 'event_available']],
  ['INIT_SYSTEM', ['Khởi tạo hệ thống', 'settings']],
]);

const cardClass = 'min-w-0 overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-sm';
const gridClass = 'grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,23rem),1fr))]';
const axisStyle = {
  axisLine: false,
  tickLine: false,
  tick: { fontSize: 11, fill: '#64748b' },
};
const tooltipStyle = {
  borderColor: '#e2e8f0',
  borderRadius: '0.5rem',
  boxShadow: '0 2px 8px rgb(15 23 42 / 8%)',
  fontSize: '12px',
};

/**
 * Hiển thị tiêu đề card theo cách trình bày của các biểu đồ BGH.
 * @param {Object} props - Tiêu đề, mô tả đơn vị và biểu tượng.
 * @returns {JSX.Element} Đầu card.
 */
function AnalyticsCardHeader({ title, icon, description }) {
  return (
    <header className="flex min-h-[60px] items-center gap-2.5 border-b border-[#f1f5f9] px-4 py-3 sm:px-5">
      <span aria-hidden="true" className="material-symbols-outlined grid size-8 shrink-0 place-items-center rounded-lg bg-[#eff4ff] text-[18px] text-[#2563eb]">
        {icon}
      </span>
      <div className="min-w-0">
        <h3 className="text-[14px] font-semibold text-[#0f172a]">{title}</h3>
        {description && <p className="text-[11px] leading-4 text-[#64748b]">{description}</p>}
      </div>
    </header>
  );
}

/**
 * Hiển thị một biểu đồ theo kỳ và giữ số 0 trên thang đo.
 * @param {Object} props - Chuỗi điểm do API trả về và loại biểu đồ.
 * @param {boolean} [props.compactEmpty=false] - Thu gọn trạng thái trống khi chỉ hiển thị chuyên cần.
 * @returns {JSX.Element} Biểu đồ, chú giải hoặc trạng thái chưa có dữ liệu.
 */
function AnalyticsChart({ rows = [], isFees = false, compactEmpty = false }) {
  const gradientId = `weekly-attendance-${useId().replace(/:/g, '')}`;
  const title = isFees ? 'Thu học phí theo tháng' : 'Chuyên cần theo tuần';
  const valueKey = isFees ? 'amount' : 'rate';
  const periodKey = isFees ? 'month' : 'week';
  const label = isFees ? 'Học phí đã thu' : 'Tỉ lệ chuyên cần';
  const color = isFees ? '#0f766e' : '#2563eb';
  const Chart = isFees ? BarChart : AreaChart;

  // SQL trả null khi tuần chưa có điểm danh. Giá trị 0 vẫn là một điểm hợp lệ.
  const hasValues = rows.some((row) => Number.isFinite(row[valueKey]));

  return (
    <article className={cardClass} aria-label={title}>
      <AnalyticsCardHeader title={title} icon={isFees ? 'payments' : 'trending_up'} description={isFees ? 'Đơn vị VND' : '% học sinh có mặt'} />
      <div className="px-3 py-4 sm:px-4">
        {hasValues ? (
          <>
            <ResponsiveContainer width="100%" minWidth={0} height={200}>
              {/* Chừa chỗ cho nhãn ngày ở rìa phải và nhãn tiền bên trái. */}
              <Chart data={rows} margin={{ top: 8, right: 24, left: 0, bottom: 0 }}>
                {!isFees && (
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={color} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={color} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                )}
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  {...axisStyle}
                  dataKey={periodKey}
                  tickMargin={8}
                  minTickGap={12}
                  tickFormatter={isFees ? (month) => month.slice(0, 3) + month.slice(-2) : undefined}
                />
                <YAxis
                  {...axisStyle}
                  width={isFees ? 62 : 43}
                  tickMargin={6}
                  tickCount={5}
                  allowDecimals={false}
                  domain={isFees ? [0, 'auto'] : [0, 100]}
                  tickFormatter={(value) => isFees ? compactAmount.format(value) : percent.format(value / 100)}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={isFees ? { fill: '#f1f5f9' } : { stroke: '#cbd5e1', strokeDasharray: '4 4' }}
                  filterNull={false}
                  labelFormatter={(period) => (isFees ? 'Tháng ' : 'Tuần từ ') + period}
                  formatter={(value) => [
                    value == null ? 'Chưa ghi nhận' : isFees ? currency.format(value) : percent.format(value / 100),
                    label,
                  ]}
                />
                {isFees ? (
                  <Bar dataKey={valueKey} fill={color} maxBarSize={34} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                ) : (
                  // Ngắt đường và vùng tô ở tuần chưa ghi nhận, giữ điểm chuyên cần 0%.
                  <Area dataKey={valueKey} stroke={color} strokeWidth={2} fill={`url(#${gradientId})`}
                    baseValue={0} connectNulls={false} dot={{ r: 3, fill: '#fff' }} activeDot={{ r: 5 }} isAnimationActive={false} />
                )}
              </Chart>
            </ResponsiveContainer>
            <p className="mt-2 flex items-center justify-center gap-2 text-[11px] leading-4 text-[#64748b]">
              <span aria-hidden="true" className={isFees ? 'size-2.5 rounded-sm' : 'h-0.5 w-5 rounded-full'} style={{ backgroundColor: color }} />
              {label}
            </p>
          </>
        ) : (
          <div className={`flex flex-col items-center justify-center gap-2 rounded-lg bg-[#f8fafc] px-4 text-center text-[13px] leading-5 text-[#64748b] \${compactEmpty ? 'py-5' : 'h-[224px]'}`}>
            <span aria-hidden="true" className="material-symbols-outlined text-[28px] text-[#94a3b8]">bar_chart</span>
            {isFees ? 'Chưa có dữ liệu thu học phí trong học kỳ này.' : 'Chưa có dữ liệu chuyên cần trong học kỳ này.'}
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * Hiển thị thông báo và hoạt động theo thứ tự nhận từ API.
 * @param {Object} props - Dữ liệu danh sách và loại nội dung.
 * @returns {JSX.Element} Danh sách gần đây hoặc trạng thái trống.
 */
function AnalyticsFeed({ rows = [], isActivity = false }) {
  const title = isActivity ? 'Hoạt động gần đây' : 'Thông báo gần đây';

  return (
    <article className={cardClass}>
      <AnalyticsCardHeader title={title} icon={isActivity ? 'history' : 'campaign'} />
      {rows.length ? (
        <ul className="divide-y divide-[#f1f5f9] px-4 sm:px-5">
          {rows.map((row) => {
            // Mã mới hoặc mã cũ chưa được ánh xạ vẫn hiển thị bằng nhãn tiếng Việt.
            const [label, icon] = isActivity
              ? activityLabels.get(row.action) ?? ['Hoạt động hệ thống', 'history']
              : [row.title, 'notifications'];
            const timestamp = row.time && new Date(row.time);
            return (
              <li key={row.id} className="flex items-start gap-3 py-2.5">
                <span aria-hidden="true" className="material-symbols-outlined grid size-8 shrink-0 place-items-center rounded-lg bg-[#f1f5f9] text-[17px] text-[#475569]">
                  {icon}
                </span>
                <div className="min-w-0">
                  <p className="break-words text-[13px] leading-5 font-medium text-[#0f172a]">{label}</p>
                  {timestamp && Number.isFinite(timestamp.getTime()) && (
                    <time dateTime={timestamp.toISOString()} className="mt-0.5 block text-[11px] leading-4 text-[#64748b]">
                      {dateTime.format(timestamp)}
                    </time>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="p-5 text-[13px] leading-5 text-[#64748b]">{isActivity ? 'Chưa có hoạt động.' : 'Chưa có thông báo.'}</p>
      )}
    </article>
  );
}

/**
 * Bố trí card chuyên cần, thông báo và hoạt động trên các Dashboard nghiệp vụ.
 * @param {Object} props - Kết quả thống kê và trạng thái lỗi khi tải.
 * @param {boolean} [props.showFees=false] - Dùng bố cục BGH với chuyên cần từng ngày và học phí.
 * @returns {JSX.Element} Khối thống kê theo kỳ, tự đổi số cột khi không đủ chỗ.
 */
export default function DashboardAnalyticsPanel({ data, error, showFees = false }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="min-w-0 space-y-3">
      <h2 id={titleId} className="text-base font-semibold text-[#0f172a]">Thống kê và hoạt động</h2>
      {data ? (
        <>
          <div className={gridClass}>
            {showFees ? (
              <article className={cardClass} aria-label="Chuyên cần theo tuần">
                <AnalyticsCardHeader title="Chuyên cần theo tuần" icon="calendar_month" description="Tỷ lệ chuyên cần từng ngày học" />
                <WeeklyAttendanceChart />
              </article>
            ) : <AnalyticsChart rows={data.attendanceTrend} compactEmpty />}
            {showFees && <AnalyticsChart rows={data.feeCollectionTrend} isFees />}
          </div>
          <div className={showFees ? gridClass : gridClass + ' items-start'}>
            <AnalyticsFeed rows={data.recentNotifications} />
            <AnalyticsFeed rows={data.recentActivities} isActivity />
          </div>
        </>
      ) : (
        <p role="status" className={cardClass + ' p-5 text-[13px] leading-5 text-[#64748b]'}>
          {error || 'Đang tải thống kê…'}
        </p>
      )}
    </section>
  );
}

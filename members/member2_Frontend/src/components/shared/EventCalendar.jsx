/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/components/shared/EventCalendar.jsx
 * Vai trò: Widget Lịch Công Việc & Sự Kiện Học Vụ BGH (PBI-55 / KAN-172)
 * Kiến trúc: Clean Architecture - UI Presentation Layer
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 09/12/2026
 * ==============================================================================
 */

/**
 * Widget Lịch công việc BGH hiển thị các mốc sự kiện học vụ sắp diễn ra.
 * @param {Object} props
 * @param {string} [props.title='Lịch công việc Ban Giám Hiệu'] - Tiêu đề widget
 * @param {Array<{ id: string|number, day: string, month: string, title: string, time: string, location?: string }>} [props.events=[]]
 * @returns {JSX.Element}
 */
export default function EventCalendar({ title = 'Lịch công việc Ban Giám Hiệu', events = [] }) {
  return (
    <section className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-title-sm font-semibold text-[#0f172a]">{title}</h3>
        <span className="text-label-sm text-[#2563eb] font-medium">{events.length} lịch hẹn</span>
      </div>
      {events.length === 0 ? (
        <p className="text-body-sm text-[#64748b]">Không có lịch công tác sắp tới.</p>
      ) : (
        <div className="space-y-2.5">
          {events.map((ev) => (
            <div key={ev.id} className="flex items-center gap-3 p-2.5 rounded-lg border border-[#e2e8f0] bg-[#f8fafc]">
              <div className="w-11 h-11 rounded-lg bg-[#eff4ff] border border-[#bfdbfe] flex flex-col items-center justify-center shrink-0">
                <span className="text-[10px] font-semibold uppercase text-[#2563eb] leading-none">{ev.month}</span>
                <span className="text-body-sm font-bold text-[#1e3a8a] leading-tight">{ev.day}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-body-sm font-medium text-[#0f172a] truncate">{ev.title}</p>
                <p className="text-label-sm text-[#64748b]">
                  {ev.time}{ev.location ? ` · ${ev.location}` : ''}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

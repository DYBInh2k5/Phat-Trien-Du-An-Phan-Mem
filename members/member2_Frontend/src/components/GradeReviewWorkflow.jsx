/**
 * Giao diện quản lý đợt, chấm lại và theo dõi phúc khảo.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 13/12/2026.
 */
import React, { useEffect, useState } from 'react';
import { gradeReviewApi, scoreFields } from '../api/gradeReviews.js';

const labels = {
  PENDING: 'Chờ tiếp nhận', ASSIGNED: 'Đã giao chấm', GRADED: 'Chờ phê duyệt kết quả',
  COMPLETED: 'Đã công bố', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối',
};
const colors = {
  PENDING: 'bg-[#fff7ed] text-[#9a3412]', ASSIGNED: 'bg-[#eff4ff] text-[#004ac6]',
  GRADED: 'bg-[#f5f3ff] text-[#6d28d9]', COMPLETED: 'bg-[#ecfdf3] text-[#166534]',
  APPROVED: 'bg-[#ecfdf3] text-[#166534]', REJECTED: 'bg-[#fef2f2] text-[#b91c1c]',
};
const input = 'mt-1 block min-h-10 w-full rounded-lg border border-[#c3c6d7] bg-white px-3 py-2 font-normal text-[#0b1c30] focus:border-[#004ac6] focus:outline-none focus:ring-2 focus:ring-[#dbeafe]';
const button = 'inline-flex min-h-9 items-center justify-center rounded-lg bg-[#004ac6] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#003ea8] disabled:opacity-50';
const secondary = 'inline-flex min-h-9 items-center justify-center rounded-lg border border-[#c3c6d7] bg-white px-3 py-2 text-sm font-semibold text-[#004ac6] hover:bg-[#eff4ff] disabled:opacity-50';
const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' });

/**
 * Chuyển mốc thời gian sang ngày và giờ 24 giờ của nhà trường.
 * @param {number} timestamp - Mốc thời gian tính bằng mili giây.
 * @returns {{date: string, time: string}} Ngày và giờ UTC+7.
 */
function schoolDate(timestamp) {
  const local = new Date(timestamp + 7 * 3600_000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

/**
 * Quản lý và theo dõi tiến độ theo vai trò hiện tại.
 * @param {Object} props - Vai trò, học kỳ mặc định và tín hiệu tải lại.
 * @returns {React.ReactElement} Nội dung quản lý phúc khảo.
 */
export default function GradeReviewWorkflow({ role, revision = 0, semester, schoolYear, onRefresh }) {
  const admin = role === 'BGH';
  const student = role === 'HS';
  const [data, setData] = useState({});
  const [readErrors, setReadErrors] = useState({});
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [tab, setTab] = useState('requests');
  const [creating, setCreating] = useState(false);
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [status, setStatus] = useState('');

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    const resources = admin ? ['requests', 'campaigns', 'graders', 'subjects'] : ['requests'];
    // Mỗi danh sách có kết quả riêng để lỗi ở một API không làm mất dữ liệu từ API khác.
    Promise.allSettled(resources.map((resource) => gradeReviewApi(`/${resource}`))).then((results) => {
      if (!active) return;
      const nextData = {};
      const nextErrors = {};
      results.forEach((result, index) => {
        const resource = resources[index];
        if (result.status === 'fulfilled') nextData[resource] = result.value;
        else nextErrors[resource] = result.reason.message;
      });
      setData(nextData);
      setReadErrors(nextErrors);
      setBusy(false);
    });
    return () => { active = false; };
  }, [admin, refresh, revision]);

  /**
   * Lưu thao tác rồi đồng bộ danh sách với API.
   * @param {string} path - Endpoint đợt hoặc đơn.
   * @param {string} method - Phương thức HTTP.
   * @param {Object} body - Thông tin thao tác.
   * @returns {Promise<boolean>} Đã lưu thành công.
   */
  async function save(path, method, body) {
    setBusy(true);
    setError('');
    try {
      await gradeReviewApi(path, { method, body });
      setRefresh((value) => value + 1);
      return true;
    } catch (err) {
      setError(err.message);
      setBusy(false);
      return false;
    }
  }

  /**
   * Tạo đợt từ lịch và giờ 24h riêng, quy chiếu múi giờ nhà trường.
   * @param {React.FormEvent} event - Sự kiện gửi form.
   * @returns {Promise<void>}
   */
  async function createCampaign(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const opensAt = new Date(`${form.openDate}T${form.openTime}:00+07:00`);
    const closesAt = new Date(`${form.closeDate}T${form.closeTime}:00+07:00`);
    if (!selectedSubjects.length || !(closesAt > opensAt) || closesAt <= new Date()) {
      setError('Chọn ít nhất một môn và đặt hạn nhận đơn sau thời điểm mở đợt và thời điểm hiện tại.');
      return;
    }
    if (await save('/campaigns', 'POST', {
      title: form.title, semester: form.semester, schoolYear: form.schoolYear,
      opensAt: opensAt.toISOString(), closesAt: closesAt.toISOString(), subjectNames: selectedSubjects,
    })) {
      setCreating(false);
      setSelectedSubjects([]);
    }
  }

  const start = schoolDate(Date.now());
  const end = schoolDate(Date.now() + 3 * 86400_000);
  const visible = data.requests?.filter((row) => !status || (row.workflow_state || row.display_state) === status);
  const isCampaigns = admin && tab === 'campaigns';
  const readMessages = isCampaigns
    ? [['campaigns', 'Danh sách đợt'], ['subjects', 'Danh mục môn']]
    : [['requests', 'Danh sách đơn'], ['graders', 'Danh sách giáo viên']];
  const alertClass = 'rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm leading-relaxed text-[#991b1b]';

  return (
    <section className={student ? 'space-y-4 rounded-xl border border-[#dce5ef] bg-white p-5 shadow-elevation-1' : 'space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {admin ? <nav aria-label="Quản lý phúc khảo" className="flex flex-wrap gap-1 rounded-lg bg-[#f1f5f9] p-1">
          {[['requests', 'Danh sách đơn'], ['campaigns', 'Đợt phúc khảo']].map(([value, title]) => (
            <button type="button" key={value} aria-pressed={tab === value} onClick={() => { setTab(value); setError(''); }}
              className={`rounded-md px-3 py-2 text-sm font-semibold ${tab === value ? 'bg-white text-[#004ac6] shadow-sm' : 'text-[#475569] hover:text-[#004ac6]'}`}>{title}</button>
          ))}
        </nav> : <h2 className="text-headline-sm font-semibold text-[#0b1c30]">{student ? 'Đơn phúc khảo của tôi' : 'Bài phúc khảo được giao'}</h2>}
        <button type="button" disabled={busy} className={secondary} onClick={() => { setRefresh((n) => n + 1); onRefresh?.(); }}>
          <span className="material-symbols-outlined mr-1 text-[18px]" aria-hidden="true">refresh</span>Tải lại
        </button>
      </div>
      {busy && <p role="status" className="text-sm text-[#475569]">Đang tải phúc khảo…</p>}
      {error && <p role="alert" className={alertClass}>{error}</p>}
      {readMessages.map(([resource, label]) => readErrors[resource] && (
        <p key={resource} role="alert" className={alertClass}>{label}: {readErrors[resource]}</p>
      ))}
      {isCampaigns && (
        <>
          {data.subjects && <div className="flex justify-end">
            <button type="button" disabled={busy} onClick={() => setCreating(!creating)} aria-expanded={creating} className={creating ? secondary : button}>
              {creating ? 'Hủy tạo đợt' : 'Mở đợt phúc khảo'}
            </button>
          </div>}
          {creating && data.subjects && (
            <form onSubmit={createCampaign} className="grid gap-4 rounded-xl border border-[#dce5ef] bg-[#f8fafc] p-4 text-sm font-medium text-[#334155] sm:grid-cols-2">
              <label className="sm:col-span-2">Tên đợt<input className={input} name="title" maxLength={120} required /></label>
              <label>Học kỳ<select className={input} name="semester" defaultValue={semester}><option>HK1</option><option>HK2</option></select></label>
              <label>Năm học<input className={input} name="schoolYear" pattern="[0-9]{4}-[0-9]{4}" defaultValue={schoolYear} required /></label>
              <label>Ngày mở<input className={input} name="openDate" type="date" defaultValue={start.date} required /></label>
              <label>Giờ mở (24h)<input className={input} name="openTime" defaultValue={start.time} pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" maxLength={5} placeholder="08:00" required /></label>
              <label>Ngày đóng<input className={input} name="closeDate" type="date" defaultValue={end.date} required /></label>
              <label>Giờ đóng (24h)<input className={input} name="closeTime" defaultValue={end.time} pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" maxLength={5} placeholder="17:00" required /></label>
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 font-semibold">Môn được phúc khảo</legend>
                <div className="flex flex-wrap gap-2">
                  {data.subjects.map((subject) => (
                    <label key={subject} className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#dce5ef] bg-white px-2.5 py-1.5">
                      <input type="checkbox" checked={selectedSubjects.includes(subject)} onChange={(e) => {
                        const checked = e.target.checked;
                        setSelectedSubjects((items) => checked ? [...items, subject] : items.filter((item) => item !== subject));
                      }} />{subject}
                    </label>
                  ))}
                  {!data.subjects.length && <p className="text-[#64748b]">Chưa có môn tính điểm trong danh mục.</p>}
                </div>
              </fieldset>
              <div className="flex justify-end sm:col-span-2">
                <button type="submit" disabled={busy || !selectedSubjects.length} className={button}>Tạo đợt</button>
              </div>
            </form>
          )}
          <ul className="space-y-2">
            {data.campaigns?.map((campaign) => {
              const now = Date.now();
              const ended = campaign.closed_at || Date.parse(campaign.closes_at) < now;
              return <li key={campaign.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#dce5ef] p-3 text-sm">
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-[#0b1c30]">{campaign.title}</p>
                  <p className="text-[#475569]">{campaign.semester} · {campaign.school_year} · {campaign.subject_names.join(', ')}</p>
                  <p className="text-[#64748b]">{clock.format(new Date(campaign.opens_at))} – {clock.format(new Date(campaign.closes_at))}</p>
                </div>
                {ended ? <span className="text-[#475569]">Đã đóng</span> : <div className="flex items-center gap-2">
                  <span className="font-medium text-[#166534]">{Date.parse(campaign.opens_at) > now ? 'Chưa mở' : 'Đang nhận đơn'}</span>
                  <button className={secondary} type="button" disabled={busy}
                    onClick={() => save(`/campaigns/${campaign.id}/close`, 'PATCH')}>Đóng nhận đơn</button>
                </div>}
              </li>;
            })}
          </ul>
          {data.campaigns?.length === 0 && !creating && <p className="rounded-lg bg-[#f8fafc] p-5 text-center text-sm text-[#475569]">Chưa có đợt phúc khảo.</p>}
        </>
      )}
      {!isCampaigns && visible && (
        <>
          {admin && <label className="block max-w-xs text-sm font-medium text-[#334155]">Trạng thái
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={input}>
              <option value="">Tất cả</option>{Object.entries(labels).map(([value, text]) => <option value={value} key={value}>{text}</option>)}
            </select>
          </label>}
          {!visible.length && <p className="rounded-lg bg-[#f8fafc] p-5 text-center text-sm text-[#475569]">Chưa có đơn phúc khảo.</p>}
          {visible.map((row) => (
            <ReviewCard key={row.id} row={row} admin={admin} student={student} graders={data.graders ?? []} busy={busy}
              save={(body) => save(`/requests/${row.id}`, 'PATCH', body)} />
          ))}
        </>
      )}
    </section>
  );
}

/**
 * Trình bày một đơn và các thao tác hợp lệ trong bước hiện tại.
 * @param {Object} props - Dữ liệu đơn, quyền và trình xử lý lưu.
 * @returns {React.ReactElement} Thẻ đơn phúc khảo.
 */
function ReviewCard({ row, admin, student, graders, busy, save }) {
  const state = row.workflow_state || row.display_state;
  const originalGrader = row.original_grader_id != null;
  const eligibleGraders = graders.filter((grader) => Number(grader.id) !== Number(row.original_grader_id));

  /**
   * Thu thập dữ liệu của đúng nút thao tác được chọn.
   * @param {React.FormEvent} event - Sự kiện gửi form.
   * @returns {Promise<void>}
   */
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    await save({ ...values, action: event.nativeEvent.submitter.value });
  }

  return (
    <article className="space-y-3 rounded-xl border border-[#dce5ef] bg-white p-4 text-sm text-[#334155]">
      <h3 className="font-semibold text-[#0b1c30]">PK{row.id} · {row.subject_name} · {scoreFields[row.score_field] || row.semester}</h3>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${colors[state] || 'bg-[#f1f5f9]'}`}>{labels[state] || state}</span>
        {admin && row.student_code && <span>Mã HS {row.student_code}</span>}
        {row.campaign_title && <span className="text-[#64748b]">{row.campaign_title}</span>}
      </div>
      {row.reason && <p>Lý do: {row.reason}</p>}
      {row.current_score != null && <p>Điểm ban đầu: {row.current_score}{row.expected_score != null && ` · Mong muốn: ${row.expected_score}`}</p>}
      {row.final_score != null && <p>Điểm công bố: {row.final_score}</p>}
      {row.proposed_score != null && (!student || state === 'COMPLETED') && <p>Điểm chấm lại: {row.proposed_score}</p>}
      {row.grading_note && (!student || state === 'COMPLETED') && <p>Giải thích chấm lại: {row.grading_note}</p>}
      {row.reviewer_note && <p>Ghi chú quyết định: {row.reviewer_note}</p>}
      {row.anonymized_work && <a href={row.anonymized_work} target="_blank" rel="noreferrer" className="text-[#004ac6] underline">Mở bài thi đã ẩn danh</a>}
      {admin && row.campaign_id && (
        <dl className="space-y-1 rounded-lg bg-[#f8fafc] px-3 py-2">
          <dt className="font-semibold text-[#0b1c30]">Người chấm ban đầu</dt>
          <dd>{originalGrader ? `${row.original_grader_name} (${row.original_grader_username})` : 'Chưa xác định'}</dd>
        </dl>
      )}
      {admin && state === 'PENDING' && row.campaign_id && (
        <>
          {originalGrader ? <form onSubmit={submit} className="grid gap-2 sm:grid-cols-2">
            <label>Người chấm lại<select name="graderId" className={input} required>
              <option value="">Chọn giáo viên</option>{eligibleGraders.map((g) => <option key={g.id} value={g.id}>{g.full_name} ({g.username})</option>)}
            </select></label>
            <label>Giáo viên duyệt độc lập<select name="reviewerId" className={input}>
              <option value="">BGH duyệt</option>{eligibleGraders.map((g) => <option key={g.id} value={g.id}>{g.full_name} ({g.username})</option>)}
            </select></label>
            <label className="sm:col-span-2">Liên kết bài thi đã ẩn danh<input name="anonymizedWork" className={input} type="url" required /></label>
            <button type="submit" value="assign" disabled={busy} className={button}>Tiếp nhận và giao chấm</button>
          </form> : <p className="text-sm text-[#9a3412]">Chưa thể giao chấm lại vì đầu điểm này thiếu thông tin người nhập ban đầu.</p>}
          <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
            <label>Lý do từ chối<input name="note" className={input} required /></label>
            <button type="submit" value="reject" disabled={busy} className={button}>Từ chối tiếp nhận</button>
          </form>
        </>
      )}
      {!student && row.canGrade && state === 'ASSIGNED' && (
        <form onSubmit={submit} className="grid gap-2 sm:grid-cols-2">
          <label>Điểm chấm lại<input type="number" name="proposedScore" min="0" max="10" step="0.1" className={input} required /></label>
          <label>Giải thích kết quả<input name="note" className={input} maxLength={2000} required /></label>
          <button type="submit" value="grade" disabled={busy} className={button}>Gửi kết quả chấm lại</button>
        </form>
      )}
      {(admin || row.canDecide) && state === 'GRADED' && (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <label>Ghi chú quyết định<input name="note" className={input} maxLength={2000} required pattern=".*\S.*" title="Nhập lý do duyệt hoặc từ chối" /></label>
          <button type="submit" value="publish" disabled={busy} className={button}>Duyệt và công bố</button>
          <button type="submit" value="reject" disabled={busy} className={button}>Từ chối kết quả</button>
        </form>
      )}
    </article>
  );
}

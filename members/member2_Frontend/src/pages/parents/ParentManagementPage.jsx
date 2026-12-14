/**
 * Màn hình tài khoản, liên kết và nhập Excel phụ huynh. Tầng giao diện.
 * Tác giả: Nhóm HTQLLH / Codex, cập nhật 13/12/2026 bộ lọc lớp và form thêm phụ huynh.
 */
import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '../../api/client.js';
import { fetchStudentsPaginated } from '../../api/stubs.js';
import Modal from '../../components/shared/Modal.jsx';

const field = 'w-full rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-500';
const action = 'rounded-lg bg-[#004ac6] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-[#cbd5e1] px-3 py-2 text-sm font-semibold text-[#004ac6] disabled:opacity-50';
// Dùng bộ Material Symbols hiện có của hệ thống, ẩn tên biểu tượng khỏi trình đọc màn hình.
/**
 * Hiển thị biểu tượng thao tác cho trình duyệt và ẩn phần trang trí khỏi trình đọc màn hình.
 * @param {string} name - Tên biểu tượng Material Symbols.
 * @returns {JSX.Element} Biểu tượng giao diện.
 */
const icon = name => <span aria-hidden="true" className="material-symbols-outlined text-[18px] leading-none">{name}</span>;
const stats = [
  ['total', 'Tổng phụ huynh', 'groups', 'bg-blue-50 text-blue-700'],
  ['linked', 'Đã liên kết', 'link', 'bg-emerald-50 text-emerald-700'],
  ['unlinked', 'Chưa liên kết', 'link_off', 'bg-amber-50 text-amber-700'],
  ['locked', 'Đã khóa', 'lock', 'bg-rose-50 text-rose-700'],
];
const relations = ['Phụ huynh', 'Cha', 'Mẹ', 'Người giám hộ', 'Ông', 'Bà', 'Anh/Chị', 'Khác'];
const filtersDefault = { search: '', status: '', linked: '', className: '', sort: 'name', direction: 'asc' };

/**
 * Chọn đúng tên lớp từ danh mục dùng chung cho bảng phụ huynh và hộp thoại chọn học sinh.
 * @param {Object} props - Danh mục lớp, giá trị đang chọn và hàm cập nhật bộ lọc.
 * @returns {React.ReactElement} Trường lọc theo lớp.
 */
function ClassFilter({ classes, state, value, onChange }) {
  return (
    <label className="block font-medium text-slate-700">
      Lọc theo lớp
      <select className={field + ' mt-1 min-w-0 disabled:bg-slate-50'} value={value}
        disabled={state !== 'ready' || !classes.length} onChange={(event) => onChange(event.target.value)}>
        <option value="">{state === 'loading' ? 'Đang tải danh mục lớp…' : state === 'error' ? 'Không tải được danh mục lớp' : 'Tất cả lớp'}</option>
        {classes.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
    </label>
  );
}

/**
 * Đọc dữ liệu nghiệp vụ theo chuẩn phản hồi API của ứng dụng.
 * @param {string} path - Tuyến quản lý.
 * @param {Object} [options] - Phương thức và payload.
 * @returns {Promise<unknown>} Dữ liệu trả về.
 */
async function request(path, options) {
  return (await apiClient(path, options)).data;
}

/**
 * Trình bày trường quan hệ và quyền có thể chỉnh sửa.
 * @param {Object} props - Dữ liệu gốc dùng làm mặc định.
 * @returns {React.ReactElement} Trường chọn.
 */
function LinkFields({ row = {}, suffix = '' }) {
  const [primary, setPrimary] = useState(Boolean(row.is_primary_contact));
  // Giữ input checkbox gốc cho FormData và thao tác bàn phím khi hiển thị dưới dạng công tắc.
  const control = 'peer sr-only';
  const track = 'relative h-5 w-9 shrink-0 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:bg-blue-700 peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2';
  return <div className="space-y-4 text-sm text-slate-800">
    <label className="block font-medium">Quan hệ với học sinh
      <select name={'relationship' + suffix} className={field + ' mt-1.5'} defaultValue={row.relationship || 'Phụ huynh'}>
        {relations.map(value => <option key={value}>{value}</option>)}
      </select>
    </label>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-3 font-medium">
        Liên hệ chính<input className={control} name={'primary' + suffix} type="checkbox" checked={primary} onChange={e => setPrimary(e.target.checked)} />
        <span className={track} aria-hidden="true" />
      </label>
      <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-3 font-medium">
        Quyền xem hồ sơ<input className={control} name={'view' + suffix} type="checkbox" defaultChecked={row.can_view_records ?? true} />
        <span className={track} aria-hidden="true" />
      </label>
    </div>
    {primary && !row.is_primary_contact && <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-amber-900">
      <input className="mt-0.5 h-4 w-4 shrink-0 accent-blue-700" name={'replace' + suffix} type="checkbox" />
      Cho phép thay thế người liên hệ chính hiện tại, nếu có.
    </label>}
  </div>;
}

/**
 * Chuẩn hóa các checkbox và quan hệ trong form.
 * @param {FormData} form - Giá trị nhập.
 * @returns {Object} Dữ liệu liên kết.
 */
function linkInput(form) {
  return { relationship: form.get('relationship'), isPrimaryContact: form.has('primary'),
    canViewRecords: form.has('view'), replacePrimary: form.has('replace') };
}

/**
 * Giao diện nghiệp vụ cho BGH, gồm tìm kiếm, chỉnh sửa, liên kết và Excel.
 * @returns {React.ReactElement} Trang quản lý phụ huynh.
 */
export default function ParentManagementPage() {
  const [url] = useSearchParams();
  const studentCode = url.get('student');
  const [filters, setFilters] = useState(filtersDefault);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], total: 0, limit: 20 });
  const [summary, setSummary] = useState({});
  const [studentParents, setStudentParents] = useState([]);
  const [revision, setRevision] = useState(0);
  const [panel, setPanel] = useState(null);
  const [links, setLinks] = useState([]);
  const [searchStudent, setSearchStudent] = useState('');
  const [searchClass, setSearchClass] = useState('');
  const [classOptions, setClassOptions] = useState([]);
  const [classState, setClassState] = useState('loading');
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState('');
  const [students, setStudents] = useState([]);
  const [selection, setSelection] = useState([]);
  const [fileRows, setFileRows] = useState([]);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [panelError, setPanelError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient('/classes').then((rows) => {
      if (!active) return;
      // Giữ đúng tên lớp trong danh mục vì bộ lọc máy chủ đối chiếu theo tên đầy đủ.
      const names = rows.map((row) => row.class_name || row.className).filter(Boolean);
      setClassOptions([...new Set(names)]);
      setClassState('ready');
    }).catch(() => { if (active) setClassState('error'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      request('/parents?' + new URLSearchParams({ ...filters, page })),
      request('/parents/statistics'),
      studentCode ? request('/students/' + encodeURIComponent(studentCode) + '/parents') : [],
    ]).then(([result, stats, parents]) => {
      if (active) { setData(result); setSummary(stats); setStudentParents(parents); }
    }).catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, page, revision, studentCode]);

  useEffect(() => {
    if (!['detail', 'link'].includes(panel?.mode)) return;
    let active = true;
    request('/parents/' + panel.parent.id + '/students').then((rows) => {
      if (active) setLinks(rows);
    }).catch((err) => { if (active) setPanelError(err.message); });
    return () => { active = false; };
  }, [panel, revision]);

  useEffect(() => {
    if (!['link', 'create'].includes(panel?.mode)) return;
    let active = true;
    setStudentsLoading(true);
    setStudentsError('');
    fetchStudentsPaginated({ search: searchStudent, className: searchClass, limit: 30 })
      .then((rows) => { if (active) setStudents(rows.data ?? []); })
      .catch((err) => {
        if (!active) return;
        setStudents([]);
        setStudentsError(err.message);
      })
      .finally(() => { if (active) setStudentsLoading(false); });
    return () => { active = false; };
  }, [panel, searchStudent, searchClass]);

  /**
   * Mở hộp thoại với dữ liệu chọn riêng cho thao tác.
   * @param {string} mode - Loại thao tác.
   * @param {Object|null} parent - Tài khoản đang xử lý.
   */
  function open(mode, parent = null) {
    setPanel({ mode, parent }); setPanelError(''); setSearchStudent(''); setSearchClass('');
    setLinks([]); setSelection(studentCode ? [studentCode] : []); setStudents([]); setStudentsLoading(true);
    setStudentsError(''); setPreview(null); setFileRows([]);
  }

  /**
   * Lưu thay đổi rồi tải lại dữ liệu từ PostgreSQL.
   * @param {Function} work - Lệnh gọi API.
   * @param {boolean} close - Đóng hộp thoại nếu thành công.
   * @returns {Promise<void>}
   */
  async function save(work, close = false) {
    setBusy(true); setPanelError(''); setSuccess('');
    try {
      await work();
      setSuccess('Đã cập nhật dữ liệu phụ huynh.');
      setRevision((n) => n + 1);
      if (close) setPanel(null);
    } catch (err) {
      setPanelError(err.message);
      if (err.data?.errors) setPreview({ errors: err.data.errors, count: 0 });
    } finally { setBusy(false); }
  }

  /**
   * Gửi form tài khoản hoặc liên kết theo thao tác đã chọn.
   * @param {React.FormEvent} event - Form đã nhập.
   */
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const buildLinks = selection.map((code) => {
      if (panel.mode !== 'link') return { studentCode: code, relationship: 'Phụ huynh', canViewRecords: true };
      return { studentCode: code, relationship: form.get('relationship-' + code),
        isPrimaryContact: form.has('primary-' + code), canViewRecords: form.has('view-' + code),
        replacePrimary: form.has('replace-' + code) };
    });
    const account = { username: form.get('username'), fullName: form.get('fullName'),
      email: form.get('email'), password: form.get('password'), isActive: form.has('isActive'), links: buildLinks };
    const id = panel.parent?.id;
    if (panel.mode === 'create') void save(() => request('/parents', { method: 'POST', body: account }), true);
    if (panel.mode === 'edit') void save(() => request('/parents/' + id, { method: 'PATCH',
      body: { fullName: account.fullName, email: account.email } }), true);
    if (panel.mode === 'link') void save(() => request('/parents/' + id + '/students', { method: 'POST',
      body: { links: buildLinks } }), true);
  }

  /**
   * Đọc XLSX từ máy, xác thực header và lấy kết quả preview từ backend.
   * @param {File} file - File Excel do BGH chọn.
   * @returns {Promise<void>}
   */
  async function readExcel(file) {
    if (!file) return;
    setBusy(true); setPanelError(''); setPreview(null); setFileRows([]);
    try {
      if (!/\.xlsx$/i.test(file.name) || file.size > 2_000_000) throw new Error('Chọn tệp XLSX dung lượng tối đa 2 MB.');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const [header, ...rows] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false });
      const required = ['parent_username', 'student_code', 'relationship'];
      if (!header || required.some((key) => !header.includes(key))) throw new Error('Thiếu cột bắt buộc trong mẫu Excel.');
      if (!rows.length || rows.length > 100) throw new Error('Tệp phải có từ 1 đến 100 dòng.');
      /**
       * Giải mã ô tùy chọn, giữ chuỗi sai để backend báo lỗi theo dòng.
       * @param {unknown} value - Giá trị ô.
       * @param {boolean} fallback - Mặc định khi để trống.
       * @returns {boolean|string} Quyền đã chuẩn hóa hoặc giá trị không hợp lệ.
       */
      const flag = (value, fallback) => value === '' || value == null ? fallback
        : String(value).toLowerCase() === 'true' || value === 1 ? true
          : String(value).toLowerCase() === 'false' || value === 0 ? false : String(value);
      const parsed = rows.map((row) => ({
        parentUsername: row[header.indexOf('parent_username')], studentCode: row[header.indexOf('student_code')],
        relationship: row[header.indexOf('relationship')], isPrimaryContact: flag(row[header.indexOf('is_primary_contact')], false),
        canViewRecords: flag(row[header.indexOf('can_view_records')], true),
      }));
      const result = await request('/parents/import/preview', { method: 'POST', body: { rows: parsed } });
      setFileRows(parsed); setPreview(result);
    } catch (err) { setPanelError(err.message); } finally { setBusy(false); }
  }

  /**
   * Tạo tệp mẫu XLSX với header và ví dụ giả lập ở sheet hướng dẫn.
   */
  function template() {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['parent_username', 'student_code', 'relationship', 'is_primary_contact', 'can_view_records'],
    ]), 'LienKet');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['parent_demo', 'HS_DEMO', 'Cha', false, true], ['Dữ liệu trên dùng minh họa. Điền tài khoản và học sinh đã xác minh.'],
    ]), 'HuongDan');
    XLSX.writeFile(wb, 'Mau_lien_ket_phu_huynh.xlsx');
  }

  const title = { create: 'Thêm phụ huynh', edit: 'Chỉnh sửa phụ huynh', detail: 'Hồ sơ và liên kết',
    link: 'Liên kết học sinh', import: 'Nhập liên kết từ Excel', status: 'Xác nhận trạng thái', unlink: 'Hủy liên kết' };
  const statusAction = panel?.parent?.is_active ? 'Khóa tài khoản' : 'Mở khóa tài khoản';
  const id = panel?.parent?.id;
  /**
   * Tạo đường dẫn tới liên kết của phụ huynh đang mở với một học sinh.
   * @param {string} code - Mã học sinh cần mã hóa để dùng trong URL.
   * @returns {string} Đường dẫn API của liên kết.
   */
  const linkPath = (code) => '/parents/' + id + '/students/' + encodeURIComponent(code);

  return <section className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-gradient-to-r from-[#173b80] via-[#293779] to-[#111c35] px-6 py-6 text-white shadow-sm">
      <div><h1 className="text-2xl font-semibold tracking-tight">Quản lý phụ huynh</h1>
        <p className="mt-1 text-sm text-blue-100">Tài khoản phụ huynh và học sinh liên kết trong toàn trường</p></div>
      <div className="flex flex-wrap gap-2">
        <button className="inline-flex items-center gap-2 rounded-lg border border-white/40 px-4 py-2 text-sm font-semibold hover:bg-white/10" onClick={() => open('import')}>{icon('upload_file')}Nhập Excel</button>
        <button className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50" onClick={() => open('create')}>{icon('person_add')}Thêm phụ huynh</button>
      </div>
    </header>
    {success && <p role="status" className="rounded-lg bg-[#ecfdf5] p-3 text-[#166534]">{success}</p>}
    {error && <p role="alert" className="rounded-lg bg-[#fef2f2] p-3 text-[#b91c1c]">{error}
      <button className="ml-2 underline" onClick={() => setRevision((n) => n + 1)}>Thử lại</button>
    </p>}
    {studentCode && <section className="rounded-xl border bg-white p-4">
      <h2 className="font-semibold">Phụ huynh của học sinh {studentCode}</h2>
      {studentParents.map((parent) => <p className="mt-2 text-sm" key={parent.id}>
        <button className="text-[#004ac6] underline" onClick={() => open('detail', { ...parent, id: parent.parent_user_id })}>{parent.full_name}</button>
        {' · '}{parent.relationship}{parent.deleted_at ? ' · Đã hủy' : ''}{parent.is_primary_contact ? ' · Liên hệ chính' : ''}
      </p>)}
      {!studentParents.length && <p className="mt-2">Chưa có phụ huynh liên kết.</p>}
    </section>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map(([key, label, symbol, color]) => <div key={key} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div><p className="text-sm font-medium text-slate-600">{label}</p><strong className="mt-1 block text-3xl tracking-tight text-slate-900">{summary[key] ?? '—'}</strong></div>
        <span className={'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' + color}>{icon(symbol)}</span>
      </div>)}
    </div>
    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="grid items-end gap-3 p-4 text-sm text-slate-600 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] xl:p-5 [&_input]:mt-1 [&_select]:mt-1">
        <label>Tìm phụ huynh<input className={field} placeholder="Tên, tài khoản hoặc email" value={filters.search} onChange={(e) => { setPage(1); setFilters({ ...filters, search: e.target.value }); }} /></label>
        <ClassFilter classes={classOptions} state={classState} value={filters.className}
          onChange={(className) => { setPage(1); setFilters({ ...filters, className }); }} />
        <label>Tài khoản<select className={field} value={filters.status} onChange={(e) => { setPage(1); setFilters({ ...filters, status: e.target.value }); }}>
          <option value="">Tất cả</option><option value="active">Hoạt động</option><option value="locked">Đã khóa</option>
        </select></label>
        <label>Liên kết<select className={field} value={filters.linked} onChange={(e) => { setPage(1); setFilters({ ...filters, linked: e.target.value }); }}>
          <option value="">Tất cả</option><option value="linked">Đã liên kết</option><option value="unlinked">Chưa liên kết</option>
        </select></label>
        <label>Sắp xếp<select className={field} value={filters.sort} onChange={(e) => { setPage(1); setFilters({ ...filters, sort: e.target.value }); }}>
          <option value="name">Họ tên</option><option value="username">Tài khoản</option>
        </select></label>
        <button className={secondary} onClick={() => { setPage(1); setFilters(filtersDefault); }}>Đặt lại bộ lọc</button>
      </div>
      {loading && <p role="status" className="px-5 py-3 text-sm text-slate-600">Đang tải danh sách…</p>}
      {!loading && !error && !data.rows.length && <p className="px-5 py-6 text-center text-slate-600">Không có phụ huynh phù hợp.</p>}
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-600"><tr>{['Phụ huynh', 'Email', 'Học sinh liên kết', 'Trạng thái', 'Thao tác']
            .map((label) => <th scope="col" className="px-4 py-3 font-medium" key={label}>{label}</th>)}</tr></thead>
          <tbody>{data.rows.map((parent) => <tr className="border-b border-slate-100 hover:bg-blue-50/40" key={parent.id}>
            <td className="px-4 py-3"><button className="block text-left font-semibold text-slate-900 hover:text-blue-700" onClick={() => open('detail', parent)}>{parent.full_name}</button>
              <span className="text-xs text-slate-500">{parent.username}</span></td>
            <td className="px-4 py-3 text-slate-600">{parent.email || '—'}</td>
            <td className="px-4 py-3">{parent.students.slice(0, 2).map(s => <div key={s.studentCode} className="flex items-center gap-2">
              {s.studentName}{s.className && <span className="rounded bg-slate-100 px-1.5 text-xs text-slate-600">{s.className}</span>}</div>)}
              {!parent.students.length && <span className="text-slate-500">Chưa liên kết</span>}
              {parent.students.length > 2 && <span className="text-xs text-slate-600">+{parent.students.length - 2} học sinh</span>}</td>
            <td className="px-4 py-3"><span className={'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ' +
              (parent.is_active ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800')}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" />{parent.is_active ? 'Hoạt động' : 'Đã khóa'}</span></td>
            <td className="px-4 py-3"><div className="flex gap-1.5">
              {[['detail','visibility','Xem hồ sơ'], ['edit','edit','Chỉnh sửa'], ['link','link','Liên kết học sinh'],
                ['status',parent.is_active ? 'lock' : 'lock_open',parent.is_active ? 'Khóa' : 'Mở khóa']].map(([mode,symbol,label]) =>
                <button key={mode} title={label} aria-label={label + ' · ' + parent.full_name} disabled={mode === 'link' && !parent.is_active}
                  onClick={() => open(mode,parent)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-blue-700 hover:border-blue-300 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-40">{icon(symbol)}</button>)}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>
      <nav className="flex flex-wrap items-center justify-end gap-3 bg-slate-50/60 px-5 py-3 text-sm text-slate-600" aria-label="Phân trang">
        <button className={secondary} disabled={page === 1 || loading} onClick={() => setPage((n) => n - 1)}>Trước</button>
        <span>Trang {page} · {data.total} tài khoản</span>
        <button className={secondary} disabled={page * data.limit >= data.total || loading} onClick={() => setPage((n) => n + 1)}>Sau</button>
      </nav>
    </div>

    <Modal isOpen={Boolean(panel)} size={panel?.mode === 'status' ? 'md' : 'lg'} title={panel?.mode === 'status' ? statusAction : title[panel?.mode]} onClose={() => { if (!busy) setPanel(null); }}>
      {panelError && <p role="alert" className="mb-3 rounded bg-[#fef2f2] p-2 text-[#b91c1c]">{panelError}</p>}
      {panel && ['create', 'edit', 'link'].includes(panel.mode) && <form onSubmit={submit} className="space-y-3 text-sm">
        {panel.mode !== 'link' && (
          <section aria-labelledby="parent-account-heading" className="rounded-xl border border-slate-200">
            <h3 id="parent-account-heading" className="flex items-center gap-2 rounded-t-xl border-b border-slate-200 bg-slate-50 px-4 py-3 font-semibold text-slate-900">
              <span className="text-blue-700">{icon('person')}</span>Thông tin tài khoản
            </h3>
            <div className="grid gap-3 p-4 text-slate-700 sm:grid-cols-2">
              <label className="min-w-0 font-medium">Họ tên<input name="fullName" autoComplete="name" maxLength={100} required className={field + ' mt-1'} defaultValue={panel.parent?.full_name} /></label>
              <label className="min-w-0 font-medium">Email<input name="email" type="email" autoComplete="email" required className={field + ' mt-1'} defaultValue={panel.parent?.email} /></label>
              {panel.mode === 'create' && <>
                <label className="min-w-0 font-medium">Tài khoản<input name="username" autoComplete="username" minLength={3} required className={field + ' mt-1'} /></label>
                <div className="min-w-0">
                  <label htmlFor="parent-account-password" className="block font-medium">Mật khẩu cấp riêng</label>
                  <input id="parent-account-password" name="password" type="password" minLength={12} autoComplete="new-password" required className={field + ' mt-1'} aria-describedby="parent-password-hint" />
                  <span id="parent-password-hint" className="mt-1 block text-xs font-normal text-slate-600">Tối thiểu 12 ký tự.</span>
                </div>
                <label className="flex w-fit cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium sm:col-span-2">
                  <input className="h-4 w-4 accent-blue-700" name="isActive" type="checkbox" defaultChecked /> Tài khoản hoạt động
                </label>
              </>}
            </div>
          </section>
        )}
        {panel.mode === 'link' && <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-700 text-white">{icon('supervisor_account')}</span>
          <div className="min-w-0"><p className="text-xs text-slate-600">Phụ huynh</p><p className="break-words font-semibold text-slate-900">{panel.parent.full_name}</p></div>
        </div>}
        {panel.mode !== 'edit' && <section aria-labelledby="parent-student-picker-heading" className="space-y-3 rounded-xl border border-slate-200 p-4">
          <h3 id="parent-student-picker-heading" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="text-blue-700">{icon('school')}</span>Học sinh liên kết
          </h3>
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <label className="min-w-0 font-medium text-slate-700">Tìm học sinh<input className={field + ' mt-1'} placeholder="Họ tên hoặc mã học sinh" value={searchStudent} onChange={e => setSearchStudent(e.target.value)} /></label>
            <ClassFilter classes={classOptions} state={classState} value={searchClass} onChange={setSearchClass} />
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
              <h4 className="font-semibold text-slate-800">Danh sách học sinh</h4>
              <span aria-live="polite" className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800">Đã chọn {selection.length}</span>
            </div>
            <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto" aria-busy={studentsLoading}>
              {studentsLoading && <p role="status" className="p-4 text-center text-slate-500">Đang tải học sinh…</p>}
              {studentsError && <p role="alert" className="p-4 text-center text-red-700">{studentsError}</p>}
              {!studentsLoading && students.map(s => {
                const code = s.student_code ?? s.studentCode;
                const existing = links.find(row => row.student_code === code);
                const selected = selection.includes(code);
                return <label key={code} className={'flex items-center gap-3 px-4 py-2.5 ' + (existing ? 'bg-slate-50 text-slate-500' : selected ? 'bg-blue-50' : 'cursor-pointer hover:bg-slate-50')}>
                  <input className="h-4 w-4 shrink-0 accent-blue-700" type="checkbox" disabled={Boolean(existing)} checked={selected || Boolean(existing && !existing.deleted_at)}
                    onChange={e => { const checked = e.target.checked; setSelection(items => checked ? [...items, code] : items.filter(item => item !== code)); }} />
                  <span className="min-w-0 flex-1"><span className="block font-medium">{s.full_name ?? s.fullName}</span>
                    <span className="text-xs text-slate-500">{code}{(s.class_name || s.className) && ' · ' + (s.class_name || s.className)}</span></span>
                  {existing && <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs">{existing.deleted_at ? 'Đã hủy' : 'Đã liên kết'}</span>}
                </label>;
              })}
              {!studentsLoading && !studentsError && !students.length && <p className="p-4 text-center text-slate-500">Không tìm thấy học sinh.</p>}
            </div>
          </div>
          {panel.mode === 'link' && selection.map(code => <section key={code} className="space-y-3 rounded-xl border border-blue-100 p-4">
            <h4 className="font-semibold text-blue-900">Thiết lập liên kết · {code}</h4>
            <LinkFields suffix={'-' + code} />
          </section>)}
        </section>}
        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
          <button className={secondary} type="button" disabled={busy} onClick={() => setPanel(null)}>Hủy</button>
          <button className={action} type="submit" disabled={busy || (panel.mode === 'link' && !selection.length)}>
            {busy ? 'Đang lưu…' : panel.mode === 'link' ? 'Liên kết học sinh' : panel.mode === 'create' ? 'Tạo phụ huynh' : 'Lưu thay đổi'}
          </button>
        </footer>
      </form>}
      {panel?.mode === 'detail' && <div className="space-y-5">
        <header className="flex items-center gap-4 rounded-xl bg-gradient-to-r from-[#173b80] to-[#182954] p-5 text-white">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg font-semibold" aria-hidden="true">
            {panel.parent.full_name?.trim().split(/\s+/).slice(-1)[0]?.slice(0,1)}
          </span>
          <div className="min-w-0"><h3 className="break-words text-xl font-semibold">{panel.parent.full_name}</h3>
            {panel.parent.email && <p className="mt-1 break-all text-sm text-blue-100">{panel.parent.email}</p>}
          </div>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-900">Học sinh liên kết</h3>
          <button className={secondary + ' inline-flex items-center gap-1.5 hover:bg-blue-50'} disabled={!panel.parent.is_active} onClick={() => open('link', panel.parent)}>{icon('add_link')}Liên kết học sinh</button>
        </div>
        {links.map(row => <article className="overflow-hidden rounded-xl border border-slate-200" key={row.id}>
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div><h4 className="font-semibold text-slate-900">{row.student_name}</h4>
              <p className="mt-0.5 text-xs text-slate-600">Mã HS <span className="font-mono">{row.student_code}</span></p>
            </div>
            <div className="flex gap-2 text-xs font-medium">
              {row.class_name && <span className="rounded-md bg-blue-100 px-2 py-1 text-blue-800">Lớp {row.class_name}</span>}
              {row.deleted_at && <span className="rounded-md bg-slate-200 px-2 py-1 text-slate-700">Đã hủy</span>}
            </div>
          </header>
          {row.deleted_at
            ? <div className="flex items-center justify-between gap-2 p-4"><span className="text-sm text-slate-600">{row.relationship}</span><button className={secondary} disabled={busy || Boolean(row.student_deleted_at)}
              onClick={() => save(() => request(linkPath(row.student_code) + '/restore', { method: 'POST' }))}>Khôi phục</button></div>
            : <form onSubmit={e => { e.preventDefault(); const body = linkInput(new FormData(e.currentTarget));
              void save(() => request(linkPath(row.student_code), { method: 'PATCH', body })); }}>
              <div className="p-4"><LinkFields key={String(row.updated_at)} row={row} /></div>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
                <button type="button" disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50" onClick={() => setPanel({ mode: 'unlink', parent: panel.parent, row })}>{icon('link_off')}Hủy liên kết</button>
                <button className={action + ' inline-flex items-center gap-2 hover:bg-blue-800'} type="submit" disabled={busy}>{icon('check')}Cập nhật quan hệ</button>
              </footer>
            </form>}
        </article>)}
      </div>}
      {panel?.mode === 'unlink' && <div className="space-y-3">
        <p>Hủy liên kết giữa {panel.parent.full_name} và {panel.row.student_name}? Quyền xem qua liên kết này sẽ bị thu hồi. Tài khoản và hồ sơ học sinh được giữ lại.</p>
        <button className={action} disabled={busy} onClick={() => save(() => request(linkPath(panel.row.student_code), { method: 'DELETE' }), true)}>Xác nhận hủy liên kết</button>
      </div>}
      {panel?.mode === 'status' && <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <span className={'grid h-11 w-11 shrink-0 place-items-center rounded-xl ' + (panel.parent.is_active ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700')}>{icon(panel.parent.is_active ? 'lock' : 'lock_open')}</span>
          <div className="min-w-0"><p className="break-words font-semibold text-slate-900">{panel.parent.full_name}</p><p className="break-all text-sm text-slate-600">{panel.parent.username}</p></div>
        </div>
        <p className="text-sm leading-relaxed text-slate-700">{panel.parent.is_active ? 'Sau khi khóa, phụ huynh sẽ mất quyền truy cập cổng phụ huynh. Bạn có thể mở khóa lại sau.' : 'Sau khi mở khóa, phụ huynh có thể đăng nhập và xem các hồ sơ học sinh được cấp quyền.'}</p>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
          <button type="button" className={secondary} disabled={busy} onClick={() => setPanel(null)}>Hủy</button>
          <button className={'rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ' + (panel.parent.is_active ? 'bg-rose-700 hover:bg-rose-800' : 'bg-blue-700 hover:bg-blue-800')} disabled={busy} onClick={() => save(() => request('/parents/' + id + '/status', {
            method: 'PATCH', body: { isActive: !panel.parent.is_active },
          }), true)}>{busy ? 'Đang cập nhật…' : statusAction}</button>
        </footer>
      </div>}
      {panel?.mode === 'import' && <div className="space-y-3">
        <button className={secondary} onClick={template}>Tải mẫu Excel</button>
        <label className="block">Tệp XLSX<input className={field} disabled={busy} type="file" accept=".xlsx"
          onChange={(e) => readExcel(e.target.files?.[0])} /></label>
        {preview && <p>{preview.count} dòng hợp lệ · {preview.errors.length} dòng lỗi</p>}
        {preview?.errors.map((item) => <p role="alert" key={item.line}>Dòng {item.line}: {item.message}</p>)}
        <button className={action} disabled={busy || !preview || preview.errors.length > 0}
          onClick={() => save(() => request('/parents/import/confirm', { method: 'POST', body: { rows: fileRows } }), true)}>Xác nhận nhập</button>
      </div>}
    </Modal>
  </section>;
}

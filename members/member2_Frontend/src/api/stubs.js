/** Tầng giao diện React. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
import { apiClient } from './client.js';

// Generic stub factory: tries real API first, logs call, falls back gracefully to stub
const createStub = (name, endpoint) => async (payload) => {
  console.log(`[API CALL] ${name}`, payload);
  try {
    if (endpoint) {
      const result = await apiClient(endpoint, { method: 'POST', body: payload });
      return result;
    }
  } catch (err) {
    console.info(`[API Fallback] Endpoint ${endpoint || name} chưa sẵn sàng hoặc offline. Sử dụng mock data.`);
  }

  return new Promise((resolve) =>
    setTimeout(() => resolve({ success: true, data: payload, source: 'stub' }), 300)
  );
};

// ── GET Data Fetchers from PostgreSQL ──────────────────────────────────────────

/**
 * Lấy danh sách học sinh có phân trang server-side.
 * Truyền page/limit/search/className/status để kích hoạt phân trang.
 * Nếu server cũ không hỗ trợ envelope, tự wrap về dạng chuẩn.
 *
 * @param {{ page?, limit?, search?, className?, status? }} opts
 * @returns {Promise<{ data: Array, total: number, page: number, totalPages: number }>}
 */
export const fetchStudentsPaginated = async ({ page = 1, limit = 20, search = '', className = '', status = '' } = {}) => {
  const params = new URLSearchParams({ page, limit });
  if (search) params.set('search', search);
  if (className) params.set('className', className);
  if (status) params.set('status', status);
  const data = await apiClient(`/students?${params.toString()}`);
  // Hỗ trợ cả envelope mới { success, data, total, page, totalPages }
  // lẫn mảng thuần (tương thích ngược khi server chưa cập nhật)
  if (data && typeof data === 'object' && !Array.isArray(data) && Array.isArray(data.data)) {
    return { data: data.data, total: data.total, page: data.page, totalPages: data.totalPages };
  }
  // Fallback: server trả mảng thuần
  const arr = Array.isArray(data) ? data : [];
  return { data: arr, total: arr.length, page: 1, totalPages: 1 };
};

export const fetchStudents = async (className) => {
  try {
    const url = className ? `/students?className=${encodeURIComponent(className)}` : '/students';
    const data = await apiClient(url);
    if (Array.isArray(data) && data.length > 0) return data;
  } catch {
    console.info('[API Fallback] Không lấy được danh sách học sinh từ PostgreSQL, dùng mockData.');
  }
  return null;
};

/**
 * Lấy sổ điểm theo phạm vi được cấp và kỳ đang xem.
 * @param {string} studentCode - Mã học sinh.
 * @param {string} [className] - Bộ lọc lớp.
 * @param {string} [subjectName] - Bộ lọc môn.
 * @param {Object} [term] - Học kỳ và năm học.
 * @returns {Promise<Object[]|null>} Điểm trong phạm vi hoặc null khi không có dữ liệu.
 */
export const fetchGradeBook = async (studentCode, className, subjectName, term) => {
  try {
    let query = [];
    if (studentCode) query.push(`studentCode=${encodeURIComponent(studentCode)}`);
    if (className) query.push(`className=${encodeURIComponent(className)}`);
    if (subjectName) query.push(`subjectName=${encodeURIComponent(subjectName)}`);
    if (term?.semester) query.push(`semester=${encodeURIComponent(term.semester)}`);
    if (term?.schoolYear) query.push(`schoolYear=${encodeURIComponent(term.schoolYear)}`);
    const qStr = query.length > 0 ? `?${query.join('&')}` : '';
    const data = await apiClient(`/gradebook${qStr}`);
    if (Array.isArray(data) && data.length > 0) return data;
  } catch {
    console.info('[API Fallback] Không lấy được sổ điểm từ PostgreSQL, dùng mockData.');
  }
  return null;
};

/**
 * Đọc điểm danh theo lớp, ngày và tiết. Mảng rỗng nghĩa là chưa ghi nhận điểm danh.
 * @param {string} className - Tên lớp.
 * @param {string} attDate - Ngày điểm danh dạng YYYY-MM-DD.
 * @param {number} period - Tiết học hoặc 0 cho lượt đầu giờ.
 * @returns {Promise<Object[]>} Dữ liệu đã lưu từ API.
 * @throws {Error} Khi yêu cầu thất bại hoặc dữ liệu trả về sai định dạng.
 */
export const fetchAttendance = async (className, attDate, period) => {
  const params = new URLSearchParams({ className, attDate, period });
  const data = await apiClient(`/attendance?${params}`);
  if (!Array.isArray(data)) throw new Error('Dữ liệu điểm danh trả về không hợp lệ.');
  return data;
};

/**
 * Nộp đơn xin nghỉ học.
 * @param {{ studentCode, fromDate, toDate, reason }} payload
 */
export const submitLeaveRequest = async (payload) => {
  const data = await apiClient('/leave-requests', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Nộp đơn xin nghỉ thất bại');
  return data;
};

export const fetchLeaveRequests = async (className, studentCode) => {
  try {
    let query = [];
    if (className) query.push(`className=${encodeURIComponent(className)}`);
    if (studentCode) query.push(`studentCode=${encodeURIComponent(studentCode)}`);
    const qStr = query.length > 0 ? `?${query.join('&')}` : '';
    const data = await apiClient(`/leave-requests${qStr}`);
    if (Array.isArray(data)) return data;
  } catch {
    console.info('[API Fallback] Không lấy được đơn xin nghỉ từ PostgreSQL, dùng mockData.');
  }
  return null;
};

export const fetchTuitions = async (className, studentCode) => {
  try {
    let query = [];
    if (className) query.push(`className=${encodeURIComponent(className)}`);
    if (studentCode) query.push(`studentCode=${encodeURIComponent(studentCode)}`);
    const qStr = query.length > 0 ? `?${query.join('&')}` : '';
    const data = await apiClient(`/tuition${qStr}`);
    if (Array.isArray(data)) return data;
  } catch {
    console.info('[API Fallback] Không lấy được thông tin học phí từ PostgreSQL, dùng mockData.');
  }
  return null;
};

/**
 * Lấy danh sách khoản thu học phí có phân trang Server-side (mỗi lần 20 khoản thu)
 * kết hợp tìm kiếm trên toàn bộ CSDL theo Họ tên (full_name) hoặc Mã học sinh (student_code).
 *
 * @param {Object} [opts={}] - Tham số phân trang và bộ lọc tìm kiếm
 * @param {number} [opts.page=1] - Số trang cần tải (bắt đầu từ 1)
 * @param {number} [opts.limit=20] - Số bản ghi mỗi trang (truyền 0 để lấy toàn bộ khi Xuất Excel)
 * @param {string} [opts.search=''] - Từ khóa tìm kiếm theo tên hoặc mã học sinh
 * @param {string} [opts.className=''] - Lọc theo lớp học
 * @param {string} [opts.status=''] - Lọc theo trạng thái ('paid' | 'unpaid' | 'partial')
 * @returns {Promise<{
 *   data: Array<Object>,
 *   total: number,
 *   page: number,
 *   limit: number,
 *   totalPages: number,
 *   summary: { totalDue: number, totalPaid: number, totalDebt: number, rate: number, paidCount: number, unpaidCount: number },
 *   classes: Array<string>
 * }>}
 */
export const fetchTuitionsPaginated = async ({ page = 1, limit = 20, search = '', className = '', status = '' } = {}) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search && String(search).trim()) params.set('search', String(search).trim());
  if (className && className !== 'all') params.set('className', className);
  if (status && status !== 'all') params.set('status', status);

  const res = await apiClient(`/tuition?${params.toString()}`);

  // Phản hồi chuẩn có envelope phân trang từ Backend
  if (res && typeof res === 'object' && !Array.isArray(res) && Array.isArray(res.data)) {
    return {
      data: res.data,
      total: res.total ?? res.data.length,
      page: res.page ?? page,
      limit: res.limit ?? limit,
      totalPages: res.totalPages ?? 1,
      summary: res.summary ?? {
        totalDue: 0,
        totalPaid: 0,
        totalDebt: 0,
        rate: 0,
        paidCount: 0,
        unpaidCount: 0,
      },
      classes: Array.isArray(res.classes) ? res.classes : [],
    };
  }

  // Fallback tương thích ngược nếu server trả mảng thuần
  const arr = Array.isArray(res) ? res : [];
  const totalDue = arr.reduce((s, r) => s + (parseFloat(r.amount_due || r.amountDue || 0) || 0), 0);
  const totalPaid = arr.reduce((s, r) => s + (parseFloat(r.amount_paid || r.amountPaid || 0) || 0), 0);
  const paidCount = arr.filter((r) => {
    const due = parseFloat(r.amount_due || r.amountDue || 0);
    const paid = parseFloat(r.amount_paid || r.amountPaid || 0);
    return String(r.status || '').toLowerCase() === 'paid' || (due > 0 && paid >= due);
  }).length;
  return {
    data: limit > 0 ? arr.slice((page - 1) * limit, page * limit) : arr,
    total: arr.length,
    page,
    limit,
    totalPages: limit > 0 ? Math.max(1, Math.ceil(arr.length / limit)) : 1,
    summary: {
      totalDue,
      totalPaid,
      totalDebt: Math.max(0, totalDue - totalPaid),
      rate: totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0,
      paidCount,
      unpaidCount: arr.length - paidCount,
    },
    classes: [...new Set(arr.map((r) => r.class_name || r.className).filter(Boolean))].sort(),
  };
};

/**
 * Lấy danh mục lớp hoặc chỉ lớp đã phân công cho giáo viên đang đăng nhập.
 * @param {Object} [options] - Tùy chọn nguồn danh sách lớp.
 * @param {boolean} [options.teachingOnly=false] - Giới hạn phạm vi theo lớp đang dạy.
 * @returns {Promise<Array<Object>>} Danh sách lớp từ API.
 * @throws {Error} Khi API danh mục lớp trả lỗi.
 */
export const fetchClasses = async ({ teachingOnly = false } = {}) => {
  try {
    const data = await apiClient(teachingOnly ? '/classes/teaching' : '/classes');
    if (Array.isArray(data) && data.length > 0) return data;
  } catch {
    console.info('[API Fallback] Không lấy được danh mục lớp từ PostgreSQL.');
  }
  return null;
};

/**
 * Phân công lớp chủ nhiệm cho GVCN.
 * @param {string} className - tên lớp (vd: "10A1")
 * @param {number} userId - id của GVCN
 */
export const assignHomeroomClass = async (className, userId) => {
  const data = await apiClient(`/classes/${encodeURIComponent(className)}/homeroom`, {
    method: 'PUT',
    body: { userId },
  });
  if (!data?.success) throw new Error(data?.message || 'Phân công lớp chủ nhiệm thất bại');
  return data;
};

/**
 * Hủy phân công lớp chủ nhiệm.
 * @param {string} className - tên lớp cần hủy phân công
 */
export const removeHomeroomClass = async (className) => {
  const data = await apiClient(`/classes/${encodeURIComponent(className)}/homeroom`, {
    method: 'DELETE',
  });
  if (!data?.success) throw new Error(data?.message || 'Hủy phân công lớp chủ nhiệm thất bại');
  return data;
};

export const fetchSubjects = async () => {
  try {
    const data = await apiClient('/subjects');
    if (Array.isArray(data) && data.length > 0) return data;
  } catch {
    console.info('[API Fallback] Không lấy được danh mục môn từ PostgreSQL.');
  }
  return null;
};

/**
 * Tạo mới lớp học (PBI-44 - BGH)
 * @param {{ className: string, gradeLevel: number, gvcnName?: string }} payload
 */
export const createClass = async (payload) => {
  return apiClient('/classes', { method: 'POST', body: payload });
};

/**
 * Cập nhật thông tin lớp học theo ID hoặc tên lớp (PBI-44 - BGH)
 * @param {number|string} id
 * @param {{ className?: string, gradeLevel?: number, gvcnName?: string }} payload
 */
export const updateClass = async (id, payload) => {
  return apiClient(`/classes/${encodeURIComponent(id)}`, { method: 'PUT', body: payload });
};

/**
 * Xóa lớp học theo ID hoặc tên lớp (PBI-44 - BGH)
 * @param {number|string} id
 */
export const deleteClass = async (id) => {
  return apiClient(`/classes/${encodeURIComponent(id)}`, { method: 'DELETE' });
};

/**
 * Tạo mới môn học (PBI-44 - BGH)
 * @param {{ code: string, name: string, credits?: number }} payload
 */
export const createSubject = async (payload) => {
  return apiClient('/subjects', { method: 'POST', body: payload });
};

/**
 * Cập nhật môn học theo ID hoặc mã môn (PBI-44 - BGH)
 * @param {number|string} id
 * @param {{ code?: string, name?: string, credits?: number }} payload
 */
export const updateSubject = async (id, payload) => {
  return apiClient(`/subjects/${encodeURIComponent(id)}`, { method: 'PUT', body: payload });
};

/**
 * Xóa môn học theo ID hoặc mã môn (PBI-44 - BGH)
 * @param {number|string} id
 */
export const deleteSubject = async (id) => {
  return apiClient(`/subjects/${encodeURIComponent(id)}`, { method: 'DELETE' });
};

/**
 * Lấy đồng thời danh sách học sinh và danh sách lớp cho StudentListPage.
 * Nếu user là GVCN, backend tự lọc chỉ trả học sinh lớp chủ nhiệm.
 * @param {string|null} className - lọc thêm từ frontend (optional)
 * @returns {{ students: Array, classes: Array, restrictedClassName: string|null }}
 */
export const fetchStudentListData = async (className = null) => {
  const qs = className ? `?className=${encodeURIComponent(className)}` : '';
  const [rawStudents, rawClasses] = await Promise.all([
    apiClient(`/students${qs}`),
    apiClient('/classes'),
  ]);

  const students = (Array.isArray(rawStudents) ? rawStudents : []).map((s) => ({
    id: s.student_code || s.studentCode || String(s.id),
    name: s.full_name || s.fullName || '',
    className: s.class_name || s.className || '',
    gender: s.gender || '',
    dob: s.dob || '',
    parentName: s.parent_name || s.parentName || '',
    parentPhone: s.parent_phone || s.parentPhone || '',
    gpa: s.gpa != null ? parseFloat(s.gpa) : null,
    academicRank: s.academic_rank || s.academicRank || '',
    conductRank: s.conduct_rank || s.conductRank || 'Tốt',
    avatar: s.avatar || null,
    status: (s.status || 'ACTIVE').toLowerCase() === 'active' ? 'active' : 'inactive',
  }));

  const classes = (Array.isArray(rawClasses) ? rawClasses : []).map((c) => ({
    id: c.class_name || c.className || String(c.id),
    name: c.class_name || c.className || String(c.id),
  }));

  // Nếu backend đã lọc theo lớp (GVCN), tất cả students cùng 1 lớp
  // → phát hiện bằng cách xem có bao nhiêu className khác nhau
  const classNamesInResult = [...new Set(students.map((s) => s.className).filter(Boolean))];
  const restrictedClassName = classNamesInResult.length === 1 ? classNamesInResult[0] : null;

  return { students, classes, restrictedClassName };
};

/**
 * Lấy dữ liệu tổng hợp dashboard dành cho Ban Giám Hiệu.
 * Trả về: { totalStudents, totalTeachers, attendanceRate, passingRate,
 *           lowAttendanceClasses, lowGpaStudents, attendanceTrend }
 * Ném lỗi khi API thất bại (không fallback sang mock).
 */
/**
 * Lấy tổng hợp chuyên cần theo lớp cho BGH.
 * @param {{ dateFrom?: string, dateTo?: string, className?: string }} filters
 * @returns {{ summaries: Array, classNames: Array<string> }}
 */
export const fetchAttendanceSummary = async ({ dateFrom, dateTo, className } = {}) => {
  const params = new URLSearchParams();
  if (dateFrom) params.append('dateFrom', dateFrom);
  if (dateTo) params.append('dateTo', dateTo);
  if (className && className !== 'all') params.append('className', className);

  const qs = params.toString();
  const data = await apiClient(`/attendance/summary${qs ? `?${qs}` : ''}`);
  if (!data?.success) {
    throw new Error(data?.message || 'Lỗi khi tải dữ liệu chuyên cần');
  }
  return { summaries: data.summaries ?? [], classNames: data.classNames ?? [] };
};

/**
 * Lấy toàn bộ dữ liệu trang GradebookPage:
 * { classes, subjects, students, gradeRows }
 * @param {{ className, semester, schoolYear }} params
 */
export const fetchGradebookPageData = async ({ className, semester, schoolYear }) => {
  const qs = new URLSearchParams({ className, semester: semester ?? "", schoolYear: schoolYear ?? "" }).toString();
  const data = await apiClient(`/gradebook/page-data?${qs}`);
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải dữ liệu sổ điểm');
  return data;
};

/**
 * Lưu hàng loạt điểm từ spreadsheet.
 * @param {{ className, semester, schoolYear, items: Array }} payload
 */
export const saveGradebookSpreadsheet = async (payload) => {
  const data = await apiClient('/gradebook/save-spreadsheet', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Lưu điểm thất bại');
  return data;
};

export const fetchBGHDashboard = async () => {
  const data = await apiClient('/dashboard/bgh');
  if (!data?.success) {
    throw new Error(data?.message || 'Lỗi khi tải dữ liệu dashboard BGH');
  }
  return data.data;
};

// ── POST / Action Handlers ───────────────────────────────────────────────────

/**
 * Đăng nhập qua API thật. KHÔNG có fallback giả thành công.
 * Nếu API lỗi (sai mật khẩu, không kết nối được,...) sẽ throw lỗi thực sự.
 * Chú ý: AuthContext.jsx đã gọi trực tiếp apiClient('/auth/login'), hàm này
 * giữ lại để tương thích với các file khác có thể gọi trực tiếp.
 */
export const handleLoginSubmit = async ({ username, password, role }) => {
  console.log('[API CALL] handleLoginSubmit -> Node.js Express Backend', { username, role });
  const data = await apiClient('/auth/login', {
    method: 'POST',
    body: { username, password, role },
  });
  return data;
};

export const handleSaveGrades       = null; // deprecated — dùng saveGradebookSpreadsheet() thay thế
/**
 * Lưu điểm danh lên backend thật và xác nhận máy chủ đã lưu đủ số bản ghi.
 * Ném lỗi nếu API thất bại — KHÔNG fallback giả thành công để bảo toàn tính toàn vẹn dữ liệu.
 *
 * @param {{ className, attDate, period, subjectName?, entries: Array }} payload
 * @returns {Promise<{ success, count }>}
 * @throws {Error} khi server phản hồi lỗi, chưa xác nhận đủ số lượng, hoặc mất kết nối
 */
export const handleSaveAttendance = async (payload) => {
  const result = await apiClient('/attendance/save', { method: 'POST', body: payload });
  if (!result?.success || (Array.isArray(payload?.entries) && result.count != null && result.count !== payload.entries.length)) {
    throw new Error(result?.message || 'Máy chủ chưa xác nhận lưu đầy đủ điểm danh.');
  }
  return result;
};
export const handleSendNotification = createStub('handleSendNotification', '/notifications/send');
export const handleExportReport = createStub('handleExportReport', '/reports/export');

// ── Schedule API ─────────────────────────────────────────────────────────────

/**
 * Lấy lịch tuần theo quyền của tài khoản đang đăng nhập.
 * @param {string} classId - Lớp BGH chọn hoặc chuỗi rỗng cho phạm vi suy ra từ phiên.
 * @param {string} weekStart - YYYY-MM-DD
 * @param {string} [studentCode] - Học sinh liên kết phụ huynh đang chọn.
 * @returns {Promise<Object>} Các tiết trong tuần và danh mục nếu là BGH.
 */
export const fetchSchedulePageData = async (classId, weekStart, studentCode) => {
  const params = new URLSearchParams({ weekStart });
  if (classId) params.set('classId', classId);
  if (studentCode) params.set('studentCode', studentCode);
  const data = await apiClient(`/schedules?${params}`);
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải dữ liệu thời khóa biểu');
  return data;
};

/**
 * Lưu (upsert) một slot thời khóa biểu.
 * @param {object} slot - { classId, weekStart, dayOfWeek, period, subjectName, teacherName, room }
 * @returns {object} slot đã lưu
 */
export const handleSaveScheduleSlot = async (slot) => {
  const data = await apiClient('/schedules', { method: 'POST', body: slot });
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi lưu tiết học');
  return data.data;
};

/**
 * Xóa một slot thời khóa biểu.
 */
export const handleDeleteScheduleSlot = async ({ classId, weekStart, dayOfWeek, period }) => {
  const data = await apiClient('/schedules', {
    method: 'DELETE',
    body: { classId, weekStart, dayOfWeek, period },
  });
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi xóa tiết học');
  return data;
};

/**
 * Lấy lịch cố định hàng tuần (schedule_templates) của một lớp.
 * Không phụ thuộc vào tuần cụ thể.
 * @param {string} classId
 * @returns {Array<{ id, classId, dayOfWeek, period, subjectName, teacherName, room }>}
 */
export const fetchScheduleTemplates = async (classId = '') => {
  try {
    const queryStr = classId ? `?classId=${encodeURIComponent(classId)}` : '';
    const data = await apiClient(`/schedules/templates${queryStr}`);
    if (data?.success) return data.templates ?? [];
  } catch {
    console.info('[API Fallback] Không lấy được schedule templates, bỏ qua kiểm tra lịch.');
  }
  return [];
};
export const handleCreateUser = createStub('handleCreateUser', '/users/create');
export const handleUpdateUser = createStub('handleUpdateUser', '/users/update');
export const handleDeactivateUser = createStub('handleDeactivateUser', '/users/deactivate');

// ── User Management API (Settings) ───────────────────────────────────────────

/**
 * Lấy danh sách toàn bộ người dùng.
 * @returns {Array<{ id, name, username, email, role, isActive, createdAt }>}
 */
export const fetchUsers = async () => {
  const data = await apiClient('/users');
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải danh sách người dùng');
  return data.data;
};

/**
 * Tạo người dùng mới.
 * @param {{ username, password, fullName, email, role, isActive? }} payload
 */
export const createUser = async (payload) => {
  const data = await apiClient('/users', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Tạo tài khoản thất bại');
  return data.data;
};

/**
 * Cập nhật thông tin người dùng.
 * @param {number} id
 * @param {{ fullName?, email?, role?, isActive?, password? }} payload
 */
export const updateUser = async (id, payload) => {
  const data = await apiClient(`/users/${id}`, { method: 'PUT', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Cập nhật tài khoản thất bại');
  return data.data;
};

/**
 * Vô hiệu hóa tài khoản.
 * @param {number} id
 */
export const deactivateUser = async (id) => {
  const data = await apiClient(`/users/${id}/deactivate`, { method: 'PATCH' });
  if (!data?.success) throw new Error(data?.message || 'Vô hiệu hóa tài khoản thất bại');
  return data.data;
};

export const handleApproveGradeBook = createStub('handleApproveGradeBook', '/gradebook/approve');
export const handleLockAllGradeBooks = createStub('handleLockAllGradeBooks', '/gradebook/lock-all');

// ── Report API (BGH) ──────────────────────────────────────────────────────────

/**
 * Lấy toàn bộ dữ liệu báo cáo BGH.
 * @param {{ semester: string, schoolYear: string }} filters
 * @returns {{ gradeBookList, hoclucByGrade, classNames, avgBySubject, submissionRate, scoreDistribution }}
 */
export const fetchBGHReportData = async ({ semester, schoolYear } = {}) => {
  const data = await apiClient(
    `/reports/bgh?semester=${encodeURIComponent(semester ?? '')}&schoolYear=${encodeURIComponent(schoolYear ?? '')}`
  );
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải dữ liệu báo cáo');
  return data;
};

/**
 * Ký duyệt sổ điểm một lớp.
 * @returns {{ classId, className, status, approvedAt }}
 */
export const approveBGHGradeBook = async ({ classId, semester, schoolYear }) => {
  const data = await apiClient('/reports/bgh/approve', {
    method: 'POST',
    body: { classId, semester, schoolYear },
  });
  if (!data?.success) throw new Error(data?.message || 'Ký duyệt thất bại');
  return data.data;
};

/**
 * Khóa sổ điểm toàn trường.
 */
export const lockAllBGHGradeBooks = async ({ semester, schoolYear }) => {
  const data = await apiClient('/reports/bgh/lock-all', {
    method: 'POST',
    body: { semester, schoolYear },
  });
  if (!data?.success) throw new Error(data?.message || 'Khóa sổ thất bại');
  return data;
};

/**
 * Xóa hẳn tài khoản (chỉ áp dụng cho tài khoản đã bị vô hiệu hóa).
 */
export const deleteUser = async (id) => {
  const data = await apiClient(`/users/${id}`, { method: 'DELETE' });
  if (!data?.success) throw new Error(data?.message || 'Xóa tài khoản thất bại');
  return data.data;
};

// ── Closure (Chốt sổ điểm) API ────────────────────────────────────────────────

/**
 * Lấy trạng thái chốt sổ của một lớp.
 * @param {{ classId: string, semester: string, schoolYear: string }}
 * @returns closure object hoặc null nếu chưa có
 */
export const fetchClosureStatus = async ({ classId, semester, schoolYear }) => {
  try {
    const qs = new URLSearchParams({ classId, semester, schoolYear }).toString();
    const data = await apiClient(`/gradebook/closure?${qs}`);
    return data?.data ?? null;
  } catch (err) {
    // 404 nghĩa là chưa có bản ghi → trả null
    if (err?.status === 404 || String(err?.message).includes('404')) return null;
    throw err;
  }
};

/**
 * Chốt sổ điểm.
 * @param {{ classId, className, gvcnName, semester, schoolYear }}
 * @returns closure DTO
 */
export const submitClosure = async ({ classId, className, gvcnName, semester, schoolYear }) => {
  const data = await apiClient('/gradebook/closure/submit', {
    method: 'POST',
    body: { classId, className, gvcnName, semester, schoolYear },
  });
  if (!data?.success) throw new Error(data?.message || 'Chốt sổ điểm thất bại');
  return data.data;
};

/**
 * Gửi đơn xin mở khóa sổ điểm.
 * @param {{ classId, className, gvcnName, semester, schoolYear, reason }}
 */
export const requestUnlock = async ({ classId, className, gvcnName, semester, schoolYear, reason }) => {
  const data = await apiClient('/gradebook/closure/request-unlock', {
    method: 'POST',
    body: { classId, className, gvcnName, semester, schoolYear, reason },
  });
  if (!data?.success) throw new Error(data?.message || 'Gửi đơn xin mở khóa thất bại');
  return data;
};

// ── Notifications API ─────────────────────────────────────────────────────────

/**
 * Lấy danh sách thông báo của user hiện tại.
 * @returns {Array}
 */
export const fetchNotifications = async () => {
  const data = await apiClient('/notifications');
  return data?.data ?? [];
};

/**
 * Lấy số thông báo chưa đọc.
 * @returns {number}
 */
export const fetchUnreadCount = async () => {
  const data = await apiClient('/notifications/unread-count');
  return data?.count ?? 0;
};

/**
 * Đánh dấu thông báo đã đọc.
 * @param {string|number} id
 */
export const markNotificationRead = async (id) => {
  await apiClient(`/notifications/${id}/read`, { method: 'PATCH' });
};

/**
 * Đánh dấu tất cả thông báo chưa đọc của user hiện tại là đã đọc.
 * @returns {{ updatedCount: number }}
 */
export const markAllNotificationsRead = async () => {
  const data = await apiClient('/notifications/read-all', { method: 'PATCH' });
  return data ?? { updatedCount: 0 };
};

/**
 * BGH gửi thông báo broadcast theo nhóm đối tượng.
 * @param {{ title, content, targetGrade?, targetRole?, specificClass?, relatedSemester? }} payload
 * @returns {Promise<Object>} notification vừa tạo
 */
export const broadcastNotification = async (payload) => {
  const data = await apiClient('/notifications/broadcast', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Gửi thông báo thất bại.');
  return data.data;
};

/**
 * BGH duyệt mở khóa sổ điểm.
 * @param {{ notificationId, classId, className, gvcnUsername, semester, schoolYear }}
 */
export const approveBGHUnlock = async ({ notificationId, classId, className, gvcnUsername, semester, schoolYear }) => {
  const data = await apiClient('/reports/bgh/approve-unlock', {
    method: 'POST',
    body: { notificationId, classId, className, gvcnUsername, semester, schoolYear },
  });
  if (!data?.success) throw new Error(data?.message || 'Duyệt mở khóa thất bại');
  return data;
};

// ── Communication API (Sổ liên lạc) ──────────────────────────────────────────

/**
 * Lấy danh sách liên hệ theo role (PH: BGH + GVCN các lớp của con; GVCN: lớp chủ nhiệm).
 */
export const fetchCommunicationContacts = async () => {
  const data = await apiClient('/communication/contacts');
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải danh sách người liên hệ');
  return data.data;
};

/**
 * Lấy dữ liệu khởi tạo trang: { classes, notifications }
 * @param {string|null} className - lọc thông báo theo lớp
 */
export const fetchCommunicationPageData = async (className = null) => {
  const qs = className ? `?className=${encodeURIComponent(className)}` : '';
  const data = await apiClient(`/communication/page-data${qs}`);
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải dữ liệu sổ liên lạc');
  return data;
};

/**
 * Lấy danh sách học sinh (phụ huynh) theo lớp.
 * @param {string} className
 * @returns {Array<{ id, name, className, parentName, parentPhone }>}
 */
export const fetchCommunicationStudents = async (className) => {
  const data = await apiClient(`/communication/students?className=${encodeURIComponent(className)}`);
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải danh sách học sinh');
  return data.data;
};

/**
 * Gửi thông báo mới.
 * @param {{ title, content, type, senderId, recipients }} payload
 * @returns notification DTO
 */
export const sendCommunicationNotification = async (payload) => {
  const data = await apiClient('/communication/notifications', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Gửi thông báo thất bại');
  return data.data;
};

/**
 * Lấy thread tin nhắn của một học sinh theo kênh trao đổi (GVCN hoặc BGH).
 * @param {string} studentId
 * @param {string} [conversationType='GVCN']
 * @returns {Array<{ id, from, text, conversationType, sentAt }>}
 */
export const fetchMessageThread = async (studentId, conversationType = 'GVCN') => {
  const qs = `?studentId=${encodeURIComponent(studentId)}&conversationType=${encodeURIComponent(conversationType || 'GVCN')}`;
  const data = await apiClient(`/communication/messages${qs}`);
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải tin nhắn');
  return data.data;
};

/**
 * Gửi tin nhắn vào thread.
 * @param {{ studentId, className, fromRole, message, conversationType }} payload
 * @returns message DTO
 */
export const sendMessageToThread = async (payload) => {
  const data = await apiClient('/communication/messages', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Gửi tin nhắn thất bại');
  return data.data;
};

// ── GVCN Dashboard API ────────────────────────────────────────────────────────

/**
 * Lấy toàn bộ dữ liệu Dashboard GVCN.
 * @returns {{ classInfo, students, todayAttendance, pendingLeaves, conductSummary, conductPct }}
 */
export const fetchGVCNDashboard = async () => {
  const data = await apiClient('/dashboard/gvcn');
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải dữ liệu Dashboard GVCN');
  return data.data;
};

/**
 * Gửi quyết định duyệt hoặc từ chối đơn nghỉ cho lớp chủ nhiệm.
 * @param {string|number} id - Mã đơn nghỉ.
 * @param {string} action - Quyết định xử lý đơn.
 * @param {string} [reviewNote] - Ghi chú cho người gửi đơn.
 * @returns {Promise<Object>} Phản hồi xử lý đơn nghỉ.
 * @throws {Error} Khi API từ chối hoặc không lưu được quyết định.
 */
export const processLeaveRequest = async (id, action, reviewNote) => {
  const data = await apiClient(`/dashboard/gvcn/leave-requests/${id}`, {
    method: 'PATCH',
    body: { action, reviewNote },
  });
  if (!data?.success) throw new Error(data?.message || 'Xử lý đơn nghỉ thất bại');
  return data.data;
};

// ── Settings / Permissions API ────────────────────────────────────────────────

/**
 * Lấy ma trận phân quyền từ server.
 * @returns {object} matrix { [moduleId]: { [role]: boolean } }
 */
export const fetchPermissions = async () => {
  const data = await apiClient('/settings/permissions');
  if (!data?.success) throw new Error(data?.message || 'Lỗi khi tải phân quyền');
  return data.data;
};

/**
 * Lưu ma trận phân quyền.
 * @param {object} matrix
 */
export const savePermissions = async (matrix) => {
  const data = await apiClient('/settings/permissions', { method: 'PUT', body: { matrix } });
  if (!data?.success) throw new Error(data?.message || 'Lưu phân quyền thất bại');
  return data.data;
};

/**
 * Cập nhật hạnh kiểm học sinh (UC-GVCN-07).
 * @param {string|number} studentId
 * @param {{ conductRank: string, schoolYear: string, semester: string }} payload
 * @returns student DTO sau khi cập nhật
 */
export const updateStudentConduct = async (studentId, { conductRank, schoolYear, semester }) => {
  const data = await apiClient(`/students/${encodeURIComponent(studentId)}/conduct`, {
    method: 'PUT',
    body: { conductRank, schoolYear, semester },
  });
  if (!data?.success) throw new Error(data?.message || 'Cập nhật hạnh kiểm thất bại');
  return data.data;
};

// ── Grade Review Request API (UC-GVBM-09) ────────────────────────────────────

/**
 * Học sinh nộp đơn yêu cầu phúc khảo điểm.
 * @param {{ studentCode, subjectName, semester, schoolYear, reason, currentScore }} payload
 * @returns {{ id, status }}
 */
export const submitGradeReviewRequest = async ({ studentCode, subjectName, semester, schoolYear, reason, currentScore }) => {
  const data = await apiClient('/gradebook/review-request', {
    method: 'POST',
    body: { studentCode, subjectName, semester, schoolYear, reason, currentScore },
  });
  if (!data?.success) throw new Error(data?.message || 'Nộp đơn phúc khảo thất bại');
  return data.data;
};

/**
 * GV/GVCN/BGH xem danh sách đơn phúc khảo điểm (GET /api/gradebook/review-requests).
 * Hỗ trợ truyền object `{ status, subjectName }` hoặc chuỗi `subjectName`.
 * @param {{ status?: string, subjectName?: string } | string} [params={}]
 * @returns {Promise<Array<Object>>}
 */
export const fetchGradeReviewRequests = async (params = {}) => {
  const normalized = typeof params === 'string'
    ? { status: 'PENDING', subjectName: params }
    : (params ?? {});
  const { status = 'PENDING', subjectName } = normalized;
  const qs = new URLSearchParams();
  if (status) qs.set('status', status);
  if (subjectName) qs.set('subjectName', subjectName);
  const suffix = qs.toString();
  const data = await apiClient(`/gradebook/review-requests${suffix ? `?${suffix}` : ''}`);
  if (!data?.success) throw new Error(data?.message || 'Không tải được danh sách đơn phúc khảo');
  return data.data ?? [];
};

/**
 * GV/GVCN/BGH duyệt hoặc từ chối đơn phúc khảo điểm (PATCH /api/gradebook/review-requests/:id).
 * @param {number|string} id - ID đơn phúc khảo
 * @param {{ status: 'APPROVED'|'REJECTED', reviewerNote?: string }} payload
 * @returns {Promise<Object>} Đơn phúc khảo sau khi cập nhật
 */
export const reviewGradeRequest = async (id, { status, reviewerNote = '' }) => {
  const data = await apiClient(`/gradebook/review-requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { status, reviewerNote },
  });
  if (!data?.success) throw new Error(data?.message || 'Xử lý đơn phúc khảo thất bại');
  return data.data ?? data;
};
// ── Tuition & VietQR Payment API (SD-04 / UC-PAR-08) ──────────────────────────

/**
 * Khởi tạo phiên thanh toán VietQR động từ Backend.
 * @param {string|number} tuitionId - ID khoản học phí
 * @param {string} studentCode - Mã học sinh
 * @returns {Promise<Object>} { orderCode, amount, expiresAt, qrImageUrl, qrDataUrl, emvcoPayload, bankInfo }
 */
export const checkoutTuition = async (tuitionId, studentCode) => {
  const data = await apiClient(`/tuition/${encodeURIComponent(tuitionId)}/checkout`, {
    method: 'POST',
    body: { studentCode },
  });
  if (!data?.success) throw new Error(data?.message || 'Khởi tạo phiên thanh toán thất bại');
  return data.data;
};

/**
 * Phụ huynh xác nhận đã nộp tiền (chuyển trạng thái sang PENDING chờ đối soát).
 * @param {string} orderCode
 * @param {string} [note]
 * @returns {Promise<Object>}
 */
export const claimTuitionPayment = async (orderCode, note = '') => {
  const data = await apiClient('/tuition/payments/claim', {
    method: 'POST',
    body: { orderCode, note },
  });
  if (!data?.success) throw new Error(data?.message || 'Gửi xác nhận thanh toán thất bại');
  return data;
};

/**
 * Tra cứu trạng thái giao dịch thanh toán (Polling).
 * @param {string} orderCode
 * @returns {Promise<Object>}
 */
export const fetchPaymentStatus = async (orderCode) => {
  const data = await apiClient(`/tuition/payments/${encodeURIComponent(orderCode)}/status`);
  if (!data?.success) throw new Error(data?.message || 'Không thể tra cứu trạng thái giao dịch');
  return data.data;
};

/**
 * Giả lập tiền về thành công (Dev/Test mode).
 * @param {string} orderCode
 * @returns {Promise<Object>}
 */
export const simulatePaymentSuccess = async (orderCode) => {
  const data = await apiClient('/tuition/payments/simulate-success', {
    method: 'POST',
    body: { orderCode },
  });
  if (!data?.success) throw new Error(data?.message || 'Mô phỏng thanh toán thất bại');
  return data;
};

/**
 * Lấy dữ liệu biên lai chính thức từ Backend để in / xuất PDF.
 * @param {string|number} paymentId
 * @returns {Promise<Object>}
 */
export const fetchTuitionReceipt = async (paymentId) => {
  const data = await apiClient(`/tuition/receipt/${encodeURIComponent(paymentId)}`);
  if (!data?.success) throw new Error(data?.message || 'Không thể tải biên lai thanh toán');
  return data.data;
};

// ── Tuition CRUD & Import Excel API (KAN-160 / PBI-43) ────────────────────────

/**
 * Tạo mới khoản thu học phí (POST /api/tuition - chỉ BGH).
 * @param {{ studentCode: string, studentName?: string, className?: string, itemName?: string, semester?: string, schoolYear?: string, amountDue: number, amountPaid?: number }} payload
 * @returns {Promise<Object>} Bản ghi khoản thu vừa tạo
 * @throws {Error} Khi dữ liệu không hợp lệ hoặc không có quyền BGH
 */
export const createTuition = async (payload) => {
  const data = await apiClient('/tuition', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Thêm khoản thu học phí thất bại');
  return data.data ?? data;
};

/**
 * Cập nhật thông tin khoản thu học phí (PUT /api/tuition/:id - chỉ BGH).
 * @param {number|string} id - ID khoản thu cần cập nhật
 * @param {Object} payload - Các trường cần cập nhật
 * @returns {Promise<Object>} Bản ghi khoản thu sau khi cập nhật
 * @throws {Error} Khi không tìm thấy khoản thu hoặc dữ liệu không hợp lệ
 */
export const updateTuition = async (id, payload) => {
  const data = await apiClient(`/tuition/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: payload,
  });
  if (!data?.success) throw new Error(data?.message || 'Cập nhật khoản thu học phí thất bại');
  return data.data ?? data;
};

/**
 * Xóa khoản thu học phí (DELETE /api/tuition/:id - chỉ BGH).
 * @param {number|string} id - ID khoản thu cần xóa
 * @returns {Promise<Object>} Kết quả xóa
 * @throws {Error} Khi khoản thu đã có phát sinh thanh toán (PAID/PARTIAL) hoặc không tìm thấy
 */
export const deleteTuition = async (id) => {
  const data = await apiClient(`/tuition/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!data?.success) throw new Error(data?.message || 'Xóa khoản thu học phí thất bại');
  return data;
};

/**
 * Import hàng loạt khoản thu học phí từ Excel (POST /api/tuition/import - chỉ BGH).
 * @param {Array<Object>} rows - Danh sách khoản thu đã parse từ file Excel
 * @returns {Promise<{ inserted: number, skipped: Array<Object>, items: Array<Object> }>}
 * @throws {Error} Khi danh sách rỗng hoặc backend từ chối
 */
export const importTuitions = async (rows) => {
  const data = await apiClient('/tuition/import', {
    method: 'POST',
    body: { tuitions: rows },
  });
  if (!data?.success) throw new Error(data?.message || 'Import danh sách học phí thất bại');
  return data.data ?? { inserted: 0, skipped: [], items: [] };
};


// ── Student CRUD API (UC-QLHS: Thêm/Sửa/Xóa học sinh) ───────────────────────

/**
 * Thêm mới học sinh vào hệ thống (POST /api/students).
 * @param {{ studentCode, fullName, gender, dob, className, parentName, parentPhone, status }} payload
 * @returns DTO học sinh sau khi tạo (server trả về student object đầy đủ)
 * @throws {Error} khi backend phản hồi lỗi (mã HS trùng, thiếu trường, ...)
 */
export const createStudent = async (payload) => {
  const data = await apiClient('/students', { method: 'POST', body: payload });
  // Hỗ trợ cả envelope { success: true, data } lẫn đối tượng học sinh trực tiếp { id, student_code } (tương thích ngược)
  if (!data || data.success === false) {
    throw new Error(data?.message || 'Thêm học sinh thất bại');
  }
  return data.data ?? data;
};

/**
 * Cập nhật thông tin học sinh (PUT /api/students/:studentCode).
 * @param {string} studentCode - mã học sinh cần sửa
 * @param {Object} payload - các trường cần cập nhật (fullName, gender, dob, className, parentName, parentPhone, status, version?)
 * @returns DTO học sinh sau khi cập nhật
 * @throws {Error} khi backend phản hồi lỗi
 */
export const updateStudent = async (studentCode, payload) => {
  const data = await apiClient(`/students/${encodeURIComponent(studentCode)}`, {
    method: 'PUT',
    body: payload,
  });
  // Hỗ trợ cả envelope { success: true, data } lẫn đối tượng học sinh trực tiếp { id, student_code } (tương thích ngược)
  if (!data || data.success === false) {
    throw new Error(data?.message || 'Cập nhật học sinh thất bại');
  }
  return data.data ?? data;
};

/**
 * Xóa học sinh khỏi hệ thống (DELETE /api/students/:studentCode).
 * @param {string} studentCode - mã học sinh cần xóa
 * @returns {Promise<Object>} kết quả xóa
 * @throws {Error} khi backend phản hồi lỗi (ràng buộc khóa ngoại do có điểm danh/điểm...)
 */
export const deleteStudent = async (studentCode) => {
  const data = await apiClient(`/students/${encodeURIComponent(studentCode)}`, { method: 'DELETE' });
  if (!data?.success) throw new Error(data?.message || 'Xóa học sinh thất bại');
  return data;
};

/**
 * Import hàng loạt học sinh từ file Excel (POST /api/students/import).
 * @param {Array<{ studentCode, fullName, gender, dob, className, parentName, parentPhone, status }>} rows
 * @returns {{ inserted: number, skipped: Array<{ row: number, reason: string }> }}
 * @throws {Error} khi backend phản hồi lỗi
 */
export const importStudents = async (rows) => {
  const data = await apiClient('/students/import', { method: 'POST', body: { students: rows } });
  if (!data?.success) throw new Error(data?.message || 'Import học sinh thất bại');
  return data.data ?? { inserted: 0, skipped: [] };
};


// ═══════════════════════════════════════════════════════════════════════════
// SPRINT 6 — LỚP GỌI API CHO 4 PBI CÒN LẠI (member5 bàn giao)
// KAN-159 (import Excel) · KAN-166 (lịch thi + đổi mật khẩu)
// KAN-171 (dashboard chuyên cần) · KAN-177 (nhật ký rèn luyện)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Lấy lịch thi theo lớp/học kỳ (GET /api/exams).
 * @param {{className?: string, semester?: string, schoolYear?: string}} [params]
 * @returns {Promise<Array<Object>>} Danh sách lịch thi (snake_case từ backend).
 * @throws {Error} khi backend phản hồi lỗi.
 */
export const fetchExams = async ({ className, semester, schoolYear } = {}) => {
  const qs = new URLSearchParams();
  if (className) qs.set('className', className);
  if (semester) qs.set('semester', semester);
  if (schoolYear) qs.set('schoolYear', schoolYear);
  const suffix = qs.toString();
  const data = await apiClient(`/exams${suffix ? `?${suffix}` : ''}`);
  if (Array.isArray(data)) return data;
  if (data?.success === false) throw new Error(data?.message || 'Không tải được lịch thi');
  return data?.data ?? [];
};

/**
 * Tạo lịch thi mới (POST /api/exams) — dành cho BGH/GV.
 * @param {Object} payload { className, subjectName, examType, examDate, startTime, durationMinutes, room, note, semester, schoolYear }
 * @returns {Promise<Object>} Bản ghi vừa tạo.
 */
export const createExam = async (payload) => {
  const data = await apiClient('/exams', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Tạo lịch thi thất bại');
  return data.data ?? data;
};

/**
 * Cập nhật lịch thi (PUT /api/exams/:id).
 * @param {number|string} id Mã lịch thi.
 * @param {Object} payload Các trường cần cập nhật.
 * @returns {Promise<Object>} Bản ghi sau cập nhật.
 */
export const updateExam = async (id, payload) => {
  const data = await apiClient(`/exams/${encodeURIComponent(id)}`, { method: 'PUT', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Cập nhật lịch thi thất bại');
  return data.data ?? data;
};

/**
 * Xoá lịch thi (DELETE /api/exams/:id).
 * @param {number|string} id Mã lịch thi.
 * @returns {Promise<boolean>} true nếu xoá thành công.
 */
export const deleteExam = async (id) => {
  const data = await apiClient(`/exams/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!data?.success) throw new Error(data?.message || 'Xoá lịch thi thất bại');
  return true;
};

/**
 * Đổi mật khẩu khi đã đăng nhập (POST /api/auth/change-password).
 * @param {{currentPassword: string, newPassword: string}} payload
 * @returns {Promise<Object>} Kết quả từ backend.
 * @throws {Error} khi mật khẩu cũ sai (backend trả 400).
 */
export const changePassword = async ({ currentPassword, newPassword }) => {
  const data = await apiClient('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
  if (!data?.success) throw new Error(data?.message || 'Đổi mật khẩu thất bại');
  return data;
};

/**
 * Lấy nhật ký rèn luyện theo lớp (GET /api/conduct-records).
 * @param {{className?: string, recordType?: string, fromDate?: string, toDate?: string}} [params]
 * @returns {Promise<Array<Object>>} Danh sách bản ghi khen thưởng/vi phạm.
 */
export const fetchConductRecords = async ({ className, recordType, fromDate, toDate } = {}) => {
  const qs = new URLSearchParams();
  if (className) qs.set('className', className);
  if (recordType) qs.set('recordType', recordType);
  if (fromDate) qs.set('fromDate', fromDate);
  if (toDate) qs.set('toDate', toDate);
  const suffix = qs.toString();
  const data = await apiClient(`/conduct-records${suffix ? `?${suffix}` : ''}`);
  if (Array.isArray(data)) return data;
  if (data?.success === false) throw new Error(data?.message || 'Không tải được nhật ký rèn luyện');
  return data?.data ?? [];
};

/**
 * Lấy nhật ký rèn luyện của một học sinh (GET /api/conduct-records/student/:code).
 * @param {string} studentCode Mã học sinh.
 * @returns {Promise<Array<Object>>} Danh sách bản ghi của học sinh đó.
 */
export const fetchStudentConductRecords = async (studentCode) => {
  const data = await apiClient(`/conduct-records/student/${encodeURIComponent(studentCode)}`);
  if (Array.isArray(data)) return data;
  if (data?.success === false) throw new Error(data?.message || 'Không tải được nhật ký rèn luyện');
  return data?.data ?? [];
};

/**
 * Ghi nhận một bản ghi rèn luyện (POST /api/conduct-records).
 * @param {Object} payload { studentCode, className, recordType, category, pointsDelta, description, recordDate }
 * @returns {Promise<Object>} Bản ghi vừa tạo.
 */
export const createConductRecord = async (payload) => {
  const data = await apiClient('/conduct-records', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Ghi nhận rèn luyện thất bại');
  return data.data ?? data;
};

/**
 * Xoá một bản ghi rèn luyện (DELETE /api/conduct-records/:id).
 * @param {number|string} id Mã bản ghi.
 * @returns {Promise<boolean>} true nếu xoá thành công.
 */
export const deleteConductRecord = async (id) => {
  const data = await apiClient(`/conduct-records/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!data?.success) throw new Error(data?.message || 'Xoá bản ghi rèn luyện thất bại');
  return true;
};

/**
 * Chuyển lớp hoặc kết chuyển lên lớp hàng loạt (POST /api/students/promote — PBI-58).
 * @param {Object} payload { studentCodes: string[], targetClassName: string }
 * @returns {Promise<Object>}
 */
export const promoteStudents = async (payload) => {
  const data = await apiClient('/students/promote', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Kết chuyển học sinh thất bại');
  return data;
};

/**
 * Lấy bảng tổng kết cả năm (HK1 + 2×HK2)/3 & xếp loại Thông tư 22 (GET /api/gradebooks/annual-summary — PBI-48).
 * @param {{ className: string, schoolYear?: string }} params
 * @returns {Promise<Array<Object>>}
 */
export const fetchAnnualGradebookSummary = async ({ className, schoolYear }) => {
  const qs = new URLSearchParams({ className, schoolYear: schoolYear ?? '' }).toString();
  const data = await apiClient(`/gradebooks/annual-summary?${qs}`);
  if (!data?.success) throw new Error(data?.message || 'Không tải được tổng kết cả năm');
  return data.data ?? [];
};

// ── G16: Gửi phiếu điểm qua Gmail SMTP (PBI-52 / KAN-169) ──────────────────

/**
 * Gửi phiếu điểm học sinh qua email Gmail SMTP.
 */
export const sendGradebookReportEmail = async ({ className, semester, schoolYear, emails }) => {
  const data = await apiClient('/gradebook/send-report-email', {
    method: 'POST',
    body: { className, semester, schoolYear, emails: emails ?? [] },
  });
  if (!data?.success) throw new Error(data?.message || 'Gửi phiếu điểm thất bại');
  return data;
};

// ── G17: Tính lại GPA học sinh (PBI-48 / KAN-165) ───────────────────────────

export const recalculateStudentGPA = async (studentId) => {
  const data = await apiClient(`/students/${encodeURIComponent(studentId)}/calculate-gpa`, {
    method: 'POST',
    body: {},
  });
  if (!data?.success && data?.gpa === undefined) {
    throw new Error(data?.message || 'Tính lại GPA thất bại');
  }
  return data;
};

// ── G13: Đối soát thanh toán VietQR dành cho BGH (PBI-68 / KAN-185) ─────────

/**
 * Lấy danh sách các giao dịch chuyển khoản học phí đang chờ BGH đối soát (PENDING).
 * GET /api/tuition/payments/pending
 * @async
 * @returns {Promise<Array<Object>>} Mảng các giao dịch chờ duyệt
 * @throws {Error} Khi API trả về lỗi hoặc không thể kết nối máy chủ
 */
export const fetchPendingPayments = async () => {
  const data = await apiClient('/tuition/payments/pending');
  if (!data?.success) throw new Error(data?.message || 'Không thể tải danh sách chờ duyệt');
  return data.data ?? [];
};

/**
 * Hỏi Trợ lý Học đường AI (POST /api/ai/assistant — PBI-73).
 * @param {{ prompt: string, studentContext?: Object }} payload
 * @returns {Promise<{ reply: string, provider: string }>}
 */
export const askTT22Assistant = async (payload) => {
  const data = await apiClient('/ai/assistant', { method: 'POST', body: payload });
  if (!data?.success) throw new Error(data?.message || 'Trợ lý AI không phản hồi');
  return data;
};

/**
 * BGH duyệt một giao dịch thanh toán học phí thủ công đang chờ đối soát.
 * Sau khi duyệt, backend chuyển trạng thái payment và hóa đơn học phí sang PAID.
 * POST /api/tuition/payments/:id/approve
 * @async
 * @param {number|string} paymentId - ID giao dịch thanh toán cần duyệt
 * @returns {Promise<Object>} Dữ liệu giao dịch/hóa đơn sau khi duyệt
 * @throws {Error} Khi không có quyền BGH, giao dịch không hợp lệ hoặc API lỗi
 */
export const approveTuitionPayment = async (paymentId) => {
  const data = await apiClient(`/tuition/payments/${encodeURIComponent(paymentId)}/approve`, {
    method: 'POST',
    body: {},
  });
  if (!data?.success) throw new Error(data?.message || 'Duyệt giao dịch thất bại');
  return data.data ?? data;
};

/**
 * BGH từ chối một giao dịch thanh toán học phí thủ công đang chờ đối soát.
 * POST /api/tuition/payments/:id/reject
 * @async
 * @param {number|string} paymentId - ID giao dịch thanh toán cần từ chối
 * @param {string} [reason=''] - Lý do từ chối do BGH nhập (tùy chọn)
 * @returns {Promise<Object>} Dữ liệu giao dịch sau khi từ chối
 * @throws {Error} Khi không có quyền BGH, giao dịch không hợp lệ hoặc API lỗi
 */
export const rejectTuitionPayment = async (paymentId, reason = '') => {
  const data = await apiClient(`/tuition/payments/${encodeURIComponent(paymentId)}/reject`, {
    method: 'POST',
    body: { reason },
  });
  if (!data?.success) throw new Error(data?.message || 'Từ chối giao dịch thất bại');
  return data.data ?? data;
};

// ── PBI-69: SystemSettingsPage mở rộng ─────────────────────────────────────

/** Lấy danh sách liên kết phụ huynh-HS. GET /api/parent-students */
export const fetchParentStudents = async () => {
  try {
    const data = await apiClient('/parent-students');
    return data?.data ?? (Array.isArray(data) ? data : []);
  } catch {
    return [];
  }
};

/** Tạo liên kết PH-HS. POST /api/parent-students */
export const createParentStudentLink = async ({ parentUserId, studentCode }) => {
  const data = await apiClient('/parent-students', {
    method: 'POST',
    body: { parentUserId, studentCode },
  });
  if (!data?.success) throw new Error(data?.message || 'Tạo liên kết thất bại');
  return data.data ?? data;
};

/** Xóa liên kết PH-HS. DELETE /api/parent-students/:id */
export const deleteParentStudentLink = async (id) => {
  const data = await apiClient(`/parent-students/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!data?.success) throw new Error(data?.message || 'Xóa liên kết thất bại');
  return data;
};

// ── PBI-95: Phân công giảng dạy (Teaching Assignments) ───────────────────────

/**
 * Lấy danh sách phân công giảng dạy từ Backend (GET /api/teaching-assignments).
 * @param {{ teacherId?: number|string, className?: string, subjectName?: string, semester?: string, schoolYear?: string }} [params={}]
 * @returns {Promise<Array<Object>>} Mảng các bản ghi phân công giảng dạy
 */
export const fetchTeachingAssignments = async (params = {}) => {
  const qs = new URLSearchParams();
  if (params.teacherId) qs.set('teacherId', String(params.teacherId));
  if (params.className) qs.set('className', params.className);
  if (params.subjectName) qs.set('subjectName', params.subjectName);
  if (params.semester) qs.set('semester', params.semester);
  if (params.schoolYear) qs.set('schoolYear', params.schoolYear);
  const suffix = qs.toString();
  const data = await apiClient(`/teaching-assignments${suffix ? `?${suffix}` : ''}`);
  if (!data?.success) throw new Error(data?.message || 'Không tải được danh sách phân công giảng dạy');
  return Array.isArray(data.data) ? data.data : [];
};

/**
 * Lấy phạm vi lớp & môn được phân công của tài khoản GV/GVCN đang đăng nhập (GET /api/teaching-assignments/me).
 * @param {{ semester?: string, schoolYear?: string }} [params={}]
 * @returns {Promise<{ assignments: Array<Object>, classNames: Array<string>, subjectsByClass: Record<string, Array<string>> }>}
 */
export const fetchMyTeachingAssignments = async (params = {}) => {
  const qs = new URLSearchParams();
  if (params.semester) qs.set('semester', params.semester);
  if (params.schoolYear) qs.set('schoolYear', params.schoolYear);
  const suffix = qs.toString();
  const data = await apiClient(`/teaching-assignments/me${suffix ? `?${suffix}` : ''}`);
  if (!data?.success) throw new Error(data?.message || 'Không tải được phạm vi giảng dạy của giáo viên');
  return {
    assignments: Array.isArray(data.assignments) ? data.assignments : [],
    classNames: Array.isArray(data.classNames) ? data.classNames : [],
    subjectsByClass: data.subjectsByClass && typeof data.subjectsByClass === 'object' ? data.subjectsByClass : {},
  };
};

/**
 * BGH thêm mới hoặc cập nhật phân công giảng dạy (POST /api/teaching-assignments).
 * @param {{ teacherId: number|string, teacherName?: string, className: string, subjectName: string, semester?: string, schoolYear?: string }} payload
 * @returns {Promise<Object>} Bản ghi phân công đã lưu
 */
export const createTeachingAssignment = async (payload) => {
  const data = await apiClient('/teaching-assignments', {
    method: 'POST',
    body: payload,
  });
  if (!data?.success) throw new Error(data?.message || 'Lưu phân công giảng dạy thất bại');
  return data.data ?? data;
};

/**
 * BGH hủy một phân công giảng dạy (DELETE /api/teaching-assignments/:id).
 * @param {number|string} id - ID bản ghi phân công cần hủy
 * @returns {Promise<boolean>} true nếu hủy thành công
 */
export const deleteTeachingAssignment = async (id) => {
  const data = await apiClient(`/teaching-assignments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!data?.success) throw new Error(data?.message || 'Hủy phân công giảng dạy thất bại');
  return true;
};

/**
 * Lấy danh sách học sinh đã xóa mềm trong Thùng rác (GET /api/students/trash) (PBI-106).
 * @returns {Promise<Array<Object>>}
 */
export const fetchDeletedStudents = async () => {
  const data = await apiClient('/students/trash');
  if (!data?.success) throw new Error(data?.message || 'Không thể tải danh sách thùng rác');
  return Array.isArray(data.data) ? data.data : [];
};

/**
 * Khôi phục học sinh đã xóa mềm (POST /api/students/:id/restore) (PBI-106).
 * @param {number|string} id - ID hoặc mã học sinh
 * @returns {Promise<Object>}
 */
export const restoreDeletedStudent = async (id) => {
  const data = await apiClient(`/students/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
  });
  if (!data?.success) throw new Error(data?.message || 'Khôi phục học sinh thất bại');
  return data.data ?? data;
};

/**
 * BGH đặt lại mật khẩu cho tài khoản người dùng (POST /api/users/:id/reset-password) (PBI-113).
 * @param {number|string} userId - ID tài khoản
 * @param {string} newPassword - Mật khẩu mới (>= 6 ký tự)
 * @returns {Promise<Object>}
 */
export const resetUserPasswordByAdmin = async (userId, newPassword) => {
  const data = await apiClient(`/users/${encodeURIComponent(userId)}/reset-password`, {
    method: 'POST',
    body: { newPassword },
  });
  if (!data?.success) throw new Error(data?.message || 'Đặt lại mật khẩu thất bại');
  return data.data ?? data;
};

/**
 * Gợi ý lời phê học bạ bằng Groq AI / TT22 Rule Engine (POST /api/gradebooks/suggest-comment) (PBI-103).
 * @param {{ studentName?: string, subjectName?: string, averageScore?: number|null, gradeLetter?: string }} payload
 * @returns {Promise<{ comment: string, provider: string }>}
 */
export const suggestGradebookComment = async (payload) => {
  const data = await apiClient('/gradebooks/suggest-comment', {
    method: 'POST',
    body: payload,
  });
  if (!data?.success) throw new Error(data?.message || 'Không thể tạo gợi ý lời phê');
  return { comment: data.comment || '', provider: data.provider || 'tt22-rule-engine' };
};

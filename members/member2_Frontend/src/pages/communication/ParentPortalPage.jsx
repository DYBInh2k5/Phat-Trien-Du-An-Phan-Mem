/** Tầng giao diện React. Trình bày cổng phụ huynh và hồ sơ học sinh đã được cấp quyền.
 * Nhóm HTQLLH / Codex, cập nhật giao diện phần đầu cổng ngày 13/12/2026.
 */
/** ParentPortalPage.jsx — Cập nhật sổ điểm học kỳ, nhóm HTQLLH / Codex, 10/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/communication/ParentPortalPage.jsx
 * Vai trò: Cổng Sổ Liên Lạc Điện Tử & Quản Lý Học Phí dành cho PHỤ HUYNH
 * Kiến trúc: Clean Architecture — UI Presentation Layer (React Page Component)
 * Tác giả: Nhóm Đồ Án PTDA PM — member2_Frontend / cập nhật: Nguyễn Minh Quốc Bảo
 * Ngày cập nhật: 29/11/2026 (Bổ sung tab "Rèn luyện" read-only — Jira KAN-177 / PBI-60)
 *
 * Chức năng:
 *   - Tab "Sổ liên lạc & Điểm số": bảng điểm theo kỳ + thông báo từ GVCN.
 *   - Tab "Nộp đơn xin nghỉ học": gửi đơn trực tuyến tới GVCN.
 *   - Tab "Tra cứu & Đóng học phí": danh sách khoản thu + thanh toán VietQR động.
 *   - Tab "Rèn luyện" (KAN-177): nhật ký khen thưởng / vi phạm của CON — CHỈ ĐỌC,
 *     phụ huynh KHÔNG được tạo hoặc xoá bản ghi rèn luyện.
 *
 * Dữ liệu: GET /api/conduct-records/student/:code (fetchStudentConductRecords)
 * ==============================================================================
 */

// Cập nhật 12/12/2026 (Codex): hạn đóng và công nợ trên cổng phụ huynh.
import { useSemester } from '../../context/SemesterContext.jsx';
import { AttendanceWarnings, LeaveHistory, readLeaveImage } from '../../components/LeaveHistory.jsx';
import { formatTuitionDueDate, tuitionStatusKey, tuitionStatuses } from '../../utils/tuitionDisplay.js';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  fetchGradeBook,
  fetchTuitions,
  checkoutTuition,
  fetchStudentConductRecords,
} from '../../api/stubs.js';
import { apiClient } from '../../api/client.js';
import { exportTuitionReceiptPDF } from '../../utils/exportEngine.js';
import VietQrPaymentModal from '../../components/VietQrPaymentModal.jsx';

// ─── Helpers cho tab "Rèn luyện" (KAN-177) ───────────────────────────────────

/**
 * Định dạng ngày về dạng dd/mm/yyyy để hiển thị cho phụ huynh.
 * Hỗ trợ cả chuỗi YYYY-MM-DD lẫn ISO timestamp; trả về '—' khi không có dữ liệu.
 *
 * @param {string} str - Chuỗi ngày từ backend (`record_date`).
 * @returns {string} Ngày đã định dạng hoặc '—'.
 */
function fmtConductDate(str) {
  if (!str) return '—';
  const d = new Date(str);
  if (isNaN(d)) return String(str);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/**
 * Định dạng điểm rèn luyện kèm dấu +/− tường minh.
 * @param {number} delta - Điểm thay đổi (âm = trừ điểm, dương = cộng điểm).
 * @returns {string} Chuỗi dạng '+5' hoặc '-3'; '0' nếu thiếu dữ liệu.
 */
function fmtConductPoints(delta) {
  const n = Number(delta ?? 0);
  if (Number.isNaN(n)) return '0';
  return n > 0 ? `+${n}` : String(n);
}

/**
 * Nhãn tiếng Việt cho loại bản ghi rèn luyện.
 * @param {'REWARD'|'VIOLATION'} recordType - Loại bản ghi.
 * @returns {string} 'Khen thưởng' hoặc 'Vi phạm'.
 */
function conductTypeText(recordType) {
  return recordType === 'VIOLATION' ? 'Vi phạm' : 'Khen thưởng';
}

/**
 * Hiển thị tiêu đề cổng, hồ sơ đang xem và các thao tác dành cho phụ huynh.
 * @param {Object} props - Dữ liệu học sinh và các thao tác do cổng cung cấp.
 * @param {Object} props.child - Học sinh đang được xem.
 * @param {Object[]} props.students - Học sinh tài khoản hiện có quyền truy cập.
 * @param {(studentCode: string) => void} props.onSelectStudent - Đổi sang một học sinh khác.
 * @param {() => void} props.onRefreshAccess - Tải lại quyền từ máy chủ.
 * @param {() => void} props.onExportReceipt - Xuất PDF biên lai của học sinh đang xem.
 * @returns {React.ReactElement} Phần đầu cổng phụ huynh.
 */
function ParentPortalHeader({ child, students, onSelectStudent, onRefreshAccess, onExportReceipt }) {
  const { studentCode, studentName, className, gvcnName } = child;
  const secondaryButton = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[#cbd5e1] bg-white px-3 text-label-sm font-medium text-[#004ac6] transition-colors hover:bg-[#eff4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]';

  return (
    <header aria-labelledby="parent-portal-title" className="min-w-0 rounded-xl border border-[#e2e8f0] bg-white shadow-elevation-1">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-[#e2e8f0] bg-[#f8fafc] px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="material-symbols-outlined shrink-0 rounded-xl bg-[#eff4ff] p-2.5 text-[24px] text-[#004ac6]">contact_mail</span>
          <h1 id="parent-portal-title" className="text-headline-sm font-bold text-[#0f172a] sm:text-headline-md">
            Sổ liên lạc &amp; Học phí
          </h1>
        </div>
        <button type="button" onClick={onExportReceipt} className={`${secondaryButton} w-full sm:w-auto`}>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">receipt_long</span>
          In biên lai học phí (PDF)
        </button>
      </div>

      <div className="flex flex-col gap-4 px-4 py-4 sm:px-5 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-body-md font-semibold text-[#0f172a] [overflow-wrap:anywhere]">{studentName}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-[#475569]">
            <span className="max-w-full rounded-md bg-[#f1f5f9] px-2 py-0.5 [overflow-wrap:anywhere]">Mã HS {studentCode}</span>
            {className && <span className="max-w-full rounded-md bg-[#eff4ff] px-2 py-0.5 text-[#1d4ed8] [overflow-wrap:anywhere]">Lớp {className}</span>}
            <span className="max-w-full [overflow-wrap:anywhere]">GVCN: {gvcnName || '—'}</span>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 sm:max-w-sm">
            <label htmlFor="parent-portal-student" className="mb-1 block text-label-sm font-medium text-[#334155]">Học sinh đang xem</label>
            <select id="parent-portal-student" value={studentCode} onChange={(event) => onSelectStudent(event.target.value)}
              className="min-h-10 w-full min-w-0 rounded-lg border border-[#cbd5e1] bg-white px-3 text-body-sm text-[#0f172a] focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/30">
              {students.map((student) => (
                <option key={student.studentCode} value={student.studentCode}>
                  {student.studentName} · {student.studentCode}{student.className ? ` · ${student.className}` : ''}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className={`${secondaryButton} shrink-0`} onClick={onRefreshAccess}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">refresh</span>
            Tải lại quyền truy cập
          </button>
        </div>
      </div>
    </header>
  );
}

/**
 * Đọc danh sách con từ API và hủy cây giao diện cũ khi đổi học sinh.
 * @returns {React.ReactElement} Bộ chọn và hồ sơ đang xem.
 */
export default function ParentPortalPage() {
  const [children, setChildren] = useState([]);
  // URL giữ lựa chọn khi tải lại hoặc đi tới/lùi. API vẫn quyết định quyền xem.
  const [params, setParams] = useSearchParams();
  const selected = params.get('student') ?? children[0]?.studentCode ?? '';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    apiClient('/parents/me/students').then(({ data }) => {
      if (!active) return;
      setChildren(data);
      setError('');
    }).catch((err) => { if (active) { setChildren([]); setError(err.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  useEffect(() => {
    // Quay lại tab sau khi BGH cập nhật quan hệ: đọc lại quyền trước khi hiện hồ sơ.
    /**
     * Yêu cầu tải lại liên kết khi người dùng quay lại cửa sổ.
     * @returns {void}
     */
    const validate = () => setRevision((n) => n + 1);
    window.addEventListener('focus', validate);
    return () => window.removeEventListener('focus', validate);
  }, []);
  const child = children.find((student) => student.studentCode === selected);
  if (loading) return <p role="status">Đang tải học sinh liên kết…</p>;
  if (error || !child) return <div className="rounded-xl border bg-white p-5">
    <p role={error ? 'alert' : 'status'}>{error || 'Tài khoản của bạn chưa được cấp quyền truy cập thông tin học sinh. Vui lòng liên hệ nhà trường để được hỗ trợ.'}</p>
    <button type="button" className="mt-2 text-[#004ac6]" onClick={() => setRevision((n) => n + 1)}>Kiểm tra lại</button>
    {children.length > 0 && <button type="button" className="ml-3 text-[#004ac6]" onClick={() => setParams({})}>Xem học sinh còn quyền truy cập</button>}
  </div>;
  // Đổi khóa theo học sinh để dữ liệu và tác vụ của hồ sơ cũ không đi theo.
  return (
    <ParentStudentPortal key={selected} child={child} students={children}
      onSelectStudent={(studentCode) => setParams({ student: studentCode })}
      onRefreshAccess={() => setRevision((n) => n + 1)} />
  );
}

/**
 * Hiển thị dữ liệu riêng của học sinh được API cấp quyền.
 * @param {Object} props - Học sinh đang xem, danh sách được cấp quyền và thao tác đổi hoặc tải lại quyền.
 * @returns {React.ReactElement} Cổng phụ huynh theo học sinh.
 */
function ParentStudentPortal({ child, students, onSelectStudent, onRefreshAccess }) {
  const { studentCode, studentName, className: studentClass } = child;
  const { semester, schoolYear } = useSemester();

  // States
  const [activeTab, setActiveTab] = useState('contact');
  const [studentGrades, setStudentGrades] = useState([]);
  // Điểm nhận xét và điểm còn trống không tham gia trung bình học kỳ.
  const numericGrades = studentGrades
    .filter((grade) => grade.averageScore != null && !['Đ', 'CĐ'].includes(grade.gradeLetter))
    .map((grade) => parseFloat(grade.averageScore))
    .filter(Number.isFinite);
  const semesterAverage = numericGrades.length
    ? Number((numericGrades.reduce((sum, score) => sum + score, 0) / numericGrades.length).toFixed(1))
    : null;
  const semesterRank = semesterAverage == null ? '—'
    : semesterAverage >= 9 ? 'Xuất sắc'
    : semesterAverage >= 8 ? 'Giỏi'
    : semesterAverage >= 6.5 ? 'Khá'
    : semesterAverage >= 5 ? 'Trung bình' : 'Yếu';
  const [gradesLoading, setGradesLoading] = useState(true);

  const [leaveReason, setLeaveReason] = useState('');
  const [leaveDate, setLeaveDate] = useState(new Date().toISOString().split('T')[0]);
  const [leaveSubmitted, setLeaveSubmitted] = useState(false);
  const [leaveImage, setLeaveImage] = useState(null);
  const [leaveRefresh, setLeaveRefresh] = useState(0);
  const [leaveMessage, setLeaveMessage] = useState('');

  const [tuitionItems, setTuitionItems] = useState([]);
  const [tuitionLoading, setTuitionLoading] = useState(true);

  // VietQR Modal States (SD-04)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [checkoutData, setCheckoutData] = useState(null);
  const [payingItemId, setPayingItemId] = useState(null);

  // ── State tab "Rèn luyện" (KAN-177) — chỉ đọc, phụ huynh không tạo/xoá ──
  const [conductRecords,        setConductRecords]        = useState([]);
  const [conductLoading,        setConductLoading]        = useState(false);
  const [conductError,          setConductError]          = useState(null);
  const [conductLoaded,         setConductLoaded]         = useState(false);

  // UC-PAR-04: Fetch grades
  useEffect(() => {
    setGradesLoading(true);
    // Bỏ phản hồi kỳ cũ khi phụ huynh chuyển nhanh bộ lọc trên thanh điều hướng.
    let active = true;
    setStudentGrades([]);
    fetchGradeBook(studentCode, undefined, undefined, { semester, schoolYear })
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data) && data.length > 0) {
          // Normalize snake_case (DB) → camelCase (UI)
          const normalize = (row) => ({
            subjectName:    row.subjectName    ?? row.subject_name    ?? '',
            scoreOral:      row.scoreOral      ?? row.score_oral      ?? null,
            score15m:       row.score15m       ?? row.score_15m       ?? null,
            scoreMidTerm:   row.scoreMidTerm   ?? row.score_mid_term  ?? null,
            scoreFinalTerm: row.scoreFinalTerm ?? row.score_final_term?? null,
            averageScore:   row.averageScore   ?? row.average_score   ?? null,
            gradeLetter:    row.gradeLetter    ?? row.grade_letter    ?? '',
          });
          const target = data.map(normalize);

          // De-duplicate: mỗi môn chỉ giữ 1 dòng
          const seen = new Set();
          const unique = target.filter(row => {
            if (seen.has(row.subjectName)) return false;
            seen.add(row.subjectName);
            return true;
          });

          setStudentGrades(unique);
        } else {
          setStudentGrades([]);
        }
      })
      .catch(() => { if (active) setStudentGrades([]); })
      .finally(() => { if (active) setGradesLoading(false); });
    return () => { active = false; };
  }, [studentCode, semester, schoolYear]);

  /**
   * Tải danh sách học phí của học sinh từ Backend API (UC-PAR-07)
   * Tự động truyền mã học sinh và lớp học của con để phân giải chính xác khoản thu
   */
  const loadTuitions = () => {
    setTuitionLoading(true);
    fetchTuitions(studentClass, studentCode)
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const mapped = data.map((item, idx) => {
            const amountDue = parseFloat(item.amount_due ?? item.amount ?? 0);
            const amountPaid = parseFloat(item.amount_paid ?? item.amountPaid ?? 0);
            // Ưu tiên hiển thị item_name có nghĩa, fallback theo kỳ/năm hoặc tên khoản thu
            const resolvedName = item.item_name 
              || item.description 
              || item.name 
              || (item.semester && item.school_year ? `Học phí chính khóa (${item.semester} - ${item.school_year})` : `Khoản thu ${idx + 1}`);

            return {
              id: item.id ?? item.tuition_id ?? String(idx + 1),
              name: resolvedName,
              amount: amountDue,
              amountPaid: amountPaid,
              status: tuitionStatusKey(item),
              dueDate: item.due_date ?? item.dueDate ?? null,
              receiptNo: item.receipt_no ?? item.receiptNo ?? null,
            };
          });
          setTuitionItems(mapped);
        } else {
          setTuitionItems([]);
        }
      })
      .catch(() => setTuitionItems([]))
      .finally(() => setTuitionLoading(false));
  };

  useEffect(() => {
    loadTuitions();
  }, []);

  /**
   * Nạp nhật ký rèn luyện của CON (KAN-177).
   * Chỉ gọi API đọc `fetchStudentConductRecords(studentCode)` — phụ huynh không có
   * quyền tạo/xoá bản ghi nên màn hình này hoàn toàn read-only.
   *
   * @returns {Promise<void>}
   */
  const loadConductRecords = () => {
    if (!studentCode) {
      setConductRecords([]);
      setConductLoaded(true);
      return Promise.resolve();
    }
    setConductLoading(true);
    setConductError(null);
    return fetchStudentConductRecords(studentCode)
      .then((list) => {
        setConductRecords(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        setConductError(err.message || 'Không tải được nhật ký rèn luyện của con.');
        setConductRecords([]);
      })
      .finally(() => {
        setConductLoading(false);
        setConductLoaded(true);
      });
  };

  // Lazy-load: chỉ nạp khi phụ huynh mở tab "Rèn luyện" lần đầu (tránh gọi API thừa)
  useEffect(() => {
    if (activeTab !== 'conduct' || conductLoaded) return;
    loadConductRecords();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, conductLoaded]);

  /**
   * Tổng hợp số liệu rèn luyện của con — tính hoàn toàn client-side từ danh sách bản ghi.
   * - rewardCount / violationCount: số bản ghi theo từng loại.
   * - totalPoints: tổng điểm có dấu (khen thưởng +, vi phạm −).
   */
  const conductStats = conductRecords.reduce(
    (acc, r) => {
      if (r.record_type === 'VIOLATION') acc.violationCount += 1;
      else acc.rewardCount += 1;
      acc.totalPoints += Number(r.points_delta ?? 0);
      return acc;
    },
    { rewardCount: 0, violationCount: 0, totalPoints: 0 },
  );

  /** Bản ghi rèn luyện sắp xếp mới nhất lên đầu (theo record_date). */
  const sortedConductRecords = [...conductRecords].sort((a, b) =>
    String(b.record_date ?? '').localeCompare(String(a.record_date ?? '')),
  );

  const totalAmount = tuitionItems.reduce((sum, item) => sum + item.amount, 0);
  const paidAmount  = tuitionItems.reduce((sum, item) => sum + item.amountPaid, 0);

  // UC-PAR-08: Checkout & Pay tuition with Dynamic VietQR
  const handleOpenPayment = async (item) => {
    try {
      setPayingItemId(item.id);
      const data = await checkoutTuition(item.id, studentCode);
      setCheckoutData(data);
      setIsPaymentModalOpen(true);
    } catch (err) {
      alert(err.message || 'Không thể tạo mã VietQR thanh toán. Vui lòng thử lại.');
    } finally {
      setPayingItemId(null);
    }
  };

  const handlePaymentSuccess = (paymentResult) => {
    // Tự động tải lại danh sách học phí từ API để đồng bộ trạng thái thực tế từ Backend
    loadTuitions();
  };

  // UC-PAR-06: Leave request
  /**
   * Gửi đơn nghỉ và tệp minh chứng cho hồ sơ con đang được chọn.
   * @param {import("react").FormEvent<HTMLFormElement>} e - Sự kiện gửi đơn nghỉ.
   * @returns {Promise<void>} Cập nhật trạng thái gửi và lịch sử đơn nghỉ.
   */
  const handleLeaveSubmit = async (e) => {
    e.preventDefault();
    if (!leaveReason.trim() || leaveSubmitted) return;
    const form = e.currentTarget;
    setLeaveSubmitted(true);
    setLeaveMessage('');
    try {
      const attachmentUrl = await readLeaveImage(leaveImage);
      await apiClient('/leave-requests', {
        method: 'POST',
        body: { fromDate: leaveDate, toDate: leaveDate, reason: leaveReason, studentCode, attachmentUrl },
      });
      form.reset();
      setLeaveReason('');
      setLeaveImage(null);
      setLeaveRefresh((value) => value + 1);
      setLeaveMessage('Đã gửi đơn tới giáo viên chủ nhiệm.');
    } catch (failure) {
      setLeaveMessage(failure.message);
    } finally {
      setLeaveSubmitted(false);
    }
  };

  /**
   * Xuất biên lai PDF theo các khoản đã đóng của học sinh đang xem.
   * @returns {void} Lưu tệp biên lai qua trình duyệt.
   */
  const handleExportTuitionReceipt = () => {
    const studentInfo = {
      studentCode,
      studentName,
      className: studentClass,
    };
    const paidItems = tuitionItems.filter(i => i.status === 'paid');
    exportTuitionReceiptPDF(studentInfo, paidItems);
  };

  return (
    <div className="space-y-6 font-sans">
      <ParentPortalHeader child={child} students={students} onSelectStudent={onSelectStudent}
        onRefreshAccess={onRefreshAccess} onExportReceipt={handleExportTuitionReceipt} />

      {/* Cảnh báo theo năm luôn hiện khi đổi tab của cùng học sinh. */}
      <AttendanceWarnings studentCode={studentCode} schoolYear={schoolYear} />
      {/* Tabs */}
      <div className="flex border-b border-[#cbd5e1] bg-white rounded-t-xl px-4 pt-2 gap-2">
        <button type="button" onClick={() => setActiveTab('contact')}
          className={`px-4 py-3 text-body-sm font-bold border-b-2 transition-all flex items-center gap-2 ${activeTab === 'contact' ? 'border-[#004ac6] text-[#004ac6]' : 'border-transparent text-[#64748b] hover:text-[#0f172a]'}`}>
          <span className="material-symbols-outlined text-[18px]">contact_mail</span>
          Sổ Liên Lạc &amp; Điểm Số
        </button>
        <button type="button" onClick={() => setActiveTab('leave')}
          className={`px-4 py-3 text-body-sm font-bold border-b-2 transition-all flex items-center gap-2 ${activeTab === 'leave' ? 'border-[#004ac6] text-[#004ac6]' : 'border-transparent text-[#64748b] hover:text-[#0f172a]'}`}>
          <span className="material-symbols-outlined text-[18px]">edit_document</span>
          Nộp Đơn Xin Nghỉ Học
        </button>
        <button type="button" onClick={() => setActiveTab('tuition')}
          className={`px-4 py-3 text-body-sm font-bold border-b-2 transition-all flex items-center gap-2 ${activeTab === 'tuition' ? 'border-[#004ac6] text-[#004ac6]' : 'border-transparent text-[#64748b] hover:text-[#0f172a]'}`}>
          <span className="material-symbols-outlined text-[18px]">payments</span>
          Tra Cứu &amp; Đóng Học Phí
        </button>
        {/* Tab "Rèn luyện" (KAN-177) — phụ huynh chỉ xem, không tạo/xoá */}
        <button type="button" onClick={() => setActiveTab('conduct')}
          className={`px-4 py-3 text-body-sm font-bold border-b-2 transition-all flex items-center gap-2 ${activeTab === 'conduct' ? 'border-[#7c3aed] text-[#7c3aed]' : 'border-transparent text-[#64748b] hover:text-[#0f172a]'}`}>
          <span className="material-symbols-outlined text-[18px]">workspace_premium</span>
          Rèn luyện
        </button>
      </div>

      {/* Tab 1: Sổ Liên Lạc & Điểm số */}
      {activeTab === 'contact' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5 space-y-4">
            <h2 className="text-body-md font-bold text-[#0f172a] pb-2 border-b border-[#f1f5f9] flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-[#004ac6]">grade</span>
              Bảng Điểm Môn Học · {semester} · {schoolYear}
            </h2>
            {gradesLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => <div key={i} className="h-8 bg-[#f1f5f9] rounded animate-pulse" />)}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-body-sm border-collapse">
                  <thead>
                    <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                      <th className="p-2.5 font-semibold text-[#475569]">Môn Học</th>
                      <th className="p-2.5 font-semibold text-[#475569] text-center">Miệng</th>
                      <th className="p-2.5 font-semibold text-[#475569] text-center">15p</th>
                      <th className="p-2.5 font-semibold text-[#475569] text-center">GK</th>
                      <th className="p-2.5 font-semibold text-[#475569] text-center">CK</th>
                      <th className="p-2.5 font-semibold text-[#004ac6] text-center">TBM</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentGrades.length === 0 ? (
                      <tr><td colSpan={6} className="p-4 text-center text-[#94a3b8]">Chưa có dữ liệu điểm.</td></tr>
                    ) : studentGrades.map((g, idx) => (
                      <tr key={g.subjectName ?? idx} className="border-b border-[#f1f5f9]">
                        <td className="p-2.5 font-medium text-[#0f172a]">{g.subjectName}</td>
                        <td className="p-2.5 text-center">{g.scoreOral ?? '—'}</td>
                        <td className="p-2.5 text-center">{g.score15m ?? '—'}</td>
                        <td className="p-2.5 text-center">{g.scoreMidTerm ?? '—'}</td>
                        <td className="p-2.5 text-center">{g.scoreFinalTerm ?? '—'}</td>
                        <td className="p-2.5 text-center font-bold text-[#004ac6]">
                          {g.averageScore != null ? parseFloat(g.averageScore).toFixed(1) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#f1f5f9] text-center">
                  <div className="bg-[#f8fafc] p-2.5 rounded-lg border border-[#e2e8f0]">
                    <span className="text-label-sm text-[#64748b] block">ĐTB {semester}</span>
                    <span className="text-body-md font-bold text-[#004ac6]">
                      {semesterAverage?.toFixed(1) ?? '—'}
                    </span>
                  </div>
                  <div className="bg-[#f0fdf4] p-2.5 rounded-lg border border-[#bbf7d0]">
                    <span className="text-label-sm text-[#15803d] block">Học lực (TT22)</span>
                    <span className="text-body-md font-bold text-[#15803d]">{semesterRank}</span>
                  </div>
                  <div className="bg-[#eff4ff] p-2.5 rounded-lg border border-[#bfdbfe]">
                    <span className="text-label-sm text-[#1d4ed8] block">Hạnh kiểm</span>
                    <span className="text-body-md font-bold text-[#1d4ed8]">Tốt</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5 space-y-4">
            <h2 className="text-body-md font-bold text-[#0f172a] pb-2 border-b border-[#f1f5f9] flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-[#15803d]">campaign</span>
              Thông Báo Từ GVCN &amp; Nhà Trường
            </h2>
            <div className="space-y-3">
              <div className="p-3.5 rounded-lg border border-[#bfdbfe] bg-[#eff4ff]">
                <span className="text-label-sm font-bold text-[#004ac6]">HỌC VỤ — 26/09/2026</span>
                <p className="text-body-sm font-semibold text-[#0f172a] mt-1">Đã có lịch thi giữa kỳ I chính thức</p>
                <p className="text-label-sm text-[#475569] mt-0.5">Phụ huynh nhắc nhở con em ôn tập theo lịch thi công bố.</p>
              </div>
              <div className="p-3.5 rounded-lg border border-[#fca5a5] bg-[#fef2f2]">
                <span className="text-label-sm font-bold text-[#b91c1c]">ĐIỂM DANH — 25/09/2026</span>
                <p className="text-body-sm font-semibold text-[#0f172a] mt-1">Cảnh báo vắng học tiết 3 môn Hóa</p>
                <p className="text-label-sm text-[#475569] mt-0.5">Học sinh có mặt trễ 10 phút đầu giờ.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Nộp Đơn Xin Nghỉ Học */}
      {activeTab === 'leave' && (
        <div className="max-w-2xl bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-6 space-y-4">
          <h2 className="text-body-md font-bold text-[#0f172a] pb-2 border-b border-[#f1f5f9] flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#004ac6]">edit_note</span>
            Nộp Đơn Xin Nghỉ Học Trực Tuyến Gửi GVCN
          </h2>
          <form onSubmit={handleLeaveSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-label-sm font-semibold text-[#334155]">Ngày xin nghỉ học (*)</label>
              <input
                type="date"
                required
                value={leaveDate}
                onChange={(e) => setLeaveDate(e.target.value)}
                className="w-full border border-[#cbd5e1] rounded-lg px-3 py-2 text-body-sm text-[#0f172a] focus:border-[#004ac6] focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-label-sm font-semibold text-[#334155]">Lý do xin nghỉ học (*)</label>
              <textarea
                required
                rows={4}
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Nhập lý do nghỉ học chi tiết (Ví dụ: Cháu bị sốt và khám tại y tế gia đình)..."
                className="w-full border border-[#cbd5e1] rounded-lg p-3 text-body-sm text-[#0f172a] focus:border-[#004ac6] focus:outline-none"
              />
            </div>
            <label className="grid gap-1">
              Ảnh minh chứng (tối đa 1 MB)
              <input type="file" accept="image/png,image/jpeg,image/webp"
                onChange={(event) => setLeaveImage(event.target.files?.[0] ?? null)} />
            </label>
            {leaveMessage && <p role="status">{leaveMessage}</p>}
            <button
              type="submit"
              disabled={leaveSubmitted}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white font-semibold text-body-sm shadow-xs transition-all disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]">send</span>
              Gửi Đơn Cho Giáo Viên Chủ Nhiệm
            </button>
          </form>
          <LeaveHistory studentCode={studentCode} refresh={leaveRefresh} />
        </div>
      )}

      {/* Tab 3: Học Phí */}
      {activeTab === 'tuition' && (
        <div className="bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-6 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-[#f1f5f9]">
            <div>
              <h2 className="text-body-md font-bold text-[#0f172a]">Thông Báo &amp; Tra Cứu Học Phí · Tất cả học kỳ</h2>
              <p className="text-label-sm text-[#64748b] mt-0.5">
                Tổng thu: {totalAmount.toLocaleString('vi-VN')} đ · Đã thanh toán: {paidAmount.toLocaleString('vi-VN')} đ
              </p>
            </div>
            <span className={`px-3 py-1 rounded-full text-label-sm font-bold border ${paidAmount === totalAmount ? 'bg-[#f0fdf4] text-[#15803d] border-[#86efac]' : 'bg-[#fff7ed] text-[#c2410c] border-[#fdba74]'}`}>
              {paidAmount === totalAmount ? 'Đã hoàn thành học phí' : 'Còn khoản chưa đóng'}
            </span>
          </div>

          {tuitionLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => <div key={i} className="h-10 bg-[#f1f5f9] rounded animate-pulse" />)}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body-sm border-collapse">
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                    <th className="p-3 font-semibold text-[#475569]">STT</th>
                    <th className="p-3 font-semibold text-[#475569]">Khoản Thu</th>
                    <th className="p-3 font-semibold text-[#475569]">Số Tiền (VNĐ)</th>
                    <th className="p-3 font-semibold text-[#475569]">Hạn đóng</th>
                    <th className="p-3 font-semibold text-[#475569] text-center">Trạng Thái</th>
                    <th className="p-3 font-semibold text-[#475569] text-right">Thao Tác</th>
                  </tr>
                </thead>
                <tbody>
                  {tuitionItems.map((item, idx) => (
                    <tr key={item.id} className="border-b border-[#f1f5f9]">
                      <td className="p-3 text-[#64748b]">{idx + 1}</td>
                      <td className="p-3 font-semibold text-[#0f172a]">{item.name}</td>
                      <td className="p-3 font-mono font-bold text-[#004ac6]">{item.amount.toLocaleString('vi-VN')} đ</td>
                      <td className="p-3 whitespace-nowrap text-[#475569]">{formatTuitionDueDate(item.dueDate)}</td>
                      <td className="p-3 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-label-sm font-medium border ${tuitionStatuses[item.status].style}`}>
                          {tuitionStatuses[item.status].label}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {item.status !== 'paid' ? (
                          <button
                            type="button"
                            disabled={payingItemId === item.id}
                            onClick={() => handleOpenPayment(item)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-label-sm font-semibold shadow-xs transition-all disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[16px]">qr_code_2</span>
                            {payingItemId === item.id ? 'Đang tạo...' : 'Thanh Toán VietQR'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-label-sm font-semibold text-[#15803d]">
                            <span className="material-symbols-outlined text-[16px]">verified</span>
                            Đã xác nhận
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Rèn luyện (KAN-177) — READ-ONLY cho phụ huynh */}
      {activeTab === 'conduct' && (
        <div className="space-y-6">
          {/* Strip tổng hợp — tính client-side từ nhật ký rèn luyện của con */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#f0fdf4] border border-[#bbf7d0] rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-label-sm font-semibold text-[#15803d]">Tổng khen thưởng</span>
                <span className="material-symbols-outlined text-[20px] text-[#15803d]">emoji_events</span>
              </div>
              <p className="text-headline-lg font-bold text-[#15803d]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {conductStats.rewardCount}
                <span className="text-body-sm font-semibold ml-1">bản ghi</span>
              </p>
              <p className="text-label-sm text-[#15803d]">Ghi nhận khen thưởng của con</p>
            </div>

            <div className="bg-[#fef2f2] border border-[#fecaca] rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-label-sm font-semibold text-[#b91c1c]">Tổng vi phạm</span>
                <span className="material-symbols-outlined text-[20px] text-[#b91c1c]">gpp_bad</span>
              </div>
              <p className="text-headline-lg font-bold text-[#b91c1c]" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {conductStats.violationCount}
                <span className="text-body-sm font-semibold ml-1">bản ghi</span>
              </p>
              <p className="text-label-sm text-[#b91c1c]">Ghi nhận vi phạm của con</p>
            </div>

            <div className={`border rounded-xl p-4 space-y-1 ${conductStats.totalPoints < 0 ? 'bg-[#fef2f2] border-[#fecaca]' : 'bg-[#eff4ff] border-[#bfdbfe]'}`}>
              <div className="flex items-center justify-between">
                <span className={`text-label-sm font-semibold ${conductStats.totalPoints < 0 ? 'text-[#b91c1c]' : 'text-[#1d4ed8]'}`}>
                  Tổng điểm rèn luyện
                </span>
                <span className={`material-symbols-outlined text-[20px] ${conductStats.totalPoints < 0 ? 'text-[#b91c1c]' : 'text-[#1d4ed8]'}`}>calculate</span>
              </div>
              <p
                className={`text-headline-lg font-bold ${conductStats.totalPoints < 0 ? 'text-[#b91c1c]' : 'text-[#1d4ed8]'}`}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {fmtConductPoints(conductStats.totalPoints)}
                <span className="text-body-sm font-semibold ml-1">điểm</span>
              </p>
              <p className={`text-label-sm ${conductStats.totalPoints < 0 ? 'text-[#b91c1c]' : 'text-[#1d4ed8]'}`}>
                Cộng dồn điểm có dấu
              </p>
            </div>
          </div>

          {/* Danh sách nhật ký rèn luyện */}
          <div className="bg-white rounded-xl border border-[#cbd5e1] shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#f1f5f9] flex-wrap gap-2">
              <div>
                <h2 className="text-body-md font-bold text-[#0f172a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#7c3aed]">workspace_premium</span>
                  Nhật ký rèn luyện của con
                </h2>
                <p className="text-label-sm text-[#64748b] mt-0.5">
                  Học sinh: <strong className="text-[#0f172a]">{studentName}</strong> ({studentCode}) · Lớp {studentClass}
                </p>
              </div>
              <span className="text-label-sm text-[#64748b] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded">
                {conductLoading ? '—' : `${sortedConductRecords.length} bản ghi`}
              </span>
            </div>

            {conductLoading ? (
              // Loading skeleton
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="p-4 rounded-lg border border-[#e2e8f0] space-y-2">
                    <div className="animate-pulse h-4 bg-[#e2e8f0] rounded w-1/3" />
                    <div className="animate-pulse h-3 bg-[#e2e8f0] rounded w-3/4" />
                  </div>
                ))}
              </div>
            ) : conductError ? (
              // Error state
              <div className="flex flex-col items-center py-8 text-[#b91c1c]">
                <span className="material-symbols-outlined text-[34px] mb-2">error</span>
                <p className="text-body-sm font-medium text-center">{conductError}</p>
                <button
                  type="button"
                  onClick={() => { setConductLoaded(false); loadConductRecords(); }}
                  className="mt-3 px-3.5 py-1.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-label-sm font-semibold hover:bg-[#fee2e2]"
                >
                  Thử lại
                </button>
              </div>
            ) : sortedConductRecords.length === 0 ? (
              // Empty state tiếng Việt
              <div className="flex flex-col items-center py-12 text-[#94a3b8]">
                <span className="material-symbols-outlined text-[40px] mb-2">inbox</span>
                <p className="text-body-sm">Con chưa có bản ghi khen thưởng hoặc vi phạm nào</p>
                <p className="text-label-sm mt-1">Nhật ký sẽ hiển thị khi giáo viên chủ nhiệm ghi nhận</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {sortedConductRecords.map((r) => {
                  const isViolation = r.record_type === 'VIOLATION';
                  // Badge xanh cho REWARD, badge đỏ cho VIOLATION
                  const badgeCls = isViolation
                    ? 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]'
                    : 'bg-[#f0fdf4] text-[#15803d] border-[#bbf7d0]';
                  return (
                    <li
                      key={r.id}
                      className={`p-4 rounded-lg border ${isViolation ? 'border-[#fecaca] bg-[#fffafa]' : 'border-[#bbf7d0] bg-[#f7fef9]'}`}
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-label-sm font-bold border ${badgeCls}`}>
                            <span className="material-symbols-outlined text-[14px]">
                              {isViolation ? 'gpp_bad' : 'emoji_events'}
                            </span>
                            {conductTypeText(r.record_type)}
                          </span>
                          <span
                            className={`text-label-sm font-bold ${isViolation ? 'text-[#b91c1c]' : 'text-[#15803d]'}`}
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {fmtConductPoints(r.points_delta)} điểm
                          </span>
                          <span className="text-label-sm text-[#64748b] bg-white border border-[#e2e8f0] px-2 py-0.5 rounded">
                            {r.category || 'Khác'}
                          </span>
                        </div>
                        <span className="text-label-sm text-[#64748b]">{fmtConductDate(r.record_date)}</span>
                      </div>

                      <p className="text-body-sm text-[#0f172a] mt-2">{r.description || '—'}</p>
                      {r.recorded_by && (
                        <p className="text-label-sm text-[#94a3b8] mt-1">Ghi nhận bởi: {r.recorded_by}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Ghi chú quyền hạn: phụ huynh chỉ xem */}
            <div className="pt-3 border-t border-[#f1f5f9] flex items-center gap-1.5 text-label-sm text-[#64748b]">
              <span className="material-symbols-outlined text-[14px]">visibility</span>
              Phụ huynh chỉ có quyền theo dõi. Mọi ghi nhận do giáo viên chủ nhiệm thực hiện.
            </div>
          </div>
        </div>
      )}

      {/* Modal Thanh toán VietQR Động */}
      <VietQrPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        checkoutData={checkoutData}
        onSuccess={handlePaymentSuccess}
      />
    </div>
  );
}

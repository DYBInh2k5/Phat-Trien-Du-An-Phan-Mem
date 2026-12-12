/** StudentGradebookPage.jsx — Cập nhật sổ điểm học kỳ, nhóm HTQLLH / Codex, 10/12/2026. */
import { useState, useEffect } from 'react';
// Cập nhật 12/12/2026 (Codex): chọn đúng kỳ/năm và dùng chung Modal cho phúc khảo.
import { apiClient } from '../../api/client.js';
import { gradeReviewApi, scoreFields, reviewSubjectKey } from '../../api/gradeReviews.js';
import { useSemester } from '../../context/SemesterContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import GradeReviewWorkflow from '../../components/GradeReviewWorkflow.jsx';
import Modal from '../../components/shared/Modal.jsx';

const camelFields = ['scoreOral', 'scoreOral2', 'score15m', 'score15m2', 'score1Hour', 'scoreMidTerm', 'scoreFinalTerm'];
const reviewInput = 'mt-1 block w-full rounded-lg border border-[#c3c6d7] bg-white px-3 py-2 text-body-sm font-normal text-[#0f172a] focus:border-[#004ac6] focus:outline-none focus:ring-2 focus:ring-[#dbeafe]';

/**
 * Mã hóa nội dung từ API trước khi đưa vào tài liệu in.
 * @param {unknown} value - Tên hoặc mã hiển thị.
 * @returns {string} Văn bản có thể chèn vào phần nội dung HTML.
 */
function escapePrintText(value) {
  return String(value ?? '—').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/**
 * Chọn một dòng thật cho mỗi môn của kỳ/năm đang xem, giữ nguyên ID để gửi phúc khảo.
 * @param {Array<Object>} rows - Bảng điểm nhận từ API.
 * @param {string} semester - Mã HK1/HK2 của bộ chọn toàn cục.
 * @param {string} year - Năm học đã chọn.
 * @returns {Array<Object>} Danh sách môn đã chuẩn hóa, không gộp điểm giữa các bản ghi.
 */
export function selectStudentGrades(rows, semester, year) {
  const subjects = new Map();
  for (const row of rows) {
    const term = String(row.semester ?? '').trim().toUpperCase().replace(/^([12])$/, 'HK$1');
    const schoolYear = row.school_year ?? row.schoolYear;
    if (term !== semester || schoolYear !== year) continue;
    const subjectName = row.subject_name_full || row.subjectName || row.subject_name;
    const subjectId = reviewSubjectKey(subjectName);
    if (!subjectId) continue;

    const reviewScores = {};
    Object.keys(scoreFields).forEach((field, index) => {
      const raw = row[field] ?? row[camelFields[index]];
      if (raw != null && raw !== '' && Number.isFinite(Number(raw))) reviewScores[field] = Number(raw);
    });
    const label = String(row.gradeLetter ?? row.grade_letter ?? '').trim();
    const comment = ['Đ', 'CĐ'].includes(label.toUpperCase()) || row.evaluation_mode === 'COMMENT';
    const entered = Object.keys(reviewScores).length > 0;
    const storedAverage = row.averageScore ?? row.average_score;
    const average = entered && !comment && storedAverage != null && storedAverage !== ''
      && Number.isFinite(Number(storedAverage)) ? Number(storedAverage) : null;
    const grade = {
      gradeId: row.id, schoolYear, subjectId, subjectName, reviewScores, gradeLetter: label, comment,
      studentCode: row.student_code ?? row.studentCode,
      className: row.class_name ?? row.className,
      canReview: entered && !comment && Boolean(row.id) && ['APPROVED', 'LOCKED'].includes(row.status),
      scores: {
        oral: [reviewScores.score_oral, reviewScores.score_oral_2].filter((v) => v != null),
        test15min: [reviewScores.score_15m, reviewScores.score_15m_2].filter((v) => v != null),
        test45min: [reviewScores.score_1hour].filter((v) => v != null),
        semester: reviewScores.score_mid_term ?? null,
        final: reviewScores.score_final_term ?? null,
        average,
      },
      populated: entered || ['Đ', 'CĐ'].includes(label.toUpperCase()),
    };
    const previous = subjects.get(subjectId);
    if (!previous || Number(grade.populated) > Number(previous.populated) ||
        (grade.populated === previous.populated && Number(grade.gradeId) > Number(previous.gradeId))) {
      subjects.set(subjectId, grade);
    }
  }
  return [...subjects.values()].sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'vi'));
}

/**
 * Hiển thị điểm theo bộ chọn học kỳ toàn cục và cho phép gửi đơn theo đầu điểm.
 * @returns {React.ReactElement} Bảng điểm và lịch sử phúc khảo.
 */
export default function StudentGradebookPage() {
  const { semester: selectedSemester, schoolYear, selectSemester } = useSemester();
  const [studentGrades, setStudentGrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gradeError, setGradeError] = useState('');
  const [gradeRevision, setGradeRevision] = useState(0);

  // Grade review modal state
  const [reviewModal, setReviewModal] = useState(null); // null | { subjectName, currentScore, semester }
  const [reviewReason, setReviewReason] = useState('');
  const [reviewCampaigns, setReviewCampaigns] = useState([]);
  const [reviewCampaignId, setReviewCampaignId] = useState('');
  const [reviewField, setReviewField] = useState('');
  const [reviewRevision, setReviewRevision] = useState(0);
  const [reviewError, setReviewError] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Lấy thông tin hồ sơ từ phiên xác thực và phản hồi bảng điểm.
  const { user } = useAuth();
  const studentCode = studentGrades[0]?.studentCode ?? user?.studentCode;
  const studentName = user?.fullName ?? user?.name ?? 'Học sinh';
  const className = studentGrades[0]?.className ?? user?.className;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setGradeError('');
    setStudentGrades([]);
    const query = new URLSearchParams({ semester: selectedSemester, schoolYear });
    apiClient(`/gradebook?${query}`).then((rows) => {
      if (active) setStudentGrades(selectStudentGrades(rows, selectedSemester, schoolYear));
    }).catch((err) => { if (active) setGradeError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedSemester, schoolYear, gradeRevision, user?.id]);

  useEffect(() => {
    if (!reviewModal) return;
    let active = true;
    setReviewLoading(true);
    gradeReviewApi('/campaigns').then((campaigns) => {
      if (!active) return;
      const { grade, semesterLabel } = reviewModal;
      const eligible = campaigns.filter((campaign) => campaign.semester === semesterLabel
        && campaign.school_year === grade.schoolYear && campaign.subject_names.some((name) => reviewSubjectKey(name) === grade.subjectId));
      setReviewCampaigns(eligible);
      setReviewCampaignId(String(eligible[0]?.id ?? ''));
    }).catch((err) => { if (active) setReviewError(err.message); })
      .finally(() => { if (active) setReviewLoading(false); });
    return () => { active = false; };
  }, [reviewModal]);

  // Môn nhận xét không tham gia mẫu số tính GPA.
  const isCommentGrade = (grade) => grade.comment;

  // GPA chỉ tính trên các môn đánh giá bằng điểm số (loại trừ môn Đ/CĐ)
  const scoredGrades = studentGrades.filter(g => !isCommentGrade(g) && Number.isFinite(g.scores.average));
  const avgGPA = scoredGrades.length > 0
    ? (scoredGrades.reduce((sum, g) => sum + g.scores.average, 0) / scoredGrades.length).toFixed(2)
    : '—';

  // Grade color helpers
  const gradeColor = (v) => {
    if (!v && v !== 0) return 'text-[#64748b]';
    if (v < 5) return 'text-[#dc2626] font-bold';
    if (v >= 8) return 'text-[#16a34a] font-semibold';
    return 'text-[#0f172a]';
  };
  const gradeBg = (v) => {
    if (!v && v !== 0) return '';
    if (v < 5) return 'bg-[#fef2f2]';
    if (v >= 8) return 'bg-[#f0fdf4]';
    return '';
  };
  const xepLoai = (gpa) => {
    if (!Number.isFinite(gpa)) return { label: '—', cls: 'bg-[#f1f5f9] text-[#475569]' };
    if (gpa >= 9) return { label: 'Xuất sắc', cls: 'bg-[#f0fdf4] text-[#15803d]' };
    if (gpa >= 8) return { label: 'Giỏi', cls: 'bg-[#eff4ff] text-[#2563eb]' };
    if (gpa >= 6.5) return { label: 'Khá', cls: 'bg-[#fff7ed] text-[#c2410c]' };
    if (gpa >= 5) return { label: 'Trung bình', cls: 'bg-[#f1f5f9] text-[#475569]' };
    return { label: 'Yếu', cls: 'bg-[#fef2f2] text-[#b91c1c]' };
  };
  const xl = xepLoai(parseFloat(avgGPA));

  // Print handler (unchanged logic, adapted for API data)
  const handlePrintGradebook = () => {
    const label = selectedSemester === 'HK1' ? 'Hoc ky 1' : 'Hoc ky 2';
    const ts  = 'border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:11pt;margin-bottom:20pt';
    const th  = 'background:#e8edf8;border:1px solid #b0b8d0;padding:6px 10px;text-align:left;font-size:10pt;font-weight:bold';
    const thn = th + ';text-align:center';
    const tc  = 'border:1px solid #c8d0e0;padding:5px 10px;font-size:10pt';
    const tcn = tc + ';text-align:center';

    const rows = studentGrades.map(g => {
      const avg = g.scores.average;
      // Phiếu in giữ kết quả Đ/CĐ và để trống điểm số chưa nhập.
      const xl2 = isCommentGrade(g) ? g.gradeLetter : xepLoai(avg).label;
      const avgStyle = tc + ';text-align:center' + (Number.isFinite(avg) && avg < 5
        ? ';color:#dc2626;font-weight:bold;background:#fef2f2' : '');
      return '<tr>' +
        '<td style="' + tc + '">' + escapePrintText(g.subjectName) + '</td>' +
        '<td style="' + tcn + '">' + (g.scores.oral.join(', ') || '—') + '</td>' +
        '<td style="' + tcn + '">' + (g.scores.test15min.join(', ') || '—') + '</td>' +
        '<td style="' + tcn + '">' + (g.scores.test45min.join(', ') || '—') + '</td>' +
        '<td style="' + tcn + '">' + (g.scores.semester ?? '—') + '</td>' +
        '<td style="' + tcn + '">' + (g.scores.final ?? '—') + '</td>' +
        '<td style="' + avgStyle + '">' + (avg?.toFixed(1) ?? '---') + '</td>' +
        '<td style="' + tcn + '">' + xl2 + '</td>' +
        '</tr>';
    }).join('');

    const avgGPANum = avgGPA;

    const html = '<!DOCTYPE html><html lang="vi"><head>' +
      '<meta charset="UTF-8">' +
      '<title>Hoc ba - ' + escapePrintText(studentName) + '</title>' +
      '<style>' +
        '@page { margin: 1.5cm; }' +
        'body { font-family: Arial, sans-serif; color: #0b1c30; }' +
        '.header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16pt; padding-bottom: 10pt; border-bottom: 2px solid #004ac6; }' +
        '.school { font-size: 11pt; color: #64748b; }' +
        'h1 { font-size: 14pt; margin: 0 0 3pt; color: #0b1c30; }' +
        '.meta { font-size: 10pt; color: #475569; line-height: 1.7; }' +
        '.meta strong { color: #0b1c30; }' +
        '.footer { margin-top: 14pt; font-size: 9pt; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 8pt; }' +
        '@media print { body { margin: 0; } }' +
      '</style>' +
      '</head><body>' +
      '<div class="header">' +
        '<div>' +
          '<div class="school">TRƯỜNG THPT HSU --- HTQLLH</div>' +
          '<h1>HOC BA SO HOC SINH</h1>' +
          '<div class="meta">' +
            '<strong>' + escapePrintText(studentName) + '</strong> &nbsp;|&nbsp; ' +
            'Ma HS: ' + escapePrintText(studentCode) + ' &nbsp;|&nbsp; ' +
            'Lop: ' + escapePrintText(className) +
          '</div>' +
        '</div>' +
        '<div style="text-align:right;font-size:10pt;color:#64748b;">' +
          label + ' &nbsp;&bull;&nbsp; ' + schoolYear + '<br>' +
          'Ngay in: ' + new Date().toLocaleDateString("vi-VN") +
        '</div>' +
      '</div>' +
      '<table style="' + ts + '">' +
        '<thead><tr>' +
          '<th style="' + th + '">Mon hoc</th>' +
          '<th style="' + thn + '">Mieng</th>' +
          '<th style="' + thn + '">15 phut</th>' +
          '<th style="' + thn + '">1 tiet</th>' +
          '<th style="' + thn + '">Giua HK</th>' +
          '<th style="' + thn + '">Cuoi HK</th>' +
          '<th style="' + thn + '">Diem TB</th>' +
          '<th style="' + thn + '">Xep loai</th>' +
        '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
        '<tfoot><tr>' +
          '<td colspan="6" style="' + tc + ';font-weight:bold;text-align:right">Diem trung binh tat ca mon:</td>' +
          '<td style="' + tcn + ';font-weight:bold;color:#004ac6;font-size:12pt">' + avgGPANum + '</td>' +
          '<td style="' + tcn + '"></td>' +
        '</tr></tfoot>' +
      '</table>' +
      '<div class="footer">Ban sao hoc ba dien tu co gia tri tuong duong ban goc --- He thong HTQLLH</div>' +
      '</body></html>';

    const popup = window.open('', '_blank', 'width=900,height=680,scrollbars=yes');
    if (!popup) {
      alert('Trinh duyet dang chan popup. Vui long cho phep popup cho trang nay roi thu lai.');
      return;
    }
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    setTimeout(() => { try { popup.print(); } catch(e) {} }, 400);
  };

  /**
   * Đọc các đợt mở và chọn đầu điểm có dữ liệu trước khi hiển thị form.
   * @param {Object} grade - Dòng điểm của học sinh.
   * @param {string} semesterLabel - Học kỳ đang xem.
   * @returns {Promise<void>}
   */
  function openReview(grade, semesterLabel) {
    setReviewReason('');
    setReviewError('');
    setReviewSuccess(false);
    setReviewCampaigns([]);
    setReviewCampaignId('');
    setReviewField(Object.keys(grade.reviewScores)[0] || '');
    setReviewModal({ grade, semesterLabel });
  }

  /**
   * Gửi đầu điểm và đợt đã chọn; backend xác định học sinh và điểm gốc.
   * @param {React.FormEvent} e - Sự kiện gửi form.
   * @returns {Promise<void>}
   */
  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewReason.trim() || !reviewModal || !reviewCampaignId || !reviewField) return;
    const expectedScore = new FormData(e.currentTarget).get('expectedScore');
    setReviewSubmitting(true);
    setReviewError('');
    try {
      await gradeReviewApi('/requests', { method: 'POST', body: {
        campaignId: Number(reviewCampaignId), gradeId: reviewModal.grade.gradeId,
        scoreField: reviewField, reason: reviewReason, expectedScore,
      } });
      setReviewRevision((value) => value + 1);
      setReviewModal(null);
      setReviewReason('');
      setReviewSuccess(true);
    } catch (err) {
      setReviewError(err.message || 'Gửi yêu cầu phúc khảo thất bại. Vui lòng thử lại.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Profile Banner */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-6 relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-72 h-72 bg-[#004ac6]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 relative z-10">
          {/* Avatar */}
          <div className="relative flex-shrink-0">
            <div className="w-20 h-20 rounded-full bg-[#eff4ff] text-[#004ac6] flex items-center justify-center text-2xl font-bold shadow-md ring-4 ring-[#e5eeff]">
              {studentName.split(' ').pop()?.[0] ?? 'H'}
            </div>
            <div className="absolute bottom-0 right-0 bg-[#004ac6] text-white p-1 rounded-full shadow-sm">
              <span className="material-symbols-outlined text-[14px] block">verified</span>
            </div>
          </div>
          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-headline-md font-semibold text-[#0f172a]">{studentName}</h1>
              {!loading && <span className={`px-2.5 py-0.5 rounded-full text-label-sm font-medium ${xl.cls}`}>{xl.label}</span>}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-[#64748b]">
              <span className="flex items-center gap-1"><span className="material-symbols-outlined text-[15px] text-[#004ac6]">badge</span> Mã HS: <strong className="text-[#0f172a]">{studentCode ?? '—'}</strong></span>
              <span className="flex items-center gap-1"><span className="material-symbols-outlined text-[15px] text-[#004ac6]">school</span> Lớp: <strong className="text-[#0f172a]">{className ?? '—'}</strong></span>
              <span className="flex items-center gap-1"><span className="material-symbols-outlined text-[15px] text-[#004ac6]">supervisor_account</span> GVCN: <strong className="text-[#0f172a]">Lê Minh Châu</strong></span>
            </div>
          </div>
          {/* Quick actions */}
          <div className="flex gap-2 flex-shrink-0">
            <button type="button" onClick={handlePrintGradebook} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#004ac6] text-white text-label-md font-medium hover:bg-[#003ea8] transition-colors shadow-elevation-1">
              <span className="material-symbols-outlined text-[18px]">print</span>
              In học bạ (PDF)
            </button>
          </div>
        </div>

        {/* KPI row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-5 border-t border-[#f1f5f9]">
          {[
            { label: 'ĐTB Học kỳ', value: loading ? '…' : avgGPA, sub: '/ 10.0', icon: 'grade', color: 'text-[#004ac6]' },
            { label: 'Xếp loại', value: loading ? '…' : xl.label, sub: 'Học lực', icon: 'stars', color: 'text-[#15803d]' },
          ].map(kpi => (
            <div key={kpi.label} className="bg-[#f8fafc] rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-label-sm text-[#64748b]">{kpi.label}</span>
                <span className={`material-symbols-outlined text-[18px] ${kpi.color}`}>{kpi.icon}</span>
              </div>
              <div className={`text-data-metric font-bold ${kpi.color}`} style={{ fontVariantNumeric: 'tabular-nums' }}>{kpi.value}</div>
              <div className="text-label-sm text-[#94a3b8] mt-0.5">{kpi.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Grade Table */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f1f5f9]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#004ac6]">table_chart</span>
            <h2 className="text-headline-sm font-semibold text-[#0f172a]">Bảng điểm chi tiết</h2>
          </div>
          <div className="flex items-center gap-2">
            <select value={selectedSemester} aria-label="Học kỳ bảng điểm" onChange={(e) => selectSemester({ semester: e.target.value, schoolYear })}
              className="border border-[#e2e8f0] rounded-lg px-3 py-1.5 text-body-sm text-[#0f172a] bg-white focus:outline-none focus:border-[#004ac6]">
              <option value="HK1">Học kỳ 1</option>
              <option value="HK2">Học kỳ 2</option>
            </select>
          </div>
        </div>

        {gradeError ? <p role="alert" className="p-5 text-sm text-red-700">{gradeError}</p> : loading ? (
          <div className="p-6 space-y-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-10 bg-[#f1f5f9] rounded animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-data-table" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#cbd5e1]" style={{ height: '40px' }}>
                  <th className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider">Môn học</th>
                  <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Miệng</th>
                  <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">15 phút</th>
                  <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">1 tiết</th>
                  <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Giữa HK</th>
                  <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Cuối HK</th>
                  <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider font-bold">Điểm TB</th>
                  <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Xếp loại</th>
                  <th className="px-4 py-2.5 text-center text-label-sm text-[#475569] font-medium uppercase tracking-wider">Phúc khảo</th>
                </tr>
              </thead>
              <tbody>
                {studentGrades.length === 0 ? (
                  <tr><td colSpan={9} className="px-4 py-10 text-center text-[#94a3b8]">Chưa có dữ liệu điểm học kỳ này.</td></tr>
                ) : studentGrades.map(g => {
                  const isComment = isCommentGrade(g);
                  const avg = isComment ? null : g.scores.average;
                  const xl2 = isComment
                    ? (String(g.gradeLetter).trim().toUpperCase() === 'Đ'
                      ? { label: 'Đ (Đạt)', cls: 'bg-[#f0fdf4] text-[#15803d] border border-[#86efac]' }
                      : { label: 'CĐ (Chưa đạt)', cls: 'bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]' })
                    : xepLoai(avg);
                  const semLabel = selectedSemester === 'HK1' ? 'HK1' : 'HK2';
                  return (
                    <tr key={g.subjectId} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors" style={{ height: '48px' }}>
                      <td className="px-4 py-2 font-medium text-[#0f172a] whitespace-nowrap">{g.subjectName}</td>
                      <td className="px-4 py-2 text-center text-[#475569]">{isComment ? '—' : (g.scores.oral.join(', ') || '—')}</td>
                      <td className="px-4 py-2 text-center text-[#475569]">{isComment ? '—' : (g.scores.test15min.join(', ') || '—')}</td>
                      <td className="px-4 py-2 text-center text-[#475569]">{isComment ? '—' : (g.scores.test45min.join(', ') || '—')}</td>
                      <td className="px-4 py-2 text-center text-[#475569]">{isComment ? '—' : (g.scores.semester ?? '—')}</td>
                      <td className="px-4 py-2 text-center text-[#475569]">{isComment ? '—' : (g.scores.final ?? '—')}</td>
                      <td className={`px-4 py-2 text-center font-semibold text-body-md whitespace-nowrap ${isComment ? '' : gradeBg(avg)} ${isComment ? 'text-[#64748b]' : gradeColor(avg)}`}>
                        {avg != null ? avg.toFixed(1) : '—'}
                      </td>
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm font-medium ${xl2.cls}`}>{xl2.label}</span>
                      </td>
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        <button
                          type="button"
                          title="Yêu cầu phúc khảo điểm môn này"
                          disabled={!g.canReview}
                          onClick={() => openReview(g, semLabel)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#c3c6d7] bg-white px-2.5 py-1 text-label-sm font-semibold text-[#004ac6] hover:bg-[#eff4ff] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <span className="material-symbols-outlined text-[14px]">rate_review</span>
                          Phúc khảo
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && studentGrades.length > 0 && (
          <div className="px-6 py-3 border-t border-[#f1f5f9] flex items-center justify-between bg-[#f8fafc]">
            <span className="text-body-sm text-[#64748b]">Điểm trung bình tất cả môn</span>
            <span className="text-body-md font-bold text-[#004ac6]" style={{ fontVariantNumeric: 'tabular-nums' }}>{avgGPA} / 10.0</span>
          </div>
        )}
      </div>

      {reviewSuccess && <p role="status" className="rounded-lg border border-[#bbf7d0] bg-[#f0fdf4] p-3 text-sm text-[#166534]">Đã gửi đơn phúc khảo. Bạn có thể theo dõi trong danh sách bên dưới.</p>}
      <GradeReviewWorkflow role="HS" revision={reviewRevision} onRefresh={() => setGradeRevision((value) => value + 1)} />

      {/* Yêu cầu phúc khảo theo đợt và đầu điểm. */}
      <Modal isOpen={Boolean(reviewModal)} onClose={() => { if (!reviewSubmitting) setReviewModal(null); }} title="Gửi đơn phúc khảo">
        {reviewModal && <div className="space-y-4">
            {/* Info fields (readonly) */}
            <div className="space-y-3 p-4 bg-[#f8fafc] rounded-xl border border-[#e2e8f0]">
              <div className="flex justify-between text-body-sm">
                <span className="text-[#64748b]">Môn học</span>
                <span className="font-semibold text-[#0f172a]">{reviewModal.grade.subjectName}</span>
              </div>
              <div className="flex justify-between text-body-sm">
                <span className="text-[#64748b]">Điểm đầu mục hiện tại</span>
                <span className={`font-bold ${reviewModal.grade.reviewScores[reviewField] != null && reviewModal.grade.reviewScores[reviewField] < 5 ? 'text-[#dc2626]' : 'text-[#004ac6]'}`}>
                  {reviewModal.grade.reviewScores[reviewField] != null ? reviewModal.grade.reviewScores[reviewField].toFixed(1) : '—'}
                </span>
              </div>
              <div className="flex justify-between text-body-sm">
                <span className="text-[#64748b]">Học kỳ</span>
                <span className="font-semibold text-[#0f172a]">{reviewModal.semesterLabel} · {reviewModal.grade.schoolYear}</span>
              </div>
            </div>

            {/* Review reason form */}
            <form onSubmit={handleReviewSubmit} className="space-y-4 text-body-sm font-medium text-[#334155]">
              {reviewError && <p role="alert" className="text-red-700">{reviewError}</p>}
              <label className="block">Đợt phúc khảo
                <select value={reviewCampaignId} onChange={(e) => setReviewCampaignId(e.target.value)} className={reviewInput} required>
                  {!reviewCampaigns.length && <option value="">{reviewLoading ? 'Đang tải đợt…' : 'Chưa có đợt phù hợp đang mở'}</option>}
                  {reviewCampaigns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </label>
              <label className="block">Đầu điểm cần phúc khảo
                <select value={reviewField} onChange={(e) => setReviewField(e.target.value)} className={reviewInput} required>
                  {Object.keys(reviewModal.grade.reviewScores).map((field) => <option key={field} value={field}>{scoreFields[field]}</option>)}
                </select>
              </label>
              <label className="block">Điểm mong muốn (tùy chọn)
                <input name="expectedScore" type="number" min="0" max="10" step="0.1" className={reviewInput} />
              </label>
              <div className="space-y-1.5">
                <label htmlFor="review-reason" className="block text-label-sm font-semibold text-[#334155]">
                  Lý do yêu cầu phúc khảo <span className="text-[#dc2626]">*</span>
                </label>
                <textarea
                  id="review-reason"
                  required
                  rows={3}
                  maxLength={2000}
                  value={reviewReason}
                  onChange={(e) => setReviewReason(e.target.value)}
                  placeholder="Mô tả lý do bạn cho rằng điểm cần được xem xét lại (Ví dụ: Tôi nghĩ bài thi cuối kỳ bị chấm sai câu 3, 5...)..."
                  className="w-full border border-[#cbd5e1] rounded-lg p-3 text-body-sm text-[#0f172a] focus:border-[#004ac6] focus:outline-none focus:ring-2 focus:ring-[#004ac6]/20 resize-none"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => { setReviewModal(null); setReviewReason(''); }}
                  className="flex-1 px-4 py-2.5 rounded-lg border border-[#e2e8f0] text-[#475569] text-body-sm font-medium hover:bg-[#f8fafc] transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={reviewSubmitting || reviewLoading || !reviewReason.trim() || !reviewCampaignId || !reviewField}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-body-sm font-semibold shadow-xs transition-colors disabled:opacity-60"
                >
                  {reviewSubmitting ? (
                    <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                  ) : (
                    <span className="material-symbols-outlined text-[16px]">send</span>
                  )}
                  {reviewSubmitting ? 'Đang gửi...' : 'Gửi Yêu Cầu'}
                </button>
              </div>
            </form>
        </div>}
      </Modal>
    </div>
  );
}

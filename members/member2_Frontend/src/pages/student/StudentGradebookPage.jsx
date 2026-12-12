/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/student/StudentGradebookPage.jsx
 * Vai trò: Bảng Điểm & GPA Học Sinh (Student Gradebook Page)
 * Nâng cấp:
 *   - Dùng useAuth() thay localStorage trực tiếp
 *   - Dùng useSemester() đồng bộ học kỳ toàn app
 *   - Biểu đồ Recharts: RadarChart phân bố điểm theo môn + BarChart so sánh đầu điểm
 * Tác giả: member2_Frontend
 * Ngày cập nhật: 29/11/2026
 * ==============================================================================
 */

import { useState, useEffect, useMemo } from 'react';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer,
} from 'recharts';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSemester } from '../../context/SemesterContext.jsx';
import { fetchGradeBook, submitGradeReviewRequest } from '../../api/stubs.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseSemester(sem) {
  if (sem === 'HK1' || sem === 1 || sem === '1') return 1;
  if (sem === 'HK2' || sem === 2 || sem === '2') return 2;
  return 1;
}

function mapApiRow(row) {
  const subjectName    = row.subjectName ?? row.subject_name_full ?? row.subject_name ?? '';
  const scoreOral      = row.scoreOral      ?? row.score_oral      ?? null;
  const score15m       = row.score15m       ?? row.score_15m       ?? null;
  const score1hour     = row.score1Hour     ?? row.score1hour      ?? row.score_1hour ?? null;
  const scoreMidTerm   = row.scoreMidTerm   ?? row.score_mid_term  ?? null;
  const scoreFinalTerm = row.scoreFinalTerm ?? row.score_final_term ?? null;
  const averageScore   = row.averageScore   ?? row.average_score   ?? null;
  const gradeLetter    = row.gradeLetter    ?? row.grade_letter     ?? '';
  return {
    subjectId:   subjectName,
    subjectName,
    semester:    parseSemester(row.semester),
    scores: {
      oral:      scoreOral      != null ? [parseFloat(scoreOral)]      : [],
      test15min: score15m       != null ? [parseFloat(score15m)]       : [],
      test45min: score1hour     != null ? [parseFloat(score1hour)]     : [],
      semester:  scoreMidTerm   != null ? parseFloat(scoreMidTerm)     : null,
      final:     scoreFinalTerm != null ? parseFloat(scoreFinalTerm)   : null,
      average:   averageScore   != null ? parseFloat(averageScore)     : null,
    },
    gradeLetter,
  };
}

const gradeColor = (v) => {
  if (v == null) return 'text-[#64748b]';
  if (v < 5)    return 'text-[#dc2626] font-bold';
  if (v >= 8)   return 'text-[#16a34a] font-semibold';
  return 'text-[#0f172a]';
};
const gradeBg = (v) => {
  if (v == null) return '';
  if (v < 5)    return 'bg-[#fef2f2]';
  if (v >= 8)   return 'bg-[#f0fdf4]';
  return '';
};
const xepLoai = (gpa) => {
  if (gpa >= 9)   return { label: 'Xuất sắc',   cls: 'bg-[#f0fdf4] text-[#15803d]' };
  if (gpa >= 8)   return { label: 'Giỏi',        cls: 'bg-[#eff4ff] text-[#2563eb]' };
  if (gpa >= 6.5) return { label: 'Khá',         cls: 'bg-[#fff7ed] text-[#c2410c]' };
  if (gpa >= 5)   return { label: 'Trung bình',  cls: 'bg-[#f1f5f9] text-[#475569]' };
  return { label: 'Yếu', cls: 'bg-[#fef2f2] text-[#b91c1c]' };
};

/** Tooltip tuỳ chỉnh cho BarChart */
function BarTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-[#e2e8f0] rounded-lg shadow-lg px-3 py-2 text-[12px]">
      <p className="font-semibold text-[#334155] mb-1 truncate max-w-[140px]">{label}</p>
      {payload.map(p => (
        <div key={p.name} className="flex items-center justify-between gap-3">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="font-bold text-[#0f172a]">{p.value?.toFixed(1) ?? '—'}</span>
        </div>
      ))}
    </div>
  );
}

/** Tooltip tuỳ chỉnh cho RadarChart */
function RadarTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const val = payload[0]?.value;
  const sub = payload[0]?.payload?.subject;
  return (
    <div className="bg-white border border-[#e2e8f0] rounded-lg shadow-lg px-3 py-2 text-[12px]">
      <p className="font-semibold text-[#334155] mb-0.5 max-w-[130px] truncate">{sub}</p>
      <p className="text-[#2563eb] font-bold">{val?.toFixed(1) ?? '—'} / 10</p>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function StudentGradebookPage() {
  // ── Auth + Semester context ───────────────────────────────────────────────
  const { user }                          = useAuth();
  const { semester, schoolYear, label: semesterLabel, selectSemester, options } = useSemester();

  const studentCode = user?.studentCode ?? user?.username ?? 'HS001';
  const studentName = user?.fullName ?? user?.name ?? 'Nguyễn Thị Ánh';
  const className   = user?.className ?? '10A1';

  // selectedSemester đồng bộ từ SemesterContext (1 hoặc 2)
  const selectedSemester = semester === 'HK2' ? 2 : 1;

  // ── Grade data ────────────────────────────────────────────────────────────
  const [allGrades,  setAllGrades]  = useState([]);
  const [loading,    setLoading]    = useState(true);

  // ── Review modal ──────────────────────────────────────────────────────────
  const [reviewModal,      setReviewModal]      = useState(null);
  const [reviewReason,     setReviewReason]     = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // ── Chart tab ─────────────────────────────────────────────────────────────
  const [chartTab, setChartTab] = useState('radar'); // 'radar' | 'bar'

  useEffect(() => {
    setLoading(true);
    fetchGradeBook(studentCode)
      .then(data => setAllGrades(Array.isArray(data) && data.length > 0 ? data.map(mapApiRow) : []))
      .catch(() => setAllGrades([]))
      .finally(() => setLoading(false));
  }, [studentCode]);

  const studentGrades = useMemo(
    () => allGrades.filter(g => g.semester === selectedSemester),
    [allGrades, selectedSemester]
  );

  // Nhận diện môn đánh giá bằng nhận xét (Đ/CĐ) — không tính vào ĐTB học kỳ (KAN-150)
  const isCommentGrade = (g) => {
    const label = String(g?.gradeLetter || '').trim().toUpperCase();
    return label === 'Đ' || label === 'CĐ';
  };

  // GPA chỉ tính trên các môn đánh giá bằng điểm số (loại trừ môn Đ/CĐ)
  const avgGPA = useMemo(() => {
    const valid = studentGrades.filter(g => !isCommentGrade(g) && g.scores.average != null);
    if (!valid.length) return '—';
    return (valid.reduce((s, g) => s + g.scores.average, 0) / valid.length).toFixed(2);
  }, [studentGrades]);

  const xl = xepLoai(parseFloat(avgGPA));

  // ── Chart data ────────────────────────────────────────────────────────────
  const radarData = useMemo(() =>
    studentGrades.map(g => ({
      subject: g.subjectName.length > 8 ? g.subjectName.slice(0, 8) + '…' : g.subjectName,
      fullSubject: g.subjectName,
      ĐiểmTB: g.scores.average ?? 0,
    })), [studentGrades]);

  const barData = useMemo(() =>
    studentGrades.map(g => ({
      name: g.subjectName.length > 7 ? g.subjectName.slice(0, 7) + '.' : g.subjectName,
      Miệng:   g.scores.oral[0]      ?? 0,
      '15 phút': g.scores.test15min[0] ?? 0,
      '1 tiết':  g.scores.test45min[0] ?? 0,
      'Cuối HK': g.scores.final        ?? 0,
      'ĐTB':     g.scores.average      ?? 0,
    })), [studentGrades]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  /**
   * Đổi học kỳ → cập nhật SemesterContext (đồng bộ toàn app).
   */
  function handleSemesterChange(e) {
    const hk = e.target.value === '2' ? 'HK2' : 'HK1';
    selectSemester({ semester: hk, schoolYear });
  }

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewReason.trim() || !reviewModal) return;
    setReviewSubmitting(true);
    try {
      await submitGradeReviewRequest({
        studentCode,
        subjectName:  reviewModal.subjectName,
        semester:     reviewModal.semesterLabel,
        schoolYear:   schoolYear || '2024-2025',
        reason:       reviewReason,
        currentScore: reviewModal.currentScore,
      });
      setReviewModal(null);
      setReviewReason('');
      alert('Đã gửi yêu cầu phúc khảo. Giáo viên sẽ phản hồi sớm nhất.');
    } catch (err) {
      alert(err.message || 'Gửi yêu cầu phúc khảo thất bại. Vui lòng thử lại.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">

      {/* ── Profile Banner ── */}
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
              <span className="flex items-center gap-1"><span className="material-symbols-outlined text-[15px] text-[#004ac6]">badge</span> Mã HS: <strong className="text-[#0f172a]">{studentCode}</strong></span>
              <span className="flex items-center gap-1"><span className="material-symbols-outlined text-[15px] text-[#004ac6]">school</span> Lớp: <strong className="text-[#0f172a]">{className}</strong></span>
              <span className="flex items-center gap-1"><span className="material-symbols-outlined text-[15px] text-[#004ac6]">date_range</span> <strong className="text-[#0f172a]">{semesterLabel}</strong></span>
            </div>
          </div>
        </div>

        {/* KPI row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-5 border-t border-[#f1f5f9]">
          {[
            { label: 'ĐTB Học kỳ',    value: loading ? '…' : avgGPA,    sub: '/ 10.0',    icon: 'grade',                     color: 'text-[#004ac6]' },
            { label: 'Xếp loại',      value: loading ? '…' : xl.label,  sub: 'Học lực',   icon: 'stars',                     color: 'text-[#15803d]' },
            { label: 'Thứ hạng lớp',  value: '03',                       sub: '/ 42 HS',   icon: 'leaderboard',               color: 'text-[#0f172a]' },
            { label: 'Hạnh kiểm',     value: 'Tốt',                      sub: '100% nề nếp', icon: 'sentiment_very_satisfied', color: 'text-[#15803d]' },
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

      {/* ── Biểu đồ Recharts ── */}
      {!loading && studentGrades.length > 0 && (
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
          {/* Header + tab */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#f1f5f9] flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-[#2563eb]" aria-hidden="true">bar_chart</span>
              <h2 className="text-headline-sm font-semibold text-[#0f172a]">Biểu đồ điểm học kỳ</h2>
            </div>
            <div className="flex items-center gap-1 bg-[#f1f5f9] rounded-lg p-0.5">
              {[
                { key: 'radar', icon: 'radar',     label: 'Phân bố' },
                { key: 'bar',   icon: 'bar_chart', label: 'So sánh' },
              ].map(t => (
                <button key={t.key} type="button" onClick={() => setChartTab(t.key)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors ${chartTab === t.key ? 'bg-white text-[#0f172a] shadow-sm' : 'text-[#64748b] hover:text-[#334155]'}`}
                  aria-pressed={chartTab === t.key}>
                  <span className="material-symbols-outlined text-[15px]">{t.icon}</span>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5">
            {chartTab === 'radar' ? (
              <>
                <p className="text-[12px] text-[#64748b] mb-3">Điểm trung bình từng môn — học kỳ hiện tại</p>
                <ResponsiveContainer width="100%" height={260}>
                  <RadarChart data={radarData} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
                    <PolarGrid stroke="#e2e8f0" />
                    <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: '#475569' }} />
                    <PolarRadiusAxis angle={90} domain={[0, 10]} tick={{ fontSize: 10, fill: '#94a3b8' }} tickCount={6} />
                    <Radar name="ĐTB" dataKey="ĐiểmTB" stroke="#2563eb" fill="#2563eb" fillOpacity={0.18}
                      dot={{ r: 3, fill: '#2563eb' }} />
                    <Tooltip content={<RadarTooltip />} />
                  </RadarChart>
                </ResponsiveContainer>
              </>
            ) : (
              <>
                <p className="text-[12px] text-[#64748b] mb-3">So sánh các đầu điểm theo môn học</p>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={barData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }} barSize={8}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 10]} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<BarTooltip />} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                    <Bar dataKey="Miệng"    fill="#7c3aed" radius={[3,3,0,0]} />
                    <Bar dataKey="15 phút"  fill="#2563eb" radius={[3,3,0,0]} />
                    <Bar dataKey="1 tiết"   fill="#0891b2" radius={[3,3,0,0]} />
                    <Bar dataKey="Cuối HK"  fill="#d97706" radius={[3,3,0,0]} />
                    <Bar dataKey="ĐTB"      fill="#16a34a" radius={[3,3,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Bảng điểm chi tiết ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f1f5f9] flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#004ac6]">table_chart</span>
            <h2 className="text-headline-sm font-semibold text-[#0f172a]">Bảng điểm chi tiết</h2>
          </div>
          {/* Dropdown học kỳ → đồng bộ SemesterContext */}
          <select value={selectedSemester} onChange={handleSemesterChange}
            className="border border-[#e2e8f0] rounded-lg px-3 py-1.5 text-body-sm text-[#0f172a] bg-white focus:outline-none focus:border-[#004ac6] transition">
            <option value={1}>Học kỳ 1</option>
            <option value={2}>Học kỳ 2</option>
          </select>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[...Array(6)].map((_, i) => <div key={i} className="h-10 bg-[#f1f5f9] rounded animate-pulse" />)}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-data-table" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#cbd5e1]" style={{ height: '40px' }}>
                  {['Môn học','Miệng','15 phút','1 tiết','Cuối HK','Điểm TB','Xếp loại','Phúc khảo'].map(h => (
                    <th key={h} className="px-4 py-2.5 text-left text-label-sm text-[#475569] font-medium uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {studentGrades.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-[#94a3b8]">Chưa có dữ liệu điểm học kỳ này.</td></tr>
                ) : studentGrades.map(g => {
                  const isComment = isCommentGrade(g);
                  const avg = isComment ? null : g.scores.average;
                  const xl2 = isComment
                    ? (String(g.gradeLetter).trim().toUpperCase() === 'Đ'
                      ? { label: 'Đ (Đạt)', cls: 'bg-[#f0fdf4] text-[#15803d] border border-[#86efac]' }
                      : { label: 'CĐ (Chưa đạt)', cls: 'bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]' })
                    : xepLoai(avg ?? 0);
                  const semLabel = selectedSemester === 1 ? 'HK1' : 'HK2';
                  return (
                    <tr key={g.subjectId} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors" style={{ height: '48px' }}>
                      <td className="px-4 py-2 font-medium text-[#0f172a] whitespace-nowrap">{g.subjectName}</td>
                      <td className="px-4 py-2 text-center text-[#475569]">{isComment ? '—' : (g.scores.oral.join(', ') || '—')}</td>
                      <td className="px-4 py-2 text-center text-[#475569]">{isComment ? '—' : (g.scores.test15min.join(', ') || '—')}</td>
                      <td className="px-4 py-2 text-center text-[#475569]">{isComment ? '—' : (g.scores.test45min.join(', ') || '—')}</td>
                      <td className="px-4 py-2 text-center text-[#475569]">{isComment ? '—' : (g.scores.final ?? '—')}</td>
                      <td className={`px-4 py-2 text-center font-semibold text-body-md whitespace-nowrap ${isComment ? '' : gradeBg(avg)} ${isComment ? 'text-[#64748b]' : gradeColor(avg)}`}>
                        {avg != null ? avg.toFixed(1) : '—'}
                      </td>
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm font-medium ${xl2.cls}`}>{xl2.label}</span>
                      </td>
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        <button type="button"
                          onClick={() => { setReviewModal({ subjectName: g.subjectName, currentScore: avg, semesterLabel: semLabel }); setReviewReason(''); }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#fff7ed] hover:bg-[#ffedd5] text-[#c2410c] border border-[#fdba74] text-label-sm font-medium transition-colors">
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

      {/* ── Modal phúc khảo ── */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(15,23,42,0.45)' }}
          role="dialog" aria-modal="true" aria-labelledby="review-modal-title">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 id="review-modal-title" className="text-headline-sm font-bold text-[#0f172a]">Yêu Cầu Phúc Khảo Điểm</h3>
                <p className="text-label-sm text-[#64748b] mt-0.5">Gửi đơn đến Giáo Viên Bộ Môn</p>
              </div>
              <button type="button" onClick={() => { setReviewModal(null); setReviewReason(''); }}
                className="p-1.5 rounded-lg hover:bg-[#f1f5f9] text-[#64748b] transition-colors" aria-label="Đóng">
                <span className="material-symbols-outlined text-[22px]">close</span>
              </button>
            </div>

            <div className="space-y-3 p-4 bg-[#f8fafc] rounded-xl border border-[#e2e8f0]">
              {[
                ['Môn học',         reviewModal.subjectName],
                ['Điểm hiện tại',   reviewModal.currentScore != null ? reviewModal.currentScore.toFixed(1) : '—'],
                ['Học kỳ',          reviewModal.semesterLabel],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between text-body-sm">
                  <span className="text-[#64748b]">{label}</span>
                  <span className="font-semibold text-[#0f172a]">{value}</span>
                </div>
              ))}
            </div>

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="review-reason" className="block text-label-sm font-semibold text-[#334155]">
                  Lý do phúc khảo <span className="text-[#dc2626]">*</span>
                </label>
                <textarea id="review-reason" required rows={4}
                  value={reviewReason} onChange={e => setReviewReason(e.target.value)}
                  placeholder="Mô tả lý do bạn cho rằng điểm cần xem xét lại..."
                  className="w-full border border-[#cbd5e1] rounded-lg p-3 text-body-sm text-[#0f172a] focus:border-[#004ac6] focus:outline-none focus:ring-2 focus:ring-[#004ac6]/20 resize-none" />
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => { setReviewModal(null); setReviewReason(''); }}
                  className="flex-1 px-4 py-2.5 rounded-lg border border-[#e2e8f0] text-[#475569] text-body-sm font-medium hover:bg-[#f8fafc] transition-colors">
                  Hủy
                </button>
                <button type="submit" disabled={reviewSubmitting || !reviewReason.trim()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-body-sm font-semibold shadow-xs transition-colors disabled:opacity-60">
                  {reviewSubmitting
                    ? <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                    : <span className="material-symbols-outlined text-[16px]">send</span>
                  }
                  {reviewSubmitting ? 'Đang gửi...' : 'Gửi Yêu Cầu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

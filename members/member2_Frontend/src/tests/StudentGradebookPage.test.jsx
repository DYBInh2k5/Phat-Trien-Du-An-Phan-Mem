/**
 * Hồi quy bảng điểm học sinh, tầng kiểm thử frontend.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 12/12/2026.
 */
import { describe, expect, it } from 'vitest';
import { selectStudentGrades } from '../pages/student/StudentGradebookPage.jsx';

describe('Bảng điểm theo học kỳ và năm học', () => {
  it('gộp bí danh trong cùng kỳ, giữ dòng thật để phúc khảo và không lấy năm khác', () => {
    const base = { school_year: '2024-2025', semester: 'HK1', status: 'APPROVED' };
    const data = [
      { ...base, id: 1, subject_name: 'ANH', score_oral: 0, score_oral_2: 7, average_score: 3.5 },
      { ...base, id: 2, subject_name: 'Tiếng Anh', semester: '1', average_score: 0 },
      { ...base, id: 3, subject_name: 'Tiếng Anh', school_year: '2025-2026', score_oral: 9, average_score: 9 },
      { ...base, id: 4, subject_name: 'Tin học', average_score: 0 },
      { ...base, id: 5, subject_name: 'Toán', semester: 'HK2', score_oral: 10 },
    ];
    const first = selectStudentGrades(data, 'HK1', '2024-2025');
    expect(first).toHaveLength(2);
    expect(first.find((row) => row.gradeId === 1)).toMatchObject({
      canReview: true, scores: { average: 3.5, oral: [0, 7] },
    });
    expect(first.find((row) => row.gradeId === 4)).toMatchObject({
      canReview: false, scores: { average: null },
    });
    expect(selectStudentGrades(data, 'HK1', '2025-2026').map((row) => row.gradeId)).toEqual([3]);
  });
});

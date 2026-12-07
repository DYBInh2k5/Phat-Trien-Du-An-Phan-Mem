/** Mức đánh giá theo TT22 (khớp CHECK của student_term_results). */
export const RESULT_LEVELS = Object.freeze({
  TOT: 'TOT',
  KHA: 'KHA',
  DAT: 'DAT',
  CHUA_DAT: 'CHUA_DAT',
});

export const RESULT_LABELS = Object.freeze({
  TOT: 'Tốt',
  KHA: 'Khá',
  DAT: 'Đạt',
  CHUA_DAT: 'Chưa đạt',
});

/** TT22 yêu cầu "ít nhất 6 môn"; trường ít môn hơn thì lấy toàn bộ số môn cho điểm. */
const MIN_SUBJECT_COUNT = 6;

/**
 * Kết quả học tập học kỳ/cả năm theo TT22 (chưa tính cứu xét / kiểm tra lại).
 * Thiếu điểm bất kỳ môn nào => null (chưa xếp loại).
 * @param {{ scoreAverages: (number | null)[], commentResults: ('DAT' | 'CHUA_DAT' | null)[] }} input
 * @returns {'TOT' | 'KHA' | 'DAT' | 'CHUA_DAT' | null}
 */
export function classifyAcademicResult({ scoreAverages, commentResults }) {
  if (
    scoreAverages.length === 0 ||
    scoreAverages.some((value) => value === null || value === undefined) ||
    commentResults.some((value) => value === null || value === undefined)
  ) {
    return null;
  }
  const need = Math.min(MIN_SUBJECT_COUNT, scoreAverages.length);
  const countAtLeast = (min) => scoreAverages.filter((value) => value >= min).length;
  const allAtLeast = (min) => scoreAverages.every((value) => value >= min);
  const failedComments = commentResults.filter((value) => value === 'CHUA_DAT').length;

  if (failedComments === 0 && allAtLeast(6.5) && countAtLeast(8.0) >= need) {
    return RESULT_LEVELS.TOT;
  }
  if (failedComments === 0 && allAtLeast(5.0) && countAtLeast(6.5) >= need) {
    return RESULT_LEVELS.KHA;
  }
  if (failedComments <= 1 && allAtLeast(3.5) && countAtLeast(5.0) >= need) {
    return RESULT_LEVELS.DAT;
  }
  return RESULT_LEVELS.CHUA_DAT;
}

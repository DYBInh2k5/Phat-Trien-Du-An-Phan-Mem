/** Tầng ngữ cảnh React. Tái sử dụng kỳ hiện hành và lựa chọn học kỳ giữa các màn hình.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * Nguồn kỳ học dùng chung của các cổng React. Nhóm HTQLLH / Codex, 13/12/2026.
 */
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient } from '../api/client.js';

const SemesterContext = createContext(null);

/**
 * Suy ra nhãn tạm theo lịch trong lúc API chưa trả dữ liệu.
 * @param {Date} [now] - Thời điểm dùng làm mặc định khi offline.
 * @returns {Object} Kỳ tạm sử dụng cho trạng thái khởi tạo.
 */
function calendarTerm(now = new Date()) {
  const month = now.getMonth() + 1;
  const start = now.getFullYear() - (month < 8 ? 1 : 0);
  const schoolYear = start + '-' + (start + 1);
  const semester = month >= 8 || month === 1 ? 'HK1' : 'HK2';
  return { schoolYear, semester, label: semester + ' · ' + schoolYear };
}

/**
 * Ưu tiên kỳ hiện hành từ DB và cho phép xem các kỳ lịch sử trong phiên.
 * @param {Object} props - Cây giao diện được cấp dữ liệu học kỳ.
 * @returns {JSX.Element} Provider kỳ học.
 */
export function SemesterProvider({ children }) {
  const [terms, setTerms] = useState([]);
  const [preferred, setPreferred] = useState(null);
  const [termError, setTermError] = useState('');
  const [fallback] = useState(calendarTerm);

  /**
   * Tải danh mục từ PostgreSQL và chọn lại kỳ hiện hành khi BGH vừa kích hoạt.
   * @param {boolean} [useCurrent=false] - Bỏ lựa chọn kỳ lịch sử trong phiên.
   * @param {AbortSignal} [signal] - Dừng yêu cầu khi layout bị tháo.
   * @returns {Promise<void>} Dữ liệu đã được đồng bộ vào context.
   */
  const reloadTerms = useCallback(async (useCurrent = false, signal) => {
    try {
      const { data } = await apiClient('/academic-terms', { signal });
      if (signal?.aborted) return;
      if (!Array.isArray(data)) throw new Error('Dữ liệu học kỳ không hợp lệ.');
      setTerms(data);
      if (useCurrent) setPreferred(null);
      setTermError('');
    } catch (error) {
      if (!signal?.aborted) setTermError(error.message);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    reloadTerms(false, controller.signal);
    return () => controller.abort();
  }, [reloadTerms]);

  const options = terms.length ? terms : [fallback];
  const current = terms.find((term) => term.id === preferred) ?? terms.find((term) => term.isCurrent) ?? options[0];

  /**
   * Chọn kỳ từ bộ chọn Header hoặc từ màn hình học vụ.
   * @param {number|Object} choice - Vị trí hoặc cặp năm học và học kỳ.
   * @returns {void}
   */
  function selectSemester(choice) {
    const term = typeof choice === 'number' ? options[choice] : options.find(
      (candidate) => candidate.semester === choice?.semester && candidate.schoolYear === choice?.schoolYear,
    );
    if (term) setPreferred(term.id ?? null);
  }

  return <SemesterContext.Provider value={{ ...current, options, selectSemester, reloadTerms, termError }}>
    {children}
  </SemesterContext.Provider>;
}

/**
 * Trả kỳ học dùng chung cho màn hình học vụ.
 * @returns {Object|null} Kỳ đã chọn hoặc null bên ngoài layout.
 */
export function useSemester() {
  return useContext(SemesterContext);
}

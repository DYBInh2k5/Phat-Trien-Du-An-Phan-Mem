/**
 * Tầng dữ liệu dùng chung cho học vụ. Đọc học kỳ do BGH kích hoạt khi thiếu bộ lọc.
 * Tác giả: Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
import { query } from '../config/db.js';

/**
 * Giữ lựa chọn lịch sử và chỉ bổ sung phần còn thiếu từ kỳ hiện hành.
 * @param {Object} input - Học kỳ và năm học do màn hình hoặc bản ghi cung cấp.
 * @param {Function} run - Hàm truy vấn trong giao dịch nếu có.
 * @returns {Promise<{semester:string, schoolYear:string}>} Cặp kỳ và năm đã xác định.
 * @throws {Error} Khi không có kỳ hiện hành hoặc truy vấn thất bại.
 */
export async function resolveAcademicTerm(input = {}, run = query) {
  const semester = String(input.semester ?? '').trim();
  const schoolYear = String(input.schoolYear ?? input.school_year ?? '').trim();
  if (semester && schoolYear) return { semester, schoolYear };

  // Đọc cả cặp trong một truy vấn, không lưu bộ nhớ đệm sau khi BGH đổi kỳ.
  const result = await run('SELECT semester, school_year FROM academic_terms WHERE is_current IS TRUE');
  const current = result.rows[0];
  if (!current) throw Object.assign(new Error('Chưa kích hoạt học kỳ hiện hành.'), { statusCode: 409 });
  return { semester: semester || current.semester, schoolYear: schoolYear || current.school_year };
}

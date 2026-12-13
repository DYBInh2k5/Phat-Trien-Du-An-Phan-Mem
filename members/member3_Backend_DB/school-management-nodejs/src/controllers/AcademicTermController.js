/**
 * API năm học và học kỳ tại tầng HTTP. Nhóm HTQLLH / Codex, 13/12/2026.
 */
import { Router } from 'express';
import { query, withTransaction } from '../config/db.js';

const fields = `id, school_year AS "schoolYear", semester, term_name AS label,
  start_date::text AS "startDate", end_date::text AS "endDate", is_current AS "isCurrent", status`;

/**
 * Kiểm tra dữ liệu học kỳ trước khi liên kết tham số SQL.
 * @param {Object} input - Tên, năm học, học kỳ và khoảng ngày.
 * @returns {Array<string>} Giá trị theo thứ tự tham số của truy vấn.
 * @throws {Error} Khi dữ liệu sai định dạng.
 */
function termValues({ schoolYear, semester, label, startDate, endDate } = {}) {
  const year = typeof schoolYear === 'string' && /^(\d{4})-(\d{4})$/.exec(schoolYear);
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!year || Number(year[2]) !== Number(year[1]) + 1 || !['HK1', 'HK2'].includes(semester) ||
      typeof label !== 'string' || !label.trim() || label.trim().length > 80 ||
      typeof startDate !== 'string' || typeof endDate !== 'string' ||
      !datePattern.test(startDate) || !datePattern.test(endDate) || startDate > endDate ||
      startDate.slice(0,4) < year[1] || endDate.slice(0,4) > year[2]) {
    throw Object.assign(new Error('Kiểm tra tên kỳ, năm học và khoảng ngày.'), { statusCode: 400 });
  }
  return [schoolYear, semester, label.trim(), startDate, endDate];
}

/**
 * Đăng ký API đọc kỳ và thao tác quản trị kỳ cho BGH.
 * @param {Object} deps - Xác thực và middleware dành cho BGH.
 * @returns {import('express').Router} Router học kỳ.
 */
export function createAcademicTermRouter({ authenticateToken, requireBGH }) {
  const router = Router();

  /**
   * Định dạng dữ liệu và chuyển các lỗi ràng buộc thành lỗi HTTP.
   * @param {Function} work - Thao tác dữ liệu.
   * @param {number} [status=200] - Mã phản hồi thành công.
   * @returns {import('express').RequestHandler} Hàm HTTP đã chuẩn hóa.
   */
  const handle = (work, status = 200) => async (req, res, next) => {
    try {
      if (req.params.id != null && (!/^[1-9]\d{0,9}$/.test(req.params.id) ||
          Number(req.params.id) > 2147483647)) return res.status(400).json({ message: 'Mã kỳ không hợp lệ.' });
      const data = await work(req);
      return data === null ? res.status(404).json({ message: 'Không tìm thấy học kỳ.' }) : res.status(status).json({ data });
    } catch (error) {
      if (error.code === '23505') return res.status(409).json({ message: 'Học kỳ đã tồn tại.' });
      if (['22007', '22008'].includes(error.code))
        return res.status(400).json({ message: 'Ngày bắt đầu hoặc kết thúc không hợp lệ.' });
      if (error.statusCode === 400) return res.status(400).json({ message: error.message });
      return next(error);
    }
  };

  router.get(['/academic-terms', '/terms'], authenticateToken, handle(async () =>
    (await query(`SELECT ${fields} FROM academic_terms ORDER BY start_date DESC, id DESC`)).rows));
  router.get('/terms/active', authenticateToken, handle(async () =>
    (await query(`SELECT ${fields} FROM academic_terms WHERE is_current IS TRUE`)).rows[0] ?? null));
  router.post('/academic-terms', authenticateToken, requireBGH, handle(async (req) =>
    (await query(`INSERT INTO academic_terms (school_year, semester, term_name, start_date, end_date, status)
      VALUES ($1,$2,$3,$4,$5,'UPCOMING') RETURNING ${fields}`, termValues(req.body))).rows[0], 201));
  router.put('/academic-terms/:id', authenticateToken, requireBGH, handle(async (req) =>
    (await query(`UPDATE academic_terms SET school_year=$1, semester=$2, term_name=$3, start_date=$4, end_date=$5
      WHERE id=$6 RETURNING ${fields}`, [...termValues(req.body), req.params.id])).rows[0] ?? null));
  router.put(['/terms/:id/activate', '/academic-terms/:id/activate'], authenticateToken, requireBGH,
    handle((req) => withTransaction(async (db) => {
      // Tuần tự hóa các lần kích hoạt để luôn có tối đa một kỳ hiện hành.
      await db.query('LOCK TABLE academic_terms IN SHARE ROW EXCLUSIVE MODE');
      const found = await db.query('SELECT id FROM academic_terms WHERE id=$1', [req.params.id]);
      if (!found.rowCount) return null;
      await db.query("UPDATE academic_terms SET is_current=FALSE, status='CLOSED' WHERE is_current IS TRUE AND id<>$1",
        [req.params.id]);
      return (await db.query(`UPDATE academic_terms SET is_current=TRUE, status='ACTIVE'
        WHERE id=$1 RETURNING ${fields}`, [req.params.id])).rows[0];
    })));
  return router;
}

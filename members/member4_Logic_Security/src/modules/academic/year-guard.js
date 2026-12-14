import { Errors } from '../../common/errors/app-error.js';

const BY = {
  classId: `SELECT sy.code, sy.status FROM classes c JOIN school_years sy ON sy.id = c.school_year_id
            WHERE c.id = $1`,
  semesterId: `SELECT sy.code, sy.status FROM semesters s JOIN school_years sy ON sy.id = s.school_year_id
               WHERE s.id = $1`,
  gradebookId: `SELECT sy.code, sy.status FROM gradebooks g JOIN school_years sy ON sy.id = g.school_year_id
                WHERE g.id = $1`,
  // Ngày (đơn nghỉ): thuộc một năm học đã đóng => khóa.
  date: `SELECT code, status FROM school_years
         WHERE $1::date BETWEEN start_date AND end_date AND deleted_at IS NULL
         ORDER BY status = 'CLOSED' DESC LIMIT 1`,
};

/**
 * Năm học đã CLOSED là dữ liệu lịch sử: mọi thao tác GHI vào dữ liệu của năm đó => 409.
 * (Trước đây chỉ danh mục lớp / học kỳ bị chặn; điểm danh, điểm, rèn luyện, đơn... vẫn sửa được.)
 * Truyền đúng MỘT khóa: { classId } | { semesterId } | { gradebookId } | { date }.
 */
export async function assertYearOpen(client, key) {
  const [[field, value]] = Object.entries(key);
  const { rows } = await client.query(BY[field], [value]);
  if (rows[0]?.status === 'CLOSED') {
    throw Errors.invalidState(`Năm học ${rows[0].code} đã đóng, chỉ xem được dữ liệu`);
  }
}

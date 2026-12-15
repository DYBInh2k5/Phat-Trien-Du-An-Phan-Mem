import { Errors } from '../../common/errors/app-error.js';

/**
 * items = [{ enrollmentId, field }] (field dùng để báo lỗi đúng dòng).
 * Mọi enrollmentId trong một lần ghi (điểm danh, nhập điểm) phải thuộc ĐÚNG lớp,
 * enrollment chưa bị xóa và hồ sơ học sinh chưa bị xóa mềm.
 * (FK (enrollment_id, class_id) chỉ chặn được lớp sai, không chặn được học sinh đã xóa.)
 */
export async function assertRosterMembers(client, classId, items) {
  const unique = [...new Set(items.map((item) => item.enrollmentId))];
  if (unique.length === 0) {
    return;
  }
  const { rows } = await client.query(
    `SELECT t.id
     FROM unnest($1::uuid[]) AS t(id)
     LEFT JOIN enrollments e ON e.id = t.id AND e.class_id = $2 AND e.deleted_at IS NULL
     LEFT JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL
     WHERE s.id IS NULL`,
    [unique, classId],
  );
  if (rows.length > 0) {
    const bad = new Set(rows.map((r) => r.id));
    throw Errors.validation(
      items
        .filter((item) => bad.has(item.enrollmentId))
        .map((item) => ({
          in: 'body',
          field: item.field,
          message: 'Học sinh không thuộc lớp này hoặc hồ sơ đã bị xóa',
        })),
    );
  }
}

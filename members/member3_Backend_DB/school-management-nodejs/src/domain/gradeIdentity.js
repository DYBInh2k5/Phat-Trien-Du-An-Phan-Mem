/**
 * Chuẩn hóa khóa học kỳ và tên môn của sổ điểm, tầng nghiệp vụ.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 12/12/2026.
 */

const subjectAliases = {
  'toan hoc': 'toan', math: 'toan', lit: 'ngu van', van: 'ngu van', eng: 'tieng anh',
  anh: 'tieng anh', phys: 'vat ly', ly: 'vat ly', chem: 'hoa hoc', hoa: 'hoa hoc',
  bio: 'sinh hoc', sinh: 'sinh hoc', hist: 'lich su', su: 'lich su',
  geo: 'dia ly', dia: 'dia ly', tin: 'tin hoc',
};

/**
 * Quy đổi mã học kỳ cũ về mã đang dùng.
 * @param {unknown} value - Học kỳ trong API hoặc dữ liệu cũ.
 * @returns {string|null} Mã HK1/HK2 hoặc null nếu không xác định.
 */
export function normalizeGradeSemester(value) {
  const key = String(value ?? '').trim().toUpperCase();
  if (key === '1' || key === 'HK1') return 'HK1';
  if (key === '2' || key === 'HK2') return 'HK2';
  return null;
}

/**
 * Chuẩn hóa khác biệt dấu, hoa thường và tên cũ của môn khi xét đủ điều kiện.
 * @param {unknown} value - Tên môn hiển thị.
 * @returns {string} Khóa so sánh.
 */
export function normalizeSubjectKey(value) {
  const key = String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '')
    .trim().toLowerCase().replace(/đ/g, 'd').replace(/\s+/g, ' ');
  return Object.hasOwn(subjectAliases, key) ? subjectAliases[key] : key;
}

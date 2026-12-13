/**
 * Client phúc khảo theo đợt tại tầng giao tiếp HTTP frontend.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 12/12/2026.
 */
import { apiClient } from './client.js';

export const scoreFields = {
  score_oral: 'Miệng lần 1',
  score_oral_2: 'Miệng lần 2',
  score_15m: '15 phút lần 1',
  score_15m_2: '15 phút lần 2',
  score_1hour: 'Kiểm tra 1 tiết',
  score_mid_term: 'Giữa kỳ',
  score_final_term: 'Cuối kỳ',
};

const subjectAliases = {
  'toan hoc': 'toan', math: 'toan', lit: 'ngu van', van: 'ngu van', eng: 'tieng anh',
  anh: 'tieng anh', phys: 'vat ly', ly: 'vat ly', chem: 'hoa hoc', hoa: 'hoa hoc',
  bio: 'sinh hoc', sinh: 'sinh hoc', hist: 'lich su', su: 'lich su',
  geo: 'dia ly', dia: 'dia ly', tin: 'tin hoc',
};

/**
 * Quy đổi cách viết tên môn và mã cũ thành một khóa so sánh.
 * @param {unknown} value - Mã hoặc tên môn từ bảng điểm.
 * @returns {string} Khóa dùng cho lọc môn và đợt phúc khảo.
 */
export function reviewSubjectKey(value) {
  const key = String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '')
    .trim().toLowerCase().replace(/đ/g, 'd').replace(/\s+/g, ' ');
  return Object.hasOwn(subjectAliases, key) ? subjectAliases[key] : key;
}

/**
 * Gọi API phúc khảo bằng phiên hiện tại.
 * @param {string} path - Đường dẫn bên trong module.
 * @param {Object} [options] - Phương thức và dữ liệu gửi.
 * @returns {Promise<Object|Array>} Dữ liệu từ backend.
 * @throws {Error} Khi backend từ chối thao tác.
 */
export async function gradeReviewApi(path, options) {
  try {
    const result = await apiClient(`/gradebook/reviews${path}`, options);
    if (result?.success !== true) throw new Error('Backend chưa trả về dữ liệu phúc khảo hợp lệ.');
    return result.data;
  } catch (error) {
    if (error.status === 404 && /\/gradebook\/reviews/.test(error.message)) {
      throw new Error('Backend đang kết nối chưa có chức năng phúc khảo. Kiểm tra địa chỉ API và phiên bản backend.');
    }
    throw error;
  }
}

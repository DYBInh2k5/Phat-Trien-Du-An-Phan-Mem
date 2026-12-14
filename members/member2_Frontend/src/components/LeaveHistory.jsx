/** Tầng giao diện React. Hiển thị lịch sử đơn nghỉ, cảnh báo chuyên cần và đọc ảnh minh chứng.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * Trình bày đơn nghỉ và cảnh báo chuyên cần từ API được phân quyền.
 * Giao diện React, Nhóm HTQLLH / Codex, 13/12/2026.
 */
import { useEffect, useState } from 'react';
import { apiClient } from '../api/client.js';

/**
 * Đọc ảnh minh chứng để gửi kèm đơn trong một yêu cầu.
 * @param {File|null} file - Ảnh được phụ huynh chọn.
 * @returns {Promise<string|null>} URL dữ liệu của ảnh đã chọn.
 */
export async function readLeaveImage(file) {
  if (!file) return null;
  if (file.size > 1024 * 1024 || !['image/png','image/jpeg','image/webp'].includes(file.type))
    throw new Error('Chọn ảnh PNG, JPEG hoặc WebP tối đa 1 MB.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Không đọc được ảnh minh chứng.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Hiển thị danh sách đơn theo mã học sinh đã được xác minh tại API.
 * @param {Object} props - Mã học sinh và số lần làm mới.
 * @returns {JSX.Element} Lịch sử đơn nghỉ.
 */
export function LeaveHistory({ studentCode, refresh = 0 }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setItems([]);
    setError('');
    if (studentCode) apiClient('/leave-requests?' + new URLSearchParams({ studentCode }), { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setItems(data); })
      .catch(() => { if (!controller.signal.aborted) setError('Không tải được lịch sử đơn nghỉ.'); });
    return () => controller.abort();
  }, [studentCode, refresh]);
  const status = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối' };
  return <section className="space-y-2 border-t pt-3">
    <h3 className="font-semibold">Lịch sử đơn nghỉ</h3>
    {error ? <p role="alert">{error}</p> : !items.length ? <p>Chưa có đơn nghỉ.</p> : <ul className="space-y-2">
      {items.map((item) => <li key={item.id} className="rounded border p-3">
        <p>{item.from_date} – {item.to_date} · {status[item.status] ?? item.status}</p>
        <p>{item.reason}</p>
        {item.review_note && <p>Ghi chú duyệt · {item.review_note}</p>}
        {item.attachment_url?.startsWith('data:image/') && <img src={item.attachment_url} alt="Ảnh minh chứng"
          loading="lazy" className="mt-2 max-h-32 rounded" />}
      </li>)}
    </ul>}
  </section>;
}

/**
 * Hiển thị cảnh báo vượt 45 buổi theo phạm vi lớp hoặc học sinh.
 * @param {Object} props - Mã học sinh, năm học và tín hiệu tải lại sau khi lưu điểm danh.
 * @returns {JSX.Element|null} Cảnh báo khi có dữ liệu vượt ngưỡng.
 */
export function AttendanceWarnings({ studentCode, schoolYear, refresh }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (studentCode) params.set('studentCode', studentCode);
    if (schoolYear) params.set('schoolYear', schoolYear);
    setItems([]);
    apiClient('/attendance/warnings?' + params, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted && Array.isArray(data)) setItems(data); })
      .catch(() => {});
    return () => controller.abort();
  }, [studentCode, schoolYear, refresh]);
  return items.length ? <section className="rounded border border-amber-300 bg-amber-50 p-3">
    <h3 className="font-semibold">Cảnh báo cấm thi · Nghỉ quá 45 buổi trong năm học</h3>
    <ul>{items.map((item) => <li key={item.studentCode}>{item.studentName} · {item.absentSessions} buổi</li>)}</ul>
  </section> : null;
}

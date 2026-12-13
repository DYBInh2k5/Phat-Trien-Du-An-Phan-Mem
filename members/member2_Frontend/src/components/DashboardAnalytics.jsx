/** Tầng giao diện React. Tải thống kê theo kỳ và chuyển kết quả cho khối hiển thị dùng chung.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * Biểu đồ thống kê theo quyền của tài khoản. React, Nhóm HTQLLH / Codex, 13/12/2026.
 */
import { useEffect, useState } from 'react';
import DashboardAnalyticsPanel from './DashboardAnalyticsPanel.jsx';
import { apiClient } from '../api/client.js';
import { useSemester } from '../context/SemesterContext.jsx';

/**
 * Tải và hiển thị thống kê, thông báo và hoạt động của học kỳ đang xem.
 * @param {Object} [props] - Tùy chọn hiển thị thống kê.
 * @param {boolean} [props.showFees=false] - Bật biểu đồ học phí ở Dashboard BGH.
 * @returns {JSX.Element} Khu vực thống kê trong dashboard.
 */
export default function DashboardAnalytics({ showFees = false }) {
  const { semester, schoolYear, id } = useSemester() ?? {};
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // Kỳ tạm lúc mở layout không được gửi thay cho kỳ hiện hành trên máy chủ.
  useEffect(() => {
    const controller = new AbortController();
    const params = id ? '?' + new URLSearchParams({ semester, schoolYear }) : '';
    setData(null);
    setError('');
    apiClient('/dashboard/analytics' + params, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setData(result.data); })
      .catch(() => { if (!controller.signal.aborted) setError('Không tải được dữ liệu thống kê.'); });
    return () => controller.abort();
  }, [id, semester, schoolYear]);

  return <DashboardAnalyticsPanel data={data} error={error} showFees={showFees} />;
}

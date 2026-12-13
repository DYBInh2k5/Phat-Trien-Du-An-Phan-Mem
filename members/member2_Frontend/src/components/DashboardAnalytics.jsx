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
 * Chia sẻ một lần tải thống kê cho các biểu đồ cùng kỳ trên trang BGH.
 * @returns {Object} Dữ liệu và thông báo lỗi cho các khối thống kê.
 */
export function useDashboardAnalytics() {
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

  return { data, error };
}

/**
 * Hiển thị thống kê của giáo viên.
 * @param {Object} props - Cấu hình hiển thị học phí.
 * @returns {JSX.Element} Khu vực thống kê.
 */
export default function DashboardAnalytics({ showFees = false }) {
  const { data, error } = useDashboardAnalytics();
  return <DashboardAnalyticsPanel data={data} error={error} showFees={showFees} />;
}

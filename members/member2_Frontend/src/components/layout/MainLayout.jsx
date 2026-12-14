/** Tầng bố cục React. Ghép thanh điều hướng, thanh tiêu đề và nội dung theo vai trò.
 * Tác giả cập nhật: Nhóm HTQLLH / Codex, 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/components/layout/MainLayout.jsx
 * Vai trò: Khung Bố Cục Giao Diện Chính (Master Application Shell)
 * Kiến trúc: Single Page Application (SPA) - React Router DOM Outlet
 * Mô tả:
 *   - Định hình khung hiển thị chung cho toàn bộ các trang chức năng nội bộ.
 *   - Tích hợp thanh điều hướng bên trái (Sidebar) và thanh tiêu đề (Header).
 *   - Sử dụng thẻ <Outlet /> để nạp các trang con động mà không làm tải lại trình duyệt.
 *   - Quản lý trạng thái thu gọn/mở rộng Sidebar bền vững thông qua localStorage.
 * ==============================================================================
 */

import { useState, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Header from './Header.jsx';
import ChatbotWidget from '../shared/ChatbotWidget.jsx';
import { ROUTES } from '../../constants/routes.js';
import { SemesterProvider } from '../../context/SemesterContext.jsx';

/**
 * Bảng tra cứu ánh xạ đường dẫn URL (Route Path) sang Tiêu đề trang tiếng Việt.
 * Tiêu đề này sẽ được truyền vào Component Header để hiển thị trên thanh trên cùng.
 */
const PAGE_TITLES = {
  [ROUTES.GV_DASHBOARD]:         'Tổng quan Giáo viên',
  [ROUTES.GVCN_DASHBOARD]:       'Tổng quan Chủ Nhiệm',
  [ROUTES.BGH_DASHBOARD]:        'Tổng quan Ban Giám Hiệu',
  [ROUTES.STUDENTS]:             'Danh sách học sinh',
  [ROUTES.GRADEBOOK]:            'Sổ điểm điện tử',
  [ROUTES.ATTENDANCE]:           'Điểm danh chuyên cần',
  [ROUTES.BGH_ATTENDANCE]:       'Giám sát chuyên cần toàn trường',
  [ROUTES.SCHEDULE]:             'Thời khóa biểu',
  [ROUTES.BGH_SCHEDULE_ADMIN]:   'Xếp thời khóa biểu',
  [ROUTES.PARENT_COMMUNICATION]: 'Sổ liên lạc & Duyệt đơn phép',
  [ROUTES.BGH_REPORTS]:          'Trung tâm báo cáo thống kê',
  [ROUTES.BGH_SETTINGS]:         'Cài đặt hệ thống & Phân quyền',
  // Cập nhật 12/12/2026: tiêu đề trang quản lý PH.
  [ROUTES.BGH_PARENTS]:          'Quản lý phụ huynh',
  [ROUTES.BGH_TUITION]:          'Quản lý học phí',
  [ROUTES.BGH_AUDIT_LOGS]:       'Nhật ký Kiểm toán',
  [ROUTES.NOTIFICATIONS]:        'Thông báo nhà trường',
  [ROUTES.STUDENT_GRADEBOOK]:    'Bảng điểm & GPA',
  [ROUTES.STUDENT_ATTENDANCE]:   'Chuyên cần học tập',
  [ROUTES.STUDENT_SCHEDULE]:     'Thời khóa biểu',
  [ROUTES.STUDENT_EXAMS]:        'Lịch kiểm tra & Thi',
  [ROUTES.PARENT_DASHBOARD]:     'Cổng Phụ Huynh',
};

/**
 * Component MainLayout - Vỏ bọc bố cục chính của ứng dụng
 * @component
 * @returns {JSX.Element} Khung giao diện Application Shell bao gồm Sidebar, Header và Outlet
 */
export default function MainLayout() {
  // Lấy đối tượng vị trí URL hiện tại từ React Router để nhận diện trang đang mở
  const location = useLocation();

  /**
   * Trạng thái thu gọn/mở rộng thanh Sidebar.
   * Khởi tạo giá trị ban đầu từ localStorage để ghi nhớ sở thích hiển thị của người dùng sau khi refresh.
   */
  const [isCollapsed, setIsCollapsed] = useState(() => {
    return localStorage.getItem('sidebar_collapsed') === 'true';
  });
  const [mobileMenuLocation, setMobileMenuLocation] = useState(null);
  const mobileMenuOpen = mobileMenuLocation === location.key;
  const navigationButton = useRef(null);
  const navigationPanel = useRef(null);

  /**
   * Hiệu ứng phụ: Đồng bộ trạng thái thu gọn Sidebar vào localStorage mỗi khi giá trị thay đổi.
   */
  useEffect(() => {
    localStorage.setItem('sidebar_collapsed', String(isCollapsed));
  }, [isCollapsed]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    // Menu nổi chỉ xuất hiện trên màn hình hẹp. Khi mở, đưa tiêu điểm đến liên kết đầu tiên.
    navigationPanel.current?.querySelector('a')?.focus();
    const desktop = window.matchMedia('(min-width: 640px)');

    /**
     * Đóng menu nổi khi người dùng chuyển sang bố cục có thanh điều hướng cố định.
     * @param {MediaQueryListEvent} event - Trạng thái mới của điểm ngắt giao diện.
     * @returns {void}
     */
    function handleResize(event) {
      if (event.matches) setMobileMenuLocation(null);
    }

    desktop.addEventListener('change', handleResize);
    return () => desktop.removeEventListener('change', handleResize);
  }, [mobileMenuOpen]);

  /**
   * Đóng menu nổi và đưa tiêu điểm về nút đã mở menu.
   * @returns {void}
   */
  function closeMobileMenu() {
    setMobileMenuLocation(null);
    navigationButton.current?.focus();
  }

  // Xác định tiêu đề hiển thị trên Header tương ứng với URL hiện hành (mặc định 'HTQLLH')
  const pageTitle = PAGE_TITLES[location.pathname] ?? 'HTQLLH';

  return (
    <SemesterProvider>
      <div className="flex h-screen bg-[#f8fafc] overflow-hidden">
        {mobileMenuOpen && (
          <div aria-hidden="true" onClick={closeMobileMenu} className="fixed inset-0 z-40 bg-slate-950/45 print:hidden sm:hidden" />
        )}
        <div
          id="app-navigation"
          ref={navigationPanel}
          className={mobileMenuOpen ? 'fixed inset-y-0 left-0 z-50 sm:contents' : 'hidden sm:contents'}
          onKeyDown={(event) => {
            if (mobileMenuOpen && event.key === 'Escape') closeMobileMenu();
          }}
          onClick={(event) => {
            if (mobileMenuOpen && event.target.closest('a')) closeMobileMenu();
          }}
          onBlur={(event) => {
            if (mobileMenuOpen && !event.currentTarget.contains(event.relatedTarget)) setMobileMenuLocation(null);
          }}
        >
          <Sidebar
            isCollapsed={!mobileMenuOpen && isCollapsed}
            onToggle={mobileMenuOpen ? closeMobileMenu : () => setIsCollapsed(c => !c)}
          />
        </div>
        <div className="flex min-w-0 flex-col flex-1 overflow-hidden">
          <Header title={pageTitle} navigationButton={navigationButton} mobileMenuOpen={mobileMenuOpen}
            onOpenNavigation={() => setMobileMenuLocation(location.key)} />
          <main className="flex-1 overflow-auto p-gutter sm:p-gutter-lg bg-[#f8fafc]" style={{ paddingBottom: '5rem' }}>
            <Outlet />
          </main>
        </div>
        {/* Bong bóng Chatbot Trợ lý Học đường AI (PBI-73) hiển thị cho tất cả 5 vai trò */}
        <ChatbotWidget />
      </div>
    </SemesterProvider>
  );
}

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/schedule/ExamManagementPage.jsx
 * Vai trò: Trang Quản Lý Lịch Kiểm Tra & Thi dành cho BGH / GVCN / GV (PBI-83)
 * Kiến trúc: React Layout Page — bao bọc ExamManagementTab
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * ==============================================================================
 */

import ExamManagementTab from '../../components/ExamManagementTab.jsx';

/**
 * Trang quản lý lịch kiểm tra và thi đồng bộ với StudentExamsPage (HS/PH).
 */
export default function ExamManagementPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-headline-md font-semibold text-[#0f172a]">Quản lý Lịch kiểm tra &amp; Thi</h1>
        <p className="text-body-sm text-[#64748b] mt-0.5">
          Tạo và cập nhật lịch kiểm tra, thi giữa kỳ/cuối kỳ — tự động hiển thị trên cổng Học sinh &amp; Phụ huynh
        </p>
      </div>
      <ExamManagementTab />
    </div>
  );
}

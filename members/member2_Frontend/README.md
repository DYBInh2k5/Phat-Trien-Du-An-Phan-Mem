# THÔNG TIN THÀNH VIÊN 2: FRONTEND LEAD DEVELOPER & SYSTEM INTEGRATION SPECIALIST

```
================================================================================
DỰ ÁN: HỆ THỐNG QUẢN LÝ LỚP HỌC THPT HSU (HTQLLH / SCHOOL MANAGEMENT SYSTEM)
THÀNH VIÊN: VÕ HOÀNG SƠN
VAI TRÒ: FRONTEND DEVELOPER (DEV FRONTEND)
TÀI KHOẢN JIRA CLOUD: Sonvohoang
BẢNG TRELLO KANBAN: https://trello.com/b/gkdRNT57/htqllh-h%E1%BB%87-th%E1%BB%91ng-qu%E1%BA%A3n-l%C3%BD-l%E1%BB%9Bp-h%E1%BB%8Dc-h%E1%BB%8Dc-v%E1%BB%A5-edumanage-pro
FRONTEND PRODUCTION (VERCEL): https://htqllh-frontend.vercel.app
MÔN HỌC: SW320DV01 — PHÁT TRIỂN DỰ ÁN PHẦN MỀM (ĐẠI HỌC HOA SEN)
VỊ TRÍ TÀI LIỆU: members/member2_Frontend/README.md
NGÀY CẬP NHẬT: 17/11/2026 (TUẦN 10 / 15 TUẦN HỌC KỲ 2631 - VIETQR MODAL & PDF RECEIPT EXPORT HOÀN TẤT)
================================================================================
```

---

## 1. BẢNG PHÂN CÔNG MODULE VÀ NHIỆM VỤ CỤ THỂ TRÊN JIRA CLOUD

> **Ghi chú chuẩn hóa theo góp ý của Giảng viên hướng dẫn**:  
> Thẻ Jira chỉ quản lý các **Module lớn (Epics)** và **Module con (Tasks/Stories)** cấu thành phần mềm, không đưa các thẻ chuyên đề, báo cáo tuần hay hồ sơ cá nhân lên bảng Kanban.

| Mã Module Lớn | Mã Thẻ Jira | Tên Module Nhỏ / Nhiệm Vụ Phụ Trách | Use Case | Story Points | Trạng Thái | Liên Kết Mã Nguồn / Giao Diện |
| :---: | :---: | :--- | :---: | :---: | :---: | :--- |
| **EPIC-01** | **KAN-01** | **Giao Diện Đăng Nhập 5 Vai Trò & AuthContext**: Quản lý phiên, giải mã token | Cả 5 Roles | 3 SP | **DONE** | [LoginPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/auth/LoginPage.jsx) |
| **EPIC-01** | **KAN-02** | **Tính Năng 1-Click Demo Login 5 Roles**: Chuyển đổi tài khoản nhanh chấm thi | Cả 5 Roles | 2 SP | **DONE** | [LoginPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/auth/LoginPage.jsx) |
| **EPIC-01** | **KAN-03** | **Tuyến Đường Bảo Vệ ProtectedRoute**: Chặn truy cập trái quyền theo vai trò | Toàn hệ thống | 1 SP | **DONE** | [ProtectedRoute.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/components/common/ProtectedRoute.jsx) |
| **EPIC-01** | **KAN-04** | **Trang Cấu Hình Quản Trị Hệ Thống**: Giao diện quản lý khóa tài khoản, reset pass | `UC-ADM-02` | 2 SP | **DONE** | [SystemSettingsPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/settings/SystemSettingsPage.jsx) |
| **EPIC-02** | **KAN-06** | **Giao Diện Danh Sách Học Sinh & Hồ Sơ Phân Trang**: Lọc theo lớp, tìm kiếm | `UC-ADM-03`<br>`UC-GVCN-03` | 2 SP | **DONE** | [StudentListPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/students/StudentListPage.jsx) |
| **EPIC-03** | **KAN-08** | **Giao Diện Ma Trận Thời Khóa Biểu Tuần**: Hiển thị lưới TKB Thứ 2 - Thứ 7 | `UC-GVCN-02`<br>`UC-GVBM-02` | 1 SP | **DONE** | [TimetablePage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/timetable/TimetablePage.jsx) |
| **EPIC-04** | **KAN-11** | **Giao Diện Điểm Danh Tương Tác GVCN**: Trạng thái Có mặt / Có phép / Không phép | `UC-GVCN-04` | 2 SP | **DONE** | [AttendancePage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/attendance/AttendancePage.jsx) |
| **EPIC-04** | **KAN-12** | **Chế Độ Điểm Danh Theo Tiết GVBM**: Giao diện chọn tiết, ghi nhận vắng | `UC-GVBM-03` | 1 SP | **DONE** | [AttendancePage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/attendance/AttendancePage.jsx) |
| **EPIC-04** | **KAN-13** | **Màn Hình Giám Sát Chuyên Cần BGH**: Tỷ lệ chuyên cần toàn trường, cảnh báo đỏ | `UC-ADM-04` | 1 SP | **DONE** | [BGHAttendanceMonitor.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/bgh/BGHAttendanceMonitor.jsx) |
| **EPIC-04** | **KAN-14** | **Modal Phê Duyệt Đơn Nghỉ Học**: Xem lý do, duyệt `APPROVED`/từ chối `REJECTED` | `UC-GVCN-05` | 1 SP | **DONE** | [AttendancePage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/attendance/AttendancePage.jsx) |
| **EPIC-05** | **KAN-15** | **Lưới Nhập Điểm Spreadsheet Tương Tác**: Nhập điểm nhanh bàn phím Enter/Tab | `UC-GVBM-04` | 2 SP | **DONE** | [GradebookPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/gv/GradebookPage.jsx) |
| **EPIC-05** | **KAN-17** | **Badge Hiển Thị Xếp Loại Học Lực TT22**: Huy hiệu Tốt, Khá, Đạt, Chưa đạt | `UC-GVCN-08` | 1 SP | **DONE** | [GradebookPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/gv/GradebookPage.jsx) |
| **EPIC-05** | **KAN-19** | **Bảng Điểm Cá Nhân Học Sinh**: Xem điểm các môn, ĐTBmhk, GPA hệ 4 | `UC-STU-02` | 1 SP | **DONE** | [StudentGradebookPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/student/StudentGradebookPage.jsx) |
| **EPIC-08** | **KAN-25** | **Giao Diện Cổng Phụ Huynh Parent Portal**: Thẻ tổng quan điểm số, chuyên cần | `UC-PAR-01` | 1 SP | **DONE** | [ParentPortalPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/communication/ParentPortalPage.jsx) |
| **EPIC-08** | **KAN-26** | **Form Nộp Đơn Xin Nghỉ Học Trực Tuyến**: Chọn ngày, nhập lý do, theo dõi duyệt | `UC-PAR-02` | 1 SP | **DONE** | [LeaveRequestModal.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/communication/ParentPortalPage.jsx) |
| **EPIC-08** | **KAN-27** | **Hộp Thoại Nhắn Tin GVCN - Phụ Huynh**: Kênh trao đổi 2 chiều phản hồi học tập | `UC-PAR-03` | 1 SP | **DONE** | [ParentPortalPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/communication/ParentPortalPage.jsx) |
| **TỔNG** | — | **5 Module Lớn (Module 1, 2, 3, 4, 5, 8)** | **Toàn bộ giao diện SPA** | **23 SP** | **DONE** | **Tỷ lệ đóng góp: ~21% toàn hệ thống** |

### Hệ Thống Thiết Kế UI/UX & Wireframes Đồng Thời Phụ Trách:
- **Design System & TailwindCSS Styling**: [index.css](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/index.css)
- **Bộ 8 Wireframes chuẩn giao diện học đường**: [Thư mục Images/](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/Images/)
- **Kiến trúc SPA Component React 18**: Layout Sidebar, Navbar, Toast Notifications, Responsive Mobile-Desktop.

---

## 2. TIẾN ĐỘ & PHÂN ĐỊNH CHI TIẾT THEO CỘT MỐC THỜI GIAN

### 2.1 Phần Việc Đã Hoàn Thành (Tuần 1 -> Tuần 6)
- **Thiết kế hệ thống giao diện & Design System**:
  + Xây dựng bộ quy chuẩn giao diện học đường trên React 18, Vite và TailwindCSS.
  + Thiết kế trọn bộ 8 Wireframes chuẩn UX/UI bao quát toàn bộ 5 nhóm tác nhân học đường và lưu trữ hình ảnh chất lượng cao tại thư mục `Images/`.
  + Hoàn thành Báo cáo nghiên cứu Chuyên đề 1 định dạng Word tại [CHUYENDE/Chuyên Đề 1 UXUI.docx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/CHUYENDE/Chuy%C3%AAn%20%C4%90%E1%BB%81%201%20UXUI.docx) (thẻ `KAN-88`).
- **Phát triển các trang màn hình phân hệ cốt lõi**:
  + **Ban Giám Hiệu**: [BGHDashboardPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/bgh/BGHDashboardPage.jsx), [BGHAttendanceMonitorPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/bgh/BGHAttendanceMonitorPage.jsx).
  + **Giáo Viên Chủ Nhiệm**: [GVCNDashboardPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/gv/GVCNDashboardPage.jsx) (quản lý 45 học sinh lớp 10A1, duyệt đơn nghỉ học).
  + **Giáo Viên Bộ Môn**: [GradebookPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/gv/GradebookPage.jsx) (Lưới bảng điểm Spreadsheet cố định cột mã và tên, tự tính ĐTBmhk theo thời gian thực), [AttendancePage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/gv/AttendancePage.jsx).
  + **Phụ Huynh**: [ParentPortalPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/communication/ParentPortalPage.jsx) (Sổ liên lạc điện tử, nộp đơn xin nghỉ học, tra cứu điểm).

### 2.2 Phần Việc Đang Thực Hiện (Tuần 7 - Thời Điểm Hiện Tại: 27/10/2026)
- **Tối ưu hóa màn hình Đăng nhập [LoginPage.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/auth/LoginPage.jsx) (Thẻ Jira [KAN-7](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-7))**:
  + 5 Tab trực quan tương ứng 5 vai trò.
  + Tính năng **1-Click Demo Login** giúp hội đồng và giảng viên truy cập trực tiếp mọi phân hệ trong 1 giây mà không cần nhớ mật khẩu.
  + Hoàn thiện bộ bảo vệ tuyến đường [ProtectedRoute.jsx](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/components/common/ProtectedRoute.jsx) chặn người dùng chưa xác thực hoặc không đủ quyền hạn.

### 2.3 Phần Việc Sắp Thực Hiện (Tuần 8 -> Tuần 15)
- **Tuần 8**: Phát triển giao diện Bảng điều khiển Giám sát Nhật ký Kiểm toán Audit Log cho Ban Giám Hiệu xem lịch sử sửa điểm của giáo viên.
- **Tuần 11**: Tối ưu hóa hiệu năng tải trang, bổ sung Loading Skeletons, hiệu ứng chuyển trang mượt mà và kiểm thử độ phản hồi trên nhiều độ phân giải màn hình.
- **Tuần 15**: Hoàn thiện bộ tài liệu hướng dẫn giao diện người dùng và chuẩn bị kịch bản trình chiếu Live Demo trong buổi bảo vệ đồ án.

---

## 3. DANH MỤC TỆP MÃ NGUỒN PHỤ TRÁCH CHÍNH

| Thư mục / Tệp mã nguồn | Vai Trò & Chức Năng Cụ Thể |
| :--- | :--- |
| `src/pages/auth/LoginPage.jsx` | Màn hình đăng nhập đa vai trò và nút đăng nhập nhanh 1-Click Login |
| `src/components/common/ProtectedRoute.jsx` | Bộ lọc kiểm tra quyền hạn RBAC và điều hướng bảo vệ URL Client |
| `src/pages/bgh/` | Bộ màn hình quản trị toàn trường cho Ban Giám Hiệu |
| `src/pages/gv/GradebookPage.jsx` | Bảng nhập điểm tương tác Spreadsheet thời gian thực cho GVBM |
| `src/pages/gv/AttendancePage.jsx` | Giao diện điểm danh chuyên cần theo ngày và theo tiết học |
| `src/pages/gv/GVCNDashboardPage.jsx` | Bảng điều khiển quản lý lớp chủ nhiệm và duyệt đơn nghỉ học |
| `src/pages/communication/ParentPortalPage.jsx` | Cổng thông tin sổ liên lạc điện tử dành cho phụ huynh |
| `CHUYENDE/Chuyên Đề 1 UXUI.docx` | Báo cáo nghiên cứu Chuyên đề 1 định dạng Microsoft Word |


---

## Cập Nhật Tính Năng Frontend (28/11/2026)

### 1. Danh sách Học sinh (`src/pages/students/StudentListPage.jsx` & `src/utils/exportEngine.js`)
- **CRUD Modal**: `StudentFormModal` (thêm/sửa, validate client-side, disable Mã HS khi sửa) và `DeleteConfirmModal` (xác nhận 2 bước, xử lý lỗi FK 409).
- **Xuất / Import Excel**: `exportStudentsToExcel()`, `downloadStudentImportTemplate()` (2 sheet `HuongDan` + `DuLieuMau`), `parseStudentImportFile()` (chuẩn hóa tên cột tiếng Việt NFD/NFC, đánh dấu dòng lỗi).
- **Phân trang Server-side**: Debounce 400ms, component `Pagination`, reset `page=1` khi đổi filter, sửa lỗi detect GVCN chỉ chạy khi mount (`total <= 45`).

### 2. Layout Enterprise & Dashboard BGH
- **`Sidebar.jsx`**: Nền gradient Navy HSU (`#0a2d6e → #0d3580`), logo trắng, collapse/expand từng nhóm menu, active accent `#60a5fa`, sóng SVG 2 lớp ở chân trang.
- **`Header.jsx` & `SemesterContext.jsx`**: `GlobalSearch` (debounce 300ms), `BellDropdown` (polling 30s dùng chung 1 nguồn `fetchNotifications()`), `SemesterSelector` (`SemesterProvider` bọc `MainLayout`), `UserMenu`.
- **`BGHDashboardPage.jsx`**: Hero Banner (`/hsu-campus-bg.jpg`), 4 Sparkline KPI cards, Area Chart xu hướng chuyên cần 5 tuần & Grouped Bar Chart học lực dùng `recharts ^3.11.2` (tách chunk `vendor-charts`).

### 3. Trang & Chức năng mới
- **`AuditLogsPage.jsx` (`/bgh/audit-logs`)**: Bộ lọc action/username/entity/ngày, xem `previousValue → newValue`, xuất Excel (chỉ BGH).
- **`ProfilePage.jsx` (`/profile`) & `ErrorBoundary.jsx`**: Xem/chỉnh sửa hồ sơ cá nhân qua `PUT /api/auth/profile` + `AuthContext.updateUser()`, bọc `ErrorBoundary` toàn app trong `App.jsx`.
- **`NotificationsPage.jsx`**: Nút *Đánh dấu tất cả đã đọc* (optimistic update) & `BroadcastModal` cho BGH (4 chế độ: Toàn trường / Vai trò / Khối / Lớp).
- **`AttendancePage.jsx` (UAT-06)**: Dropdown chọn **Tiết học** (`0 = Đầu giờ GVCN`, `1..10 = Tiết GVBM`), tự điền môn từ TKB và ô `LateMinutesInput` khi chọn *Đi trễ*.

---

## Cập Nhật Tính Năng & Đồng Bộ Frontend (12/12/2026)

- **`BGHTuitionPage.jsx` (PBI-68 & G13)**: Tích hợp 2 tab (`Học phí` + `Chờ duyệt` đối soát VietQR), bộ lọc nâng cao (tìm mã/tên HS, lớp, trạng thái, khoản thu), modal CRUD & Import Excel (`{ tuitions: rows }`). Chuẩn hóa thống nhất logic thanh toán qua `getTuitionAmounts()` và `isTuitionPaid()` cho KPI (`khoản thu đã thanh toán` / `khoản thu chưa thanh toán`), bộ lọc, bảng, `exportTuitionExcel()`, `Demo VietQR` và `handleApprove()`; hiển thị lỗi thực tế khi xóa thất bại ở `DeleteConfirmModal` và khóa nút xóa khoản đã thu tiền.
- **`StudentGradebookPage.jsx` & `exportEngine.js`**: Kết hợp biểu đồ Recharts giao diện HSU với xử lý môn nhận xét `Đ`/`CĐ` (`KAN-150`); giữ đồng thời bộ hàm Excel học phí và `exportMembersToCSV()` (UTF-8 BOM).
- **`SystemSettingsPage.jsx`, `KpiCardSparkline.jsx` & `stubs.js`**: Đồng bộ 3 tab mở rộng (`PBI-69`), sparkline KPI cho dashboard GV/GVCN/PH, sửa import `ClassesSubjectsTab.jsx` (`../api/stubs.js`) và khôi phục `createStub`.
- **Kiểm thử**: `vite build` (696 modules) PASS & `vitest run` **13/13 PASS**.

---

## Cập Nhật Tính Năng, ESLint PBI-79 & Đồng Bộ Dependencies (13/12/2026)

- **BGH duyệt/từ chối thanh toán học phí thủ công (G13)**: Hoàn thiện tải badge chờ duyệt ngay khi mount (`loadPendingPayments()`), đồng bộ lại cả 2 danh sách sau khi Duyệt/Từ chối, hiển thị lỗi ở nút Làm mới, sửa fallback `order_code`, bổ sung JSDoc tiếng Việt tại `stubs.js` và thêm `src/tests/BGHTuitionPage.test.jsx`.
- **Sổ điểm & Quản lý học sinh (`GradebookPage.jsx`, `StudentListPage.jsx`)**: Thêm tab **Tổng kết cả năm (TT22)** (`GET /api/gradebooks/annual-summary`) & tab **Đơn phúc khảo** (`GET /api/gradebook/review-requests`); thêm nút **Tính lại GPA** (`POST /api/students/:id/calculate-gpa`), nút **Kết chuyển lên lớp** (chỉ `BGH`) kèm `PromoteModal` (`POST /api/students/promote`) và thêm `src/tests/StudentListPage.test.jsx`.
- **`[PBI-79]` ESLint 9 React 18 + Vite 6**: Thêm `eslint.config.js` kèm `eslint@^9`, `@eslint/js@^9`, `globals`, `eslint-plugin-react-hooks@^5`, `eslint-plugin-react-refresh@^0.4`; sửa 11 lỗi `rules-of-hooks` ở `VietQrPaymentModal.jsx` và 1 lỗi `no-useless-escape` ở `ProfilePage.jsx`.
- **Đồng bộ `package.json` / `package-lock.json`**: Quay về đúng phiên bản `upstream/main` (`autoprefixer ^10.6.1`, `recharts ^3.11.2`, `vite ^6.3.5`) để tránh xung đột với cả nhóm (chỉ bổ sung `devDependencies` ESLint).
- **Kiểm thử**: `npm run lint` **PASS (0 errors)**, `vitest run` **19/19 PASS** (5/5 file test), `vite build` **PASS** (696 modules).

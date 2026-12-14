# BrainStorm Tuần 15: Tổng Kết Toàn Diện Dự Án, Kịch Bản Thuyết Trình Đồ Án, Đánh Giá KPI 5 Thành Viên & Hoàn Thiện Tính Năng Sản Phẩm (Production-Ready)

Dự án: **Hệ thống Quản lý Trường học (HTQLLH / EduManage Pro)**  
Môn học: **Phát triển dự án phần mềm (SW320DV01)** - Đại học Hoa Sen (HSU)  
Trưởng nhóm & PM: **Võ Duy Bình (DYBInh2k5)**  
Thời điểm cập nhật: **28/11/2026 - 30/11/2026**  

---

## CHƯƠNG I. TỔNG KẾT TOÀN DIỆN KẾT QUẢ ĐẠT ĐƯỢC (15 TUẦN)

Trải qua 15 tuần làm việc theo quy trình phát triển phần mềm chuẩn mực (Agile/Scrum kết hợp Clean Architecture), nhóm 5 thành viên đã hoàn thành 100% mục tiêu đồ án môn học "Phát triển dự án phần mềm":

1. **Bộ Hồ sơ Báo cáo Chuyên đề Chuyên sâu (8 Chuyên đề `.docx`)**:
   - Chuyên đề 1: Nghiên cứu công nghệ thiết kế giao diện UI/UX Web Application.
   - Chuyên đề 2: Khảo sát và phân tích cơ sở dữ liệu quan hệ và NoSQL (PostgreSQL, MySQL, MongoDB).
   - Chuyên đề 3: Khảo sát và phân tích các kiến trúc phần mềm (Clean Architecture, N-Tier, Microservices).
   - Chuyên đề 4: Khảo sát các mẫu thiết kế hướng đối tượng (MVC, MVVM, Repository, Unit of Work, DIP & DI).
   - Chuyên đề 5: Nghiên cứu và phát triển phân hệ xuất báo cáo & định dạng dữ liệu (Excel, PDF, CSV).
   - Chuyên đề 6: Nghiên cứu hệ thống xác thực, phân quyền và bảo mật Web (JWT, CORS, CSRF, RBAC).
   - Chuyên đề 7: Nghiên cứu và xây dựng hệ thống nhật ký kiểm toán tập trung (Centralized Audit Logging).
   - Chuyên đề 8: Nghiên cứu và triển khai chiến lược kiểm thử phần mềm & QA (Unit, Integration, Security, UAT).

2. **Hồ sơ Phân tích & Kiến trúc Hoàn chỉnh**:
   - Tài liệu đặc tả 43 Use Cases (`USE_CASES.md`) kèm sơ đồ phân rã Mermaid và Sequence Diagrams.
   - Sơ đồ thực thể quan hệ cơ sở dữ liệu (`database/ERD.md`) và tập lệnh DDL PostgreSQL (`database/schema.sql`).
   - Ma trận truy xuất yêu cầu RTM (`docs/Requirements_Traceability_Matrix.md`) và Kế hoạch UAT (`docs/UAT_Testing_Plan.md`).
   - Hướng dẫn triển khai nhanh (`docs/DEPLOYMENT_GUIDE.md`) và Đặc tả REST API (`docs/API_SPECIFICATION.md`).

3. **Sản phẩm Mã nguồn Hoạt động 100% (Working Software)**:
   - Frontend React SPA hiện đại, responsive, hỗ trợ 5 vai trò người dùng (BGH, GVCN, GV, Học sinh, Phụ huynh).
   - Backend Node.js Express 4-Layer Clean Architecture, kết nối PostgreSQL Neon Cloud & Docker, in-memory fallback thông minh.
   - Bộ Test Suite tự động đạt tỷ lệ vượt qua tuyệt đối (Pass Rate 100% cả Unit Test, E2E Cypress và Integration Test).

---

## CHƯƠNG II. BẢNG ĐÁNH GIÁ ĐÓNG GÓP & KPI 5 THÀNH VIÊN NHÓM

| STT | Họ và tên | Vai trò trong Dự án | Trọng số Đóng góp | Tỷ lệ Hoàn thành | Đánh giá Đóng góp |
| :---: | :--- | :--- | :---: | :---: | :--- |
| 1 | **Võ Duy Bình** | Trưởng nhóm / Project Manager & Lead BA | 20% | **100%** | Điều phối toàn diện dự án, phân bổ Sprint trên Jira Kanban; lập tài liệu đặc tả SRS IEEE 830, Use Cases, RTM; chuẩn hóa quy chế Thông tư 22, quản lý tiến độ 15 tuần và cấu hình hạ tầng tích hợp Email/Calendar/Vercel. |
| 2 | **Võ Hoàng Sơn** | Dev Frontend (Frontend Developer) | 20% | **100%** | Thiết kế UI/UX Wireframes 8 màn hình; lập trình ứng dụng Web SPA Responsive trên React 18, Vite, TailwindCSS; xây dựng 5 cổng portal cho 5 nhóm vai trò người dùng; hoàn thiện giao diện Navy HSU Enterprise. |
| 3 | **Huỳnh Trung Tính** | Dev Backend (Backend Developer) | 20% | **100%** | Thiết kế kiến trúc Clean Architecture 4 tầng trên Node.js/Express; thiết kế và chuẩn hóa CSDL quan hệ PostgreSQL đạt dạng chuẩn 3NF; xây dựng REST API, phân trang server-side, broadcast thông báo và điểm danh 2 cấp. |
| 4 | **Trần Quang Vinh** | Logic Security (Core Logic & Security Specialist) | 20% | **100%** | Xây dựng thuật toán tính ĐTBmhk chia 9 và xếp loại Thông tư 22; triển khai xác thực JWT, Middleware RBAC 5 Roles; cài đặt Unit of Work bảo toàn ACID và Audit Trail; review bảo mật chống BOLA. |
| 5 | **Nguyễn Minh Quốc Bảo** | Tester (QA/QC Testing Lead) | 20% | **100%** | Xây dựng kịch bản kiểm thử UAT Plan; phát triển bộ kiểm thử tự động QA Unit Testing Suite (261 ca PASS) và Cypress E2E (35 ca PASS); hoàn thành KAN-159, KAN-166, KAN-171, KAN-177 và lập báo cáo kiểm thử tự động. |
| - | **TỔNG CỘNG** | **Toàn thể Nhóm Dự án** | **100%** | **100%** | **HOÀN THÀNH XUẤT SẮC ĐỒ ÁN (100%)** |

---

## CHƯƠNG III. KỊCH BẢN THUYẾT TRÌNH BẢO VỆ ĐỒ ÁN (PRESENTATION OUTLINE)

1. **Phần 1: Giới thiệu Đề tài & Bối cảnh (3 phút - Võ Duy Bình)**:
   - Sự cần thiết của việc số hóa quản lý trường học.
   - Phạm vi 5 vai trò người dùng (BGH, GVCN, GVBM, Học sinh, Phụ huynh) và 43 Use Cases chuẩn hóa.
2. **Phần 2: Kiến trúc Hệ thống & Cơ sở Dữ liệu (4 phút - Huỳnh Trung Tính & Võ Hoàng Sơn)**:
   - Trình bày kiến trúc Clean Architecture 4 tầng và mô hình kết nối PostgreSQL Neon Cloud.
   - Thiết kế giao diện trực quan 5 Portals trên React SPA và Wireframes Navy HSU.
3. **Phần 3: Thuật toán Nghiệp vụ, Bảo mật & Kiểm thử (4 phút - Trần Quang Vinh & Nguyễn Minh Quốc Bảo)**:
   - Thuật toán tính điểm có trọng số ĐTBmhk chia 9, xếp loại Thông tư 22, bảo toàn giao dịch ACID.
   - Cơ chế xác thực không trạng thái JWT, phân quyền RBAC 5 Roles, Audit Trail và bộ kiểm thử tự động QA Suite.
4. **Phần 4: Demo Trực tiếp Sản phẩm (5 phút - Cả nhóm)**:
   - Đăng nhập và demo luồng nghiệp vụ 5 vai trò trên React Frontend.
   - Demo xuất/nhập sổ điểm Excel và phiếu báo điểm PDF Thông tư 22.
   - Demo lưu vết sửa điểm trong nhật ký kiểm toán (Audit Log) và điểm danh 2 cấp theo tiết.
5. **Phần 5: Kiểm thử QA & Kết luận (4 phút - Nguyễn Minh Quốc Bảo & Võ Duy Bình)**:
   - Báo cáo kết quả kiểm thử tự động Unit Test (Pass 100%), Cypress E2E và nghiệm thu UAT.
   - Bài học kinh nghiệm và định hướng phát triển tương lai.

---

## CHƯƠNG IV. CHI TIẾT KỸ THUẬT HOÀN THIỆN SẢN PHẨM PRODUCTION-READY (SPRINT CUỐI KỲ)

Giai đoạn nước rút tuần 15 tập trung hoàn thiện toàn bộ tầng sản phẩm thực tế (production-ready features) phục vụ bảo vệ đồ án và bàn giao nghiệm thu.

### 4.1 Frontend — Danh sách Học sinh (`StudentListPage.jsx`)
- **Modal Thêm/Sửa/Xóa học sinh:**
  - `StudentFormModal`: Form nhập Mã HS, Họ tên, Giới tính, Ngày sinh, Lớp, Trạng thái, Phụ huynh — validate client-side, khóa trường Mã HS khi chỉnh sửa.
  - `DeleteConfirmModal`: Xác nhận 2 bước với tên + mã, bắt lỗi ràng buộc khóa ngoại FK violation từ backend (HTTP 409).
  - Thẻ học sinh dạng Card và PhotoFrameCard hiển thị nút Sửa/Xóa khi hover, toast thông báo tự ẩn 3 giây.
- **Xuất/Nhập Excel:**
  - `exportStudentsToExcel()`: Xuất tệp `.xlsx` tự điều chỉnh độ rộng cột, đặt tên file kèm timestamp.
  - `downloadStudentImportTemplate()`: Tải file mẫu 2 sheet (`HuongDan` + `DuLieuMau`).
  - `parseStudentImportFile()`: Đọc file → chuẩn hóa tên cột (strip dấu Unicode NFD/NFC, loại bỏ khoảng trắng/BOM) → đánh dấu dòng lỗi chi tiết trước khi import.
- **Phân trang Server-side (UAT Pagination):**
  - `GET /api/students?page=&limit=&search=&className=&status=` trả về cấu trúc `{ data, total, page, totalPages }`.
  - Debounce ô tìm kiếm 400ms, component `Pagination` hiển thị trang đầu/cuối/±1 kèm dấu ellipsis.
  - Tự động reset `page=1` khi thay đổi bộ lọc, tự lùi trang khi xóa bản ghi cuối cùng của trang hiện tại.
- **Sửa lỗi logic nhận diện GVCN:**
  - Chỉ gán `restrictedClassName` 1 lần khi mount (không filter), `total ≤ 45` — tránh lỗi khóa dropdown sau khi tìm kiếm học sinh.

### 4.2 Backend — API Quản lý Học sinh
| Endpoint | Method | Quyền | Mô tả Nghiệp Vụ |
|:---|:---:|:---:|:---|
| `GET /api/students?page=&limit=` | GET | All Authenticated | Phân trang server-side, tương thích ngược với client cũ |
| `POST /api/students` | POST | BGH, GVCN | Thêm học sinh mới |
| `PUT /api/students/:id` | PUT | BGH, GVCN | Sửa thông tin (hỗ trợ `id` dạng số nguyên hoặc mã `student_code`) |
| `DELETE /api/students/:id` | DELETE | BGH | Xóa học sinh, bắt lỗi FK violation → HTTP 409 |
| `POST /api/students/import` | POST | BGH | Import hàng loạt, `ON CONFLICT DO NOTHING`, trả về `{ inserted, skipped }` |

- **Xử lý Dual-key:** `StudentRepository` bổ sung kiểm tra `isNumeric` cho `findById/deleteById/update` — chuỗi → `WHERE student_code`, số → `WHERE id`.
- **In-Memory Fallback:** `ClassRepository.findAll()` chuyển sang `querySafe()` kết hợp fallback 9 lớp học in-memory để giữ hệ thống không bị lỗi 500 khi cơ sở dữ liệu ngoại tuyến.

### 4.3 Layout Toàn Hệ Thống — Navy HSU Enterprise
- **Sidebar (`Sidebar.jsx`):**
  - Nền gradient thương hiệu HSU `#0a2d6e → #0d3580`, logo HSU trắng viền tròn.
  - Menu nhóm có khả năng đóng/mở (collapse/expand per-group) kèm biểu tượng chevron xoay mượt mà.
  - Mục đang kích hoạt: dải accent bar `#60a5fa` bên trái kèm nền `white/15`; hiệu ứng hover `white/8`.
  - Họa tiết sóng SVG 2 lớp ở chân thanh điều hướng, thẻ người dùng và nút đăng xuất tiện lợi.
  - Polling thông báo chưa đọc đồng bộ qua `fetchNotifications()`.
- **Header (`Header.jsx`):**
  - `GlobalSearch`: Debounce 300ms, tìm kiếm nhanh shortcut chức năng và hồ sơ học sinh qua API.
  - `BellDropdown`: Polling 30s với 1 nguồn dữ liệu thống nhất, hiển thị thời gian tương đối `timeAgo` tiếng Việt.
  - `SemesterSelector`: Cho phép chọn 4 học kỳ (HK1/HK2 × 2 năm học), đồng bộ toàn ứng dụng qua `SemesterContext`.
  - `UserMenu`: Menu người dùng gồm Hồ sơ cá nhân / Đổi mật khẩu / Đăng xuất.
- **Quản lý Học kỳ Toàn cục (`SemesterContext.jsx`):**
  - Hook `useSemester()` cung cấp `{ semester, schoolYear, label, selectSemester }`.
  - Lưu trữ trạng thái vào `localStorage`, `SemesterProvider` bọc ngoài toàn bộ `MainLayout`.

### 4.4 Nâng cấp Bảng Điều Khiển BGH (`BGHDashboardPage.jsx`)
- **Hero Banner:** Nền gradient Navy kết hợp hình nền `/hsu-campus-bg.jpg` mờ 10%, chip cảnh báo thời gian thực, tên người dùng từ `useAuth()`, học kỳ từ `useSemester()`.
- **Sparkline KPI:** Thẻ số liệu có icon màu riêng, huy hiệu chênh lệch `+x%`, biểu đồ mini 5 điểm `AreaChart` cho từng thẻ.
- **Area Chart:** Biểu đồ xu hướng chuyên cần 5 tuần, đổ màu gradient, tooltip tùy biến hiển thị tỷ lệ đạt chuẩn ≥80%.
- **Bar Chart Grouped:** Phân bố học lực 5 mức (Xuất sắc, Giỏi, Khá, Đạt, Chưa đạt) qua 3 học kỳ.
- **Tối ưu hóa Recharts:** Cài đặt `recharts ^3`, tách bundle `vendor-charts` độc lập giúp giảm kích thước trang từ 484KB xuống **16KB**.

### 4.5 Các Trang & Thành Phần Bổ Sung Mới
- **Trang Nhật ký Kiểm toán (`AuditLogsPage.jsx` - `/bgh/audit-logs`):**
  - Dành riêng cho BGH, hỗ trợ lọc theo hành động, tên người dùng, thực thể và khoảng ngày.
  - Bảng dữ liệu hỗ trợ mở rộng xem chi tiết so sánh `previousValue → newValue`.
  - Hỗ trợ xuất nhật ký ra Excel, gắn nhãn màu phân loại theo tính chất hành động.
- **Trang Hồ sơ Cá nhân (`ProfilePage.jsx` - `/profile`):**
  - Hỗ trợ cả 5 vai trò xem và chỉnh sửa thông tin (họ tên, email, số điện thoại).
  - Tích hợp `ChangePasswordModal` đổi mật khẩu trực tiếp qua API `POST /api/auth/change-password`.
- **Bắt lỗi Ứng dụng (`ErrorBoundary.jsx`):**
  - Class Component bọc ngoài router trong `App.jsx`, ngăn chặn sập toàn bộ ứng dụng khi component con gặp lỗi JavaScript runtime.

### 4.6 Thông báo Broadcast (`NotificationsPage.jsx`)
- **Backend:**
  - `PATCH /api/notifications/read-all`: Đánh dấu tất cả thông báo là đã đọc.
  - `POST /api/notifications/broadcast`: BGH gửi thông báo diện rộng theo Khối (`grade_10/11/12`), Vai trò (`GV/GVCN/HS/PH/ALL`), hoặc Lớp học cụ thể; danh sách nhận luôn bao gồm BGH.
  - `NotificationRepository` tích hợp mảng bộ nhớ `memNotifications[]` dự phòng đảm bảo thông báo gửi đi đọc được ngay cả khi mất kết nối CSDL.
- **Frontend:**
  - Nút "Đánh dấu tất cả đã đọc" áp dụng Optimistic Update (cập nhật giao diện ngay lập tức và hoàn tác nếu API lỗi).
  - `BroadcastModal` dành cho BGH với 4 chế độ gửi linh hoạt.

### 4.7 Điểm danh 2 Cấp Theo Tiết Học (UAT-06)
- **Cơ sở dữ liệu (`schema.sql`):**
  - Bổ sung các cột: `period` (0 = GVCN đầu giờ, 1..10 = GVBM theo tiết), `subject_name`, `recorded_by`, `late_minutes`.
  - Thay đổi ràng buộc: `UNIQUE (student_code, class_name, att_date, period)` đảm bảo điểm danh đầu giờ của GVCN và điểm danh từng tiết của GVBM cùng ngày không bị ghi đè lên nhau.
- **Backend:**
  - `AttendanceRepository.upsert()`: Sử dụng `ON CONFLICT(student_code, class_name, att_date, period)`.
  - `findByClassDatePeriod()`: Truy vấn theo lớp, ngày và tiết học cụ thể.
  - `getSummaryByClass()`: Lọc `AND a.period = 0` để tránh đếm trùng số liệu chuyên cần.
  - `AttendanceController`: Trích xuất `recordedBy = req.user.username` trực tiếp từ JWT Token.
- **Frontend (`AttendancePage.jsx`):**
  - Dropdown chọn **Tiết học** (Đầu giờ GVCN hoặc Tiết 1 - Tiết 10).
  - Ô nhập **Môn học** tự động điền theo thời khóa biểu khi chọn tiết cụ thể.
  - `LateMinutesInput`: Ô nhập số phút đi muộn xuất hiện động khi học sinh được đánh dấu "Đi trễ".

---

## CHƯƠNG V. KẾT QUẢ KIỂM CHỨNG & DANH MỤC COMMITS HOÀN TẤT

### 5.1 Bảng Kiểm thử Chức năng Chấp nhận (Acceptance Tests)
| Nội dung kiểm thử | Kỳ vọng | Kết quả thực tế |
|:---|:---|:---:|
| `GET /api/students?page=1&limit=2` | Phân trang 2 bản ghi đầu tiên | ✅ `total=5 totalPages=3 returned=2` |
| `DELETE /api/students/HS005` (BGH) | Xóa học sinh hợp lệ | ✅ `success=true, name=Đặng Thị Giang` |
| `POST /api/students/import` (100 dòng) | Nhập dữ liệu hàng loạt không xung đột | ✅ `inserted=100 skipped=[]` |
| `POST /api/notifications/broadcast` | Phát thông báo diện rộng | ✅ `recipients=[BGH,GV]` |
| `PATCH /api/notifications/read-all` | Đánh dấu toàn bộ đã đọc | ✅ `updatedCount=N unreadCount→0` |
| `POST /api/attendance/save` | Điểm danh period=0 và period=2 cùng ngày | ✅ 4 bản ghi độc lập, không ghi đè |
| `GET /api/attendance?period=0` | Thống kê chuyên cần đầu giờ GVCN | ✅ `count=2` chỉ tiết GVCN |
| `PUT /api/auth/profile` | Cập nhật hồ sơ cá nhân | ✅ `success=true`, đồng bộ Header ngay |
| `POST /api/schedules` (trùng phòng/GV) | Bắt xung đột thời khóa biểu | ✅ `HTTP 409 CONFLICT_409` |
| Vite Production Build | Đóng gói sản phẩm hoàn chỉnh | ✅ `0 errors, built in ~9.6s` |

### 5.2 Tổng kết Commits Sprint Cuối Kỳ (Tuần 15)
```
afe15ee  feat(QA): hoàn thành KAN-159/166/171/177 + 261 Unit tests + 35 Cypress E2E
d595ab8  feat(UAT-06): điểm danh 2 cấp theo tiết học (period, subject_name, late_minutes)
d3627b8  fix(bell): thống nhất nguồn unread count, sửa logic kiểm tra đã đọc
3879666  fix(notifications): thêm memNotifications[] fallback in-memory đầy đủ
c7a3a71  feat: notifications read-all + BGH broadcast theo Khối/Lớp/Vai trò
678a9bc  feat: ProfilePage + ErrorBoundary + PUT /api/auth/profile + Header UserMenu
c1a8b48  feat(dashboard-bgh): Hero Banner + Sparkline KPI + Recharts Area/Bar
8c91851  feat: conflict detection TKB (409) + AuditLogsPage cho BGH
f33f606  fix(frontend): sửa logic detect GVCN bị nhầm với kết quả tìm kiếm 1 lớp
074c963  feat: server-side pagination cho Student list và GradeBook
08c4cc0  fix(backend): StudentRepository hỗ trợ xóa/sửa/tìm theo student_code lẫn id số
e7fabaa  fix(backend): ClassRepository fallback in-memory
ec7bed0  feat(backend): bổ sung POST /api/students/import chỉ dành cho BGH
9c0d901  feat(backend): bổ sung DELETE /api/students/:id chỉ dành cho BGH
4bbe152  fix(import-excel): sửa lỗi parse sai tên cột Excel có dấu tiếng Việt
```

---

## VI. Đóng Góp Mở Rộng Cuối Kỳ: Đề Xuất Nâng Cấp Kiến Trúc CSDL Schema v2 Enterprise (Member 4)

Trong giai đoạn nghiệm thu cuối kỳ Tuần 15, thành viên **Member 4 (Trần Quang Vinh - Core Logic & Security Lead)** đã gửi đề xuất nâng cấp toàn diện cơ sở dữ liệu lên **Schema v2** chuẩn hóa 3NF, phục vụ định hướng mở rộng quy mô lớn cho trường THPT:
1. **Thiết Kế CSDL Schema v2 (26 Bảng 3NF)**:
   - Thay thế khóa tự tăng `SERIAL` bằng **`UUIDv7`** (sắp xếp tự nhiên theo thời gian milli-giây, chống tấn công đoán ID `IDOR`).
   - Tách rời tài khoản (`users`), đa vai trò (`user_roles`) và hồ sơ thực thể (`students`, `teachers`, `guardians`).
   - Chuẩn hóa quan hệ phụ huynh – học sinh M:N qua bảng `student_guardians`.
   - Chuẩn hóa đầu điểm 1NF qua `score_entries` và máy trạng thái sổ điểm `gradebooks` (`DRAFT` $\to$ `SUBMITTED` $\to$ `APPROVED` $\to$ `LOCKED`).
   - Bảo vệ kiểm toán cấp database bằng Trigger **Append-only `audit_logs`** (chặn tuyệt đối `UPDATE`, `DELETE`, `TRUNCATE`).
   - Xây dựng **8 Database Views nghiệp vụ** tính toán ĐTBmhk/ĐTBmcn chuẩn Thông tư 22, BOLA và dư nợ học phí.
2. **Tài Nguyên Lưu Trữ Dự Án**:
   - Tệp SQL Duy Nhất Hợp Nhất Chạy Local Postgres (All-in-One): [`database/schema.sql`](../database/schema.sql) (gộp đầy đủ Phần I `public` 20 bảng Production + cột bổ sung `db.js` và Phần II `v2_enterprise` 26 bảng 3NF + 10 Views + UUIDv7).
   - Tệp sơ đồ trực quan Draw.io: [`database/HTQLLH_ERD.drawio`](../database/HTQLLH_ERD.drawio) và [`members/member4_Logic_Security/docs/HTQLLH_ERD.drawio`](../members/member4_Logic_Security/docs/HTQLLH_ERD.drawio).
   - Tài liệu đặc tả ERD: [`database/ERD.md`](../database/ERD.md).
   - Tài liệu kỹ thuật Member 4: [`members/member4_Logic_Security/docs/08-du-lieu.md`](../members/member4_Logic_Security/docs/08-du-lieu.md).

**Trạng thái cuối cùng của Đồ án (Tuần 15):**
- **Frontend SPA**: Hoạt động trơn tru trên cả máy cục bộ và Vercel, giao diện Split-Screen Navy HSU Enterprise.
- **Backend API**: 4-Layer Clean Architecture, kết nối Neon PostgreSQL Cloud Database, tự động chuyển đổi in-memory fallback khi cần.
- **Email & Lịch**: Đã tích hợp Gmail SMTP và Google Calendar đồng bộ thông minh.
- **Kiểm Thử QA Toàn Diện**: Unit tests 261/261 PASS, Cypress E2E 35/35 PASS, Playwright E2E 23/23 PASS 100%.
- **Cơ Sở Dữ Liệu**: Vận hành ổn định trên Schema v1 và sở hữu bản thiết kế nâng cấp Schema v2 hoàn chỉnh sẵn sàng cho tương lai.
- **Toàn bộ 15 Tuần**: Hoàn thành 100% mục tiêu đồ án môn học Phát triển Dự án Phần mềm.

---

## VII. Đồng Bộ & Cập Nhật Trực Tiếp Hệ Thống Quản Lý Dự Án Jira Cloud (KAN)

Trong buổi rà soát cùng Member 3 và Leader, nhóm đã tiến hành đối soát toàn bộ bảng công việc trên Jira Cloud (`Group 2_PTDAPM` - Project Key: `KAN`):
1. **Khắc Phục Lệch Mô Tả (Description Mismatch) Trên Jira**:
   - Khi import ban đầu, các task từ `KAN-118` đến `KAN-136` bị lệch nội dung so với mã PBI (Ví dụ: `KAN-128` PBI-11 Repository Pattern bị gán mô tả của Thông báo, `KAN-129` PBI-12 Unit of Work bị gán mô tả của Tin nhắn).
   - Đã sử dụng Jira REST API v2 (`PUT /rest/api/2/issue/{key}`) kết nối tài khoản `bron@reputyze.asia` để cập nhật đồng loạt, chuẩn hóa chính xác mô tả kỹ thuật cho toàn bộ **84 Issue/Epic**.
2. **Cập Nhật Trạng Thái (Status Workflow Transitions)**:
   - Chuyển trạng thái sang **Done** (`id: 51`) cho các Task đã hoàn thành thực tế trong Sprint Tuần 14-15:
     - `KAN-159` (PBI-42: Nút Tải File Mẫu Excel Bảng Điểm & Modal Import Excel).
     - `KAN-166` (PBI-49: API & CSDL Lịch thi thật `/api/exams` & Đổi mật khẩu `change-password`).
     - `KAN-171` (PBI-54: Nâng cấp Giám sát Chuyên cần 4 KPI & Dashboard GV/GVCN).
     - `KAN-177` (PBI-60: Phân hệ Khen thưởng, Vi phạm Kỷ luật & Nhận xét Rèn luyện TT22).
     - `KAN-182` (PBI-65: Trigger PostgreSQL bất biến `audit_logs` & Lý do sửa điểm $\ge$ 20 ký tự BR-05).
3. **Đồng Bộ Hoàn Chỉnh 3 Nền Tảng**:
   - Dữ liệu Jira Cloud hiện tại khớp 100% với tài liệu [`docs/jira_import_product_backlog.csv`](../docs/jira_import_product_backlog.csv), ClickUp và Trello của nhóm.
4. **Tạo & Chuẩn Hóa Task Phản Hồi Kiến Trúc Cho Member 3 (`KAN-192` - PBI-75)**:
   - Sau khi rà soát toàn bộ mã nguồn cùng Member 3 (01/12/2026), nhóm thống nhất phương án **giữ nguyên cấu trúc thư mục hiện tại, đảo hướng phụ thuộc đúng Dependency Rule bằng Constructor DI + Composition Root tại `server.js`**, và đã cập nhật checklist đầy đủ lên Task **`KAN-192`** (Jira) & **`z8qgvckn1x`** (ClickUp, giao cho **Huỳnh Trung Tính**):
     - Loại bỏ toàn bộ `querySafe` / `withTransaction` và câu lệnh SQL trực tiếp trong 4 Controllers (`TuitionController.js`, `GradeBookController.js`, `ConductRecordController.js`, `ExamController.js`) và 2 Services (`LeaveRequestService.js`, `PasswordResetService.js`).
     - Tách các Controller nhảy cóc gọi thẳng Repository/Utils (`AuthController`, `ClassController`, `SubjectController`, `ReportController`, `StudentController`, route inline `/api/audit-logs`) về tầng Service tương ứng; chuẩn hóa `Settings*` sang `class`.
     - Chuyển `src/services/` và `src/middleware/` sang nhận dependencies qua Constructor/Factory DI từ `server.js` (chú ý bind `this` cho Express routes), kích hoạt `entities/` (`GradeBook`, `Tuition`).
     - Cập nhật 4 unit test (`communication-rbac.test.js`, `tuition-payment.test.js`, `email-service.test.js`, `gradebook.test.js`) sang Constructor DI, đảm bảo giữ nguyên 100% pass cho Backend Unit tests và bộ QA Member 5.
   - **03/12/2026** — Hoàn tất refactor trên bản đồng bộ upstream. `ExamController` và `ConductRecordController` truy cập dữ liệu qua service, các repository được nối tại `server.js`. Hai ca hồi quy xác nhận phạm vi học sinh trong luồng lịch thi và rèn luyện. Bộ QA Member 5 kiểm tra cấu trúc Playwright hiện hành và đạt 261/261 khi có đủ thư viện Excel.

---

## VIII. Cập Nhật Bổ Sung Ngày 07/12/2026 (Member 3 — `KAN-160` & `KAN-150`)

1. **`KAN-160` (`PBI-43`) — CRUD Khoản Thu Học Phí & Xuất / Import Excel Học Phí BGH**:
   - Bổ sung 4 API phân quyền `requireBGH` tại `server.js`, `TuitionController.js`, `TuitionService.js`, `TuitionRepository.js`: `POST /api/tuition`, `PUT /api/tuition/:id`, `DELETE /api/tuition/:id` (chặn xóa khoản đã thu `PAID`/`PARTIAL`), và `POST /api/tuition/import`.
   - Frontend (`BGHTuitionPage.jsx`, `exportEngine.js`, `stubs.js`): bổ sung modal Thêm/Sửa khoản thu, nút Xuất Excel, modal Import Excel hàng loạt (hỗ trợ cả file mẫu và file xuất có đơn vị `(VNĐ)`).
   - Không thay đổi lược đồ CSDL (sử dụng bảng `tuitions` hiện hành trong `database/schema.sql`).
2. **`KAN-150` (`PBI-33`) — Môn Học Đánh Giá Bằng Nhận Xét (`Đ`/`CĐ`) Theo Thông Tư 22**:
   - **Cập nhật CSDL (`database/schema.sql` & `src/config/db.js`)**: bổ sung cột `evaluation_mode VARCHAR(20) NOT NULL DEFAULT 'SCORE' CHECK (evaluation_mode IN ('SCORE', 'COMMENT'))` cho bảng `public.subjects` và đặt `average_score NUMERIC(3, 1) DEFAULT NULL` cho bảng `public.grade_books`; `dataInitializer.js` seed bổ sung 2 môn `GDTC` (Giáo dục thể chất) và `NGHETHUAT` (Nghệ thuật) với `evaluation_mode = 'COMMENT'`.
   - **Backend & Frontend**: cập nhật `Subject.js`, `SubjectRepository.js` (kèm `deduplicateSubjects()` lọc trùng bộ mã cũ/mới), `GradeBook.js`, `GradeBookService.js`, `GradebookPage.jsx` (chọn `Đ`/`CĐ`), `StudentGradebookPage.jsx` (loại trừ môn nhận xét khỏi GPA).
   - **Kiểm thử**: bổ sung 4 tests `KAN-160` (`tuition-payment.test.js`) và 5 tests `KAN-150` (`gradebook.test.js`), đạt **106/106** Backend Unit Tests PASS, **13/13** Frontend Vitest PASS, Vite production build PASS.

---

## IX. Cập Nhật Bổ Sung Ngày 09/12/2026 (Member 3 — Học Phí Phân Trang/Tìm Kiếm, SePay QR & Đơn Phúc Khảo `KAN-163`)

1. **Phân hệ Quản lý Học phí & Thanh toán SePay QR (`KAN-160`, `KAN-185`, `KAN-193`)**:
   - **Khắc phục lỗi lưu khoản thu & đồng bộ SePay**: Bổ sung migration `ALTER TABLE tuitions ADD COLUMN IF NOT EXISTS item_name VARCHAR(150)` trong `src/config/db.js`; đồng bộ thông số cổng thanh toán SePay MBBank (`0981316779`), trả kèm `tuitionId` khi checkout và bổ sung regex dự phòng + log đối soát webhook trong `TuitionController.js`.
   - **Phân trang Server-side & Tìm kiếm toàn cục**: Cài đặt `TuitionRepository.findPaginated` kết nối `LEFT JOIN students` lấy `full_name` chuẩn từ hồ sơ học sinh, tìm kiếm `ILIKE` trên toàn bộ CSDL theo họ tên / mã HS, phân trang **20 khoản thu/trang** (`LIMIT/OFFSET`) và tính tổng hợp 4 chỉ số KPI toàn trường.
   - **Tối ưu UX trên `BGHTuitionPage.jsx`**: Bổ sung cột **Họ và tên**, ô tìm kiếm (debounce 300ms), áp dụng cơ chế giữ dữ liệu hiện tại (*Keep Previous Data*) triệt tiêu chớp giao diện khi tìm kiếm/chuyển trang, tự động cuộn mượt lên đầu danh sách khi chuyển trang và xuất Excel toàn tập lọc (`limit = 0`).
2. **Phân hệ Sổ điểm & Đơn phúc khảo PostgreSQL (`KAN-150`, `KAN-163`)**:
   - Xây dựng `GradeReviewRequestRepository.js` lưu trữ đơn phúc khảo trên bảng `grade_review_requests` và API duyệt/từ chối `PATCH /api/gradebook/review-requests/:id`.
   - Lược bỏ nút Xuất CSV trên `GradebookPage.jsx` và hàm `exportToCSV` trong `exportEngine.js`.
3. **Đồng bộ `upstream/main` & Kiểm thử toàn hệ thống**:
   - Giải quyết xung đột merge tại `server.js`, sửa lời gọi `tuitionService.getTuitions({})` cho endpoint `/api/cron/daily-alerts`, cài đặt `@vercel/analytics` và `@vercel/speed-insights` ở Frontend.
   - **Kết quả kiểm thử**: **123/123** Backend Unit Tests PASS (bao gồm 20/20 tests `tuition-payment.test.js`), **261/261** QA Suite PASS, **13/13** Frontend Vitest PASS, Vite Production Build PASS (`696 modules`).

---

## X. Cập Nhật Đồng Bộ Frontend & Chuẩn Hóa Logic Học Phí Ngày 12/12/2026 (Nhánh `pr/my-contributions`)

1. **Giải quyết xung đột & Đồng bộ nhánh đóng góp Frontend (`pr/my-contributions` ← `main` + `upstream/main`)**:
   - Gộp sạch xung đột tại `package-lock.json` (`@vercel/analytics`, `@vercel/speed-insights`, `autoprefixer ^10.7.1`), `exportEngine.js` (giữ đồng thời bộ hàm Excel học phí và `exportMembersToCSV`), `StudentGradebookPage.jsx` (kết hợp biểu đồ Recharts với xử lý môn nhận xét `Đ`/`CĐ` theo `KAN-150`), và `BGHTuitionPage.jsx`.
   - Khôi phục import `../api/stubs.js` tại `ClassesSubjectsTab.jsx` và chuẩn hóa helper `createStub` trong `stubs.js`.
2. **Chuẩn hóa toàn diện logic trạng thái thanh toán & UX tại `BGHTuitionPage.jsx`**:
   - Bổ sung 2 hàm dùng chung `getTuitionAmounts(record)` và `isTuitionPaid(record)` (hỗ trợ cả `snake_case` & `camelCase`, tránh tính nhầm khoản `0đ` là đã thanh toán), áp dụng đồng nhất cho `kpi`, bộ lọc `filtered`, bảng dữ liệu, xuất Excel `exportTuitionExcel`, nút `Demo VietQR` và `handleApprove` (cập nhật cả `amount_paid`/`amountPaid` và so khớp ID qua `String(...)`).
   - Sửa `DeleteConfirmModal` hiển thị thông báo lỗi thực tế từ backend (`setDelErr`) thay vì tự xóa lạc quan; giữ hiển thị nút thao tác (`Sửa`/`Xóa`/`VietQR`) và vô hiệu hóa nút xóa khi khoản thu đã phát sinh thanh toán; cập nhật nhãn KPI thành `khoản thu đã thanh toán` / `khoản thu chưa thanh toán`.
3. **Kiểm chứng Build & Test Frontend**:
   - `vite build` (`members/member2_Frontend`): **PASS** (`696 modules transformed`).
   - `vitest run` (`members/member2_Frontend`): **13/13 PASS** (3/3 test files).

---

## XI. Cập Nhật Hoàn Thiện Frontend, ESLint PBI-79 & Đồng Bộ Phiên Bản Dependencies Ngày 13/12/2026

1. **Hoàn thiện giao diện BGH duyệt & từ chối thanh toán học phí thủ công (G13)** (`BGHTuitionPage.jsx`, `stubs.js`, `BGHTuitionPage.test.jsx`):
   - Tách hàm `loadPendingPayments()` và tải ngay khi mount để badge tab **Chờ duyệt** và nút cảnh báo header hiển thị tức thì.
   - Sau khi **Duyệt** / **Từ chối**, cập nhật ngay trạng thái `PAID` trên UI và đồng bộ lại cả `loadRecords()` + `loadPendingPayments()` từ backend; sửa nút **Làm mới** hiển thị lỗi qua `pendingError` và fallback `order_code` (`snake_case`).
   - Hoàn thiện JSDoc tiếng Việt cho `fetchPendingPayments()`, `approveTuitionPayment()`, `rejectTuitionPayment()` và thêm 3 unit test Vitest (`BGHTuitionPage.test.jsx`).
2. **Kết nối UI Tổng kết cả năm TT22, Đơn phúc khảo điểm, Tính lại GPA & Kết chuyển lên lớp BGH**:
   - `GradebookPage.jsx` & `stubs.js`: thêm helper `fetchGradeReviewRequests()` (`GET /api/gradebook/review-requests`) và 3 tab (**Bảng điểm học kỳ**, **Tổng kết cả năm (TT22)** qua `GET /api/gradebooks/annual-summary`, **Đơn phúc khảo**).
   - `StudentListPage.jsx` & `StudentListPage.test.jsx`: thêm nút **Tính lại GPA** (`POST /api/students/:id/calculate-gpa`) cập nhật ngay trên card học sinh, nút **Kết chuyển lên lớp** (chỉ `BGH`) kèm `PromoteModal` (`POST /api/students/promote`), và 3 unit test Vitest.
3. **[PBI-79] Cấu hình ESLint 9 chuẩn React 18 + Vite 6**:
   - Cài đặt `eslint@^9`, `@eslint/js@^9`, `globals`, `eslint-plugin-react-hooks@^5`, `eslint-plugin-react-refresh@^0.4` vào `devDependencies` của `members/member2_Frontend` và tạo `eslint.config.js` có chú thích tiếng Việt đầy đủ.
   - Sửa 12 lỗi lint thực tế được phát hiện: di chuyển điều kiện return sớm xuống sau toàn bộ Hooks trong `VietQrPaymentModal.jsx` (11 lỗi `rules-of-hooks`) và bỏ escape thừa `\-` trong `ProfilePage.jsx` (1 lỗi `no-useless-escape`).
4. **Đồng bộ lại đúng phiên bản `package.json` & `package-lock.json` theo `upstream/main`**:
   - Khôi phục `autoprefixer` (`^10.6.1`), `recharts` (`^3.11.2`), `vite` (`^6.3.5`) khớp đúng phiên bản của nhóm trên `upstream/main` để tránh xung đột với các thành viên chưa nâng cấp; chỉ bổ sung các `devDependencies` phục vụ ESLint (`PBI-79`).
5. **Kiểm chứng tổng thể**:
   - `npm run lint --prefix members/member2_Frontend`: **PASS (exit code 0, 0 errors)**.
   - `npm test --prefix members/member2_Frontend`: **19/19 PASS** (5/5 test files).
   - `npm run build --prefix members/member2_Frontend`: **PASS** (`696 modules transformed`).



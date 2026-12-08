# PHÂN TÍCH CHUYÊN SÂU VAI TRÒ TRƯỞNG NHÓM / PM TRONG CHUYÊN ĐỀ 5, 6, 7, 8
## HỆ THỐNG QUẢN LÝ LỚP HỌC & HỌC VỤ THPT (HTQLLH / EDUMANAGE PRO)

```text
================================================================================
TỆP TÀI LIỆU: docs/PHAN_TICH_VAI_TRO_TRUONG_NHOM_CHUYEN_DE_5_8.md
MỤC ĐÍCH: PHÂN TÍCH CHI TIẾT 4 TRỤ CỘT KIẾN TRÚC & QUẢN TRỊ CỦA TRƯỞNG NHÓM / PM:
          - Chuyên đề 5: Định hướng kiến trúc Export Engine & Trích xuất dữ liệu hành chính.
          - Chuyên đề 6: Thiết kế kiến trúc bảo mật tổng thể & Mô hình an toàn thông tin trường học.
          - Chuyên đề 7: Tiêu chuẩn lưu vết giáo dục & Kiến trúc Centralized Audit Logger.
          - Chuyên đề 8: Chiến lược kiểm thử tổng thể (QA Strategy) & Kế hoạch phân phối ca kiểm thử.
TÁC GIẢ: Võ Duy Bình (Project Manager & Lead BA — DYBInh2k5)
NGÀY TẠO: 08/12/2026
================================================================================
```

---

## MỤC LỤC

1. [Chuyên đề 5: Định hướng Kiến trúc Phân hệ Export Engine & Trích xuất Dữ liệu Hành chính](#1-chuyên-đề-5-định-hướng-kiến-trúc-phân-hệ-export-engine--trích-xuất-dữ-liệu-hành-chính)
2. [Chuyên đề 6: Thiết kế Kiến trúc Bảo mật Tổng thể & Mô hình An toàn Thông tin Trường học](#2-chuyên-đề-6-thiết-kế-kiến-trúc-bảo-mật-tổng-thể--mô-hình-an-toàn-thông-tin-trường-học)
3. [Chuyên đề 7: Tiêu chuẩn Lưu vết An toàn Thông tin Giáo dục & Kiến trúc Centralized Audit Logger](#3-chuyên-đề-7-tiêu-chuẩn-lưu-vết-an-toàn-thông-tin-giáo-dục--kiến-trúc-centralized-audit-logger)
4. [Chuyên đề 8: Chiến lược Kiểm thử Tổng thể (QA Strategy) & Kế hoạch Phân phối Ca Kiểm thử](#4-chuyên-đề-8-chiến-lược-kiểm-thử-tổng-thể-qa-strategy--kế-hoạch-phân-phối-ca-kiểm-thử)

---

## 1. CHUYÊN ĐỀ 5: ĐỊNH HƯỚNG KIẾN TRÚC PHÂN HỆ EXPORT ENGINE & TRÍCH XUẤT DỮ LIỆU HÀNH CHÍNH

### 1.1 Phân Tích Nhu Cầu Trích Xuất Dữ Liệu Hành Chính Trường Học (Lead BA)
Trong vận hành thực tế của một trường THPT theo **Thông tư 22/2021/TT-BGDĐT**, việc xuất/nhập dữ liệu không chỉ là "tải file về máy" mà phục vụ 3 mục tiêu pháp lý – hành chính rõ rệt:
1. **Đối soát & Lưu trữ Sổ sách (`.xlsx`)**:
   - **Sổ điểm điện tử & File mẫu Import**: Giáo viên bộ môn tải file mẫu có sẵn hướng dẫn & cấu trúc cột chuẩn (`Mau_Import_BangDiem.xlsx`), nhập điểm offline rồi import lại có kiểm tra biên độ `[0.0, 10.0]` và nhận cả dấu phẩy thập phân kiểu Việt Nam (`7,5`).
   - **Báo cáo Chuyên cần BGH/GVCN (`PBI-44`)**: Tổng hợp tỉ lệ chuyên cần toàn trường hoặc danh sách điểm danh từng tiết (`BGHAttendanceMonitorPage.jsx`, `AttendancePage.jsx`) để phát hiện sớm học sinh nghỉ quá ngưỡng 20% / 45 buổi.
   - **Danh sách Học sinh, Lịch thi & Rèn luyện**: Xuất báo cáo phục vụ họp hội đồng sư phạm và kiểm tra định kỳ.
2. **Văn bản Pháp lý In ấn & Gửi Phụ huynh (`.pdf` / Print A4)**:
   - **Phiếu báo điểm / Học bạ Thông tư 22**: Yêu cầu khổ ngang/dọc A4 chuẩn, có Quốc hiệu – Tiêu ngữ, đầy đủ 6 đầu điểm, xếp loại 4 mức (**Tốt, Khá, Đạt, Chưa đạt**) và hạnh kiểm.
   - **Biên lai Thu Học phí Điện tử SePay QR**: Có mã biên lai duy nhất (`REC-...`), thông tin học sinh, khoản đóng và xác nhận đã thanh toán.
3. **Đồng bộ Dữ liệu Quản trị Dự án (`.csv`)**:
   - Tệp `docs/jira_import_product_backlog.csv` phục vụ nhập và đối soát hàng loạt 77 PBIs giữa Jira Cloud (`KAN`), ClickUp và Trello.

### 1.2 Định Hướng Kiến Trúc Phân Hệ Export Engine (Trưởng Nhóm / Kiến Trúc Sư)
Thay vì để mỗi màn hình React tự viết logic tạo file Excel/PDF rải rác (dễ lỗi font tiếng Việt và phình kích thước bundle), Trưởng nhóm định hướng thiết kế **Export Engine tập trung**:

```mermaid
flowchart LR
    Pages["Các Trang UI<br/>(Gradebook, Attendance, StudentList, Tuition)"] --> Engine["Export Engine Dùng Chung<br/>(members/member2_Frontend/src/utils/exportEngine.js<br/>& members/member5_Modules_QA/exportEngine.js)"]
    Engine -->|Lazy Dynamic Import| XLSX["Excel Engine<br/>(xlsx / xlsx-js-style)"]
    Engine --> PDF["PDF & Print Engine<br/>(jsPDF + @media print A4)"]
    XLSX --> OutXLSX[".xlsx chuẩn cột & style"]
    PDF --> OutPDF[".pdf A4 / Biên lai / Học bạ"]
```

- **Tái sử dụng (DRY)**: Tập trung toàn bộ hàm `exportToExcel`, `exportToPDF`, `exportTuitionReceiptPDF`, `exportStudentsToExcel`, `downloadStudentImportTemplate`, `parseStudentImportFile` tại một module duy nhất.
- **Tối ưu Hiệu năng (Code-Splitting)**: Trong cấu hình Vite, thư viện nặng (`vendor-xlsx`) được tách chunk riêng, chỉ tải khi người dùng thao tác Xuất/Import, giữ bundle khởi tạo trang chủ nhẹ (`37.14 kB`).
- **Tương thích & An toàn**: Engine ưu tiên `xlsx-js-style` (kẻ khung, tô nền header, xen kẽ dòng) và tự động fallback về `xlsx` Community nếu môi trường thiếu gói style.

---

## 2. CHUYÊN ĐỀ 6: THIẾT KẾ KIẾN TRÚC BẢO MẬT TỔNG THỂ & MÔ HÌNH AN TOÀN THÔNG TIN TRƯỜNG HỌC

### 2.1 Phân Tích Mô Hình An Toàn Thông Tin Trường Học (Threat Model)
Dữ liệu học đường có đặc thù phân cấp chặt chẽ theo vai trò và phạm vi lớp/học sinh. Trưởng nhóm xác định **4 mối đe dọa trọng tâm**:
1. **Leo thang đặc quyền (Broken Function Level Authorization)**: Học sinh hoặc GVBM gọi thẳng API của BGH (khóa sổ điểm, tạo lớp/môn, duyệt thanh toán).
2. **Truy cập trái phép dữ liệu chéo (IDOR / BOLA)**: GVCN lớp `10A1` sửa điểm danh/hồ sơ học sinh lớp `10A2`, hoặc Phụ huynh `HS001` xem bảng điểm/tạo checkout học phí của `HS002`.
3. **Chiếm dụng phiên & Giả mạo thanh toán**: Token JWT rò rỉ vẫn còn hiệu lực sau khi đổi mật khẩu; hoặc kẻ xấu giả lập callback Webhook để gạch nợ học phí khống.
4. **Tấn công tầng dữ liệu & Ghi đè đồng thời**: SQL Injection, xóa nhầm mất vĩnh viễn hồ sơ học bạ, hoặc 2 giáo viên cùng sửa một bản ghi làm mất dữ liệu của nhau.

### 2.2 Kiến Trúc Bảo Mật Đa Tầng (Defense in Depth)

```mermaid
flowchart TD
    Req["HTTP Request từ Client"] --> L1["Tầng 1: HTTP Biên & Network<br/>Helmet OWASP Headers · CORS (FRONTEND_URL) · Rate Limiter"]
    L1 --> L2["Tầng 2: Xác thực (Authentication)<br/>Stateless JWT (HS256) + Kiểm tra token_version"]
    L2 --> L3["Tầng 3: Phân quyền (RBAC + Scope)<br/>requireBGH · authorizeRoles(5 roles) · gvcnScopeMiddleware"]
    L3 --> L4["Tầng 4: Nghiệp vụ & Chữ ký số<br/>Validate [0.0..10.0] · SePay Webhook HMAC-SHA256 (timingSafeEqual)"]
    L4 --> L5["Tầng 5: Cơ sở dữ liệu & Kiểm toán<br/>Parameterized SQL ($1,$2) · Soft Delete (deleted_at) · Optimistic Lock (409) · Trigger audit_logs"]
```

- **Xác thực & Chống CSRF**: Hệ thống dùng **Stateless Bearer JWT** gửi qua Header `Authorization: Bearer <token>` (không dùng cookie session tự gửi), do đó miễn nhiễm với CSRF truyền thống; đồng thời cột `token_version` trong bảng `users` cho phép thu hồi ngay mọi token cũ khi đổi mật khẩu hoặc đăng xuất.
- **Chống BOLA/IDOR ở tầng Service & Middleware**:
  - `gvcnScopeMiddleware` khóa GVCN chỉ thao tác trong lớp chủ nhiệm.
  - `TuitionService.resolveStudentCodeForUser` tự động ánh xạ `studentCode` từ `parent_students` / `users` trên server, không tin cậy `studentCode` do client PH/HS tự gửi lên.
- **Bảo mật Quy trình Mã nguồn (`PBI-77`)**: Bật **CodeQL SAST**, **Dependabot Security Alerts**, và **Branch Protection** trên `main`.

---

## 3. CHUYÊN ĐỀ 7: TIÊU CHUẨN LƯU VẾT AN TOÀN THÔNG TIN GIÁO DỤC & KIẾN TRÚC CENTRALIZED AUDIT LOGGER

### 3.1 Định Hướng Tiêu Chuẩn Lưu Vết Trong Giáo Dục (5W1H + Immutability)
Điểm số và học bạ là dữ liệu pháp lý có giá trị lâu dài. Tiêu chuẩn lưu vết do Trưởng nhóm đặt ra gồm **3 nguyên tắc bất di bất dịch**:
1. **Đầy đủ ngữ cảnh 5W1H**: Mỗi bản ghi nhật ký phải trả lời đủ: *Ai thực hiện (`username`, `role`)*, *Hành động gì (`action`: `GRADE_UPDATE`, `LOCK_GRADEBOOK`, `DELETE_STUDENT`, `CHECKOUT_TUITION`, `UPDATE_PERMISSIONS`...)*, *Tác động bảng/bản ghi nào (`entity`, `entity_id`)*, *Giá trị trước → sau (`previous_value` → `new_value`)*, *Thời điểm & địa chỉ (`timestamp`, `ip_address`)*.
2. **Không thể sửa/xóa (Append-Only Immutability)**: Kể cả quản trị viên cao nhất hay người có quyền truy cập CSDL cũng không được sửa lịch sử điểm hoặc xóa dấu vết kiểm toán.
3. **Tách biệt & Không làm sập nghiệp vụ (Decoupled & Resilient)**: Lỗi ghi log phụ trợ không được làm treo luồng nhập điểm hay thanh toán.

### 3.2 Kiến Trúc Phân Hệ Centralized Audit Logger
- **Thiết kế tập trung ([AuditLogger.js](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/utils/AuditLogger.js))**:
  - Khởi tạo một cá thể `auditLogger` duy nhất tại Composition Root (`server.js`) và tiêm (inject) qua **Constructor DI** vào mọi Service cần ghi vết (`StudentService`, `GradeBookService`, `TuitionService`, `SettingsService`...).
  - Chuẩn hóa đầu vào tự động (hỗ trợ cả chữ ký đối tượng lẫn chữ ký tham số rời để tương thích ngược các module cũ).
- **Khóa bất biến tại PostgreSQL ([database/schema.sql](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/database/schema.sql))**:
  - Bảng `audit_logs` được bảo vệ bởi **Trigger `trg_audit_logs_no_update_delete`** (chặn mọi lệnh `UPDATE`, `DELETE`, `TRUNCATE` ở cả schema `public` và `v2_enterprise`).
- **Fallback an toàn**: Khi chưa có kết nối PostgreSQL, `AuditLogger` lưu vào `memoryLogs` trong RAM để các ca kiểm thử tự động vẫn xác minh được dấu vết đầy đủ.

---

## 4. CHUYÊN ĐỀ 8: CHIẾN LƯỢC KIỂM THỬ TỔNG THỂ (QA STRATEGY) & KẾ HOẠCH PHÂN PHỐI CA KIỂM THỬ

### 4.1 Thiết Lập Chiến Lược Kiểm Thử Đa Tầng (QA Strategy)
Trưởng nhóm thiết lập **Tháp Kiểm Thử 5 Tầng (5-Tier Testing Pyramid)** bảo đảm mọi thay đổi trước khi vào `main` đều được kiểm chứng tự động:

```mermaid
flowchart TB
    T5["Tầng 5: UAT Acceptance (15 Kịch bản phủ 43 Use Cases)"]
    T4["Tầng 4: Playwright E2E trên Chrome thật (23/23 PASS)"]
    T3["Tầng 3: Frontend Component Vitest & Vite Build (13/13 PASS + 692 modules)"]
    T2["Tầng 2: QA System Automation & Gap Detection (261/261 PASS)"]
    T1["Tầng 1: Backend Unit/DI (100/100 PASS) & Logic/Security TT22 (94/94 PASS)"]
    T1 --> T2 --> T3 --> T4 --> T5
```

1. **Nguyên tắc Cô lập & Tốc độ (Constructor DI + Mock)**: Tầng Unit Test chạy hoàn toàn bằng `node --test` không phụ thuộc DB/mạng, phản hồi dưới 1 giây.
2. **Nguyên tắc Kiểm toán Trung thực (`gapDetection.test.js`)**: Chủ động viết test quét mã nguồn để phát hiện các UI Gaps còn thiếu (đưa thành GitHub Issues `#10–#16`), tránh báo cáo ảo trước Hội đồng.
3. **Cổng Kiểm Soát Tự Động (CI Summary Gate)**: Tích hợp toàn bộ vào `.github/workflows/ci.yml`; nhánh `main` chỉ cho phép Merge PR khi **6/6 CI checks** xanh.

### 4.2 Kế Hoạch Phân Phối Ca Kiểm Thử Cho 5 Thành Viên

| Thành Viên | Phạm Vi Kiểm Thử Phụ Trách | Công Cụ & Lệnh Chạy | Số Lượng & Kết Quả Thực Tế |
| :--- | :--- | :--- | :---: |
| **Huỳnh Trung Tính** *(Member 3)* & **Võ Duy Bình** *(Member 1)* | Unit Test Clean Architecture DI, SePay QR & Webhook HMAC, Soft Delete & Optimistic Locking (`PBI-36`), CRUD Lớp/Môn (`PBI-44`), Middleware scope GVCN | `npm run test:backend` (`node --test src/tests/*.test.js`) | **100 / 100 PASS** |
| **Trần Quang Vinh** *(Member 4)* | Công thức Thông tư 22 (`tt22Calculator.js`), biên độ điểm `[0.0..10.0]`, RBAC 5 vai trò, Unit of Work ACID | `npm run test:security` | **94 / 94 PASS** |
| **Võ Hoàng Sơn** *(Member 2)* | Component UI React (`AttendancePage`, `GradebookPage`, `SystemSettingsPage`), Build Production Vite | `npx vitest run` & `npm run build` | **13 / 13 PASS** (692 modules) |
| **Nguyễn Minh Quốc Bảo** *(Member 5 - QA Lead)* | QA Automation Suite 43 Use Cases, Export Excel/PDF, Kiểm toán Gap (`gapDetection.test.js`), E2E Chrome Playwright, UAT Plan | `npm run test:qa`, `npm run test:gaps`, `npm run test:playwright` | **261 / 261 QA PASS** + **23 / 23 E2E PASS** |

---

### Kết luận Vai Trò Điều Phối Của Trưởng Nhóm / PM
Xuyên suốt 4 chuyên đề kỹ thuật (5, 6, 7, 8), Trưởng nhóm không chỉ chủ trì biên soạn báo cáo mà còn **định hướng kiến trúc tổng thể** (Export tập trung + Lazy Loading, Bảo mật 5 tầng + DI, Audit Logger bất biến bằng Trigger DB, Tháp kiểm thử 5 tầng gắn CI Summary Gate) giúp 5 thành viên phát triển song song mà vẫn ghép nối đồng bộ thành một hệ thống thống nhất, kiểm chứng được 100%.

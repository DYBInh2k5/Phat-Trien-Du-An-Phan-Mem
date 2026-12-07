# TỔNG QUAN TOÀN BỘ HỆ THỐNG HTQLLH DÀNH CHO TRƯỞNG NHÓM (LEADER / PM / BA MASTER DOSSIER)
## HỆ THỐNG QUẢN LÝ LỚP HỌC & HỌC VỤ THPT — EDUMANAGE PRO
### MÔN HỌC: PHÁT TRIỂN DỰ ÁN PHẦN MỀM (SW320DV01) — ĐẠI HỌC HOA SEN (HSU)

```text
================================================================================
TỆP TÀI LIỆU: docs/TONG_QUAN_TOAN_BO_HE_THONG_CHO_LEADER.md
MỤC ĐÍCH: BẢN BÁO CÁO TỔNG TƯ LỆNH DÀNH RIÊNG CHO TRƯỞNG NHÓM (PM / BA / LEADER - VÕ DUY BÌNH):
          - 1. Bảng điều khiển tiến độ tổng thể (Project Cockpit - Cập nhật Sprint 6).
          - 2. Quản trị Phạm vi, Backlog & Đồng bộ Jira / ClickUp / Trello / GitHub.
          - 3. Báo cáo năng lực & phạm vi phụ trách của 5 thành viên (RACI & Code Ownership).
          - 4. Bản đồ 10 Phân hệ chức năng, SePay QR, Soft Delete/Locking & Backlog còn lại.
          - 5. Kiến trúc hệ thống (Clean Architecture DI), CSDL hợp nhất (Neon) & Bảo mật CI/CD.
          - 6. Bộ lệnh vận hành, kiểm thử tự động (Backend + Frontend + QA + Playwright E2E).
          - 7. Cẩm nang phản biện chuyên sâu trước Hội đồng chấm đồ án HSU.
TÁC GIẢ TỔNG HỢP: Võ Duy Bình (Project Manager & Lead BA)
PHIÊN BẢN HỆ THỐNG: Release v1.5.0-final + Sprint 6 Updates (Commit main: c639e5e)
NGÀY CẬP NHẬT: 05/12/2026
================================================================================
```

---

## 1. BẢNG ĐIỀU KHIỂN DỰ ÁN DÀNH CHO PM / BA / LEADER (EXECUTIVE COCKPIT)

### 1.1 Thông Tin Tổng Quan & Các Kênh Quản Trị Trực Tuyến
- **Tên đề tài**: Hệ thống Quản lý Lớp học & Học vụ THPT (**HTQLLH / EduManage Pro**).
- **Khung pháp lý học vụ chuẩn hóa**: Đạt chuẩn **Thông tư 22/2021/TT-BGDĐT** (công thức ĐTBmhk chia 9, xếp loại 4 mức Tốt / Khá / Đạt / Chưa đạt, hạnh kiểm / rèn luyện).
- **Trưởng nhóm / PM / Lead BA**: **Võ Duy Bình** (`DYBInh2k5` — Email Jira: `bron@reputyze.asia`).
- **Kho lưu trữ kép (Dual-Remote Repositories — đã cấu hình `http.sslBackend openssl`)**:
  - **GitHub chính thức (`origin`)**: [https://github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem](https://github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem)
  - **Bitbucket song song (`bitbucket`)**: [https://bitbucket.org/codyisme27205/pt_da_pm](https://bitbucket.org/codyisme27205/pt_da_pm)
- **Hệ thống Quản trị GitHub Đầy Đủ (Đã chuẩn hóa & Bảo vệ nhánh `main`)**:
  - **Branch Protection (`main`)**: Bắt buộc qua **Pull Request** và xanh **CI Summary Gate (6/6 checks)**.
  - **GitHub Issues (`#10` $\to$ `#16`)**: Theo dõi công khai các UI Gaps, Tech Debt & Sprint 6 Cloud.
  - **GitHub Milestones**: `#1` (`Sprint 5: Hoàn thiện UI Gaps & Bugfixes`), `#2` (`Sprint 6: Cloud & Vercel Enterprise`), `#3` (`Backlog v2.0: Mở rộng nghiệp vụ`).
  - **GitHub Project Board v2**: [`HTQLLH - Sprint 5 & 6 Board`](https://github.com/users/DYBInh2k5/projects/7).
  - **GitHub Discussions & Wiki**: Bài hướng dẫn quy trình Git ([Discussions #18](https://github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem/discussions/18)) và 3 trang Wiki (`Home`, `Architecture`, `Git-Workflow`).
  - **GitHub Security & Automation**: `CodeQL Security Scan`, `Dependabot` (khóa Tailwind CSS v3 `^3.4.19`), `CODEOWNERS`, `ISSUE_TEMPLATE`, `PULL_REQUEST_TEMPLATE.md`, `SECURITY.md`, `CONTRIBUTING.md`.
- **Hệ thống Quản lý Dự án 3 Nền tảng (Đã đồng bộ chuẩn hóa)**:
  - **Jira Cloud Kanban (`KAN`)**: [https://reputyze-team-vx3aseym.atlassian.net/jira/software/projects/KAN/boards/2](https://reputyze-team-vx3aseym.atlassian.net/jira/software/projects/KAN/boards/2)
  - **ClickUp Workspace (`Group 2_PTDAPM`)**: [https://app.clickup.com/1100320000025585/v/s/1100320000109903](https://app.clickup.com/1100320000025585/v/s/1100320000109903)
  - **Trello Kanban Board (`gkdRNT57`)**: [https://trello.com/b/gkdRNT57/htqllh-hệ-thống-quản-lý-lớp-học-học-vụ-edumanage-pro](https://trello.com/b/gkdRNT57/htqllh-h%E1%BB%87-th%E1%BB%91ng-qu%E1%BA%A3n-l%C3%BD-l%E1%BB%9Bp-h%E1%BB%8Dc-h%E1%BB%8Dc-v%E1%BB%A5-edumanage-pro)
  - **Slide Thuyết Trình Canva**: [https://www.canva.com/d/75iOEEpReWqgOuN](https://www.canva.com/d/75iOEEpReWqgOuN)
- **Hạ tầng Đám mây Production (24/7)**:
  - **Frontend Web SPA (Vercel)**: [https://htqllh-frontend.vercel.app](https://htqllh-frontend.vercel.app)
  - **Backend REST API (Vercel)**: [https://htqllh-backend.vercel.app](https://htqllh-backend.vercel.app)
  - **CSDL Đám mây Neon Serverless (PostgreSQL 18 — `neondb`)**:
    - Schema `public` (v1 Production): **20/20 bảng** đang chạy ổn định, đã migrate thêm cột **`deleted_at` & `version` (`PBI-36`)** trên `students` và `grade_books` (`18` học sinh hoạt động, `264` bản ghi điểm, `5` lớp học, `18` môn học).
    - Schema `v2_enterprise` (v2 3NF + UUIDv7): **26 bảng + 10 Views + Trigger Append-only Audit** đã triển khai đầy đủ trên Neon.
  - **Dịch vụ Thanh toán & Email**: **SePay QR** (`https://qr.sepay.vn/img`) + Webhook SePay/payOS + Gmail SMTP (`binhvo20055@gmail.com`) + đồng bộ Google Calendar.

### 1.2 Chỉ Số Sức Khỏe Dự Án Hiện Tại (Cập nhật 05/12/2026)

| Chỉ số Quản trị Dự án | Giá trị Hiện tại | Ý nghĩa & Lưu ý cho Leader |
| :--- | :--- | :--- |
| **Tổng số PBI** | **77 PBIs** (`PBI-01` $\to$ `PBI-77`) | Đã đồng bộ đầy đủ trên Jira (`KAN`), ClickUp, Trello & CSV |
| **Use Cases đặc tả (SRS IEEE 830)** | **43 Use Cases** (5 Actors) | `BGH`, `GVCN`, `GV`, `HS`, `PH` |
| **Kiểm thử Backend (Node.js)** | **100/100 PASS** (`src/tests/*.test.js`) | Gồm Unit Test DI, SePay QR, Soft Delete & Optimistic Locking |
| **Kiểm thử QA Automation (Member 5)** | **261/261 PASS** (`unitTestingSuite.test.js`) | Đã bao phủ TT22, Export Excel/PDF, RBAC, UAT-06, E2E specs |
| **Kiểm thử & Build Frontend** | **Vite build (692 modules) + 13/13 Vitest PASS** | Đã khóa Tailwind CSS v3 (`^3.4.19`) qua PR `#51` |
| **Kiểm thử E2E Trình duyệt** | **Playwright E2E: 23/23 PASS (100%)** | Chạy trực tiếp trên Google Chrome (`members/member5_Modules_QA/playwright/`) |
| **Tệp CSDL Duy Nhất** | **`database/schema.sql`** | Hợp nhất `public` (20 bảng + PBI-36) và `v2_enterprise` (26 bảng + 10 Views) |
| **Kiến trúc Backend** | **Clean Architecture 4 Tầng (Constructor DI)** | **`KAN-192` (`PBI-75`) đã Done 100%** |

---

## 2. NHỮNG ĐIỀU PM / BA / LEADER BẮT BUỘC PHẢI NẮM VỮNG

Là người điều phối chung (PM), phân tích nghiệp vụ (BA) và chịu trách nhiệm bảo vệ tổng thể (Leader), bạn cần kiểm soát **3 trụ cột** sau:

### 2.1 Trụ cột 1: Phạm vi Nghiệp vụ & Pháp lý (BA)
1. **Quy chế Thông tư 22/2021/TT-BGDĐT**:
   - ĐTBmhk tính theo công thức trọng số: $\frac{\sum \text{ĐĐGtx} + 2 \times \text{ĐĐGgk} + 3 \times \text{ĐĐGck}}{\text{Số ĐĐGtx} + 5}$ (mẫu chia 9 với 4 cột thường xuyên hệ số 1, giữa kỳ 2, cuối kỳ 3).
   - Xếp loại 4 mức: **Tốt, Khá, Đạt, Chưa đạt**.
   - Điểm danh 2 cấp (UAT-06): **GVCN điểm danh sĩ số đầu giờ (`period = 0`)**, **GVBM điểm danh theo tiết (`period = 1..10`)** với 4 trạng thái (`PRESENT`, `EXCUSED`, `UNEXCUSED`, `LATE`).
   - Nhật ký rèn luyện (`conduct_records` — `KAN-177`): Ghi nhận Khen thưởng (`REWARD`) / Vi phạm (`VIOLATION`) làm căn cứ đánh giá Hạnh kiểm cuối kỳ.
2. **Thanh toán Học phí SePay QR (`PBI-76` / `KAN-193`)**:
   - Đã chuyển mặc định từ `img.vietqr.io` và QR Demo Sandbox (`qrserver.com`) sang **SePay QR** (`https://qr.sepay.vn/img?acc=...&bank=...&amount=...&des=...&template=compact`) trong `vietQrHelper.js`, `TuitionService.js`, `TuitionController.js` và `VietQrPaymentModal.jsx`.
   - Hỗ trợ tự động gạch nợ qua Webhook SePay/payOS (chữ ký HMAC-SHA256) và giữ chế độ QR Demo Sandbox ở tab phụ để kiểm thử 0đ.
3. **An toàn Dữ liệu: Soft Delete & Optimistic Locking (`PBI-36` / `KAN-153`)**:
   - Xóa học sinh (`DELETE /api/students/:id`) không xóa vật lý mà đánh dấu `deleted_at = NOW(), status = 'INACTIVE'`, bảo toàn 100% lịch sử học bạ/điểm danh/học phí; hỗ trợ `restoreById`.
   - Cập nhật hồ sơ học sinh và sổ điểm kiểm tra cột `version` (`Optimistic Locking`); nếu có người khác sửa trước đó sẽ chặn và trả về **HTTP 409 Conflict (`OPTIMISTIC_LOCK_CONFLICT`)**.

### 2.2 Trụ cột 2: Các Hạng mục Đã Hoàn Thành Mới Nhất (Done — `02–05/12/2026`)
- **`KAN-192` (`PBI-75`)** *(Huỳnh Trung Tính)*: Hoàn tất chuẩn hóa **Dependency Rule Clean Architecture** (Constructor DI + Composition Root `server.js`, dọn SQL rò rỉ, chuyển Unit Tests sang DI).
- **`KAN-193` (`PBI-76`)** *(Huỳnh Trung Tính — PR `#60`)*: Chuyển tạo mã QR học phí mặc định sang **SePay QR** (`qr.sepay.vn`).
- **`KAN-194` (`PBI-77`)** *(Võ Duy Bình — PR `#19`, `#51`)*: Chuẩn hóa toàn bộ tính năng GitHub (Issues `#10–#16`, Milestones, Discussions `#18`, Wiki, Project Board, CodeQL, Dependabot, Templates) & sửa lỗi CI Build Tailwind CSS v3.
- **`KAN-153` (`PBI-36`)** *(Võ Duy Bình — PR `#61`)*: Soft Delete (`deleted_at`, `restoreById`) & Optimistic Locking (`version`, HTTP `409`) + đã migrate trực tiếp lên **Neon PostgreSQL**.
- **`KAN-161` (`PBI-44`)** *(Võ Duy Bình — PR `#62`)*: Bổ sung CRUD Lớp học & Môn học (`PUT/DELETE /api/classes/:id`, `/api/subjects/:id`, `ClassesSubjectsTab.jsx` trong `SystemSettingsPage.jsx`) & Xuất Excel Chuyên cần trên `BGHAttendanceMonitorPage.jsx` và `AttendancePage.jsx`.

### 2.3 Trụ cột 3: Kiến trúc Kỹ thuật & Cơ sở dữ liệu
1. **Kiến trúc Backend (Clean Architecture 4 Tầng — DI 100%)**:
   - **Tầng 1 — Domain Entities (`src/entities/`)**: `Tuition.js`, `GradeBook.js` — tinh khiết, chứa quy tắc miền cốt lõi.
   - **Tầng 2 — Application Use Cases (`src/services/`)**: Nhận Repositories, `UnitOfWork`, `AuditLogger`, `EmailGateway` qua **Constructor DI**.
   - **Tầng 3 — Interface Adapters (`src/controllers/`, `src/repositories/`, `src/middleware/`)**: Controllers mỏng; Repositories đóng gói SQL tham số hóa (`$1, $2`) + In-Memory Fallback.
   - **Tầng 4 — Composition Root (`server.js`)**: Khởi tạo và tiêm toàn bộ phụ thuộc từ ngoài vào trong.
2. **Cơ sở dữ liệu Hợp nhất Duy Nhất (`database/schema.sql`)**:
   - **Phần I (`public`)**: 20 bảng Production v1 (đã có `deleted_at` và `version` cho `students`, `grade_books`).
   - **Phần II (`v2_enterprise`)**: 26 bảng chuẩn 3NF + `UUIDv7` + 10 Views + Trigger `audit_logs` bất biến.

---

## 3. BÁO CÁO PHẠM VI PHỤ TRÁCH CỦA 5 THÀNH VIÊN (RACI & CODE OWNERSHIP)

| STT | Thành viên | Vai trò | Mảng Phụ trách Chính & Kết quả Đạt được | Tệp Mã nguồn / Tài liệu Đại diện |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Võ Duy Bình** | **PM & Lead BA** (Trưởng nhóm) | Quản trị Jira (`KAN`) / ClickUp / Trello / GitHub; gộp `database/schema.sql` & đẩy Neon; Gmail SMTP + Google Calendar; hoàn thành **PBI-77** (GitHub/CI), **PBI-36** (Soft Delete & Locking), **PBI-44** (CRUD Lớp/Môn & Xuất Excel Chuyên cần). | [`docs/TONG_QUAN_TOAN_BO_HE_THONG_CHO_LEADER.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/TONG_QUAN_TOAN_BO_HE_THONG_CHO_LEADER.md)<br>[`members/member2_Frontend/src/components/ClassesSubjectsTab.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/components/ClassesSubjectsTab.jsx)<br>[`database/schema.sql`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/database/schema.sql) |
| **2** | **Võ Hoàng Sơn** | **Dev Frontend Lead** | React 18 + Vite + Tailwind CSS v3 SPA (5 Portals); Layout Navy HSU Enterprise (`AppLayout.jsx`); BGH Dashboard Recharts; Sổ điểm Spreadsheet + Import Excel; `ProfilePage` & `ErrorBoundary`. | [`members/member2_Frontend/src/components/layout/AppLayout.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/components/layout/AppLayout.jsx)<br>[`members/member2_Frontend/src/pages/gv/GradebookPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/gv/GradebookPage.jsx) |
| **3** | **Huỳnh Trung Tính** | **Dev Backend & DBA Lead** | Express REST API (Clean Architecture DI); `pg.Pool` + In-Memory Fallback; điểm danh 2 cấp UAT-06; **PBI-75** (Constructor DI); **PBI-76** (SePay QR `qr.sepay.vn` + Webhook HMAC). | [`members/member3_Backend_DB/school-management-nodejs/server.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/server.js)<br>[`members/member3_Backend_DB/school-management-nodejs/src/utils/vietQrHelper.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/utils/vietQrHelper.js) |
| **4** | **Trần Quang Vinh** | **Core Logic & Security Lead** | Thuật toán Thông tư 22 (`tt22Calculator.js`); Stateless JWT & RBAC 5 Roles; Unit of Work ACID; chống trùng lịch TKB (`409 Conflict`); Schema v2 Enterprise (26 bảng 3NF + Draw.io ERD). | [`members/member4_Logic_Security/tt22Calculator.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member4_Logic_Security/tt22Calculator.js)<br>[`members/member4_Logic_Security/rbacMiddleware.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member4_Logic_Security/rbacMiddleware.js)<br>[`database/HTQLLH_ERD.drawio`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/database/HTQLLH_ERD.drawio) |
| **5** | **Nguyễn Minh Quốc Bảo** | **QA/QC Lead & Export Engine** | Động cơ xuất Excel (`SheetJS` + `xlsx-js-style`) & PDF (`jsPDF`); bộ QA Unit Testing Suite (261 ca); `gapDetection.test.js`; bộ **Playwright E2E (23/23 PASS 100%)**; CI/CD `.github/workflows/ci.yml`. | [`members/member5_Modules_QA/exportEngine.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member5_Modules_QA/exportEngine.js)<br>[`members/member5_Modules_QA/tests/unitTestingSuite.test.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member5_Modules_QA/tests/unitTestingSuite.test.js) |

---

## 4. BẢN ĐỒ 10 PHÂN HỆ CHỨC NĂNG & BACKLOG CÒN LẠI

### 4.1 10 Phân hệ Cốt lõi (Đã vận hành End-to-End)
1. **Module 1 — Xác thực & RBAC**: Đăng nhập JWT 24h + 1-Click Demo Login 5 vai trò + Đổi mật khẩu (`token_version`) + Quên/Đặt lại mật khẩu qua Gmail SMTP.
2. **Module 2 — Học sinh, Lớp học & Môn học**: CRUD Học sinh (kèm **Soft Delete `deleted_at` & Optimistic Locking `version`**), phân trang server-side, Import/Export Excel, **CRUD Lớp học & Môn học đầy đủ (`ClassesSubjectsTab.jsx`)**.
3. **Module 3 — Thời khóa biểu & Lịch thi**: Ma trận TKB tuần, chống xung đột Giáo viên/Phòng (`HTTP 409`), Lịch thi thật từ DB (`/api/exams`) + xuất Excel + đồng bộ Google Calendar.
4. **Module 4 — Điểm danh 2 cấp (UAT-06)**: GVCN đầu giờ (`period=0`), GVBM theo tiết (`period=1..10`), 4 trạng thái + `late_minutes`, Dashboard 4 KPI + Recharts + **Xuất Excel Chuyên cần BGH/GVCN**.
5. **Module 5 — Sổ điểm Thông tư 22 & Rèn luyện**: Spreadsheet nhập điểm, Import Excel, tính ĐTBmhk chia 9, xếp loại 4 mức, khóa sổ 4 bước (`OPEN/DRAFT -> SUBMITTED -> APPROVED -> LOCKED`), nhật ký rèn luyện (`conduct_records`).
6. **Module 6 — Giao dịch ACID & Clean Architecture DI**: `pg.Pool` (20 clients), Unit of Work (`BEGIN/COMMIT/ROLLBACK`), In-Memory Fallback, Constructor DI 100% tại `server.js`.
7. **Module 7 — Nhật ký Kiểm toán & An toàn**: Bảng `audit_logs` bất biến (Trigger chặn `UPDATE`/`DELETE`/`TRUNCATE`), `AuditLogsPage` cho BGH, Prepared Statements `$1, $2`, CodeQL SAST.
8. **Module 8 — Sổ liên lạc & Thông báo**: Cổng Phụ huynh tra cứu điểm/chuyên cần/rèn luyện, nộp đơn xin nghỉ phép online, nhắn tin GVCN, BGH Broadcast & `read-all`.
9. **Module 9 — Học phí & SePay QR**: Sinh **SePay QR** (`https://qr.sepay.vn/img`) làm mặc định + Webhook SePay/payOS HMAC-SHA256 + tự động polling + biên lai PDF & Email.
10. **Module 10 — Export & Kiểm thử QA**: Xuất Excel (`xlsx-js-style`), PDF (`jsPDF`), Backend **100/100**, QA **261/261**, Frontend **13/13**, Playwright E2E **23/23**.

### 4.2 Danh Sách Backlog Còn Lại (Theo GitHub Issues `#10–#16`, Jira & ClickUp)
Leader theo dõi rõ **8 task còn lại của Võ Duy Bình** và các UI Gaps mở rộng cho giai đoạn tiếp theo:
- **8 tasks còn lại của Võ Duy Bình (`To Do` / `Idea`)**:
  - Nghiệp vụ & UI: **`PBI-48`** (`KAN-165` — Xếp loại TT22 từng môn + Đ/CĐ & Tổng kết Cả Năm `(HK1+2×HK2)/3`), **`PBI-55`** (`KAN-172` — Chuẩn hóa UI Component tái sử dụng & Widget lịch BGH), **`PBI-58`** (`KAN-175` — Chuyển lớp & Kết chuyển Lên lớp hàng loạt).
  - Sprint 6 Cloud (Vercel Enterprise): **`PBI-70`** (`KAN-187` — Vercel Speed Insights), **`PBI-71`** (`KAN-188` — Vercel Cron Jobs), **`PBI-72`** (`KAN-189` — Vercel Blob Storage), **`PBI-73`** (`KAN-190` — Vercel AI SDK Gemini), **`PBI-74`** (`KAN-191` — Upstash Redis Caching & Rate Limiting).
- **UI Gaps / Backlog nhóm khác (`GitHub Issues #10–#15`)**:
  - `#10` (`PBI-68`): UI BGH duyệt/từ chối thanh toán học phí.
  - `#11` (`PBI-46`): Bảng PostgreSQL `grade_review_requests` & UI duyệt đơn phúc khảo.
  - `#12` (`PBI-52` & `PBI-48`): Nối nút gửi phiếu điểm Email & nút tính lại GPA lên UI.
  - `#13` (`PBI-43`): Modal CRUD Khoản thu học phí trên `BGHTuitionPage.jsx` *(phần Lớp/Môn của `PBI-44` đã hoàn thành trong PR `#62`)*.
  - `#14`: Đồng bộ `ConductRecordRepository.js` & `ExamRepository.js` sang instance method chuẩn DI.
  - `#15`: Các nghiệp vụ mở rộng v2.0 (`PBI-53`, `PBI-56`, `PBI-57`, `PBI-62`).

---

## 5. TOÀN CẢNH CÂY MÃ NGUỒN & QUY TRÌNH GIT / CI-CD

### 5.1 Cây Thư Mục Thực Tế (Cập nhật 05/12/2026)

```text
PT_DA_PM/
├── .github/
│   ├── CODEOWNERS                     # Tự động gán reviewer cho PR vào main
│   ├── dependabot.yml                 # Quét bảo mật npm/Actions (chặn Tailwind v4)
│   ├── PULL_REQUEST_TEMPLATE.md       # Mẫu PR chuẩn kiểm tra AGENTS.md & CI
│   ├── ISSUE_TEMPLATE/                # Form báo lỗi & đề xuất tính năng
│   └── workflows/
│       ├── ci.yml                     # CI Pipeline (Backend, QA, Frontend, E2E, Docker, Summary Gate)
│       └── codeql.yml                 # CodeQL SAST Security Scan (JS/TS)
├── AGENTS.md                          # Quy định dự án (1 file DB, Dual-Push, Chú thích tiếng Việt)
├── CONTRIBUTING.md                    # Hướng dẫn nhánh/PR cho thành viên
├── SECURITY.md                        # Chính sách bảo mật dự án
├── BrainStorm/                        # Nhật ký tiến độ Week1 -> Week15.md
├── CHUYENDE/                          # 8 Chuyên đề kỹ thuật (.docx)
├── database/
│   ├── schema.sql                     # << TỆP CSDL DUY NHẤT (v1 public + PBI-36 + v2_enterprise) >>
│   ├── ERD.md                         # Đặc tả ERD 20 bảng v1 & 26 bảng v2
│   └── HTQLLH_ERD.drawio              # Sơ đồ ERD Draw.io trực quan (26 thực thể)
├── docs/                              # SRS, Use Cases, RTM, API, Backlog CSV, Leader Dossier
├── members/
│   ├── member1_PM_BA/                 # Script đồng bộ Jira/ClickUp & quản lý PM/BA
│   ├── member2_Frontend/              # React 18 + Vite + Tailwind CSS v3 (5 Portals)
│   ├── member3_Backend_DB/
│   │   └── school-management-nodejs/  # Node.js Express Backend (Clean Architecture DI)
│   ├── member4_Logic_Security/        # Logic TT22, RBAC, UoW & Tài liệu thiết kế Schema v2
│   └── member5_Modules_QA/            # Export Engine, QA Unit Tests, gapDetection & Playwright E2E
├── package.json                       # Root workspace scripts
├── timeline.md                        # Lộ trình 15 tuần
└── README.md                          # Trang chủ dự án
```

### 5.2 Quy Trình Làm Việc Với Branch Protection Trên `main`
1. Tuyệt đối không push trực tiếp lên `main` — mọi thay đổi phải đi qua nhánh tính năng (`feat/...`, `fix/...`) và mở **Pull Request** vào `main`.
2. Đợi **CI Summary Gate (6/6 checks xanh)** và **CodeQL** hoàn tất rồi mới **Merge pull request**.
3. Sau khi merge trên GitHub, chạy `git pull origin main` và `git push bitbucket main` để 2 remote luôn đồng bộ.

---

## 6. BỘ LỆNH VẬN HÀNH & KIỂM THỬ DÀNH CHO LEADER

```powershell
# 1. Khởi động toàn bộ Frontend + Backend local
npm run dev
# Frontend: http://localhost:5173 | Backend: http://localhost:8081/api/health

# 2. Chạy toàn bộ Unit & QA Tests
npm test
npm run test:backend
npm run test:security
npm run test:qa

# 3. Chạy kiểm tra Frontend build & Vitest
cd members/member2_Frontend; npm run build; npx vitest run

# 4. Chạy kiểm tra khoảng trống chức năng (Gap Detection)
node members/member5_Modules_QA/tests/gapDetection.test.js

# 5. Chạy bộ Playwright E2E (23/23 tests trên Chrome)
cd members/member5_Modules_QA && npx playwright test

# 6. Kéo code mới từ GitHub & đồng bộ sang Bitbucket
git pull origin main
git push bitbucket main
```

---

## 7. CẨM NANG TRẢ LỜI PHẢN BIỆN TRƯỚC HỘI ĐỒNG CHẤM ĐỒ ÁN

### Câu 1: "Hệ thống tính điểm và xếp loại học sinh theo Thông tư 22 như thế nào?"
> *"Dạ thưa Thầy/Cô, hệ thống tuân thủ đúng Điều 9 và Điều 10 Thông tư 22/2021/TT-BGDĐT: ĐTBmhk tính theo công thức trọng số (Miệng 1, 15p 1, 1 tiết 2, Giữa kỳ 2, Cuối kỳ 3) và xếp loại 4 mức **Tốt, Khá, Đạt, Chưa đạt**. Toàn bộ thuật toán được cô lập trong [`tt22Calculator.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member4_Logic_Security/tt22Calculator.js) và được kiểm thử tự động 100%."*

### Câu 2: "Kiến trúc Backend của nhóm là Clean Architecture đúng không? Nhóm áp dụng Dependency Rule như thế nào?"
> *"Dạ thưa Thầy/Cô, hệ thống Backend của nhóm áp dụng **Clean Architecture 4 tầng** theo đúng **Dependency Rule** (đã hoàn tất ở `PBI-75` / `KAN-192`):  
> 1. **Domain Entities (`src/entities/`)**: Hoàn toàn độc lập, không import framework hay database.  
> 2. **Application Use Cases (`src/services/`)**: Chỉ xử lý nghiệp vụ Thông tư 22 và quy trình nhà trường, nhận Repositories, Unit of Work và Email Gateway qua **Constructor Dependency Injection (DI)**.  
> 3. **Interface Adapters (`src/controllers/`, `src/repositories/`)**: Controller chỉ nhận/trả HTTP JSON; Repository đóng gói 100% câu lệnh SQL tham số hóa `$1, $2` kèm cơ chế In-Memory Fallback, **Soft Delete (`deleted_at`)** và **Optimistic Locking (`version`)**.  
> 4. **Composition Root (`server.js`)**: Nơi duy nhất ở vòng ngoài cùng khởi tạo và tiêm phụ thuộc từ ngoài vào trong."*

### Câu 3: "Hệ thống xử lý thanh toán học phí trực tuyến và chống xung đột dữ liệu như thế nào?"
> *"Dạ thưa Thầy/Cô, phân hệ học phí sử dụng **SePay QR** (`https://qr.sepay.vn/img`) kết hợp chữ ký HMAC-SHA256 khi nhận Webhook SePay/payOS và cơ chế Idempotency chống cộng tiền trùng lặp. Về an toàn dữ liệu, nhóm áp dụng **Soft Delete (`deleted_at`)** bảo toàn lịch sử học bạ và **Optimistic Locking (`version`, HTTP 409 Conflict)** ngăn hai người dùng ghi đè dữ liệu của nhau."*

### Câu 4: "Những tính năng nào nhóm đã làm xong hoàn toàn và những tính năng nào là định hướng mở rộng?"
> *"Dạ, nhóm sử dụng công cụ kiểm toán tự động [`gapDetection.test.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member5_Modules_QA/tests/gapDetection.test.js) và GitHub Issues (`#10–#16`) để theo dõi minh bạch: toàn bộ 10 phân hệ cốt lõi (đăng nhập RBAC 5 vai trò, sổ điểm TT22 + Import Excel, điểm danh 2 cấp + Xuất Excel, CRUD Lớp/Môn, lịch thi thật, nhật ký rèn luyện, thanh toán SePay QR, Soft Delete/Optimistic Locking, xuất Excel/PDF, audit log bất biến) đã chạy End-to-End 100% và vượt qua 100/100 Backend, 261/261 QA, 13/13 Frontend Vitest và 23/23 Playwright E2E. Các hạng mục mở rộng như AI Chatbot Gemini, Redis Cache, Vercel Cron hay kết chuyển lên lớp hàng loạt nằm trong Sprint 6 (`PBI-70` $\to$ `PBI-74`) trên Jira/ClickUp/GitHub."*

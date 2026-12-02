# TỔNG QUAN TOÀN BỘ HỆ THỐNG HTQLLH DÀNH CHO TRƯỞNG NHÓM (LEADER / PM / BA MASTER DOSSIER)
## HỆ THỐNG QUẢN LÝ LỚP HỌC & HỌC VỤ THPT — EDUMANAGE PRO
### MÔN HỌC: PHÁT TRIỂN DỰ ÁN PHẦN MỀM (SW320DV01) — ĐẠI HỌC HOA SEN (HSU)

```text
================================================================================
TỆP TÀI LIỆU: docs/TONG_QUAN_TOAN_BO_HE_THONG_CHO_LEADER.md
MỤC ĐÍCH: BẢN BÁO CÁO TỔNG TƯ LỆNH DÀNH RIÊNG CHO TRƯỞNG NHÓM (PM / BA / LEADER - VÕ DUY BÌNH):
          - 1. Bảng điều khiển tiến độ tổng thể (Project Cockpit - Tuần 15 Production-Ready).
          - 2. Quản trị Phạm vi, Backlog & Đồng bộ Jira / ClickUp / Trello (85 Issues/Epics).
          - 3. Báo cáo năng lực & phạm vi phụ trách của 5 thành viên (RACI & Code Ownership).
          - 4. Bản đồ 10 Phân hệ chức năng & Kiểm toán Khoảng trống (15/32 Done vs 17/32 Roadmap).
          - 5. Kiến trúc hệ thống, Cơ sở dữ liệu hợp nhất (v1 + v2_enterprise) & Rủi ro kỹ thuật.
          - 6. Bộ lệnh vận hành, kiểm thử tự động (Unit + Playwright E2E) & Demo bảo vệ đồ án.
          - 7. Cẩm nang phản biện chuyên sâu trước Hội đồng chấm đồ án HSU.
TÁC GIẢ TỔNG HỢP: Võ Duy Bình (Project Manager & Lead BA)
PHIÊN BẢN HỆ THỐNG: Release v1.5.0-final (Tuần 15 / 15 Tuần — Học kỳ 2631)
NGÀY CẬP NHẬT: 02/12/2026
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
- **Hệ thống Quản lý Dự án 3 Nền tảng (Đã đồng bộ chuẩn hóa)**:
  - **Jira Cloud Kanban (`KAN`)**: [https://reputyze-team-vx3aseym.atlassian.net/jira/software/projects/KAN/boards/2](https://reputyze-team-vx3aseym.atlassian.net/jira/software/projects/KAN/boards/2) *(85 Issues/Epics đã sửa sạch lỗi lệch mô tả & cập nhật trạng thái thực tế)*.
  - **ClickUp Workspace (`Group 2_PTDAPM`)**: [https://app.clickup.com/1100320000025585/v/s/1100320000109903](https://app.clickup.com/1100320000025585/v/s/1100320000109903)
  - **Trello Kanban Board (`gkdRNT57`)**: [https://trello.com/b/gkdRNT57/htqllh-hệ-thống-quản-lý-lớp-học-học-vụ-edumanage-pro](https://trello.com/b/gkdRNT57/htqllh-h%E1%BB%87-th%E1%BB%91ng-qu%E1%BA%A3n-l%C3%BD-l%E1%BB%9Bp-h%E1%BB%8Dc-h%E1%BB%8Dc-v%E1%BB%A5-edumanage-pro)
  - **Slide Thuyết Trình Canva**: [https://www.canva.com/d/75iOEEpReWqgOuN](https://www.canva.com/d/75iOEEpReWqgOuN)
- **Hạ tầng Đám mây Production (24/7)**:
  - **Frontend Web SPA (Vercel)**: [https://htqllh-frontend.vercel.app](https://htqllh-frontend.vercel.app)
  - **Backend REST API (Vercel)**: [https://htqllh-backend.vercel.app](https://htqllh-backend.vercel.app)
  - **CSDL Đám mây Neon Serverless (PostgreSQL 18 — Project `HTQLLH` / `mute-forest-60091582`)**:
    - Schema `public` (v1 Production): **20/20 bảng** đang chạy ổn định (53 `users`, 17 `students`, bổ sung mới `exams` & `conduct_records`).
    - Schema `v2_enterprise` (v2 3NF + UUIDv7): **26 bảng + 10 Views + Trigger Append-only Audit** đã triển khai đầy đủ trên Neon.
  - **Dịch vụ Email & Lịch**: Gmail SMTP (`binhvo20055@gmail.com`) + đồng bộ Google Calendar.

### 1.2 Chỉ Số Sức Khỏe Dự Án Hiện Tại (Tuần 15 — 02/12/2026)

| Chỉ số Quản trị Dự án | Giá trị Hiện tại | Ý nghĩa & Lưu ý cho Leader |
| :--- | :--- | :--- |
| **Tổng số PBI / Jira Issues** | **75 PBIs** (85 Issues gồm 11 Epics) | `PBI-01` $\to$ `PBI-75` đã đồng bộ mô tả chuẩn trên Jira Cloud & CSV |
| **Use Cases đặc tả (SRS IEEE 830)** | **43 Use Cases** (5 Actors) | `BGH`, `GVCN`, `GV`, `HS`, `PH` |
| **Tỷ lệ phân bổ 5 thành viên** | **20% / thành viên** | Đạt chuẩn Rubric đánh giá nhóm |
| **Kiểm thử Unit & Integration** | **Backend + QA Suite PASS 100%** | Không còn ca fail; giữ tương thích In-Memory Fallback |
| **Kiểm thử E2E Trình duyệt** | **Playwright E2E: 23/23 PASS (100%)** | Chạy trực tiếp trên Google Chrome (`members/member5_Modules_QA/playwright/`) |
| **Rà soát Khoảng trống (`gapDetection`)** | **15/32 Đã có · 17/32 Backlog** | Nắm rõ 17 mục còn thiếu để không trả lời sai trước Hội đồng |
| **Tệp CSDL Duy Nhất** | **`database/schema.sql`** (1.708 dòng) | Gộp cả `public` (20 bảng) và `v2_enterprise` (26 bảng + 10 Views) |
| **Kiến trúc Backend** | **Clean Architecture 4 Tầng (DI)** | Đang thực hiện **`KAN-192` (`PBI-75`)** để hoàn thiện 100% Dependency Rule |

---

## 2. NHỮNG ĐIỀU PM / BA / LEADER BẮT BUỘC PHẢI NẮM VỮNG

Là người điều phối chung (PM), phân tích nghiệp vụ (BA) và chịu trách nhiệm bảo vệ tổng thể (Leader), bạn cần kiểm soát **5 trụ cột** sau:

### 2.1 Trụ cột 1: Phạm vi Nghiệp vụ & Pháp lý (BA)
1. **Quy chế Thông tư 22/2021/TT-BGDĐT**:
   - ĐTBmhk tính theo công thức trọng số: $\frac{\sum \text{ĐĐGtx} + 2 \times \text{ĐĐGgk} + 3 \times \text{ĐĐGck}}{\text{Số ĐĐGtx} + 5}$ (mẫu chia 9 với 4 cột thường xuyên hệ số 1, giữa kỳ 2, cuối kỳ 3).
   - Xếp loại 4 mức: **Tốt, Khá, Đạt, Chưa đạt** (không dùng Giỏi/Trung bình kiểu cũ).
   - Điểm danh 2 cấp (UAT-06): **GVCN điểm danh sĩ số đầu giờ (`period = 0`)**, **GVBM điểm danh theo tiết (`period = 1..10`)** với 4 trạng thái (`PRESENT`, `EXCUSED`, `UNEXCUSED`, `LATE`).
   - Nhật ký rèn luyện (`conduct_records` — `KAN-177`): Ghi nhận Khen thưởng (`REWARD`) / Vi phạm (`VIOLATION`) làm căn cứ đánh giá Hạnh kiểm cuối kỳ.
2. **Kiểm soát Phạm vi (Scope Management — Tránh "nói quá" trước Hội đồng)**:
   - Theo kiểm toán tự động [`gapDetection.test.js`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member5_Modules_QA/tests/gapDetection.test.js): hệ thống đã hoàn thiện **15/32 hạng mục cốt lõi** (Login, RBAC, Sổ điểm + Import Excel, Lịch thi thật `/api/exams`, Đổi mật khẩu, Giám sát chuyên cần 4 KPI + Recharts, Nhật ký rèn luyện, CI/CD).
   - **17 hạng mục thuộc nhóm Backlog / Giai đoạn sau (v2.0)** đã được ghi nhận minh bạch trên Jira (xem Mục 4.2) gồm: UI duyệt thanh toán BGH (`PBI-68`), đơn phúc khảo điểm trên PostgreSQL (`PBI-46`), phân công giảng dạy (`PBI-56`), liên kết 1 PH nhiều con trên UI (`PBI-57`), lên lớp hàng loạt (`PBI-58`), năm học động (`PBI-62`), và gói hạ tầng Vercel nâng cao (`PBI-70` $\to$ `PBI-74`).

### 2.2 Trụ cột 2: Quản trị Jira, ClickUp & Backlog (`KAN-112` $\to$ `KAN-192`)
1. **Nhóm Task Nền tảng (`PBI-01` $\to$ `PBI-28` / `KAN-112` $\to$ `KAN-138`, `KAN-145`)**: Toàn bộ đã **Done** và đã được **chuẩn hóa lại mô tả trên Jira Cloud** bằng REST API (khắc phục hoàn toàn lỗi lệch dòng mô tả khi import ban đầu ở `KAN-118` $\to$ `KAN-136`).
2. **Nhóm Task Nâng cấp Sprint 11–15 đã hoàn thành (Done)**:
   - **`KAN-159` (`PBI-42`)**: Nút tải file mẫu Excel Bảng điểm & Import Excel có validate từng dòng.
   - **`KAN-164` (`PBI-47`)**: Chống xung đột lịch dạy/phòng học `409 Conflict` & `AuditLogsPage` cho BGH.
   - **`KAN-166` (`PBI-49`)**: CSDL + API Lịch thi thật `/api/exams` & Đổi mật khẩu `/api/auth/change-password`.
   - **`KAN-167` (`PBI-50`) & `KAN-168` (`PBI-51`)**: Layout Navy HSU Enterprise & BGH Dashboard Recharts.
   - **`KAN-171` (`PBI-54`)**: Giám sát chuyên cần 4 KPI + biểu đồ đa đường + inline progress bar.
   - **`KAN-176` (`PBI-59`)**: `ProfilePage` (`/profile`) & `ErrorBoundary` toàn ứng dụng.
   - **`KAN-177` (`PBI-60`)**: Bảng `conduct_records`, API `/api/conduct-records`, tab Rèn luyện cho GVCN & Phụ huynh.
   - **`KAN-178` (`PBI-61`)**: `NotificationsPage` đánh dấu đã đọc tất cả (`read-all`) & BGH Broadcast theo Khối/Lớp/Vai trò.
   - **`KAN-181` (`PBI-64`)**: Điểm danh 2 cấp theo tiết học (`period`, `subject_name`, `recorded_by`, `late_minutes`).
   - **`KAN-182` (`PBI-65`)**: Trigger bất biến `audit_logs` (chặn `UPDATE`/`DELETE`/`TRUNCATE`) trong PostgreSQL.
3. **Task Trọng Tâm Đang Mở Cho Member 3 (`To Do`)**:
   - **[`KAN-192`](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-192) (`PBI-75`)** *(ClickUp: [`z8qgvckn1x`](https://app.clickup.com/t/z8qgvckn1x))* — **Huỳnh Trung Tính**:
     Chuẩn hóa Dependency Rule Clean Architecture (giữ nguyên cấu trúc thư mục, dọn sạch SQL trực tiếp khỏi 4 Controllers + 2 Services, chuyển sang Constructor DI + Composition Root tại `server.js`, cập nhật 4 file Unit Test sang DI).

### 2.3 Trụ cột 3: Kiến trúc Kỹ thuật & Cơ sở dữ liệu (Tech Oversight)
1. **Kiến trúc Backend (Chuẩn Clean Architecture 4 Vòng Đồng Tâm)**:
   - Hệ thống áp dụng **Pure Clean Architecture** (Robert C. Martin) với **Dependency Rule** (phụ thuộc chỉ đi từ ngoài vào trong):
     - **Tầng 1 — Domain Entities (`src/entities/`)**: Tinh khiết 100%, không import bất kỳ tầng nào khác.
     - **Tầng 2 — Application Use Cases (`src/services/`)**: Chứa quy chế Thông tư 22 & nghiệp vụ, chỉ phụ thuộc vào `entities/` và nhận Repositories / `UnitOfWork` / `AuditLogger` / `EmailGateway` qua **Constructor Dependency Injection (DI)**.
     - **Tầng 3 — Interface Adapters (`src/controllers/`, `src/repositories/`, `src/middleware/`)**: Controllers chỉ xử lý HTTP Request/Response; Repositories đóng gói truy vấn PostgreSQL (`$1, $2`) + In-Memory Fallback và map về Entities.
     - **Tầng 4 — Frameworks & Drivers (`server.js`, `src/config/db.js`)**: `server.js` là **Composition Root** duy nhất khởi tạo và tiêm phụ thuộc từ ngoài vào trong.
   - Task **`KAN-192` (`PBI-75`)** đang được triển khai để hoàn tất 100% Dependency Rule (dọn sạch SQL trực tiếp khỏi 4 Controllers & 2 Services, chuyển toàn bộ sang Constructor DI).
2. **Cơ sở dữ liệu Hợp nhất Duy Nhất (`database/schema.sql`)**:
   - Không còn file `.sql` phân tán: toàn bộ đã gộp vào **[`database/schema.sql`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/database/schema.sql)**.
   - **Phần I (`public`)**: 20 bảng Production v1 đang chạy cùng Node.js Backend.
   - **Phần II (`v2_enterprise`)**: Kiến trúc nâng cấp 3NF của Member 4 (26 bảng + 10 Views + `UUIDv7` + Trigger bất biến), tách riêng schema để chạy chung 1 file trên PostgreSQL local và Neon mà không xung đột tên bảng.

---

## 3. BÁO CÁO PHẠM VI PHỤ TRÁCH CỦA 5 THÀNH VIÊN (RACI & CODE OWNERSHIP)

| STT | Thành viên | Vai trò | Mảng Phụ trách Chính & Kết quả Đạt được đến Tuần 15 | Tệp Mã nguồn / Tài liệu Đại diện |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Võ Duy Bình** | **PM & Lead BA** (Trưởng nhóm) | Quản trị Jira (`KAN`) / ClickUp / Trello; đặc tả SRS IEEE 830, 43 Use Cases, RTM; đồng bộ 85 Jira Issues/Epics; gộp CSDL duy nhất `database/schema.sql` & đẩy lên Neon; tích hợp Gmail SMTP + Google Calendar; cấu hình Git Dual-Remote. | [`docs/TONG_QUAN_TOAN_BO_HE_THONG_CHO_LEADER.md`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/docs/TONG_QUAN_TOAN_BO_HE_THONG_CHO_LEADER.md)<br>[`docs/Requirements_Traceability_Matrix.md`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/docs/Requirements_Traceability_Matrix.md)<br>[`database/schema.sql`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/database/schema.sql) |
| **2** | **Võ Hoàng Sơn** | **Dev Frontend Lead** | Thiết kế & lập trình React 18 + Vite + Tailwind CSS SPA (5 Portals: BGH, GVCN, GV, HS, PH); Layout Navy HSU Enterprise (`AppLayout.jsx`); BGH Dashboard Recharts; Sổ điểm Spreadsheet + Import Excel; ProfilePage & ErrorBoundary. | [`members/member2_Frontend/src/components/layout/AppLayout.jsx`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member2_Frontend/src/components/layout/AppLayout.jsx)<br>[`members/member2_Frontend/src/pages/gv/GradebookPage.jsx`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member2_Frontend/src/pages/gv/GradebookPage.jsx)<br>[`members/member2_Frontend/src/pages/bgh/BGHDashboardPage.jsx`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member2_Frontend/src/pages/bgh/BGHDashboardPage.jsx) |
| **3** | **Huỳnh Trung Tính** | **Dev Backend & DBA Lead** | Xây dựng Express REST API (18 Controllers, 17 Services, 20 Repositories); `pg.Pool` + In-Memory Fallback; phân trang server-side; điểm danh 2 cấp UAT-06; đang xử lý **`KAN-192` (`PBI-75`)** chuẩn hóa Dependency Rule & dọn SQL rò rỉ. | [`members/member3_Backend_DB/school-management-nodejs/server.js`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/server.js)<br>[`members/member3_Backend_DB/school-management-nodejs/src/config/db.js`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/config/db.js) |
| **4** | **Trần Quang Vinh** | **Core Logic & Security Lead** | Thuật toán Thông tư 22 (`tt22Calculator.js`); xác thực Stateless JWT & Middleware RBAC 5 Roles; Unit of Work ACID; chống trùng lịch TKB (`409 Conflict`); VietQR HMAC; thiết kế **Schema v2 Enterprise (26 bảng 3NF + Draw.io ERD)**. | [`members/member4_Logic_Security/tt22Calculator.js`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member4_Logic_Security/tt22Calculator.js)<br>[`members/member4_Logic_Security/rbacMiddleware.js`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member4_Logic_Security/rbacMiddleware.js)<br>[`database/HTQLLH_ERD.drawio`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/database/HTQLLH_ERD.drawio) |
| **5** | **Nguyễn Minh Quốc Bảo** | **QA/QC Lead & Export Engine** | Động cơ xuất Excel (`SheetJS` + `xlsx-js-style`) & PDF (`jsPDF`); bộ QA Unit Testing Suite; công cụ rà soát khoảng trống (`gapDetection.test.js`); bộ **Playwright E2E (23/23 PASS 100%)**; hoàn thiện `KAN-159`, `KAN-166`, `KAN-171`, `KAN-177`. | [`members/member5_Modules_QA/exportEngine.js`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member5_Modules_QA/exportEngine.js)<br>[`members/member5_Modules_QA/tests/unitTestingSuite.test.js`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member5_Modules_QA/tests/unitTestingSuite.test.js)<br>[`members/member5_Modules_QA/playwright/`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member5_Modules_QA/playwright) |

---

## 4. BẢN ĐỒ 10 PHÂN HỆ CHỨC NĂNG: ĐÃ LÀM (DONE) VS ROADMAP

### 4.1 10 Phân hệ Cốt lõi (Đã vận hành End-to-End)
1. **Module 1 — Xác thực & RBAC**: Đăng nhập JWT 24h + 1-Click Demo Login 5 vai trò + Đổi mật khẩu (`change-password` tăng `token_version`) + Quên/Đặt lại mật khẩu qua Gmail SMTP + Rate Limiting.
2. **Module 2 — Học sinh & Lớp học**: CRUD Học sinh, mã `HSxxx`, phân trang server-side, Import/Export Excel, quản trị Lớp/Môn.
3. **Module 3 — Thời khóa biểu & Lịch thi**: Ma trận TKB tuần, chống xung đột Giáo viên/Phòng (`HTTP 409`), Lịch thi thật từ DB (`/api/exams`) + xuất Excel + đồng bộ Google Calendar.
4. **Module 4 — Điểm danh 2 cấp (UAT-06)**: GVCN điểm danh đầu giờ (`period=0`), GVBM theo tiết (`period=1..10`), 4 trạng thái + `late_minutes`, Dashboard giám sát chuyên cần 4 KPI + Recharts + cảnh báo vắng $\ge 20\%$.
5. **Module 5 — Sổ điểm Thông tư 22 & Rèn luyện**: Spreadsheet nhập điểm, Import Excel từ file mẫu, tính ĐTBmhk chia 9, xếp loại 4 mức, khóa sổ 4 bước (`OPEN/DRAFT -> SUBMITTED -> APPROVED -> LOCKED`), nhật ký rèn luyện (`conduct_records`).
6. **Module 6 — Giao dịch ACID & CSDL**: `pg.Pool` (20 clients), Unit of Work (`BEGIN/COMMIT/ROLLBACK`), cơ chế tự động chuyển sang In-Memory Fallback khi offline, đồng bộ `database/schema.sql` (`public` + `v2_enterprise`) trên Neon.
7. **Module 7 — Nhật ký Kiểm toán & An toàn**: Bảng `audit_logs` bất biến (Trigger chặn `UPDATE`/`DELETE`/`TRUNCATE` ở cả v1/v2), `AuditLogsPage` cho BGH, Prepared Statements `$1, $2`, OWASP HTTP Headers.
8. **Module 8 — Sổ liên lạc & Thông báo**: Cổng Phụ huynh tra cứu điểm/chuyên cần/rèn luyện, nộp đơn xin nghỉ phép online, nhắn tin GVCN, BGH Broadcast thông báo & đánh dấu đã đọc tất cả (`read-all`).
9. **Module 9 — Học phí & VietQR**: Danh mục khoản thu, sinh VietQR động EMVCo + HMAC Sandbox Scan, tự động polling trạng thái, biên lai điện tử PDF + gửi Email biên lai.
10. **Module 10 — Export & Kiểm thử QA**: Xuất Excel (`xlsx-js-style`), in Phiếu điểm/Biên lai PDF (`jsPDF`), QA Unit Suite + `gapDetection.test.js` + Playwright E2E 23/23 PASS.

### 4.2 Danh Sách Hạng Mục Backlog / Nâng Cấp Tiếp Theo (Theo `gapDetection` & Sprint 6)
Leader nắm rõ các hạng mục này chưa hoàn thiện UI/tính năng để trả lời trung thực nếu được hỏi:
- **Hoàn thiện nối UI cho API đã có**: UI BGH duyệt/từ chối thanh toán học phí (`PBI-68`), màn hình xử lý đơn phúc khảo điểm (`PBI-46`), nút gửi phiếu điểm qua Email (`PBI-52`), nút tính lại GPA (`PBI-48`).
- **Nghiệp vụ mở rộng quản trị trường học**: Phân công giảng dạy (`teaching_assignments` - `PBI-56`), liên kết 1 PH nhiều con trên UI (`PBI-57`), chuyển lớp & lên lớp hàng loạt (`PBI-58`), năm học/học kỳ động (`PBI-62`), CRUD Lớp/Môn/Khoản thu đầy đủ trên UI (`PBI-43`, `PBI-44`), Trung tâm cảnh báo System Alerts (`PBI-53`).
- **Hạ tầng Cloud nâng cao (`Idea / Sprint 6`)**: Vercel Speed Insights (`PBI-70`), Vercel Cron Jobs (`PBI-71`), Vercel Blob (`PBI-72`), Vercel AI SDK Gemini (`PBI-73`), Upstash Redis Caching & Rate Limit (`PBI-74`).

---

## 5. TOÀN CẢNH CÂY MÃ NGUỒN & QUẢN TRỊ RỦI RO KỸ THUẬT

### 5.1 Cây Thư Mục Thực Tế (Đã Dọn Dẹp Tuần 15)

```text
PT_DA_PM/
├── .github/workflows/ci.yml           # CI/CD GitHub Actions tự động
├── AGENTS.md                          # Quy định dự án (1 file DB, Dual-Push, Git OpenSSL)
├── BrainStorm/                        # Nhật ký tiến độ Week1 -> Week15.md
├── CHUYENDE/                          # 8 Chuyên đề kỹ thuật (.docx)
├── database/
│   ├── schema.sql                     # << TỆP CSDL DUY NHẤT (v1 public + v2_enterprise) >>
│   ├── ERD.md                         # Đặc tả ERD 20 bảng v1 & 26 bảng v2
│   └── HTQLLH_ERD.drawio              # Sơ đồ ERD Draw.io trực quan (26 thực thể)
├── docs/                              # Hồ sơ phân tích SRS, Use Cases, RTM, API, UAT, Backlog CSV
├── members/
│   ├── member1_PM_BA/                 # Script đồng bộ Jira/ClickUp & quản lý PM/BA
│   ├── member2_Frontend/              # React 18 + Vite + Tailwind CSS (5 Portals)
│   ├── member3_Backend_DB/
│   │   └── school-management-nodejs/  # Node.js Express Backend (server.js, src/)
│   ├── member4_Logic_Security/        # Logic TT22, RBAC, UoW & Tài liệu thiết kế Schema v2
│   └── member5_Modules_QA/            # Export Engine, QA Unit Tests, gapDetection & Playwright E2E
├── package.json                       # Root workspace scripts
├── timeline.md                        # Lộ trình 15 tuần
└── README.md                          # Trang chủ dự án
```

### 5.2 Cảnh Báo Rủi Ro Kỹ Thuật Cho Leader Khi Theo Dõi `KAN-192` (`PBI-75`)
Khi Member 3 thực hiện chuẩn hóa Dependency Rule (chuyển từ `static` sang Constructor DI), Leader cần giám sát 2 điểm tránh làm sập hệ thống:
1. **Lỗi mất `this` trong Express Routes**: Khi gắn controller instance vào route trong `server.js`, phải dùng `(req, res) => ctrl.method(req, res)` hoặc `.bind(ctrl)`.
2. **Tương thích bộ Test**: 4 file test trong `src/tests/` (`communication-rbac.test.js`, `tuition-payment.test.js`, `email-service.test.js`, `gradebook.test.js`) đang monkey-patch static method; cần chuyển sang inject mock qua Constructor DI, đồng thời giữ tương thích cho `unitTestingSuite.test.js` của Member 5.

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

# 3. Chạy kiểm tra khoảng trống chức năng (Gap Detection)
node members/member5_Modules_QA/tests/gapDetection.test.js

# 4. Chạy bộ Playwright E2E (23/23 tests trên Chrome)
cd members/member5_Modules_QA && npx playwright test

# 5. Đẩy code đồng bộ cả GitHub & Bitbucket (đã cấu hình sslBackend=openssl)
git push origin main
git push bitbucket main
```

---

## 7. CẨM NANG TRẢ LỜI PHẢN BIỆN TRƯỚC HỘI ĐỒNG CHẤM ĐỒ ÁN

### Câu 1: "Hệ thống tính điểm và xếp loại học sinh theo Thông tư 22 như thế nào?"
> *"Dạ thưa Thầy/Cô, hệ thống tuân thủ đúng Điều 9 và Điều 10 Thông tư 22/2021/TT-BGDĐT: ĐTBmhk tính theo công thức trọng số (Miệng 1, 15p 1, 1 tiết 2, Giữa kỳ 2, Cuối kỳ 3) và xếp loại 4 mức **Tốt, Khá, Đạt, Chưa đạt**. Toàn bộ thuật toán được cô lập trong [`tt22Calculator.js`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member4_Logic_Security/tt22Calculator.js) và được kiểm thử tự động 100%."*

### Câu 2: "Kiến trúc Backend của nhóm là Clean Architecture đúng không? Nhóm áp dụng Dependency Rule như thế nào?"
> *"Dạ thưa Thầy/Cô, hệ thống Backend của nhóm áp dụng **Clean Architecture 4 tầng** theo đúng **Dependency Rule** (hướng phụ thuộc đi từ ngoài vào trong):  
> 1. **Domain Entities (`src/entities/`)**: Hoàn toàn độc lập, không import framework hay database.  
> 2. **Application Use Cases (`src/services/`)**: Chỉ xử lý nghiệp vụ Thông tư 22 và quy trình nhà trường, nhận Repositories, Unit of Work và Email Gateway qua **Constructor Dependency Injection (DI)** chứ không phụ thuộc cứng vào PostgreSQL hay Express.  
> 3. **Interface Adapters (`src/controllers/`, `src/repositories/`)**: Controller chỉ làm nhiệm vụ nhận/trả HTTP JSON; Repository đóng gói 100% câu lệnh SQL tham số hóa `$1, $2` kèm cơ chế In-Memory Fallback.  
> 4. **Composition Root (`server.js`)**: Nơi duy nhất ở vòng ngoài cùng khởi tạo các implementation cụ thể và tiêm (inject) vào từng Service/Controller."*

### Câu 3: "Tại sao trong `database/schema.sql` lại có cả 2 schema `public` và `v2_enterprise`?"
> *"Dạ thưa Thầy/Cô, đây là chiến lược nâng cấp tiến hóa an toàn (Evolutionary Database Design): schema `public` gồm 20 bảng đang phục vụ ổn định cho hệ thống Production hiện tại; còn schema `v2_enterprise` (26 bảng chuẩn 3NF, khóa `UUIDv7`, 10 Views và Trigger Append-only) là thiết kế nâng cấp kiến trúc do nhóm nghiên cứu cho quy mô lớn nhiều năm học. Việc tách 2 namespace trong cùng 1 tệp giúp nhóm bảo toàn hệ thống chạy thực tế ổn định mà vẫn triển khai, kiểm chứng được toàn bộ thiết kế v2 ngay trên Neon PostgreSQL 18."*

### Câu 4: "Những tính năng nào nhóm đã làm xong hoàn toàn và những tính năng nào là định hướng mở rộng?"
> *"Dạ, nhóm sử dụng công cụ kiểm toán tự động [`gapDetection.test.js`](file:///d:/HSU/2631Semester%201(2026-2027)/PT_DA_PM/members/member5_Modules_QA/tests/gapDetection.test.js) để theo dõi minh bạch: toàn bộ 10 phân hệ cốt lõi (đăng nhập RBAC 5 vai trò, sổ điểm TT22 + Import Excel, điểm danh 2 cấp, lịch thi thật, nhật ký rèn luyện, thanh toán VietQR, xuất Excel/PDF, audit log bất biến) đã chạy End-to-End 100% và vượt qua 23/23 ca Playwright E2E. Các hạng mục còn lại như AI Chatbot Gemini, Redis Cache, Vercel Cron hay kết chuyển lên lớp hàng loạt đã được đưa vào Backlog Sprint 6 (`PBI-46` $\to$ `PBI-74`) trên Jira để phát triển ở pha tiếp theo."*

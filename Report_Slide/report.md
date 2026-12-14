# BÁO CÁO TỔNG KẾT ĐỒ ÁN MÔN HỌC (CHUẨN BIỂU MẪU ĐẠI HỌC HOA SEN - HSU)

---

## TRANG BÌA CHÍNH

<div align="center">

**BỘ GIÁO DỤC VÀ ĐÀO TẠO**  
**TRƯỜNG ĐẠI HỌC HOA SEN**  
**KHOA CÔNG NGHỆ THÔNG TIN**  
**BỘ MÔN KỸ THUẬT PHẦN MỀM**

---

### BÁO CÁO ĐỒ ÁN MÔN HỌC
**MÔN HỌC: PHÁT TRIỂN DỰ ÁN PHẦN MỀM (SW320DV01 — 3 TÍN CHỈ)**

# ĐỀ TÀI: XÂY DỰNG HỆ THỐNG QUẢN LÝ TRƯỜNG HỌC
### Tên hệ thống: Hệ thống Quản lý Lớp học & Học vụ THPT theo Thông tư 22/2021/TT-BGDĐT (EduManage Pro / HTQLLH)

---

| Thông Tin | Chi Tiết |
| :--- | :--- |
| **Giảng viên hướng dẫn (GVHD)** | Thầy/Cô Bộ môn Kỹ thuật Phần mềm *(Điền họ tên GVHD khi in nộp)* |
| **Nhóm thực hiện** | **Group 2 — PTDAPM (5 thành viên)** |
| **Trưởng nhóm (PM & Lead BA)** | **Võ Duy Bình** (`DYBInh2k5`) |
| **Thành viên thực hiện** | Võ Duy Bình, Võ Hoàng Sơn, Huỳnh Trung Tính, Trần Quang Vinh, Nguyễn Minh Quốc Bảo |
| **Học kỳ / Niên khóa** | Học kỳ 2631 — Năm học 2026–2027 |
| **Thời gian hoàn thành** | Tháng 12/2026 (TP. Hồ Chí Minh) |

</div>

---

## TRANG ĐẦU ĐỀ (BÌA PHỤ & THÔNG TIN NHÓM THỰC HIỆN)

- **Tên đề tài**: **Xây dựng hệ thống quản lý trường học**.
- **Tên hệ thống**: Hệ thống Quản lý Lớp học & Học vụ THPT theo Thông tư 22/2021/TT-BGDĐT (**HTQLLH / EduManage Pro**).
- **Ngành đào tạo**: Kỹ thuật Phần mềm — Khoa Công nghệ Thông tin, Trường Đại học Hoa Sen (HSU).
- **Danh sách 5 thành viên nhóm phát triển (Phân bổ đóng góp cân bằng 20.0% / thành viên)**:

**Bảng 0.1 – Danh sách 5 thành viên nhóm phát triển (Phân bổ đóng góp cân bằng 20.0% / thành viên)**

| STT | Họ và Tên | Vai Trò Trong Nhóm | Phân Hệ Phụ Trách Chính | Tỷ Lệ Đóng Góp |
| :---: | :--- | :--- | :--- | :---: |
| 1 | **Võ Duy Bình** | **Project Manager & Lead BA** (Trưởng nhóm) | Điều phối Agile/Jira/ClickUp/Trello, SRS 43 Use Cases, RTM, CSDL hợp nhất `schema.sql` & Neon, GitHub CI/CD, PBI-36, PBI-44, PBI-77 | **20.0%** |
| 2 | **Võ Hoàng Sơn** | **Frontend Developer Lead** | React 18 + Vite 6 + Tailwind CSS v3 SPA (5 Portals), HSU Split-Screen Layout, Recharts Dashboard, Sổ điểm Spreadsheet, Code-Splitting | **20.0%** |
| 3 | **Huỳnh Trung Tính** | **Backend Developer & DBA Lead** | Node.js Express REST API, Clean Architecture Constructor DI (`PBI-75`), PostgreSQL Pool, SePay QR (`PBI-76`), Gmail SMTP | **20.0%** |
| 4 | **Trần Quang Vinh** | **Core Logic & Security Lead** | Thuật toán Thông tư 22 (`tt22Calculator.js`), JWT + `token_version`, RBAC 5 Roles, Unit of Work ACID, Schema v2 3NF (`v2_enterprise`) | **20.0%** |
| 5 | **Nguyễn Minh Quốc Bảo** | **QA/QC Testing Lead & Export Engine** | Export Engine Excel (`xlsx-js-style`) & PDF (`jsPDF`), QA Automation Suite (261 ca), Playwright E2E (23 ca), UAT Plan, CI/CD | **20.0%** |

**Bảng 0.2 – Bảng phân công công việc chi tiết theo từng công đoạn triển khai**

| Thành viên | Công đoạn Phân tích & Thiết kế | Công đoạn Lập trình (FE / BE / DB) | Công đoạn Kiểm thử, Tài liệu & Triển khai |
| :--- | :--- | :--- | :--- |
| **Võ Duy Bình** *(PM / Lead BA)* | Soạn thảo SRS IEEE 830 (`43 Use Cases`), Ma trận truy xuất RTM, ERD `database/schema.sql`, điều phối Sprint trên Jira/ClickUp/Trello. | Cài đặt `PBI-36` (Soft Delete `deleted_at` & Optimistic Locking `version`), `PBI-44` (CRUD Lớp/Môn & Xuất Excel chuyên cần), sửa lỗi `AttendanceRepository.js`. | Thiết lập GitHub Branch Protection, CI/CD + CodeQL (`PBI-77`), đồng bộ Neon PostgreSQL, viết tài liệu Demo & Báo cáo tổng kết. |
| **Võ Hoàng Sơn** *(Frontend Lead)* | Thiết kế UI/UX HSU Digital Campus, luồng điều hướng 5 Portals (`BGH`, `GVCN`, `GV`, `HS`, `PH`) & tối ưu Code-Splitting. | Xây dựng `AuthContext`, `SemesterContext`, `AppRouter.jsx` (`React.lazy`), Sổ điểm Spreadsheet, TKB, `BGHTuitionPage.jsx`, `ExamManagementTab`, `ProfilePage` Avatar, `ChartCard`. | Viết **47** unit tests Frontend (Vitest, 14 files), cấu hình ESLint 9 (`PBI-79`), kiểm tra responsive mobile/desktop và tối ưu bundle khởi tạo (`713 modules`). |
| **Huỳnh Trung Tính** *(Backend / DBA Lead)* | Thiết kế kiến trúc Clean Architecture 4 tầng, chuẩn hóa Constructor DI (`PBI-75`) và đặc tả RESTful API. | Cài đặt Composition Root `server.js`, 20+ Repositories (`$1, $2` + In-Memory Fallback), SePay QR & Webhook HMAC-SHA256 (`PBI-76`), `AcademicTerm`, `ParentManagement`, Gmail SMTP. | Triển khai Vercel Serverless API, Vercel Cron Jobs (`/api/cron/daily-alerts`), Blob Storage & Upstash Redis Cache (`redisCache.js`), kiểm thử `142/142` ca Backend. |
| **Trần Quang Vinh** *(Core Logic / Security)* | Phân tích nghiệp vụ Thông tư 22/2021/TT-BGDĐT, thiết kế RBAC 5 vai trò & lược đồ mở rộng `v2_enterprise` (26 bảng 3NF). | Cài đặt `tt22Calculator.js` (ĐTBmhk, Đ/CĐ, Tổng kết cả năm `PBI-48`), `UnitOfWork.js` ACID, `rbacMiddleware.js`, `parentScope.js`, JWT + `token_version`, `AuditLogger.js`. | Viết & xác minh **132/132** test bảo mật/logic (`12/12` files Vitest), kiểm tra chống SQLi/CSRF/IDOR và Trigger bất biến trên `audit_logs`. |
| **Nguyễn Minh Quốc Bảo** *(QA/QC & Export)* | Lập kế hoạch kiểm thử tổng thể, kịch bản UAT (`UAT-01`..`UAT-06`) & chuẩn hóa mẫu biểu Excel/PDF A4. | Cài đặt `exportEngine.js` (`xlsx-js-style` Import/Export Excel, `jsPDF` Phiếu điểm & Biên lai PDF A4), `POST /api/students/promote` (`PBI-58`). | Duy trì 261 ca QA Automation (`unitTestingSuite.test.js`), 23 ca Playwright E2E trên Chrome thật, đóng gói `docker-compose.yml`. |

---

## TRÍCH YẾU (ABSTRACT)

### Tiếng Việt
Chúng tôi thực hiện đồ án **"Xây dựng hệ thống quản lý trường học"** với sản phẩm **"Hệ thống Quản lý Lớp học & Học vụ THPT (HTQLLH / EduManage Pro)"** nhằm giải quyết bài toán số hóa toàn diện quy trình quản lý học vụ, sổ điểm và kết nối phụ huynh tại trường trung học phổ thông theo đúng quy chế pháp lý **Thông tư 22/2021/TT-BGDĐT**. Hệ thống được chúng tôi phát triển theo mô hình **Web SPA** sử dụng **React 18 + Vite 6 + Tailwind CSS v3** ở tầng giao diện; **Node.js + Express** tuân thủ **Clean Architecture 4 tầng** (áp dụng **Constructor Dependency Injection**, **Repository Pattern**, **Unit of Work ACID**) ở tầng máy chủ; và **PostgreSQL 18 Serverless (Neon Cloud)** ở tầng cơ sở dữ liệu (kèm **Soft Delete `deleted_at`** và **Optimistic Locking `version`**). Ngoài các nghiệp vụ cốt lõi (RBAC 5 vai trò, sổ điểm spreadsheet, môn nhận xét Đ/CĐ, tổng kết cả năm TT22, đơn phúc khảo điểm, lên lớp hàng loạt, Import/Export Excel, điểm danh 2 cấp UAT-06, xếp TKB chống xung đột, quản lý lịch thi, phân công giảng dạy, nhật ký rèn luyện, xuất phiếu điểm/biên lai PDF A4), chúng tôi còn tích hợp thanh toán trực tuyến **SePay QR (`qr.sepay.vn`)** đối soát Webhook **HMAC-SHA256**, hệ sinh thái **Vercel Cloud**, trợ lý AI **Groq (`openai/gpt-oss-120b`)**, quy trình **GitHub CI/CD + Branch Protection + CodeQL SAST**. Kết quả kiểm thử tự động đạt **100% PASS** trên toàn bộ các tầng (**142/142 Backend**, **132/132 Logic/Security**, **261/261 QA Suite**, **47/47 Frontend Vitest**, **23/23 Playwright E2E**, **713 modules Vite build**), chứng minh hệ thống vận hành ổn định, an toàn và sẵn sàng triển khai thực tế.

### English (Abstract)
We developed the capstone project **"High School Classroom & Academic Management System (HTQLLH / EduManage Pro)"** to deliver an end-to-end web platform tailored to the Vietnamese Ministry of Education and Training's **Circular 22/2021/TT-BGDĐT**. Built as a responsive **React 18 + Vite 6 + Tailwind CSS v3 SPA**, backed by a **Node.js/Express** server strictly adhering to **Clean Architecture** (**Constructor Dependency Injection**, **Dependency Inversion**, **Repository Pattern**, and **ACID Unit of Work**), and persisted on **Neon Serverless PostgreSQL 18** with **Soft Delete (`deleted_at`)** and **Optimistic Locking (`version`)**, the platform unifies five role-based portals (`BGH`, `GVCN`, `GVBM`, `HS`, `PH`). Key capabilities include weighted Circular-22 grading with Excel import/export, grade review workflows, bulk student promotion, two-tier period-based attendance, conflict-free timetable and exam scheduling, teaching assignment scoping, immutable audit logging, **SePay QR** tuition checkout with HMAC-SHA256 webhook verification, and A4 PDF generation. Automated verification and CI/CD gates (**GitHub Branch Protection**, **CodeQL SAST**, **Dependabot**) achieved a **100% pass rate** across Backend (`142/142`), Security (`132/132`), QA (`261/261`), Frontend Vitest (`47/47`), Vite production build (`713 modules`), and Playwright E2E (`23/23`), confirming production readiness.

---

## MỤC LỤC

- **PHẦN TRƯỚC BÁO CÁO**: Trang bìa chính, Trang đầu đề (Bìa phụ & Phân công), Trích yếu (VN/EN), Mục lục, Lời cam đoan, Lời cảm ơn, Danh mục hình ảnh & sơ đồ, Danh mục bảng biểu, Danh mục từ viết tắt & thuật ngữ, Nhận xét của GVHD & Phản biện.
- **1. NHẬP ĐỀ**
  - 1.1 Bối cảnh bài toán & Căn cứ pháp lý (Thông tư 22/2021/TT-BGDĐT)
  - 1.2 Mục tiêu cụ thể (MT1 – MT4) & Phạm vi 5 Nhóm tác nhân
  - 1.3 Phương pháp tiếp cận, Kết cấu báo cáo & Quy trình Agile/Scrum 6 Sprints
- **2. CƠ SỞ LÝ THUYẾT & CÔNG NGHỆ**
  - 2.1 Kiến trúc Clean Architecture 4 tầng & Dependency Inversion
  - 2.2 Công nghệ lập trình, Framework & Hạ tầng Cloud
  - 2.3 Các Mẫu thiết kế áp dụng (Repository, Unit of Work, DI, Singleton)
  - 2.4 Bảng tổng hợp đối chiếu Công nghệ, Kiến trúc, Mẫu thiết kế & Bảo mật
- **3. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG**
  - 3.1 Đặc tả yêu cầu phần mềm (SRS IEEE 830, 11 Phân hệ & 43 Use Cases)
  - 3.2 Đặc tả chi tiết các Use Case tiêu biểu (6 Use Cases trọng tâm)
  - 3.3 Thiết kế Kiến trúc & Sơ đồ Tuần tự (Sequence Diagrams)
  - 3.4 Thiết kế Cơ sở dữ liệu (`public` 20 bảng + `v2_enterprise` 26 bảng, ERD, Soft Delete & Optimistic Locking)
  - 3.5 Thiết kế Giao diện UI/UX (HSU Digital Campus, 5 Portals & Code-Splitting)
- **4. CÀI ĐẶT, KIỂM THỬ VÀ TRIỂN KHAI**
  - 4.1 Môi trường vận hành, Cấu trúc mã nguồn & Docker Compose
  - 4.2 Thiết kế RESTful API trọng tâm (Endpoints, JSON Payload & HTTP Status Codes)
  - 4.3 Cài đặt các Nghiệp vụ Trọng tâm (TT22, TKB, SePay QR, CRUD Lớp/Môn & Excel/PDF)
  - 4.4 Minh họa Giao diện Thực tế Hệ thống (5 Vai trò & Bảo vệ RBAC)
  - 4.5 An toàn, Bảo mật thông tin & Quy trình CI/CD (JWT, RBAC, CORS, CSRF, Audit Logs, CodeQL)
  - 4.6 Kịch bản Kiểm thử & Kết quả Thực tế (Unit, Integration, Vitest, Playwright E2E, UAT)
  - 4.7 Kết quả Triển khai Thực tế (Vercel, Neon Cloud, GitHub & Bitbucket)
- **5. KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN**
  - 5.1 Kết luận đối chiếu theo từng Mục tiêu (`MT1` – `MT4`) & Đóng góp 5 thành viên
  - 5.2 Hạn chế còn tồn đọng
  - 5.3 Hướng phát triển mở rộng (Cloud Production Configuration)
- **TÀI LIỆU THAM KHẢO (CHUẨN HARVARD — ISO 5966)**
- **PHỤ LỤC**

---

## LỜI CAM ĐOAN

Nhóm **Group 2 — PTDAPM** xin cam đoan toàn bộ nội dung, tài liệu phân tích thiết kế, mã nguồn phần mềm và kết quả kiểm thử trong báo cáo đồ án **"Xây dựng hệ thống quản lý trường học"** (**Hệ thống Quản lý Lớp học & Học vụ THPT theo Thông tư 22/2021/TT-BGDĐT — EduManage Pro / HTQLLH**) là công trình tự nghiên cứu, thiết kế và lập trình thực tế của 5 thành viên trong nhóm dưới sự hướng dẫn của Giảng viên hướng dẫn tại Trường Đại học Hoa Sen.

Các số liệu kiểm thử, đường dẫn triển khai trực tuyến (Vercel, Neon PostgreSQL), lịch sử mã nguồn (GitHub, Bitbucket) và dữ liệu quản lý dự án (Jira, ClickUp, Trello) được trích xuất trung thực từ hệ thống thực tế của nhóm. Nhóm xin chịu hoàn toàn trách nhiệm trước Khoa Công nghệ Thông tin và Hội đồng chấm đồ án về tính trung thực của báo cáo này.

*TP. Hồ Chí Minh, ngày 14 tháng 12 năm 2026*  
**Đại diện nhóm thực hiện**  
*(Ký và ghi rõ họ tên)*  
**Võ Duy Bình**

---

## LỜI CẢM ƠN

Để hoàn thành đồ án môn học **Phát triển Dự án Phần mềm (SW320DV01)** một cách trọn vẹn và đúng tiến độ, nhóm chúng em xin gửi lời cảm ơn chân thành đến:

1. **Ban Giám hiệu và Quý Thầy/Cô Khoa Công nghệ Thông tin — Trường Đại học Hoa Sen (HSU)** đã tạo điều kiện học tập, cung cấp nền tảng kiến thức chuyên môn vững chắc về Kỹ thuật Phần mềm, Cơ sở dữ liệu và Quản trị dự án.
2. **Giảng viên hướng dẫn bộ môn** đã tận tình định hướng, góp ý kiến trúc, chuẩn hóa quy trình Agile/Scrum và phản biện các giải pháp kỹ thuật giúp nhóm hoàn thiện sản phẩm đạt tiêu chuẩn thực tế.
3. **Các thành viên trong nhóm Group 2** đã phối hợp chặt chẽ, giữ vững tinh thần trách nhiệm và kỷ luật kỹ thuật xuyên suốt 15 tuần triển khai.

---

## DANH MỤC HÌNH ẢNH & SƠ ĐỒ (LIST OF FIGURES)

1. **Hình 1.1**: Lộ trình triển khai Agile/Scrum 6 Sprints của nhóm Group 2.
2. **Hình 2.1**: Kiến trúc Clean Architecture 4 tầng đồng tâm & Dependency Rule (`PBI-75`).
3. **Hình 2.2**: Sơ đồ hạ tầng đám mây Hybrid Serverless (Vercel + Neon PostgreSQL + SePay QR).
4. **Hình 3.1**: Sơ đồ Use Case vai trò Ban Giám Hiệu (`BGH`).
5. **Hình 3.2**: Sơ đồ Use Case vai trò Giáo viên Chủ nhiệm (`GVCN`).
6. **Hình 3.3**: Sơ đồ Use Case vai trò Giáo viên Bộ môn (`GVBM`).
7. **Hình 3.4**: Sơ đồ Use Case vai trò Học sinh (`HS`).
8. **Hình 3.5**: Sơ đồ Use Case vai trò Phụ huynh (`PH`).
9. **Hình 3.6**: Sơ đồ tuần tự Luồng thanh toán học phí SePay QR & Webhook HMAC-SHA256 (`PBI-76`).
10. **Hình 3.7**: Sơ đồ tuần tự Cơ chế Khóa lạc quan Optimistic Locking HTTP `409 Conflict` (`PBI-36`).
11. **Hình 3.8**: Sơ đồ tuần tự Quy trình Git Branch Protection, CI Summary Gate & CodeQL (`PBI-77`).
12. **Hình 3.9**: Sơ đồ thực thể quan hệ ERD cốt lõi trong `database/schema.sql`.
13. **Hình 4.1**: Giao diện Đăng nhập HSU Split-Screen (hỗ trợ 1-Click Demo 5 vai trò).
14. **Hình 4.2**: Tổng quan Ban Giám Hiệu (`BGH Dashboard`).
15. **Hình 4.3**: Sổ điểm điện tử Thông tư 22 (`BGH`).
16. **Hình 4.4**: Quản lý Hồ sơ Học sinh (Phân trang & Soft Delete).
17. **Hình 4.5**: Giám sát chuyên cần toàn trường & Xuất Excel.
18. **Hình 4.6**: Xếp Thời khóa biểu chống xung đột tiết (`409 Conflict`).
19. **Hình 4.7**: Trung tâm Báo cáo & Xét danh hiệu Thông tư 22.
20. **Hình 4.8**: Cài đặt Hệ thống, Quản trị Lớp/Môn & Phân quyền RBAC.
21. **Hình 4.9**: Dashboard Giáo viên Chủ nhiệm (`GVCN` — Rèn luyện & Tổng quan lớp).
22. **Hình 4.10**: Điểm danh đầu giờ vai trò Giáo viên Chủ nhiệm (`period = 0`).
23. **Hình 4.11**: Giao diện nhập điểm lưới Spreadsheet vai trò Giáo viên Bộ môn (`GVBM`).
24. **Hình 4.12**: Bảng điểm chi tiết & GPA học kỳ vai trò Học sinh (`HS`).
25. **Hình 4.13**: Thời khóa biểu học tập cá nhân vai trò Học sinh (`HS`).
26. **Hình 4.14**: Cổng Phụ huynh (`PH` — Theo dõi học vụ & Thanh toán học phí SePay QR).
27. **Hình 4.15**: Giao diện gửi Đơn xin nghỉ phép online của Phụ huynh (`PH`).
28. **Hình 4.16**: Màn hình chặn truy cập trái phép (`403 Forbidden` — Bảo vệ RBAC).
29. **Hình 4.17**: Kiểm thử tự động Playwright E2E: Sổ điểm & Import Excel (`KAN-159`).
30. **Hình 4.18**: Kiểm thử tự động Playwright E2E: Giám sát Chuyên cần BGH (`KAN-171`).
31. **Hình 4.19**: Kiểm thử tự động Playwright E2E: Nhật ký Rèn luyện GVCN (`KAN-177`).

---

## DANH MỤC BẢNG BIỂU (LIST OF TABLES)

1. **Bảng 0.1**: Danh sách 5 thành viên nhóm phát triển (Phân bổ đóng góp cân bằng 20.0% / thành viên).
2. **Bảng 0.2**: Bảng phân công công việc chi tiết theo từng công đoạn triển khai.
3. **Bảng 0.3**: Danh mục từ viết tắt và thuật ngữ sử dụng trong đồ án.
4. **Bảng 1.1**: Tổng hợp lộ trình lựa chọn công nghệ theo tuần (Sprint 1 & Sprint 2).
5. **Bảng 2.1**: Tổng hợp lựa chọn Công nghệ, Kiến trúc, Mẫu thiết kế & Bảo mật theo từng Tuần / Sprint.
6. **Bảng 3.1**: Phân bổ 11 Phân hệ chức năng & 43 Use Cases theo tác nhân.
7. **Bảng 3.2**: Đặc tả Use Case UC-01: Đăng nhập & Xác thực JWT + RBAC.
8. **Bảng 3.3**: Đặc tả Use Case UC-08: Xếp Thời Khóa Biểu Chống Xung Đột (`409 Conflict`).
9. **Bảng 3.4**: Đặc tả Use Case UC-12: Nhập Điểm & Tính ĐTBmhk Theo Thông Tư 22.
10. **Bảng 3.5**: Đặc tả Use Case UC-19: Điểm Danh 2 Cấp UAT-06 & Giám Sát Chuyên Cần.
11. **Bảng 3.6**: Đặc tả Use Case UC-23: Gửi & Duyệt Đơn Xin Nghỉ Phép Online.
12. **Bảng 3.7**: Đặc tả Use Case UC-33: Thanh Toán Học Phí SePay QR & Webhook HMAC-SHA256.
13. **Bảng 3.8**: Từ điển dữ liệu các bảng cốt lõi trong `database/schema.sql`.
14. **Bảng 4.1**: Ánh xạ thành phần Clean Architecture sang mã nguồn thực tế.
15. **Bảng 4.2**: Đặc tả RESTful API trọng tâm toàn hệ thống.
16. **Bảng 4.3**: Ma trận phân quyền RBAC theo 5 vai trò (`BGH`, `GVCN`, `GVBM`, `HS`, `PH`).
17. **Bảng 4.4**: Tổng hợp kết quả kiểm thử tự động toàn hệ thống (`100% PASS`).
18. **Bảng 5.1**: Đối chiếu mức độ hoàn thành theo 4 Mục tiêu (`MT1` – `MT4`).

---

## DANH MỤC TỪ VIẾT TẮT & THUẬT NGỮ (GLOSSARY)

**Bảng 0.3 – Danh mục từ viết tắt và thuật ngữ sử dụng trong đồ án**

| Từ Viết Tắt | Nghĩa Tiếng Anh / Đầy Đủ | Giải Thích Ngắn Gọn Trong Dự Án |
| :--- | :--- | :--- |
| **HTQLLH** | Hệ thống Quản lý Lớp học | Tên mã dự án hệ thống quản lý giáo dục THPT |
| **TT22** | Thông tư 22/2021/TT-BGDĐT | Quy chế đánh giá, xếp loại học sinh THCS/THPT hiện hành |
| **BGH / GVCN / GVBM** | Ban Giám Hiệu / GV Chủ nhiệm / GV Bộ môn | Ba nhóm tài khoản quản trị và giảng dạy trong nhà trường |
| **HS / PH** | Học sinh / Phụ huynh | Hai nhóm tài khoản thụ hưởng dịch vụ giáo dục |
| **RBAC** | Role-Based Access Control | Cơ chế kiểm soát truy cập theo 5 vai trò người dùng |
| **JWT** | JSON Web Token | Chuỗi mã hóa xác thực phiên không trạng thái (Stateless) |
| **DI / DIP** | Dependency Injection / Dependency Inversion | Tiêm phụ thuộc qua Constructor & Đảo ngược phụ thuộc |
| **UoW / ACID** | Unit of Work / Atomicity, Consistency, Isolation, Durability | Quản lý giao dịch CSDL nguyên tử bảo toàn dữ liệu |
| **SePay QR** | Cổng thanh toán QR tự động SePay | Sinh mã QR động (`qr.sepay.vn`) & đối soát Webhook tự động |
| **SRS / RTM / UAT** | Software Requirements Spec / Traceability Matrix / Acceptance Test | Hồ sơ đặc tả IEEE 830, ma trận truy xuất & kiểm thử chấp nhận |

---

## NHẬN XÉT CỦA GIẢNG VIÊN HƯỚNG DẪN & PHẢN BIỆN

### Nhận xét của Giảng viên hướng dẫn (GVHD)
> ................................................................................................................................................  
> ................................................................................................................................................  
> ................................................................................................................................................  
> **Điểm đánh giá (GVHD):** ............... / 10 — *Ký tên:* ........................................

### Nhận xét của Giảng viên phản biện / Hội đồng chấm đồ án
> ................................................................................................................................................  
> ................................................................................................................................................  
> ................................................................................................................................................  
> **Điểm đánh giá (Phản biện):** ............... / 10 — *Ký tên:* ........................................

---

## 1. NHẬP ĐỀ

### 1.1 Bối Cảnh Bài Toán & Căn Cứ Pháp Lý (Thông tư 22/2021/TT-BGDĐT)
Trong bối cảnh chuyển đổi số ngành giáo dục phổ thông, nhiều trường THPT vẫn gặp khó khăn với việc quản lý rời rạc giữa sổ điểm Excel thủ công, điểm danh giấy, tra cứu thời khóa biểu tĩnh và thu học phí thủ công thiếu đối soát tự động. Những bất cập phổ biến gồm: sai sót tính điểm trung bình môn khi áp dụng quy chế mới, nguy cơ sửa điểm thiếu dấu vết kiểm toán; xung đột lịch dạy/phòng học khi xếp thời khóa biểu bằng tay; và phụ huynh khó theo dõi tình hình chuyên cần, rèn luyện cũng như nộp học phí trực tuyến minh bạch.

Xuất phát từ thực tế đó, chúng tôi thực hiện đề tài **"Xây dựng hệ thống quản lý trường học"** với sản phẩm là **"Hệ thống Quản lý Lớp học & Học vụ THPT theo Thông tư 22/2021/TT-BGDĐT (EduManage Pro / HTQLLH)"** nhằm thống nhất toàn bộ nghiệp vụ nhà trường trên một nền tảng Web duy nhất, tuân thủ quy chế pháp lý hiện hành:
- Công thức tính Điểm trung bình môn học kỳ (**ĐTBmhk**) chia theo trọng số chính xác (Đánh giá thường xuyên hệ số 1, Giữa kỳ hệ số 2, Cuối kỳ hệ số 3), hỗ trợ môn nhận xét (`Đ` / `CĐ`) và tổng kết cả năm.
- Xếp loại Kết quả học tập và Rèn luyện theo **4 mức chuẩn**: **Tốt, Khá, Đạt, Chưa đạt**.
- Kết hợp nhật ký rèn luyện (Khen thưởng / Vi phạm) và quy trình khóa sổ điểm 4 bước minh bạch.

### 1.2 Mục Tiêu Cụ Thể (`MT1` – `MT4`) & Phạm Vi 5 Nhóm Tác Nhân
Để làm cơ sở đánh giá kết quả ở Mục 5, đề tài xác định **4 mục tiêu cụ thể**:
1. **`MT1` — Chuẩn hóa nghiệp vụ Thông tư 22 & Quản trị học vụ khép kín**: Số hóa 11 phân hệ nghiệp vụ (Hồ sơ học sinh, Lớp/Môn, Sổ điểm TT22, Điểm danh 2 cấp UAT-06, TKB chống xung đột, Rèn luyện, Sổ liên lạc, Học phí, Báo cáo) phục vụ **5 nhóm tác nhân** (`BGH`, `GVCN`, `GVBM`, `HS`, `PH`).
2. **`MT2` — Kiến trúc Clean Architecture & Toàn vẹn dữ liệu ACID**: Áp dụng kiến trúc 4 tầng đồng tâm với Constructor Dependency Injection (`PBI-75`), giao dịch ACID (`UnitOfWork`), Soft Delete (`deleted_at`), Optimistic Locking (`version`) và nhật ký kiểm toán bất biến (`audit_logs`).
3. **`MT3` — Tích hợp thanh toán trực tuyến & Xuất báo cáo chuẩn hóa**: Tích hợp cổng **SePay QR** đối soát tự động qua Webhook HMAC-SHA256 (`PBI-76`), hỗ trợ Import/Export Excel (`xlsx-js-style`) và xuất Phiếu báo điểm/Biên lai PDF A4 (`jsPDF`).
4. **`MT4` — Bảo mật RBAC, Kiểm thử tự động 100% & Triển khai Cloud CI/CD**: Bảo vệ API bằng JWT + `token_version` + RBAC 5 vai trò; đạt 100% PASS trên bộ kiểm thử Backend, QA, Vitest, Playwright E2E; thiết lập GitHub Branch Protection + CodeQL SAST và triển khai trực tuyến trên Vercel + Neon PostgreSQL.

Phạm vi hệ thống phục vụ **5 nhóm người dùng (Actors)**:
1. **Ban Giám Hiệu (`BGH`)**: Quản trị người dùng & phân quyền, CRUD Học sinh / Lớp học / Môn học, phân công GVCN, giám sát chuyên cần toàn trường + Xuất Excel, phê duyệt/mở khóa sổ điểm, cấu hình học phí & kiểm toán Audit Trail.
2. **Giáo Viên Chủ Nhiệm (`GVCN`)**: Điểm danh đầu giờ (`period = 0`), duyệt đơn xin nghỉ phép online của phụ huynh, quản lý nhật ký rèn luyện (`conduct_records`), đánh giá hạnh kiểm & xuất phiếu báo điểm.
3. **Giáo Viên Bộ Môn (`GV`)**: Điểm danh theo tiết (`period = 1..10` — UAT-06), nhập điểm lưới Spreadsheet + Import/Export Excel từ file mẫu, nộp sổ điểm chờ duyệt.
4. **Học Sinh (`HS`)**: Tra cứu bảng điểm chi tiết từng môn, GPA thang 10 và 4.0, biểu đồ tiến độ Recharts, thời khóa biểu tuần, lịch thi và chuyên cần cá nhân.
5. **Phụ Huynh (`PH`)**: Cổng phụ huynh theo dõi điểm số/chuyên cần/rèn luyện của con, gửi đơn xin nghỉ phép online, nhắn tin GVCN, thanh toán học phí qua **SePay QR** và tải biên lai PDF A4.

### 1.3 Phương Pháp Tiếp Cận, Kết Cấu Báo Cáo & Quy Trình Agile/Scrum (6 Sprints)
Báo cáo được tổ chức thành 5 phần chính: **Mục 1 (Nhập đề)** trình bày bối cảnh, mục tiêu (`MT1`–`MT4`) và phương pháp triển khai; **Mục 2** tổng hợp cơ sở lý thuyết, Clean Architecture và lựa chọn công nghệ; **Mục 3** đi sâu phân tích đặc tả Use Case, sơ đồ tuần tự, thiết kế CSDL và UI/UX; **Mục 4** trình bày thiết kế RESTful API, cài đặt nghiệp vụ trọng tâm, ảnh giao diện thực tế, bảo mật, kiểm thử và triển khai; **Mục 5** kết luận đối chiếu từng mục tiêu (`MT1`–`MT4`), nêu hạn chế và hướng phát triển.

Nhóm áp dụng quy trình **Agile / Scrum** kéo dài 15 tuần qua **6 Sprints**, kết hợp quản trị đồng bộ trên **3 nền tảng**: **Jira Cloud (`KAN` — `117 PBIs`)**, **ClickUp (`Group 2_PTDAPM`)**, và **Trello (`gkdRNT57`)**.

![Lộ trình triển khai Agile/Scrum 6 Sprints](diagrams/01_Sprint_Roadmap.png)
*Hình 1.1 – Lộ trình triển khai Agile/Scrum 6 Sprints của nhóm Group 2*

**Bảng 1.1 – Tổng hợp lộ trình lựa chọn công nghệ theo tuần (Sprint 1 & Sprint 2)**

| Sprint | Tuần | Chuyên Đề / Hạng Mục | Công Nghệ Hệ Thống Chọn Áp Dụng |
| :--- | :---: | :--- | :--- |
| **Sprint 1** | **Tuần 2** | UI / UX | **Web** (React 18 + Vite 6 + Tailwind CSS v3 SPA) |
| **Sprint 1** | **Tuần 3** | Database | **PostgreSQL** (Neon PG 18 Cloud / Docker PG 16) |
| **Sprint 1** | **Tuần 4** | Architecture | **Clean Architecture** (4 tầng đồng tâm) |
| **Sprint 1** | **Tuần 5** | Pattern | **Repository Pattern**, **Unit of Work**, **Dependency Injection**, **Dependency Inversion** |
| **Sprint 2** | **Tuần 10** | Export | **Excel**, **PDF**, **CSV** |
| **Sprint 2** | **Tuần 11** | Authentication / Authorization | **JWT**, **CORS**, **CSRF** *(miễn nhiễm qua Stateless Bearer JWT)* |
| **Sprint 2** | **Tuần 12** | Logging | **Logging** (`AuditLogger.js` + `audit_logs` bất biến) |
| **Sprint 2** | **Tuần 13** | Testing | **Unit Test** (kèm Integration & Playwright E2E) |

---

## 2. CƠ SỞ LÝ THUYẾT & CÔNG NGHỆ

### 2.1 Kiến Trúc Clean Architecture 4 Tầng & Dependency Inversion
Hệ thống tuân thủ nghiêm ngặt nguyên lý phụ thuộc một chiều (**Dependency Rule**) của Robert C. Martin, đã được chuẩn hóa 100% qua **`PBI-75` (`KAN-192`)**:

![Kiến trúc Clean Architecture 4 tầng & Dependency Rule](diagrams/02_Clean_Architecture.png)
*Hình 2.1 – Kiến trúc Clean Architecture 4 tầng đồng tâm & Dependency Rule (`PBI-75`)*

### 2.2 Công Nghệ Lập Trình, Framework & Hạ Tầng Cloud

![Hạ tầng đám mây Hybrid Serverless](diagrams/03_Cloud_Architecture.png)
*Hình 2.2 – Sơ đồ hạ tầng đám mây Hybrid Serverless (Vercel + Neon PostgreSQL + SePay QR)*

### 2.3 Các Mẫu Thiết Kế Áp Dụng (Design Patterns)
1. **Repository Pattern**: 20 lớp Repository cô lập hoàn toàn câu lệnh SQL tham số hóa (`$1, $2`) khỏi tầng nghiệp vụ và cung cấp In-Memory Fallback khi chạy offline.
2. **Unit of Work Pattern (`UnitOfWork.js`)**: Bảo đảm tính nguyên tử (**ACID**) khi lưu hàng loạt bảng điểm hoặc gạch nợ học phí + phát hành biên lai.
3. **Constructor Dependency Injection (`PBI-75`)**: Toàn bộ Services và Controllers nhận phụ thuộc qua `constructor({ ... })` và được lắp ráp duy nhất tại `server.js` (Composition Root).
4. **Singleton Connection Pool (`db.js`)**: Tái sử dụng tối đa 20 kết nối PostgreSQL qua `pg.Pool`, tránh cạn kiệt tài nguyên trên môi trường Serverless.

### 2.4 Bảng Tổng Hợp Đối Chiếu Công Nghệ, Kiến Trúc, Mẫu Thiết Kế & Bảo Mật

**Bảng 2.1 – Tổng hợp lựa chọn Công nghệ, Kiến trúc, Mẫu thiết kế & Bảo mật theo từng Tuần / Sprint**

| STT | Sprint | Tuần | Nhóm Hạng Mục | Công Nghệ / Mô Hình | Lựa Chọn Của Hệ Thống | Giải Thích Chi Tiết & Vị Trí Cài Đặt Thực Tế |
| :---: | :---: | :---: | :--- | :--- | :---: | :--- |
| 1 | Sprint 1 | Tuần 2 | **UI / UX** | WinForms | ❌ Không sử dụng | Không xây dựng ứng dụng desktop WinForms. |
| 2 | Sprint 1 | Tuần 2 | **UI / UX** | **Web** | ✅ **Có sử dụng** | **React 18 SPA** (Vite 6 + Tailwind CSS v3 + React Router v6) chạy responsive trên PC & Mobile (`members/member2_Frontend/`). |
| 3 | Sprint 1 | Tuần 2 | **UI / UX** | Mobile (Native) | ❌ Không sử dụng | Không xây dựng app Mobile native riêng. |
| 5 | Sprint 1 | Tuần 3 | **Database** | SQL Server | ❌ Không sử dụng | Không sử dụng SQL Server. |
| 6 | Sprint 1 | Tuần 3 | **Database** | **PostgreSQL** | ✅ **Có sử dụng** | **PostgreSQL 18 Serverless (Neon Cloud)** & **PostgreSQL 16 (Docker)**, quản lý tập trung tại [`database/schema.sql`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/database/schema.sql). |
| 7 | Sprint 1 | Tuần 3 | **Database** | MySQL / MariaDB | ❌ Không sử dụng | Không sử dụng. |
| 8 | Sprint 1 | Tuần 3 | **Database** | Supabase | ❌ Không sử dụng | Không sử dụng. |
| 9 | Sprint 1 | Tuần 3 | **Database** | MongoDB | ❌ Không sử dụng | Không sử dụng. |
| 10 | Sprint 1 | Tuần 4 | **Architecture** | 3-Layer Architecture | ❌ Không dùng thuần | Kế thừa tư duy phân tầng nhưng đảo chiều phụ thuộc theo Clean Architecture. |
| 11 | Sprint 1 | Tuần 4 | **Architecture** | N-Layer Architecture | ❌ Không dùng thuần | Không dùng N-Layer truyền thống phụ thuộc xuống DB. |
| 12 | Sprint 1 | Tuần 4 | **Architecture** | **Clean Architecture** | ✅ **Có sử dụng (Chính)** | **4 tầng đồng tâm**: Entities (`src/entities/`) ← Services (`src/services/`) ← Adapters (`src/controllers/`, `src/repositories/`, `src/middleware/`) ← Composition Root (`server.js`). |
| 13 | Sprint 1 | Tuần 4 | **Architecture** | Event-Driven Architecture | ❌ Không dùng thuần | Chỉ dùng Webhook callback bất đồng bộ cho SePay QR. |
| 14 | Sprint 1 | Tuần 4 | **Architecture** | Microservice | ❌ Không sử dụng | Tổ chức dạng **Modular Monolith**. |
| 15 | Sprint 1 | Tuần 5 | **Pattern** | **Repository Pattern** | ✅ **Có sử dụng** | 20 lớp Repository cô lập hoàn toàn SQL tham số hóa `$1, $2` + In-Memory Fallback. |
| 16 | Sprint 1 | Tuần 5 | **Pattern** | MVVM | ❌ Không sử dụng | Frontend dùng React Component + Context (`AuthContext`, `SemesterContext`) + Hooks. |
| 17 | Sprint 1 | Tuần 5 | **Pattern** | MVC | ❌ Không dùng thuần | Backend áp dụng Clean Architecture (Controllers là Interface Adapters mỏng). |
| 18 | Sprint 1 | Tuần 5 | **Pattern** | **Unit of Work** | ✅ **Có sử dụng** | [`UnitOfWork.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/utils/UnitOfWork.js) bảo đảm giao dịch ACID (`BEGIN/COMMIT/ROLLBACK`). |
| 19 | Sprint 1 | Tuần 5 | **Pattern** | **Dependency Injection** | ✅ **Có sử dụng** | **Constructor DI** toàn diện (`PBI-75`), lắp ráp duy nhất tại Composition Root [`server.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/server.js). |
| 20 | Sprint 1 | Tuần 5 | **Pattern** | **Dependency Inversion** | ✅ **Có sử dụng** | Tầng Use Cases (`src/services/`) không `import` trực tiếp `pg` hay Express. |
| 21 | Sprint 2 | Tuần 10 | **Export** | **Excel** | ✅ **Có sử dụng** | `xlsx` / `xlsx-js-style` (`exportEngine.js`): Xuất & Import bảng điểm, học sinh, lịch thi, rèn luyện, chuyên cần. |
| 22 | Sprint 2 | Tuần 10 | **Export** | **PDF** | ✅ **Có sử dụng** | `jsPDF` + Print CSS A4: Xuất Phiếu báo điểm TT22 và Biên lai học phí điện tử SePay QR. |
| 23 | Sprint 2 | Tuần 10 | **Export** | **CSV** | ✅ **Có sử dụng** | Đồng bộ Product Backlog chuẩn hóa Jira (`docs/jira_import_product_backlog.csv`). |
| 24 | Sprint 2 | Tuần 11 | **Auth / Authz** | **JWT** | ✅ **Có sử dụng** | `jsonwebtoken` (HS256, 24h) + `token_version` vô hiệu hóa token + RBAC 5 vai trò. |
| 25 | Sprint 2 | Tuần 11 | **Auth / Authz** | **CORS** | ✅ **Có sử dụng** | Middleware `cors` giới hạn nguồn gốc hợp lệ (`localhost`, `*.vercel.app`, `FRONTEND_URL`). |
| 26 | Sprint 2 | Tuần 11 | **Auth / Authz** | **CSRF** | ✅ **Áp dụng phòng vệ** | API dùng **Stateless Bearer JWT** trong Header `Authorization` (không lưu cookie phiên tự gửi) nên miễn nhiễm CSRF truyền thống; Webhook SePay QR xác thực **HMAC-SHA256**. |
| 27 | Sprint 2 | Tuần 12 | **Logging** | **Logging** | ✅ **Có sử dụng** | [`AuditLogger.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/utils/AuditLogger.js) ghi vết bất biến vào `audit_logs` (PostgreSQL Trigger chặn `UPDATE`/`DELETE`/`TRUNCATE`). |
| 28 | Sprint 2 | Tuần 13 | **Testing** | **Unit Test** | ✅ **Có sử dụng** | `node --test` (**135/135 pass Backend**), Vitest (**132/132 Security**, **18/18 Frontend**), QA Suite (**261/261**), Playwright E2E (**23/23 Chrome**). |

---

## 3. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

### 3.1 Đặc Tả Yêu Cầu Phần Mềm (SRS IEEE 830, 11 Phân Hệ & 43 Use Cases)
Toàn bộ yêu cầu nghiệp vụ được đặc tả chuẩn IEEE 830 tại [`docs/USE_CASES.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/USE_CASES.md) và truy xuất qua [`docs/Requirements_Traceability_Matrix.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/Requirements_Traceability_Matrix.md), phủ **43 Use Cases** trên **11 Phân hệ**.

**Bảng 3.1 – Phân bổ 11 Phân hệ chức năng & 43 Use Cases theo tác nhân**

| STT | Phân Hệ Chức Năng | Số UC | Tác Nhân Chính | Tài Liệu / Mã Nguồn Đối Chiếu |
| :---: | :--- | :---: | :--- | :--- |
| 1 | Xác thực, JWT & Phân quyền RBAC | 5 | Tất cả 5 vai trò | `authMiddleware.js`, `rbacMiddleware.js` |
| 2 | Quản trị Học sinh, Lớp học & Môn học | 6 | `BGH`, `GVCN` | `StudentRepository.js`, `ClassRepository.js`, `SubjectRepository.js` |
| 3 | Thời khóa biểu & Lịch thi | 4 | `BGH`, `GV`, `HS`, `PH` | `ScheduleRepository.js`, `ExamRepository.js` |
| 4 | Điểm danh 2 cấp UAT-06 & Đơn nghỉ phép | 5 | `BGH`, `GVCN`, `GV`, `PH` | `AttendanceRepository.js`, `LeaveRequestRepository.js` |
| 5 | Sổ điểm Thông tư 22 & Rèn luyện | 6 | `BGH`, `GVCN`, `GV`, `HS` | `GradeBookService.js`, `tt22Calculator.js`, `ConductRepository.js` |
| 6 | Toàn vẹn dữ liệu ACID, Soft Delete & Locking | 3 | `BGH`, `GV`, Hệ thống | `UnitOfWork.js`, `PBI-36` (`deleted_at`, `version`) |
| 7 | Nhật ký Kiểm toán bất biến (Audit Trail) | 2 | `BGH`, Hệ thống | `AuditLogger.js`, Trigger PostgreSQL `audit_logs` |
| 8 | Sổ liên lạc, Nhắn tin & Thông báo | 4 | `BGH`, `GVCN`, `PH` | `MessageRepository.js`, `NotificationRepository.js` |
| 9 | Học phí & Thanh toán SePay QR | 4 | `BGH`, `PH`, SePay Webhook | `TuitionService.js`, `VietQrPaymentModal.jsx` |
| 10 | Xuất/Nhập Excel & Báo cáo PDF A4 | 2 | `BGH`, `GVCN`, `GV`, `PH` | `exportEngine.js`, `BGHTuitionPage.jsx` |
| 11 | Hiệu năng Cloud, Cron Alerts & CI/CD | 2 | Hệ thống, DevOps | `.github/workflows/`, `vercel.json`, `redisCache.js` |

#### Bộ 5 Sơ Đồ Use Case Theo Từng Tác Nhân (`USECASE_DIAGRAM/`)

##### 1. Sơ đồ Use Case vai trò Ban Giám Hiệu (`BGH`)
![Use Case BGH](../USECASE_DIAGRAM/usecase_diagram-BGH.png)
*Hình 3.1 – Sơ đồ Use Case vai trò Ban Giám Hiệu (`BGH`)*

##### 2. Sơ đồ Use Case vai trò Giáo viên Chủ nhiệm (`GVCN`)
![Use Case GVCN](../USECASE_DIAGRAM/usecase_diagram-GVCN.png)
*Hình 3.2 – Sơ đồ Use Case vai trò Giáo viên Chủ nhiệm (`GVCN`)*

##### 3. Sơ đồ Use Case vai trò Giáo viên Bộ môn (`GVBM`)
![Use Case GVBM](../USECASE_DIAGRAM/usecase_diagram-GVBM.png)
*Hình 3.3 – Sơ đồ Use Case vai trò Giáo viên Bộ môn (`GVBM`)*

##### 4. Sơ đồ Use Case vai trò Học sinh (`HS`)
![Use Case HS](../USECASE_DIAGRAM/usecase_diagram-HS.png)
*Hình 3.4 – Sơ đồ Use Case vai trò Học sinh (`HS`)*

##### 5. Sơ đồ Use Case vai trò Phụ huynh (`PH`)
![Use Case PH](../USECASE_DIAGRAM/usecase_diagram-PH.png)
*Hình 3.5 – Sơ đồ Use Case vai trò Phụ huynh (`PH`)*

### 3.2 Đặc Tả Chi Tiết Các Use Case Tiêu Biểu (6 Use Cases Trọng Tâm)
Dưới đây là đặc tả chi tiết 6 Use Case đại diện cho 5 nhóm tác nhân theo chuẩn biểu mẫu phân tích thiết kế hệ thống:

**Bảng 3.2 – Đặc tả Use Case UC-01: Đăng nhập & Xác thực JWT + RBAC**

| Thuộc Tính | Nội Dung Đặc Tả |
| :--- | :--- |
| **Tên Use Case** | `UC-01`: Đăng nhập hệ thống & cấp phát phiên JWT (`POST /api/auth/login`) |
| **Mô tả** | Cho phép người dùng (`BGH`, `GVCN`, `GV`, `HS`, `PH`) đăng nhập bằng tài khoản/mật khẩu hoặc 1-Click Demo Role để nhận Access Token JWT. |
| **Actor** | `BGH`, `GVCN`, `GV`, `HS`, `PH` |
| **Use Case liên quan** | `UC-02` (Đổi mật khẩu & tăng `token_version`), `UC-03` (Quên mật khẩu qua OTP Gmail SMTP) |
| **Điều kiện kích hoạt** | Người dùng mở màn hình Đăng nhập (`/login`) và nhấn nút **Đăng nhập**. |
| **Tiền điều kiện** | Tài khoản tồn tại trong bảng `users` với trạng thái hoạt động. |
| **Hậu điều kiện** | Hệ thống trả về JWT HS256 (hạn 24h) chứa `userId`, `role`, `token_version`, chuyển hướng đúng Portal theo vai trò và ghi vết vào `audit_logs`. |
| **Luồng sự kiện chính** | 1. Người dùng nhập `username`/`password`.<br>2. Frontend gửi `POST /api/auth/login`.<br>3. `AuthController` gọi `AuthService` đối chiếu mật khẩu đã hash `bcrypt`.<br>4. Hệ thống sinh JWT + trả thông tin `user` (không kèm `password_hash`) -> chuyển vào Dashboard tương ứng. |
| **Luồng sự kiện phụ** | **Sai thông tin**: Trả về `401 Unauthorized` kèm thông báo lỗi.<br>**Tài khoản bị khóa**: Trả về `403 Forbidden`. |

**Bảng 3.3 – Đặc tả Use Case UC-08: Xếp Thời Khóa Biểu Chống Xung Đột (409 Conflict)**

| Thuộc Tính | Nội Dung Đặc Tả |
| :--- | :--- |
| **Tên Use Case** | `UC-08`: Xếp Thời khóa biểu & Kiểm tra xung đột lịch (`POST /api/schedules`) |
| **Mô tả** | Ban Giám hiệu thêm hoặc chỉnh sửa tiết học theo lớp, thứ, tiết, giáo viên và phòng học; hệ thống tự động chặn xung đột. |
| **Actor** | `BGH` |
| **Use Case liên quan** | `UC-09` (Xem TKB cá nhân/lớp theo tuần cho `GV`, `HS`, `PH`) |
| **Điều kiện kích hoạt** | BGH chọn lớp, môn, giáo viên, thứ/tiết, phòng học và nhấn **Lưu tiết học**. |
| **Tiền điều kiện** | Đã đăng nhập với quyền `BGH`; Lớp học, Môn học và Giáo viên tồn tại hợp lệ. |
| **Hậu điều kiện** | Tiết học được lưu vào bảng `schedules` (học kỳ tương ứng) và hiển thị tức thì trên lịch của lớp, giáo viên, học sinh, phụ huynh. |
| **Luồng sự kiện chính** | 1. Frontend gửi `POST /api/schedules`.<br>2. `ScheduleService` kiểm tra trùng giáo viên hoặc trùng phòng học tại cùng `(academic_year, semester, day_of_week, period)`.<br>3. Nếu không trùng, lưu bản ghi mới và trả `201 Created`. |
| **Luồng sự kiện phụ** | **Phát hiện trùng GV hoặc phòng**: Trả `409 Conflict` kèm chi tiết lớp/tiết bị trùng để BGH điều chỉnh. |

**Bảng 3.4 – Đặc tả Use Case UC-12: Nhập Điểm & Tính ĐTBmhk Theo Thông Tư 22**

| Thuộc Tính | Nội Dung Đặc Tả |
| :--- | :--- |
| **Tên Use Case** | `UC-12`: Nhập điểm lưới Spreadsheet, Import Excel & Tính ĐTBmhk TT22 (`POST /api/gradebooks/batch`) |
| **Mô tả** | Giáo viên nhập điểm đánh giá thường xuyên (hệ số 1), giữa kỳ (hệ số 2), cuối kỳ (hệ số 3) hoặc kết quả Đạt/Chưa đạt (`Đ`/`CĐ`) cho môn nhận xét. |
| **Actor** | `GV` (Giáo viên bộ môn), `BGH` (xem/duyệt) |
| **Use Case liên quan** | `UC-13` (Nộp/Khóa sổ điểm 4 bước), `UC-14` (Tổng kết cả năm `GET /api/gradebooks/annual-summary`) |
| **Điều kiện kích hoạt** | Giáo viên chọn Lớp, Môn học, Học kỳ trên Sổ điểm điện tử và nhấn **Lưu bảng điểm** hoặc **Import Excel**. |
| **Tiền điều kiện** | Sổ điểm chưa bị khóa (`status != 'APPROVED'`), giáo viên được phân công giảng dạy hợp lệ. |
| **Hậu điều kiện** | Toàn bộ điểm lớp được tính lại `ĐTBmhk` theo `tt22Calculator.js` và lưu nguyên tử qua `UnitOfWork` ACID. |
| **Luồng sự kiện chính** | 1. Giáo viên nhập điểm trực tiếp hoặc tải lên file `.xlsx`.<br>2. Frontend/Backend kiểm tra biên điểm `[0.0, 10.0]` (hoặc `Đ`/`CĐ`).<br>3. `GradeBookService` mở `UnitOfWork` (`BEGIN`), cập nhật đồng loạt và `COMMIT`.<br>4. Ghi `audit_logs` và trả `200 OK`. |
| **Luồng sự kiện phụ** | **Sổ điểm đã khóa**: Trả `403 Forbidden`.<br>**Lỗi SQL giữa chừng**: `ROLLBACK` toàn bộ batch tránh sai lệch dữ liệu. |

**Bảng 3.5 – Đặc tả Use Case UC-19: Điểm Danh 2 Cấp UAT-06 & Giám Sát Chuyên Cần**

| Thuộc Tính | Nội Dung Đặc Tả |
| :--- | :--- |
| **Tên Use Case** | `UC-19`: Điểm danh đầu giờ (`GVCN`) và theo tiết học (`GVBM`), tổng hợp chuyên cần toàn trường (`BGH`) |
| **Mô tả** | Ghi nhận trạng thái chuyên cần (`PRESENT`, `ABSENT_EXCUSED`, `ABSENT_UNEXCUSED`, `LATE`) theo ngày và tiết học (`period = 0..10`), đồng thời thống kê tỷ lệ chuyên cần và xuất Excel. |
| **Actor** | `GVCN`, `GV`, `BGH` |
| **Use Case liên quan** | `UC-23` (Đơn xin nghỉ phép của Phụ huynh tự động liên kết trạng thái có phép) |
| **Điều kiện kích hoạt** | GV chọn lớp/ngày/tiết và bấm **Lưu điểm danh**; hoặc BGH mở **Giám sát chuyên cần** và bấm **Xuất Excel Chuyên cần**. |
| **Tiền điều kiện** | Đã đăng nhập đúng vai trò (`GVCN`, `GV`, `BGH`). |
| **Hậu điều kiện** | Bản ghi chuyên cần lưu vào bảng `attendances`; thống kê lớp/học sinh `< 80%` cập nhật chính xác. |
| **Luồng sự kiện chính** | 1. GV đánh dấu trạng thái từng học sinh và gửi `POST /api/attendance/batch`.<br>2. BGH xem dashboard giám sát gọi `GET /api/attendance/summary` (`AttendanceRepository.js`).<br>3. BGH nhấn **Xuất Excel** để tải file `.xlsx` báo cáo chuyên cần. |
| **Luồng sự kiện phụ** | **Thiếu dữ liệu ngày**: Hệ thống mặc định phạm vi học kỳ hiện hành và hiển thị cảnh báo lớp dưới ngưỡng `80%`. |

**Bảng 3.6 – Đặc tả Use Case UC-23: Gửi & Duyệt Đơn Xin Nghỉ Phép Online**

| Thuộc Tính | Nội Dung Đặc Tả |
| :--- | :--- |
| **Tên Use Case** | `UC-23`: Phụ huynh gửi đơn xin nghỉ học & GVCN phê duyệt (`POST /api/leave-requests`) |
| **Mô tả** | Phụ huynh tạo đơn xin nghỉ phép cho con theo khoảng ngày và lý do; GVCN nhận thông báo và thực hiện Duyệt/Từ chối trực tuyến. |
| **Actor** | `PH`, `GVCN` |
| **Use Case liên quan** | `UC-19` (Điểm danh chuyên cần), `UC-28` (Thông báo nội bộ) |
| **Điều kiện kích hoạt** | Phụ huynh nhấn **Gửi đơn xin nghỉ** trên Cổng Phụ huynh; GVCN nhấn **Duyệt / Từ chối**. |
| **Tiền điều kiện** | Phụ huynh được liên kết với học sinh trong bảng `parent_students`. |
| **Hậu điều kiện** | Bản ghi `leave_requests` cập nhật trạng thái `PENDING` -> `APPROVED` / `REJECTED` kèm `approved_by`. |
| **Luồng sự kiện chính** | 1. PH chọn học sinh, từ ngày – đến ngày, lý do và gửi `POST /api/leave-requests`.<br>2. GVCN xem danh sách đơn chờ duyệt, nhấn **Duyệt** (`PATCH /api/leave-requests/:id`).<br>3. Hệ thống lưu trạng thái và thông báo lại cho PH. |
| **Luồng sự kiện phụ** | **PH gửi đơn cho HS không thuộc quyền liên kết**: Chặn với `403 Forbidden`. |

**Bảng 3.7 – Đặc tả Use Case UC-33: Thanh Toán Học Phí SePay QR & Webhook HMAC-SHA256**

| Thuộc Tính | Nội Dung Đặc Tả |
| :--- | :--- |
| **Tên Use Case** | `UC-33`: Thanh toán học phí trực tuyến qua SePay QR & đối soát Webhook tự động (`PBI-76`) |
| **Mô tả** | Phụ huynh thanh toán khoản thu học phí bằng mã QR ngân hàng động (`qr.sepay.vn`); hệ thống tự động gạch nợ và xuất biên lai PDF A4 khi nhận Webhook từ SePay. |
| **Actor** | `PH`, Hệ thống SePay Webhook |
| **Use Case liên quan** | `UC-34` (BGH quản trị khoản thu & Import/Export Excel học phí trên `BGHTuitionPage.jsx`) |
| **Điều kiện kích hoạt** | Phụ huynh bấm **Thanh toán học phí** trên `ParentPortal`. |
| **Tiền điều kiện** | Khoản thu trong bảng `tuitions` ở trạng thái `UNPAID` hoặc `PENDING`. |
| **Hậu điều kiện** | Bảng `payments` ghi nhận giao dịch `PAID` (Idempotent), `tuitions` cập nhật `PAID`, sinh số biên lai PDF A4. |
| **Luồng sự kiện chính** | 1. Frontend gọi `POST /api/tuition/:id/checkout` tạo/tái sử dụng phiên `OPEN` (TTL 15 phút) và nhận `sepayQrUrl`.<br>2. PH quét QR chuyển khoản trên app ngân hàng.<br>3. SePay gọi `POST /api/tuition/webhook` kèm chữ ký `HMAC-SHA256`.<br>4. Backend xác thực `crypto.timingSafeEqual`, mở `UnitOfWork` gạch nợ `PAID`.<br>5. Frontend polling `GET /api/tuition/payments/:orderCode/status` nhận `PAID` và cho tải biên lai PDF. |
| **Luồng sự kiện phụ** | **Chữ ký Webhook sai**: Trả `401 Unauthorized` và ghi `audit_logs`.<br>**Môi trường Demo/Test**: Hỗ trợ tab Sandbox 0đ phụ trợ khi không quét tiền thật. |

### 3.3 Thiết Kế Kiến Trúc & Sơ Đồ Tuần Tự (Sequence Diagrams)

![Sơ đồ tuần tự Thanh toán SePay QR & Webhook HMAC-SHA256](diagrams/04_Sequence_SePay_QR.png)
*Hình 3.6 – Sơ đồ tuần tự Luồng thanh toán học phí SePay QR & Webhook HMAC-SHA256 (`PBI-76`)*

![Sơ đồ tuần tự Optimistic Locking HTTP 409 Conflict](diagrams/05_Sequence_Optimistic_Locking.png)
*Hình 3.7 – Sơ đồ tuần tự Cơ chế Khóa lạc quan Optimistic Locking HTTP `409 Conflict` (`PBI-36`)*

![Sơ đồ tuần tự Git Branch Protection & CodeQL](diagrams/06_Sequence_CICD_CodeQL.png)
*Hình 3.8 – Sơ đồ tuần tự Quy trình Git Branch Protection, CI Summary Gate & CodeQL (`PBI-77`)*

### 3.4 Thiết Kế Cơ Sở Dữ Liệu (`database/schema.sql` — `public` 20 bảng + `v2_enterprise` 26 bảng)
Toàn bộ lược đồ CSDL được quản lý tập trung tại **1 tệp duy nhất** [`database/schema.sql`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/database/schema.sql) gồm:
- **Schema `public` (Production v1 — 20 bảng)**: `users`, `password_reset_tokens`, `students` *(có `deleted_at`, `version`)*, `grade_books` *(có `deleted_at`, `version`)*, `attendances`, `leave_requests`, `schedules`, `schedule_templates`, `school_classes`, `subjects`, `exams`, `conduct_records`, `tuitions`, `payments`, `audit_logs` *(Trigger chặn UPDATE/DELETE/TRUNCATE)*, `notifications`, `messages`, `closures`, `system_settings`, `parent_students`.
- **Schema `v2_enterprise` (Kiến trúc mở rộng 3NF — 26 bảng + 10 Views + `UUIDv7`)**: Chuẩn bị cho quy mô nhiều năm học liên thông.

![Sơ đồ thực thể quan hệ ERD cốt lõi](diagrams/07_Database_ERD.png)
*Hình 3.9 – Sơ đồ thực thể quan hệ ERD cốt lõi trong `database/schema.sql`*

**Bảng 3.8 – Từ điển dữ liệu các bảng cốt lõi trong `database/schema.sql`**

| Tên Bảng (`public`) | Khóa Chính & Khóa Ngoại | Trường Quan Trọng & Ràng Buộc Kỹ Thuật |
| :--- | :--- | :--- |
| `users` | `id` (PK) | `username` (UNIQUE), `password_hash`, `role` (`BGH/GVCN/GV/HS/PH`), `token_version` (vô hiệu hóa JWT tức thì) |
| `students` | `id` (PK), `class_id` (FK), `user_id` (FK) | `student_code` (UNIQUE), `full_name`, `deleted_at` (Soft Delete), `version` (Optimistic Locking) |
| `school_classes` & `subjects` | `id` (PK), `homeroom_teacher_id` (FK) | Quản lý lớp học, phân công GVCN, môn học (`is_comment_only` hỗ trợ Đ/CĐ TT22) |
| `grade_books` | `id` (PK), `student_id` (FK), `subject_id` (FK) | `scores` (JSONB TX/GK/CK), `avg_score`, `academic_rank`, `status` (`DRAFT/SUBMITTED/APPROVED`), `deleted_at`, `version` |
| `attendances` & `leave_requests` | `id` (PK), `student_id` (FK) | `date`, `period` (`0` = GVCN đầu giờ, `1..10` = GVBM theo tiết), `status`, `approved_by` |
| `schedules` & `exams` | `id` (PK), `class_id` (FK), `teacher_id` (FK) | `day_of_week`, `period`, `room`, `academic_year`, `semester` (ràng buộc chống trùng lịch) |
| `tuitions` & `payments` | `id` (PK), `student_id` (FK), `tuition_id` (FK) | `amount`, `status` (`UNPAID/PAID`), `order_code` (UNIQUE), `sepay_tx_id` (Idempotent Webhook) |
| `audit_logs` | `id` (PK), `user_id` (FK) | `action`, `target_type`, `target_id`, `details` (JSONB) + **PostgreSQL Trigger chặn `UPDATE`/`DELETE`/`TRUNCATE`** |

### 3.5 Thiết Kế Giao Diện UI/UX (HSU Digital Campus & Code-Splitting)
- **Ngôn ngữ thiết kế**: Xanh Navy HSU (`#1B365D`), Vàng Hoàng Gia (`#D4AF37`), Đỏ Cờ HSU (`#C8102E`), bố cục Split-Screen trang đăng nhập và Sidebar điều hướng theo 5 cổng thông tin (`BGH`, `GVCN`, `GV`, `HS`, `PH`).
- **Tối ưu hiệu năng**: Áp dụng `React.lazy()` + `Suspense` tại `AppRouter.jsx`, tách vendor chunks (`vendor-react`, `vendor-xlsx`, `vendor-charts`), giảm bundle khởi tạo từ `821 kB` xuống `37.14 kB` (giảm **95.5%**).

---

## 4. CÀI ĐẶT, KIỂM THỬ VÀ TRIỂN KHAI

### 4.1 Môi Trường Vận Hành, Cấu Trúc Mã Nguồn & Đóng Gói Docker Compose
- **Cấu trúc Monorepo chuẩn hóa**:
  - `members/member2_Frontend/`: React 18 + Vite 6 + Tailwind CSS v3 + Vitest.
  - `members/member3_Backend_DB/school-management-nodejs/`: Node.js 22 + Express + Clean Architecture DI (`server.js`, `src/`).
  - `members/member4_Logic_Security/`: `tt22Calculator.js`, `rbacMiddleware.js`, `UnitOfWork.js`.
  - `members/member5_Modules_QA/`: `exportEngine.js`, `unitTestingSuite.test.js`, `gapDetection.test.js`, `playwright/`.
  - `docker-compose.yml`: Đóng gói 3 container (`postgres-db`, `backend-api`, `frontend-spa` Nginx reverse proxy).
- **Hướng dẫn chạy chi tiết từng bước**: Xem [`docs/HUONG_DAN_CHAY_HE_THONG_TUNG_BUOC.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/HUONG_DAN_CHAY_HE_THONG_TUNG_BUOC.md).

**Bảng 4.1 – Ánh xạ thành phần Clean Architecture sang mã nguồn thực tế**

| Tầng Kiến Trúc | Thành Phần | Tệp Mã Nguồn Thực Tế |
| :--- | :--- | :--- |
| **Tầng 1: Domain Entities** | Thực thể & Quy tắc nghiệp vụ | `src/entities/GradeBook.js`, `Tuition.js`, `tt22Calculator.js` |
| **Tầng 2: Application Use Cases** | Services (Constructor DI) & UoW | `src/services/GradeBookService.js`, `TuitionService.js`, `UnitOfWork.js` |
| **Tầng 3: Interface Adapters** | Controllers, Repositories, Middlewares | `src/controllers/*.js`, `src/repositories/*.js`, `rbacMiddleware.js` |
| **Tầng 4: Composition Root & UI** | Express Entry, PG Pool, React SPA | `server.js`, `db.js`, `members/member2_Frontend/src/` |

### 4.2 Thiết Kế RESTful API Trọng Tâm (Endpoints, JSON Payload & Mã Trạng Thái HTTP)
Hệ thống cung cấp bộ RESTful API chuẩn JSON (`application/json`) kèm xác thực `Authorization: Bearer <JWT>`. Chi tiết toàn bộ API được lưu tại [`docs/API_SPECIFICATION.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/API_SPECIFICATION.md).

**Bảng 4.2 – Đặc tả RESTful API trọng tâm toàn hệ thống**

| Nhóm Nghiệp Vụ | Method & Endpoint | Quyền (`RBAC`) | Mã HTTP Trả Về | Mô Tả Ngắn Gọn |
| :--- | :--- | :--- | :--- | :--- |
| **Xác thực** | `POST /api/auth/login` | Public (`loginLimiter`) | `200`, `401`, `403`, `429` | Đăng nhập, cấp JWT HS256 & `user` profile |
| **Học sinh** | `PUT /api/students/:id` | `BGH`, `GVCN` | `200`, `404`, `409` | Cập nhật hồ sơ kèm kiểm tra `version` Optimistic Locking |
| **Lên lớp** | `POST /api/students/promote` | `BGH` | `200`, `400`, `403` | Chuyển/lên lớp hàng loạt (`PBI-58`) + Audit Log |
| **Lớp & Môn** | `POST/PUT/DELETE /api/classes`, `/api/subjects` | `BGH` | `200`, `201`, `403`, `409` | Quản trị danh mục lớp học & môn học (`PBI-44`) |
| **Sổ điểm TT22** | `POST /api/gradebooks/batch` | `GV`, `GVCN`, `BGH` | `200`, `400`, `403` | Lưu đồng loạt điểm TT22 qua `UnitOfWork` ACID |
| **Tổng kết năm** | `GET /api/gradebooks/annual-summary` | `BGH`, `GVCN`, `GV`, `HS`, `PH` | `200`, `403` | Tổng hợp điểm cả năm `(HK1 + 2×HK2)/3` & xếp loại |
| **Điểm danh** | `GET /api/attendance/summary` | `BGH`, `GVCN` | `200`, `403` | Tổng hợp chuyên cần toàn trường & số HS `< 80%` |
| **Thời khóa biểu** | `POST /api/schedules` | `BGH` | `201`, `403`, `409` | Xếp lịch học, trả `409` nếu trùng GV hoặc phòng |
| **Học phí SePay** | `POST /api/tuition/:id/checkout` | `PH`, `BGH` | `200`, `404`, `409` | Tạo/tái sử dụng phiên QR SePay (`qr.sepay.vn`) |
| **Webhook QR** | `POST /api/tuition/webhook` | SePay (`HMAC-SHA256`) | `200`, `401` | Đối soát giao dịch tự động & gạch nợ Idempotent |

Ví dụ Payload mẫu cho **Optimistic Locking (`PUT /api/students/:id`)** và **Thanh toán SePay QR (`POST /api/tuition/:id/checkout`)**:
```json
// Request: PUT /api/students/HS004
{ "full_name": "Phạm Hữu Dũng", "class_id": 1, "version": 1 }

// Response 409 Conflict khi dữ liệu đã bị người khác cập nhật trước đó:
{ "error": "Dữ liệu học sinh đã được cập nhật bởi người dùng khác. Vui lòng tải lại trang.", "code": "OPTIMISTIC_LOCK_CONFLICT" }

// Response 200 OK: POST /api/tuition/12/checkout
{ "orderCode": "HTQLLH-12-1765001234", "amount": 1500000, "sepayQrUrl": "https://qr.sepay.vn/img?...", "expiresInSeconds": 900 }
```

### 4.3 Cài Đặt Các Nghiệp Vụ Trọng Tâm
1. **Công thức Thông tư 22 (`tt22Calculator.js`)**:
   $$\text{ĐTBmhk} = \frac{\sum \text{ĐĐGtx} + 2 \times \text{ĐĐGgk} + 3 \times \text{ĐĐGck}}{\text{Số ĐĐGtx} + 5}$$
   Xếp loại 4 mức (`Tốt`, `Khá`, `Đạt`, `Chưa đạt`), làm tròn 1 chữ số thập phân và kiểm tra biên `[0.0, 10.0]`.
2. **Chống xung đột TKB (`409 Conflict`)**: Phát hiện trùng giáo viên hoặc trùng phòng cùng thứ/tiết/tuần.
3. **Thanh toán Học phí SePay QR (`PBI-76`)**: Sinh ảnh QR qua `https://qr.sepay.vn/img`, đếm ngược TTL 15 phút, polling mỗi 3 giây, xác thực Webhook HMAC-SHA256 và xuất biên lai PDF A4.
4. **CRUD Lớp học/Môn học & Xuất Excel Chuyên cần (`PBI-44`)**: Tab `ClassesSubjectsTab.jsx` trong `SystemSettingsPage.jsx` gọi `POST/PUT/DELETE /api/classes` và `/api/subjects` (`requireBGH`); nút **Xuất Excel** chuyên cần trên `BGHAttendanceMonitorPage.jsx` và `AttendancePage.jsx` (kèm sửa `AttendanceRepository.js` đếm đúng số học sinh `< 80%`).
5. **Soft Delete & Optimistic Locking (`PBI-36`)**: Xóa mềm `deleted_at` trên `students` (kèm `restoreById`) và kiểm tra `version` trả `HTTP 409` khi xung đột cập nhật.
6. **Tổng kết Cả Năm & Môn Đ/CĐ Thông tư 22 (`PBI-48`, `KAN-150`)**: Xử lý môn nhận xét `Đ`/`CĐ`, tính tổng kết cả năm `(HK1 + 2×HK2)/3` và xếp loại `evaluateTT22AcademicRank` qua endpoint `GET /api/gradebooks/annual-summary`.
7. **Chuyển lớp / Lên lớp hàng loạt (`PBI-58`) & CRUD Học phí BGH (`KAN-160`)**: Endpoint `POST /api/students/promote` kèm Audit Log; quản trị khoản thu và Import/Export Excel học phí trên `BGHTuitionPage.jsx`.
8. **Hệ sinh thái Vercel Cloud & Component Tái sử dụng (`PBI-55`, `PBI-70..74`)**: `ChartCard`, `NoticeBoard`, `EventCalendar` trên BGH Dashboard; `@vercel/analytics` + `@vercel/speed-insights`; Vercel Cron `/api/cron/daily-alerts`; `blobStorage.js`, `AiAssistantService.js` (Gemini/TT22) và `redisCache.js` (Upstash Redis/TTL fallback).

### 4.4 Minh Họa Giao Diện Thực Tế Hệ Thống (5 Vai Trò & Bảo Vệ RBAC)

#### 4.4.1 Màn hình Đăng nhập (1-Click 5 Vai trò)
![Đăng nhập](../Images/01_Dang_Nhap.png)
*Hình 4.1 – Giao diện Đăng nhập HSU Split-Screen (hỗ trợ 1-Click Demo 5 vai trò)*

#### 4.4.2 Cổng Ban Giám Hiệu (`BGH`)
![BGH Dashboard](../Images/02_BGH_Dashboard.png)
*Hình 4.2 – Tổng quan Ban Giám Hiệu (`BGH Dashboard`)*

![Sổ điểm BGH](../Images/03_BGH_So_Diem.png)
*Hình 4.3 – Sổ điểm điện tử Thông tư 22 (`BGH`)*

![Hồ sơ Học sinh](../Images/04_BGH_Hoc_Sinh.png)
*Hình 4.4 – Quản lý Hồ sơ Học sinh (Phân trang & Soft Delete)*

![Giám sát chuyên cần](../Images/05_BGH_Diem_Danh.png)
*Hình 4.5 – Giám sát chuyên cần toàn trường & Xuất Excel*

![Thời khóa biểu](../Images/06_BGH_Thoi_Khoa_Bieu.png)
*Hình 4.6 – Xếp Thời khóa biểu chống xung đột tiết (`409 Conflict`)*

![Báo cáo BGH](../Images/07_BGH_Bao_Cao.png)
*Hình 4.7 – Trung tâm Báo cáo & Xét danh hiệu Thông tư 22*

![Cài đặt hệ thống](../Images/08_BGH_Cai_Dat_He_Thong.png)
*Hình 4.8 – Cài đặt Hệ thống, Quản trị Lớp/Môn & Phân quyền RBAC*

#### 4.4.3 Cổng Giáo viên Chủ nhiệm (`GVCN`) & Giáo viên Bộ môn (`GVBM`)
![Dashboard GVCN](../Images/10_GVCN_Dashboard.png)
*Hình 4.9 – Dashboard Giáo viên Chủ nhiệm (`GVCN` — Rèn luyện & Tổng quan lớp)*

![Điểm danh GVCN](../Images/11_GVCN_Diem_Danh.png)
*Hình 4.10 – Điểm danh đầu giờ vai trò Giáo viên Chủ nhiệm (`period = 0`)*

![Sổ điểm GVBM](../Images/17_GV_So_Diem.png)
*Hình 4.11 – Giao diện nhập điểm lưới Spreadsheet vai trò Giáo viên Bộ môn (`GVBM`)*

#### 4.4.4 Cổng Học sinh (`HS`), Cổng Phụ huynh (`PH`) & Bảo vệ phân quyền RBAC
![Bảng điểm HS](../Images/20_HS_Bang_Diem.png)
*Hình 4.12 – Bảng điểm chi tiết & GPA học kỳ vai trò Học sinh (`HS`)*

![TKB HS](../Images/21_HS_Thoi_Khoa_Bieu.png)
*Hình 4.13 – Thời khóa biểu học tập cá nhân vai trò Học sinh (`HS`)*

![Cổng Phụ huynh](../Images/24_PH_Cong_Phu_Huynh.png)
*Hình 4.14 – Cổng Phụ huynh (`PH` — Theo dõi học vụ & Thanh toán học phí SePay QR)*

![Đơn xin nghỉ phép](../Images/25_PH_Don_Xin_Nghi_Hoc.png)
*Hình 4.15 – Giao diện gửi Đơn xin nghỉ phép online của Phụ huynh (`PH`)*

![Chặn quyền RBAC](../Images/27_Khong_Co_Quyen.png)
*Hình 4.16 – Màn hình chặn truy cập trái phép (`403 Forbidden` — Bảo vệ RBAC)*

### 4.5 An Toàn, Bảo Mật Thông Tin & Quy Trình CI/CD
- **Stateless JWT + `token_version`**: Token HS256 kèm cơ chế vô hiệu hóa phiên khi đổi mật khẩu.
- **RBAC 5 Vai trò & Chống Brute-Force (`PBI-85 / KAN-203`)**: `authenticateToken` + `authorizeRoles` / `requireBGH` + `gvcnScopeMiddleware`, siết chặt phân quyền trên các route nhạy cảm (`schedules`, `reports`, `gradebook/lock`, `tuition` `sensitiveWriteLimiter`, `cron/daily-alerts`), đồng thời gắn `loginLimiter` (`30` lần/15 phút) cho `/api/auth/login` và giới hạn CORS chặt chẽ theo `localhost`, `*.vercel.app`, `FRONTEND_URL`.
- **Phòng chống SQL Injection, XSS & Tương thích PostgreSQL (`PBI-86 / KAN-204`)**: 100% truy vấn dùng `$1, $2` parameterized queries (kèm ép kiểu tường minh `$1::varchar, $2::varchar` trong `ReportRepository.ensureClosuresForAllClasses`); Helmet + CORS giới hạn nguồn gốc truy cập.
- **Audit Logs bất biến**: Trigger PostgreSQL chặn `UPDATE`/`DELETE`/`TRUNCATE` trên `audit_logs`.
- **GitHub Governance & SAST (`PBI-77`)**: Branch Protection trên `main` (`CI Summary Gate` 6/6 checks), `CodeQL` quét tĩnh JS/TS hàng tuần, `Dependabot` tự động cảnh báo lỗ hổng npm/Actions.

**Bảng 4.3 – Ma trận phân quyền RBAC theo 5 vai trò (`BGH`, `GVCN`, `GVBM`, `HS`, `PH`)**

| Phân Hệ / Tài Nguyên | `BGH` | `GVCN` | `GVBM` | `HS` | `PH` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Quản trị User, Lớp, Môn, Lên lớp (`PBI-44`, `PBI-58`) | Toàn quyền | Xem lớp CN | Xem phân công | ❌ | ❌ |
| Sổ điểm TT22 (`DRAFT` -> `SUBMITTED` -> `APPROVED`) | Duyệt / Mở khóa | Xem lớp CN | Nhập & Nộp | Xem cá nhân | Xem của con |
| Điểm danh 2 cấp & Đơn nghỉ phép | Giám sát & Excel | Điểm danh & Duyệt đơn | Điểm danh tiết | Xem cá nhân | Gửi đơn & Xem |
| Thời khóa biểu & Lịch thi | Xếp & Chống trùng | Xem | Xem lịch dạy | Xem lịch học | Xem lịch con |
| Học phí SePay QR & Biên lai PDF | Cấu hình & Đối soát | ❌ | ❌ | ❌ | Thanh toán & Tải PDF |
| Nhật ký Kiểm toán (`audit_logs`) & Cài đặt | Toàn quyền | ❌ | ❌ | ❌ | ❌ |

### 4.6 Kịch Bản Kiểm Thử & Kết Quả Thực Tế (Cập nhật 14/12/2026)

**Bảng 4.4 – Tổng hợp kết quả kiểm thử tự động toàn hệ thống (100% PASS)**

| Phân Hệ Kiểm Thử | Thành Viên Phụ Trách | Số Lượng Test Cases | Tỷ Lệ Đạt | Kết Quả Thực Tế | Lệnh Kiểm Thử Tự Động |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Backend Unit & DI / PBI-36, 44, 48, 58, 85, 86, 95 / SePay** | Huỳnh Trung Tính & Võ Duy Bình | **142 / 142** *(4 skipped)* | **100%** | ✅ **ALL PASS** | `npm run test:backend` |
| **Live API & RBAC Integration (Express + Neon DB)** | Võ Duy Bình | **23 / 23** | **100%** | ✅ **ALL PASS** | Live Express Smoke Suite |
| **Core Logic & Security TT22** | Trần Quang Vinh | **132 / 132** *(12 files)* | **100%** | ✅ **ALL PASS** | `npm run test:security` |
| **QA Automation Suite** | Nguyễn Minh Quốc Bảo | **261 / 261** | **100%** | ✅ **ALL PASS** | `npm run test:qa` |
| **Frontend Component (Vitest)** | Võ Hoàng Sơn | **47 / 47** *(14 files)* | **100%** | ✅ **ALL PASS** | `npm test --prefix members/member2_Frontend` |
| **Frontend Production Build** | Võ Hoàng Sơn | **713 modules** | **100%** | ✅ **0 Error** | `npm run build --prefix members/member2_Frontend` |
| **Playwright E2E (Chrome)** | Nguyễn Minh Quốc Bảo | **23 / 23** | **100%** | ✅ **ALL PASS** | `npm run test:playwright` |

#### Ảnh Chụp Minh Chứng Kiểm Thử Tự Động Playwright E2E

![E2E Gradebook](../members/member5_Modules_QA/testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--luoi-diem-nhan-du-lieu-tu-api-page-data.png)
*Hình 4.17 – Kiểm thử tự động Playwright E2E: Sổ điểm & Import Excel (`KAN-159`)*

![E2E Attendance](../members/member5_Modules_QA/testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--hien-thi-4-khoi-kpi-chuyen-can-kan-171.png)
*Hình 4.18 – Kiểm thử tự động Playwright E2E: Giám sát Chuyên cần BGH (`KAN-171`)*

![E2E Conduct](../members/member5_Modules_QA/testing-screenshots/06-nhật-ký-rèn-luyện/06-conduct-record--gvcn-mo-duoc-dashboard-chu-nhiem-chua-tab-ren-luyen.png)
*Hình 4.19 – Kiểm thử tự động Playwright E2E: Nhật ký Rèn luyện GVCN (`KAN-177`)*

### 4.7 Kết Quả Triển Khai Thực Tế
- **Frontend Production (Vercel)**: [https://htqllh-frontend.vercel.app](https://htqllh-frontend.vercel.app)
- **Backend Production (Vercel)**: [https://htqllh-backend.vercel.app](https://htqllh-backend.vercel.app) (`/api/health`)
- **Neon PostgreSQL (`neondb`)**: Đã chạy thực tế `public` (20 bảng + `deleted_at`/`version` `PBI-36`, `18` học sinh, `264` sổ điểm, `5` lớp, `18` môn) và `v2_enterprise` (26 bảng + 10 Views).
- **Dual-Remote Git**: Đồng bộ song song GitHub (`origin`) và Bitbucket (`bitbucket`).

---

## 5. KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

### 5.1 Kết Luận Đối Chiếu Theo Từng Mục Tiêu (`MT1` – `MT4`) & Đóng Góp 5 Thành Viên
Đối chiếu trực tiếp với 4 mục tiêu đã đặt ra tại Mục 1 (Nhập đề), hệ thống đã hoàn thành đầy đủ và vượt chỉ tiêu đề ra, đồng thời khối lượng công việc được phân bổ công bằng **20.0% mỗi thành viên** (xem Bảng 0.1 và Bảng 0.2).

**Bảng 5.1 – Đối chiếu mức độ hoàn thành theo 4 Mục tiêu (`MT1` – `MT4`)**

| Mã Mục Tiêu | Nội Dung Mục Tiêu Đề Ra Ở Mục 1 (Nhập Đề) | Kết Quả Đạt Được & Minh Chứng Thực Tế | Trạng Thái |
| :---: | :--- | :--- | :---: |
| **`MT1`** | Chuẩn hóa nghiệp vụ TT22 & Quản trị học vụ khép kín 5 tác nhân | Hoàn thiện 11 phân hệ, 43 Use Cases, 5 Portals (`BGH`, `GVCN`, `GV`, `HS`, `PH`), công thức ĐTBmhk/Đ-CĐ/Tổng kết cả năm TT22, Lịch thi (`PBI-83`), Phân công giảng dạy (`PBI-95`), Quản lý Phụ huynh–Học sinh. | ✅ **Đạt 100%** |
| **`MT2`** | Kiến trúc Clean Architecture & Toàn vẹn dữ liệu ACID | Chuẩn hóa Constructor DI (`PBI-75`), 20+ Repositories (`$1,$2`), `UnitOfWork` ACID, Soft Delete + Optimistic Locking (`PBI-36`), Trigger `audit_logs`. | ✅ **Đạt 100%** |
| **`MT3`** | Tích hợp thanh toán SePay QR & Xuất báo cáo Excel/PDF A4 | Hoàn thiện SePay QR + Webhook HMAC-SHA256 (`PBI-76`), Duyệt thanh toán thủ công BGH (`G13`), Import/Export Excel (`xlsx-js-style`) & Phiếu điểm/Biên lai PDF A4 (`jsPDF`). | ✅ **Đạt 100%** |
| **`MT4`** | Bảo mật RBAC, Kiểm thử tự động 100% & Triển khai Cloud CI/CD | RBAC 5 vai trò + `loginLimiter`, **142/142** Backend, **23/23** Live API, **132/132** Security, **261/261** QA, **47/47** Vitest, **713 modules** Build, **23/23** E2E, CI/CD + Vercel/Neon. | ✅ **Đạt 100%** |

### 5.2 Hạn Chế Còn Tồn Đọng
Sau khi hợp nhất toàn bộ các nhánh hoàn thiện (**PR #86**, **PR #87**, **PR #91**), các nghiệp vụ cốt lõi và màn hình quản trị đã vận hành đầy đủ; hệ thống chỉ còn một số điểm hoàn thiện nâng cao ở quy mô vận hành thực tế:
- **Kích hoạt đầy đủ dịch vụ Cloud phụ trợ (từ Fallback sang Production):** Các adapter cho Vercel Blob (`PBI-72`), Upstash Redis (`PBI-74`) và Vercel Cron Secret (`PBI-71`) đã cài đặt sẵn fallback an toàn ở môi trường học tập; khi triển khai quy mô trường thật cần gắn đủ biến môi trường tương ứng trên Vercel Dashboard.
- **Mở rộng bộ kiểm thử E2E Playwright cho các màn hình vừa hợp nhất:** Bộ 23 ca Playwright E2E hiện phủ tốt luồng đăng nhập, sổ điểm, chuyên cần, lịch thi và rèn luyện; cần bổ sung thêm kịch bản E2E tự động cho luồng Quản lý Phụ huynh–Học sinh đa con, duyệt thanh toán thủ công BGH (`G13`) và phân công giảng dạy (`PBI-95`).
- **Tối ưu hóa quy mô dữ liệu lớn:** Các bảng dữ liệu lớn đã hỗ trợ phân trang phía máy chủ (`20` dòng/trang), tuy nhiên biểu đồ thống kê lịch sử nhiều năm cần bổ sung cơ chế cache Redis hoặc materialized view khi số lượng học sinh vượt ngưỡng nhiều nghìn hồ sơ.

### 5.3 Hướng Phát Triển Mở Rộng (Cloud Production Configuration)
Các module tích hợp Vercel Cloud đã được viết sẵn adapter và fallback an toàn; khi triển khai quy mô trường thật chỉ cần gắn thêm biến môi trường trên Vercel Dashboard:
1. **`BLOB_READ_WRITE_TOKEN` (`PBI-72`)**: Kích hoạt lưu trữ Vercel Blob thật thay cho local metadata fallback.
2. **`GEMINI_API_KEY` (`PBI-73`)**: Kích hoạt Gemini 2.0 Flash thật song song với TT22 Rule Engine.
3. **`UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` (`PBI-74`)**: Kích hoạt cache phân tán đa node thay cho Memory TTL fallback.
4. **`CRON_SECRET` (`PBI-71`)**: Bảo vệ lịch chạy tự động Vercel Cron `0 1 * * *` mỗi sáng.

---

## TÀI LIỆU THAM KHẢO (CHUẨN HARVARD — ISO 5966)

1. Bộ Giáo dục và Đào tạo 2021, *Thông tư số 22/2021/TT-BGDĐT quy định về đánh giá học sinh trung học cơ sở và học sinh trung học phổ thông*, Bộ Giáo dục và Đào tạo, Hà Nội.
2. Fowler, M 2002, *Patterns of Enterprise Application Architecture*, Addison-Wesley Professional, Boston.
3. Martin, R C 2017, *Clean Architecture: A Craftsman's Guide to Software Structure and Design*, Prentice Hall, Upper Saddle River.
4. Meta Platforms & Vite Team 2025, *React 18 and Vite 6 Official Documentation*, viewed 05 December 2026, <https://react.dev/>.
5. OWASP Foundation 2021, *OWASP Top 10 Web Application Security Risks*, viewed 05 December 2026, <https://owasp.org/Top10/>.
6. PostgreSQL Global Development Group 2025, *PostgreSQL 18 Documentation*, viewed 05 December 2026, <https://www.postgresql.org/docs/>.
7. SePay JSC 2025, *Tài liệu tích hợp SePay QR & Webhook xác thực giao dịch*, viewed 05 December 2026, <https://docs.sepay.vn/>.

---

## PHỤ LỤC

### Phụ Lục A: Liên Kết Hệ Thống & Hồ Sơ Kỹ Thuật Trong Repository
- **Bản Tổng Quan Dành Cho Leader**: [`docs/TONG_QUAN_TOAN_BO_HE_THONG_CHO_LEADER.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/TONG_QUAN_TOAN_BO_HE_THONG_CHO_LEADER.md)
- **Hướng Dẫn Chạy Từng Bước**: [`docs/HUONG_DAN_CHAY_HE_THONG_TUNG_BUOC.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/HUONG_DAN_CHAY_HE_THONG_TUNG_BUOC.md)
- **Đặc Tả API & Kiến Trúc**: [`docs/API_SPECIFICATION.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/API_SPECIFICATION.md), [`docs/KIEN_TRUC_CHI_TIET_HE_THONG.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/KIEN_TRUC_CHI_TIET_HE_THONG.md)
- **Hồ Sơ Yêu Cầu & Kiểm Thử**: [`docs/USE_CASES.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/USE_CASES.md), [`docs/UAT_Testing_Plan.md`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/docs/UAT_Testing_Plan.md)
- **GitHub Project Board**: [HTQLLH - Sprint 5 & 6 Board](https://github.com/users/DYBInh2k5/projects/7)
- **Slide Thuyết Trình Canva**: [https://www.canva.com/d/75iOEEpReWqgOuN](https://www.canva.com/d/75iOEEpReWqgOuN)

### Phụ Lục B: Bộ Lệnh Khởi Động & Kiểm Thử Nhanh
```powershell
# Chạy đồng thời Frontend (5173) & Backend (8081)
npm run dev

# Chạy từng bộ kiểm thử tự động
npm run test:backend                           # 142/142 PASS (4 skipped)
npm run test:security                          # 132/132 PASS (12 files)
npm run test:qa                                # 261/261 PASS
npm test --prefix members/member2_Frontend     # 47/47 PASS (14 files)
npm run test:playwright                        # 23/23 PASS (Chrome E2E)
npm run test:gaps                              # Kiểm toán Gap Detection
```

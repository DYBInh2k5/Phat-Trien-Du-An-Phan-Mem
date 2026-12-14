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
| **Giảng viên hướng dẫn (GVHD)** | **ThS. Trần Thị Trường Thi** |
| **Nhóm thực hiện** | **Group 2 — PTDAPM (5 thành viên)** |
| **Trưởng nhóm (PM & Lead BA)** | **Võ Duy Bình** |
| **Thành viên thực hiện** | Võ Duy Bình, Võ Hoàng Sơn, Huỳnh Trung Tính, Trần Quang Vinh, Nguyễn Minh Quốc Bảo |
| **Học kỳ / Niên khóa** | Học kỳ 2631 — Năm học 2026–2027 |
| **Thời gian hoàn thành** | Tháng 12 / Năm 2026 (TP. Hồ Chí Minh) |

</div>

---

## TRANG ĐẦU ĐỀ (BÌA PHỤ & THÔNG TIN NHÓM THỰC HIỆN)

- **Tên đề tài**: **Xây dựng hệ thống quản lý trường học**.
- **Tên hệ thống**: Hệ thống Quản lý Lớp học & Học vụ THPT theo Thông tư 22/2021/TT-BGDĐT (**HTQLLH / EduManage Pro**).
- **Ngành đào tạo**: Kỹ thuật Phần mềm — Khoa Công nghệ Thông tin, Trường Đại học Hoa Sen (HSU).
- **Danh sách 5 thành viên nhóm phát triển**:

**Bảng 0.1 – Danh sách thành viên nhóm phát triển và tỷ lệ đóng góp**

| STT | Họ và Tên                      | Vai Trò Trong Nhóm                                           | Phân Hệ Phụ Trách Chính                                                                                                                                                                                                                                     | Tỷ Lệ Đóng Góp |
| :-: | :-------------------------------- | :------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-----------------: |
|  1  | **Võ Duy Bình**           | **Quản lý dự án & Phân tích nghiệp vụ trưởng** | Điều phối quy trình Agile/Scrum; đặc tả yêu cầu phần mềm (SRS 43 Use Cases) và ma trận truy xuất (RTM); thiết kế lược đồ CSDL hợp nhất; phát triển quản trị lớp/môn, xóa mềm, khóa lạc quan và kiểm soát quy trình CI/CD.    |   **20.0%**   |
|  2  | **Võ Hoàng Sơn**         | **Trưởng nhóm Giao diện (Frontend Lead)**            | Thiết kế giao diện Web SPA (React 18, Vite 6, Tailwind CSS v3) cho 5 cổng thông tin; xây dựng bảng điểm dạng lưới, thời khóa biểu, biểu đồ thống kê, hồ sơ người dùng và tối ưu tách gói mã nguồn.                              |   **20.0%**   |
|  3  | **Huỳnh Trung Tính**      | **Trưởng nhóm Máy chủ & CSDL (Backend / DBA Lead)** | Xây dựng RESTful API (Node.js, Express) theo kiến trúc Clean Architecture 4 tầng; thiết kế tầng Repository truy vấn PostgreSQL; tích hợp thanh toán SePay QR, thông báo Gmail SMTP và triển khai dịch vụ đám mây.                           |   **20.0%**   |
|  4  | **Trần Quang Vinh**        | **Trưởng nhóm Nghiệp vụ lõi & Bảo mật**          | Phân tích và cài đặt thuật toán tính điểm theo Thông tư 22/2021/TT-BGDĐT; xây dựng cơ chế xác thực JWT, phân quyền 5 vai trò (RBAC), giao dịch nguyên tử Unit of Work, nhật ký kiểm toán bất biến và lược đồ mở rộng 3NF. |   **20.0%**   |
|  5  | **Nguyễn Minh Quốc Bảo** | **Trưởng nhóm Kiểm thử (QA/QC) & Xuất báo cáo**  | Xây dựng kế hoạch kiểm thử tổng thể và kịch bản UAT; phát triển bộ xuất/nhập dữ liệu Excel, phiếu điểm và biên lai PDF khổ A4; vận hành kiểm thử tự động đa tầng (End-to-End, QA Suite) và đóng gói Docker.                 |   **20.0%**   |

**Bảng 0.2 – Phân công nhiệm vụ chi tiết theo từng giai đoạn triển khai**

| Thành viên                      | Giai đoạn Phân tích & Thiết kế                                                                                                                                   | Giai đoạn Cài đặt (Frontend / Backend / CSDL)                                                                                                                                              | Giai đoạn Kiểm thử, Tài liệu & Triển khai                                                                                                                        |
| :-------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Võ Duy Bình**           | Soạn thảo đặc tả SRS chuẩn IEEE 830 (43 Use Cases), ma trận truy xuất RTM, thiết kế ERD trên `database/schema.sql` và điều phối tiến độ Sprint.    | Cài đặt cơ chế xóa mềm (`deleted_at`), khóa lạc quan (`version`) chống ghi đè, chức năng quản trị lớp/môn và xuất Excel chuyên cần.                                   | Thiết lập quy trình bảo vệ nhánh GitHub, kiểm tra chất lượng mã nguồn tự động, đồng bộ Neon PostgreSQL và biên soạn báo cáo tổng kết.          |
| **Võ Hoàng Sơn**         | Thiết kế giao diện HSU Digital Campus, luồng điều hướng 5 cổng thông tin (`BGH`, `GVCN`, `GVBM`, `HS`, `PH`) và phương án tối ưu tải trang. | Xây dựng `AuthContext`, `SemesterContext`, định tuyến tách gói (`React.lazy`), sổ điểm điện tử, thời khóa biểu, quản lý học phí, lịch thi và biểu đồ trực quan. | Phát triển 47 ca kiểm thử giao diện bằng Vitest, cấu hình kiểm tra mã nguồn ESLint 9, kiểm tra hiển thị đa thiết bị và tối ưu gói triển khai.     |
| **Huỳnh Trung Tính**      | Thiết kế kiến trúc Clean Architecture 4 tầng, chuẩn hóa tiêm phụ thuộc (Constructor DI) và đặc tả giao diện lập trình RESTful API.                    | Cài đặt Composition Root tại `server.js`, hơn 20 lớp Repository tham số hóa SQL, luồng thanh toán SePay QR, đối soát Webhook HMAC-SHA256 và dịch vụ email SMTP.               | Triển khai máy chủ Serverless trên Vercel, cấu hình tác vụ định kỳ, bộ nhớ đệm Redis và xác minh 142 ca kiểm thử ở tầng máy chủ.                 |
| **Trần Quang Vinh**        | Phân tích quy chế Thông tư 22/2021/TT-BGDĐT, thiết kế ma trận phân quyền RBAC 5 vai trò và lược đồ CSDL mở rộng 26 bảng đạt chuẩn 3NF.          | Cài đặt mô-đun tính điểm Thông tư 22 (`tt22Calculator.js`), giao dịch `UnitOfWork`, phân quyền `rbacMiddleware`, xác thực JWT kèm `token_version` và `AuditLogger`.  | Xây dựng và xác minh 132 ca kiểm thử logic và bảo mật, rà soát phòng chống SQL Injection, CSRF, IDOR và cơ chế Trigger bất biến trên `audit_logs`. |
| **Nguyễn Minh Quốc Bảo** | Lập kế hoạch kiểm thử tổng thể, xây dựng kịch bản kiểm thử chấp nhận người dùng (`UAT-01` đến `UAT-06`) và chuẩn hóa biểu mẫu Excel/PDF.  | Cài đặt `exportEngine.js` (xuất/nhập Excel bằng SheetJS và tạo PDF A4 bằng `jsPDF`) cùng nghiệp vụ xét lên lớp hàng loạt.                                                  | Vận hành 261 ca kiểm thử tự động QA Suite, 23 kịch bản Playwright E2E trên trình duyệt Chrome và đóng gói môi trường qua Docker Compose.             |

---

## TRÍCH YẾU (ABSTRACT)

### Tiếng Việt

Đồ án **"Xây dựng hệ thống quản lý trường học"** tập trung phát triển sản phẩm **"Hệ thống Quản lý Lớp học & Học vụ THPT theo Thông tư 22/2021/TT-BGDĐT (HTQLLH / EduManage Pro)"** nhằm số hóa toàn diện quy trình quản lý học vụ, sổ điểm và kết nối gia đình – nhà trường tại bậc trung học phổ thông. Hệ thống được thiết kế theo mô hình ứng dụng web một trang (SPA) với **React 18, Vite 6 và Tailwind CSS v3**; tầng máy chủ **Node.js và Express** tuân thủ kiến trúc **Clean Architecture 4 tầng** kết hợp các mẫu thiết kế **Dependency Injection, Repository và Unit of Work**; tầng dữ liệu sử dụng **PostgreSQL 18 Serverless (Neon Cloud)** hỗ trợ xóa mềm và khóa lạc quan chống xung đột cập nhật. Về nghiệp vụ, phần mềm đáp ứng đầy đủ quy trình cho năm nhóm người dùng (Ban Giám hiệu, Giáo viên chủ nhiệm, Giáo viên bộ môn, Học sinh, Phụ huynh), bao gồm tính điểm và xếp loại theo Thông tư 22, điểm danh hai cấp, xếp thời khóa biểu chống trùng lịch, quản lý phúc khảo, xuất nhập dữ liệu Excel/PDF A4, thanh toán học phí trực tuyến qua SePay QR và nhật ký kiểm toán bất biến. Hệ thống đã được kiểm thử tự động đồng bộ từ mức đơn vị đến giao diện đầu cuối và triển khai vận hành ổn định trên nền tảng đám mây Vercel.

### English (Abstract)

The capstone project **"Building a School Management System"** delivers **"High School Classroom & Academic Management System (HTQLLH / EduManage Pro)"**, a web-based platform aligned with the Vietnamese Ministry of Education and Training's **Circular 22/2021/TT-BGDĐT**. The frontend is built as a responsive **React 18, Vite 6, and Tailwind CSS v3** single-page application, while the **Node.js/Express** backend strictly follows **four-layer Clean Architecture** with **Constructor Dependency Injection, Repository, and ACID Unit of Work** patterns over **Neon Serverless PostgreSQL 18** featuring soft deletion and optimistic locking. Supporting five role-based portals (Principal Board, Homeroom Teacher, Subject Teacher, Student, and Parent), the system covers weighted Circular-22 grading, two-tier attendance tracking, conflict-free timetable and exam scheduling, grade review workflows, Excel/A4 PDF reporting, **SePay QR** tuition payment with HMAC-SHA256 webhook verification, and immutable audit logging. Comprehensive automated testing across unit, security, integration, and end-to-end layers alongside CI/CD pipelines confirms the system's reliability and readiness for deployment.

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
2. **Hình 2.1**: Kiến trúc Clean Architecture 4 tầng đồng tâm & Dependency Rule.
3. **Hình 2.2**: Hệ sinh thái Công nghệ, Thư viện & Công cụ Phát triển.
4. **Hình 2.3**: Sơ đồ hạ tầng đám mây Hybrid Serverless (Vercel + Neon PostgreSQL + SePay QR).
5. **Hình 3.1**: Sơ đồ Use Case vai trò Ban Giám Hiệu (`BGH`).
6. **Hình 3.2**: Sơ đồ Use Case vai trò Giáo viên Chủ nhiệm (`GVCN`).
7. **Hình 3.3**: Sơ đồ Use Case vai trò Giáo viên Bộ môn (`GVBM`).
8. **Hình 3.4**: Sơ đồ Use Case vai trò Học sinh (`HS`).
9. **Hình 3.5**: Sơ đồ Use Case vai trò Phụ huynh (`PH`).
10. **Hình 3.6**: Sơ đồ tuần tự Luồng thanh toán học phí SePay QR & Webhook HMAC-SHA256.
11. **Hình 3.7**: Sơ đồ tuần tự Cơ chế Khóa lạc quan Optimistic Locking HTTP `409 Conflict`.
12. **Hình 3.8**: Sơ đồ tuần tự Quy trình Git Branch Protection, CI Summary Gate & CodeQL.
13. **Hình 3.9**: Sơ đồ thực thể quan hệ ERD cốt lõi trong `database/schema.sql`.
14. **Hình 4.1**: Kiến trúc đóng gói đa container với Docker Compose & Nginx.
15. **Hình 4.2**: Giao diện Đăng nhập HSU Split-Screen (hỗ trợ 1-Click Demo 5 vai trò).
16. **Hình 4.3**: Tổng quan Ban Giám Hiệu (`BGH Dashboard`).
17. **Hình 4.4**: Sổ điểm điện tử Thông tư 22 (`BGH`).
18. **Hình 4.5**: Quản lý Hồ sơ Học sinh (Phân trang & Soft Delete).
19. **Hình 4.6**: Giám sát chuyên cần toàn trường & Xuất Excel.
20. **Hình 4.7**: Xếp Thời khóa biểu chống xung đột tiết (`409 Conflict`).
21. **Hình 4.8**: Trung tâm Báo cáo & Xét danh hiệu Thông tư 22.
22. **Hình 4.9**: Cài đặt Hệ thống, Quản trị Lớp/Môn & Phân quyền RBAC.
23. **Hình 4.10**: Sổ liên lạc & Quản lý Thông báo Phụ huynh (`BGH`).
24. **Hình 4.11**: Dashboard Giáo viên Chủ nhiệm (`GVCN` — Rèn luyện & Tổng quan lớp).
25. **Hình 4.12**: Điểm danh đầu giờ vai trò Giáo viên Chủ nhiệm (`period = 0`).
26. **Hình 4.13**: Giao diện nhập điểm lưới Spreadsheet vai trò Giáo viên (`GVCN` / `GVBM`).
27. **Hình 4.14**: Bảng điểm chi tiết & GPA học kỳ vai trò Học sinh (`HS`).
28. **Hình 4.15**: Thời khóa biểu học tập cá nhân vai trò Học sinh (`HS`).
29. **Hình 4.16**: Lịch kiểm tra & Thi định kỳ vai trò Học sinh (`HS`).
30. **Hình 4.17**: Cổng Phụ huynh (`PH` — Theo dõi học vụ & Thanh toán học phí SePay QR).
31. **Hình 4.18**: Giao diện gửi Đơn xin nghỉ phép online của Phụ huynh (`PH`).
32. **Hình 4.19**: Màn hình chặn truy cập trái phép (`403 Forbidden` — Bảo vệ RBAC).
33. **Hình 4.20**: Mô hình Kim tự tháp Kiểm thử đa tầng & Cổng kiểm soát chất lượng CI/CD.
34. **Hình 4.21**: Kiểm thử tự động Playwright E2E: Sổ điểm & Import Excel.
35. **Hình 4.22**: Kiểm thử tự động Playwright E2E: Giám sát Chuyên cần BGH.
36. **Hình 4.23**: Kiểm thử thực tế Nhật ký Rèn luyện & Tổng quan lớp vai trò Giáo viên Chủ nhiệm (`GVCN`).
37. **Hình 4.2**: Kết quả kiểm thử RESTful API thực tế trên môi trường Vercel Production (`/api/health`, `/api/auth/login`, `/api/classes`, `/api/subjects`, chặn `401`).
38. **Hình 4.3**: Giao diện Đăng nhập HSU Split-Screen (hỗ trợ 1-Click Demo 5 vai trò).
39. **Hình 4.4**: Tổng quan Ban Giám Hiệu (`BGH Dashboard`).
40. **Hình 4.5**: Sổ điểm điện tử Thông tư 22 (`BGH`).
41. **Hình 4.6**: Quản lý Hồ sơ Học sinh (Phân trang & Soft Delete).
42. **Hình 4.7**: Giám sát chuyên cần toàn trường & Xuất Excel.
43. **Hình 4.8**: Xếp Thời khóa biểu chống xung đột tiết (`409 Conflict`).
44. **Hình 4.9**: Trung tâm Báo cáo & Xét danh hiệu Thông tư 22.
45. **Hình 4.10**: Cài đặt Hệ thống, Quản trị Lớp/Môn & Phân quyền RBAC.
46. **Hình 4.11**: Sổ liên lạc & Quản lý Thông báo Phụ huynh (`BGH`).
47. **Hình 4.12**: Dashboard Giáo viên Chủ nhiệm (`GVCN` — Rèn luyện & Tổng quan lớp).
48. **Hình 4.13**: Điểm danh đầu giờ vai trò Giáo viên Chủ nhiệm (`period = 0`).
49. **Hình 4.14**: Giao diện nhập điểm lưới Spreadsheet vai trò Giáo viên (`GVCN` / `GVBM`).
50. **Hình 4.15**: Bảng điểm chi tiết & GPA học kỳ vai trò Học sinh (`HS`).
51. **Hình 4.16**: Thời khóa biểu học tập cá nhân vai trò Học sinh (`HS`).
52. **Hình 4.17**: Lịch kiểm tra & Thi định kỳ vai trò Học sinh (`HS`).
53. **Hình 4.18**: Cổng Phụ huynh (`PH` — Theo dõi học vụ & Thanh toán học phí SePay QR).
54. **Hình 4.19**: Giao diện gửi Đơn xin nghỉ phép online của Phụ huynh (`PH`).
55. **Hình 4.20**: Màn hình chặn truy cập trái phép (`403 Forbidden` — Bảo vệ RBAC).
56. **Hình 4.21**: Mô hình Kim tự tháp Kiểm thử đa tầng & Cổng kiểm soát chất lượng CI/CD.
57. **Hình 4.22**: Kết quả chạy bộ kiểm thử đơn vị tầng Backend (`npm run test:backend` — 142/142 đạt).
58. **Hình 4.23**: Báo cáo kết quả kiểm thử tự động Playwright HTML Report (23/23 ca đạt trên Google Chrome).
59. **Hình 4.24**: Kiểm thử tự động Playwright E2E: Sổ điểm & Import Excel.
60. **Hình 4.25**: Kiểm thử tự động Playwright E2E: Giám sát Chuyên cần BGH.
61. **Hình 4.26**: Kiểm thử thực tế Nhật ký Rèn luyện & Tổng quan lớp vai trò Giáo viên Chủ nhiệm (`GVCN`).

---

## DANH MỤC BẢNG BIỂU (LIST OF TABLES)

1. **Bảng 0.1**: Danh sách thành viên nhóm phát triển và tỷ lệ đóng góp.
2. **Bảng 0.2**: Phân công nhiệm vụ chi tiết theo từng giai đoạn triển khai.
3. **Bảng 0.3**: Danh mục từ viết tắt và thuật ngữ sử dụng trong đồ án.
4. **Bảng 1.1**: Tổng hợp lộ trình lựa chọn công nghệ theo tuần (Sprint 1 & Sprint 2).
5. **Bảng 2.1**: Danh mục chi tiết công nghệ, thư viện, phần mềm và công cụ phát triển.
6. **Bảng 2.2**: Tổng hợp lựa chọn Công nghệ, Kiến trúc, Mẫu thiết kế & Bảo mật theo từng Tuần / Sprint.
7. **Bảng 3.1**: Phân bổ 11 Phân hệ chức năng & 43 Use Cases theo tác nhân.
8. **Bảng 3.2**: Đặc tả Use Case UC-01: Đăng nhập & Xác thực JWT + RBAC.
9. **Bảng 3.3**: Đặc tả Use Case UC-08: Xếp Thời Khóa Biểu Chống Xung Đột (`409 Conflict`).
10. **Bảng 3.4**: Đặc tả Use Case UC-12: Nhập Điểm & Tính ĐTBmhk Theo Thông Tư 22.
11. **Bảng 3.5**: Đặc tả Use Case UC-19: Điểm Danh 2 Cấp UAT-06 & Giám Sát Chuyên Cần.
12. **Bảng 3.6**: Đặc tả Use Case UC-23: Gửi & Duyệt Đơn Xin Nghỉ Phép Online.
13. **Bảng 3.7**: Đặc tả Use Case UC-33: Thanh Toán Học Phí SePay QR & Webhook HMAC-SHA256.
14. **Bảng 3.8**: Từ điển dữ liệu các bảng cốt lõi trong `database/schema.sql`.
15. **Bảng 4.1**: Ánh xạ thành phần Clean Architecture sang mã nguồn thực tế.
16. **Bảng 4.2**: Đặc tả RESTful API trọng tâm toàn hệ thống.
17. **Bảng 4.3**: Ma trận phân quyền RBAC theo 5 vai trò (`BGH`, `GVCN`, `GVBM`, `HS`, `PH`).
18. **Bảng 4.4**: Tổng hợp kết quả kiểm thử tự động toàn hệ thống.
19. **Bảng 5.1**: Đối chiếu mức độ hoàn thành theo 4 Mục tiêu (`MT1` – `MT4`).

---

## DANH MỤC TỪ VIẾT TẮT & THUẬT NGỮ (GLOSSARY)

**Bảng 0.3 – Danh mục từ viết tắt và thuật ngữ sử dụng trong đồ án**

| Từ Viết Tắt              | Nghĩa Tiếng Anh / Đầy Đủ                                     | Giải Thích Ngắn Gọn Trong Dự Án                                    |
| :-------------------------- | :----------------------------------------------------------------- | :----------------------------------------------------------------------- |
| **HTQLLH**            | Hệ thống Quản lý Lớp học                                     | Tên mã dự án hệ thống quản lý giáo dục THPT                    |
| **TT22**              | Thông tư 22/2021/TT-BGDĐT                                       | Quy chế đánh giá, xếp loại học sinh THCS/THPT hiện hành         |
| **BGH / GVCN / GVBM** | Ban Giám Hiệu / GV Chủ nhiệm / GV Bộ môn                     | Ba nhóm tài khoản quản trị và giảng dạy trong nhà trường      |
| **HS / PH**           | Học sinh / Phụ huynh                                             | Hai nhóm tài khoản thụ hưởng dịch vụ giáo dục                  |
| **RBAC**              | Role-Based Access Control                                          | Cơ chế kiểm soát truy cập theo 5 vai trò người dùng             |
| **JWT**               | JSON Web Token                                                     | Chuỗi mã hóa xác thực phiên không trạng thái (Stateless)        |
| **DI / DIP**          | Dependency Injection / Dependency Inversion                        | Tiêm phụ thuộc qua Constructor & Đảo ngược phụ thuộc            |
| **UoW / ACID**        | Unit of Work / Atomicity, Consistency, Isolation, Durability       | Quản lý giao dịch CSDL nguyên tử bảo toàn dữ liệu               |
| **SePay QR**          | Cổng thanh toán QR tự động SePay                              | Sinh mã QR động (`qr.sepay.vn`) & đối soát Webhook tự động    |
| **SRS / RTM / UAT**   | Software Requirements Spec / Traceability Matrix / Acceptance Test | Hồ sơ đặc tả IEEE 830, ma trận truy xuất & kiểm thử chấp nhận |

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
2. **`MT2` — Kiến trúc Clean Architecture & Toàn vẹn dữ liệu ACID**: Áp dụng kiến trúc 4 tầng đồng tâm với cơ chế tiêm phụ thuộc qua Constructor (Constructor Dependency Injection), giao dịch nguyên tử ACID (`UnitOfWork`), xóa mềm (`deleted_at`), khóa lạc quan (`version`) và nhật ký kiểm toán bất biến (`audit_logs`).
3. **`MT3` — Tích hợp thanh toán trực tuyến & Xuất báo cáo chuẩn hóa**: Tích hợp cổng **SePay QR** đối soát tự động qua Webhook HMAC-SHA256, hỗ trợ Import/Export Excel (`xlsx` / `xlsx-js-style`) và xuất Phiếu báo điểm, Biên lai PDF khổ A4 (`jsPDF`).
4. **`MT4` — Bảo mật RBAC, Kiểm thử tự động & Triển khai Cloud CI/CD**: Bảo vệ API bằng JWT, `token_version` và RBAC 5 vai trò; vận hành kiểm thử tự động đa tầng (Backend, Logic/Security, QA Suite, Frontend Vitest, Playwright E2E); thiết lập GitHub Branch Protection + CodeQL SAST và triển khai trực tuyến trên Vercel + Neon PostgreSQL.

Phạm vi hệ thống phục vụ **5 nhóm người dùng (Actors)**:

1. **Ban Giám Hiệu (`BGH`)**: Quản trị người dùng & phân quyền, CRUD Học sinh / Lớp học / Môn học, phân công GVCN, giám sát chuyên cần toàn trường + Xuất Excel, phê duyệt/mở khóa sổ điểm, cấu hình học phí & kiểm toán Audit Trail.
2. **Giáo Viên Chủ Nhiệm (`GVCN`)**: Điểm danh đầu giờ (`period = 0`), duyệt đơn xin nghỉ phép online của phụ huynh, quản lý nhật ký rèn luyện (`conduct_records`), đánh giá hạnh kiểm & xuất phiếu báo điểm.
3. **Giáo Viên Bộ Môn (`GV`)**: Điểm danh theo tiết (`period = 1..10` — UAT-06), nhập điểm lưới Spreadsheet + Import/Export Excel từ file mẫu, nộp sổ điểm chờ duyệt.
4. **Học Sinh (`HS`)**: Tra cứu bảng điểm chi tiết từng môn, GPA thang 10 và 4.0, biểu đồ tiến độ Recharts, thời khóa biểu tuần, lịch thi và chuyên cần cá nhân.
5. **Phụ Huynh (`PH`)**: Cổng phụ huynh theo dõi điểm số/chuyên cần/rèn luyện của con, gửi đơn xin nghỉ phép online, nhắn tin GVCN, thanh toán học phí qua **SePay QR** và tải biên lai PDF A4.

### 1.3 Phương Pháp Tiếp Cận, Kết Cấu Báo Cáo & Quy Trình Agile/Scrum (6 Sprints)

Báo cáo được tổ chức thành 5 phần chính: **Mục 1 (Nhập đề)** trình bày bối cảnh, mục tiêu (`MT1`–`MT4`) và phương pháp triển khai; **Mục 2** tổng hợp cơ sở lý thuyết, Clean Architecture và lựa chọn công nghệ; **Mục 3** đi sâu phân tích đặc tả Use Case, sơ đồ tuần tự, thiết kế CSDL và UI/UX; **Mục 4** trình bày thiết kế RESTful API, cài đặt nghiệp vụ trọng tâm, ảnh giao diện thực tế, bảo mật, kiểm thử và triển khai; **Mục 5** kết luận đối chiếu từng mục tiêu (`MT1`–`MT4`), nêu hạn chế và hướng phát triển.

Nhóm áp dụng quy trình **Agile / Scrum** kéo dài 15 tuần qua **6 Sprints**, kết hợp theo dõi tiến độ đồng bộ trên ba nền tảng quản trị dự án: **Jira Cloud**, **ClickUp** và **Trello**.

![Lộ trình triển khai Agile/Scrum 6 Sprints](diagrams/01_Sprint_Roadmap.png)
*Hình 1.1 – Lộ trình triển khai Agile/Scrum 6 Sprints của nhóm Group 2*

**Bảng 1.1 – Tổng hợp lộ trình lựa chọn công nghệ theo tuần (Sprint 1 & Sprint 2)**

| Sprint             |       Tuần       | Chuyên Đề / Hạng Mục      | Công Nghệ Hệ Thống Chọn Áp Dụng                                                                               |
| :----------------- | :----------------: | :----------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| **Sprint 1** | **Tuần 2** | UI / UX                        | **Web** (React 18 + Vite 6 + Tailwind CSS v3 SPA)                                                              |
| **Sprint 1** | **Tuần 3** | Database                       | **PostgreSQL** (Neon PG 18 Cloud / Docker PG 16)                                                               |
| **Sprint 1** | **Tuần 4** | Architecture                   | **Clean Architecture** (4 tầng đồng tâm)                                                                   |
| **Sprint 1** | **Tuần 5** | Pattern                        | **Repository Pattern**, **Unit of Work**, **Dependency Injection**, **Dependency Inversion** |
| **Sprint 2** | **Tuần 10** | Export                         | **Excel**, **PDF**, **CSV**                                                                        |
| **Sprint 2** | **Tuần 11** | Authentication / Authorization | **JWT**, **CORS**, **CSRF** *(miễn nhiễm qua Stateless Bearer JWT)*                            |
| **Sprint 2** | **Tuần 12** | Logging                        | **Logging** (`AuditLogger.js` + `audit_logs` bất biến)                                                   |
| **Sprint 2** | **Tuần 13** | Testing                        | **Unit Test** (kèm Integration & Playwright E2E)                                                              |

---

## 2. CƠ SỞ LÝ THUYẾT & CÔNG NGHỆ

### 2.1 Kiến Trúc Clean Architecture 4 Tầng & Dependency Inversion

Hệ thống tuân thủ nghiêm ngặt nguyên lý phụ thuộc một chiều (**Dependency Rule**) do Robert C. Martin đề xuất, theo đó các vòng tròn phía trong không được phép biết hoặc phụ thuộc vào bất kỳ chi tiết cài đặt nào của vòng tròn phía ngoài. Cụ thể, mô hình được tổ chức thành bốn tầng đồng tâm: **Tầng 1 (Domain Entities)** chứa các thực thể cốt lõi (`GradeBook`, `Tuition`) và bộ quy tắc tính điểm Thông tư 22 hoàn toàn thuần túy; **Tầng 2 (Application Use Cases)** gồm các lớp Service điều phối nghiệp vụ và giao dịch `UnitOfWork`, chỉ giao tiếp với tầng dữ liệu thông qua giao diện trừu tượng được tiêm vào bằng Constructor Dependency Injection; **Tầng 3 (Interface Adapters)** chuyển đổi dữ liệu giữa thế giới bên ngoài và nghiệp vụ thông qua các Controller, Middleware phân quyền và hơn 20 lớp Repository; **Tầng 4 (Frameworks & Drivers)** đóng vai trò Composition Root (`server.js`), kết nối cơ sở dữ liệu PostgreSQL (`pg.Pool`), Express Router và giao diện React SPA. Cách phân tách này giúp mã nguồn dễ kiểm thử đơn vị độc lập, giảm phụ thuộc vào framework cụ thể và thuận tiện bảo trì lâu dài.

![Kiến trúc Clean Architecture 4 tầng & Dependency Rule](diagrams/02_Clean_Architecture.png)
*Hình 2.1 – Kiến trúc Clean Architecture 4 tầng đồng tâm & Dependency Rule*

### 2.2 Công Nghệ Lập Trình, Thư Viện, Phần Mềm & Hạ Tầng Sử Dụng

Để bảo đảm tính ổn định, khả năng mở rộng, bảo mật dữ liệu học vụ và quy trình phát triển chuyên nghiệp theo chuẩn công nghiệp, hệ thống kết hợp đồng bộ nhiều nhóm công nghệ từ giao diện, máy chủ, cơ sở dữ liệu, kiểm thử tự động đến hạ tầng đám mây và công cụ cộng tác:

1. **Tầng Giao diện Web SPA (Frontend):** Xây dựng trên **React 18** (`^18.3.1`) kết hợp **React Router DOM v6** (`^6.30.6`) cho điều hướng đa cổng thông tin. Quá trình đóng gói sử dụng **Vite 6** (`^6.4.6`) cùng cấu hình tách gói **Rollup** (`manualChunks`) nhằm giảm dung lượng tải ban đầu. Giao diện áp dụng **Tailwind CSS v3** (`^3.4.19`), **PostCSS** và **Autoprefixer** để thiết kế đáp ứng đa màn hình; trực quan hóa số liệu học tập qua **Recharts** (`^3.11.2`); xử lý bảng tính Excel bằng **SheetJS** (`xlsx ^0.18.5`, `xlsx-js-style ^1.2.0`); tạo phiếu điểm và biên lai khổ A4 bằng **jsPDF**; đồng thời theo dõi hiệu năng thực tế bằng **@vercel/analytics** và **@vercel/speed-insights**.
2. **Tầng Máy chủ & API (Backend):** Phát triển trên **Node.js 22.x** (chuẩn ES Modules) với **Express.js** (`^4.21.2` ở dịch vụ chính và **Express 5.3.0** ở mô-đun API chuẩn hóa), giao tiếp PostgreSQL thông qua **node-postgres (`pg`)**. Bảo mật giao tiếp và phiên làm việc sử dụng **JSON Web Token (`jsonwebtoken`)**, mã hóa mật khẩu một chiều **bcryptjs**, kiểm soát nguồn gốc truy cập **cors**, chống tấn công vét cạn **express-rate-limit**, thiết lập HTTP header an toàn **Helmet**, kiểm tra ràng buộc dữ liệu đầu vào bằng **Zod**, ghi log có cấu trúc bằng **Pino / Pino-HTTP**, tài liệu hóa API tự động qua **Swagger UI Express**, gửi email xác thực OTP qua **Nodemailer** (Gmail SMTP) và kiểm tra chữ ký **HMAC-SHA256** (`crypto`).
3. **Tầng Cơ sở dữ liệu, Bộ nhớ đệm & Tích hợp ngoài:** Dữ liệu học vụ lưu trữ trên **PostgreSQL 18 Serverless (Neon Cloud)** ở môi trường trực tuyến và **PostgreSQL 15 Alpine** khi đóng gói Docker cục bộ. Ngoài ra, hệ thống tích hợp **Vercel Blob Storage** cho tệp tin, **Upstash Redis** cho bộ nhớ đệm phân tán (kèm cơ chế fallback trong bộ nhớ), cổng thanh toán **SePay QR** (`qr.sepay.vn` kết hợp Webhook tự động), và **Groq Cloud / Gemini API** cho tính năng Trợ lý AI học vụ.
4. **Kiểm thử tự động, Kiểm soát chất lượng & DevOps:** Hệ thống được kiểm chứng ở nhiều tầng bằng **Node.js Test Runner** (`node --test`), **Vitest** (`^3.2.7`), **React Testing Library** và **jsdom** cho kiểm thử đơn vị giao diện; **Playwright** (`^1.65.2`) và **Cypress** (`^16.4.0`) cho kiểm thử đầu cuối trên trình duyệt thật; **Postman / Newman** (`newman@6`) cho kiểm thử tập hợp API; **ESLint 9**, **Biome** và **Commitlint** cho chuẩn hóa mã nguồn và thông điệp commit. Toàn bộ mã nguồn được đóng gói bằng **Docker & Docker Compose** (phục vụ Frontend qua **Nginx** reverse proxy), quản lý phiên bản song song trên **GitHub** (Actions CI/CD, Branch Protection, **CodeQL SAST**, **Dependabot**) và **Bitbucket**, triển khai thực tế trên **Vercel Cloud**.
5. **Công cụ Phân tích, Thiết kế & Quản trị dự án:** Nhóm sử dụng **Visual Studio Code** làm môi trường lập trình chính, **Draw.io** để thiết kế toàn bộ sơ đồ kiến trúc, Use Case, Sequence và ERD; **Canva** cho thiết kế slide báo cáo; cùng bộ ba công cụ quản trị Agile gồm **Jira Cloud**, **ClickUp** và **Trello**.

**Bảng 2.1 – Danh mục chi tiết công nghệ, thư viện, phần mềm và công cụ phát triển**

| Nhóm Công Nghệ                        | Công Nghệ / Phần Mềm / Thư Viện                                                                                 | Phiên Bản / Nền Tảng                                          | Vai Trò & Phạm Vi Áp Dụng Trong Hệ Thống                                                                         |
| :--------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| **Frontend Core**                  | React, React Router DOM, Vite, Rollup                                                                                 | React `18.3.1`, Vite `6.4.6`                                  | Xây dựng SPA 5 cổng thông tin, tách gói `React.lazy()` giảm dung lượng tải ban đầu                       |
| **UI, Biểu đồ & Xuất tệp**    | Tailwind CSS, PostCSS, Recharts, SheetJS, jsPDF                                                                       | Tailwind `3.4.19`, Recharts `3.11.2`, `xlsx-js-style 1.2.0` | Thiết kế giao diện HSU Digital Campus, biểu đồ điểm/chuyên cần, xuất/nhập Excel & PDF A4                   |
| **Backend & API**                  | Node.js, Express, `pg`, Zod, Swagger UI, Pino                                                                       | Node `22.x`, Express `4.21` / `5.3`, Zod `4.6.7`          | RESTful API Clean Architecture 4 tầng, xác thực schema, tài liệu OpenAPI/Swagger và structured logging           |
| **Bảo mật & Tích hợp**         | JWT, bcryptjs, Helmet, CORS, Rate Limit, Nodemailer, SePay QR, Groq/Gemini                                            | `jsonwebtoken 9.x`, `bcryptjs 3.0.3`, `nodemailer 10.6`     | Xác thực không trạng thái, RBAC 5 vai trò, chống Brute-Force, OTP SMTP, thanh toán QR HMAC-SHA256 & AI         |
| **Cơ sở dữ liệu & Cache**      | PostgreSQL (Neon Cloud & Docker), Upstash Redis, Vercel Blob                                                          | PostgreSQL `18` / `15-alpine`                                 | Lưu trữ quan hệ chuẩn 3NF, xóa mềm, khóa lạc quan, cache phân tán và lưu trữ tệp                         |
| **Kiểm thử & Chất lượng mã** | `node --test`, Vitest, React Testing Library, Playwright, Cypress, Newman, ESLint, Biome                            | Vitest `3.2.7`, Playwright `1.65.2`, Biome `2.6.9`          | Tự động hóa kiểm thử Unit, Security, Integration, E2E trình duyệt thật và kiểm tra chuẩn mã nguồn        |
| **DevOps, Cloud & Quản lý**      | Docker Compose, Nginx, GitHub Actions, CodeQL, Dependabot, Vercel, Bitbucket, Draw.io, Jira, ClickUp, Trello, VS Code | Cloud & Containerized                                             | Đóng gói 3 container, CI/CD tự động, quét lỗ hổng SAST, thiết kế sơ đồ và quản lý tiến độ 15 tuần |

![Hệ sinh thái công nghệ & công cụ phát triển](diagrams/08_Tech_Stack_Overview.png)
*Hình 2.2 – Hệ sinh thái Công nghệ, Thư viện & Công cụ Phát triển toàn hệ thống*

![Hạ tầng đám mây Hybrid Serverless](diagrams/03_Cloud_Architecture.png)
*Hình 2.3 – Sơ đồ hạ tầng đám mây Hybrid Serverless (Vercel + Neon PostgreSQL + SePay QR)*

### 2.3 Các Mẫu Thiết Kế Áp Dụng (Design Patterns)

1. **Repository Pattern**: Hơn 20 lớp Repository cô lập hoàn toàn câu lệnh SQL tham số hóa khỏi tầng nghiệp vụ và cung cấp cơ chế In-Memory Fallback khi chạy ngoại tuyến.
2. **Unit of Work Pattern (`UnitOfWork.js`)**: Bảo đảm tính nguyên tử (**ACID**) khi lưu hàng loạt bảng điểm hoặc gạch nợ học phí và phát hành biên lai.
3. **Constructor Dependency Injection**: Toàn bộ Services và Controllers nhận phụ thuộc qua `constructor({ ... })` và được lắp ráp duy nhất tại `server.js` (Composition Root).
4. **Singleton Connection Pool (`db.js`)**: Tái sử dụng tối đa 20 kết nối PostgreSQL qua `pg.Pool`, tránh cạn kiệt tài nguyên trên môi trường Serverless.

### 2.4 Bảng Tổng Hợp Đối Chiếu Công Nghệ, Kiến Trúc, Mẫu Thiết Kế & Bảo Mật

**Bảng 2.2 – Tổng hợp lựa chọn Công nghệ, Kiến trúc, Mẫu thiết kế & Bảo mật theo từng Tuần / Sprint**

| STT |  Sprint  |  Tuần  | Nhóm Hạng Mục       | Công Nghệ / Mô Hình        |    Lựa Chọn Của Hệ Thống    | Giải Thích Chi Tiết & Vị Trí Cài Đặt Thực Tế                                                                                                                                                                                                             |
| :-: | :------: | :------: | :--------------------- | :----------------------------- | :------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  1  | Sprint 1 | Tuần 2 | **UI / UX**      | WinForms                       |         Không sử dụng         | Không xây dựng ứng dụng desktop WinForms.                                                                                                                                                                                                                     |
|  2  | Sprint 1 | Tuần 2 | **UI / UX**      | **Web**                  |     **Có sử dụng**     | **React 18 SPA** (Vite 6 + Tailwind CSS v3 + React Router v6) chạy responsive trên máy tính và di động (`members/member2_Frontend/`).                                                                                                               |
|  3  | Sprint 1 | Tuần 2 | **UI / UX**      | Mobile (Native)                |         Không sử dụng         | Không xây dựng ứng dụng di động thuần riêng biệt.                                                                                                                                                                                                        |
|  4  | Sprint 1 | Tuần 3 | **Database**     | SQL Server                     |         Không sử dụng         | Không sử dụng Microsoft SQL Server.                                                                                                                                                                                                                             |
|  5  | Sprint 1 | Tuần 3 | **Database**     | **PostgreSQL**           |     **Có sử dụng**     | **PostgreSQL 18 Serverless (Neon Cloud)** và **PostgreSQL 16 (Docker)**, quản lý tập trung tại `database/schema.sql`.                                           |
|  6  | Sprint 1 | Tuần 3 | **Database**     | MySQL / MariaDB                |         Không sử dụng         | Không sử dụng.                                                                                                                                                                                                                                                  |
|  7  | Sprint 1 | Tuần 3 | **Database**     | Supabase                       |         Không sử dụng         | Không sử dụng.                                                                                                                                                                                                                                                  |
|  8  | Sprint 1 | Tuần 3 | **Database**     | MongoDB                        |         Không sử dụng         | Không sử dụng.                                                                                                                                                                                                                                                  |
|  9  | Sprint 1 | Tuần 4 | **Architecture** | 3-Layer Architecture           |       Không dùng thuần       | Kế thừa tư duy phân tầng nhưng đảo chiều phụ thuộc theo Clean Architecture.                                                                                                                                                                             |
| 10 | Sprint 1 | Tuần 4 | **Architecture** | N-Layer Architecture           |       Không dùng thuần       | Không dùng N-Layer truyền thống phụ thuộc trực tiếp xuống CSDL.                                                                                                                                                                                           |
| 11 | Sprint 1 | Tuần 4 | **Architecture** | **Clean Architecture**   | **Có sử dụng (Chính)** | **4 tầng đồng tâm**: Entities (`src/entities/`) ← Services (`src/services/`) ← Adapters (`src/controllers/`, `src/repositories/`, `src/middleware/`) ← Composition Root (`server.js`).                                                    |
| 12 | Sprint 1 | Tuần 4 | **Architecture** | Event-Driven Architecture      |       Không dùng thuần       | Chỉ dùng Webhook callback bất đồng bộ cho SePay QR.                                                                                                                                                                                                          |
| 13 | Sprint 1 | Tuần 4 | **Architecture** | Microservice                   |         Không sử dụng         | Tổ chức dạng **Modular Monolith**.                                                                                                                                                                                                                        |
| 14 | Sprint 1 | Tuần 5 | **Pattern**      | **Repository Pattern**   |     **Có sử dụng**     | Hơn 20 lớp Repository cô lập hoàn toàn SQL tham số hóa kèm In-Memory Fallback.                                                                                                                                                                            |
| 15 | Sprint 1 | Tuần 5 | **Pattern**      | MVVM                           |         Không sử dụng         | Frontend dùng React Component + Context (`AuthContext`, `SemesterContext`) + Hooks.                                                                                                                                                                           |
| 16 | Sprint 1 | Tuần 5 | **Pattern**      | MVC                            |       Không dùng thuần       | Backend áp dụng Clean Architecture (Controllers là Interface Adapters mỏng).                                                                                                                                                                                   |
| 17 | Sprint 1 | Tuần 5 | **Pattern**      | **Unit of Work**         |     **Có sử dụng**     | `UnitOfWork.js` bảo đảm giao dịch ACID (`BEGIN/COMMIT/ROLLBACK`).                                                  |
| 18 | Sprint 1 | Tuần 5 | **Pattern**      | **Dependency Injection** |     **Có sử dụng**     | **Constructor DI** toàn diện, lắp ráp duy nhất tại Composition Root `server.js`.                                           |
| 19 | Sprint 1 | Tuần 5 | **Pattern**      | **Dependency Inversion** |     **Có sử dụng**     | Tầng Use Cases (`src/services/`) không `import` trực tiếp `pg` hay Express.                                                                                                                                                                              |
| 20 | Sprint 2 | Tuần 10 | **Export**       | **Excel**                |     **Có sử dụng**     | `xlsx` / `xlsx-js-style` (`exportEngine.js`): Xuất và nhập bảng điểm, học sinh, lịch thi, rèn luyện, chuyên cần.                                                                                                                                 |
| 21 | Sprint 2 | Tuần 10 | **Export**       | **PDF**                  |     **Có sử dụng**     | `jsPDF` và Print CSS khổ A4: Xuất Phiếu báo điểm Thông tư 22 và Biên lai học phí điện tử SePay QR.                                                                                                                                               |
| 22 | Sprint 2 | Tuần 10 | **Export**       | **CSV**                  |     **Có sử dụng**     | Đồng bộ danh sách hạng mục công việc chuẩn hóa định dạng CSV cho Jira.                                                                                                                                                                                |
| 23 | Sprint 2 | Tuần 11 | **Auth / Authz** | **JWT**                  |     **Có sử dụng**     | `jsonwebtoken` (HS256, 24h) kèm `token_version` vô hiệu hóa token và RBAC 5 vai trò.                                                                                                                                                                     |
| 24 | Sprint 2 | Tuần 11 | **Auth / Authz** | **CORS**                 |     **Có sử dụng**     | Middleware `cors` giới hạn nguồn gốc hợp lệ (`localhost`, `*.vercel.app`, `FRONTEND_URL`).                                                                                                                                                           |
| 25 | Sprint 2 | Tuần 11 | **Auth / Authz** | **CSRF**                 |  **Áp dụng phòng vệ**  | API dùng **Stateless Bearer JWT** trong Header `Authorization` (không lưu cookie phiên tự gửi) nên miễn nhiễm CSRF truyền thống; Webhook SePay QR xác thực **HMAC-SHA256**.                                                             |
| 26 | Sprint 2 | Tuần 12 | **Logging**      | **Logging**              |     **Có sử dụng**     | `AuditLogger.js` ghi vết bất biến vào `audit_logs` (PostgreSQL Trigger chặn `UPDATE`/`DELETE`/`TRUNCATE`). |
| 27 | Sprint 2 | Tuần 13 | **Testing**      | **Unit Test**            |     **Có sử dụng**     | Kiểm thử tự động đa tầng bằng `node --test`, Vitest (Logic/Security & Frontend), QA Automation Suite và Playwright E2E trên Chrome.                                                                                                                    |

---

## 3. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

### 3.1 Đặc Tả Yêu Cầu Phần Mềm (SRS IEEE 830, 11 Phân Hệ & 43 Use Cases)

Toàn bộ yêu cầu nghiệp vụ được đặc tả chuẩn IEEE 830 tại `docs/USE_CASES.md` và truy xuất qua `docs/Requirements_Traceability_Matrix.md`, phủ **43 Use Cases** trên **11 Phân hệ**.

**Bảng 3.1 – Phân bổ 11 Phân hệ chức năng & 43 Use Cases theo tác nhân**

| STT | Phân Hệ Chức Năng                            | Số UC | Tác Nhân Chính                 | Tài Liệu / Mã Nguồn Đối Chiếu                                       |
| :-: | :----------------------------------------------- | :----: | :-------------------------------- | :------------------------------------------------------------------------- |
|  1  | Xác thực, JWT & Phân quyền RBAC              |   5   | Tất cả 5 vai trò               | `authMiddleware.js`, `rbacMiddleware.js`                               |
|  2  | Quản trị Học sinh, Lớp học & Môn học      |   6   | `BGH`, `GVCN`                 | `StudentRepository.js`, `ClassRepository.js`, `SubjectRepository.js` |
|  3  | Thời khóa biểu & Lịch thi                    |   4   | `BGH`, `GV`, `HS`, `PH`   | `ScheduleRepository.js`, `ExamRepository.js`                           |
|  4  | Điểm danh 2 cấp UAT-06 & Đơn nghỉ phép    |   5   | `BGH`, `GVCN`, `GV`, `PH` | `AttendanceRepository.js`, `LeaveRequestRepository.js`                 |
|  5  | Sổ điểm Thông tư 22 & Rèn luyện           |   6   | `BGH`, `GVCN`, `GV`, `HS` | `GradeBookService.js`, `tt22Calculator.js`, `ConductRepository.js`   |
|  6  | Toàn vẹn dữ liệu ACID, Soft Delete & Locking |   3   | `BGH`, `GV`, Hệ thống       | `UnitOfWork.js`, cơ chế `deleted_at` và `version`                 |
|  7  | Nhật ký Kiểm toán bất biến (Audit Trail)   |   2   | `BGH`, Hệ thống               | `AuditLogger.js`, Trigger PostgreSQL `audit_logs`                      |
|  8  | Sổ liên lạc, Nhắn tin & Thông báo          |   4   | `BGH`, `GVCN`, `PH`         | `MessageRepository.js`, `NotificationRepository.js`                    |
|  9  | Học phí & Thanh toán SePay QR                 |   4   | `BGH`, `PH`, SePay Webhook    | `TuitionService.js`, `VietQrPaymentModal.jsx`                          |
| 10 | Xuất/Nhập Excel & Báo cáo PDF A4             |   2   | `BGH`, `GVCN`, `GV`, `PH` | `exportEngine.js`, `BGHTuitionPage.jsx`                                |
| 11 | Hiệu năng Cloud, Cron Alerts & CI/CD           |   2   | Hệ thống, DevOps                | `.github/workflows/`, `vercel.json`, `redisCache.js`                 |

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

| Thuộc Tính                       | Nội Dung Đặc Tả                                                                                                                                                                                                                                                                                          |
| :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tên Use Case**            | `UC-01`: Đăng nhập hệ thống & cấp phát phiên JWT (`POST /api/auth/login`)                                                                                                                                                                                                                        |
| **Mô tả**                  | Cho phép người dùng (`BGH`, `GVCN`, `GV`, `HS`, `PH`) đăng nhập bằng tài khoản/mật khẩu hoặc 1-Click Demo Role để nhận Access Token JWT.                                                                                                                                           |
| **Actor**                    | `BGH`, `GVCN`, `GV`, `HS`, `PH`                                                                                                                                                                                                                                                                    |
| **Use Case liên quan**      | `UC-02` (Đổi mật khẩu & tăng `token_version`), `UC-03` (Quên mật khẩu qua OTP Gmail SMTP)                                                                                                                                                                                                      |
| **Điều kiện kích hoạt** | Người dùng mở màn hình Đăng nhập (`/login`) và nhấn nút **Đăng nhập**.                                                                                                                                                                                                                |
| **Tiền điều kiện**       | Tài khoản tồn tại trong bảng `users` với trạng thái hoạt động.                                                                                                                                                                                                                                  |
| **Hậu điều kiện**        | Hệ thống trả về JWT HS256 (hạn 24h) chứa `userId`, `role`, `token_version`, chuyển hướng đúng Portal theo vai trò và ghi vết vào `audit_logs`.                                                                                                                                        |
| **Luồng sự kiện chính**  | 1. Người dùng nhập `username`/`password`.2. Frontend gửi `POST /api/auth/login`.3. `AuthController` gọi `AuthService` đối chiếu mật khẩu đã hash `bcrypt`.4. Hệ thống sinh JWT + trả thông tin `user` (không kèm `password_hash`) -> chuyển vào Dashboard tương ứng. |
| **Luồng sự kiện phụ**    | **Sai thông tin**: Trả về `401 Unauthorized` kèm thông báo lỗi.**Tài khoản bị khóa**: Trả về `403 Forbidden`.                                                                                                                                                                   |

**Bảng 3.3 – Đặc tả Use Case UC-08: Xếp Thời Khóa Biểu Chống Xung Đột (409 Conflict)**

| Thuộc Tính                       | Nội Dung Đặc Tả                                                                                                                                                                                                                                     |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tên Use Case**            | `UC-08`: Xếp Thời khóa biểu & Kiểm tra xung đột lịch (`POST /api/schedules`)                                                                                                                                                                |
| **Mô tả**                  | Ban Giám hiệu thêm hoặc chỉnh sửa tiết học theo lớp, thứ, tiết, giáo viên và phòng học; hệ thống tự động chặn xung đột.                                                                                                         |
| **Actor**                    | `BGH`                                                                                                                                                                                                                                                 |
| **Use Case liên quan**      | `UC-09` (Xem TKB cá nhân/lớp theo tuần cho `GV`, `HS`, `PH`)                                                                                                                                                                                |
| **Điều kiện kích hoạt** | BGH chọn lớp, môn, giáo viên, thứ/tiết, phòng học và nhấn **Lưu tiết học**.                                                                                                                                                         |
| **Tiền điều kiện**       | Đã đăng nhập với quyền `BGH`; Lớp học, Môn học và Giáo viên tồn tại hợp lệ.                                                                                                                                                         |
| **Hậu điều kiện**        | Tiết học được lưu vào bảng `schedules` (học kỳ tương ứng) và hiển thị tức thì trên lịch của lớp, giáo viên, học sinh, phụ huynh.                                                                                            |
| **Luồng sự kiện chính**  | 1. Frontend gửi `POST /api/schedules`.2. `ScheduleService` kiểm tra trùng giáo viên hoặc trùng phòng học tại cùng `(academic_year, semester, day_of_week, period)`.3. Nếu không trùng, lưu bản ghi mới và trả `201 Created`. |
| **Luồng sự kiện phụ**    | **Phát hiện trùng GV hoặc phòng**: Trả `409 Conflict` kèm chi tiết lớp/tiết bị trùng để BGH điều chỉnh.                                                                                                                        |

**Bảng 3.4 – Đặc tả Use Case UC-12: Nhập Điểm & Tính ĐTBmhk Theo Thông Tư 22**

| Thuộc Tính                       | Nội Dung Đặc Tả                                                                                                                                                                                                                                                                                |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tên Use Case**            | `UC-12`: Nhập điểm lưới Spreadsheet, Import Excel & Tính ĐTBmhk TT22 (`POST /api/gradebooks/batch`)                                                                                                                                                                                     |
| **Mô tả**                  | Giáo viên nhập điểm đánh giá thường xuyên (hệ số 1), giữa kỳ (hệ số 2), cuối kỳ (hệ số 3) hoặc kết quả Đạt/Chưa đạt (`Đ`/`CĐ`) cho môn nhận xét.                                                                                                             |
| **Actor**                    | `GV` (Giáo viên bộ môn), `BGH` (xem/duyệt)                                                                                                                                                                                                                                                |
| **Use Case liên quan**      | `UC-13` (Nộp/Khóa sổ điểm 4 bước), `UC-14` (Tổng kết cả năm `GET /api/gradebooks/annual-summary`)                                                                                                                                                                                 |
| **Điều kiện kích hoạt** | Giáo viên chọn Lớp, Môn học, Học kỳ trên Sổ điểm điện tử và nhấn **Lưu bảng điểm** hoặc **Import Excel**.                                                                                                                                                        |
| **Tiền điều kiện**       | Sổ điểm chưa bị khóa (`status != 'APPROVED'`), giáo viên được phân công giảng dạy hợp lệ.                                                                                                                                                                                       |
| **Hậu điều kiện**        | Toàn bộ điểm lớp được tính lại `ĐTBmhk` theo `tt22Calculator.js` và lưu nguyên tử qua `UnitOfWork` ACID.                                                                                                                                                                      |
| **Luồng sự kiện chính**  | 1. Giáo viên nhập điểm trực tiếp hoặc tải lên file `.xlsx`.2. Frontend/Backend kiểm tra biên điểm `[0.0, 10.0]` (hoặc `Đ`/`CĐ`).3. `GradeBookService` mở `UnitOfWork` (`BEGIN`), cập nhật đồng loạt và `COMMIT`.4. Ghi `audit_logs` và trả `200 OK`. |
| **Luồng sự kiện phụ**    | **Sổ điểm đã khóa**: Trả `403 Forbidden`.**Lỗi SQL giữa chừng**: `ROLLBACK` toàn bộ batch tránh sai lệch dữ liệu.                                                                                                                                                  |

**Bảng 3.5 – Đặc tả Use Case UC-19: Điểm Danh 2 Cấp UAT-06 & Giám Sát Chuyên Cần**

| Thuộc Tính                       | Nội Dung Đặc Tả                                                                                                                                                                                                                                                           |
| :--------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tên Use Case**            | `UC-19`: Điểm danh đầu giờ (`GVCN`) và theo tiết học (`GVBM`), tổng hợp chuyên cần toàn trường (`BGH`)                                                                                                                                                 |
| **Mô tả**                  | Ghi nhận trạng thái chuyên cần (`PRESENT`, `ABSENT_EXCUSED`, `ABSENT_UNEXCUSED`, `LATE`) theo ngày và tiết học (`period = 0..10`), đồng thời thống kê tỷ lệ chuyên cần và xuất Excel.                                                           |
| **Actor**                    | `GVCN`, `GV`, `BGH`                                                                                                                                                                                                                                                     |
| **Use Case liên quan**      | `UC-23` (Đơn xin nghỉ phép của Phụ huynh tự động liên kết trạng thái có phép)                                                                                                                                                                                |
| **Điều kiện kích hoạt** | GV chọn lớp/ngày/tiết và bấm **Lưu điểm danh**; hoặc BGH mở **Giám sát chuyên cần** và bấm **Xuất Excel Chuyên cần**.                                                                                                                   |
| **Tiền điều kiện**       | Đã đăng nhập đúng vai trò (`GVCN`, `GV`, `BGH`).                                                                                                                                                                                                                |
| **Hậu điều kiện**        | Bản ghi chuyên cần lưu vào bảng `attendances`; thống kê lớp/học sinh `< 80%` cập nhật chính xác.                                                                                                                                                            |
| **Luồng sự kiện chính**  | 1. GV đánh dấu trạng thái từng học sinh và gửi `POST /api/attendance/batch`.2. BGH xem dashboard giám sát gọi `GET /api/attendance/summary` (`AttendanceRepository.js`).3. BGH nhấn **Xuất Excel** để tải file `.xlsx` báo cáo chuyên cần. |
| **Luồng sự kiện phụ**    | **Thiếu dữ liệu ngày**: Hệ thống mặc định phạm vi học kỳ hiện hành và hiển thị cảnh báo lớp dưới ngưỡng `80%`.                                                                                                                                |

**Bảng 3.6 – Đặc tả Use Case UC-23: Gửi & Duyệt Đơn Xin Nghỉ Phép Online**

| Thuộc Tính                       | Nội Dung Đặc Tả                                                                                                                                                                                                                                             |
| :--------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tên Use Case**            | `UC-23`: Phụ huynh gửi đơn xin nghỉ học & GVCN phê duyệt (`POST /api/leave-requests`)                                                                                                                                                               |
| **Mô tả**                  | Phụ huynh tạo đơn xin nghỉ phép cho con theo khoảng ngày và lý do; GVCN nhận thông báo và thực hiện Duyệt/Từ chối trực tuyến.                                                                                                              |
| **Actor**                    | `PH`, `GVCN`                                                                                                                                                                                                                                                |
| **Use Case liên quan**      | `UC-19` (Điểm danh chuyên cần), `UC-28` (Thông báo nội bộ)                                                                                                                                                                                          |
| **Điều kiện kích hoạt** | Phụ huynh nhấn **Gửi đơn xin nghỉ** trên Cổng Phụ huynh; GVCN nhấn **Duyệt / Từ chối**.                                                                                                                                                |
| **Tiền điều kiện**       | Phụ huynh được liên kết với học sinh trong bảng `parent_students`.                                                                                                                                                                                   |
| **Hậu điều kiện**        | Bản ghi `leave_requests` cập nhật trạng thái `PENDING` -> `APPROVED` / `REJECTED` kèm `approved_by`.                                                                                                                                            |
| **Luồng sự kiện chính**  | 1. PH chọn học sinh, từ ngày – đến ngày, lý do và gửi `POST /api/leave-requests`.2. GVCN xem danh sách đơn chờ duyệt, nhấn **Duyệt** (`PATCH /api/leave-requests/:id`).3. Hệ thống lưu trạng thái và thông báo lại cho PH. |
| **Luồng sự kiện phụ**    | **PH gửi đơn cho HS không thuộc quyền liên kết**: Chặn với `403 Forbidden`.                                                                                                                                                                   |

**Bảng 3.7 – Đặc tả Use Case UC-33: Thanh Toán Học Phí SePay QR & Webhook HMAC-SHA256**

| Thuộc Tính                       | Nội Dung Đặc Tả                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tên Use Case**            | `UC-33`: Thanh toán học phí trực tuyến qua SePay QR & đối soát Webhook tự động                                                                                                                                                                                                                                                                                                                                                                          |
| **Mô tả**                  | Phụ huynh thanh toán khoản thu học phí bằng mã QR ngân hàng động (`qr.sepay.vn`); hệ thống tự động gạch nợ và xuất biên lai PDF A4 khi nhận Webhook từ SePay.                                                                                                                                                                                                                                                                               |
| **Actor**                    | `PH`, Hệ thống SePay Webhook                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Use Case liên quan**      | `UC-34` (BGH quản trị khoản thu & Import/Export Excel học phí trên `BGHTuitionPage.jsx`)                                                                                                                                                                                                                                                                                                                                                                   |
| **Điều kiện kích hoạt** | Phụ huynh bấm **Thanh toán học phí** trên `ParentPortal`.                                                                                                                                                                                                                                                                                                                                                                                              |
| **Tiền điều kiện**       | Khoản thu trong bảng `tuitions` ở trạng thái `UNPAID` hoặc `PENDING`.                                                                                                                                                                                                                                                                                                                                                                                    |
| **Hậu điều kiện**        | Bảng `payments` ghi nhận giao dịch `PAID` (Idempotent), `tuitions` cập nhật `PAID`, sinh số biên lai PDF A4.                                                                                                                                                                                                                                                                                                                                          |
| **Luồng sự kiện chính**  | 1. Frontend gọi `POST /api/tuition/:id/checkout` tạo/tái sử dụng phiên `OPEN` (TTL 15 phút) và nhận `sepayQrUrl`.2. PH quét QR chuyển khoản trên app ngân hàng.3. SePay gọi `POST /api/tuition/webhook` kèm chữ ký `HMAC-SHA256`.4. Backend xác thực `crypto.timingSafeEqual`, mở `UnitOfWork` gạch nợ `PAID`.5. Frontend polling `GET /api/tuition/payments/:orderCode/status` nhận `PAID` và cho tải biên lai PDF. |
| **Luồng sự kiện phụ**    | **Chữ ký Webhook sai**: Trả `401 Unauthorized` và ghi `audit_logs`.**Môi trường Demo/Test**: Hỗ trợ tab Sandbox 0đ phụ trợ khi không quét tiền thật.                                                                                                                                                                                                                                                                                 |

### 3.3 Thiết Kế Kiến Trúc & Sơ Đồ Tuần Tự (Sequence Diagrams)

![Sơ đồ tuần tự Thanh toán SePay QR & Webhook HMAC-SHA256](diagrams/04_Sequence_SePay_QR.png)
*Hình 3.6 – Sơ đồ tuần tự Luồng thanh toán học phí SePay QR & Webhook HMAC-SHA256*

![Sơ đồ tuần tự Optimistic Locking HTTP 409 Conflict](diagrams/05_Sequence_Optimistic_Locking.png)
*Hình 3.7 – Sơ đồ tuần tự Cơ chế Khóa lạc quan Optimistic Locking HTTP `409 Conflict`*

![Sơ đồ tuần tự Git Branch Protection & CodeQL](diagrams/06_Sequence_CICD_CodeQL.png)
*Hình 3.8 – Sơ đồ tuần tự Quy trình Git Branch Protection, CI Summary Gate & CodeQL*

### 3.4 Thiết Kế Cơ Sở Dữ Liệu (`database/schema.sql` — `public` 20 bảng + `v2_enterprise` 26 bảng)

Toàn bộ lược đồ CSDL được quản lý tập trung tại **1 tệp duy nhất** `database/schema.sql` gồm:

- **Schema `public` (Production v1 — 20 bảng)**: `users`, `password_reset_tokens`, `students` *(có `deleted_at`, `version`)*, `grade_books` *(có `deleted_at`, `version`)*, `attendances`, `leave_requests`, `schedules`, `schedule_templates`, `school_classes`, `subjects`, `exams`, `conduct_records`, `tuitions`, `payments`, `audit_logs` *(Trigger chặn UPDATE/DELETE/TRUNCATE)*, `notifications`, `messages`, `closures`, `system_settings`, `parent_students`.
- **Schema `v2_enterprise` (Kiến trúc mở rộng 3NF — 26 bảng + 10 Views + `UUIDv7`)**: Chuẩn bị cho quy mô nhiều năm học liên thông.

![Sơ đồ thực thể quan hệ ERD cốt lõi](diagrams/07_Database_ERD.png)
*Hình 3.9 – Sơ đồ thực thể quan hệ ERD cốt lõi trong `database/schema.sql`*

**Bảng 3.8 – Từ điển dữ liệu các bảng cốt lõi trong `database/schema.sql`**

| Tên Bảng (`public`)              | Khóa Chính & Khóa Ngoại                           | Trường Quan Trọng & Ràng Buộc Kỹ Thuật                                                                                           |
| :----------------------------------- | :---------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                            | `id` (PK)                                           | `username` (UNIQUE), `password_hash`, `role` (`BGH/GVCN/GV/HS/PH`), `token_version` (vô hiệu hóa JWT tức thì)            |
| `students`                         | `id` (PK), `class_id` (FK), `user_id` (FK)      | `student_code` (UNIQUE), `full_name`, `deleted_at` (Soft Delete), `version` (Optimistic Locking)                                |
| `school_classes` & `subjects`    | `id` (PK), `homeroom_teacher_id` (FK)             | Quản lý lớp học, phân công GVCN, môn học (`is_comment_only` hỗ trợ Đ/CĐ TT22)                                             |
| `grade_books`                      | `id` (PK), `student_id` (FK), `subject_id` (FK) | `scores` (JSONB TX/GK/CK), `avg_score`, `academic_rank`, `status` (`DRAFT/SUBMITTED/APPROVED`), `deleted_at`, `version`   |
| `attendances` & `leave_requests` | `id` (PK), `student_id` (FK)                      | `date`, `period` (`0` = GVCN đầu giờ, `1..10` = GVBM theo tiết), `status`, `approved_by`                                |
| `schedules` & `exams`            | `id` (PK), `class_id` (FK), `teacher_id` (FK)   | `day_of_week`, `period`, `room`, `academic_year`, `semester` (ràng buộc chống trùng lịch)                                |
| `tuitions` & `payments`          | `id` (PK), `student_id` (FK), `tuition_id` (FK) | `amount`, `status` (`UNPAID/PAID`), `order_code` (UNIQUE), `sepay_tx_id` (Idempotent Webhook)                                 |
| `audit_logs`                       | `id` (PK), `user_id` (FK)                         | `action`, `target_type`, `target_id`, `details` (JSONB) + **PostgreSQL Trigger chặn `UPDATE`/`DELETE`/`TRUNCATE`** |

### 3.5 Thiết Kế Giao Diện UI/UX (HSU Digital Campus & Code-Splitting)

Giao diện người dùng được thiết kế đồng nhất theo bộ nhận diện **HSU Digital Campus**, lấy ba tông màu chủ đạo gồm Xanh Navy (`#1B365D`), Vàng Hoàng Gia (`#D4AF37`) và Đỏ Cờ (`#C8102E`) làm điểm nhấn thị giác. Màn hình đăng nhập áp dụng bố cục chia đôi (Split-Screen) kết hợp nút đăng nhập thử nghiệm nhanh cho 5 vai trò; sau khi xác thực, mỗi nhóm người dùng (`BGH`, `GVCN`, `GVBM`, `HS`, `PH`) được điều hướng vào một cổng thông tin riêng biệt với thanh điều hướng bên trái (Sidebar) chỉ hiển thị đúng các chức năng thuộc thẩm quyền.

Về mặt kỹ thuật tối ưu hiệu năng trình duyệt, ứng dụng áp dụng cơ chế tải lười (**Code-Splitting**) bằng `React.lazy()` và `Suspense` tại `AppRouter.jsx`, kết hợp cấu hình phân tách gói thư viện (**Manual Chunks**) trên Rollup/Vite để tách riêng `vendor-react`, `vendor-xlsx` và `vendor-charts`. Nhờ đó, dung lượng gói JavaScript khởi tạo ban đầu giảm từ `821 kB` xuống còn `37.14 kB` (giảm **95.5%**), giúp tốc độ hiển thị trang đầu tiên nhanh hơn rõ rệt trên cả máy tính lẫn thiết bị di động.

---

## 4. CÀI ĐẶT, KIỂM THỬ VÀ TRIỂN KHAI

### 4.1 Môi Trường Vận Hành, Cấu Trúc Mã Nguồn & Đóng Gói Docker Compose

- **Cấu trúc Monorepo chuẩn hóa**:
  - `members/member2_Frontend/`: React 18 + Vite 6 + Tailwind CSS v3 + Vitest.
  - `members/member3_Backend_DB/school-management-nodejs/`: Node.js 22 + Express + Clean Architecture DI (`server.js`, `src/`).
  - `members/member4_Logic_Security/`: `tt22Calculator.js`, `rbacMiddleware.js`, `UnitOfWork.js`.
  - `members/member5_Modules_QA/`: `exportEngine.js`, `unitTestingSuite.test.js`, `gapDetection.test.js`, `playwright/`.
  - `docker-compose.yml`: Đóng gói 3 container (`postgres-db`, `backend-api`, `frontend-spa` Nginx reverse proxy).
- **Hướng dẫn chạy chi tiết từng bước**: Xem `docs/HUONG_DAN_CHAY_HE_THONG_TUNG_BUOC.md`.

![Kiến trúc đóng gói Docker Compose](diagrams/09_Docker_Container_Architecture.png)
*Hình 4.1 – Kiến trúc đóng gói đa container với Docker Compose & Nginx*

**Bảng 4.1 – Ánh xạ thành phần Clean Architecture sang mã nguồn thực tế**

| Tầng Kiến Trúc                        | Thành Phần                           | Tệp Mã Nguồn Thực Tế                                                      |
| :--------------------------------------- | :------------------------------------- | :----------------------------------------------------------------------------- |
| **Tầng 1: Domain Entities**       | Thực thể & Quy tắc nghiệp vụ      | `src/entities/GradeBook.js`, `Tuition.js`, `tt22Calculator.js`           |
| **Tầng 2: Application Use Cases** | Services (Constructor DI) & UoW        | `src/services/GradeBookService.js`, `TuitionService.js`, `UnitOfWork.js` |
| **Tầng 3: Interface Adapters**    | Controllers, Repositories, Middlewares | `src/controllers/*.js`, `src/repositories/*.js`, `rbacMiddleware.js`     |
| **Tầng 4: Composition Root & UI** | Express Entry, PG Pool, React SPA      | `server.js`, `db.js`, `members/member2_Frontend/src/`                    |

### 4.2 Thiết Kế RESTful API Trọng Tâm (Endpoints, JSON Payload & Mã Trạng Thái HTTP)

Hệ thống cung cấp bộ RESTful API chuẩn JSON (`application/json`) kèm xác thực `Authorization: Bearer <JWT>`. Chi tiết toàn bộ API được lưu tại `docs/API_SPECIFICATION.md`.

**Bảng 4.2 – Đặc tả RESTful API trọng tâm toàn hệ thống**

| Nhóm Nghiệp Vụ           | Method & Endpoint                                   | Quyền (`RBAC`)                         | Mã HTTP Trả Về                  | Mô Tả Ngắn Gọn                                               |
| :-------------------------- | :-------------------------------------------------- | :---------------------------------------- | :--------------------------------- | :--------------------------------------------------------------- |
| **Xác thực**        | `POST /api/auth/login`                            | Public (`loginLimiter`)                 | `200`, `401`, `403`, `429` | Đăng nhập, cấp JWT HS256 & `user` profile                  |
| **Học sinh**         | `PUT /api/students/:id`                           | `BGH`, `GVCN`                         | `200`, `404`, `409`          | Cập nhật hồ sơ kèm kiểm tra `version` Optimistic Locking |
| **Lên lớp**         | `POST /api/students/promote`                      | `BGH`                                   | `200`, `400`, `403`          | Chuyển và xét lên lớp hàng loạt kèm Audit Log            |
| **Lớp & Môn**       | `POST/PUT/DELETE /api/classes`, `/api/subjects` | `BGH`                                   | `200`, `201`, `403`, `409` | Quản trị danh mục lớp học và môn học                     |
| **Sổ điểm TT22**   | `POST /api/gradebooks/batch`                      | `GV`, `GVCN`, `BGH`                 | `200`, `400`, `403`          | Lưu đồng loạt điểm TT22 qua `UnitOfWork` ACID            |
| **Tổng kết năm**   | `GET /api/gradebooks/annual-summary`              | `BGH`, `GVCN`, `GV`, `HS`, `PH` | `200`, `403`                   | Tổng hợp điểm cả năm `(HK1 + 2×HK2)/3` & xếp loại     |
| **Điểm danh**       | `GET /api/attendance/summary`                     | `BGH`, `GVCN`                         | `200`, `403`                   | Tổng hợp chuyên cần toàn trường & số HS `< 80%`        |
| **Thời khóa biểu** | `POST /api/schedules`                             | `BGH`                                   | `201`, `403`, `409`          | Xếp lịch học, trả `409` nếu trùng GV hoặc phòng        |
| **Học phí SePay**   | `POST /api/tuition/:id/checkout`                  | `PH`, `BGH`                           | `200`, `404`, `409`          | Tạo/tái sử dụng phiên QR SePay (`qr.sepay.vn`)            |
| **Webhook QR**        | `POST /api/tuition/webhook`                       | SePay (`HMAC-SHA256`)                   | `200`, `401`                   | Đối soát giao dịch tự động & gạch nợ Idempotent         |

Ví dụ Payload mẫu cho **Optimistic Locking (`PUT /api/students/:id`)** và **Thanh toán SePay QR (`POST /api/tuition/:id/checkout`)**:

```json
// Request: PUT /api/students/HS004
{ "full_name": "Phạm Hữu Dũng", "class_id": 1, "version": 1 }

// Response 409 Conflict khi dữ liệu đã bị người khác cập nhật trước đó:
{ "error": "Dữ liệu học sinh đã được cập nhật bởi người dùng khác. Vui lòng tải lại trang.", "code": "OPTIMISTIC_LOCK_CONFLICT" }

// Response 200 OK: POST /api/tuition/12/checkout
{ "orderCode": "HTQLLH-12-1765001234", "amount": 1500000, "sepayQrUrl": "https://qr.sepay.vn/img?...", "expiresInSeconds": 900 }
```

![Kiểm thử API thực tế trên Vercel Production](../Images/30_API_Health_And_Smoke.png)
*Hình 4.2 – Kết quả kiểm thử RESTful API thực tế trên môi trường Vercel Production*

### 4.3 Cài Đặt Các Nghiệp Vụ Trọng Tâm

1. **Công thức Thông tư 22 (`tt22Calculator.js`)**:
   $$
   \text{ĐTBmhk} = \frac{\sum \text{ĐĐGtx} + 2 \times \text{ĐĐGgk} + 3 \times \text{ĐĐGck}}{\text{Số ĐĐGtx} + 5}
   $$

   Xếp loại 4 mức (`Tốt`, `Khá`, `Đạt`, `Chưa đạt`), làm tròn 1 chữ số thập phân và kiểm tra biên `[0.0, 10.0]`.
2. **Chống xung đột TKB (`409 Conflict`)**: Phát hiện trùng giáo viên hoặc trùng phòng cùng thứ/tiết/tuần.
3. **Thanh toán Học phí SePay QR**: Sinh ảnh QR qua `https://qr.sepay.vn/img`, đếm ngược thời gian hiệu lực 15 phút, kiểm tra trạng thái mỗi 3 giây, xác thực Webhook HMAC-SHA256 và xuất biên lai PDF khổ A4.
4. **CRUD Lớp học/Môn học & Xuất Excel Chuyên cần**: Giao diện `ClassesSubjectsTab.jsx` trong `SystemSettingsPage.jsx` gọi các endpoint `POST/PUT/DELETE /api/classes` và `/api/subjects` (`requireBGH`); chức năng **Xuất Excel** chuyên cần trên `BGHAttendanceMonitorPage.jsx` và `AttendancePage.jsx` thống kê chính xác tỷ lệ và số học sinh dưới ngưỡng `80%`.
5. **Soft Delete & Optimistic Locking**: Xóa mềm qua trường `deleted_at` trên bảng `students` (hỗ trợ khôi phục dữ liệu lịch sử) và kiểm tra `version` để trả về mã `HTTP 409 Conflict` khi xảy ra xung đột cập nhật đồng thời.
6. **Tổng kết Cả Năm & Môn Đ/CĐ Thông tư 22**: Xử lý môn đánh giá bằng nhận xét (`Đ`/`CĐ`), tính điểm trung bình cả năm theo công thức `(HK1 + 2×HK2)/3` và xếp loại học lực `evaluateTT22AcademicRank` qua endpoint `GET /api/gradebooks/annual-summary`.
7. **Chuyển lớp / Lên lớp hàng loạt & Quản trị Học phí BGH**: Endpoint `POST /api/students/promote` ghi nhận đầy đủ nhật ký kiểm toán; quản trị khoản thu và Import/Export Excel học phí trên `BGHTuitionPage.jsx`.
8. **Hạ tầng Cloud & Thành phần Giao diện Tái sử dụng**: Tích hợp các thành phần `ChartCard`, `NoticeBoard`, `EventCalendar` trên BGH Dashboard; `@vercel/analytics` và `@vercel/speed-insights`; tác vụ định kỳ Vercel Cron `/api/cron/daily-alerts`; `blobStorage.js`, `AiAssistantService.js` và `redisCache.js` (Upstash Redis kèm cơ chế fallback bộ nhớ).

### 4.4 Minh Họa Giao Diện Thực Tế Hệ Thống (5 Vai Trò & Bảo Vệ RBAC)

#### 4.4.1 Màn hình Đăng nhập (1-Click 5 Vai trò)

![Đăng nhập](../Images/01_Dang_Nhap.png)
*Hình 4.3 – Giao diện Đăng nhập HSU Split-Screen (hỗ trợ 1-Click Demo 5 vai trò)*

#### 4.4.2 Cổng Ban Giám Hiệu (`BGH`)

![BGH Dashboard](../Images/02_BGH_Dashboard.png)
*Hình 4.4 – Tổng quan Ban Giám Hiệu (`BGH Dashboard`)*

![Sổ điểm BGH](../Images/03_BGH_So_Diem.png)
*Hình 4.5 – Sổ điểm điện tử Thông tư 22 (`BGH`)*

![Hồ sơ Học sinh](../Images/04_BGH_Hoc_Sinh.png)
*Hình 4.6 – Quản lý Hồ sơ Học sinh (Phân trang & Soft Delete)*

![Giám sát chuyên cần](../Images/05_BGH_Diem_Danh.png)
*Hình 4.7 – Giám sát chuyên cần toàn trường & Xuất Excel*

![Thời khóa biểu](../Images/06_BGH_Thoi_Khoa_Bieu.png)
*Hình 4.8 – Xếp Thời khóa biểu chống xung đột tiết (`409 Conflict`)*

![Báo cáo BGH](../Images/07_BGH_Bao_Cao.png)
*Hình 4.9 – Trung tâm Báo cáo & Xét danh hiệu Thông tư 22*

![Cài đặt hệ thống](../Images/08_BGH_Cai_Dat_He_Thong.png)
*Hình 4.10 – Cài đặt Hệ thống, Quản trị Lớp/Môn & Phân quyền RBAC*

![Sổ liên lạc BGH](../Images/09_BGH_Lien_Lac_Phu_Huynh.png)
*Hình 4.11 – Sổ liên lạc & Quản lý Thông báo Phụ huynh (`BGH`)*

#### 4.4.3 Cổng Giáo viên Chủ nhiệm (`GVCN`) & Giáo viên Bộ môn (`GVBM`)

![Dashboard GVCN](../Images/10_GVCN_Dashboard.png)
*Hình 4.12 – Dashboard Giáo viên Chủ nhiệm (`GVCN` — Rèn luyện & Tổng quan lớp)*

![Điểm danh GVCN](../Images/11_GVCN_Diem_Danh.png)
*Hình 4.13 – Điểm danh đầu giờ vai trò Giáo viên Chủ nhiệm (`period = 0`)*

![Sổ điểm GV](../Images/12_GVCN_So_Diem.png)
*Hình 4.14 – Giao diện nhập điểm lưới Spreadsheet vai trò Giáo viên (`GVCN` / `GVBM`)*

#### 4.4.4 Cổng Học sinh (`HS`), Cổng Phụ huynh (`PH`) & Bảo vệ phân quyền RBAC

![Bảng điểm HS](../Images/20_HS_Bang_Diem.png)
*Hình 4.15 – Bảng điểm chi tiết & GPA học kỳ vai trò Học sinh (`HS`)*

![TKB HS](../Images/21_HS_Thoi_Khoa_Bieu.png)
*Hình 4.16 – Thời khóa biểu học tập cá nhân vai trò Học sinh (`HS`)*

![Lịch thi HS](../Images/23_HS_Lich_Thi.png)
*Hình 4.17 – Lịch kiểm tra & Thi định kỳ vai trò Học sinh (`HS`)*

![Cổng Phụ huynh](../Images/24_PH_Cong_Phu_Huynh.png)
*Hình 4.18 – Cổng Phụ huynh (`PH` — Theo dõi học vụ & Thanh toán học phí SePay QR)*

![Đơn xin nghỉ phép](../Images/25_PH_Don_Xin_Nghi_Hoc.png)
*Hình 4.19 – Giao diện gửi Đơn xin nghỉ phép online của Phụ huynh (`PH`)*

![Chặn quyền RBAC](../Images/27_Khong_Co_Quyen.png)
*Hình 4.20 – Màn hình chặn truy cập trái phép (`403 Forbidden` — Bảo vệ RBAC)*

### 4.5 An Toàn, Bảo Mật Thông Tin & Quy Trình CI/CD

- **Stateless JWT + `token_version`**: Token HS256 kèm cơ chế vô hiệu hóa phiên tức thì khi người dùng đổi mật khẩu.
- **RBAC 5 Vai trò & Chống Brute-Force**: Sử dụng `authenticateToken`, `authorizeRoles` / `requireBGH` và `gvcnScopeMiddleware` để siết chặt phân quyền trên các tuyến đường nhạy cảm (`schedules`, `reports`, `gradebook/lock`, `tuition`, `cron/daily-alerts`), đồng thời áp dụng `loginLimiter` (`30` lần/15 phút) cho `/api/auth/login` và giới hạn CORS theo `localhost`, `*.vercel.app`, `FRONTEND_URL`.
- **Phòng chống SQL Injection, XSS & Tương thích PostgreSQL**: 100% truy vấn sử dụng tham số hóa `$1, $2` (kèm ép kiểu tường minh khi cần); kiểm soát nguồn gốc truy cập qua CORS và hạn chế ghi dữ liệu nhạy cảm qua `sensitiveWriteLimiter`.
- **Audit Logs bất biến**: Trigger PostgreSQL chặn mọi thao tác `UPDATE`, `DELETE`, `TRUNCATE` trên bảng `audit_logs`.
- **Quản trị mã nguồn & SAST**: Áp dụng Branch Protection trên nhánh `main` (yêu cầu đạt toàn bộ kiểm tra CI), quét tĩnh bảo mật **CodeQL** định kỳ hàng tuần và **Dependabot** tự động cảnh báo lỗ hổng thư viện.

**Bảng 4.3 – Ma trận phân quyền RBAC theo 5 vai trò (`BGH`, `GVCN`, `GVBM`, `HS`, `PH`)**

| Phân Hệ / Tài Nguyên                                     |         `BGH`         |          `GVCN`          |     `GVBM`     |     `HS`     |         `PH`         |
| :----------------------------------------------------------- | :----------------------: | :------------------------: | :---------------: | :------------: | :--------------------: |
| Quản trị User, Lớp, Môn & Xét lên lớp                 |       Toàn quyền       |        Xem lớp CN        |  Xem phân công  |     Không     |         Không         |
| Sổ điểm TT22 (`DRAFT` -> `SUBMITTED` -> `APPROVED`) |    Duyệt / Mở khóa    |        Xem lớp CN        |   Nhập & Nộp   | Xem cá nhân |      Xem của con      |
| Điểm danh 2 cấp & Đơn nghỉ phép                       |    Giám sát & Excel    | Điểm danh & Duyệt đơn | Điểm danh tiết | Xem cá nhân |    Gửi đơn & Xem    |
| Thời khóa biểu & Lịch thi                                |   Xếp & Chống trùng   |            Xem            |  Xem lịch dạy  | Xem lịch học |     Xem lịch con     |
| Học phí SePay QR & Biên lai PDF                           | Cấu hình & Đối soát |           Không           |      Không      |     Không     | Thanh toán & Tải PDF |
| Nhật ký Kiểm toán (`audit_logs`) & Cài đặt          |       Toàn quyền       |           Không           |      Không      |     Không     |         Không         |

### 4.6 Kịch Bản Kiểm Thử & Kết Quả Thực Tế

**Bảng 4.4 – Tổng hợp kết quả kiểm thử tự động toàn hệ thống**

| Phân Hệ Kiểm Thử                                      | Thành Viên Phụ Trách           |      Số Lượng Ca Kiểm Thử      | Tỷ Lệ Đạt |    Kết Quả    | Lệnh Kiểm Thử Tự Động                         |
| :-------------------------------------------------------- | :--------------------------------- | :---------------------------------: | :------------: | :--------------: | :-------------------------------------------------- |
| **Backend Unit, DI & Nghiệp vụ lõi / SePay**     | Huỳnh Trung Tính & Võ Duy Bình | **142 / 142** *(4 bỏ qua)* | **100%** | **Đạt** | `npm run test:backend`                            |
| **Live API & RBAC Integration (Express + Neon DB)** | Võ Duy Bình                      |          **23 / 23**          | **100%** | **Đạt** | Live Express Smoke Suite                            |
| **Core Logic & Security TT22**                      | Trần Quang Vinh                   |  **132 / 132** *(12 tệp)*  | **100%** | **Đạt** | `npm run test:security`                           |
| **QA Automation Suite**                             | Nguyễn Minh Quốc Bảo            |         **261 / 261**         | **100%** | **Đạt** | `npm run test:qa`                                 |
| **Frontend Component (Vitest)**                     | Võ Hoàng Sơn                    |   **47 / 47** *(14 tệp)*   | **100%** | **Đạt** | `npm test --prefix members/member2_Frontend`      |
| **Frontend Production Build**                       | Võ Hoàng Sơn                    |        **713 modules**        | **100%** | **0 lỗi** | `npm run build --prefix members/member2_Frontend` |
| **Playwright E2E (Chrome)**                         | Nguyễn Minh Quốc Bảo            |          **23 / 23**          | **100%** | **Đạt** | `npm run test:playwright`                         |

#### Ảnh Chụp Minh Chứng Kiểm Thử Tự Động & Giao Diện Lớp Chủ Nhiệm

![Kim tự tháp kiểm thử đa tầng](diagrams/10_Testing_Pyramid_QA.png)
*Hình 4.21 – Mô hình Kim tự tháp Kiểm thử đa tầng & Cổng kiểm soát chất lượng CI/CD*

![Kết quả kiểm thử đơn vị Backend](../Images/32_Backend_Unit_Test_Result.png)
*Hình 4.22 – Kết quả chạy bộ kiểm thử đơn vị tầng Backend (`npm run test:backend` — 142/142 đạt)*

![Báo cáo Playwright HTML Report](../Images/31_Playwright_HTML_Report.png)
*Hình 4.23 – Báo cáo kết quả kiểm thử tự động Playwright HTML Report (23/23 ca đạt trên Google Chrome)*

![E2E Gradebook](../members/member5_Modules_QA/testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--luoi-diem-nhan-du-lieu-tu-api-page-data.png)
*Hình 4.24 – Kiểm thử tự động Playwright E2E: Sổ điểm & Import Excel*

![E2E Attendance](../members/member5_Modules_QA/testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--hien-thi-4-khoi-kpi-chuyen-can-kan-171.png)
*Hình 4.25 – Kiểm thử tự động Playwright E2E: Giám sát Chuyên cần BGH*

![GVCN Rèn luyện](../Images/29_GVCN_Ren_Luyen.png)
*Hình 4.26 – Kiểm thử thực tế Nhật ký Rèn luyện & Tổng quan lớp vai trò Giáo viên Chủ nhiệm (`GVCN`)*

### 4.7 Kết Quả Triển Khai Thực Tế

- **Frontend Production (Vercel)**: [https://htqllh-frontend.vercel.app](https://htqllh-frontend.vercel.app)
- **Backend Production (Vercel)**: [https://htqllh-backend.vercel.app](https://htqllh-backend.vercel.app) (`/api/health`)
- **Neon PostgreSQL (`neondb`)**: Đã vận hành thực tế lược đồ `public` (20 bảng kèm cơ chế `deleted_at`/`version`, dữ liệu mẫu gồm `18` học sinh, `264` sổ điểm, `5` lớp, `18` môn) và lược đồ `v2_enterprise` (26 bảng và 10 Views).
- **Dual-Remote Git**: Đồng bộ song song GitHub (`origin`) và Bitbucket (`bitbucket`).

---

## 5. KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

### 5.1 Kết Luận Đối Chiếu Theo Từng Mục Tiêu (`MT1` – `MT4`) & Đóng Góp 5 Thành Viên

Đối chiếu trực tiếp với 4 mục tiêu đã đặt ra tại Mục 1 (Nhập đề), hệ thống đã hoàn thành đầy đủ các yêu cầu đề ra, đồng thời khối lượng công việc được phân bổ đồng đều giữa 5 thành viên (xem Bảng 0.1 và Bảng 0.2).

**Bảng 5.1 – Đối chiếu mức độ hoàn thành theo 4 Mục tiêu (`MT1` – `MT4`)**

|  Mã Mục Tiêu  | Nội Dung Mục Tiêu Đề Ra Ở Mục 1 (Nhập Đề)                        | Kết Quả Đạt Được & Minh Chứng Thực Tế                                                                                                                                                                                                    |     Trạng Thái     |
| :---------------: | :------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------: |
| **`MT1`** | Chuẩn hóa nghiệp vụ TT22 & Quản trị học vụ khép kín 5 tác nhân | Hoàn thiện 11 phân hệ, 43 Use Cases, 5 cổng thông tin (`BGH`, `GVCN`, `GV`, `HS`, `PH`), công thức ĐTBmhk/Đ-CĐ/Tổng kết cả năm TT22, Lịch thi, Phân công giảng dạy, Quản lý Phụ huynh–Học sinh.                 | **Đạt 100%** |
| **`MT2`** | Kiến trúc Clean Architecture & Toàn vẹn dữ liệu ACID                 | Chuẩn hóa Constructor DI, hơn 20 lớp Repository tham số hóa SQL, `UnitOfWork` ACID, Soft Delete + Optimistic Locking, Trigger bất biến `audit_logs`.                                                                                   | **Đạt 100%** |
| **`MT3`** | Tích hợp thanh toán SePay QR & Xuất báo cáo Excel/PDF A4             | Hoàn thiện SePay QR + đối soát Webhook HMAC-SHA256, duyệt thanh toán thủ công BGH, Import/Export Excel (`xlsx-js-style`) & Phiếu điểm/Biên lai PDF A4 (`jsPDF`).                                                                  | **Đạt 100%** |
| **`MT4`** | Bảo mật RBAC, Kiểm thử tự động & Triển khai Cloud CI/CD            | RBAC 5 vai trò + `loginLimiter`, kiểm thử đạt 100% trên các bộ Backend (`142/142`), Live API (`23/23`), Security (`132/132`), QA (`261/261`), Vitest (`47/47`), Build (`713 modules`), E2E (`23/23`), CI/CD + Vercel/Neon. | **Đạt 100%** |

### 5.2 Hạn Chế Còn Tồn Đọng

Các nghiệp vụ cốt lõi và màn hình quản trị của hệ thống đã vận hành ổn định; tuy nhiên, khi đặt trong bối cảnh triển khai thực tế tại một trường THPT quy mô lớn, đề tài vẫn còn một số hạn chế cần tiếp tục hoàn thiện:

- **Chuyển đổi hoàn toàn các dịch vụ đám mây phụ trợ sang môi trường vận hành chính thức:** Các bộ chuyển đổi (adapter) cho Vercel Blob Storage, Upstash Redis và Vercel Cron Secret hiện đã được xây dựng kèm cơ chế dự phòng (fallback) an toàn để phục vụ môi trường phát triển và kiểm thử; khi đưa vào sử dụng đại trà cần cấu hình đầy đủ khóa kết nối thực tế trên bảng điều khiển Vercel.
- **Mở rộng độ phủ kiểm thử tự động đầu cuối (E2E):** Bộ 23 kịch bản Playwright E2E hiện bao phủ tốt các luồng chính như đăng nhập, sổ điểm, chuyên cần, lịch thi và rèn luyện; nhóm cần bổ sung thêm các kịch bản tự động cho luồng liên kết Phụ huynh–Học sinh đa con, duyệt thanh toán thủ công của Ban Giám hiệu và phân công giảng dạy.
- **Tối ưu hiệu năng truy vấn ở quy mô dữ liệu lớn:** Mặc dù các bảng danh sách đã hỗ trợ phân trang phía máy chủ (`20` dòng/trang), các biểu đồ thống kê lịch sử nhiều năm học vẫn cần kết hợp bộ nhớ đệm phân tán Redis hoặc các khung nhìn vật lý hóa (Materialized Views) khi số lượng hồ sơ vượt ngưỡng hàng nghìn học sinh.

### 5.3 Hướng Phát Triển Mở Rộng (Cloud Production Configuration)

Các mô-đun tích hợp hạ tầng đám mây đã được thiết kế sẵn giao diện kết nối chuẩn; trong giai đoạn tiếp theo, hệ thống có thể mở rộng nhanh chóng bằng cách kích hoạt các biến môi trường sau trên Vercel Dashboard:

1. **`BLOB_READ_WRITE_TOKEN`**: Kích hoạt lưu trữ tệp tin đám mây Vercel Blob thay cho siêu dữ liệu cục bộ.
2. **`GEMINI_API_KEY` / `GROQ_API_KEY`**: Kích hoạt mô hình ngôn ngữ lớn song song với bộ quy tắc Thông tư 22 cho Trợ lý AI học vụ.
3. **`UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`**: Kích hoạt bộ nhớ đệm phân tán đa nút thay cho cơ chế TTL cục bộ.
4. **`CRON_SECRET`**: Bảo vệ tác vụ định kỳ tự động Vercel Cron (`0 1 * * *`) gửi cảnh báo chuyên cần và học phí hằng ngày.

---

## TÀI LIỆU THAM KHẢO (CHUẨN HARVARD — ISO 5966)

1. Bộ Giáo dục và Đào tạo 2021, *Thông tư số 22/2021/TT-BGDĐT quy định về đánh giá học sinh trung học cơ sở và học sinh trung học phổ thông*, Bộ Giáo dục và Đào tạo, Hà Nội.
2. Docker Inc. 2025, *Docker Compose Overview & Multi-Container Networking Documentation*, viewed 05 December 2026, [https://docs.docker.com/compose/](https://docs.docker.com/compose/).
3. Fowler, M 2002, *Patterns of Enterprise Application Architecture*, Addison-Wesley Professional, Boston.
4. IEEE Computer Society 1998, *IEEE Recommended Practice for Software Requirements Specifications (IEEE Std 830-1998)*, Institute of Electrical and Electronics Engineers, New York.
5. Jones, M, Bradley, J & Sakimura, N 2015, *JSON Web Token (JWT) — RFC 7519*, Internet Engineering Task Force (IETF), viewed 05 December 2026, [https://datatracker.ietf.org/doc/html/rfc7519](https://datatracker.ietf.org/doc/html/rfc7519).
6. Martin, R C 2017, *Clean Architecture: A Craftsman's Guide to Software Structure and Design*, Prentice Hall, Upper Saddle River.
7. Meta Platforms & Vite Team 2025, *React 18 and Vite 6 Official Documentation*, viewed 05 December 2026, [https://react.dev/](https://react.dev/).
8. Microsoft Corporation 2025, *Playwright End-to-End Testing & Vitest Documentation*, viewed 05 December 2026, [https://playwright.dev/](https://playwright.dev/).
9. OpenJS Foundation 2025, *Node.js 22 LTS & Express.js Web Framework Documentation*, viewed 05 December 2026, [https://expressjs.com/](https://expressjs.com/).
10. OWASP Foundation 2021, *OWASP Top 10 Web Application Security Risks*, viewed 05 December 2026, [https://owasp.org/Top10/](https://owasp.org/Top10/).
11. PostgreSQL Global Development Group 2025, *PostgreSQL 18 Documentation*, viewed 05 December 2026, [https://www.postgresql.org/docs/](https://www.postgresql.org/docs/).
12. SePay JSC 2025, *Tài liệu tích hợp SePay QR & Webhook xác thực giao dịch*, viewed 05 December 2026, [https://docs.sepay.vn/](https://docs.sepay.vn/).
13. Tailwind Labs 2025, *Tailwind CSS v3 Utility-First Framework Documentation*, viewed 05 December 2026, [https://v3.tailwindcss.com/docs](https://v3.tailwindcss.com/docs).

---

## PHỤ LỤC

### Phụ Lục A: Liên Kết Hệ Thống & Hồ Sơ Kỹ Thuật Trong Repository

- **Bản Tổng Quan Dành Cho Leader**: `docs/TONG_QUAN_TOAN_BO_HE_THONG_CHO_LEADER.md`
- **Hướng Dẫn Chạy Từng Bước**: `docs/HUONG_DAN_CHAY_HE_THONG_TUNG_BUOC.md`
- **Đặc Tả API & Kiến Trúc**: `docs/API_SPECIFICATION.md`, `docs/KIEN_TRUC_CHI_TIET_HE_THONG.md`
- **Hồ Sơ Yêu Cầu & Kiểm Thử**: `docs/USE_CASES.md`, `docs/UAT_Testing_Plan.md`
- **GitHub Project Board**: [HTQLLH - Sprint 5 &amp; 6 Board](https://github.com/users/DYBInh2k5/projects/7)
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

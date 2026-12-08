# PHÂN TÍCH CHUYÊN SÂU VAI TRÒ TRƯỞNG NHÓM / PM TRONG CHUYÊN ĐỀ 5, 6, 7, 8
## ÁNH XẠ CHI TIẾT TỪNG TỆP MÃ NGUỒN, HÀM & CƠ CHẾ VẬN HÀNH THỰC TẾ

```text
================================================================================
TỆP TÀI LIỆU: docs/PHAN_TICH_VAI_TRO_TRUONG_NHOM_CHUYEN_DE_5_8.md
MỤC ĐÍCH: HỒ SƠ BÁO CÁO CHI TIẾT CẤP ĐỘ TỆP MÃ NGUỒN & HÀM CHO TRƯỞNG NHÓM / PM:
          - Chuyên đề 5: Export Engine & Trích xuất dữ liệu hành chính trường học.
          - Chuyên đề 6: Kiến trúc Bảo mật Tổng thể & Mô hình An toàn thông tin.
          - Chuyên đề 7: Tiêu chuẩn Lưu vết Giáo dục & Centralized Audit Logger.
          - Chuyên đề 8: Chiến lược Kiểm thử Tổng thể (QA Strategy) & Phân phối ca kiểm thử.
TÁC GIẢ: Võ Duy Bình (Project Manager & Lead BA — DYBInh2k5)
NGÀY CẬP NHẬT: 08/12/2026
================================================================================
```

---

## 1. CHUYÊN ĐỀ 5: ĐỊNH HƯỚNG KIẾN TRÚC PHÂN HỆ EXPORT ENGINE & TRÍCH XUẤT DỮ LIỆU HÀNH CHÍNH

### 1.1 Phân Tích Nhu Cầu Trích Xuất Dữ Liệu Hành Chính Trường Học (Góc Nhìn BA / Trưởng Nhóm)
Trong vận hành thực tế của một trường THPT theo **Thông tư 22/2021/TT-BGDĐT**, việc xuất/nhập dữ liệu không chỉ là "tải file về máy" mà phục vụ 3 bài toán pháp lý – hành chính cốt lõi:
1. **Excel (`.xlsx`) — Đối soát & Nhập liệu hàng loạt**:
   - Giáo viên bộ môn cần tải **file mẫu chuẩn** (`Mau_Import_BangDiem.xlsx` có 2 sheet: dữ liệu mẫu + hướng dẫn), nhập điểm offline rồi import lại hệ thống kèm kiểm tra biên `[0.0, 10.0]` và nhận cả dấu phẩy thập phân kiểu Việt Nam (`7,5`).
   - BGH/GVCN cần xuất báo cáo **Chuyên cần (`PBI-44`)**, **Danh sách học sinh**, **Lịch thi**, và **Rèn luyện** để phục vụ họp hội đồng sư phạm và lưu hồ sơ kiểm tra định kỳ.
2. **PDF / In A4 (`.pdf`) — Văn bản Pháp lý Lưu trữ & Giao Phụ huynh**:
   - Phiếu báo điểm / Học bạ Thông tư 22 cần bố cục trang A4 chuẩn hành chính Việt Nam (Quốc hiệu, Tiêu ngữ, đủ 6 cột điểm, xếp loại 4 mức **Tốt, Khá, Đạt, Chưa đạt**, hạnh kiểm).
   - Biên lai Thu Học phí Điện tử SePay QR cần mã biên lai duy nhất (`REC-...`) để phụ huynh đối chiếu công nợ.
3. **CSV (`.csv`) — Chuẩn hóa Quản trị Dự án**:
   - Tệp `docs/jira_import_product_backlog.csv` đồng bộ 77 PBIs giữa Jira Cloud (`KAN`), ClickUp và Trello.

### 1.2 Phân Tích & Lựa Chọn Kiến Trúc Phân Hệ Export Engine
- **Bài toán kỹ thuật**: Nếu để mỗi màn hình React (`GradebookPage`, `AttendancePage`, `StudentListPage`, `ParentPortalPage`) tự cài đặt thư viện xuất Excel/PDF riêng sẽ dẫn đến **3 rủi ro**: (1) trùng lặp code định dạng tiếng Việt/UTF-8, (2) sai lệch cấu trúc cột giữa file mẫu Export và hàm Import, và (3) tăng kích thước bundle trang chủ do thư viện SheetJS nặng (~424 kB).
- **Quyết định kiến trúc của Trưởng nhóm**:
  - **Tách Module Dùng Chung (Shared Engine Pattern)**: Gom toàn bộ logic xuất/nhập vào [`members/member2_Frontend/src/utils/exportEngine.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/utils/exportEngine.js) (giao diện) và [`members/member5_Modules_QA/exportEngine.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member5_Modules_QA/exportEngine.js) (nghiệp vụ lõi & kiểm thử QA).
  - **Code-Splitting (Lazy Loading)**: Tách `vendor-xlsx` thành chunk riêng trong Vite; trình duyệt chỉ tải thư viện Excel khi người dùng bấm nút Xuất/Import.
  - **Client-side Export kết hợp Fallback Style**: Xuất file ngay trên trình duyệt giảm tải cho Vercel Serverless Backend, ưu tiên `xlsx-js-style` (in đậm header, kẻ viền, xen kẽ dòng) và tự động fallback về `xlsx` khi cần.

### 1.3 Ánh Xạ Chi Tiết Từng Tệp Mã Nguồn & Hàm Trong Phân Hệ Export Engine

#### A. Export Engine Frontend (`members/member2_Frontend/src/utils/exportEngine.js`)
| Hàm (Vị trí) | Vai trò Kỹ thuật & Nghiệp vụ | Nơi Gọi Thực Tế Trong UI (`pages/`) |
| :--- | :--- | :--- |
| `exportTuitionReceiptPDF(studentInfo, paidItems)` *(L11)* | Sinh Biên lai thu học phí điện tử PDF (thông tin HS, khoản thu, mã biên lai, chữ ký/mộc BGH) | [`ParentPortalPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/communication/ParentPortalPage.jsx) *(L327)* |
| `exportToExcel(filename, sheetName, headers, rows)` *(L153)* | Hàm lõi xuất bảng dữ liệu sang `.xlsx` (`xlsx` / `xlsx-js-style`), tái sử dụng toàn hệ thống | [`AuditLogsPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/bgh/AuditLogsPage.jsx) *(L172)*, [`BGHAttendanceMonitorPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/bgh/BGHAttendanceMonitorPage.jsx) *(L329)*, [`AttendancePage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/gv/AttendancePage.jsx) *(L360)*, [`GradebookPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/gv/GradebookPage.jsx) *(L1266)* |
| `exportToPDF(title, subtitle, headers, rows)` *(L190)* | Xuất báo cáo tổng hợp định dạng in A4 / PDF (`jsPDF` / Print layout) | [`GradebookPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/gv/GradebookPage.jsx) *(L1281)* |
| `exportStudentsToExcel(students, meta)` *(L289)* | Xuất danh sách hồ sơ học sinh theo lớp/trạng thái | [`StudentListPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/students/StudentListPage.jsx) *(L716)* |
| `downloadStudentImportTemplate()` *(L347)* & `parseStudentImportFile(file)` *(L456)* | Tải file mẫu Excel nhập học sinh & đọc/validate file `.xlsx` upload lên | [`StudentListPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/students/StudentListPage.jsx) *(L492)* |

#### B. Export Engine Lõi & Nghiệp Vụ QA (`members/member5_Modules_QA/exportEngine.js`)
| Hàm (Vị trí) | Vai trò Kỹ thuật & Nghiệp vụ |
| :--- | :--- |
| `exportGradeBookToExcel` *(L99)* | Xuất sổ điểm lớp/môn/học kỳ sang `.xlsx` có style header & xen kẽ dòng |
| `buildScoreDistribution` *(L204)*, `exportScoreDistributionToExcel` *(L249)*, `buildSubjectScoreDistribution` *(L371)* | Thống kê phổ điểm theo khối & theo môn học (Tốt, Khá, Đạt, Chưa đạt) xuất Excel cho BGH |
| `buildAwardLists` *(L422)*, `exportAwardReportToExcel` *(L483)* | Lập danh sách học sinh Xuất sắc / Giỏi / Rèn luyện hè theo Điều 9.2 Thông tư 22 |
| `rankAcademicScore` *(L562)*, `exportReportCardToPDF` *(L595)* | Xếp loại học lực 4 mức & sinh HTML/PDF Phiếu báo điểm A4 |
| `generateReceiptLookupCode` *(L772)*, `exportTuitionReceiptToPDF` *(L793)* | Sinh mã tra cứu biên lai & xuất biên lai học phí PDF |
| `buildGradebookImportTemplate` *(L951)*, `exportGradebookImportTemplateToExcel` *(L1003)*, `validateGradebookImportRows` *(L1061)* | Tạo file mẫu Excel Bảng điểm 2 sheet (Dữ liệu + Hướng dẫn) & validate biên độ `[0.0..10.0]`, hỗ trợ dấu phẩy `7,5` |
| `buildConductSummary` *(L1159)*, `exportConductRecordsToExcel` *(L1208)* | Tổng hợp & xuất báo cáo nhật ký rèn luyện (Khen thưởng / Vi phạm) |
| `exportExamScheduleToExcel` *(L1302)* | Xuất lịch thi sắp xếp theo ngày (`Lich_Thi_<Lop>_<HK>.xlsx`) |

---

## 2. CHUYÊN ĐỀ 6: THIẾT KẾ KIẾN TRÚC BẢO MẬT TỔNG THỂ & MÔ HÌNH AN TOÀN THÔNG TIN

### 2.1 Phân Tích Mô Hình An Toàn Thông Tin Trường Học (Threat Modeling)
Dữ liệu học đường có tính nhạy cảm pháp lý cao và phân cấp chặt theo vai trò. Dưới góc nhìn Kiến trúc sư Bảo mật & Trưởng nhóm, hệ thống phải hóa giải **4 nhóm nguy cơ tấn công thực tế**:
1. **Leo thang đặc quyền chức năng (Broken Function Level Authorization)**: Học sinh, Phụ huynh hoặc GVBM gọi thẳng API của BGH (khóa sổ điểm, thêm/xóa lớp học, duyệt học phí, xem audit log).
2. **Truy cập trái phép dữ liệu chéo (IDOR / BOLA)**: GVCN lớp `10A1` gửi request sửa điểm danh/hồ sơ học sinh lớp `10A2`, hoặc Phụ huynh `HS001` xem bảng điểm/tạo phiên thanh toán học phí cho `HS002`.
3. **Chiếm dụng phiên & Giả mạo thanh toán**: JWT bị lộ vẫn còn hiệu lực sau khi người dùng đổi mật khẩu/đăng xuất; hoặc kẻ xấu giả lập callback Webhook ngân hàng để gạch nợ học phí khống.
4. **Tấn công tầng dữ liệu & Xung đột đồng thời**: SQL Injection, tấn công Brute-force mật khẩu/OTP, xóa nhầm mất vĩnh viễn lịch sử học bạ, hoặc 2 giáo viên cùng sửa 1 bản ghi gây ghi đè âm thầm.

### 2.2 Phân Tích Thiết Kế Kiến Trúc Bảo Mật Đa Tầng (Defense in Depth)
Thay vì chỉ kiểm tra quyền sơ sài ở giao diện React (dễ bị vượt qua bằng `curl`/Postman), Trưởng nhóm thiết kế **5 lớp phòng vệ độc lập**:

```mermaid
flowchart TD
    Req["HTTP Request"] --> T1["Tầng 1: Helmet + CORS + Rate Limiters<br/>(server.js & rateLimiters.js)"]
    T1 --> T2["Tầng 2: JWT Stateless + token_version<br/>(authMiddleware.js -> createAuthenticateToken)"]
    T2 --> T3["Tầng 3: RBAC 5 Vai Trò + Scope Lớp/PH<br/>(rbacMiddleware.js & dataAccessMiddleware.js)"]
    T3 --> T4["Tầng 4: Chữ ký HMAC-SHA256 & Validate<br/>(TuitionController.js & TuitionService.js)"]
    T4 --> T5["Tầng 5: SQL $1,$2 + Soft Delete + Locking 409<br/>(Repositories & database/schema.sql)"]
```

- **Tại sao chọn Stateless JWT + `token_version` thay cho Cookie Session?**: Phù hợp kiến trúc Serverless (Vercel Backend) không cần lưu session RAM giữa các request, **miễn nhiễm CSRF truyền thống** (vì dùng Header `Authorization: Bearer`), nhưng vẫn thu hồi được token ngay lập tức nhờ đối chiếu `token_version` trong DB.

### 2.3 Ánh Xạ Chi Tiết Từng Tệp Mã Nguồn Bảo Mật

| Tầng Bảo Mật | Tệp Mã Nguồn & Hàm Chính | Cơ Chế Bảo Vệ Cụ Thể |
| :--- | :--- | :--- |
| **1. Tầng HTTP Biên & Chống Brute-Force** | [`server.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/server.js)<br>[`rateLimiters.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/middleware/rateLimiters.js) *(L10, L19)* | - `helmet` thiết lập HTTP Security Headers.<br>- `cors` chỉ cho phép origin từ `FRONTEND_URL`.<br>- `forgotPasswordLimiter` & `resetPasswordLimiter` chặn spam/brute-force endpoint nhạy cảm.<br>- Không dùng cookie session nên miễn nhiễm CSRF truyền thống. |
| **2. Tầng Xác Thực JWT & Thu Hồi Phiên** | [`authMiddleware.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/middleware/authMiddleware.js) -> `createAuthenticateToken({ userRepo })` *(L26)* | - Xác minh `Authorization: Bearer <token>` bằng `jsonwebtoken`.<br>- Đối chiếu **`token_version`** trong DB (`userRepo`) để vô hiệu hóa ngay mọi JWT cũ sau khi đổi mật khẩu / đăng xuất. |
| **3. Tầng Phân Quyền RBAC 5 Vai Trò** | [`rbacMiddleware.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member4_Logic_Security/rbacMiddleware.js) -> `ROLES` *(L16)*, `authorizeRoles(...allowedRoles)` *(L34)* | - Chuẩn hóa 5 vai trò: `BGH`, `GVCN`, `GV`, `HS`, `PH`.<br>- Thiếu token trả `401 Unauthorized`; sai vai trò trả `403 Forbidden`. |
| **4. Tầng Chống BOLA / IDOR Theo Phạm Vi** | [`dataAccessMiddleware.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/middleware/dataAccessMiddleware.js) -> `createResolveGvcnClass({ classRepo })` *(L24)*<br>[`TuitionService.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/services/TuitionService.js) -> `resolveStudentCodeForUser` | - GVCN chỉ truy cập/điểm danh/sửa học sinh đúng lớp được phân công (`req.gvcnClassName`, chặn `GVCN_SCOPE_VIOLATION` 403).<br>- Phụ huynh/Học sinh tự động ánh xạ `studentCode` từ token trên server, chặn xem/thanh toán hộ học sinh khác. |
| **5. Tầng Chữ Ký Số Thanh Toán SePay** | [`TuitionController.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/controllers/TuitionController.js) -> `verifySandboxSignature`, `handleWebhook`<br>[`TuitionService.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/services/TuitionService.js) -> `buildSandboxScanData` | - Ký & xác minh Webhook SePay/payOS và URL Sandbox bằng **HMAC-SHA256** + `crypto.timingSafeEqual` (chống timing attack). |
| **6. Tầng Bảo Vệ Dữ Liệu & CI/CD** | `Repositories` (`$1, $2` SQL), [`StudentRepository.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/repositories/StudentRepository.js), [`codeql.yml`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/.github/workflows/codeql.yml) | - 100% SQL tham số hóa chống SQLi; Soft Delete (`deleted_at`) & Optimistic Locking (`version` → `409 Conflict`).<br>- GitHub **CodeQL SAST** + **Dependabot** + **Branch Protection** trên `main`. |

---

## 3. CHUYÊN ĐỀ 7: TIÊU CHUẨN LƯU VẾT GIÁO DỤC & KIẾN TRÚC CENTRALIZED AUDIT LOGGER

### 3.1 Phân Tích Tiêu Chuẩn Lưu Vết An Toàn Thông Tin Giáo Dục (5W1H + Immutability)
Trong quản trị học vụ, điểm số và hồ sơ học bạ là căn cứ pháp lý để xét lên lớp và tốt nghiệp. Do đó, Trưởng nhóm đặt ra **3 tiêu chuẩn bắt buộc** cho phân hệ lưu vết:
1. **Chuẩn dữ liệu 5W1H**: Mọi thao tác nhạy cảm (sửa điểm, khóa/mở khóa sổ điểm, xóa mềm/khôi phục học sinh, phân quyền, checkout học phí) đều phải ghi đủ: *Ai làm (`username`, `role`)*, *Làm gì (`action`)*, *Trên đối tượng nào (`entity`, `entity_id`)*, *Giá trị cũ $\to$ mới (`previous_value` $\to$ `new_value`)*, *Thời điểm & IP (`timestamp`, `ip_address`)*.
2. **Tính bất biến tuyệt đối (Append-Only Immutability)**: Nhật ký kiểm toán chỉ có ý nghĩa pháp lý khi **không ai có thể sửa hoặc xóa** (kể cả Admin hay DBA thao tác trực tiếp vào PostgreSQL).
3. **Tính tách biệt & Chịu lỗi (Decoupled & Fault-Tolerant)**: Các Service nghiệp vụ không tự viết SQL log rải rác mà nhận `auditLogger` qua **Constructor DI**; nếu DB tạm ngắt kết nối ở môi trường dev, hệ thống chuyển sang memory store dự phòng để không làm gián đoạn nghiệp vụ chính.

### 3.2 Ánh Xạ Chi Tiết Mã Nguồn Centralized Audit Logger

| Thành Phần | Tệp Mã Nguồn & Hàm / Đối Tượng | Cơ Chế Hoạt Động |
| :--- | :--- | :--- |
| **Bộ Ghi Nhật Ký Tập Trung** | [`AuditLogger.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/utils/AuditLogger.js)<br>- `AuditLogger.log(...)` *(L33)*<br>- `AuditLogger.getAuditLogs(filter)` *(L96)*<br>- `AuditLogger.getAuditLogsFromDB(filter)` *(L108)* | - Chuẩn hóa đầu vào đa dạng (object hoặc tham số rời).<br>- Tự động ghi vào bảng `audit_logs` của PostgreSQL bằng SQL tham số hóa `$1..$9`, đồng thời lưu vào `memoryLogs` dự phòng khi chạy không có DB. |
| **Tiêm Phụ Thuộc Qua DI** | [`server.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/server.js) -> `StudentService`, `GradeBookService`, `TuitionService`, `AuditLogService` | - `server.js` (Composition Root) truyền `auditLogger` vào các Service qua Constructor DI (`{ auditLogger }`), bảo đảm không Service nào phải `import` cứng DB. |
| **Trigger Bất Biến Tầng CSDL** | [`database/schema.sql`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/database/schema.sql) -> bảng `audit_logs` & Trigger `trg_audit_logs_no_update_delete` | - Trigger `BEFORE UPDATE OR DELETE OR TRUNCATE` ném ngoại lệ PostgreSQL chặn tuyệt đối mọi thao tác chỉnh sửa hoặc xóa log lịch sử. |
| **Giao Diện Tra Cứu & Xuất Log** | [`AuditLogsPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/bgh/AuditLogsPage.jsx) | - Dành riêng cho BGH tra cứu, lọc theo người thực hiện/hành động và xuất báo cáo Excel qua `exportToExcel`. |

---

## 4. CHUYÊN ĐỀ 8: CHIẾN LƯỢC KIỂM THỬ TỔNG THỂ (QA STRATEGY) & PHÂN PHỐI CA KIỂM THỬ

### 4.1 Phân Tích & Thiết Lập Chiến Lược Kiểm Thử Tổng Thể (QA Strategy)
Khi nhóm 5 thành viên phát triển song song cả Frontend, Backend, Logic TT22 và Export Engine, rủi ro lớn nhất là **"lỗi tích hợp cuối kỳ" (một người sửa làm hỏng module của người khác)** và **"báo cáo quá phạm vi thực tế"**. Trưởng nhóm xây dựng **Chiến lược Kiểm thử 5 Tầng** dựa trên 3 nguyên tắc:
1. **Cô lập & Nhanh ở tầng đáy (Constructor DI + Mock)**: Nhờ chuẩn hóa Constructor DI (`PBI-75`), toàn bộ Unit Test Backend và Logic/Security chạy độc lập trong chưa tới 1 giây mà không cần dựng PostgreSQL thật.
2. **Kiểm toán Khoảng trống Trung thực (`gapDetection.test.js`)**: Chủ động viết test quét mã nguồn để nhận diện các tính năng còn thiếu trên UI và công khai thành GitHub Issues (`#10–#16`) thay vì giấu lỗi.
3. **Cổng Gác Tự Động (`CI Summary Gate` 6/6 checks)**: Nhánh `main` bật Branch Protection, chặn merge mọi Pull Request nếu bất kỳ bộ test nào (Backend, Security, QA, Vitest, Playwright E2E, Docker Build) thất bại.

```mermaid
flowchart TB
    T5["Tầng 5: UAT Acceptance (docs/UAT_Testing_Plan.md — 15 kịch bản / 43 Use Cases)"]
    T4["Tầng 4: Playwright E2E Chrome (members/member5_Modules_QA/playwright/specs/*.spec.js — 23/23 PASS)"]
    T3["Tầng 3: Frontend Vitest & Vite Build (members/member2_Frontend/src/tests/*.test.jsx — 13/13 PASS)"]
    T2["Tầng 2: QA Automation & Gap Audit (unitTestingSuite.test.js 261/261 PASS & gapDetection.test.js)"]
    T1["Tầng 1: Backend Unit/DI (100/100 PASS) & Logic/Security TT22 (94/94 PASS)"]
    T1 --> T2 --> T3 --> T4 --> T5
```

### 4.2 Bảng Phân Phối Chi Tiết Từng Tệp Kiểm Thử Cho 5 Thành Viên

| Tầng & Lệnh Chạy | Tệp Kiểm Thử Thực Tế | Nội Dung Kiểm Chứng & Thành Viên Phụ Trách | Kết Quả |
| :--- | :--- | :--- | :---: |
| **Backend Unit Tests**<br>`npm run test:backend` | `members/member3_Backend_DB/school-management-nodejs/src/tests/` gồm **11 file**:<br>- `attendance.test.js`, `auth-permissions.test.js`, `communication-rbac.test.js`, `email-service.test.js`, `exam-conduct.test.js`, `gradebook.test.js`, `gvcn-scope.test.js`, `settings.test.js`<br>- `tuition-payment.test.js` *(SePay QR, Webhook HMAC, Sandbox, DI)*<br>- `pbi36-soft-delete-locking.test.js` *(Soft Delete, restoreById, HTTP 409)*<br>- `pbi44-classes-subjects-crud.test.js` *(CRUD Lớp/Môn DI)* | **Huỳnh Trung Tính** & **Võ Duy Bình**: Kiểm thử toàn bộ Controller/Service/Repository qua Constructor DI & Mock không phụ thuộc DB thật. | **100 / 100 PASS** |
| **Logic & Security Tests**<br>`npm run test:security` | `members/member4_Logic_Security/` (`tt22Calculator.js`, `rbacMiddleware.js`, `UnitOfWork.js`) | **Trần Quang Vinh**: Công thức ĐTBmhk chia 9, xếp loại 4 mức, biên điểm `[0.0..10.0]`, RBAC 5 vai trò, Unit of Work rollback. | **94 / 94 PASS** |
| **Frontend Vitest & Build**<br>`npx vitest run` & `npm run build` | `members/member2_Frontend/src/tests/`:<br>- `AttendancePage.test.jsx`<br>- `GradebookPage.test.jsx`<br>- `SystemSettingsPage.test.jsx` | **Võ Hoàng Sơn**: Kiểm thử render component, chuyển tab phân quyền, nhập điểm & build production Vite. | **13 / 13 PASS** *(692 modules)* |
| **QA Automation & Gap Audit**<br>`npm run test:qa`<br>`npm run test:gaps` | - [`unitTestingSuite.test.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member5_Modules_QA/tests/unitTestingSuite.test.js)<br>- [`gapDetection.test.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member5_Modules_QA/tests/gapDetection.test.js) | **Nguyễn Minh Quốc Bảo**: 261 assertions kiểm tra chéo từ Export Engine, TT22, SePay QR đến CI/CD; `gapDetection.test.js` tự động phát hiện UI Gaps đưa lên GitHub Issues `#10–#16`. | **261 / 261 PASS** |
| **Playwright E2E (Chrome)**<br>`npm run test:playwright` | `members/member5_Modules_QA/playwright/specs/` (**7 specs**):<br>- `01-auth-login.spec.js`, `02-rbac-guard.spec.js`, `03-gradebook-import.spec.js`, `04-student-exams.spec.js`, `05-bgh-attendance.spec.js`, `06-conduct-record.spec.js`, `07-smoke-all-roles.spec.js` | **Nguyễn Minh Quốc Bảo**: Chạy end-to-end trên trình duyệt Google Chrome thật qua các luồng đăng nhập 5 vai trò, RBAC, Sổ điểm + Import Excel, Lịch thi, Chuyên cần, Rèn luyện. | **23 / 23 PASS** |
| **CI/CD Tự Động**<br>GitHub Actions | [`.github/workflows/ci.yml`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/.github/workflows/ci.yml) (`CI Summary Gate` 6/6 checks) & [`.github/workflows/codeql.yml`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/.github/workflows/codeql.yml) | **Võ Duy Bình** & **Nguyễn Minh Quốc Bảo**: Tự động chạy toàn bộ pipeline mỗi khi mở Pull Request vào `main`. | **6 / 6 GREEN** |

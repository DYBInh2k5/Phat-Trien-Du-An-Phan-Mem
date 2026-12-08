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

### 1.1 Phân Tích Nhu Cầu Trích Xuất Dữ Liệu Hành Chính Trường Học
Hệ thống quản lý trường học THPT theo **Thông tư 22/2021/TT-BGDĐT** đòi hỏi chuẩn hóa 3 nhóm dữ liệu trích xuất/nhập liệu:
1. **Excel (`.xlsx`)**: Sổ điểm bộ môn, file mẫu Import điểm (`Mau_Import_BangDiem.xlsx`), danh sách học sinh, lịch thi, báo cáo rèn luyện, và bảng điểm danh chuyên cần BGH/GVCN.
2. **PDF / In A4 (`.pdf`)**: Phiếu báo điểm / Học bạ Thông tư 22 (có Quốc hiệu, Tiêu ngữ, 6 đầu điểm, xếp loại 4 mức) và Biên lai thu học phí SePay QR (`REC-...`).
3. **CSV (`.csv`)**: Đồng bộ Product Backlog (`docs/jira_import_product_backlog.csv`) phục vụ import Jira Cloud (`KAN`).

### 1.2 Ánh Xạ Chi Tiết Từng Tệp Mã Nguồn & Hàm Trong Phân Hệ Export Engine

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

### 2.1 Kiến Trúc Phòng Thủ 5 Tầng (Defense in Depth) & Mã Nguồn Cài Đặt

```mermaid
flowchart TD
    Req["HTTP Request"] --> T1["Tầng 1: Helmet + CORS + Rate Limiters<br/>(server.js & rateLimiters.js)"]
    T1 --> T2["Tầng 2: JWT Stateless + token_version<br/>(authMiddleware.js -> createAuthenticateToken)"]
    T2 --> T3["Tầng 3: RBAC 5 Vai Trò + Scope Lớp/PH<br/>(rbacMiddleware.js & dataAccessMiddleware.js)"]
    T3 --> T4["Tầng 4: Chữ ký HMAC-SHA256 & Validate<br/>(TuitionController.js & TuitionService.js)"]
    T4 --> T5["Tầng 5: SQL $1,$2 + Soft Delete + Locking 409<br/>(Repositories & database/schema.sql)"]
```

### 2.2 Ánh Xạ Chi Tiết Từng Tệp Mã Nguồn Bảo Mật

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

### 3.1 Tiêu Chuẩn Lưu Vết 5W1H & Bất Biến Dữ Liệu (Immutability)
Mọi hành vi nhạy cảm (sửa điểm, khóa/mở khóa sổ điểm, xóa mềm/khôi phục học sinh, đổi phân quyền, khởi tạo thanh toán học phí) bắt buộc lưu đủ 5W1H (`username`, `role`, `action`, `entity`, `entity_id`, `previous_value`, `new_value`, `timestamp`, `ip_address`) và **không thể xóa/sửa** kể cả bởi Admin/DBA.

### 3.2 Ánh Xạ Chi Tiết Mã Nguồn Centralized Audit Logger

| Thành Phần | Tệp Mã Nguồn & Hàm / Đối Tượng | Cơ Chế Hoạt Động |
| :--- | :--- | :--- |
| **Bộ Ghi Nhật Ký Tập Trung** | [`AuditLogger.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/src/utils/AuditLogger.js)<br>- `AuditLogger.log(...)` *(L33)*<br>- `AuditLogger.getAuditLogs(filter)` *(L96)*<br>- `AuditLogger.getAuditLogsFromDB(filter)` *(L108)* | - Chuẩn hóa đầu vào đa dạng (object hoặc tham số rời).<br>- Tự động ghi vào bảng `audit_logs` của PostgreSQL bằng SQL tham số hóa `$1..$9`, đồng thời lưu vào `memoryLogs` dự phòng khi chạy không có DB. |
| **Tiêm Phụ Thuộc Qua DI** | [`server.js`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member3_Backend_DB/school-management-nodejs/server.js) -> `StudentService`, `GradeBookService`, `TuitionService`, `AuditLogService` | - `server.js` (Composition Root) truyền `auditLogger` vào các Service qua Constructor DI (`{ auditLogger }`), bảo đảm không Service nào phải `import` cứng DB. |
| **Trigger Bất Biến Tầng CSDL** | [`database/schema.sql`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/database/schema.sql) -> bảng `audit_logs` & Trigger `trg_audit_logs_no_update_delete` | - Trigger `BEFORE UPDATE OR DELETE OR TRUNCATE` ném ngoại lệ PostgreSQL chặn tuyệt đối mọi thao tác chỉnh sửa hoặc xóa log lịch sử. |
| **Giao Diện Tra Cứu & Xuất Log** | [`AuditLogsPage.jsx`](file:///d:/HSU/2631Semester%201%282026-2027%29/PT_DA_PM/members/member2_Frontend/src/pages/bgh/AuditLogsPage.jsx) | - Dành riêng cho BGH tra cứu, lọc theo người thực hiện/hành động và xuất báo cáo Excel qua `exportToExcel`. |

---

## 4. CHUYÊN ĐỀ 8: CHIẾN LƯỢC KIỂM THỬ TỔNG THỂ (QA STRATEGY) & PHÂN PHỐI CA KIỂM THỬ

### 4.1 Kiến Trúc Tháp Kiểm Thử 5 Tầng & Cổng CI Summary Gate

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

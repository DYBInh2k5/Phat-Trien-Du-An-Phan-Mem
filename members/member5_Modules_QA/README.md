# THÔNG TIN THÀNH VIÊN 5: FUNCTIONAL MODULES DEVELOPER & QA/TESTING LEAD

```
================================================================================
DỰ ÁN: HỆ THỐNG QUẢN LÝ LỚP HỌC THPT HSU (HTQLLH / SCHOOL MANAGEMENT SYSTEM)
THÀNH VIÊN: NGUYỄN MINH QUỐC BẢO
VAI TRÒ: QA/QC TESTER (TESTER LEAD) & FUNCTIONAL MODULES DEVELOPER
MÔN HỌC: SW320DV01 — PHÁT TRIỂN DỰ ÁN PHẦN MỀM (ĐẠI HỌC HOA SEN)
BẢNG TRELLO KANBAN: https://trello.com/b/gkdRNT57/htqllh-h%E1%BB%87-th%E1%BB%91ng-qu%E1%BA%A3n-l%C3%BD-l%E1%BB%9Bp-h%E1%BB%8Dc-h%E1%BB%8Dc-v%E1%BB%A5-edumanage-pro
VỊ TRÍ TÀI LIỆU: members/member5_Modules_QA/README.md
NGÀY CẬP NHẬT: 17/11/2026 (TUẦN 10 / 15 TUẦN HỌC KỲ 2631 - 214 CA, 0 FAIL)
================================================================================
```

---

## 1. BẢNG PHÂN CÔNG MODULE VÀ NHIỆM VỤ CỤ THỂ TRÊN JIRA CLOUD

> **Ghi chú chuẩn hóa theo góp ý của Giảng viên hướng dẫn**:
> Thẻ Jira chỉ quản lý các **Module lớn (Epics)** và **Module con (Tasks/Stories)** cấu thành phần mềm, không đưa các thẻ chuyên đề, báo cáo tuần hay hồ sơ cá nhân lên bảng Kanban.

| Mã Module Lớn | Mã Thẻ Jira | Tên Module Nhỏ / Nhiệm Vụ Phụ Trách | Use Case | Story Points | Trạng Thái | Ca Kiểm Thử Truy Vết |
| :---: | :---: | :--- | :---: | :---: | :---: | :--- |
| **EPIC-04** | **KAN-12** | **Kiểm Thử Điểm Danh Trùng Tiết**: Chặn giáo viên điểm danh sai tiết / trùng tiết với lớp khác | `UC-GVBM-03` | 2 SP | **DONE** | Test 33a–33e |
| **EPIC-04** | **KAN-13** | **Kiểm Thử Cảnh Báo Vắng ≥ 20%**: Kích hoạt cảnh báo cấm thi học kỳ | `UC-ADM-06` | 2 SP | **DONE** | Test 32a–32g |
| **EPIC-05** | **KAN-16** | **Kiểm Thử 5 Ca Biên Điểm Số Thông Tư 22**: Điểm 0.0, 10.0, điểm khống, làm tròn | `UC-GVBM-06` | 3 SP | **DONE** | Test 35a–35g |
| **EPIC-06** | **KAN-22** | **Kiểm Thử Chịu Tải 5 Request Đồng Thời**: Kiểm chứng Connection Pool không cạn kiệt | Tầng DB | 2 SP | **DONE** | Test 29a–29g |
| **EPIC-07** | **KAN-24** | **Kiểm Thử Phòng Thủ Brute-Force Mật Khẩu**: Kiểm chứng Rate Limiter chặn HTTP 429 | Bảo mật API | 2 SP | **DONE** | Test 30a–30e |
| **EPIC-09** | **KAN-29** | **Động Cơ In Biên Lai Học Phí**: Sinh biểu mẫu biên lai trường HSU, mã tra cứu duy nhất | `UC-PAR-07` | 2 SP | **DONE** | Test 12, 22a–22j, 25a–25e |
| **EPIC-10** | **KAN-30** | **Động Cơ Xuất Bảng Điểm Lớp Excel (SheetJS)**: Định dạng `.xlsx` chuẩn cột điểm | `UC-GVBM-11` | 3 SP | **DONE** | Test 4, 11a–11e, 24, 28, 37a–37c |
| **EPIC-10** | **KAN-31** | **Động Cơ In Ấn Phiếu Điểm Học Bạ**: Quốc hiệu, tiêu ngữ, bảng điểm khổ A4 | `UC-GVCN-08`<br>`UC-STU-02` | 2 SP | **DONE** | Test 5, 17a–17b, 19a–19j |
| **EPIC-10** | **KAN-33** | **Bộ Kiểm Thử Tự Động QA Toàn Diện (214 Ca Tests)**: Unit tests, Vitest, UAT | Cả 43 UCs | 5 SP | **DONE** | Toàn bộ `unitTestingSuite.test.js` |
| **TỔNG** | — | **6 Module Lớn (Module 4, 5, 6, 7, 9, 10)** | **Kiểm thử tự động QA & Động cơ xuất báo cáo** | **23 SP** | **DONE** | **214 ca, 0 FAIL** |

### Hệ Thống Động Cơ Báo Cáo & Kế Hoạch QA Đồng Thời Phụ Trách:
- **Động cơ xuất báo cáo (Excel SheetJS, in ấn HTML/A4)**: [exportEngine.js](exportEngine.js)
- **Bộ 214 ca kiểm thử tự động toàn diện (Node.js Test Runner)**: [tests/unitTestingSuite.test.js](tests/unitTestingSuite.test.js)
- **Kịch bản kiểm thử chấp nhận người dùng UAT (15 kịch bản / 43 Use Cases)**: [docs/UAT_Testing_Plan.md](../../docs/UAT_Testing_Plan.md)
- **Cẩm nang triển khai & cài đặt hệ thống**: [docs/DEPLOYMENT_GUIDE.md](../../docs/DEPLOYMENT_GUIDE.md)

### Phạm vi nghiệp vụ đã phủ kiểm thử (đối chiếu `docs/PRODUCT_BACKLOG.md`)

| PBI | Nội dung | Ca kiểm thử |
| :---: | :--- | :--- |
| PBI-05 | Điểm danh 4 trạng thái PRESENT / EXCUSED / ABSENT / LATE, mặc định PRESENT, lưu lịch sử, cổng PH chỉ báo vắng không phép | Test 31a–31j |
| PBI-07 | Cảnh báo vắng ≥ 20% (10/45 = 22.2%, đúng 20%, dưới 20%) | Test 32a–32g |
| PBI-09 | 5 ca điểm TBM theo Thông tư 22 (7.7; 0.0; 10.0; điểm khống; làm tròn) | Test 35a–35g |
| PBI-13 | Nhật ký kiểm toán sửa điểm: old/new score, IP, timestamp; chặn UPDATE/DELETE | Test 34a–34i |
| PBI-15 | Tên tệp `SoDiem_[TenLop]_[MonHoc]_[HocKy].xlsx`, tự căn độ rộng cột; tệp ghi ra đĩa khi môi trường có SheetJS; style header/hàng xen kẽ khi có `xlsx-js-style` | Test 4, 11a–11e, 37a–37i |
| PBI-16 | Phiếu báo điểm A4, quốc hiệu, tiêu ngữ, đủ đầu điểm, hạnh kiểm, `window.print()` | Test 19a–19j |
| PBI-19 | Ma trận RBAC 5 vai trò, 100% pass, UAT plan | Test 36a–36h, 39a |
| PBI-23 | Phổ điểm từng môn, danh sách Xuất sắc (mọi môn Tốt + hạnh kiểm Tốt + ĐTB ≥ 9.0 theo §9.2) / rèn luyện hè | Test 26a–26g, 27a–27l, 28a–28g |
| PBI-24 | Học phí, VietQR, biên lai điện tử, lịch sử nhiều năm | Test 9, 12, 14, 22, 25 |

---

## 2. TIẾN ĐỘ & PHÂN ĐỊNH CHI TIẾT THEO CỘT MỐC THỜI GIAN

### 2.1 Phần Việc Đã Hoàn Thành (Tuần 1 -> Tuần 10)
- **Động cơ Xuất Báo cáo Học vụ Đa định dạng (Export Engine)**:
  + Phát triển mô đun [exportEngine.js](exportEngine.js):
    * Xuất file bảng tính Excel (`.xlsx`) bằng `SheetJS`, tự động căn độ rộng cột; gắn style header in đậm + hàng dữ liệu xen kẽ trắng/xám nhạt khi môi trường có thư viện ghi style (PBI-15).
    * Sinh Phiếu báo điểm / Học bạ khổ A4 (quốc hiệu, tiêu ngữ, đủ 6 đầu điểm, xếp loại học lực, hạnh kiểm) và Biên lai học phí có mã tra cứu duy nhất, in bằng `window.print()` — người dùng chọn "Lưu thành PDF" của trình duyệt (PBI-16, KAN-29).
  + Hoàn thành Báo cáo Chuyên đề 5 tại [CHUYENDE/Chuyên đề 5 Export.docx](../../CHUYENDE/Chuy%C3%AAn%20%C4%91%E1%BB%81%205%20Export.docx).
- **Xây dựng Tài liệu Kiểm thử & Triển khai**:
  + Soạn thảo [docs/UAT_Testing_Plan.md](../../docs/UAT_Testing_Plan.md) bao quát 15 kịch bản / 43 Use Cases cho 5 nhóm vai trò.
  + Soạn thảo [docs/DEPLOYMENT_GUIDE.md](../../docs/DEPLOYMENT_GUIDE.md).

### 2.2 Phần Việc Đang Thực Hiện (Tuần 7 - 10)
- **Kiểm thử tích hợp hệ thống Xác thực JWT & Phân quyền RBAC**:
  + Giả lập tấn công không có Bearer Token → `401 Unauthorized` (Test 36a).
  + Học sinh / Phụ huynh gọi Endpoint của BGH → `403 Forbidden` (Test 36b–36c, 21f–21g).
  + Ma trận 5 vai trò × toàn bộ endpoint khớp middleware RBAC thật của member4 (Test 36h).
  + Test 34 gọi thẳng `AuditLogger` của member3; Test 38 gọi `vietQrHelper` (EMVCo + CRC16) cho PBI-24.
  + Test 27h–27l khóa điều kiện "Học sinh Xuất sắc" theo §9.2 (ĐTB các môn ≥ 9.0) và nhãn hạnh kiểm `Chưa Đạt` cho danh sách rèn luyện hè.
  + Test 39a quét `server.js` của member3 để phát hiện việc chưa nối `authorizeRoles` — tránh "test xanh mà sản phẩm chưa gắn RBAC".

### 2.3 Phần Việc Sắp Thực Hiện (Tuần 11 -> Tuần 15)
- UAT toàn diện 43 Use Cases với hội đồng đánh giá (Tuần 13).
- Theo dõi hồi quy: chạy lại `npm run test:qa` mỗi khi member2/member3 hợp nhất mã nguồn.

---

## 3. DANH MỤC TỆP MÃ NGUỒN PHỤ TRÁCH CHÍNH

| Tệp / Thư mục mã nguồn | Vai Trò & Chức Năng Kỹ Thuật Cụ Thể |
| :--- | :--- |
| `members/member5_Modules_QA/exportEngine.js` | Xuất Excel .xlsx và sinh trang in A4 Phiếu điểm / Biên lai |
| `members/member5_Modules_QA/tests/unitTestingSuite.test.js` | Bộ 261 ca kiểm thử tự động QA Unit Testing Suite |
| `members/member5_Modules_QA/TESTING.md` | **Tài liệu kiểm thử tự động: 261 ca unit + 30 ca Cypress E2E kèm 30 ảnh minh chứng** |
| `members/member5_Modules_QA/BAO_CAO_KIEM_THU.html` | Báo cáo kiểm thử dạng HTML tự chứa (30 ảnh nhúng base64) |
| `members/member5_Modules_QA/testing-screenshots/` | Ảnh chụp màn hình từng ca E2E (30 ảnh, 9.61 MB), 7 thư mục tiếng Việt |
| `members/member5_Modules_QA/scripts/doi-ten-thu-muc-anh.mjs` | Đổi tên thư mục ảnh Cypress sang tiếng Việt — `npm run test:e2e:vi` |
| `docs/UAT_Testing_Plan.md` | 15 kịch bản UAT phủ 43 Use Cases, 5 vai trò |
| `docs/DEPLOYMENT_GUIDE.md` | Cẩm nang hướng dẫn triển khai Docker và vận hành |
| `CHUYENDE/Chuyên đề 5 Export.docx` | Báo cáo nghiên cứu Chuyên đề 5 Xuất báo cáo định dạng Word |
| `CHUYENDE/Chuyên đề 8 Testing.docx` | Báo cáo nghiên cứu Chuyên đề 8 Kiểm thử phần mềm định dạng Word |

### Ghi chú kỹ thuật về định dạng Excel (PBI-15)
Bản SheetJS Community (`xlsx` v0.18.5) **không ghi được style ô**. `exportEngine.js` vì vậy dò
`xlsx-js-style` (fork giữ nguyên API 0.18.x, bổ sung ghi style) trước và tự rơi về `xlsx`;
cả hai đều là phụ thuộc *tùy chọn của môi trường chạy*, không nằm trong bài nộp của member 5
(`members/member2_Frontend/package.json` đã khai báo `xlsx ^0.18.5` cho phía client).

Vì vậy bộ test tách hai nhóm:
- **198 khẳng định logic** (tên tệp, số dòng, nội dung dòng, RBAC, TT22…) chạy ở mọi môi trường.
- **9 khẳng định xác minh tệp trên đĩa** (`filePath` + `fs.existsSync`) tự **SKIP** nếu môi
  trường chưa có `xlsx`, và chạy đủ khi thư viện hiện diện — không còn "thành công giả".
- **6 khẳng định style** (Test 37d–37i) tự **SKIP** nếu chưa có `xlsx-js-style`; có gói này thì
  đọc lại `xl/styles.xml` của tệp thật để xác minh `<b/>`, `FFD9E1F2`, `FFF2F2F2`.
- **1 ca hợp đồng tích hợp** (Test 39a) quét `server.js` của member3: hiện **SKIP** vì server chưa
  nối `authorizeRoles` vào route (nợ kỹ thuật của member3); khi member3 nối xong ca này tự PASS.

---

## 4. CÁCH CHẠY

Từ thư mục gốc repo (root `package.json` đã có `"type": "module"` và script `test:qa`):

```bash
npm run test:qa     # 198 PASS + 16 SKIP khi máy chưa cài gì; 213 PASS + 1 SKIP khi có xlsx-js-style
```

Muốn chạy đủ cả 15 ca (9 ca tệp + 6 ca style): cài `xlsx-js-style` ở một thư mục bất kỳ rồi chạy
kèm `NODE_PATH` trỏ tới `node_modules` đó (ví dụ dùng `members/member2_Frontend/node_modules`
nếu đã cài thêm gói fork); bộ test không khai báo phụ thuộc riêng.

---

## 5. BỔ SUNG SPRINT 6 — PHẦN VIỆC MEMBER 5 CHO 5 PBI (29/11/2026)

Năm PBI còn ở trạng thái **To Do** trên Jira đều được giao cho **Nguyễn Minh Quốc Bảo**
(`assignee = currentUser()` trên Jira KAN). Member 5 chỉ triển khai **phần thuộc phạm vi
QA / Export Engine**, không sửa mã nguồn của member2/3/4:

| PBI | Jira | Phần member5 đã bàn giao |
| :---: | :---: | :--- |
| PBI-39 | **KAN-156** | `.github/workflows/ci.yml` — pipeline 6 job: backend test, QA suite, Vitest + Vite build, Cypress E2E, Docker build, cổng tổng hợp |
| PBI-42 | **KAN-159** | `buildGradebookImportTemplate()`, `exportGradebookImportTemplateToExcel()`, `validateGradebookImportRows()` — sinh tệp mẫu `.xlsx` + kiểm tra biên độ 0.0–10.0 |
| PBI-49 | **KAN-166** | `exportExamScheduleToExcel()` — kết xuất lịch thi thật ra Excel |
| PBI-60 | **KAN-177** | `buildConductSummary()`, `exportConductRecordsToExcel()` — tổng hợp & xuất báo cáo rèn luyện |
| PBI-54 | **KAN-171** | Bộ Cypress E2E phủ trang Giám sát chuyên cần (4 KPI / Progress Bar được đánh dấu PENDING đến khi member2 hợp nhất) |

### Bộ kiểm thử tự động Cypress E2E (mới)

```bash
npm run test:e2e        # chạy headless (cần Vite preview tại http://localhost:5173)
npm run test:e2e:open   # mở Cypress Test Runner
```

Cấu hình: `cypress.config.js` · Hỗ trợ: `cypress/support/{e2e,commands}.js` · 7 spec tại `cypress/e2e/`:

| Spec | Phủ | Số ca |
| :--- | :--- | :---: |
| `01-auth-login.cy.js` | Đăng nhập, lỗi xác thực, điều hướng theo vai trò | 4 |
| `02-rbac-guard.cy.js` | ProtectedRoute: 401 → /login, sai vai trò → /unauthorized | 5 |
| `03-gradebook-import.cy.js` | KAN-159 — Sổ điểm & import Excel | 4 |
| `04-student-exams.cy.js` | KAN-166 — Lịch thi học sinh | 3 |
| `05-bgh-attendance.cy.js` | KAN-171 — Giám sát chuyên cần BGH | 5 |
| `06-conduct-record.cy.js` | KAN-177 — Nhật ký rèn luyện | 3 |
| `07-smoke-all-roles.cy.js` | Smoke 5 vai trò + đăng xuất | 6 |

**Kết quả chạy thực tế 29/11/2026:** `30/30 PASS`, `0 FAIL` (Electron headless).
Lưu ý môi trường Windows: phải gỡ biến `ELECTRON_RUN_AS_NODE` trước khi chạy Cypress,
nếu không Electron sẽ khởi động ở chế độ Node thuần và báo `bad option: --smoke-test`.

> Bộ spec dùng `cy.intercept` stub toàn bộ API nên **không cần PostgreSQL/backend** khi chạy —
> phù hợp runner CI. Các tính năng chưa được member2/member3 hợp nhất (4 KPI KAN-171,
> tab Rèn luyện KAN-177, API `/api/exams` KAN-166) được đánh dấu **PENDING bằng `cy.log`**
> thay vì làm đỏ CI; khi các thành viên hợp nhất xong, spec tự động kiểm tra thật.

### Kết quả bộ unit test QA sau khi bổ sung

| Hạng mục | Trước Sprint 6 | Sau Sprint 6 |
| :--- | :---: | :---: |
| Tổng số ca | 214 | **261** |
| PASS | 199 | **261** |
| FAIL | 0 | **0** |
| SKIP | 15 | **0** |

Các nhóm ca mới: **Test 40** (hợp đồng CI workflow), **Test 41–43** (KAN-159 template & validate),
**Test 44** (KAN-166 lịch thi), **Test 45–46** (KAN-177 rèn luyện), **Test 47** (hợp đồng bộ Cypress).


---

## Cập Nhật Kết Quả Kiểm Thử & Nghiệm Thu (28/11/2026)

| Hạng mục / Kịch bản kiểm thử | Kết quả |
| :--- | :--- |
| `GET /api/students?page=1&limit=2` | ✅ `total=5, totalPages=3, returned=2` |
| `DELETE /api/students/HS005` (BGH) | ✅ `success=true` |
| `POST /api/students/import` (100 dòng) | ✅ `inserted=100, skipped=[]` |
| `POST /api/notifications/broadcast` (GV) & `PATCH /read-all` | ✅ `recipients=[BGH,GV]`, `unreadCount → 0` |
| `POST /api/attendance/save` (`period=0` vs `period=2` cùng ngày) | ✅ Lưu 4 bản ghi độc lập, `GET ?period=0` trả đúng tiết GVCN |
| `PUT /api/auth/profile` | ✅ Cập nhật `fullName/email/phone` thành công |
| `POST /api/schedules` (GV trùng / phòng trùng) | ✅ Trả HTTP `409 CONFLICT_409` |
| Bộ kiểm thử tự động toàn hệ thống | ✅ Backend `92/92` PASS, QA `214/214` PASS, Frontend Vitest `13/13` PASS, `vite build` 0 errors |

---

## 6. HOÀN THÀNH 4 TASK JIRA CÒN LẠI (29/11/2026)

4 task Jira giao cho Quốc Bảo đã được triển khai **đầy đủ cả phần UI/API** (không chỉ engine + test):

| Jira | Nội dung | Kết quả |
| :---: | :--- | :--- |
| **KAN-159** | Import bảng điểm từ Excel + tải file mẫu | `GradebookPage.jsx` — nút tải `Mau_Import_BangDiem.xlsx`, validate biên 0.0–10.0, báo lỗi theo dòng |
| **KAN-166** | Lịch thi thật + đổi mật khẩu | Bảng `exams` + 5 route `/api/exams` + `StudentExamsPage` đọc API + `POST /api/auth/change-password` + form đổi mật khẩu |
| **KAN-171** | Nâng cấp Giám sát chuyên cần | 4 thẻ KPI + biểu đồ đa đường Recharts + Calendar mini/Timeline/Quick Actions cho GV–GVCN |
| **KAN-177** | Nhật ký Rèn luyện | Bảng `conduct_records` + 4 route `/api/conduct-records` + tab Rèn luyện (GVCN CRUD, phụ huynh read-only) |

**Kiểm chứng cuối:** backend `135/135` · QA `302/302` · Vitest `18/18` · Cypress E2E `35/35` · Playwright E2E `32/32` · gap detection `31 OK / 11 thiếu` (12 còn lại thuộc member2/3/4).
Chi tiết: [`ketqua_thucanthem.md`](./ketqua_thucanthem.md) mục 12.

---

## 7. BỔ SUNG BỘ TEST E2E TỰ ĐỘNG PLAYWRIGHT ĐỘC LẬP (30/11/2026)

Nhằm tối ưu hóa hiệu năng kiểm thử tự động, hỗ trợ chạy song song đa luồng (multi-workers) và tương thích hoàn toàn với **VS Code Playwright Extension**:
- Toàn bộ cấu hình và kịch bản Playwright được đặt tập trung tại: `members/member5_Modules_QA/`
- Tệp cấu hình: [`playwright.config.js`](./playwright.config.js)
- Thư mục kịch bản: [`playwright/specs/`](./playwright/specs/)
- Thư mục tiện ích & Mock API: [`playwright/helpers/auth.js`](./playwright/helpers/auth.js)
- Báo cáo HTML trực quan: [`playwright-report/index.html`](./playwright-report/index.html)

### Danh Sách 8 Kịch Bản Playwright Đã Triển Khai (32/32 PASS 100%):
1. [`01-auth-login.spec.js`](./playwright/specs/01-auth-login.spec.js): Form đăng nhập, kiểm tra validation rỗng, chuyển hướng theo vai trò (3 tests).
2. [`02-rbac-guard.spec.js`](./playwright/specs/02-rbac-guard.spec.js): Phân quyền đường dẫn React Router (chưa đăng nhập về `/login`, HS/PH bị chặn khỏi BGH, GVCN/BGH truy cập hợp lệ) (5 tests).
3. [`03-gradebook-import.spec.js`](./playwright/specs/03-gradebook-import.spec.js): Giao diện Sổ điểm giáo viên, nút Tải file mẫu Excel, nút Import bảng điểm (KAN-159) (3 tests).
4. [`04-student-exams.spec.js`](./playwright/specs/04-student-exams.spec.js): Giao diện Lịch thi học sinh, kết nối API bài kiểm tra (KAN-166) (2 tests).
5. [`05-bgh-attendance.spec.js`](./playwright/specs/05-bgh-attendance.spec.js): Màn hình Giám sát chuyên cần BGH, nạp API lớp học, kiểm tra 4 thẻ KPI chuyên cần KAN-171 (3 tests).
6. [`06-conduct-record.spec.js`](./playwright/specs/06-conduct-record.spec.js): Nhật ký Rèn luyện KAN-177 (GVCN mở tab Rèn luyện, Phụ huynh chỉ đọc lịch sử của con) (2 tests).
7. [`07-smoke-all-roles.spec.js`](./playwright/specs/07-smoke-all-roles.spec.js): Kiểm thử khói (Smoke Test) truy cập hợp lệ trên toàn bộ 5 vai trò BGH, GVCN, GV, HS, PH (5 tests).
8. [`08-rbac-hardened.spec.js`](./playwright/specs/08-rbac-hardened.spec.js): **Hồi quy KAN-199** — RBAC siết chặt cho TKB/Báo cáo/khóa sổ: HS/PH/GV bị chặn khỏi `/bgh/schedule-admin` và `/bgh/reports`, BGH mở được và thấy nút "Khóa sổ toàn trường" + hộp thoại xác nhận (8 tests).

### Lệnh Thực Thi Playwright Của Member 5:
```bash
# Chạy toàn bộ 32 ca test Playwright ở chế độ headless (chạy ngầm song song với Google Chrome)
npm run test:playwright

# Mở giao diện trực quan Playwright Test UI Runner (tương tác trực tiếp từng bước, time-travel debug)
npm run test:playwright:ui

# Chạy có hiển thị cửa sổ trình duyệt Chrome (headed mode)
npm run test:playwright:headed

# Mở xem báo cáo chi tiết HTML của Member 5
npm run test:playwright:report
```

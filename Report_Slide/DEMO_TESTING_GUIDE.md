# HƯỚNG DẪN DEMO CHUYÊN ĐỀ KIỂM THỬ HỆ THỐNG (TESTING)
## Tháp Kiểm Thử 4 Tầng: Backend Unit/DI — Security/Logic — Frontend Vitest — QA & Playwright E2E
### Hệ thống: HTQLLH / EduManage Pro — Đại học Hoa Sen (SW320DV01)

```
================================================================================
Vị trí tệp : Report_Slide/DEMO_TESTING_GUIDE.md
Mục đích   : Kịch bản demo & chấm code toàn bộ hệ thống kiểm thử tự động (Testing)
Thời điểm  : 08/12/2026 — Học kỳ 2631
GitHub     : https://github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem
================================================================================
```

---

## PHẦN 1: KIẾN TRÚC KIỂM THỬ 4 TẦNG CỦA HỆ THỐNG

Hệ thống HTQLLH áp dụng chiến lược kiểm thử đa tầng (từ Unit Test cô lập đến End-to-End trên trình duyệt thật), cấu hình tập trung tại `package.json`:

| Tầng kiểm thử | Công cụ / Framework | Vị trí mã nguồn | Lệnh chạy nhanh |
| :--- | :--- | :--- | :--- |
| **1. Backend Unit & Service DI** | Node.js Test Runner (`node --test`) | `members/member3_Backend_DB/school-management-nodejs/src/tests/*.test.js` (11 files) | `npm run test:backend` |
| **2. Core Logic & Security** | Node.js Test Runner (`node --test`) | `members/member4_Logic_Security/tests/unit/*.test.js` & `tests/integration/` | `npm run test:security` |
| **3. Frontend Component UI** | **Vitest** + **React Testing Library** (`jsdom`) | `members/member2_Frontend/src/tests/*.test.jsx` (3 files) | `npm test --prefix members/member2_Frontend` |
| **4. QA Suite & E2E Browser** | QA Suite + **Playwright** + **Cypress** | `members/member5_Modules_QA/tests/` & `playwright/specs/` (7 specs) | `npm run test:qa` / `npm run test:playwright` |

---

## PHẦN 2: CHI TIẾT CÁC BỘ TEST TRONG TỪNG TẦNG

### 1. Backend Tests (`members/member3_Backend_DB/school-management-nodejs/src/tests/`) — **103 test cases**
* `attendance.test.js`: Chuẩn hóa trạng thái `PRESENT/LATE/ABSENT`, lưu hàng loạt `saveAllAttendance`, kiểm tra phạm vi lớp GVCN.
* `auth-permissions.test.js`: Kiểm thử middleware `requireBGH`, ma trận phân quyền `SettingsService`, bất biến `DEFAULT_PERMISSIONS`.
* `communication-rbac.test.js`: Phân quyền sổ liên lạc & phạm vi dữ liệu giữa các vai trò.
* `email-service.test.js`: Kiểm thử dịch vụ gửi email thông báo & phiếu điểm.
* `exam-conduct-di.test.js`: Kiểm thử lịch thi & hạnh kiểm qua Constructor Dependency Injection.
* `gradebook.test.js`: Kiểm thử sổ điểm, tính trung bình và khóa sổ điểm.
* `gvcn-scope.test.js`: Chống truy cập chéo lớp (`GVCN_SCOPE_VIOLATION`).
* `pbi36-soft-delete-locking.test.js`: Kiểm thử **Soft Delete (`deleted_at` / `restoreById`)** và **Optimistic Locking (`409 OPTIMISTIC_LOCK_CONFLICT`)**.
* `pbi44-classes-subjects-crud.test.js`: Kiểm thử CRUD Lớp học & Môn học (`ClassService`, `SubjectService`) và lỗi `404`.
* `settings.test.js`: Kiểm thử cấu hình hệ thống & tham số học kỳ.
* `tuition-payment.test.js`: Kiểm thử SePay VietQR EMVCo CRC16, Idempotency chống cộng trùng tiền, Webhook SePay/payOS và chữ ký HMAC QR Sandbox.

### 2. Core Logic & Security Tests (`members/member4_Logic_Security/tests/`)
* **Unit tests (`tests/unit/`):** `academic.test.js`, `access-policy.test.js`, `auth-service.test.js`, `config-and-infra.test.js`, `http-layer.test.js`, `logging.test.js`, `password-generator.test.js`, `permissions.test.js`, `session-store.test.js`, `token-service.test.js`, `users-service.test.js`.
* **Integration tests (`tests/integration/`):** `api.integration.test.js`, `classes.integration.test.js`, `edge-cases.integration.test.js`.

### 3. Frontend Component Tests (`members/member2_Frontend/src/tests/`)
* `AttendancePage.test.jsx`
* `GradebookPage.test.jsx`
* `SystemSettingsPage.test.jsx`

### 4. QA Suite & Playwright E2E (`members/member5_Modules_QA/`)
* **QA Unit Testing Suite:** `tests/unitTestingSuite.test.js` & `tests/gapDetection.test.js`.
* **Playwright E2E (`playwright/specs/`):**
  1. `01-auth-login.spec.js` — Đăng nhập & điều hướng theo vai trò.
  2. `02-rbac-guard.spec.js` — Bảo vệ route khi truy cập trái quyền.
  3. `03-gradebook-import.spec.js` — Sổ điểm & nhập xuất Excel.
  4. `04-student-exams.spec.js` — Lịch thi học sinh.
  5. `05-bgh-attendance.spec.js` — Giám sát chuyên cần BGH.
  6. `06-conduct-record.spec.js` — Hạnh kiểm học sinh.
  7. `07-smoke-all-roles.spec.js` — Smoke test toàn bộ 5 vai trò.

---

## PHẦN 3: KỊCH BẢN DEMO CHẠY TEST TRỰC TIẾP (2 PHÚT)

### Bước 1: Chạy toàn bộ bộ kiểm thử bằng 1 lệnh duy nhất
Mở terminal tại thư mục gốc `PT_DA_PM`:
```powershell
npm test
```
> **Giải thích cho cô:** *"Lệnh `npm test` chạy nối tiếp cả 3 tầng: Backend Express (`103` tests), Core Logic & Bảo mật (`member4`), và bộ QA Suite (`member5`)."*

### Bước 2: Demo chạy riêng test Backend cho PBI-36 & PBI-44 (nhấn mạnh Constructor DI)
```powershell
node --test members/member3_Backend_DB/school-management-nodejs/src/tests/pbi36-soft-delete-locking.test.js members/member3_Backend_DB/school-management-nodejs/src/tests/pbi44-classes-subjects-crud.test.js
```
> **Giải thích cho cô:** *"Nhờ áp dụng **Constructor Dependency Injection**, tụi em có thể truyền mock repository vào `ClassService`, `SubjectService`, `StudentController` để test logic nghiệp vụ và HTTP 404/409 trong chưa tới 1 giây mà không bị phụ thuộc cứng vào mạng."*

### Bước 3: Demo Frontend Vitest (`jsdom`)
```powershell
npm test --prefix members/member2_Frontend
```
> **Giải thích cho cô:** *"Frontend dùng **Vitest** kết hợp **React Testing Library** giả lập DOM (`jsdom`) để kiểm tra render và tương tác trên các trang `AttendancePage`, `GradebookPage`, `SystemSettingsPage`."*

### Bước 4: Giới thiệu Playwright E2E (tùy chọn khi có server đang chạy)
Mở 1 file trong `members/member5_Modules_QA/playwright/specs/05-bgh-attendance.spec.js` hoặc chạy:
```powershell
npm run test:playwright
```

---

## PHẦN 4: CÂU HỎI VẶN THƯỜNG GẶP & TRẢ LỜI NHANH

1. **"Vì sao Backend dùng `node --test` thay vì cài thêm Jest?"**
   → Dự án dùng **Node.js 22.x (ESM)** có sẵn `node:test` và `node:assert` tích hợp nguyên bản, chạy cực nhanh (~0.5 giây cho 103 test cases), không phát sinh xung đột ESM/CommonJS như Jest.
2. **"Trong test thấy dòng `[DB WARN] ... Using fallback memory store` là lỗi hay bình thường?"**
   → Hoàn toàn bình thường. Khi chạy unit test trong môi trường cô lập (không mở kết nối DB), `querySafe` tự chuyển sang **In-memory fallback store** để bộ test vẫn kiểm chứng được đúng logic repository mà không làm hỏng dữ liệu thật trên Neon.
3. **"Làm sao ngăn code lỗi được merge vào nhánh `main`?"**
   → Nhánh `main` bật **GitHub Branch Protection** + **CI Summary Gate**: mọi Pull Request phải build thành công Frontend (`vite build`) và vượt qua bộ kiểm thử tự động trước khi merge.

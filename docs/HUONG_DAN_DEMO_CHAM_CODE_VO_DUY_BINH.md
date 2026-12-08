# HƯỚNG DẪN DEMO & CHẤM CODE — VÕ DUY BÌNH (PM & LEAD BA)

> **Tài liệu bỏ túi khi bảo vệ / chấm code trực tiếp với Giảng viên**  
> **Phạm vi:** Toàn bộ **8 Task đã `Done`** của **Võ Duy Bình** trên Jira Cloud (`KAN`) + cách chạy hệ thống, giải thích công nghệ ("dùng gì, luồng đi ra sao") và trả lời câu hỏi vặn.

---

## 0. Chuẩn bị & Lệnh chạy toàn bộ hệ thống

Mở terminal tại thư mục gốc `PT_DA_PM`:

```powershell
# 1. Cài dependencies (chỉ chạy nếu máy chưa có node_modules)
npm run install:all

# 2. Chạy song song Frontend (5173) + Backend (8081)
npm run dev
```

* **Frontend (React 18 + Vite + Tailwind CSS):** `http://localhost:5173`
* **Backend (Node.js + Express + Neon PostgreSQL):** `http://localhost:8081/api/health`
* **Chạy toàn bộ bộ kiểm thử (Backend + Security + QA):**
  ```powershell
  npm test
  ```

### Câu mở đầu định vị đúng vai trò PM & Lead BA (nói 15 giây)
> *"Dạ thưa cô, với vai trò **PM & Lead BA**, ngoài quản trị tiến độ Jira/ClickUp/Trello, chuẩn hóa GitHub CI và phân tích nghiệp vụ Thông tư 22, khi em rà soát nghiệm thu hệ thống (Gap Analysis) thì thấy luồng BGH còn thiếu **Quản lý Lớp/Môn + Xuất Excel chuyên cần (PBI-44)** và thiếu **bảo toàn dữ liệu học bạ chống xóa nhầm / ghi đè (PBI-36)**. Do đó em trực tiếp thiết kế đặc tả và code hoàn chỉnh các phần này từ DB lên UI kèm Unit Test."*

---

## 1. Bảng tổng hợp 8 Task `Done` của Võ Duy Bình

| Jira Key | PBI | Tên Task | Nhóm Demo | Độ ưu tiên khi chấm |
| :--- | :--- | :--- | :--- | :---: |
| [`KAN-161`](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-161) | **PBI-44** | CRUD Lớp học, Môn học & Xuất Excel Chuyên cần BGH/GVCN | UI + API + Excel | **#1 (Demo chính)** |
| [`KAN-153`](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-153) | **PBI-36** | Xóa mềm (Soft Delete) & Optimistic Locking (`409 Conflict`) | CSDL + Backend + Test | **#2 (Chấm sâu DB)** |
| [`KAN-114`](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-114) | **PBI-25** | Quản trị tài khoản người dùng (Tạo, Khóa, Đặt lại mật khẩu) | UI + RBAC | #3 |
| [`KAN-137`](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-137) | **PBI-23** | Báo cáo thống kê phổ điểm toàn trường & xét danh hiệu BGH | Nghiệp vụ BA + Biểu đồ | #4 |
| [`KAN-117`](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-117) | **PBI-14** | Xếp thời khóa biểu & chống trùng tiết giáo viên, phòng học | UI + Backend | #5 |
| [`KAN-134`](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-134) | **PBI-24** | Quản lý hóa đơn học phí, VietQR (SePay) & biên lai | Fullstack + QR | #6 |
| [`KAN-138`](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-138) | **PBI-19** | Bộ kiểm thử tự động QA Suite (Thông tư 22 & RBAC) | QA / Testing | Chạy kèm terminal |
| [`KAN-194`](https://reputyze-team-vx3aseym.atlassian.net/browse/KAN-194) | **PBI-77** | Chuẩn hóa GitHub Repo, Branch Protection & Sửa lỗi CI Tailwind v3 | PM / DevOps | Mở GitHub PR |

---

## 2. Chi tiết cách làm & Demo từng Task

---

### TASK #1 (Ưu tiên demo chính): PBI-44 (`KAN-161`) — CRUD Lớp học, Môn học & Xuất Excel Chuyên cần

#### A. Cách làm & Công nghệ sử dụng ("Dùng gì?")
* **Frontend (React 18 + Tailwind CSS):**
  * Giao diện CRUD nằm trong `members/member2_Frontend/src/components/ClassesSubjectsTab.jsx`, được nhúng làm 1 tab trong `SystemSettingsPage.jsx`.
  * Dùng React Hooks (`useState`, `useEffect`, `useCallback`) và `Promise.all([fetchClasses(), fetchSubjects()])` gọi đồng thời API từ `members/member2_Frontend/src/api/stubs.js`.
  * Xuất Excel dùng thư viện **SheetJS (`xlsx`)** thông qua helper `exportToExcel` (`members/member2_Frontend/src/utils/exportEngine.js`) trên 2 trang: `BGHAttendanceMonitorPage.jsx` (BGH) và `AttendancePage.jsx` (GVCN).
  * Biểu đồ và KPI giám sát chuyên cần dùng thư viện **Recharts (`LineChart`)**.
* **Backend (Node.js + Express + Clean Architecture):**
  * Routes trong `members/member3_Backend_DB/school-management-nodejs/server.js` (dòng `408-417`):
    * Lớp học: `GET /api/classes`, `POST /api/classes`, `PUT /api/classes/:id`, `DELETE /api/classes/:id` (có `sensitiveWriteLimiter`).
    * Môn học: `GET /api/subjects`, `POST /api/subjects`, `PUT /api/subjects/:id`, `DELETE /api/subjects/:id`.
    * Tất cả API ghi (`POST/PUT/DELETE`) đều khóa bởi middleware `authenticateToken, requireBGH` (chỉ BGH mới được thao tác).
  * Tầng Controller → Service → Repository:
    * `ClassController.js` → `ClassService.js` → `ClassRepository.js`
    * `SubjectController.js` → `SubjectService.js` → `SubjectRepository.js`
    * Thống kê chuyên cần: `AttendanceController.js` → `AttendanceService.js` → `AttendanceRepository.js` (`getSummaryByClass`, tính `totalRecords`, `presentCount`, `lateCount`).
* **Database:** PostgreSQL (Neon), truy vấn bằng câu SQL tham số hóa (`$1, $2...`) chống SQL Injection.

#### B. Kịch bản Demo 1 phút trên Giao diện
1. Đăng nhập nhanh bằng nút **Ban Giám Hiệu (BGH)**.
2. Vào **Cài đặt Hệ thống** → chọn tab **Lớp học & Môn học**.
3. Bấm **+ Thêm lớp** (hoặc **+ Thêm môn**) → nhập thử `10A9` → bấm **Lưu** → thấy bảng cập nhật ngay.
4. Bấm **Sửa** lớp vừa tạo → đổi tên → **Lưu** → sau đó bấm **Xóa** để dọn sạch dữ liệu thử.
5. Chuyển sang menu **Giám sát chuyên cần** → chỉ cho cô 4 thẻ KPI (`Có mặt`, `Vắng`, `Đi muộn`, `Tỷ lệ chuyên cần %`), biểu đồ Recharts và bảng tỷ lệ chuyên cần theo lớp → bấm nút **Xuất Excel Chuyên cần** để tải file `.xlsx`.

#### C. Chạy Unit Test chứng minh
```powershell
node --test members/member3_Backend_DB/school-management-nodejs/src/tests/pbi44-classes-subjects-crud.test.js
```
* **Kết quả:** `2/2` test PASS (`ClassService` & `SubjectService` CRUD qua Constructor DI + kiểm tra ném lỗi `404`).

---

### TASK #2 (Ưu tiên chấm sâu DB/Backend): PBI-36 (`KAN-153`) — Soft Delete & Optimistic Locking

#### A. Cách làm & Công nghệ sử dụng ("Dùng gì?")
* **Database Schema (`database/schema.sql`):**
  * Bổ sung 2 cột trên bảng `students` và `grade_books` (đã migrate lên Neon PostgreSQL):
    * `deleted_at` (`TIMESTAMPTZ NULL`): đánh dấu thời điểm xóa mềm.
    * `version` (`INT DEFAULT 1`): bộ đếm phiên bản chống ghi đè đồng thời.
* **Backend (`StudentRepository.js` & `StudentController.js`):**
  * **Soft Delete:**
    * `findAll()` và `findById()` luôn lọc `WHERE deleted_at IS NULL`.
    * `deleteById(id)` chạy `UPDATE students SET deleted_at = NOW(), status = 'INACTIVE', version = version + 1 ...` thay vì `DELETE FROM`.
    * `restoreById(id)` chạy `UPDATE students SET deleted_at = NULL, status = 'ACTIVE', version = version + 1 ...` để khôi phục hồ sơ.
  * **Optimistic Locking:**
    * `update(id, data)` kiểm tra điều kiện `WHERE student_code = $... AND version = $...`.
    * Nếu có người khác đã cập nhật trước làm `version` trong DB tăng lên, câu `UPDATE` không khớp phiên bản → ném lỗi `OPTIMISTIC_LOCK_CONFLICT` (`statusCode: 409`).
    * `StudentController.updateStudent` bắt lỗi này và trả về **HTTP `409 Conflict`**.

#### B. Kịch bản Demo & Chấm code (30 giây)
1. Chạy trực tiếp file Unit Test:
   ```powershell
   node --test members/member3_Backend_DB/school-management-nodejs/src/tests/pbi36-soft-delete-locking.test.js
   ```
2. Chỉ 3 test case hiện ra trên terminal:
   * Test 1: `deleteById('HS005')` → ẩn khỏi `findById` → `restoreById('HS005')` tìm lại được.
   * Test 2: `update` đúng `version` → tăng `version + 1`; gửi lại `version` cũ → ném `OPTIMISTIC_LOCK_CONFLICT` (`409`).
   * Test 3: `StudentController.updateStudent` trả đúng HTTP `409` JSON.
3. Mở `members/member3_Backend_DB/school-management-nodejs/src/repositories/StudentRepository.js` cho cô xem trực tiếp SQL `deleted_at` và `version`.

---

### TASK #3: PBI-25 (`KAN-114`) — Quản trị tài khoản người dùng (BGH)

* **Dùng gì:**
  * **Frontend:** Tab quản trị người dùng trong `SystemSettingsPage.jsx`.
  * **Backend:** Routes `GET/POST/PUT /api/users`, `PATCH /api/users/:id/deactivate`, `DELETE /api/users/:id` (`server.js` dòng `444-448`) gắn `authenticateToken, requireBGH` → `UserController.js` → `UserService.js` → `UserRepository.js`.
  * **Bảo mật:** Mật khẩu băm bằng **`bcryptjs`** trước khi lưu PostgreSQL; có Audit Log ghi nhận thao tác BGH.
* **Cách demo:** Đăng nhập BGH → vào **Cài đặt & Phân quyền** → tạo thử 1 tài khoản GV/HS, thử khóa/mở khóa tài khoản hoặc đặt lại mật khẩu.

---

### TASK #4: PBI-23 (`KAN-137`) — Báo cáo thống kê phổ điểm & Xét danh hiệu BGH

* **Dùng gì:**
  * **Frontend:** `members/member2_Frontend/src/pages/bgh/BGHReportCenterPage.jsx` (biểu đồ Recharts, lọc theo học kỳ/khối, xuất báo cáo).
  * **Backend:** Routes `GET /api/reports/bgh`, `POST /api/reports/bgh/approve`, `POST /api/reports/bgh/lock-all`, `POST /api/reports/bgh/approve-unlock` (`server.js` dòng `431-434`) → `ReportController.js` → `ReportService.js` → `ReportRepository.js`.
  * **Nghiệp vụ BA:** Tự động tổng hợp học lực / danh hiệu (*Xuất sắc*, *Giỏi*...) theo quy tắc Thông tư 22.
* **Cách demo:** Đăng nhập BGH → vào **Trung tâm Báo cáo** → cho cô xem biểu đồ phổ điểm, bảng xếp loại danh hiệu và nút duyệt/khóa sổ điểm toàn trường.

---

### TASK #5: PBI-14 (`KAN-117`) — Xếp thời khóa biểu & Chống trùng tiết

* **Dùng gì:**
  * **Frontend:** `members/member2_Frontend/src/pages/bgh/ScheduleAdminPage.jsx` (lưới thời khóa biểu Thứ 2–7, Tiết 1–10).
  * **Backend:** Routes `GET /api/schedules/templates`, `GET/POST/DELETE /api/schedules` (`server.js` dòng `425-428`) → `ScheduleController.js` → `ScheduleService.js` → `ScheduleRepository.js`.
  * **Logic nghiệp vụ:** Kiểm tra xung đột lịch dạy cùng thứ/tiết của **giáo viên** và **lớp/phòng học** trước khi lưu slot.
* **Cách demo:** Đăng nhập BGH → vào **Xếp thời khóa biểu** → chọn lớp `10A1`, thử gán 1 giáo viên đang bận ở lớp khác vào cùng tiết để thấy hệ thống cảnh báo trùng lịch.

---

### TASK #6: PBI-24 (`KAN-134`) — Hóa đơn học phí, SePay VietQR & Biên lai

* **Dùng gì:**
  * **Frontend:** `members/member2_Frontend/src/pages/bgh/BGHTuitionPage.jsx` (BGH) và modal `VietQrPaymentModal.jsx`.
  * **Backend:** Routes `/api/tuition`, `/api/tuition/:id/checkout`, `/api/tuition/webhook`, `/api/tuition/sandbox-scan`, `/api/tuition/receipt/:paymentId` (`server.js` dòng `387-397`) → `TuitionController.js` → `TuitionService.js` → `TuitionRepository.js` + `PaymentRepository.js`.
  * **Thanh toán QR:** Sinh chuỗi EMVCo CRC16 + URL QR **SePay** (`https://qr.sepay.vn/img` trong `vietQrHelper.js`), chống thanh toán trùng (**Idempotency**) và tự tính nợ `amount_due - amount_paid` ở Backend.
* **Cách demo:** Vào **Quản lý Học phí** (hoặc vai trò PH/HS) → bấm **Thanh toán QR** để hiện mã VietQR → bấm **Giả lập thanh toán thành công** (hoặc duyệt thanh toán bên BGH) → xem trạng thái chuyển `PAID` và xuất biên lai.

---

### TASK #7: PBI-19 (`KAN-138`) — Bộ kiểm thử tự động QA Suite

* **Dùng gì:**
  * `members/member5_Modules_QA/tests/unitTestingSuite.test.js` (kiểm thử tự động nghiệp vụ Thông tư 22, tính điểm, xếp loại và bảo mật RBAC).
  * `members/member5_Modules_QA/tests/gapDetection.test.js` (kiểm tra rà soát lỗ hổng).
* **Cách demo (chạy lệnh trước mặt cô):**
  ```powershell
  npm run test:qa
  ```
  Và chạy toàn bộ Backend test (`103/103 PASS`):
  ```powershell
  npm run test:backend
  ```

---

### TASK #8: PBI-77 (`KAN-194`) — Chuẩn hóa GitHub Repo & Sửa lỗi CI

* **Dùng gì:**
  * Quản trị GitHub (`DYBInh2k5/Phat-Trien-Du-An-Phan-Mem`) & Bitbucket (`codyisme27205/pt_da_pm`), thiết lập Branch Protection trên nhánh `main` (PR #19), sửa lỗi build CI với `tailwindcss@^3.4.19` (PR #51), cấu hình GitHub Actions CI Summary Gate.
* **Cách demo:** Mở tab **Pull Requests** trên GitHub cho cô xem lịch sử merge PR, CI xanh và Jira Board (`KAN`) đồng bộ trạng thái `Done`.

---

## 3. Bộ câu hỏi vặn thường gặp & Cách trả lời nhanh

1. **"Tại sao xóa học sinh không xóa hẳn khỏi Database?"**
   → Học sinh liên kết khóa ngoại với học bạ (`grade_books`), điểm danh (`attendances`) và hóa đơn (`tuitions`). Xóa cứng sẽ mất lịch sử hoặc lỗi toàn vẹn dữ liệu. Dùng **Soft Delete (`deleted_at`)** giúp ẩn khỏi giao diện nhưng vẫn bảo tồn lịch sử và khôi phục được qua `restoreById`.
2. **"Nếu 2 người cùng sửa 1 học sinh cùng lúc thì sao?"**
   → Dùng **Optimistic Locking** qua cột `version`: người lưu sau gửi `version` cũ sẽ bị Backend chặn với HTTP **`409 Conflict` (`OPTIMISTIC_LOCK_CONFLICT`)** để tránh ghi đè dữ liệu.
3. **"Nếu GVBM hoặc Học sinh tự gọi API `DELETE /api/classes/1` bằng Postman thì sao?"**
   → Middleware `authenticateToken, requireBGH` trong `server.js` chặn ngay ở cổng API và trả về **`401 Unauthorized` / `403 Forbidden`**.
4. **"Làm sao đảm bảo tính đúng đắn của các module em làm?"**
   → Có Unit Test riêng cho từng PBI (`pbi44-classes-subjects-crud.test.js`, `pbi36-soft-delete-locking.test.js`) chạy bằng `node --test`, cùng tổng cộng `103` test Backend và bộ QA Suite chạy bằng `npm test`.

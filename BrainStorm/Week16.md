# TIẾN ĐỘ THỰC HIỆN DỰ ÁN - TUẦN 16 (28/11/2026)
## CHUYÊN ĐỀ HOÀN THIỆN TÍNH NĂNG SẢN PHẨM: CRUD HỌC SINH, PHÂN TRANG SERVER-SIDE, LAYOUT ENTERPRISE, THÔNG BÁO BROADCAST, ĐIỂM DANH 2 CẤP & HỒ SƠ CÁ NHÂN

```
================================================================================
DỰ ÁN: HỆ THỐNG QUẢN LÝ LỚP HỌC THPT HSU (HTQLLH / SCHOOL MANAGEMENT SYSTEM)
MÔN HỌC: SW320DV01 — PHÁT TRIỂN DỰ ÁN PHẦN MỀM (ĐẠI HỌC HOA SEN)
THỜI ĐIỂM CẬP NHẬT: 28/11/2026
KHO GITHUB: https://github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem
KHO GITHUB (Osutsuki): https://github.com/Osutsuki93/Phat-Trien-Du-An-Phan-Mem
================================================================================
```

---

## 1. TỔNG QUAN CÔNG VIỆC TUẦN 16

Tuần 16 tập trung hoàn thiện toàn bộ tầng sản phẩm thực tế (production-ready features) trước khi bảo vệ đồ án. Các công việc được thực hiện theo 7 nhóm chức năng lớn.

---

## 2. CHI TIẾT THAY ĐỔI MÃ NGUỒN

### 2.1 Frontend — Danh sách Học sinh (StudentListPage.jsx)

**Modal Thêm/Sửa/Xóa học sinh:**
- `StudentFormModal`: Form nhập Mã HS, Họ tên, Giới tính, Ngày sinh, Lớp, Trạng thái, Phụ huynh — validate client-side, disable Mã HS khi sửa
- `DeleteConfirmModal`: Xác nhận 2 bước với tên + mã, bắt lỗi FK violation từ backend (409)
- Card và PhotoFrameCard hiển thị nút Sửa/Xóa khi hover, toast tự ẩn 3s

**Xuất/Import Excel:**
- `exportStudentsToExcel()`: Xuất `.xlsx` tự điều chỉnh độ rộng cột, tên file có timestamp
- `downloadStudentImportTemplate()`: File mẫu 2 sheet (HuongDan + DuLieuMau)
- `parseStudentImportFile()`: Đọc file → normalize tên cột (strip dấu Unicode NFD/NFC, bỏ space/BOM) → đánh dấu dòng lỗi trước khi import

**Phân trang server-side (UAT pagination):**
- `GET /api/students?page=&limit=&search=&className=&status=` trả `{ data, total, page, totalPages }`
- Debounce search 400ms, component `Pagination` (trang đầu/cuối/±1 + ellipsis)
- Reset `page=1` khi đổi filter, lùi trang khi xóa học sinh cuối trang

**Sửa lỗi logic GVCN detect:**
- Chỉ set `restrictedClassName` 1 lần khi mount (không filter), `total ≤ 45` — tránh khóa dropdown sau khi tìm kiếm

### 2.2 Backend — API Học sinh

| Endpoint | Method | Quyền | Mô tả |
|----------|--------|-------|-------|
| `GET /api/students?page=&limit=` | GET | All | Phân trang server-side, tương thích ngược |
| `POST /api/students` | POST | All | Thêm học sinh mới |
| `PUT /api/students/:id` | PUT | All | Sửa thông tin (id = student_code hoặc số nguyên) |
| `DELETE /api/students/:id` | DELETE | BGH | Xóa học sinh, FK violation → 409 |
| `POST /api/students/import` | POST | BGH | Import batch, `ON CONFLICT DO NOTHING`, trả `{ inserted, skipped }` |

**Sửa lỗi:** `StudentRepository` thêm `isNumeric` check cho `findById/deleteById/update` — chuỗi → `WHERE student_code`, số → `WHERE id`.

**Sửa lỗi:** `ClassRepository.findAll()` đổi `query()` → `querySafe()` + fallback 9 lớp in-memory (fix 500 khi DB offline).

### 2.3 Layout Toàn Hệ Thống — Navy HSU Enterprise

**Sidebar.jsx (Navy HSU Digital Campus):**
- Nền gradient `#0a2d6e → #0d3580`, logo HSU trắng viền tròn
- Mỗi nhóm menu có collapse/expand per-group (chevron xoay)
- Item active: left accent bar `#60a5fa` + nền `white/15`; hover `white/8`
- Họa tiết sóng SVG 2 lớp ở chân, user card + nút đăng xuất
- Polling unread dùng `fetchNotifications()` thay vì `fetchUnreadCount()` riêng

**Header.jsx (Enterprise 3 khu vực):**
- `GlobalSearch`: debounce 300ms, tìm shortcut tĩnh + học sinh từ API, dropdown đóng ESC/click ngoài
- `BellDropdown`: polling 30s dùng 1 nguồn `fetchNotifications()`, tính `unread` từ list (fix xung đột 2 nguồn), `timeAgo` tiếng Việt
- `SemesterSelector`: 4 lựa chọn HK1/HK2 × 2 năm học, đồng bộ `SemesterContext`
- `UserMenu`: dropdown Hồ sơ cá nhân / Đổi mật khẩu / Đăng xuất

**SemesterContext.jsx (file mới):**
- `useSemester()` hook expose `{ semester, schoolYear, label, selectSemester }`
- Persist localStorage, `SemesterProvider` bọc ngoài MainLayout

### 2.4 BGHDashboardPage — Nâng cấp toàn diện

| Thành phần | Chi tiết |
|-----------|---------|
| **Hero Banner** | Gradient Navy + ảnh `/hsu-campus-bg.jpg` 10% opacity, chip cảnh báo + ngày cập nhật, tên từ `useAuth()`, học kỳ từ `useSemester()` |
| **Sparkline KPI** | Icon màu riêng, delta badge `+x%`, mini 5-điểm `AreaChart` mỗi card |
| **Area Chart** | Xu hướng chuyên cần 5 tuần, gradient fill, custom tooltip ≥80% |
| **Bar Chart grouped** | Phân bố học lực 5 loại × 3 học kỳ, 5 màu riêng |
| **recharts** | Cài `recharts ^3`, tách `vendor-charts` chunk → page bundle 484KB → **16KB** |

### 2.5 Trang mới

**AuditLogsPage (`/bgh/audit-logs`) — BGH only:**
- Bộ lọc action/username/entity/khoảng ngày
- Bảng collapse/expand xem `previousValue → newValue`
- Xuất Excel, badge màu theo loại action
- Route bảo vệ `ProtectedRoute roles={[BGH]}`

**ProfilePage (`/profile`) — Tất cả 5 vai trò:**
- Xem thông tin (tên, username, role, email, SĐT) ↔ chỉnh sửa
- Gọi `PUT /api/auth/profile` → `updateUser()` → Header cập nhật tên tức thì

**ErrorBoundary (toàn app):**
- Class Component bọc ngoài `<BrowserRouter>` trong `App.jsx`
- UI thân thiện khi component con ném lỗi JS
- Chi tiết lỗi + componentStack chỉ hiện DEV mode

### 2.6 Thông báo Broadcast (Notifications UAT)

**Backend:**
- `PATCH /api/notifications/read-all` — đánh dấu tất cả đã đọc, fallback in-memory
- `POST /api/notifications/broadcast` — BGH gửi theo Khối (`grade_10/11/12`), Vai trò (`GV/GVCN/HS/PH/ALL`), Lớp cụ thể; `recipients[]` luôn có `BGH`
- `NotificationRepository` thêm `memNotifications[]` dùng chung cho tất cả method → đảm bảo thông báo gửi đi có thể đọc lại ngay khi DB offline

**Frontend (NotificationsPage.jsx):**
- Nút "Đánh dấu tất cả đã đọc": optimistic update `unreadCount → 0`, rollback nếu lỗi
- `BroadcastModal` (chỉ BGH): 4 chế độ — Toàn trường / Vai trò / Khối / Lớp cụ thể
- Toast xác nhận, filter bar gọn 1 card

### 2.7 Điểm danh 2 cấp theo tiết học (UAT-06)

**schema.sql:**
```sql
-- Thêm cột mới
period       INT NOT NULL DEFAULT 0,   -- 0=GVCN đầu giờ, 1..10=GVBM theo tiết
subject_name VARCHAR(100),
recorded_by  VARCHAR(100),
late_minutes INT DEFAULT 0,
-- Đổi UNIQUE: 2 cấp không ghi đè nhau
CONSTRAINT uq_attendance_student_date_period
  UNIQUE (student_code, class_name, att_date, period)
```

**Backend:**
- `AttendanceRepository.upsert()`: `ON CONFLICT(student_code, class_name, att_date, period)` — GVCN `period=0` và GVBM `period=2` cùng ngày tồn tại độc lập
- `findByClassDatePeriod()`: query thêm `AND period=$3`
- `getSummaryByClass()`: thêm `AND a.period=0` tránh đếm trùng
- `AttendanceService.saveAttendance()`: tự đặt `lateMinutes=0` khi status ≠ LATE
- `AttendanceController`: `recordedBy = req.user.username` từ JWT (không lấy từ body)

**Frontend (AttendancePage.jsx):**
- Dropdown **Tiết học**: Đầu giờ (GVCN) + Tiết 1–10
- Trường **Môn học** (hiện khi `period > 0`, tự điền từ template TKB)
- `LateMinutesInput`: ô số phút đi trễ chỉ hiện khi trạng thái "Đi trễ"
- Reload attendance riêng theo `(class, date, period)`

### 2.8 Hồ sơ cá nhân & Bảo mật

**Backend:**
- `PUT /api/auth/profile`: validate email/tên/SĐT, cập nhật `full_name/email/phone`, fallback in-memory
- `UserRepository.updateProfile()`: UPDATE set động chỉ cập nhật trường được truyền

**Frontend:**
- `AuthContext.updateUser(patch)`: merge vào state + sync localStorage, không cần re-login
- `ProfilePage.jsx` (`/profile`): avatar gradient theo role, chế độ xem ↔ chỉnh sửa inline

---

## 3. KẾT QUẢ KIỂM THỬ

| Test case | Kết quả |
|-----------|---------|
| `GET /api/students?page=1&limit=2` | ✅ `total=5 totalPages=3 returned=2` |
| `DELETE /api/students/HS005` (BGH) | ✅ `success=True name=Đặng Thị Giang` |
| `POST /api/students/import` (100 dòng) | ✅ `inserted=100 skipped=[]` |
| `POST /api/notifications/broadcast` (GV) | ✅ `recipients=[BGH,GV]` |
| `PATCH /api/notifications/read-all` | ✅ `updatedCount=N unreadCount→0` |
| `POST /api/attendance/save` period=0 + period=2 cùng ngày | ✅ `4 bản ghi độc lập` |
| `GET /api/attendance?period=0` | ✅ `count=2` chỉ tiết GVCN |
| `PUT /api/auth/profile` | ✅ `success=True name/email/phone đúng` |
| `POST /api/schedules` GV trùng + phòng trùng | ✅ `HTTP 409 CONFLICT_409` |
| Vite production build | ✅ `0 errors, built in ~5s` |

---

## 4. DANH SÁCH FILE ĐÃ THAY ĐỔI

### Backend (member3_Backend_DB)
| File | Thay đổi |
|------|---------|
| `src/repositories/StudentRepository.js` | Thêm `findPaginated()`, `bulkCreate()`, `deleteById()`, dual-key lookup |
| `src/repositories/AttendanceRepository.js` | Viết lại hoàn toàn — period, subject_name, recorded_by, late_minutes, fallback đầy đủ |
| `src/repositories/ClassRepository.js` | Đổi sang `querySafe()` + fallback 9 lớp in-memory |
| `src/repositories/NotificationRepository.js` | Thêm `memNotifications[]`, `markAllRead()`, `insertBroadcast()` với fallback |
| `src/repositories/UserRepository.js` | Thêm `updateProfile()` |
| `src/services/StudentService.js` | Thêm `getAllStudentsPaginated()`, `importStudents()`, `deleteStudent()` |
| `src/services/AttendanceService.js` | Thêm period/subjectName/recordedBy/lateMinutes |
| `src/services/NotificationService.js` | Thêm `markAllRead()`, `broadcast()` |
| `src/services/ScheduleService.js` | Thêm conflict detection GV/phòng → `CONFLICT_409` |
| `src/services/GradeBookService.js` | Thêm `getGradeBookPaginated()` |
| `src/controllers/StudentController.js` | Thêm `getStudentsPaginated()`, `importStudents()`, `deleteStudent()` |
| `src/controllers/AttendanceController.js` | Truyền period + recordedBy từ JWT |
| `src/controllers/NotificationController.js` | Thêm `markAllRead()`, `broadcast()` |
| `src/controllers/GradeBookController.js` | Thêm `getGradeBookPaginated()` |
| `src/controllers/AuthController.js` | Thêm `updateProfile()` |
| `src/controllers/ScheduleController.js` | Bắt `CONFLICT_409` → HTTP 409 |
| `server.js` | Đăng ký tất cả route mới |
| `database/schema.sql` | Thêm cột period/subject_name/recorded_by/late_minutes, đổi UNIQUE constraint |

### Frontend (member2_Frontend)
| File | Thay đổi |
|------|---------|
| `src/pages/students/StudentListPage.jsx` | Viết lại — CRUD modal, Excel, server pagination, debounce, Pagination component |
| `src/pages/bgh/BGHDashboardPage.jsx` | Viết lại — Hero Banner, Sparkline KPI, recharts Area/Bar |
| `src/pages/bgh/AuditLogsPage.jsx` | Tạo mới |
| `src/pages/notifications/NotificationsPage.jsx` | Viết lại — read-all, BroadcastModal |
| `src/pages/gv/AttendancePage.jsx` | Viết lại — period selector, LateMinutesInput |
| `src/pages/profile/ProfilePage.jsx` | Tạo mới |
| `src/components/layout/Sidebar.jsx` | Viết lại — Navy HSU, group collapse/expand, sóng SVG |
| `src/components/layout/Header.jsx` | Viết lại — GlobalSearch, BellDropdown, SemesterSelector, UserMenu |
| `src/components/layout/MainLayout.jsx` | Bọc SemesterProvider, PAGE_TITLES đầy đủ |
| `src/components/shared/ErrorBoundary.jsx` | Tạo mới |
| `src/context/AuthContext.jsx` | Thêm `updateUser()` |
| `src/context/SemesterContext.jsx` | Tạo mới |
| `src/api/stubs.js` | Thêm 10+ hàm mới (CRUD, pagination, notifications, profile) |
| `src/utils/exportEngine.js` | Thêm `exportStudentsToExcel()`, `downloadStudentImportTemplate()`, `parseStudentImportFile()` |
| `src/constants/routes.js` | Thêm `BGH_AUDIT_LOGS`, `PROFILE` |
| `src/routes/AppRouter.jsx` | Thêm route AuditLogsPage, ProfilePage |
| `App.jsx` | Bọc ErrorBoundary |
| `package.json` | Thêm `recharts ^3.11.2` |
| `vite.config.js` | Tách `vendor-charts` chunk riêng |
| `.env.local` | Tạo mới — `VITE_API_BASE_URL=http://localhost:8081/api` |

---

## 5. COMMITS TUẦN 16

```
d595ab8  feat(UAT-06): diem danh 2 cap theo tiet hoc (period, subject_name...)
d3627b8  fix(bell): thong nhat nguon unread count, sua logic check da doc
3879666  fix(notifications): them memNotifications[] fallback day du
c7a3a71  feat: notifications read-all + BGH broadcast theo Khoi/Lop/Vai tro
678a9bc  feat: ProfilePage + ErrorBoundary + PUT /api/auth/profile + Header UserMenu
c1a8b48  feat(dashboard-bgh): Hero Banner + Sparkline KPI + Recharts Area/Bar
8c91851  feat: conflict detection TKB (409) + AuditLogsPage cho BGH
f33f606  fix(frontend): sua logic detect GVCN bi nham voi ket qua tim kiem 1 lop
074c963  feat: server-side pagination cho Student list va GradeBook
08c4cc0  fix(backend): StudentRepository ho tro xoa/sua/tim theo student_code lan id so
e7fabaa  fix(backend): ClassRepository fallback in-memory
ec7bed0  feat(backend): bo sung POST /api/students/import chi BGH
9c0d901  feat(backend): bo sung DELETE /api/students/:id chi BGH
4bbe152  fix(import-excel): sua loi parse sai ten cot Excel co dau tieng Viet
```

---

## 6. PHÂN CÔNG TRÁCH NHIỆM

| Thành viên | Vai trò | Công việc Tuần 16 |
|-----------|---------|------------------|
| **Võ Duy Bình** | PM & Lead BA | Điều phối, review code, cập nhật tài liệu, đồng bộ Jira/ClickUp/Trello |
| **Võ Hoàng Sơn** | Dev Frontend | StudentListPage CRUD/Excel/Pagination, BGHDashboardPage recharts, Layout Navy, NotificationsPage, ProfilePage, ErrorBoundary, AttendancePage UAT-06 |
| **Huỳnh Trung Tính** | Dev Backend & DBA | Student CRUD APIs, Pagination, Import batch, schema.sql UAT-06, Conflict detection TKB, Notifications broadcast, Profile API |
| **Trần Quang Vinh** | Logic Security | RBAC review (requireBGH trên Delete/Import/Broadcast), recorded_by từ JWT |
| **Nguyễn Minh Quốc Bảo** | Tester | Kiểm thử acceptance criteria, test period=0 vs period=2 độc lập, test 409 conflict |

---

## 7. TRẠNG THÁI HỆ THỐNG CUỐI TUẦN 16

- **Frontend**: `http://localhost:5173/` ✅ Vite HMR hoạt động
- **Backend**: `http://localhost:8081/api/` ✅ Node.js + in-memory fallback
- **PostgreSQL**: Chưa kết nối (cần cấu hình `.env`) — toàn bộ tính năng hoạt động qua in-memory fallback
- **GitHub (DYBInh2k5)**: ✅ Đã push `main`
- **GitHub (Osutsuki93)**: ✅ Đã push `main`
- **Vite build**: ✅ 0 errors

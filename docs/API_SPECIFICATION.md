# Đặc Tả Kỹ Thuật RESTful API (API Specification Document)

Hệ thống: **Hệ thống Quản lý Trường học (HTQLLH / EduManage Pro)**  
Môn học: **Phát triển dự án phần mềm (SW320DV01)** - Đại học Hoa Sen (HSU)  
Trưởng nhóm & Lead BA: **Võ Duy Bình (Member 1 - PM & BA)**  
Frontend Developer: **Võ Hoàng Sơn (Member 2 - Dev Frontend)**  
Backend Developer & DBA: **Huỳnh Trung Tính (Member 3 - Dev Backend)**  
Core Logic & Security Specialist: **Trần Quang Vinh (Member 4 - Logic Security)**  
QA/QC Testing Lead: **Nguyễn Minh Quốc Bảo (Member 5 - Tester)**  

---

## 1. QUY CHUẨN THIẾT KẾ API (GENERAL CONVENTIONS)

- **Base URL**: `http://localhost:8081/api` *(Production Vercel: `https://htqllh-backend.vercel.app/api`)*
- **Định dạng dữ liệu**: `JSON (application/json)`
- **Mã hóa ký tự**: `UTF-8`
- **Cơ chế xác thực**: `JSON Web Token (JWT)` gửi qua Header: `Authorization: Bearer <token>`
- **Chuẩn mã phản hồi HTTP**:
  - `200 OK`: Thực thi thành công và trả về dữ liệu.
  - `201 Created`: Tạo mới tài nguyên thành công.
  - `400 Bad Request`: Dữ liệu gửi lên không hợp lệ.
  - `401 Unauthorized`: Chưa xác thực hoặc Token hết hạn.
  - `403 Forbidden`: Người dùng không có quyền truy cập vào endpoint này.
  - `404 Not Found`: Không tìm thấy tài nguyên yêu cầu.
  - `409 Conflict`: Xung đột dữ liệu (trùng lịch dạy TKB hoặc `OPTIMISTIC_LOCK_CONFLICT` do `version` cũ).
  - `500 Internal Server Error`: Lỗi xử lý nội bộ phía máy chủ.

---

## 2. PHÂN HỆ XÁC THỰC & PHÂN QUYỀN (AUTHENTICATION & USER APIs)

### 2.1. Đăng nhập hệ thống (User Login)
- **Endpoint**: `POST /api/auth/login`
- **Quyền hạn**: Mọi người dùng (Public)
- **Request Body**:
```json
{
  "username": "admin",
  "password": "admin123"
}
```
- **Response 200 OK**:
```json
{
  "success": true,
  "message": "Đăng nhập thành công!",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "username": "admin",
      "fullName": "Thầy Hiệu Trưởng - Nguyễn Văn An",
      "role": "ROLE_ADMIN",
      "email": "bgh@truonghoc.edu.vn"
    }
  }
}
```

### 2.2. Lấy thông tin người dùng hiện tại (Get Current Profile)
- **Endpoint**: `GET /api/auth/me`
- **Headers**: `Authorization: Bearer <token>`
- **Response 200 OK**:
```json
{
  "success": true,
  "data": {
    "id": 1,
    "username": "admin",
    "role": "ROLE_ADMIN"
  }
}
```

---

## 3. PHÂN HỆ QUẢN LÝ HỌC SINH & LỚP HỌC (STUDENT & CLASS APIs)

### 3.1. Danh sách học sinh toàn trường / theo lớp (Get Student List)
- **Endpoint**: `GET /api/students`
- **Headers**: `Authorization: Bearer <token>`
- **Query Params**: `?classId=10A1&page=1&limit=20`
- **Quyền hạn**: `ROLE_ADMIN`, `ROLE_HOMEROOM_TEACHER`, `ROLE_SUBJECT_TEACHER`
- **Response 200 OK**:
```json
{
  "success": true,
  "total": 40,
  "data": [
    {
      "studentCode": "HS001",
      "fullName": "Nguyễn Thị Ánh",
      "gender": "Nữ",
      "dob": "2010-05-15",
      "className": "10A1",
      "parentPhone": "0901234567",
      "status": "Đang theo học"
    }
  ]
}
```

---

## 4. PHÂN HỆ SỔ ĐIỂM & ĐÁNH GIÁ HỌC LỰC (GRADEBOOK APIs)

### 4.1. Lấy bảng điểm của lớp theo môn học (Get Gradebook by Class & Subject)
- **Endpoint**: `GET /api/gradebook`
- **Headers**: `Authorization: Bearer <token>`
- **Query Params**: `?classId=10A1&subjectCode=TOAN&semester=HK1`
- **Quyền hạn**: `ROLE_ADMIN`, `ROLE_HOMEROOM_TEACHER`, `ROLE_SUBJECT_TEACHER`
- **Response 200 OK**:
```json
{
  "success": true,
  "className": "10A1",
  "subjectName": "Toán Học",
  "semester": "Học kỳ 1",
  "isLocked": false,
  "data": [
    {
      "studentCode": "HS001",
      "fullName": "Nguyễn Thị Ánh",
      "scoreOral": 8.0,
      "score15min": 9.0,
      "score1period": 8.0,
      "scoreMidterm": 8.5,
      "scoreFinal": 9.0,
      "scoreTbm": 8.7,
      "academicRank": "Giỏi"
    }
  ]
}
```

### 4.2. Cập nhật điểm thành phần học sinh (Update Student Grades)
- **Endpoint**: `PUT /api/gradebook/save`
- **Headers**: `Authorization: Bearer <token>`
- **Quyền hạn**: `ROLE_ADMIN`, `ROLE_SUBJECT_TEACHER`
- **Request Body**:
```json
{
  "classId": "10A1",
  "subjectCode": "TOAN",
  "studentCode": "HS001",
  "grades": {
    "scoreOral": 9.0,
    "score15min": 9.5,
    "score1period": 8.5,
    "scoreMidterm": 9.0,
    "scoreFinal": 9.0
  }
}
```
- **Response 200 OK**:
```json
{
  "success": true,
  "message": "Cập nhật điểm thành công và ghi nhận nhật ký kiểm toán!",
  "data": {
    "scoreTbm": 9.0,
    "academicRank": "Xuất sắc"
  }
}
```

### 4.3. Khóa / Mở khóa sổ điểm học kỳ (Lock / Unlock Gradebook)
- **Endpoint**: `POST /api/gradebook/lock`
- **Headers**: `Authorization: Bearer <token>`
- **Quyền hạn**: Chỉ dành riêng cho `ROLE_ADMIN`
- **Request Body**:
```json
{
  "semester": "HK1",
  "year": "2026-2027",
  "isLocked": true
}
```
- **Response 200 OK**:
```json
{
  "success": true,
  "message": "Đã chốt sổ điểm Học kỳ 1 niên khóa 2026-2027 sang trạng thái Đóng băng!"
}
```

---

## 5. PHÂN HỆ ĐIỂM DANH & CHUYÊN CẦN (ATTENDANCE APIs)

### 5.1. Điểm danh theo ngày (Submit Daily Attendance)
- **Endpoint**: `POST /api/attendance`
- **Headers**: `Authorization: Bearer <token>`
- **Quyền hạn**: `ROLE_ADMIN`, `ROLE_HOMEROOM_TEACHER`
- **Request Body**:
```json
{
  "classId": "10A1",
  "date": "2026-10-10",
  "records": [
    { "studentCode": "HS001", "status": "PRESENT", "note": "" },
    { "studentCode": "HS002", "status": "ABSENT_EXCUSED", "note": "Gia đình có việc bận" },
    { "studentCode": "HS003", "status": "ABSENT_UNEXCUSED", "note": "Không phép" }
  ]
}
```
- **Response 200 OK**:
```json
{
  "success": true,
  "message": "Lưu bảng điểm danh lớp 10A1 ngày 2026-10-10 thành công!"
}
```

---

## 6. PHÂN HỆ NHẬT KÝ KIỂM TOÁN HỆ THỐNG (AUDIT LOGGING APIs)

### 6.1. Tra cứu vết sửa đổi dữ liệu (Get Audit Logs)
- **Endpoint**: `GET /api/audit-logs`
- **Headers**: `Authorization: Bearer <token>`
- **Quyền hạn**: Chỉ dành cho BGH (`BGH`)
- `page` bắt đầu từ 1, với 20 bản ghi mỗi trang. API lọc toàn bộ kết quả trước khi phân trang.
- Bộ lọc tùy chọn gồm `action`, `user`, `entity`, `dateFrom` và `dateTo`. Hai tham số ngày dùng định dạng `YYYY-MM-DD`.
- Ví dụ `GET /api/audit-logs?page=1&action=UPDATE_GRADE&user=gv_toan`.
- Phản hồi phân trang trả `count` cho số bản ghi trong trang và `total` cho tổng số bản ghi phù hợp. Khi bỏ `page`, API trả tối đa 100 bản ghi gần nhất với `count`.

Ví dụ phản hồi HTTP 200 khi có tham số `page`
```json
{
  "success": true,
  "count": 1,
  "total": 1,
  "data": [
    {
      "id": 104,
      "timestamp": "2026-10-10T10:15:30.123Z",
      "username": "gv_toan",
      "role": "GV",
      "action": "UPDATE_GRADE",
      "entity": "grade_books",
      "entityId": "HS001_TOAN",
      "previousValue": "8.0",
      "newValue": "9.0",
      "ipAddress": "192.168.1.15"
    }
  ]
}
```

---

## 7. CÁC ENDPOINT MỞ RỘNG ĐÃ BỔ SUNG (SPRINT 5–6 — CẬP NHẬT 05/12/2026)

| Phân hệ | Method & Endpoint | Quyền | Mô tả chức năng |
|---|---|---|---|
| **Auth & Hồ sơ** | `POST /api/auth/change-password`, `PUT /api/auth/profile` | Authenticated | Đổi mật khẩu (tăng `token_version`), cập nhật Email/SĐT/Avatar (`PBI-59`) |
| **Học sinh (Soft Delete & Locking)** | `PUT /api/students/:id`, `DELETE /api/students/:id` | `BGH`, `GVCN` | Xóa mềm (`deleted_at`), kiểm tra `version` chống ghi đè trả `409` (`PBI-36`) |
| **Lớp học & Môn học (CRUD)** | `GET/POST /api/classes`, `PUT/DELETE /api/classes/:id`, `GET/POST /api/subjects`, `PUT/DELETE /api/subjects/:id` | `BGH` (mutation) | Quản trị danh mục Lớp học, Môn học & gán GVCN (`PBI-44`) |
| **Lịch thi** | `GET/POST/PUT/DELETE /api/exams` | `BGH`, `GV` | Quản lý & tra cứu lịch thi thực tế từ PostgreSQL (`PBI-49`) |
| **Rèn luyện (TT22)** | `GET/POST/PUT/DELETE /api/conduct-records` | `BGH`, `GVCN`, `PH` (read) | Nhật ký Khen thưởng / Vi phạm làm căn cứ xếp loại Hạnh kiểm (`PBI-60`) |
| **Thông báo** | `PATCH /api/notifications/read-all`, `POST /api/notifications/broadcast` | Authenticated / `BGH` | Đánh dấu đã đọc tất cả & BGH Broadcast theo Khối/Lớp/Vai trò (`PBI-61`) |
| **Học phí SePay QR** | `POST /api/tuition/:id/checkout`, `GET /api/tuition/payments/:orderCode/status`, `POST /api/tuition/webhook`, `GET /api/tuition/sandbox-scan` | `BGH`, `PH`, `HS` / Webhook | Sinh mã **SePay QR** (`https://qr.sepay.vn/img`), đối soát Webhook SePay/payOS HMAC-SHA256 & Sandbox (`PBI-76`, `PBI-38`) |

## 8. Học kỳ và thống kê dashboard

| Method và endpoint | Quyền | Dữ liệu |
| --- | --- | --- |
| `GET /api/academic-terms` | Đã đăng nhập | Danh mục kỳ học trong `data`, sắp xếp theo ngày bắt đầu mới nhất |
| `GET /api/terms/active` | Đã đăng nhập | Kỳ hiện hành trong `data` hoặc HTTP 404 khi chưa có kỳ hiện hành |
| `POST /api/academic-terms`, `PUT /api/academic-terms/:id` | BGH | Tạo hoặc chỉnh sửa theo `schoolYear`, `semester`, `label`, `startDate` và `endDate` |
| `PUT /api/academic-terms/:id/activate` | BGH | Kích hoạt kỳ đã chọn và đóng kỳ hiện hành trước đó trong cùng giao dịch |
| `GET /api/dashboard/analytics` | BGH, GVCN, GVBM | Nhận cặp tham số `schoolYear` và `semester` hoặc dùng kỳ hiện hành. Trả xu hướng chuyên cần, thông báo và hoạt động gần đây theo quyền truy cập |

Tỉ lệ chuyên cần `rate` là số phần trăm từ 0 đến 100 hoặc `null` cho tuần chưa ghi nhận. `feeCollectionTrend` có dữ liệu học phí theo tháng cho BGH và là danh sách rỗng cho giáo viên.

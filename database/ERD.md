# Sơ Đồ Thực Thể Mối Quan Hệ (Entity Relationship Diagram - ERD)
## Hệ Thống Quản Lý Trường Học (HTQLLH / School Management System - SMS)

Tài liệu này tổng hợp Sơ đồ Quan hệ Thực thể (ERD) và Từ điển Dữ liệu (Data Dictionary) cho hệ thống HTQLLH, phục vụ việc lưu trữ trên cơ sở dữ liệu quan hệ PostgreSQL chuẩn ACID (Neon Postgres).

> [!NOTE]
> Hệ thống hiện bao gồm 2 phiên bản kiến trúc cơ sở dữ liệu:
> 1. **Schema v1 (Production Hiện Hữu)**: 11 bảng cốt lõi (khóa `SERIAL` integer), đang vận hành song hành cùng hệ thống backend và bộ kiểm thử tự động.
> 2. **Schema v2 (Đề Xuất Nâng Cấp Enterprise - Member 4)**: 26 bảng chuẩn hóa 3NF (khóa `UUIDv7`), ràng buộc toàn vẹn nghiêm ngặt, State Machine sổ điểm, Append-only Audit Logs và 8 Views nghiệp vụ Thông tư 22 & BOLA.
> 
> Tệp thiết kế Draw.io trực quan của Member 4: [`HTQLLH_ERD.drawio`](./HTQLLH_ERD.drawio) (có thể mở trực tiếp bằng extension *Draw.io Integration* trên VS Code hoặc tại [app.diagrams.net](https://app.diagrams.net)).

---

## 1. SƠ ĐỒ ERD SCHEMA V2 — ENTERPRISE (26 BẢNG CHUẨN HÓA 3NF)

### 1.1. Sơ đồ Quan hệ Tổng thể Mermaid

```mermaid
erDiagram
    %% Tầng Định danh & Phân quyền
    USERS ||--o{ USER_ROLES : "sở hữu roles (1:N)"
    USERS ||--o| TEACHERS : "hồ sơ giáo viên (1:1)"
    USERS ||--o| STUDENTS : "tài khoản học sinh (1:1)"
    USERS ||--o| GUARDIANS : "tài khoản phụ huynh (1:1)"

    %% Quan hệ Học sinh - Phụ huynh (M:N)
    STUDENTS ||--o{ STUDENT_GUARDIANS : "được giám hộ"
    GUARDIANS ||--o{ STUDENT_GUARDIANS : "giám hộ học sinh"

    %% Tầng Niên giám & Đào tạo
    SCHOOL_YEARS ||--o{ SEMESTERS : "gồm các học kỳ (1:2)"
    SCHOOL_YEARS ||--o{ CLASSES : "tổ chức lớp học"
    SUBJECTS ||--o{ GRADE_SUBJECTS : "phân bổ khối"
    SUBJECTS ||--o{ TEACHERS : "chuyên môn"

    %% Tầng Lớp học & Phân công
    CLASSES ||--o{ HOMEROOM_ASSIGNMENTS : "GVCN phụ trách"
    TEACHERS ||--o{ HOMEROOM_ASSIGNMENTS : "làm chủ nhiệm"
    CLASSES ||--o{ ENROLLMENTS : "danh sách học sinh"
    STUDENTS ||--o{ ENROLLMENTS : "nhập học theo năm"
    CLASSES ||--o{ TEACHING_ASSIGNMENTS : "lớp giảng dạy"
    TEACHERS ||--o{ TEACHING_ASSIGNMENTS : "giáo viên bộ môn"
    SUBJECTS ||--o{ TEACHING_ASSIGNMENTS : "môn giảng dạy"
    SEMESTERS ||--o{ TEACHING_ASSIGNMENTS : "học kỳ dạy"

    %% Tầng Sổ điểm & Đánh giá (1NF)
    CLASSES ||--o{ GRADEBOOKS : "sổ điểm của lớp"
    SUBJECTS ||--o{ GRADEBOOKS : "sổ điểm môn học"
    SEMESTERS ||--o{ GRADEBOOKS : "sổ điểm học kỳ"
    GRADEBOOKS ||--o{ SCORE_ENTRIES : "các đầu điểm chi tiết"
    ENROLLMENTS ||--o{ SCORE_ENTRIES : "điểm của học sinh"
    ASSESSMENT_COMPONENTS ||--o{ SCORE_ENTRIES : "thành phần TX-GK-CK"
    GRADEBOOKS ||--o{ SUBJECT_TERM_RESULTS : "ảnh chụp khi khóa sổ"
    ENROLLMENTS ||--o{ SUBJECT_TERM_RESULTS : "kết quả môn của HS"
    ENROLLMENTS ||--o{ STUDENT_TERM_RESULTS : "học lực hạnh kiểm HK/CN"

    %% Tầng Chuyên cần
    STUDENTS ||--o{ LEAVE_REQUESTS : "học sinh xin nghỉ"
    USERS ||--o{ LEAVE_REQUESTS : "phụ huynh nộp / GV duyệt"
    ENROLLMENTS ||--o{ ATTENDANCE_RECORDS : "điểm danh theo buổi"
    LEAVE_REQUESTS ||--o| ATTENDANCE_RECORDS : "gắn đơn phép hợp lệ"

    %% Tầng Học phí
    STUDENTS ||--o{ TUITION_INVOICES : "hóa đơn học phí"
    SEMESTERS ||--o{ TUITION_INVOICES : "học kỳ thu phí"
    TUITION_INVOICES ||--o{ TUITION_PAYMENTS : "các lần thanh toán"

    %% Tầng Cảnh báo & Kiểm toán
    STUDENTS ||--o| SYSTEM_ALERTS : "cảnh báo liên quan HS"
    SYSTEM_ALERTS ||--o{ ALERT_RECIPIENTS : "gửi tới người nhận"
    USERS ||--o{ ALERT_RECIPIENTS : "người dùng nhận cảnh báo"
    USERS ||--o{ AUDIT_LOGS : "người thực hiện / mạo danh"
```

---

## 2. BẢNG SO SÁNH TIẾN HÓA KIẾN TRÚC: SCHEMA V1 VS SCHEMA V2

| Tiêu chí so sánh | Schema v1 (Production Hiện Hữu) | Schema v2 (Đề Xuất Nâng Cấp - Member 4) |
| :--- | :--- | :--- |
| **Quy mô thực thể** | 11 bảng cơ sở | **26 bảng chuẩn hóa 3NF** |
| **Kiểu Khóa chính (PK)** | `SERIAL` (Integer 1, 2, 3...) dễ đoán, khó scale phân tán | **`UUIDv7`** (sắp xếp tự nhiên theo thời gian ms, chống đoán ID, bảo mật cao) |
| **Phân quyền vai trò** | 1 cột text `users.role` cố định, GVCN là 1 role | **Bảng `user_roles` (M:N)**, GVCN được suy ra động từ bảng `homeroom_assignments` |
| **Quan hệ Gia đình** | 1 HS chỉ lưu `parent_name`, `parent_phone` phẳng trong `students` | **`guardians` & `student_guardians` (M:N)**, 1 phụ huynh quản lý nhiều con, nhiều phụ huynh giám hộ 1 con |
| **Cấu trúc Sổ điểm** | Các cột điểm phẳng `score_oral`, `score_15m`, `score_1hour`, `score_mid_term`... (chưa chuẩn 1NF) | **Chuẩn hóa 1NF**: bảng `gradebooks` + `score_entries` (mỗi đầu điểm 1 dòng có `sequence_no`, hệ số theo `assessment_components`) |
| **Vòng đời Sổ điểm** | Cập nhật trực tiếp, lưu cờ `status` | **State Machine có trigger bảo vệ**: `DRAFT` $\to$ `SUBMITTED` $\to$ `APPROVED` $\to$ `LOCKED` (có cơ chế mở khóa kèm lý do) |
| **Học bạ chính thức** | Tính động mỗi lần truy vấn | **`subject_term_results` snapshot bất biến** được chụp tự động ngay khi Ban Giám Hiệu duyệt `LOCKED` sổ điểm |
| **Công thức Thông tư 22** | Tính toán tại tầng ứng dụng | **Đưa vào Database Views**: `v_subject_semester_averages` và `v_subject_year_averages` (làm tròn 1 chữ số thập phân) |
| **Chuyên cần & Đơn nghỉ** | Ghi nhận phẳng theo tiết | Tích hợp liên kết `leave_requests` $\to$ `attendance_records` (phân loại vắng có phép / không phép chặt chẽ) |
| **Học phí & VietQR** | Bảng phẳng `tuitions` | Tách `tuition_invoices` (hóa đơn học kỳ) và `tuition_payments` (lịch sử thanh toán từng đợt), tính công nợ qua view `v_tuition_balances` |
| **Bảo mật & Kiểm toán** | Ghi log ứng dụng | **Trigger bảo vệ `audit_logs` Append-Only**: nghiêm cấm `UPDATE`, `DELETE`, `TRUNCATE` ở cấp cơ sở dữ liệu |
| **Phân quyền BOLA** | Kiểm tra logic code | **View `v_user_accessible_students`**: kiểm soát quyền truy cập dữ liệu học sinh của PH và HS ngay tại tầng DB |

---

## 3. TỪ ĐIỂN DỮ LIỆU SCHEMA V2 (26 THỰC THỂ NÂNG CẤP)

### 3.1. Phân Hệ Người Dùng & Phân Quyền (Identity & RBAC)
1. **`users`**: Tài khoản người dùng (id kiểu `uuidv7`, `username`, `password_hash` bcrypt, `status` ACTIVE/LOCKED/DISABLED).
2. **`user_roles`**: Quan hệ M:N giữa người dùng và vai trò (`ADMIN`, `BGH`, `GV`, `HS`, `PH`).
3. **`teachers`**: Hồ sơ cán bộ giáo viên (`staff_code`, liên kết 1-1 với `users`, chuyên môn môn học).
4. **`students`**: Hồ sơ học sinh (`student_code` bất biến, mã định danh cá nhân `national_id` 12 số, ngày sinh, giới tính).
5. **`guardians`**: Hồ sơ phụ huynh / người giám hộ (`phone`, `email`, liên kết tài khoản).
6. **`student_guardians`**: Quan hệ M:N giữa học sinh và phụ huynh (`relationship`: CHA/ME/NGUOI_GIAM_HO, cờ `is_primary_contact`, `can_view_records`).

### 3.2. Phân Hệ Niên Giám & Tổ Chức Đào Tạo (Academic Structure)
7. **`school_years`**: Năm học (mã định dạng `2025-2026`, ngày bắt đầu/kết thúc, trạng thái PLANNING/ACTIVE/CLOSED).
8. **`semesters`**: Học kỳ (`HK1`, `HK2`) gắn với năm học.
9. **`subjects`**: Danh mục môn học (`evaluation_mode`: SCORE / COMMENT theo Thông tư 22, số tín chỉ).
10. **`assessment_components`**: Thành phần đánh giá chuẩn (`TX` hệ số 1, `GK` hệ số 2, `CK` hệ số 3).
11. **`grade_subjects`**: Khung phân bổ số tiết môn học theo khối lớp (xác định số lượng đầu điểm TX bắt buộc).

### 3.3. Phân Hệ Lớp Học & Phân Công Giảng Dạy (Classes & Assignments)
12. **`classes`**: Lớp học theo năm học (`grade_level` khối 10-12, tên lớp, phòng học).
13. **`homeroom_assignments`**: Phân công Giáo viên chủ nhiệm theo năm học (đảm bảo 1 lớp chỉ có 1 GVCN tại 1 thời điểm).
14. **`enrollments`**: Quản lý học sinh học tại lớp trong năm học (trạng thái ACTIVE/TRANSFERRED/COMPLETED).
15. **`teaching_assignments`**: Phân công giảng dạy theo giáo viên bộ môn, lớp, môn học và học kỳ.

### 3.4. Phân Hệ Sổ Điểm Điện Tử & Đánh Giá (Gradebook & Assessment)
16. **`gradebooks`**: Sổ điểm theo lớp, môn, học kỳ với máy trạng thái nghiêm ngặt (`DRAFT` $\to$ `SUBMITTED` $\to$ `APPROVED` $\to$ `LOCKED`).
17. **`score_entries`**: Dòng điểm chi tiết chuẩn 1NF (mã thành phần TX/GK/CK, thứ tự `sequence_no`, điểm số 0.0–10.0 hoặc ĐẠT/CHƯA ĐẠT).
18. **`subject_term_results`**: Ảnh chụp kết quả tổng kết môn học kỳ khi khóa sổ (học bạ chính thức).
19. **`student_term_results`**: Kết quả tổng hợp học lực, hạnh kiểm/rèn luyện cả học kỳ hoặc cả năm của học sinh.

### 3.5. Phân Hệ Điểm Danh & Chuyên Cần (Attendance & Leave)
20. **`leave_requests`**: Đơn xin nghỉ phép trực tuyến của phụ huynh/học sinh (kèm tệp đính kèm, lý do, quy trình duyệt của GVCN).
21. **`attendance_records`**: Bản ghi điểm danh chuyên cần theo học sinh/ngày/buổi (`SANG`/`CHIEU`), liên kết khóa ngoại với đơn xin nghỉ hợp lệ.

### 3.6. Phân Hệ Quản Lý Học Phí (Tuition & Finance)
22. **`tuition_invoices`**: Hóa đơn thu học phí học kỳ cho từng học sinh (`amount_due`, hạn nộp).
23. **`tuition_payments`**: Nhật ký các đợt đóng học phí (tiền mặt, chuyển khoản VietQR, thẻ, mã biên lai).

### 3.7. Phân Hệ Cảnh Báo & Kiểm Toán Bất Biến (Alerts & Audit Logs)
24. **`system_alerts`**: Cảnh báo học tập yếu kém, cảnh báo vắng $\ge 20\%$ do hệ thống tự động sinh.
25. **`alert_recipients`**: Trạng thái tiếp nhận cảnh báo theo người nhận (`OPEN` $\to$ `ACKNOWLEDGED` $\to$ `DISMISSED`).
26. **`audit_logs`**: Nhật ký kiểm toán toàn vẹn cấp cơ sở dữ liệu (append-only, lưu vết người sửa điểm, lý do $\ge 20$ ký tự khi sửa điểm sau duyệt).

---

## 4. HỆ THỐNG 8 DATABASE VIEWS NGHIỆP VỤ THÔNG MINH

1. **`v_active_users`**: Danh sách người dùng đang hoạt động (loại trừ `password_hash`).
2. **`v_active_students`**: Danh sách học sinh chưa bị xóa mềm.
3. **`v_active_classes`**: Danh sách lớp học đang mở.
4. **`v_user_active_roles`**: Quyền hạn đang hiệu lực của từng tài khoản.
5. **`v_user_accessible_students`**: Cơ chế bảo vệ BOLA (Broken Object Level Authorization), xác định học sinh mà tài khoản PH/HS được quyền xem.
6. **`v_current_homerooms`**: Danh sách Giáo viên chủ nhiệm đương nhiệm của các lớp trong năm học.
7. **`v_student_current_class`**: Lớp học hiện tại của học sinh trong năm học đang `ACTIVE`.
8. **`v_subject_semester_averages` & `v_subject_year_averages`**: Tự động tính điểm trung bình môn học kỳ (ĐTBmhk) và cả năm (ĐTBmcn) theo công thức chuẩn Thông tư 22:
   $$\text{ĐTBmhk} = \frac{\sum \text{TX} + 2 \times \text{GK} + 3 \times \text{CK}}{\text{Số cột TX} + 5}$$
   $$\text{ĐTBmcn} = \frac{\text{ĐTBmhkI} + 2 \times \text{ĐTBmhkII}}{3}$$
9. **`v_tuition_balances`**: Tự động tính tổng tiền đã thanh toán, dư nợ còn lại và trạng thái (`PAID`, `PARTIAL`, `UNPAID`) từ các khoản thanh toán thực tế.

---

## 5. Đối chiếu lược đồ vận hành `public` ngày 13/12/2026

| Thành phần | Trạng thái đối chiếu |
| --- | --- |
| `public.academic_terms` | Có trên PostgreSQL local với 6 kỳ mẫu. HK1 2026–2027 là kỳ hiện hành. |
| `uq_academic_terms_current` | Chỉ mục duy nhất có điều kiện trên `is_current` đã có trên local, bảo đảm tối đa một kỳ hiện hành. |
| Chuẩn hóa thứ của lịch mẫu | Có trong `schema.sql`. Chỉ xử lý nhóm đủ 25 tiết khớp mẫu cũ và không có tiết ở ô đích thứ Hai. Lần rà soát này chỉ truy vấn lịch. |
| `notify_unexcused_attendance()` và `trg_attendance_notify_unexcused` | Có trong `schema.sql`. Chưa hiện diện trên PostgreSQL local tại thời điểm đối chiếu. |
| Nhật ký kiểm toán | Phân trang và lọc dùng bảng `public.audit_logs` hiện có. |

## 6. ĐƯỜNG DẪN TÀI NGUYÊN & MÃ NGUỒN CSDL

- Lược đồ PostgreSQL hợp nhất cho `public` và `v2_enterprise`. [database/schema.sql](./schema.sql)
- Sơ đồ thiết kế Draw.io. [database/HTQLLH_ERD.drawio](./HTQLLH_ERD.drawio)
- **Tài liệu phân tích dữ liệu Member 4**: [`members/member4_Logic_Security/docs/08-du-lieu.md`](../members/member4_Logic_Security/docs/08-du-lieu.md)

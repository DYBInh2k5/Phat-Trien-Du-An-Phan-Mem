# 8. Dữ liệu

[← Nghiệp vụ sổ điểm](07-nghiep-vu-so-diem.md) · [Mục lục](README.md) · [Tiếp: Vận hành và kiểm thử →](09-van-hanh-kiem-thu.md)

`db/schema.sql` là **file chung của nhóm**, được mount nguyên bản vào Postgres (docker) và **không được sửa**.
Phần này mô tả các bảng, quan hệ thật trong DB, và các quan hệ "logic" mà code tự duy trì.

## 8.1. Sơ đồ ER

Nét liền = khóa ngoại thật trong schema. Nét đứt = liên kết **theo quy ước** do code duy trì (không có khóa ngoại).

```mermaid
erDiagram
    SCHOOL_CLASSES ||--o{ STUDENTS : "class_name (FK)"
    STUDENTS ||--o{ GRADE_BOOKS : "student_id (FK)"
    STUDENTS ||--o{ ATTENDANCES : "student_id (FK)"
    STUDENTS ||--o{ LEAVE_REQUESTS : "student_id (FK)"
    SUBJECTS ||..o{ GRADE_BOOKS : "subject_name = name (quy ước)"
    USERS ||..o| STUDENTS : "STUDENT: username = student_code"
    USERS ||..o| STUDENTS : "PARENT: username = student_code + '-PH'"
    USERS ||..o{ SCHOOL_CLASSES : "TEACHER: full_name = gvcn_name"

    USERS {
        int id PK
        varchar username UK
        varchar password "hash bcrypt"
        varchar full_name
        varchar role "ADMIN|TEACHER|STUDENT|PARENT"
        timestamp created_at
    }
    SCHOOL_CLASSES {
        int id PK
        varchar class_name UK
        int grade_level
        varchar gvcn_name "họ tên GVCN"
    }
    STUDENTS {
        int id PK
        varchar student_code UK
        varchar full_name
        varchar dob
        varchar class_name FK
        varchar parent_name
        varchar parent_phone
        numeric gpa "kỳ hiện hành"
        varchar academic_rank "kỳ hiện hành"
        varchar status "ACTIVE|..."
    }
    SUBJECTS {
        int id PK
        varchar code UK "MATH, LIT..."
        varchar name
        int credits
    }
    GRADE_BOOKS {
        int id PK
        int student_id FK
        varchar student_code
        varchar class_name
        varchar subject_name
        varchar semester "HK1|HK2"
        varchar school_year "2025-2026"
        numeric score_oral
        numeric score_15m
        numeric score_1hour
        numeric score_mid_term
        numeric score_final_term
        numeric average_score "server tính"
        varchar grade_letter "server tính"
        varchar status "APPROVED|LOCKED|DELETED"
    }
    ATTENDANCES {
        int id PK
        int student_id FK
        varchar att_date
        varchar status
    }
    LEAVE_REQUESTS {
        int id PK
        int student_id FK
    }
    TUITIONS {
        int id PK
        varchar student_code
    }
```

## 8.2. Module này đọc/ghi bảng nào

| Bảng                         | Đọc | Ghi | Ghi gì                                                         |
| ---------------------------- | :-: | :-: | -------------------------------------------------------------- |
| `users`                      |  ✔  |  ✔  | Tạo tài khoản, đổi/reset mật khẩu                              |
| `grade_books`                |  ✔  |  ✔  | Điểm, TBM, xếp loại môn, `status`                              |
| `students`                   |  ✔  |  ✔  | `gpa`, `academic_rank` (kỳ hiện hành); `class_name` (phân lớp) |
| `school_classes`             |  ✔  |  ✔  | `gvcn_name` (phân GVCN)                                        |
| `subjects`                   |  ✔  |     |                                                                |
| `attendances`                |  ✔  |     | Đếm theo trạng thái để gợi ý hạnh kiểm                         |
| `leave_requests`, `tuitions` |     |     | Thuộc module khác                                              |

> Ghi vào `students.class_name` và `school_classes.gvcn_name` là phần **phân lớp / phân GVCN** do Admin thực hiện.
> Hai bảng này thuộc phạm vi của thành viên khác → cần thống nhất với nhóm để không làm trùng chức năng.

## 8.3. Những gì phải làm khác vì không đổi schema

| Nhu cầu                       | Cách làm hiện tại                                                | Giới hạn                                                  |
| ----------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------- |
| Liên kết tài khoản ↔ học sinh | Quy ước username (`HS001`, `HS001-PH`), server tự suy ra khi cấp | Đổi mã học sinh thì phải đổi username tương ứng           |
| Liên kết giáo viên ↔ lớp      | So khớp họ tên với `gvcn_name` (chuẩn hóa)                       | Trùng họ tên → API phân GVCN từ chối; nên có `teacher_id` |
| Khóa sổ                       | `grade_books.status` `APPROVED ↔ LOCKED` theo (lớp, kỳ, năm)     | Không lưu "ai khóa, lúc nào" trong DB (chỉ có audit log)  |
| Xóa mềm điểm                  | `status = 'DELETED'`, truy vấn đọc loại trừ                      | Không có `deleted_by`, `deleted_at`                       |
| Chống trùng điểm              | Advisory lock + kiểm tra trước khi ghi                           | Không có UNIQUE index ở tầng DB                           |
| Điểm "chưa nhập"              | Lưu `NULL` (cột cho phép NULL), khác `0`                         | Dòng cũ dùng `DEFAULT 0.0` vẫn là 0                       |
| Phiên đăng nhập / thu hồi     | JWT + danh sách thu hồi trong RAM                                | Mất khi restart, không chia sẻ nhiều instance             |
| Audit                         | Log có cấu trúc                                                  | Chưa truy vấn qua API                                     |
| GPA nhiều kỳ                  | Tính động từ `grade_books` mỗi lần xem tổng kết                  | Cột `students.gpa` chỉ phản ánh kỳ hiện hành              |
| Ngày tháng                    | Cột `VARCHAR` dạng `YYYY-MM-DD`, so sánh chuỗi đúng thứ tự       | Không có kiểu `DATE` thật                                 |

## 8.4. Đề xuất nâng cấp Schema v2 Enterprise (Chuẩn hóa 3NF, Khóa UUIDv7 & 26 Bảng)

Đề xuất chính thức được Member 4 hoàn thiện vào ngày 30/11/2026:
- Tệp định nghĩa schema: [`db/schema.v2.sql`](../db/schema.v2.sql) (đã đồng bộ tại [`database/schema.v2.sql`](../../../database/schema.v2.sql)).
- Sơ đồ trực quan 26 bảng: [`HTQLLH_ERD.drawio`](./HTQLLH_ERD.drawio).
- Tài liệu ERD tổng hợp: [`database/ERD.md`](../../../database/ERD.md).

### Kiến Trúc 7 Phân Hệ Dữ Liệu Schema v2:
1. **Định danh & Phân quyền**: `users` (UUIDv7, bcrypt), `user_roles` (M:N tài khoản ↔ vai trò: ADMIN, BGH, GV, HS, PH).
2. **Hồ sơ đối tượng**: `teachers` (1-1 với users), `students` (`student_code` bất biến, `national_id` 12 số), `guardians` (phụ huynh), `student_guardians` (M:N 1 PH nhiều con, quan hệ cha/mẹ/người giám hộ).
3. **Niên giám & Tổ chức**: `school_years` (`2025-2026`), `semesters` (`HK1`, `HK2`), `subjects` (đánh giá SCORE/COMMENT theo Thông tư 22), `assessment_components` (TX hệ số 1, GK 2, CK 3), `grade_subjects` (phân bổ số tiết).
4. **Lớp học & Phân công**: `classes` (khối 10-12), `homeroom_assignments` (GVCN đương nhiệm), `enrollments` (HS theo năm học), `teaching_assignments` (phân công GV bộ môn theo lớp/kỳ).
5. **Sổ điểm & Đánh giá 1NF**: `gradebooks` (State Machine: `DRAFT` $\to$ `SUBMITTED` $\to$ `APPROVED` $\to$ `LOCKED`), `score_entries` (mỗi đầu điểm 1 dòng có `sequence_no`), `subject_term_results` (snapshot bất biến khi khóa sổ), `student_term_results` (học lực, hạnh kiểm HK/CN).
6. **Chuyên cần & Đơn nghỉ**: `leave_requests` (đơn phép trực tuyến), `attendance_records` (điểm danh theo buổi Sáng/Chiều, liên kết đơn nghỉ).
7. **Học phí, Cảnh báo & An ninh**: `tuition_invoices` & `tuition_payments` (tách hóa đơn và nhật ký đóng tiền), `system_alerts` & `alert_recipients` (cảnh báo học tập/nghỉ học), `audit_logs` (Append-Only Trigger chặn UPDATE/DELETE/TRUNCATE).

### Hệ Thống 8 Database Views Nghiệp Vụ:
- `v_active_users`, `v_active_students`, `v_active_classes`: Lọc bản ghi chưa xóa mềm.
- `v_user_active_roles`: Quyền hạn đang hiệu lực.
- `v_user_accessible_students`: Cơ chế BOLA bảo vệ dữ liệu học sinh của phụ huynh và học sinh.
- `v_current_homerooms`: Tra cứu GVCN lớp tức thì.
- `v_student_current_class`: Lớp học hiện tại của học sinh theo năm học active.
- `v_subject_semester_averages` & `v_subject_year_averages`: Tự động tính ĐTBmhk và ĐTBmcn theo chuẩn Thông tư 22 bằng SQL View.
- `v_tuition_balances`: Tự động tính dư nợ, tổng tiền đóng và trạng thái thanh toán (PAID, PARTIAL, UNPAID).

## 8.5. Ánh xạ tên: DB ⇄ code ⇄ API

| DB (snake_case)    | Domain        | API / DTO (camelCase)    |
| ------------------ | ------------- | ------------------------ |
| `score_oral`       | `oral`        | `scoreOral`              |
| `score_15m`        | `quarterHour` | `score15m`               |
| `score_1hour`      | `oneHour`     | `score1Hour`             |
| `score_mid_term`   | `midTerm`     | `scoreMidTerm`           |
| `score_final_term` | `finalTerm`   | `scoreFinalTerm`         |
| `average_score`    | –             | `averageScore`           |
| `grade_letter`     | –             | `gradeLetter`            |
| `full_name`        | –             | `fullName`               |
| `password`         | –             | **không bao giờ trả ra** |

Một nguồn sự thật cho bảng trên: `src/modules/grades/grade.mapper.js` (`SCORE_FIELDS`). Repository là nơi duy nhất
chuyển `snake_case` sang `camelCase`; kiểu `NUMERIC` (Postgres trả về chuỗi) được đổi sang `Number` ở mapper.

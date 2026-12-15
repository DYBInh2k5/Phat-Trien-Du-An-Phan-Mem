# 4. Cơ sở dữ liệu

> Mục tiêu chương: đọc được sơ đồ quan hệ, hiểu các quy ước chung của mọi bảng, và biết những quy tắc nào được DB tự
> bảo vệ (dù code có bug).

## 4.1. Quy ước chung

| Quy ước                                  | Ví dụ                                                                       | Lý do                                                                           |
| ---------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Khóa chính `id uuid DEFAULT uuidv7()`    | `01a24b4a-e244-7309-...`                                                    | Không đoán được như số tự tăng; v7 có thứ tự theo thời gian nên index vẫn nhanh |
| `created_at`, `updated_at`               | trigger `set_updated_at` tự cập nhật                                        | Biết bản ghi đổi lúc nào                                                        |
| **Xóa mềm** `deleted_at`                 | `DELETE /classes/{id}` chỉ đặt `deleted_at = now()`                         | Giữ lịch sử, không vỡ khóa ngoại                                                |
| Unique "chỉ tính bản ghi còn sống"       | `UNIQUE (lower(username)) WHERE deleted_at IS NULL`                         | Xóa rồi tạo lại cùng tên được                                                   |
| Tên ràng buộc có tiền tố                 | `pk_`, `fk_`, `ck_`, `uq_`, `ix_`                                           | Lỗi trả về biết ngay ràng buộc nào                                              |
| snake_case trong DB, camelCase trong API | `full_name` → `fullName`                                                    | Repository đổi tên                                                              |
| Chuẩn hóa 3NF                            | Lớp hiện tại của HS suy ra từ `enrollments`, không lưu thẳng vào `students` | Không có 2 nơi lưu cùng một sự thật                                             |

## 4.2. Sơ đồ: tài khoản và con người

```mermaid
erDiagram
    users ||--o{ user_roles : "có các role"
    users ||--o| students : "tài khoản HS"
    users ||--o| teachers : "tài khoản GV"
    users ||--o| guardians : "tài khoản PH"
    users ||--o{ user_identities : "liên kết Google"
    users ||--o{ notifications : "nhận"
    students ||--o{ student_guardians : ""
    guardians ||--o{ student_guardians : ""

    users {
        uuid id PK
        text username UK
        text password_hash "bcrypt"
        boolean has_password "false = chỉ đăng nhập Google"
        text full_name
        text email UK
        text status "ACTIVE LOCKED DISABLED"
        timestamptz deleted_at
    }
    user_roles {
        uuid user_id FK
        text role "ADMIN BGH GV HS PH"
    }
    user_identities {
        uuid user_id FK
        text provider "GOOGLE"
        text subject "sub của Google"
        text email
    }
    students {
        uuid id PK
        text student_code UK
        uuid user_id FK "có thể null"
        text full_name
        date date_of_birth
        text status "ACTIVE TRANSFERRED GRADUATED ..."
    }
    guardians {
        uuid id PK
        uuid user_id FK
        text full_name
        text phone
    }
    student_guardians {
        uuid student_id FK
        uuid guardian_id FK
        text relationship "CHA ME NGUOI_GIAM_HO KHAC"
        boolean is_primary_contact
        boolean can_view_records
    }
    teachers {
        uuid id PK
        uuid user_id FK
        text staff_code UK
        uuid specialization_subject_id FK
    }
```

Tách `users` (đăng nhập) khỏi `students`/`teachers`/`guardians` (hồ sơ): một học sinh có hồ sơ từ khi nhập học dù chưa
có tài khoản; tài khoản tạo từ Google chưa gắn hồ sơ học sinh nào. Trigger `trg_students_user_role` chặn gắn hồ sơ HS
vào tài khoản không có role HS (tương tự cho GV, PH).

## 4.3. Sơ đồ: năm học, lớp, điểm

```mermaid
erDiagram
    school_years ||--|{ semesters : "HK1, HK2"
    school_years ||--o{ classes : ""
    classes ||--o{ enrollments : "xếp lớp"
    students ||--o{ enrollments : ""
    classes ||--o{ homeroom_assignments : "GVCN"
    teachers ||--o{ homeroom_assignments : ""
    teachers ||--o{ teaching_assignments : "dạy"
    classes ||--o{ teaching_assignments : ""
    subjects ||--o{ teaching_assignments : ""
    semesters ||--o{ teaching_assignments : ""
    classes ||--o{ gradebooks : ""
    subjects ||--o{ gradebooks : ""
    semesters ||--o{ gradebooks : ""
    gradebooks ||--o{ score_entries : "đầu điểm"
    enrollments ||--o{ score_entries : ""
    gradebooks ||--o{ subject_term_results : "chụp khi khóa"
    enrollments ||--o{ conduct_records : "nhật ký rèn luyện"
    score_entries ||--o{ grade_review_requests : "phúc khảo"

    school_years {
        uuid id PK
        text code "2025-2026"
        text status "PLANNING ACTIVE CLOSED"
    }
    semesters {
        uuid id PK
        uuid school_year_id FK
        smallint term_no "1 hoặc 2"
        text code "HK1 HK2 (tự sinh)"
    }
    classes {
        uuid id PK
        uuid school_year_id FK
        smallint grade_level "10 11 12"
        text name "10A1"
    }
    enrollments {
        uuid id PK
        uuid student_id FK
        uuid class_id FK
        text status "ACTIVE TRANSFERRED ..."
    }
    teaching_assignments {
        uuid teacher_id FK
        uuid class_id FK
        uuid subject_id FK
        uuid semester_id FK
    }
    gradebooks {
        uuid id PK
        uuid class_id FK
        uuid subject_id FK
        uuid semester_id FK
        text status "DRAFT SUBMITTED APPROVED LOCKED"
    }
    score_entries {
        uuid gradebook_id FK
        uuid enrollment_id FK
        text component_code "TX GK CK"
        smallint sequence_no
        numeric score "0.0 - 10.0"
        text comment_result "DAT CHUA_DAT"
    }
    subjects {
        uuid id PK
        text code UK
        text evaluation_mode "SCORE hoặc COMMENT"
    }
    conduct_records {
        uuid id PK
        uuid enrollment_id FK
        uuid semester_id FK
        date record_date
        text kind "KHEN_THUONG VI_PHAM NHAN_XET"
        uuid recorded_by FK
    }
    grade_review_requests {
        uuid id PK
        uuid score_entry_id FK
        uuid submitted_by FK
        numeric original_score
        numeric new_score "chỉ khi APPROVED"
        text status "PENDING APPROVED REJECTED CANCELLED"
    }
```

Điểm gắn với `enrollment_id` (học sinh **trong** một lớp **trong** một năm), không gắn thẳng với `student_id`: học sinh
chuyển lớp giữa năm thì điểm ở lớp cũ vẫn đúng ngữ cảnh.

## 4.4. Sơ đồ: chuyên cần, cảnh báo, thông báo

```mermaid
erDiagram
    students ||--o{ leave_requests : "đơn xin nghỉ"
    users ||--o{ leave_requests : "người gửi / người duyệt"
    enrollments ||--o{ attendance_records : "điểm danh từng buổi"
    leave_requests |o--o{ attendance_records : "vắng có phép"
    system_alerts ||--|{ alert_recipients : "gửi tới"
    users ||--o{ alert_recipients : ""
    users ||--o{ audit_logs : "thực hiện"

    leave_requests {
        uuid id PK
        uuid student_id FK
        date from_date
        date to_date
        text status "PENDING APPROVED REJECTED CANCELLED"
    }
    attendance_records {
        uuid enrollment_id FK
        date attendance_date
        text session "SANG CHIEU"
        text status "PRESENT ABSENT_EXCUSED ABSENT_UNEXCUSED LATE"
    }
    system_alerts {
        uuid id PK
        text alert_type
        text severity
        text title
    }
    alert_recipients {
        uuid alert_id FK
        uuid user_id FK
        text status "OPEN ACKNOWLEDGED DISMISSED"
    }
    notifications {
        uuid id PK
        uuid user_id FK
        text type
        text title
        timestamptz read_at
        text delivery_status "PENDING SENT FAILED SKIPPED"
    }
    audit_logs {
        uuid id PK
        uuid actor_user_id
        uuid impersonated_by_user_id
        text action
        jsonb before_data
        jsonb after_data
        text reason
    }
```

## 4.5. Danh sách bảng

| Nhóm       | Bảng                                                                                          | Một dòng là                                                           |
| ---------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Tài khoản  | `users`, `user_roles`, `user_identities`                                                      | Tài khoản; role của tài khoản; liên kết Google                        |
| Phiên      | `auth_revoked_sessions`, `auth_used_refresh_tokens`, `auth_user_token_cutoffs`                | Phiên bị thu hồi; refresh token đã dùng; mốc thu hồi theo user        |
| Danh mục   | `school_years`, `semesters`, `subjects`, `assessment_components`, `grade_subjects`, `classes` | Năm học; học kỳ; môn; loại điểm (TX/GK/CK); môn theo khối; lớp        |
| Con người  | `students`, `guardians`, `student_guardians`, `teachers`                                      | Hồ sơ HS; hồ sơ PH; quan hệ HS–PH; hồ sơ GV                           |
| Phân công  | `enrollments`, `homeroom_assignments`, `teaching_assignments`                                 | HS trong lớp; GVCN; GV dạy môn ở lớp trong học kỳ                     |
| Điểm       | `gradebooks`, `score_entries`, `subject_term_results`, `student_term_results`                 | Sổ điểm môn/lớp/kỳ; một đầu điểm; ĐTB môn khi khóa sổ; kết quả học kỳ |
| Chuyên cần | `leave_requests`, `attendance_records`                                                        | Đơn xin nghỉ; điểm danh một buổi                                      |
| Rèn luyện  | `conduct_records`                                                                             | Một lần khen thưởng / vi phạm / nhận xét của GVCN                     |
| Phúc khảo  | `grade_review_requests`                                                                       | Đơn phúc khảo một đầu điểm đã công bố                                 |
| Cảnh báo   | `system_alerts`, `alert_recipients`                                                           | Cảnh báo; trạng thái theo từng người nhận                             |
| Thông báo  | `notifications`                                                                               | Tin trong app + hàng đợi gửi Pusher                                   |
| Kiểm toán  | `audit_logs`                                                                                  | Một thao tác (chỉ thêm, không sửa/xóa)                                |
| Học phí    | `tuition_invoices`, `tuition_payments`                                                        | Có sẵn trong schema, chưa có API                                      |

## 4.6. View (bảng ảo)

| View                                                      | Trả lời câu hỏi                                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `v_user_accessible_students`                              | Tài khoản này được xem học sinh nào? (HS: mình; PH: con có `can_view_records`) — dùng cho phân quyền tầng 2 |
| `v_user_active_roles`                                     | Role còn hiệu lực của tài khoản **đang ACTIVE**                                                             |
| `v_student_current_class`                                 | Học sinh đang học lớp nào (năm `ACTIVE`)                                                                    |
| `v_current_homerooms`                                     | GVCN hiện tại của mỗi lớp                                                                                   |
| `v_subject_semester_averages`, `v_subject_year_averages`  | ĐTB môn học kỳ / cả năm theo TT22                                                                           |
| `v_active_users`, `v_active_students`, `v_active_classes` | Bản ghi chưa xóa mềm                                                                                        |

## 4.7. Quy tắc DB tự bảo vệ (trigger + CHECK)

```mermaid
flowchart LR
    APP["Code (service)<br/>kiểm tra lần 1"] --> DB["Postgres<br/>kiểm tra lần 2"]
    DB --> T1["score_entries: không sửa điểm khi sổ SUBMITTED / LOCKED;<br/>sửa khi APPROVED phải có lý do >= 20 ký tự + tự ghi audit"]
    DB --> T2["gradebooks: chỉ chuyển trạng thái hợp lệ;<br/>khóa sổ → chụp ĐTB vào subject_term_results"]
    DB --> T3["alert_recipients: OPEN → ACKNOWLEDGED → DISMISSED, không quay lại"]
    DB --> T4["audit_logs: chặn UPDATE / DELETE / TRUNCATE"]
    DB --> T5["students / teachers / guardians:<br/>user gắn vào phải có role phù hợp"]
    DB --> T6["school_years: chỉ một năm ACTIVE (unique index)"]
```

Ví dụ CHECK trong `users`:

```sql
CONSTRAINT ck_users_username_format CHECK (username ~ '^[A-Za-z0-9._-]{3,50}$'),
CONSTRAINT ck_users_password_hash   CHECK (char_length(password_hash) = 60 AND password_hash ~ '^\$2[aby]\$[0-9]{2}\$'),
CONSTRAINT ck_users_status          CHECK (status IN ('ACTIVE', 'LOCKED', 'DISABLED')),
```

Code quên kiểm tra thì Postgres báo lỗi `23514`, `error-handler` đổi thành `422 BUSINESS_RULE_VIOLATION` kèm tên ràng
buộc trong `details.constraint`.

## 4.8. Migration

```mermaid
flowchart LR
    A["npm run db:migrate:create -- add_x"] --> B["db/migrations/<thời gian>_add_x.sql"]
    B --> C["Viết SQL (không BEGIN/COMMIT)"]
    C --> D["npm run db:migrate"]
    D --> E["Migrator: advisory lock → mỗi file 1 transaction<br/>→ ghi schema_migrations (tên + checksum)"]
```

| Migration                                       | Việc                                                                 |
| ----------------------------------------------- | -------------------------------------------------------------------- |
| `20261206000000_init_schema_v2`                 | Toàn bộ schema v2: bảng, view, trigger, danh mục TT22                |
| `20261206041023_fix_updated_at_race`            | Sửa `updated_at` khi 2 transaction cùng sửa                          |
| `20261206090000_auth_sessions_natural_sort`     | Bảng thu hồi phiên + sắp xếp tên lớp tự nhiên (`10A2` trước `10A10`) |
| `20261206120000_notifications`                  | Bảng thông báo + hàng đợi Pusher                                     |
| `20261206150000_active_roles_only_active_users` | View role chỉ tính tài khoản ACTIVE                                  |
| `20261206170000_user_identities`                | Liên kết Google                                                      |
| `20261206190000_users_has_password`             | Cột `has_password` cho tài khoản chỉ có Google                       |
| `20261213090000_conduct_records_grade_reviews`  | Nhật ký rèn luyện + đơn phúc khảo (mỗi đầu điểm 1 đơn đang chờ)      |

Quy tắc vàng: **không sửa file migration đã chạy** trên môi trường chung (migrator so checksum, báo `changed` và
dừng). Cần đổi gì thì thêm file mới.

Neon có 2 chuỗi kết nối: `DATABASE_URL` (qua pooler, cho API) và `DIRECT_DATABASE_URL` (trực tiếp, cho migration vì
DDL + advisory lock không hợp với pgbouncer).

## 4.9. Tự tìm hiểu bằng SQL

```sql
-- Học sinh lớp 10A1 năm đang chạy
SELECT student_code, full_name, school_year_code
FROM v_student_current_class
WHERE class_name = '10A1' ORDER BY student_code;

-- 20 thao tác gần nhất
SELECT created_at, action, entity_table, actor_user_id, reason
FROM audit_logs ORDER BY created_at DESC LIMIT 20;

-- Thông báo chưa gửi được lên Pusher
SELECT type, title, delivery_attempts, last_error FROM notifications WHERE delivery_status <> 'SENT';
```

Trong `psql`, gõ `\d tên_bảng` để xem cột, index và ràng buộc của một bảng.

---

Trước: [3. Xác thực & phân quyền](03-xac-thuc-phan-quyen.md) · Tiếp: [5. Luồng nghiệp vụ](05-nghiep-vu.md)

-- Cập nhật lược đồ PostgreSQL và quy tắc dữ liệu cho các PBI KAN. Nhóm HTQLLH / Codex, 13/12/2026.
-- =============================================================================
-- UNIFIED MASTER POSTGRESQL DDL & SEED SCRIPT (ALL-IN-ONE)
-- Project: Hệ Thống Quản Lý Lớp Học & Học Vụ THPT (HTQLLH / School Management System)
-- Tiêu chuẩn: Thông tư 22/2021/TT-BGDĐT & Chuẩn hóa 3NF
-- Tệp hợp nhất: Gộp đầy đủ Schema v1 (public) + các cột bổ sung từ db.js
--               + Schema v2 Enterprise 3NF/UUIDv7 (v2_enterprise) của Member 4.
-- Hướng dẫn chạy trên PostgreSQL Local / Extension PostgreSQL:
--   - Chỉ cần kết nối và chạy DUY NHẤT tệp database/schema.sql này.
--   - PHẦN I (schema "public"): lược đồ v1 đang chạy với Node.js Backend. Các mốc
--     PUBLIC BOOTSTRAP và PUBLIC DEMO DATA cho phép dùng chung DDL khi khởi động.
--   - PHẦN II (schema "v2_enterprise"): 26 bảng 3NF + 10 Views + UUIDv7 + Trigger
--     Audit Log bất biến + Dữ liệu tham chiếu mới (cô lập trong schema v2_enterprise
--     để không xung đột tên bảng với public).
-- =============================================================================
-- Giao dịch riêng cho schema public để giữ ranh giới với schema enterprise.
BEGIN;

SET search_path TO public;

-- #############################################################################
-- PHẦN I: SCHEMA PRODUCTION v1 (SCHEMA "public" + SEED DATA)
-- #############################################################################
-- BEGIN PUBLIC BOOTSTRAP
-- 1. Bảng Danh mục Môn học (subjects)
CREATE TABLE IF NOT EXISTS subjects (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) UNIQUE NOT NULL,
  name VARCHAR(50) NOT NULL,
  credits INT DEFAULT 1,
  evaluation_mode VARCHAR(20) NOT NULL DEFAULT 'SCORE' CHECK (evaluation_mode IN ('SCORE', 'COMMENT'))
);

-- Bổ sung chế độ đánh giá cho danh mục môn tạo trước khi hỗ trợ Đ/CĐ.
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS evaluation_mode VARCHAR(20) NOT NULL DEFAULT 'SCORE';

-- 2. Bảng Danh mục Lớp học (school_classes)
CREATE TABLE IF NOT EXISTS school_classes (
  id SERIAL PRIMARY KEY,
  class_name VARCHAR(30) UNIQUE NOT NULL,
  grade_level INT NOT NULL,
  gvcn_name VARCHAR(100),
  homeroom_teacher_id INT,
  room VARCHAR(50),
  max_students INT DEFAULT 45
);

-- 3. Bảng Tài khoản Người dùng (users)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  role VARCHAR(30) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(30),
  avatar_url TEXT,
  address TEXT,
  bio TEXT,
  token_version INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Các bảng tạo bởi bootstrap cũ có thể chưa có cột dùng cho xác thực.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE school_classes ADD COLUMN IF NOT EXISTS homeroom_teacher_id INT REFERENCES users(id);
DO $homeroom_fk$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.school_classes'::regclass AND conname='school_classes_homeroom_teacher_id_fkey'
  ) THEN
    -- Kiểm tra các phân công mới và giữ nguyên bản ghi lịch sử chưa được đối soát.
    ALTER TABLE school_classes ADD CONSTRAINT school_classes_homeroom_teacher_id_fkey
      FOREIGN KEY (homeroom_teacher_id) REFERENCES users(id) NOT VALID;
  END IF;
END;
$homeroom_fk$;
CREATE UNIQUE INDEX IF NOT EXISTS school_classes_homeroom_unique
  ON school_classes (homeroom_teacher_id) WHERE homeroom_teacher_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx
  ON users (LOWER(email)) WHERE email IS NOT NULL;

-- 4. Bảng Token Đặt Lại Mật Khẩu (password_reset_tokens)
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);

-- 5. Bảng Hồ Sơ Học Sinh (students)
CREATE TABLE IF NOT EXISTS students (
  id SERIAL PRIMARY KEY,
  student_code VARCHAR(30) UNIQUE NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  gender VARCHAR(10),
  dob VARCHAR(20),
  class_name VARCHAR(30),
  parent_name VARCHAR(100),
  parent_phone VARCHAR(20),
  gpa NUMERIC(3, 1),
  academic_rank VARCHAR(30),
  conduct_rank VARCHAR(30) DEFAULT 'Tốt',
  avatar VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(30),
  address TEXT,
  citizen_id VARCHAR(30),
  admission_date VARCHAR(20),
  status VARCHAR(20) DEFAULT 'ACTIVE',
  -- PBI-36: Cột Xóa mềm (Soft Delete) & Khóa lạc quan (Optimistic Locking)
  deleted_at TIMESTAMPTZ DEFAULT NULL,
  version INT NOT NULL DEFAULT 1
);

-- Bổ sung cột PBI-36 an toàn nếu bảng students đã tồn tại từ trước
ALTER TABLE students ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE students ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;

-- PBI-36: đồng bộ CHECK cũ với trạng thái INACTIVE dùng khi nghỉ học hoặc xóa mềm.
-- Giữ trạng thái chuyển trường, tốt nghiệp và chấp nhận dữ liệu cũ viết chữ thường.
ALTER TABLE public.students
  DROP CONSTRAINT IF EXISTS students_status_check,
  ADD CONSTRAINT students_status_check
    CHECK (UPPER(status) IN ('ACTIVE', 'INACTIVE', 'TRANSFERRED', 'GRADUATED'));

-- 6. Bảng Sổ Điểm Điện Tử TT22 (grade_books)
CREATE TABLE IF NOT EXISTS grade_books (
  id SERIAL PRIMARY KEY,
  student_id INT,
  student_code VARCHAR(30) NOT NULL,
  student_name VARCHAR(100),
  class_name VARCHAR(30),
  subject_name VARCHAR(50),
  semester VARCHAR(10),
  school_year VARCHAR(20),
  score_oral NUMERIC(3, 1),
  score_oral_2 NUMERIC(3, 1),
  score_15m NUMERIC(3, 1),
  score_15m_2 NUMERIC(3, 1),
  score_1hour NUMERIC(3, 1),
  score_mid_term NUMERIC(3, 1),
  score_final_term NUMERIC(3, 1),
  average_score NUMERIC(3, 1) DEFAULT NULL,
  grade_letter VARCHAR(20) DEFAULT 'Chưa xếp loại',
  teacher_name VARCHAR(100),
  status VARCHAR(20) DEFAULT 'APPROVED',
  -- PBI-36: Cột Xóa mềm (Soft Delete) & Khóa lạc quan (Optimistic Locking)
  deleted_at TIMESTAMPTZ DEFAULT NULL,
  version INT NOT NULL DEFAULT 1,
  CONSTRAINT uq_grade_books_unique UNIQUE (student_code, subject_name, class_name, semester, school_year)
);

-- Bổ sung cột PBI-36 an toàn nếu bảng grade_books đã tồn tại từ trước
ALTER TABLE grade_books ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE grade_books ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;

-- Giữ khóa UPSERT hiện có trên CSDL nâng cấp, kể cả tên ràng buộc của bootstrap cũ.
ALTER TABLE grade_books
  ADD COLUMN IF NOT EXISTS school_year VARCHAR(20),
  ADD COLUMN IF NOT EXISTS score_oral_2 NUMERIC(3,1),
  ADD COLUMN IF NOT EXISTS score_15m_2 NUMERIC(3,1),
  ADD COLUMN IF NOT EXISTS teacher_name VARCHAR(100);
DO $grade_books_key$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid='public.grade_books'::regclass
      AND conname IN ('uq_grade_books_unique', 'uq_grade_books_student_subject_class_sem_year')
  ) THEN
    ALTER TABLE grade_books ADD CONSTRAINT uq_grade_books_unique
      UNIQUE (student_code, subject_name, class_name, semester, school_year);
  END IF;
END;
$grade_books_key$;

-- Ô chưa nhập phải là NULL, kể cả trên CSDL đã khởi tạo bằng phiên bản cũ.
ALTER TABLE grade_books
  ALTER COLUMN score_oral DROP DEFAULT,
  ALTER COLUMN score_15m DROP DEFAULT,
  ALTER COLUMN score_1hour DROP DEFAULT,
  ALTER COLUMN score_mid_term DROP DEFAULT,
  ALTER COLUMN score_final_term DROP DEFAULT;

-- Tầng dữ liệu sổ điểm, Nhóm HTQLLH / Codex, 13/12/2026.
-- Giữ mã và tên tài khoản tại thời điểm nhập đầu điểm, kể cả khi tài khoản đổi tên hoặc bị xóa.
CREATE TABLE IF NOT EXISTS grade_score_origins (
  grade_id INTEGER NOT NULL REFERENCES grade_books(id) ON DELETE CASCADE,
  score_field VARCHAR(30) NOT NULL CHECK (score_field IN (
    'score_oral', 'score_oral_2', 'score_15m', 'score_15m_2',
    'score_1hour', 'score_mid_term', 'score_final_term'
  )),
  grader_user_id INTEGER,
  grader_name VARCHAR(100),
  grader_username VARCHAR(50),
  PRIMARY KEY (grade_id, score_field)
);

-- Ghi nguồn gốc từng ô trong cùng giao dịch lưu điểm. Giá trị rỗng biểu thị điểm cũ hoặc điểm nhập ngoài luồng xác thực.
CREATE OR REPLACE FUNCTION public.record_grade_score_origin() RETURNS trigger LANGUAGE plpgsql AS $origin$
DECLARE
  previous_scores jsonb := '{}';
  saved_scores jsonb := to_jsonb(NEW);
  author_id integer := NULLIF(current_setting('htqllh.grade_author_id', true), '')::integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN previous_scores := to_jsonb(OLD); END IF;

  -- Ô cũ đã có giá trị được ghi nhận là chưa xác định khi gặp lần đầu, kể cả khi thao tác hiện tại xóa điểm.
  INSERT INTO public.grade_score_origins (grade_id, score_field, grader_user_id, grader_name, grader_username)
  SELECT NEW.id, field, u.id, u.full_name, u.username
  FROM unnest(ARRAY['score_oral', 'score_oral_2', 'score_15m', 'score_15m_2',
    'score_1hour', 'score_mid_term', 'score_final_term']) AS fields(field)
  LEFT JOIN public.users u ON u.id = author_id AND u.is_active AND u.role IN ('BGH','GV','GVCN')
    AND previous_scores ->> field IS NULL
  WHERE previous_scores ->> field IS NOT NULL OR saved_scores ->> field IS NOT NULL
  ON CONFLICT (grade_id, score_field) DO NOTHING;
  RETURN NEW;
END;
$origin$;

CREATE OR REPLACE TRIGGER grade_score_origin_after_save
AFTER INSERT OR UPDATE OF score_oral, score_oral_2, score_15m, score_15m_2, score_1hour, score_mid_term, score_final_term
ON public.grade_books FOR EACH ROW EXECUTE FUNCTION public.record_grade_score_origin();

-- 6b. Bảng Đơn Phúc Khảo Điểm (grade_review_requests) - KAN-163 / PBI-46
CREATE TABLE IF NOT EXISTS grade_review_requests (
  id SERIAL PRIMARY KEY,
  student_code VARCHAR(30) NOT NULL,
  subject_name VARCHAR(50) NOT NULL,
  semester VARCHAR(10),
  school_year VARCHAR(20),
  reason TEXT DEFAULT '',
  current_score NUMERIC(4, 1),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewer_note TEXT,
  reviewed_by VARCHAR(50),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Đợt phúc khảo và dữ liệu xử lý bổ sung; các đơn cũ vẫn giữ lịch sử.
CREATE TABLE IF NOT EXISTS grade_review_campaigns (
  id SERIAL PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  semester VARCHAR(10) NOT NULL,
  school_year VARCHAR(20) NOT NULL,
  opens_at TIMESTAMPTZ NOT NULL,
  closes_at TIMESTAMPTZ NOT NULL CHECK (closes_at > opens_at),
  subject_names TEXT[] NOT NULL CHECK (cardinality(subject_names) > 0),
  closed_at TIMESTAMPTZ
);

ALTER TABLE grade_review_requests
  ADD COLUMN IF NOT EXISTS campaign_id INTEGER REFERENCES grade_review_campaigns(id),
  ADD COLUMN IF NOT EXISTS grade_id INTEGER REFERENCES grade_books(id),
  ADD COLUMN IF NOT EXISTS score_field VARCHAR(30),
  ADD COLUMN IF NOT EXISTS student_user_id INTEGER,
  ADD COLUMN IF NOT EXISTS expected_score NUMERIC(4,1),
  ADD COLUMN IF NOT EXISTS proposed_score NUMERIC(4,1),
  ADD COLUMN IF NOT EXISTS final_score NUMERIC(4,1),
  ADD COLUMN IF NOT EXISTS workflow_state VARCHAR(24),
  ADD COLUMN IF NOT EXISTS grader_id INTEGER,
  ADD COLUMN IF NOT EXISTS original_grader_id INTEGER,
  ADD COLUMN IF NOT EXISTS reviewer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS anonymized_work TEXT,
  ADD COLUMN IF NOT EXISTS grading_note TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_review_target
  ON grade_review_requests (grade_id, score_field) WHERE campaign_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_review_student_subject_score
  ON grade_review_requests (student_code, subject_name, semester, school_year, score_field)
  WHERE campaign_id IS NOT NULL;
-- Chuyển các đơn cũ đang chờ thu phí sang nhận đơn miễn phí, giữ nguyên lịch sử giao dịch đã có.
UPDATE grade_review_requests SET workflow_state = 'PENDING'
WHERE campaign_id IS NOT NULL AND workflow_state = 'AWAITING_PAYMENT';

-- 7. Bảng Điểm Danh Chuyên Cần (attendances)
-- Nâng cấp UAT-06: hỗ trợ điểm danh 2 cấp (GVCN đầu giờ period=0 & GVBM theo tiết period=1..10)
CREATE TABLE IF NOT EXISTS attendances (
  id           SERIAL PRIMARY KEY,
  student_id   INT REFERENCES students(id) ON DELETE CASCADE,
  student_code VARCHAR(30)  NOT NULL,
  student_name VARCHAR(100),
  class_name   VARCHAR(30),
  att_date     VARCHAR(20)  NOT NULL,
  -- period: 0 = điểm danh đầu giờ GVCN, 1..10 = tiết học GVBM
  period       INT          NOT NULL DEFAULT 0,
  subject_name VARCHAR(100) DEFAULT NULL,  -- tên môn học (NULL nếu period=0)
  recorded_by  VARCHAR(100) DEFAULT NULL,  -- username người điểm danh
  late_minutes INT          DEFAULT 0,     -- số phút đi trễ (chỉ dùng khi status=LATE)
  status       VARCHAR(30)  NOT NULL,
  note         TEXT,
  -- UNIQUE theo (student_code, class_name, att_date, period): GVCN và GVBM không ghi đè nhau
  CONSTRAINT uq_attendance_student_date_period UNIQUE (student_code, class_name, att_date, period)
);

-- Các bản ghi điểm danh cũ thuộc lượt đầu giờ. Giữ dữ liệu khi mở rộng khóa theo tiết.
ALTER TABLE attendances
  ADD COLUMN IF NOT EXISTS period INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subject_name VARCHAR(100),
  ADD COLUMN IF NOT EXISTS recorded_by VARCHAR(100),
  ADD COLUMN IF NOT EXISTS late_minutes INT DEFAULT 0,
  DROP CONSTRAINT IF EXISTS uq_attendances_student_class_date,
  DROP CONSTRAINT IF EXISTS uq_attendance_student_date;

-- Đồng bộ mã vắng của API với PostgreSQL, giữ nguyên các bản ghi vắng đã lưu theo mã cũ.
ALTER TABLE public.attendances
  DROP CONSTRAINT IF EXISTS attendances_status_check,
  ADD CONSTRAINT attendances_status_check
    CHECK (status IN ('PRESENT', 'LATE', 'ABSENT', 'EXCUSED', 'UNEXCUSED',
      'ABSENT_PERMISSION', 'ABSENT_NO_PERMISSION', 'ABSENT_EXCUSED', 'ABSENT_UNEXCUSED')) NOT VALID;

DO $attendance_key$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid='public.attendances'::regclass
      AND conname IN ('uq_attendance_student_date_period', 'uq_attendances_student_class_date_period')
  ) THEN
    ALTER TABLE attendances ADD CONSTRAINT uq_attendance_student_date_period
      UNIQUE (student_code, class_name, att_date, period);
  END IF;
END;
$attendance_key$;

-- 8. Bảng Đơn Xin Nghỉ Học (leave_requests)
CREATE TABLE IF NOT EXISTS leave_requests (
  id SERIAL PRIMARY KEY,
  student_id INT,
  student_code VARCHAR(30) NOT NULL,
  student_name VARCHAR(100),
  class_name VARCHAR(30),
  from_date VARCHAR(20),
  to_date VARCHAR(20),
  reason TEXT,
  status VARCHAR(20) DEFAULT 'PENDING', -- PENDING / APPROVED / REJECTED
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 9. Bảng Quản Lý Học Phí (tuitions)
CREATE TABLE IF NOT EXISTS tuitions (
  id SERIAL PRIMARY KEY,
  student_code VARCHAR(30) NOT NULL,
  student_name VARCHAR(100),
  class_name VARCHAR(30),
  semester VARCHAR(10),
  school_year VARCHAR(20),
  item_name VARCHAR(150),
  amount_due NUMERIC(12, 2) DEFAULT 0.00,
  amount_paid NUMERIC(12, 2) DEFAULT 0.00,
  status VARCHAR(20) DEFAULT 'UNPAID',
  receipt_no VARCHAR(50)
);

-- Hạn đóng theo ngày Việt Nam; bản ghi cũ chưa đặt hạn giữ NULL.
ALTER TABLE tuitions
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS item_name VARCHAR(150);
CREATE INDEX IF NOT EXISTS idx_tuitions_due_date ON tuitions(due_date)
  WHERE due_date IS NOT NULL;

-- Mỗi tài khoản phụ huynh chỉ được nhận một bản tổng hợp mỗi ngày.
CREATE TABLE IF NOT EXISTS tuition_reminder_deliveries (
  parent_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reminder_date DATE NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'PROCESSING'
    CHECK (status IN ('PROCESSING', 'SENT', 'FAILED', 'SKIPPED')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (parent_user_id, reminder_date)
);

-- 10. Bảng Giao Dịch Thanh Toán VietQR & Đối Soát (payments)
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  order_code VARCHAR(50) UNIQUE NOT NULL,
  tuition_id INT NOT NULL REFERENCES tuitions(id) ON DELETE CASCADE,
  student_code VARCHAR(30) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  payment_method VARCHAR(30) DEFAULT 'VIETQR',
  bank_bin VARCHAR(10) DEFAULT '970422',
  bank_account_no VARCHAR(50) DEFAULT '0388888888',
  bank_transaction_id VARCHAR(100),
  status VARCHAR(20) DEFAULT 'OPEN',
  receipt_no VARCHAR(50) UNIQUE,
  payer_name VARCHAR(100),
  payer_phone VARCHAR(20),
  proof_image TEXT,
  note TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. Bảng Quan Hệ Phụ Huynh - Học Sinh (parent_students)
CREATE TABLE IF NOT EXISTS parent_students (
  id SERIAL PRIMARY KEY,
  parent_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_code VARCHAR(30) NOT NULL REFERENCES students(student_code) ON DELETE CASCADE,
  relationship VARCHAR(50) DEFAULT 'Phụ huynh',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (parent_user_id, student_code)
);

-- Quản lý phụ huynh trên public, bổ sung quyền và lịch sử thu hồi liên kết.
ALTER TABLE parent_students
  ADD COLUMN IF NOT EXISTS is_primary_contact BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS can_view_records BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by INT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by INT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_parent_students_active_student
  ON parent_students(student_code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_parent_students_primary
  ON parent_students(student_code) WHERE deleted_at IS NULL AND is_primary_contact;

-- Chỉ chấp nhận role PH cho liên kết mới hoặc khi thay tài khoản trên liên kết.
CREATE OR REPLACE FUNCTION require_parent_student_role() RETURNS trigger
LANGUAGE plpgsql AS $parent_role$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.parent_user_id AND role = 'PH') THEN
    RAISE EXCEPTION 'Tài khoản liên kết phải có role PH' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$parent_role$;
CREATE OR REPLACE TRIGGER trg_parent_student_role
  BEFORE INSERT OR UPDATE OF parent_user_id ON parent_students
  FOR EACH ROW EXECUTE FUNCTION require_parent_student_role();

-- 12. Bảng Thời Khóa Biểu Hàng Tuần (schedules)
CREATE TABLE IF NOT EXISTS schedules (
  id SERIAL PRIMARY KEY,
  class_id VARCHAR(30) NOT NULL,
  week_start VARCHAR(20) NOT NULL,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  period INT NOT NULL CHECK (period BETWEEN 1 AND 10),
  subject_name VARCHAR(100),
  teacher_name VARCHAR(100),
  room VARCHAR(50),
  time_range VARCHAR(30),
  UNIQUE (class_id, week_start, day_of_week, period)
);

-- 13. Bảng Lịch Cố Định Hàng Tuần (schedule_templates)
CREATE TABLE IF NOT EXISTS schedule_templates (
  id SERIAL PRIMARY KEY,
  class_id VARCHAR(30) NOT NULL,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  period INT NOT NULL CHECK (period BETWEEN 1 AND 10),
  subject_name VARCHAR(100),
  teacher_name VARCHAR(100),
  room VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (class_id, day_of_week, period)
);
-- Liên kết tài khoản học sinh có username khác mã hồ sơ để tra chuyên cần.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS student_profile_code VARCHAR(30)
  REFERENCES public.students(student_code) ON DELETE SET NULL;
-- Giữ ID tài khoản do BGH chọn, kể cả khi có nhiều giáo viên trùng họ tên.
-- Dữ liệu cũ chỉ ghi tên tiếp tục được gắn khi khớp duy nhất.
CREATE OR REPLACE FUNCTION public.bind_schedule_teacher() RETURNS trigger LANGUAGE plpgsql AS $bind$
BEGIN
  IF NEW.teacher_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.users WHERE id = NEW.teacher_user_id AND role IN ('GV','GVCN')
      AND full_name = NEW.teacher_name
  ) THEN
    RETURN NEW;
  END IF;
  SELECT CASE WHEN count(*) = 1 THEN min(id) END INTO NEW.teacher_user_id
    FROM public.users WHERE role IN ('GV','GVCN') AND lower(trim(full_name)) = lower(trim(NEW.teacher_name));
  RETURN NEW;
END;
$bind$;
DO $migration$
DECLARE tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['schedules','schedule_templates'] LOOP
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=tab AND column_name='teacher_user_id') THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN teacher_user_id integer REFERENCES public.users(id) ON DELETE SET NULL',tab);
      EXECUTE format('CREATE TRIGGER bind_teacher BEFORE INSERT OR UPDATE OF teacher_name ON public.%I FOR EACH ROW EXECUTE FUNCTION public.bind_schedule_teacher()',tab);
      EXECUTE format('UPDATE public.%I SET teacher_name=teacher_name WHERE teacher_name IS NOT NULL',tab);
    END IF;
  END LOOP;
END;
$migration$;


-- 14. Bảng Chốt Sổ & Yêu Cầu Mở Khóa (grade_book_closures)
CREATE TABLE IF NOT EXISTS grade_book_closures (
  id SERIAL PRIMARY KEY,
  class_id VARCHAR(30) NOT NULL,
  class_name VARCHAR(30) NOT NULL,
  gvcn_name VARCHAR(100),
  semester VARCHAR(10) NOT NULL,
  school_year VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  UNIQUE (class_id, semester, school_year)
);

-- 15. Bảng Thông Báo Toàn Trường (notifications)
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  content TEXT,
  type VARCHAR(30) NOT NULL DEFAULT 'general',
  sender_id VARCHAR(50),
  sender_role VARCHAR(30),
  related_class VARCHAR(30),
  related_semester VARCHAR(10),
  recipients TEXT[],
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'sent'
);

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sender_role VARCHAR(30),
  ADD COLUMN IF NOT EXISTS related_class VARCHAR(30),
  ADD COLUMN IF NOT EXISTS related_semester VARCHAR(10);

-- 16. Bảng Tin Nhắn Sổ Liên Lạc (parent_messages)
CREATE TABLE IF NOT EXISTS parent_messages (
  id SERIAL PRIMARY KEY,
  student_id VARCHAR(30) NOT NULL,
  class_name VARCHAR(30),
  from_role VARCHAR(10) NOT NULL DEFAULT 'gv',
  sender_id INT REFERENCES users(id),
  conversation_type VARCHAR(20) NOT NULL DEFAULT 'GVCN',
  message TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);

-- Đưa tin nhắn từ BGH về đúng kênh trên các CSDL tạo trước khi phân luồng.
ALTER TABLE parent_messages
  ADD COLUMN IF NOT EXISTS conversation_type VARCHAR(20) NOT NULL DEFAULT 'GVCN',
  ADD COLUMN IF NOT EXISTS sender_id INT REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
UPDATE parent_messages SET conversation_type = 'BGH'
WHERE from_role = 'bgh' AND conversation_type IS DISTINCT FROM 'BGH';

-- 17. Bảng Cài Đặt Hệ Thống & Ma Trận Phân Quyền (system_settings)
CREATE TABLE IF NOT EXISTS system_settings (
  key VARCHAR(100) PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 18. Bảng Nhật Ký Kiểm Toán Tập Trung (audit_logs - Non-Repudiation)
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  action VARCHAR(50) NOT NULL,
  username VARCHAR(50) NOT NULL,
  role VARCHAR(50) NOT NULL,
  entity VARCHAR(50) NOT NULL,
  entity_id VARCHAR(100),
  previous_value TEXT,
  new_value TEXT,
  ip_address VARCHAR(45)
);

-- 19. Bảng Phân Công Giảng Dạy Liên Thông (teaching_assignments - PBI-95)
-- Đồng bộ giữa Cài đặt Hệ thống (BGH), Sổ điểm, Điểm danh theo tiết và TKB GVBM.
CREATE TABLE IF NOT EXISTS teaching_assignments (
  id SERIAL PRIMARY KEY,
  teacher_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  teacher_name VARCHAR(100) NOT NULL,
  class_name VARCHAR(30) NOT NULL,
  subject_name VARCHAR(50) NOT NULL,
  semester VARCHAR(10) NOT NULL DEFAULT 'HK1',
  school_year VARCHAR(20) NOT NULL DEFAULT '2024-2025',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_name, subject_name, semester, school_year)
);
CREATE INDEX IF NOT EXISTS idx_teaching_assignments_teacher_id ON teaching_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teaching_assignments_class_subject ON teaching_assignments(class_name, subject_name);

-- =============================================================================
-- INDEXES TỐI ƯU HÓA HIỆU NĂNG TRUY VẤN
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_students_class_name ON students(class_name);
CREATE INDEX IF NOT EXISTS idx_students_student_code ON students(student_code);
CREATE INDEX IF NOT EXISTS idx_grade_books_search ON grade_books(student_code, subject_name, semester);
CREATE INDEX IF NOT EXISTS idx_grade_books_class_subject_sem ON grade_books(class_name, subject_name, semester);
CREATE INDEX IF NOT EXISTS idx_attendances_class_date ON attendances(class_name, att_date);
CREATE INDEX IF NOT EXISTS idx_attendances_class_date_status ON attendances(class_name, att_date, status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_action ON audit_logs(username, action, timestamp);
CREATE INDEX IF NOT EXISTS idx_leave_requests_student ON leave_requests(student_code, status);
CREATE INDEX IF NOT EXISTS idx_tuitions_student ON tuitions(student_code, status);
CREATE INDEX IF NOT EXISTS idx_payments_tuition_id ON payments(tuition_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_code ON payments(order_code);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

-- =============================================================================
-- BẢNG LỊCH THI (EXAMS) — PBI-49 / KAN-166
-- =============================================================================
CREATE TABLE IF NOT EXISTS exams (
  id               SERIAL PRIMARY KEY,
  class_name       VARCHAR(30)  NOT NULL,
  subject_name     VARCHAR(100) NOT NULL,
  exam_type        VARCHAR(50)  NOT NULL DEFAULT 'KT 1 tiết',
  exam_date        VARCHAR(20)  NOT NULL,
  start_time       VARCHAR(10),
  duration_minutes INT          NOT NULL DEFAULT 45,
  room             VARCHAR(50),
  note             TEXT,
  semester         VARCHAR(10)  NOT NULL,
  school_year      VARCHAR(20)  NOT NULL,
  created_at       TIMESTAMPTZ  DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_exams_class_date ON exams(class_name, exam_date);
CREATE INDEX IF NOT EXISTS idx_exams_semester   ON exams(semester, school_year);

-- =============================================================================
-- BẢNG NHẬT KÝ RÈN LUYỆN (CONDUCT_RECORDS) — PBI-60 / KAN-177
-- =============================================================================
CREATE TABLE IF NOT EXISTS conduct_records (
  id           SERIAL PRIMARY KEY,
  student_code VARCHAR(30)  NOT NULL,
  class_name   VARCHAR(30),
  record_type  VARCHAR(20)  NOT NULL,
  category     VARCHAR(100) NOT NULL,
  points_delta INT          NOT NULL DEFAULT 0,
  description  TEXT,
  recorded_by  VARCHAR(100),
  record_date  VARCHAR(20)  NOT NULL,
  created_at   TIMESTAMPTZ  DEFAULT NOW(),
  CONSTRAINT chk_conduct_record_type CHECK (record_type IN ('REWARD', 'VIOLATION'))
);
CREATE INDEX IF NOT EXISTS idx_conduct_records_student ON conduct_records(student_code, record_date DESC);
CREATE INDEX IF NOT EXISTS idx_conduct_records_class   ON conduct_records(class_name, record_type);

-- =============================================================================
-- DỮ LIỆU MẪU BAN ĐẦU (SEED DATA - PASSWORD HASH: password123)
-- =============================================================================
-- BEGIN PUBLIC DEMO DATA
INSERT INTO subjects (code, name, credits) VALUES
('MATH', 'Toán Học', 2),
('LIT', 'Ngữ Văn', 2),
('ENG', 'Tiếng Anh', 2),
('PHYS', 'Vật Lý', 1),
('CHEM', 'Hóa Học', 1),
('BIO', 'Sinh Học', 1),
('HIST', 'Lịch Sử', 1),
('GEO', 'Địa Lý', 1)
ON CONFLICT (code) DO NOTHING;

INSERT INTO school_classes (class_name, grade_level, gvcn_name) VALUES
('10A1', 10, 'Lê Minh Châu'),
('10A2', 10, 'Phạm Thị Dung'),
('11B1', 11, 'Nguyễn Văn An')
ON CONFLICT (class_name) DO NOTHING;

-- Mật khẩu chuẩn mã hóa bcrypt cho toàn bộ tài khoản demo: password123
INSERT INTO users (username, password, full_name, role, email) VALUES
('admin', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Hiệu trưởng Trần Quốc Bảo', 'BGH', 'admin@hsu.edu.vn'),
('bgh.admin', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Hiệu phó Nguyễn Văn Minh', 'BGH', 'minh.nv@hsu.edu.vn'),
('gvcn01', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Lê Minh Châu (GVCN 10A1)', 'GVCN', 'chau.lm@hsu.edu.vn'),
('gvcn.10a1', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Lê Minh Châu (GVCN 10A1)', 'GVCN', 'chau.le@hsu.edu.vn'),
('gv01', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Nguyễn Văn An (GV Toán)', 'GV', 'an.nv@hsu.edu.vn'),
('gv.an', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Nguyễn Văn An (GV Toán)', 'GV', 'an.toan@hsu.edu.vn'),
('hs001', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Nguyễn Thị Ánh', 'HS', 'anh.nt@student.hsu.edu.vn'),
('hs.anh', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Nguyễn Thị Ánh', 'HS', 'anh.hs001@student.hsu.edu.vn'),
('ph001', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Nguyễn Thị Hương (PH em Ánh)', 'PH', 'huong.ph@gmail.com'),
('ph.hs0001', '$2a$10$h0PpBO63hUVuW.ZDb7fjSu22y.fPM/kFrDgTXhxW1GH04NGJNzeSS', 'Nguyễn Thị Hương (PH HS001)', 'PH', 'huong.parent@gmail.com')
ON CONFLICT (username) DO NOTHING;

INSERT INTO students (student_code, full_name, gender, dob, class_name, parent_name, parent_phone, gpa, academic_rank, status) VALUES
('HS001', 'Nguyễn Thị Ánh', 'Nữ', '2008-05-12', '10A1', 'Nguyễn Thị Hương', '0901234567', 8.7, 'Tốt', 'ACTIVE'),
('HS002', 'Trần Văn Bảo', 'Nam', '2008-03-22', '10A1', 'Trần Văn Hùng', '0907654321', 6.8, 'Khá', 'ACTIVE'),
('HS003', 'Lê Thị Cẩm', 'Nữ', '2008-11-10', '10A1', 'Lê Văn Tâm', '0912345678', 5.2, 'Đạt', 'ACTIVE'),
('HS004', 'Phạm Hữu Dũng', 'Nam', '2008-01-15', '10A1', 'Phạm Thị Lan', '0922334455', 8.5, 'Tốt', 'ACTIVE'),
('HS005', 'Đặng Thị Giang', 'Nữ', '2008-07-08', '10A2', 'Đặng Văn Nam', '0933445566', 7.2, 'Khá', 'ACTIVE')
ON CONFLICT (student_code) DO NOTHING;

-- Liên kết tài khoản mẫu với hồ sơ học sinh.
UPDATE public.users SET student_profile_code='HS001'
WHERE username='hs.anh' AND role='HS' AND email='anh.hs001@student.hsu.edu.vn'
  AND student_profile_code IS NULL AND EXISTS (SELECT 1 FROM public.students WHERE student_code='HS001');

INSERT INTO parent_students (parent_user_id, student_code, relationship)
SELECT u.id, 'HS001', 'Phụ huynh'
FROM users u
WHERE u.username = 'ph.hs0001'
ON CONFLICT (parent_user_id, student_code) DO NOTHING;

-- Đồng bộ homeroom_teacher_id cho lớp 10A1 theo tài khoản GVCN mẫu
UPDATE school_classes sc
SET homeroom_teacher_id = u.id
FROM users u
WHERE sc.class_name = '10A1'
  AND u.username = 'gvcn01'
  AND sc.homeroom_teacher_id IS NULL
  AND NOT EXISTS (SELECT 1 FROM school_classes assigned WHERE assigned.homeroom_teacher_id = u.id);
-- END PUBLIC DEMO DATA

-- Gắn GVCN khi tên khớp duy nhất và giáo viên chưa phụ trách lớp khác.
WITH candidates AS (
  SELECT sc.id AS class_id, u.id AS teacher_id,
    count(*) OVER (PARTITION BY sc.id) AS teachers_per_class,
    count(*) OVER (PARTITION BY u.id) AS classes_per_teacher
  FROM school_classes sc
  JOIN users u ON u.role = 'GVCN' AND starts_with(u.full_name, sc.gvcn_name)
  WHERE sc.homeroom_teacher_id IS NULL AND NULLIF(btrim(sc.gvcn_name), '') IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM school_classes assigned WHERE assigned.homeroom_teacher_id = u.id)
)
UPDATE school_classes sc SET homeroom_teacher_id = candidates.teacher_id
FROM candidates
WHERE sc.id = candidates.class_id AND teachers_per_class = 1 AND classes_per_teacher = 1;

-- -----------------------------------------------------------------------------
-- MỞ RỘNG CÁC TRƯỜNG HỒ SƠ, NGHIỆP VỤ & BẢNG CÒN THIẾU (PBI-46, PBI-62, PROFILE AVATAR)
-- Đảm bảo chạy idempotent trên cả DB mới lẫn DB Neon Production hiện có.
-- -----------------------------------------------------------------------------

-- 1. Mở rộng bảng users: hỗ trợ cập nhật ảnh đại diện (avatar_url), SĐT, địa chỉ, tiểu sử & thời điểm đăng nhập
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 2. Mở rộng bảng students: bổ sung email, SĐT học sinh, địa chỉ, CCCD/Định danh, ngày nhập học
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS email VARCHAR(120),
  ADD COLUMN IF NOT EXISTS phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS citizen_id VARCHAR(20),
  ADD COLUMN IF NOT EXISTS admission_date DATE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 3. Mở rộng bảng school_classes: phòng học chính, năm học, sĩ số tối đa, mô tả
ALTER TABLE school_classes
  ADD COLUMN IF NOT EXISTS room VARCHAR(50),
  ADD COLUMN IF NOT EXISTS school_year VARCHAR(20),
  ADD COLUMN IF NOT EXISTS max_students INTEGER DEFAULT 45,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 4. Mở rộng bảng subjects: khối áp dụng, tổ bộ môn, môn bắt buộc, mô tả
ALTER TABLE subjects
  ADD COLUMN IF NOT EXISTS grade_level INTEGER,
  ADD COLUMN IF NOT EXISTS department VARCHAR(80),
  ADD COLUMN IF NOT EXISTS is_required BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 5. Mở rộng bảng grade_books: kết quả nhận xét (Đ/CĐ), lời phê GVBM & thời điểm cập nhật
ALTER TABLE grade_books
  ADD COLUMN IF NOT EXISTS comment_result VARCHAR(10),
  ADD COLUMN IF NOT EXISTS teacher_comment TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 6. Mở rộng bảng leave_requests: người duyệt, thời điểm duyệt, ghi chú duyệt & tệp minh chứng
ALTER TABLE leave_requests
  ADD COLUMN IF NOT EXISTS approved_by VARCHAR(100),
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS review_note TEXT,
  ADD COLUMN IF NOT EXISTS attachment_url TEXT;

-- 7. Mở rộng bảng tuitions: hạn đóng học phí (due_date), mô tả khoản thu & timestamps
ALTER TABLE tuitions
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 8. Bảng Đơn phúc khảo điểm (PBI-46 - Lưu trữ PostgreSQL thay vì mảng bộ nhớ)
CREATE TABLE IF NOT EXISTS grade_review_requests (
  id SERIAL PRIMARY KEY,
  student_code VARCHAR(30) NOT NULL,
  student_name VARCHAR(120),
  class_name VARCHAR(30),
  subject_name VARCHAR(100) NOT NULL,
  semester VARCHAR(20),
  school_year VARCHAR(20),
  current_score NUMERIC(4,2),
  expected_score NUMERIC(4,2),
  reason TEXT NOT NULL,
  status VARCHAR(20) DEFAULT 'PENDING',
  reviewer_name VARCHAR(120),
  review_note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

-- 9. Bảng Quản lý Năm học & Học kỳ động (PBI-62 - Thay thế hằng số hardcode trên UI/API)
CREATE TABLE IF NOT EXISTS public.academic_terms (
  id SERIAL PRIMARY KEY,
  school_year VARCHAR(20) NOT NULL,
  semester VARCHAR(10) NOT NULL,
  term_name VARCHAR(80) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_current BOOLEAN DEFAULT FALSE,
  status VARCHAR(20) DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (school_year, semester)
);

-- KAN-179: mỗi thời điểm chỉ có một học kỳ hiện hành.
CREATE UNIQUE INDEX IF NOT EXISTS uq_academic_terms_current
  ON public.academic_terms (is_current) WHERE is_current IS TRUE;

-- Chèn các kỳ mẫu còn thiếu và giữ nguyên kỳ BGH đã kích hoạt khi chạy lại.
WITH sample_terms (school_year, semester, term_name, start_date, end_date, is_default, status) AS (
  VALUES
    ('2024-2025', 'HK1', 'Học kỳ I - Năm học 2024-2025', DATE '2024-09-05', DATE '2025-01-15', FALSE, 'CLOSED'),
    ('2024-2025', 'HK2', 'Học kỳ II - Năm học 2024-2025', DATE '2025-01-20', DATE '2025-05-30', FALSE, 'CLOSED'),
    ('2025-2026', 'HK1', 'Học kỳ I - Năm học 2025-2026', DATE '2025-09-05', DATE '2026-01-15', FALSE, 'CLOSED'),
    ('2025-2026', 'HK2', 'Học kỳ II - Năm học 2025-2026', DATE '2026-01-20', DATE '2026-05-30', FALSE, 'CLOSED'),
    ('2026-2027', 'HK1', 'Học kỳ I - Năm học 2026-2027', DATE '2026-09-05', DATE '2027-01-15', TRUE, 'ACTIVE'),
    ('2026-2027', 'HK2', 'Học kỳ II - Năm học 2026-2027', DATE '2027-01-20', DATE '2027-05-30', FALSE, 'UPCOMING')
), current_term AS (
  SELECT EXISTS (SELECT 1 FROM public.academic_terms WHERE is_current IS TRUE) AS is_set
)
INSERT INTO public.academic_terms (school_year, semester, term_name, start_date, end_date, is_current, status)
SELECT school_year, semester, term_name, start_date, end_date,
  is_default AND NOT is_set,
  CASE WHEN is_default AND is_set THEN 'UPCOMING' ELSE status END
FROM sample_terms CROSS JOIN current_term
ON CONFLICT (school_year, semester) DO NOTHING;

-- KAN-179, Nhóm HTQLLH / Codex, 13/12/2026. Đồng bộ cả CSDL đã khởi tạo.
-- Mỗi câu lệnh dùng cùng ảnh chụp kỳ hiện hành. Không ghi đè dữ liệu lịch sử.
CREATE OR REPLACE FUNCTION public.active_semester() RETURNS varchar
LANGUAGE sql STABLE AS $term$ SELECT semester FROM public.academic_terms WHERE is_current $term$;
CREATE OR REPLACE FUNCTION public.active_school_year() RETURNS varchar
LANGUAGE sql STABLE AS $term$ SELECT school_year FROM public.academic_terms WHERE is_current $term$;
ALTER TABLE public.school_classes ALTER COLUMN school_year SET DEFAULT public.active_school_year();
ALTER TABLE public.grade_books
  ALTER COLUMN semester SET DEFAULT public.active_semester(),
  ALTER COLUMN school_year SET DEFAULT public.active_school_year();
ALTER TABLE public.grade_review_requests
  ALTER COLUMN semester SET DEFAULT public.active_semester(),
  ALTER COLUMN school_year SET DEFAULT public.active_school_year();
ALTER TABLE public.tuitions
  ALTER COLUMN semester SET DEFAULT public.active_semester(),
  ALTER COLUMN school_year SET DEFAULT public.active_school_year();
ALTER TABLE public.grade_book_closures
  ALTER COLUMN semester SET DEFAULT public.active_semester(),
  ALTER COLUMN school_year SET DEFAULT public.active_school_year();
ALTER TABLE public.exams
  ALTER COLUMN semester SET DEFAULT public.active_semester(),
  ALTER COLUMN school_year SET DEFAULT public.active_school_year();

-- KAN-226, Nhóm HTQLLH / Codex, 13/12/2026: chuẩn hóa từng dãy tiết của mẫu cũ 2..6.
-- So khớp môn, giáo viên, phòng và thời lượng mẫu trước khi di chuyển hoặc bỏ bản trùng.
-- Ô đã sửa ở Thứ Hai và dữ liệu ngoài phạm vi seed được giữ nguyên.
DO $schedule_seed_migration$
DECLARE
  table_name text;
  week_filter text;
  affected_class text;
  weekday integer;
  slot_period integer;
  legacy_matches integer;
  canonical_matches integer;
  monday_exists boolean;
  seed_filter text;
BEGIN
  LOCK TABLE public.schedule_templates, public.schedules IN SHARE ROW EXCLUSIVE MODE;
  CREATE TEMP TABLE legacy_seed_slots (day_of_week integer, period integer,
    subject_name text, room text, teacher_name text) ON COMMIT DROP;
  INSERT INTO legacy_seed_slots VALUES
    (2,1,'Toán','P.101','Nguyễn Văn An'),
    (2,2,'Toán','P.101','Nguyễn Văn An'),
    (2,3,'Ngữ văn','P.101','Trần Thị Mai'),
    (2,4,'Tiếng Anh','P.101','Phạm Hồng Nhung'),
    (2,5,'GDKT & Pháp luật','P.101','Lê Minh Châu'),
    (3,1,'Vật lý','P.101','Đỗ Văn Long'),
    (3,2,'Hóa học','P.101','Vũ Thị Hoa'),
    (3,3,'Lịch sử','P.101','Trần Thị Mai'),
    (3,4,'Tin học','Lab 1','Hiệu trưởng Trần Quốc Bảo'),
    (3,5,'Địa lý','P.101','Lê Minh Châu'),
    (4,1,'Ngữ văn','P.101','Trần Thị Mai'),
    (4,2,'Ngữ văn','P.101','Trần Thị Mai'),
    (4,3,'Toán','P.101','Nguyễn Văn An'),
    (4,4,'Tiếng Anh','P.101','Phạm Hồng Nhung'),
    (4,5,'Sinh học','P.101','Vũ Thị Hoa'),
    (5,1,'Toán','P.101','Nguyễn Văn An'),
    (5,2,'Vật lý','P.101','Đỗ Văn Long'),
    (5,3,'Hóa học','P.101','Vũ Thị Hoa'),
    (5,4,'Lịch sử','P.101','Trần Thị Mai'),
    (5,5,'GDKT & Pháp luật','P.101','Lê Minh Châu'),
    (6,1,'Tiếng Anh','P.101','Phạm Hồng Nhung'),
    (6,2,'Tin học','Lab 1','Hiệu trưởng Trần Quốc Bảo'),
    (6,3,'Địa lý','P.101','Lê Minh Châu'),
    (6,4,'Toán','P.101','Nguyễn Văn An'),
    (6,5,'Sinh hoạt lớp','P.101','Lê Minh Châu');
  FOREACH table_name IN ARRAY ARRAY['schedule_templates','schedules'] LOOP
    week_filter := CASE WHEN table_name = 'schedules' THEN 'AND s.week_start = ''2026-11-16''' ELSE '' END;
    seed_filter := CASE WHEN table_name = 'schedules' THEN 'AND s.time_range = ''Tiết '' || s.period' ELSE '' END;
    FOR affected_class IN SELECT unnest(ARRAY['10A1','10A2','11B1','12A1','12A2']) LOOP
      FOR slot_period IN 1..5 LOOP
        EXECUTE format(
          'SELECT count(*) FILTER (WHERE s.day_of_week=t.day_of_week),
                  count(*) FILTER (WHERE s.day_of_week=t.day_of_week-1 AND s.day_of_week BETWEEN 2 AND 5)
           FROM public.%I s JOIN legacy_seed_slots t USING (period, subject_name, room, teacher_name)
           WHERE s.class_id=$1 AND s.period=$2 %s %s', table_name, week_filter, seed_filter)
          INTO legacy_matches, canonical_matches USING affected_class, slot_period;

        IF legacy_matches = 5 THEN
          EXECUTE format(
            'SELECT EXISTS (SELECT 1 FROM public.%I s WHERE s.class_id=$1 AND s.period=$2
              AND s.day_of_week=1 %s)', table_name, week_filter)
            INTO monday_exists USING affected_class, slot_period;

          -- Nếu ô Thứ Hai đã có, giữ ô đó và bỏ đúng hàng seed cũ đang trùng đích.
          IF monday_exists THEN
            EXECUTE format('DELETE FROM public.%I s WHERE s.class_id=$1 AND s.period=$2
              AND s.day_of_week=2 %s', table_name, week_filter) USING affected_class, slot_period;
          END IF;

          -- Dịch theo thứ tăng dần để không va chạm khóa duy nhất của từng ô.
          FOR weekday IN (CASE WHEN monday_exists THEN 3 ELSE 2 END)..6 LOOP
            EXECUTE format('UPDATE public.%I s SET day_of_week=day_of_week-1
              WHERE s.class_id=$1 AND s.period=$2 AND s.day_of_week=$3 %s',
              table_name, week_filter) USING affected_class, slot_period, weekday;
          END LOOP;
        ELSIF canonical_matches = 4 THEN
          -- Có đủ mẫu Thứ Ba đến Thứ Sáu theo chuẩn mới, chỉ bỏ Thứ Bảy nếu đúng bản sao seed của Thứ Sáu.
          EXECUTE format('DELETE FROM public.%I s USING legacy_seed_slots t
            WHERE s.class_id=$1 AND s.period=$2 AND s.day_of_week=6 AND t.day_of_week=6
              AND (s.period,s.subject_name,s.room,s.teacher_name)=(t.period,t.subject_name,t.room,t.teacher_name)
              %s %s', table_name, week_filter, seed_filter) USING affected_class, slot_period;
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;
END
$schedule_seed_migration$;

-- Bổ sung các ô lịch mẫu ngày học còn thiếu từ tuần gần nhất, giữ ô đã được chỉnh sửa.
INSERT INTO schedule_templates (class_id, day_of_week, period, subject_name, teacher_name, room)
SELECT DISTINCT ON (class_id, day_of_week, period)
  class_id, day_of_week, period, subject_name, teacher_name, room
FROM schedules
WHERE subject_name IS NOT NULL AND day_of_week BETWEEN 1 AND 5
ORDER BY class_id, day_of_week, period, week_start DESC
ON CONFLICT (class_id, day_of_week, period) DO NOTHING;

-- KAN-180, Nhóm HTQLLH / Codex, 13/12/2026: thông báo cùng giao dịch ghi chuyên cần.
CREATE OR REPLACE FUNCTION public.notify_unexcused_attendance() RETURNS trigger
LANGUAGE plpgsql AS $attendance_alert$
BEGIN
  -- Nhận cả mã vắng không phép cũ, không gửi lại khi chỉ đổi cách mã hóa.
  IF NEW.status NOT IN ('UNEXCUSED', 'ABSENT', 'ABSENT_NO_PERMISSION', 'ABSENT_UNEXCUSED') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IN ('UNEXCUSED', 'ABSENT', 'ABSENT_NO_PERMISSION', 'ABSENT_UNEXCUSED') THEN RETURN NEW; END IF;
  END IF;
  INSERT INTO public.notifications (title, content, type, sender_role, recipients, related_class)
  SELECT 'Thông báo vắng học không phép',
    concat(NEW.student_name, ' (', NEW.student_code, ') vắng ngày ', NEW.att_date,
      CASE WHEN NEW.period = 0 THEN ' (đầu giờ)' ELSE concat(' (tiết ', NEW.period, ')') END),
    'attendance', 'SYSTEM', array_agg(u.username ORDER BY u.username), NEW.class_name
  FROM public.parent_students ps JOIN public.users u ON u.id = ps.parent_user_id
  WHERE ps.student_code = NEW.student_code AND ps.deleted_at IS NULL AND u.is_active IS NOT FALSE
  HAVING count(*) > 0;
  RETURN NEW;
END
$attendance_alert$;
DROP TRIGGER IF EXISTS trg_attendance_notify_unexcused ON public.attendances;
CREATE TRIGGER trg_attendance_notify_unexcused AFTER INSERT OR UPDATE OF status ON public.attendances
FOR EACH ROW EXECUTE FUNCTION public.notify_unexcused_attendance();
-- END PUBLIC BOOTSTRAP


-- #############################################################################
-- PHẦN II: SCHEMA ENTERPRISE v2 (SCHEMA "v2_enterprise" - 26 BẢNG 3NF + 10 VIEWS)
-- Nguồn: members/member4_Logic_Security/db/schema.v2.sql (giữ nguyên toàn vẹn)
-- Lưu ý: Đặt trong schema "v2_enterprise" để chạy chung 1 file trên PostgreSQL
--        mà không xung đột với 20 bảng v1 ở schema "public".
-- #############################################################################

COMMIT;

CREATE SCHEMA IF NOT EXISTS v2_enterprise;

BEGIN;
SET LOCAL search_path TO v2_enterprise;

-- -----------------------------------------------------------------------------
-- 0. Chặn chạy nhầm lên database còn schema v1 (users.id kiểu integer).
--    CREATE TABLE IF NOT EXISTS sẽ lặng lẽ bỏ qua bảng cũ rồi FK uuid -> int lỗi.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name   = 'users'
      AND column_name  = 'id'
      AND data_type   <> 'uuid'
  ) THEN
    RAISE EXCEPTION 'Phát hiện schema v1 (users.id không phải uuid) trong schema "%". Hãy chạy v2 trên branch/database mới rồi migrate dữ liệu.', current_schema();
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 1. uuidv7(): có sẵn trong pg_catalog từ PG18. Với PG14–17 tạo bản SQL thuần
--    (48 bit Unix ms + bit version 7 + phần ngẫu nhiên của gen_random_uuid()).
--    Phương án khác trên Neon PG<18: CREATE EXTENSION pg_uuidv7 (uuid_generate_v7()).
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'pg_catalog' AND p.proname = 'uuidv7'
  ) THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION uuidv7() RETURNS uuid
      LANGUAGE sql VOLATILE PARALLEL SAFE AS $body$
        SELECT encode(
                 set_bit(
                   set_bit(
                     overlay(uuid_send(gen_random_uuid())
                             PLACING substring(int8send((extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3)
                             FROM 1 FOR 6),
                     52, 1),
                   53, 1),
                 'hex')::uuid
      $body$
    $fn$;
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 2. Hàm dùng chung
-- -----------------------------------------------------------------------------

-- 2.1 updated_at luôn do DB đặt (gắn cho MỌI bảng có cột updated_at ở mục 6).
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 2.2 Ngữ cảnh request do API truyền vào trong transaction (an toàn với PgBouncer
--     transaction mode của Neon vì là biến LOCAL của transaction):
--     SELECT set_config('app.actor_user_id', $1, true),
--            set_config('app.impersonated_by', $2, true),
--            set_config('app.change_reason',  $3, true),
--            set_config('app.request_id',     $4, true);
CREATE OR REPLACE FUNCTION app_actor_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.actor_user_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_impersonator_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.impersonated_by', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_change_reason() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT nullif(btrim(current_setting('app.change_reason', true)), '')
$$;

CREATE OR REPLACE FUNCTION app_request_id() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.request_id', true), '')
$$;

-- 2.3 Bảng audit chỉ được INSERT.
CREATE OR REPLACE FUNCTION forbid_audit_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs là append-only: không cho phép %', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

-- 2.4 Hồ sơ (students/teachers/guardians) chỉ được gắn với tài khoản có role phù hợp.
--     TG_ARGV = danh sách role chấp nhận.
CREATE OR REPLACE FUNCTION enforce_linked_user_role() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM user_roles ur
    WHERE ur.user_id = NEW.user_id
      AND ur.role = ANY (TG_ARGV)
      AND ur.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Tài khoản % phải có một trong các role [%] để gắn vào %',
                    NEW.user_id, array_to_string(TG_ARGV, ', '), TG_TABLE_NAME
      USING ERRCODE = 'check_violation',
            CONSTRAINT = 'ck_' || TG_TABLE_NAME || '_user_role';
  END IF;
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Bảng (theo thứ tự phụ thuộc FK)
-- -----------------------------------------------------------------------------

-- 3.1 users — chỉ thông tin tài khoản/đăng nhập.
CREATE TABLE IF NOT EXISTS users (
  id             uuid        NOT NULL DEFAULT uuidv7(),
  username       text        NOT NULL,
  password_hash  text        NOT NULL,
  full_name      text        NOT NULL,              -- tên hiển thị của tài khoản
  email          text        NULL,
  phone          text        NULL,
  avatar_url     text        NULL,
  status         text        NOT NULL DEFAULT 'ACTIVE',
  last_login_at  timestamptz NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  deleted_at     timestamptz NULL,
  CONSTRAINT pk_users PRIMARY KEY (id),
  CONSTRAINT ck_users_username_format   CHECK (username ~ '^[A-Za-z0-9._-]{3,50}$'),
  CONSTRAINT ck_users_password_hash     CHECK (char_length(password_hash) = 60 AND password_hash ~ '^\$2[aby]\$[0-9]{2}\$'),
  CONSTRAINT ck_users_full_name         CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 100),
  CONSTRAINT ck_users_email_format      CHECK (email IS NULL OR (char_length(email) <= 254 AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  CONSTRAINT ck_users_phone_format      CHECK (phone IS NULL OR phone ~ '^[0-9]{9,11}$'),
  CONSTRAINT ck_users_avatar_url        CHECK (avatar_url IS NULL OR (avatar_url ~ '^https://' AND char_length(avatar_url) <= 2048)),
  CONSTRAINT ck_users_status            CHECK (status IN ('ACTIVE', 'LOCKED', 'DISABLED')),
  CONSTRAINT ck_users_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_users_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_username_active ON users (lower(username)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_active    ON users (lower(email))    WHERE email IS NOT NULL AND deleted_at IS NULL;

-- 3.2 user_roles — M:N tài khoản ↔ role. GVCN KHÔNG là role: suy ra từ homeroom_assignments.
CREATE TABLE IF NOT EXISTS user_roles (
  id          uuid        NOT NULL DEFAULT uuidv7(),
  user_id     uuid        NOT NULL,
  role        text        NOT NULL,
  granted_by  uuid        NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz NULL,
  CONSTRAINT pk_user_roles PRIMARY KEY (id),
  CONSTRAINT fk_user_roles_user_id    FOREIGN KEY (user_id)    REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_user_roles_granted_by FOREIGN KEY (granted_by) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT ck_user_roles_role       CHECK (role IN ('ADMIN', 'BGH', 'GV', 'HS', 'PH')),
  CONSTRAINT ck_user_roles_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_user_roles_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_user_roles_user_id    ON user_roles (user_id);
CREATE INDEX IF NOT EXISTS ix_user_roles_granted_by ON user_roles (granted_by);
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_roles_user_role_active ON user_roles (user_id, role) WHERE deleted_at IS NULL;

-- 3.3 school_years — năm học.
CREATE TABLE IF NOT EXISTS school_years (
  id          uuid        NOT NULL DEFAULT uuidv7(),
  code        text        NOT NULL,                 -- '2025-2026'
  start_date  date        NOT NULL,
  end_date    date        NOT NULL,
  status      text        NOT NULL DEFAULT 'PLANNING',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz NULL,
  CONSTRAINT pk_school_years PRIMARY KEY (id),
  CONSTRAINT ck_school_years_code_format CHECK (
    CASE WHEN code ~ '^[0-9]{4}-[0-9]{4}$'
         THEN substr(code, 6, 4)::int = substr(code, 1, 4)::int + 1
         ELSE false END),
  CONSTRAINT ck_school_years_dates  CHECK (start_date < end_date),
  CONSTRAINT ck_school_years_status CHECK (status IN ('PLANNING', 'ACTIVE', 'CLOSED')),
  CONSTRAINT ck_school_years_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_school_years_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_school_years_code_active   ON school_years (code)   WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_school_years_single_active ON school_years (status) WHERE status = 'ACTIVE' AND deleted_at IS NULL;

-- 3.4 semesters — học kỳ (HK1/HK2) thuộc một năm học.
CREATE TABLE IF NOT EXISTS semesters (
  id              uuid        NOT NULL DEFAULT uuidv7(),
  school_year_id  uuid        NOT NULL,
  term_no         smallint    NOT NULL,
  code            text        GENERATED ALWAYS AS (CASE term_no WHEN 1 THEN 'HK1' WHEN 2 THEN 'HK2' END) STORED,
  start_date      date        NULL,
  end_date        date        NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz NULL,
  CONSTRAINT pk_semesters PRIMARY KEY (id),
  CONSTRAINT fk_semesters_school_year_id FOREIGN KEY (school_year_id) REFERENCES school_years (id) ON DELETE RESTRICT,
  CONSTRAINT uq_semesters_id_school_year UNIQUE (id, school_year_id),   -- đích cho FK ghép
  CONSTRAINT ck_semesters_term_no CHECK (term_no IN (1, 2)),
  CONSTRAINT ck_semesters_dates   CHECK (start_date IS NULL OR end_date IS NULL OR start_date < end_date),
  CONSTRAINT ck_semesters_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_semesters_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_semesters_school_year_id ON semesters (school_year_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_semesters_year_term_active ON semesters (school_year_id, term_no) WHERE deleted_at IS NULL;

-- 3.5 subjects — môn học. evaluation_mode theo TT22 (cho điểm / nhận xét).
CREATE TABLE IF NOT EXISTS subjects (
  id               uuid        NOT NULL DEFAULT uuidv7(),
  code             text        NOT NULL,
  name             text        NOT NULL,
  evaluation_mode  text        NOT NULL DEFAULT 'SCORE',
  credits          smallint    NOT NULL DEFAULT 1,     -- giữ cho chính sách GPA hiện tại của code
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz NULL,
  CONSTRAINT pk_subjects PRIMARY KEY (id),
  CONSTRAINT ck_subjects_code_format     CHECK (code ~ '^[A-Z][A-Z0-9_]{1,19}$'),
  CONSTRAINT ck_subjects_name            CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  CONSTRAINT ck_subjects_evaluation_mode CHECK (evaluation_mode IN ('SCORE', 'COMMENT')),
  CONSTRAINT ck_subjects_credits         CHECK (credits BETWEEN 1 AND 10),
  CONSTRAINT ck_subjects_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_subjects_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_subjects_code_active ON subjects (code)        WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_subjects_name_active ON subjects (lower(name)) WHERE deleted_at IS NULL;

-- 3.6 assessment_components — danh mục tham chiếu TT22: TX (hệ số 1), GK (2), CK (3).
CREATE TABLE IF NOT EXISTS assessment_components (
  id                uuid        NOT NULL DEFAULT uuidv7(),
  code              text        NOT NULL,
  name              text        NOT NULL,
  weight            smallint    NOT NULL,
  max_per_semester  smallint    NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_assessment_components PRIMARY KEY (id),
  CONSTRAINT uq_assessment_components_code UNIQUE (code),          -- đích FK (không partial)
  CONSTRAINT ck_assessment_components_code   CHECK (code IN ('TX', 'GK', 'CK')),
  CONSTRAINT ck_assessment_components_weight CHECK (weight BETWEEN 1 AND 3),
  CONSTRAINT ck_assessment_components_max    CHECK (max_per_semester IS NULL OR max_per_semester >= 1),
  CONSTRAINT ck_assessment_components_updated_after_created CHECK (updated_at >= created_at)
);

-- 3.7 grade_subjects — môn nào học ở khối nào, bao nhiêu tiết/năm (quyết định số ĐĐGtx).
CREATE TABLE IF NOT EXISTS grade_subjects (
  id                uuid        NOT NULL DEFAULT uuidv7(),
  grade_level       smallint    NOT NULL,
  subject_id        uuid        NOT NULL,
  periods_per_year  smallint    NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz NULL,
  CONSTRAINT pk_grade_subjects PRIMARY KEY (id),
  CONSTRAINT fk_grade_subjects_subject_id FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT,
  CONSTRAINT ck_grade_subjects_grade_level CHECK (grade_level BETWEEN 6 AND 12),
  CONSTRAINT ck_grade_subjects_periods     CHECK (periods_per_year BETWEEN 1 AND 400),
  CONSTRAINT ck_grade_subjects_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_grade_subjects_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_grade_subjects_subject_id ON grade_subjects (subject_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_subjects_level_subject_active ON grade_subjects (grade_level, subject_id) WHERE deleted_at IS NULL;

-- 3.8 teachers — hồ sơ cán bộ/giáo viên (1-1 với users; tên dùng users.full_name).
CREATE TABLE IF NOT EXISTS teachers (
  id                         uuid        NOT NULL DEFAULT uuidv7(),
  user_id                    uuid        NOT NULL,
  staff_code                 text        NOT NULL,
  specialization_subject_id  uuid        NULL,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  deleted_at                 timestamptz NULL,
  CONSTRAINT pk_teachers PRIMARY KEY (id),
  CONSTRAINT fk_teachers_user_id                   FOREIGN KEY (user_id)                   REFERENCES users (id)    ON DELETE RESTRICT,
  CONSTRAINT fk_teachers_specialization_subject_id FOREIGN KEY (specialization_subject_id) REFERENCES subjects (id) ON DELETE RESTRICT,
  CONSTRAINT ck_teachers_staff_code CHECK (staff_code ~ '^[A-Z0-9][A-Z0-9_-]{1,29}$'),
  CONSTRAINT ck_teachers_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_teachers_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_teachers_user_id                   ON teachers (user_id);
CREATE INDEX IF NOT EXISTS ix_teachers_specialization_subject_id ON teachers (specialization_subject_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_teachers_user_id_active    ON teachers (user_id)    WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_teachers_staff_code_active ON teachers (staff_code) WHERE deleted_at IS NULL;

-- 3.9 students — hồ sơ học sinh; student_code là khóa nghiệp vụ bất biến (PBI-45/40).
CREATE TABLE IF NOT EXISTS students (
  id              uuid        NOT NULL DEFAULT uuidv7(),
  student_code    text        NOT NULL,
  user_id         uuid        NULL,                 -- tài khoản HS (PBI-45)
  national_id     text        NULL,                 -- số định danh cá nhân 12 số (dữ liệu nhạy cảm)
  full_name       text        NOT NULL,
  gender          text        NULL,
  date_of_birth   date        NULL,
  photo_url       text        NULL,
  address         text        NULL,
  admission_date  date        NULL,
  status          text        NOT NULL DEFAULT 'ACTIVE',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz NULL,
  CONSTRAINT pk_students PRIMARY KEY (id),
  CONSTRAINT uq_students_student_code UNIQUE (student_code),   -- không tái sử dụng kể cả khi xóa mềm
  CONSTRAINT uq_students_national_id  UNIQUE (national_id),
  CONSTRAINT fk_students_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT ck_students_student_code CHECK (student_code ~ '^[A-Z0-9][A-Z0-9_-]{1,29}$'),
  CONSTRAINT ck_students_national_id  CHECK (national_id IS NULL OR national_id ~ '^[0-9]{12}$'),
  CONSTRAINT ck_students_full_name    CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 100),
  CONSTRAINT ck_students_gender       CHECK (gender IS NULL OR gender IN ('NAM', 'NU')),
  CONSTRAINT ck_students_date_of_birth CHECK (date_of_birth IS NULL OR date_of_birth >= DATE '1990-01-01'),
  CONSTRAINT ck_students_photo_url    CHECK (photo_url IS NULL OR (photo_url ~ '^https://' AND char_length(photo_url) <= 2048)),
  CONSTRAINT ck_students_status       CHECK (status IN ('ACTIVE', 'INACTIVE', 'TRANSFERRED', 'GRADUATED', 'DROPPED')),
  CONSTRAINT ck_students_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_students_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_students_user_id ON students (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_students_user_id_active ON students (user_id) WHERE user_id IS NOT NULL AND deleted_at IS NULL;

-- 3.10 guardians — phụ huynh/người giám hộ (có thể chưa có tài khoản).
CREATE TABLE IF NOT EXISTS guardians (
  id          uuid        NOT NULL DEFAULT uuidv7(),
  user_id     uuid        NULL,
  full_name   text        NOT NULL,
  phone       text        NULL,
  email       text        NULL,
  occupation  text        NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz NULL,
  CONSTRAINT pk_guardians PRIMARY KEY (id),
  CONSTRAINT fk_guardians_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT ck_guardians_full_name CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 100),
  CONSTRAINT ck_guardians_phone     CHECK (phone IS NULL OR phone ~ '^[0-9]{9,11}$'),
  CONSTRAINT ck_guardians_email     CHECK (email IS NULL OR email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  CONSTRAINT ck_guardians_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_guardians_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_guardians_user_id ON guardians (user_id);
CREATE INDEX IF NOT EXISTS ix_guardians_phone   ON guardians (phone) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_guardians_user_id_active ON guardians (user_id) WHERE user_id IS NOT NULL AND deleted_at IS NULL;

-- 3.11 student_guardians — M:N học sinh ↔ phụ huynh (1 PH nhiều con).
CREATE TABLE IF NOT EXISTS student_guardians (
  id                  uuid        NOT NULL DEFAULT uuidv7(),
  student_id          uuid        NOT NULL,
  guardian_id         uuid        NOT NULL,
  relationship        text        NOT NULL,
  is_primary_contact  boolean     NOT NULL DEFAULT false,
  can_view_records    boolean     NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz NULL,
  CONSTRAINT pk_student_guardians PRIMARY KEY (id),
  CONSTRAINT fk_student_guardians_student_id  FOREIGN KEY (student_id)  REFERENCES students (id)  ON DELETE RESTRICT,
  CONSTRAINT fk_student_guardians_guardian_id FOREIGN KEY (guardian_id) REFERENCES guardians (id) ON DELETE RESTRICT,
  CONSTRAINT ck_student_guardians_relationship CHECK (relationship IN ('CHA', 'ME', 'NGUOI_GIAM_HO', 'KHAC')),
  CONSTRAINT ck_student_guardians_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_student_guardians_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_student_guardians_student_id  ON student_guardians (student_id);
CREATE INDEX IF NOT EXISTS ix_student_guardians_guardian_id ON student_guardians (guardian_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_student_guardians_pair_active    ON student_guardians (student_id, guardian_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_student_guardians_primary_active ON student_guardians (student_id) WHERE is_primary_contact AND deleted_at IS NULL;

-- 3.12 classes — lớp gắn với một năm học (tên '10A1' lặp lại mỗi năm).
CREATE TABLE IF NOT EXISTS classes (
  id              uuid        NOT NULL DEFAULT uuidv7(),
  school_year_id  uuid        NOT NULL,
  grade_level     smallint    NOT NULL,
  name            text        NOT NULL,
  room            text        NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz NULL,
  CONSTRAINT pk_classes PRIMARY KEY (id),
  CONSTRAINT fk_classes_school_year_id FOREIGN KEY (school_year_id) REFERENCES school_years (id) ON DELETE RESTRICT,
  CONSTRAINT uq_classes_id_school_year UNIQUE (id, school_year_id),     -- đích cho FK ghép
  CONSTRAINT ck_classes_grade_level CHECK (grade_level BETWEEN 6 AND 12),
  CONSTRAINT ck_classes_name        CHECK (char_length(name) BETWEEN 1 AND 30 AND name = btrim(name)),
  CONSTRAINT ck_classes_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_classes_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_classes_school_year_id ON classes (school_year_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_classes_year_name_active ON classes (school_year_id, lower(name)) WHERE deleted_at IS NULL;

-- 3.13 homeroom_assignments — GVCN (thay school_classes.gvcn_name).
CREATE TABLE IF NOT EXISTS homeroom_assignments (
  id              uuid        NOT NULL DEFAULT uuidv7(),
  class_id        uuid        NOT NULL,
  school_year_id  uuid        NOT NULL,
  teacher_id      uuid        NOT NULL,
  start_date      date        NOT NULL DEFAULT current_date,
  end_date        date        NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz NULL,
  CONSTRAINT pk_homeroom_assignments PRIMARY KEY (id),
  CONSTRAINT fk_homeroom_assignments_class FOREIGN KEY (class_id, school_year_id) REFERENCES classes (id, school_year_id) ON DELETE RESTRICT,
  CONSTRAINT fk_homeroom_assignments_teacher_id FOREIGN KEY (teacher_id) REFERENCES teachers (id) ON DELETE RESTRICT,
  CONSTRAINT ck_homeroom_assignments_dates CHECK (end_date IS NULL OR end_date >= start_date),
  CONSTRAINT ck_homeroom_assignments_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_homeroom_assignments_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_homeroom_assignments_class      ON homeroom_assignments (class_id, school_year_id);
CREATE INDEX IF NOT EXISTS ix_homeroom_assignments_teacher_id ON homeroom_assignments (teacher_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_homeroom_assignments_class_current
  ON homeroom_assignments (class_id) WHERE end_date IS NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_homeroom_assignments_teacher_year_current
  ON homeroom_assignments (teacher_id, school_year_id) WHERE end_date IS NULL AND deleted_at IS NULL;

-- 3.14 enrollments — HS thuộc lớp nào trong năm học (thay students.class_name).
CREATE TABLE IF NOT EXISTS enrollments (
  id              uuid        NOT NULL DEFAULT uuidv7(),
  student_id      uuid        NOT NULL,
  class_id        uuid        NOT NULL,
  school_year_id  uuid        NOT NULL,
  enrolled_on     date        NOT NULL DEFAULT current_date,
  left_on         date        NULL,
  status          text        NOT NULL DEFAULT 'ACTIVE',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz NULL,
  CONSTRAINT pk_enrollments PRIMARY KEY (id),
  CONSTRAINT fk_enrollments_student_id FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE RESTRICT,
  CONSTRAINT fk_enrollments_class FOREIGN KEY (class_id, school_year_id) REFERENCES classes (id, school_year_id) ON DELETE RESTRICT,
  CONSTRAINT uq_enrollments_id_class UNIQUE (id, class_id),            -- đích cho FK ghép
  CONSTRAINT ck_enrollments_status CHECK (status IN ('ACTIVE', 'TRANSFERRED', 'COMPLETED', 'DROPPED')),
  CONSTRAINT ck_enrollments_left_on CHECK ((status = 'ACTIVE') = (left_on IS NULL) AND (left_on IS NULL OR left_on >= enrolled_on)),
  CONSTRAINT ck_enrollments_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_enrollments_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_enrollments_student_id ON enrollments (student_id);
CREATE INDEX IF NOT EXISTS ix_enrollments_class      ON enrollments (class_id, school_year_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_enrollments_student_year_active
  ON enrollments (student_id, school_year_id) WHERE status = 'ACTIVE' AND deleted_at IS NULL;

-- 3.15 teaching_assignments — phân công giảng dạy (PBI-56).
CREATE TABLE IF NOT EXISTS teaching_assignments (
  id              uuid        NOT NULL DEFAULT uuidv7(),
  teacher_id      uuid        NOT NULL,
  class_id        uuid        NOT NULL,
  subject_id      uuid        NOT NULL,
  school_year_id  uuid        NOT NULL,
  semester_id     uuid        NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz NULL,
  CONSTRAINT pk_teaching_assignments PRIMARY KEY (id),
  CONSTRAINT fk_teaching_assignments_teacher_id FOREIGN KEY (teacher_id) REFERENCES teachers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_teaching_assignments_class    FOREIGN KEY (class_id, school_year_id)    REFERENCES classes (id, school_year_id)   ON DELETE RESTRICT,
  CONSTRAINT fk_teaching_assignments_subject_id FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT,
  CONSTRAINT fk_teaching_assignments_semester FOREIGN KEY (semester_id, school_year_id) REFERENCES semesters (id, school_year_id) ON DELETE RESTRICT,
  CONSTRAINT ck_teaching_assignments_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_teaching_assignments_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_teaching_assignments_teacher_id ON teaching_assignments (teacher_id);
CREATE INDEX IF NOT EXISTS ix_teaching_assignments_class      ON teaching_assignments (class_id, school_year_id);
CREATE INDEX IF NOT EXISTS ix_teaching_assignments_subject_id ON teaching_assignments (subject_id);
CREATE INDEX IF NOT EXISTS ix_teaching_assignments_semester   ON teaching_assignments (semester_id, school_year_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_teaching_assignments_teacher_class_subject_term
  ON teaching_assignments (teacher_id, class_id, subject_id, school_year_id, semester_id) WHERE deleted_at IS NULL;

-- 3.16 gradebooks — sổ điểm theo (lớp, môn, học kỳ): DRAFT→SUBMITTED→APPROVED→LOCKED (PBI-65).
CREATE TABLE IF NOT EXISTS gradebooks (
  id              uuid        NOT NULL DEFAULT uuidv7(),
  class_id        uuid        NOT NULL,
  subject_id      uuid        NOT NULL,
  school_year_id  uuid        NOT NULL,
  semester_id     uuid        NOT NULL,
  status          text        NOT NULL DEFAULT 'DRAFT',
  submitted_at    timestamptz NULL,
  submitted_by    uuid        NULL,
  approved_at     timestamptz NULL,
  approved_by     uuid        NULL,
  locked_at       timestamptz NULL,
  locked_by       uuid        NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz NULL,
  CONSTRAINT pk_gradebooks PRIMARY KEY (id),
  CONSTRAINT fk_gradebooks_class      FOREIGN KEY (class_id, school_year_id)    REFERENCES classes (id, school_year_id)   ON DELETE RESTRICT,
  CONSTRAINT fk_gradebooks_subject_id FOREIGN KEY (subject_id)                  REFERENCES subjects (id)                  ON DELETE RESTRICT,
  CONSTRAINT fk_gradebooks_semester   FOREIGN KEY (semester_id, school_year_id) REFERENCES semesters (id, school_year_id) ON DELETE RESTRICT,
  CONSTRAINT fk_gradebooks_submitted_by FOREIGN KEY (submitted_by) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gradebooks_approved_by  FOREIGN KEY (approved_by)  REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gradebooks_locked_by    FOREIGN KEY (locked_by)    REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT uq_gradebooks_id_class UNIQUE (id, class_id),              -- đích cho FK ghép
  CONSTRAINT ck_gradebooks_status    CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'LOCKED')),
  CONSTRAINT ck_gradebooks_submitted CHECK ((status = 'DRAFT') = (submitted_at IS NULL) AND (submitted_at IS NULL) = (submitted_by IS NULL)),
  CONSTRAINT ck_gradebooks_approved  CHECK ((status IN ('APPROVED', 'LOCKED')) = (approved_at IS NOT NULL) AND (approved_at IS NULL) = (approved_by IS NULL)),
  CONSTRAINT ck_gradebooks_locked    CHECK ((status = 'LOCKED') = (locked_at IS NOT NULL) AND (locked_at IS NULL) = (locked_by IS NULL)),
  CONSTRAINT ck_gradebooks_timeline  CHECK ((approved_at IS NULL OR approved_at >= submitted_at) AND (locked_at IS NULL OR locked_at >= approved_at)),
  CONSTRAINT ck_gradebooks_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_gradebooks_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_gradebooks_class        ON gradebooks (class_id, school_year_id);
CREATE INDEX IF NOT EXISTS ix_gradebooks_subject_id   ON gradebooks (subject_id);
CREATE INDEX IF NOT EXISTS ix_gradebooks_semester     ON gradebooks (semester_id, school_year_id);
CREATE INDEX IF NOT EXISTS ix_gradebooks_submitted_by ON gradebooks (submitted_by);
CREATE INDEX IF NOT EXISTS ix_gradebooks_approved_by  ON gradebooks (approved_by);
CREATE INDEX IF NOT EXISTS ix_gradebooks_locked_by    ON gradebooks (locked_by);
CREATE INDEX IF NOT EXISTS ix_gradebooks_status_active ON gradebooks (status, semester_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_gradebooks_class_subject_semester_active
  ON gradebooks (class_id, subject_id, semester_id) WHERE deleted_at IS NULL;

-- 3.17 score_entries — mỗi đầu điểm một dòng (TX#1..n, GK, CK) — 1NF thật.
CREATE TABLE IF NOT EXISTS score_entries (
  id              uuid         NOT NULL DEFAULT uuidv7(),
  gradebook_id    uuid         NOT NULL,
  enrollment_id   uuid         NOT NULL,
  class_id        uuid         NOT NULL,          -- chỉ để ràng buộc HS thuộc đúng lớp của sổ điểm
  component_code  text         NOT NULL,
  sequence_no     smallint     NOT NULL DEFAULT 1,
  score           numeric(3,1) NULL,
  comment_result  text         NULL,
  is_makeup       boolean      NOT NULL DEFAULT false,
  note            text         NULL,
  entered_by      uuid         NOT NULL,
  updated_by      uuid         NULL,
  created_at      timestamptz  NOT NULL DEFAULT now(),
  updated_at      timestamptz  NOT NULL DEFAULT now(),
  deleted_at      timestamptz  NULL,
  CONSTRAINT pk_score_entries PRIMARY KEY (id),
  CONSTRAINT fk_score_entries_gradebook  FOREIGN KEY (gradebook_id, class_id)  REFERENCES gradebooks (id, class_id)  ON DELETE RESTRICT,
  CONSTRAINT fk_score_entries_enrollment FOREIGN KEY (enrollment_id, class_id) REFERENCES enrollments (id, class_id) ON DELETE RESTRICT,
  CONSTRAINT fk_score_entries_component_code FOREIGN KEY (component_code) REFERENCES assessment_components (code) ON DELETE RESTRICT,
  CONSTRAINT fk_score_entries_entered_by FOREIGN KEY (entered_by) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_score_entries_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT ck_score_entries_score          CHECK (score IS NULL OR score BETWEEN 0 AND 10),
  CONSTRAINT ck_score_entries_comment_result CHECK (comment_result IS NULL OR comment_result IN ('DAT', 'CHUA_DAT')),
  CONSTRAINT ck_score_entries_one_value      CHECK (num_nonnulls(score, comment_result) = 1),
  CONSTRAINT ck_score_entries_sequence_no    CHECK (sequence_no BETWEEN 1 AND 9 AND (component_code = 'TX' OR sequence_no = 1)),
  CONSTRAINT ck_score_entries_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_score_entries_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_score_entries_gradebook      ON score_entries (gradebook_id, class_id);
CREATE INDEX IF NOT EXISTS ix_score_entries_enrollment     ON score_entries (enrollment_id, class_id);
CREATE INDEX IF NOT EXISTS ix_score_entries_component_code ON score_entries (component_code);
CREATE INDEX IF NOT EXISTS ix_score_entries_entered_by     ON score_entries (entered_by);
CREATE INDEX IF NOT EXISTS ix_score_entries_updated_by     ON score_entries (updated_by);
CREATE UNIQUE INDEX IF NOT EXISTS uq_score_entries_slot_active
  ON score_entries (gradebook_id, enrollment_id, component_code, sequence_no) WHERE deleted_at IS NULL;

-- 3.18 subject_term_results — ảnh chụp ĐTBmhk khi sổ điểm LOCKED (dữ liệu học bạ chính thức).
CREATE TABLE IF NOT EXISTS subject_term_results (
  id              uuid         NOT NULL DEFAULT uuidv7(),
  gradebook_id    uuid         NOT NULL,
  enrollment_id   uuid         NOT NULL,
  class_id        uuid         NOT NULL,
  average_score   numeric(3,1) NULL,
  comment_result  text         NULL,
  computed_at     timestamptz  NOT NULL DEFAULT now(),
  created_at      timestamptz  NOT NULL DEFAULT now(),
  updated_at      timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT pk_subject_term_results PRIMARY KEY (id),
  CONSTRAINT fk_subject_term_results_gradebook  FOREIGN KEY (gradebook_id, class_id)  REFERENCES gradebooks (id, class_id)  ON DELETE RESTRICT,
  CONSTRAINT fk_subject_term_results_enrollment FOREIGN KEY (enrollment_id, class_id) REFERENCES enrollments (id, class_id) ON DELETE RESTRICT,
  CONSTRAINT uq_subject_term_results_gradebook_enrollment UNIQUE (gradebook_id, enrollment_id),
  CONSTRAINT ck_subject_term_results_average CHECK (average_score IS NULL OR average_score BETWEEN 0 AND 10),
  CONSTRAINT ck_subject_term_results_comment CHECK (comment_result IS NULL OR comment_result IN ('DAT', 'CHUA_DAT')),
  CONSTRAINT ck_subject_term_results_updated_after_created CHECK (updated_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_subject_term_results_gradebook  ON subject_term_results (gradebook_id, class_id);
CREATE INDEX IF NOT EXISTS ix_subject_term_results_enrollment ON subject_term_results (enrollment_id, class_id);

-- 3.19 student_term_results — kết quả học tập/rèn luyện theo HK1/HK2/CN (thay students.gpa/academic_rank).
CREATE TABLE IF NOT EXISTS student_term_results (
  id                        uuid         NOT NULL DEFAULT uuidv7(),
  enrollment_id             uuid         NOT NULL,
  term_code                 text         NOT NULL,
  average_score             numeric(3,1) NULL,          -- GPA theo chính sách hiện tại của code (tùy chọn)
  academic_result_computed  text         NULL,
  academic_result           text         NULL,          -- sau cứu xét / kiểm tra lại
  conduct_result            text         NULL,          -- rèn luyện: đánh giá của GVCN
  conduct_comment           text         NULL,
  absences_excused          smallint     NULL,
  absences_unexcused        smallint     NULL,
  award                     text         NULL,
  evaluated_by              uuid         NULL,
  finalized_at              timestamptz  NULL,
  finalized_by              uuid         NULL,
  created_at                timestamptz  NOT NULL DEFAULT now(),
  updated_at                timestamptz  NOT NULL DEFAULT now(),
  deleted_at                timestamptz  NULL,
  CONSTRAINT pk_student_term_results PRIMARY KEY (id),
  CONSTRAINT fk_student_term_results_enrollment_id FOREIGN KEY (enrollment_id) REFERENCES enrollments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_student_term_results_evaluated_by  FOREIGN KEY (evaluated_by)  REFERENCES users (id)       ON DELETE RESTRICT,
  CONSTRAINT fk_student_term_results_finalized_by  FOREIGN KEY (finalized_by)  REFERENCES users (id)       ON DELETE RESTRICT,
  CONSTRAINT ck_student_term_results_term_code CHECK (term_code IN ('HK1', 'HK2', 'CN')),
  CONSTRAINT ck_student_term_results_average   CHECK (average_score IS NULL OR average_score BETWEEN 0 AND 10),
  CONSTRAINT ck_student_term_results_levels    CHECK (
        (academic_result_computed IS NULL OR academic_result_computed IN ('TOT', 'KHA', 'DAT', 'CHUA_DAT'))
    AND (academic_result          IS NULL OR academic_result          IN ('TOT', 'KHA', 'DAT', 'CHUA_DAT'))
    AND (conduct_result           IS NULL OR conduct_result           IN ('TOT', 'KHA', 'DAT', 'CHUA_DAT'))),
  CONSTRAINT ck_student_term_results_absences  CHECK (coalesce(absences_excused, 0) >= 0 AND coalesce(absences_unexcused, 0) >= 0),
  CONSTRAINT ck_student_term_results_award     CHECK (award IS NULL OR award IN ('XUAT_SAC', 'GIOI')),
  CONSTRAINT ck_student_term_results_finalized CHECK ((finalized_at IS NULL) = (finalized_by IS NULL)
                                                      AND (finalized_at IS NULL OR (academic_result IS NOT NULL AND conduct_result IS NOT NULL))),
  CONSTRAINT ck_student_term_results_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_student_term_results_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_student_term_results_enrollment_id ON student_term_results (enrollment_id);
CREATE INDEX IF NOT EXISTS ix_student_term_results_evaluated_by  ON student_term_results (evaluated_by);
CREATE INDEX IF NOT EXISTS ix_student_term_results_finalized_by  ON student_term_results (finalized_by);
CREATE UNIQUE INDEX IF NOT EXISTS uq_student_term_results_enrollment_term_active
  ON student_term_results (enrollment_id, term_code) WHERE deleted_at IS NULL;

-- 3.20 leave_requests — đơn xin nghỉ (PH/HS gửi, GVCN duyệt).
CREATE TABLE IF NOT EXISTS leave_requests (
  id              uuid        NOT NULL DEFAULT uuidv7(),
  student_id      uuid        NOT NULL,
  submitted_by    uuid        NOT NULL,
  from_date       date        NOT NULL,
  to_date         date        NOT NULL,
  from_session    text        NULL,
  to_session      text        NULL,
  reason          text        NOT NULL,
  attachment_url  text        NULL,
  status          text        NOT NULL DEFAULT 'PENDING',
  reviewed_by     uuid        NULL,
  reviewed_at     timestamptz NULL,
  review_note     text        NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz NULL,
  CONSTRAINT pk_leave_requests PRIMARY KEY (id),
  CONSTRAINT fk_leave_requests_student_id   FOREIGN KEY (student_id)   REFERENCES students (id) ON DELETE RESTRICT,
  CONSTRAINT fk_leave_requests_submitted_by FOREIGN KEY (submitted_by) REFERENCES users (id)    ON DELETE RESTRICT,
  CONSTRAINT fk_leave_requests_reviewed_by  FOREIGN KEY (reviewed_by)  REFERENCES users (id)    ON DELETE RESTRICT,
  CONSTRAINT ck_leave_requests_dates    CHECK (from_date <= to_date),
  CONSTRAINT ck_leave_requests_sessions CHECK ((from_session IS NULL OR from_session IN ('SANG', 'CHIEU'))
                                           AND (to_session   IS NULL OR to_session   IN ('SANG', 'CHIEU'))),
  CONSTRAINT ck_leave_requests_reason   CHECK (char_length(btrim(reason)) BETWEEN 5 AND 2000),
  CONSTRAINT ck_leave_requests_attachment_url CHECK (attachment_url IS NULL OR (attachment_url ~ '^https://' AND char_length(attachment_url) <= 2048)),
  CONSTRAINT ck_leave_requests_status   CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  CONSTRAINT ck_leave_requests_review   CHECK ((status IN ('APPROVED', 'REJECTED')) = (reviewed_at IS NOT NULL)
                                           AND (reviewed_at IS NULL) = (reviewed_by IS NULL)
                                           AND (status <> 'REJECTED' OR char_length(btrim(coalesce(review_note, ''))) > 0)),
  CONSTRAINT ck_leave_requests_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_leave_requests_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_leave_requests_student_id   ON leave_requests (student_id);
CREATE INDEX IF NOT EXISTS ix_leave_requests_submitted_by ON leave_requests (submitted_by);
CREATE INDEX IF NOT EXISTS ix_leave_requests_reviewed_by  ON leave_requests (reviewed_by);
CREATE INDEX IF NOT EXISTS ix_leave_requests_pending      ON leave_requests (created_at) WHERE status = 'PENDING' AND deleted_at IS NULL;

-- 3.21 attendance_records — điểm danh theo HS/ngày/buổi.
CREATE TABLE IF NOT EXISTS attendance_records (
  id                uuid        NOT NULL DEFAULT uuidv7(),
  enrollment_id     uuid        NOT NULL,
  class_id          uuid        NOT NULL,
  attendance_date   date        NOT NULL,
  session           text        NOT NULL DEFAULT 'SANG',
  status            text        NOT NULL,
  leave_request_id  uuid        NULL,
  note              text        NULL,
  recorded_by       uuid        NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz NULL,
  CONSTRAINT pk_attendance_records PRIMARY KEY (id),
  CONSTRAINT fk_attendance_records_enrollment FOREIGN KEY (enrollment_id, class_id) REFERENCES enrollments (id, class_id) ON DELETE RESTRICT,
  CONSTRAINT fk_attendance_records_leave_request_id FOREIGN KEY (leave_request_id) REFERENCES leave_requests (id) ON DELETE RESTRICT,
  CONSTRAINT fk_attendance_records_recorded_by FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT ck_attendance_records_session CHECK (session IN ('SANG', 'CHIEU')),
  CONSTRAINT ck_attendance_records_status  CHECK (status IN ('PRESENT', 'ABSENT_EXCUSED', 'ABSENT_UNEXCUSED', 'LATE')),
  CONSTRAINT ck_attendance_records_excused CHECK ((leave_request_id IS NULL OR status = 'ABSENT_EXCUSED')
                                               AND (status <> 'ABSENT_EXCUSED' OR leave_request_id IS NOT NULL
                                                    OR char_length(btrim(coalesce(note, ''))) > 0)),
  CONSTRAINT ck_attendance_records_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_attendance_records_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_attendance_records_enrollment       ON attendance_records (enrollment_id, class_id);
CREATE INDEX IF NOT EXISTS ix_attendance_records_leave_request_id ON attendance_records (leave_request_id);
CREATE INDEX IF NOT EXISTS ix_attendance_records_recorded_by      ON attendance_records (recorded_by);
CREATE INDEX IF NOT EXISTS ix_attendance_records_class_date       ON attendance_records (class_id, attendance_date) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_records_slot_active
  ON attendance_records (enrollment_id, attendance_date, session) WHERE deleted_at IS NULL;

-- 3.22 tuition_invoices / tuition_payments — học phí (trạng thái thanh toán suy ra trong view).
CREATE TABLE IF NOT EXISTS tuition_invoices (
  id           uuid          NOT NULL DEFAULT uuidv7(),
  student_id   uuid          NOT NULL,
  semester_id  uuid          NOT NULL,
  amount_due   numeric(12,2) NOT NULL,
  due_date     date          NULL,
  status       text          NOT NULL DEFAULT 'ISSUED',
  note         text          NULL,
  created_at   timestamptz   NOT NULL DEFAULT now(),
  updated_at   timestamptz   NOT NULL DEFAULT now(),
  deleted_at   timestamptz   NULL,
  CONSTRAINT pk_tuition_invoices PRIMARY KEY (id),
  CONSTRAINT fk_tuition_invoices_student_id  FOREIGN KEY (student_id)  REFERENCES students (id)  ON DELETE RESTRICT,
  CONSTRAINT fk_tuition_invoices_semester_id FOREIGN KEY (semester_id) REFERENCES semesters (id) ON DELETE RESTRICT,
  CONSTRAINT ck_tuition_invoices_amount_due CHECK (amount_due >= 0),
  CONSTRAINT ck_tuition_invoices_status     CHECK (status IN ('ISSUED', 'CANCELLED', 'WAIVED')),
  CONSTRAINT ck_tuition_invoices_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_tuition_invoices_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_tuition_invoices_student_id  ON tuition_invoices (student_id);
CREATE INDEX IF NOT EXISTS ix_tuition_invoices_semester_id ON tuition_invoices (semester_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tuition_invoices_student_semester_active
  ON tuition_invoices (student_id, semester_id) WHERE status <> 'CANCELLED' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS tuition_payments (
  id           uuid          NOT NULL DEFAULT uuidv7(),
  invoice_id   uuid          NOT NULL,
  amount       numeric(12,2) NOT NULL,
  paid_at      timestamptz   NOT NULL DEFAULT now(),
  method       text          NOT NULL DEFAULT 'CASH',
  receipt_no   text          NULL,
  received_by  uuid          NULL,
  created_at   timestamptz   NOT NULL DEFAULT now(),
  updated_at   timestamptz   NOT NULL DEFAULT now(),
  deleted_at   timestamptz   NULL,
  CONSTRAINT pk_tuition_payments PRIMARY KEY (id),
  CONSTRAINT fk_tuition_payments_invoice_id  FOREIGN KEY (invoice_id)  REFERENCES tuition_invoices (id) ON DELETE RESTRICT,
  CONSTRAINT fk_tuition_payments_received_by FOREIGN KEY (received_by) REFERENCES users (id)            ON DELETE RESTRICT,
  CONSTRAINT ck_tuition_payments_amount CHECK (amount > 0),
  CONSTRAINT ck_tuition_payments_method CHECK (method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'OTHER')),
  CONSTRAINT ck_tuition_payments_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_tuition_payments_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_tuition_payments_invoice_id  ON tuition_payments (invoice_id);
CREATE INDEX IF NOT EXISTS ix_tuition_payments_received_by ON tuition_payments (received_by);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tuition_payments_receipt_no_active
  ON tuition_payments (receipt_no) WHERE receipt_no IS NOT NULL AND deleted_at IS NULL;

-- 3.23 system_alerts + alert_recipients — cảnh báo hệ thống (PBI-53).
CREATE TABLE IF NOT EXISTS system_alerts (
  id                    uuid        NOT NULL DEFAULT uuidv7(),
  alert_type            text        NOT NULL,          -- 'WEAK_ACADEMIC', 'EXCESSIVE_ABSENCE', ...
  severity              text        NOT NULL DEFAULT 'WARNING',
  title                 text        NOT NULL,
  message               text        NOT NULL,
  student_id            uuid        NULL,
  related_entity_table  text        NULL,
  related_entity_id     uuid        NULL,
  details               jsonb       NOT NULL DEFAULT '{}'::jsonb,
  created_by            uuid        NULL,              -- NULL = do hệ thống sinh
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  deleted_at            timestamptz NULL,
  CONSTRAINT pk_system_alerts PRIMARY KEY (id),
  CONSTRAINT fk_system_alerts_student_id FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE RESTRICT,
  CONSTRAINT fk_system_alerts_created_by FOREIGN KEY (created_by) REFERENCES users (id)    ON DELETE RESTRICT,
  CONSTRAINT ck_system_alerts_alert_type CHECK (alert_type ~ '^[A-Z][A-Z0-9_]{2,49}$'),
  CONSTRAINT ck_system_alerts_severity   CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
  CONSTRAINT ck_system_alerts_title      CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  CONSTRAINT ck_system_alerts_message    CHECK (char_length(btrim(message)) BETWEEN 1 AND 4000),
  CONSTRAINT ck_system_alerts_related    CHECK ((related_entity_table IS NULL) = (related_entity_id IS NULL)
                                             AND (related_entity_table IS NULL OR related_entity_table ~ '^[a-z][a-z0-9_]{1,62}$')),
  CONSTRAINT ck_system_alerts_details    CHECK (jsonb_typeof(details) = 'object'),
  CONSTRAINT ck_system_alerts_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_system_alerts_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_system_alerts_student_id ON system_alerts (student_id);
CREATE INDEX IF NOT EXISTS ix_system_alerts_created_by ON system_alerts (created_by);
CREATE INDEX IF NOT EXISTS ix_system_alerts_type_created ON system_alerts (alert_type, created_at) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS alert_recipients (
  id               uuid        NOT NULL DEFAULT uuidv7(),
  alert_id         uuid        NOT NULL,
  user_id          uuid        NOT NULL,
  status           text        NOT NULL DEFAULT 'OPEN',
  acknowledged_at  timestamptz NULL,
  dismissed_at     timestamptz NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_alert_recipients PRIMARY KEY (id),
  CONSTRAINT fk_alert_recipients_alert_id FOREIGN KEY (alert_id) REFERENCES system_alerts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_alert_recipients_user_id  FOREIGN KEY (user_id)  REFERENCES users (id)         ON DELETE RESTRICT,
  CONSTRAINT uq_alert_recipients_alert_user UNIQUE (alert_id, user_id),
  CONSTRAINT ck_alert_recipients_status CHECK (
       (status = 'OPEN'         AND acknowledged_at IS NULL     AND dismissed_at IS NULL)
    OR (status = 'ACKNOWLEDGED' AND acknowledged_at IS NOT NULL AND dismissed_at IS NULL)
    OR (status = 'DISMISSED'    AND dismissed_at IS NOT NULL)),
  CONSTRAINT ck_alert_recipients_updated_after_created CHECK (updated_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_alert_recipients_user_status ON alert_recipients (user_id, status);

-- 3.24 audit_logs — nhật ký bất biến (append-only). Không updated_at/deleted_at.
--      FK tới users dùng RESTRICT: SET NULL/CASCADE sẽ phải UPDATE/DELETE audit (bị trigger chặn).
CREATE TABLE IF NOT EXISTS audit_logs (
  id                       uuid        NOT NULL DEFAULT uuidv7(),
  created_at               timestamptz NOT NULL DEFAULT now(),
  actor_user_id            uuid        NULL,            -- NULL = hệ thống / đăng nhập thất bại
  impersonated_by_user_id  uuid        NULL,
  action                   text        NOT NULL,
  entity_table             text        NULL,
  entity_id                uuid        NULL,            -- tham chiếu đa hình, cố ý không FK
  before_data              jsonb       NULL,
  after_data               jsonb       NULL,
  reason                   text        NULL,
  request_id               text        NULL,
  ip_address               inet        NULL,
  user_agent               text        NULL,
  CONSTRAINT pk_audit_logs PRIMARY KEY (id),
  CONSTRAINT fk_audit_logs_actor_user_id           FOREIGN KEY (actor_user_id)           REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_audit_logs_impersonated_by_user_id FOREIGN KEY (impersonated_by_user_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT ck_audit_logs_action       CHECK (action ~ '^[A-Z][A-Z0-9_]{2,63}$'),
  CONSTRAINT ck_audit_logs_entity_table CHECK (entity_table IS NULL OR entity_table ~ '^[a-z][a-z0-9_]{1,62}$'),
  CONSTRAINT ck_audit_logs_json         CHECK ((before_data IS NULL OR jsonb_typeof(before_data) = 'object')
                                           AND (after_data  IS NULL OR jsonb_typeof(after_data)  = 'object')),
  CONSTRAINT ck_audit_logs_impersonation CHECK (impersonated_by_user_id IS NULL OR actor_user_id IS NOT NULL),
  -- PBI-65: sửa điểm sau khi duyệt bắt buộc lý do >= 20 ký tự
  CONSTRAINT ck_audit_logs_reason_post_approval CHECK (action <> 'GRADE_UPDATE_AFTER_APPROVAL' OR char_length(btrim(coalesce(reason, ''))) >= 20),
  -- BGH trả sổ về DRAFT / mở khóa: bắt buộc lý do >= 10 ký tự (theo tiền lệ unlock hiện tại)
  CONSTRAINT ck_audit_logs_reason_workflow CHECK (action NOT IN ('GRADEBOOK_REJECT', 'GRADEBOOK_UNLOCK') OR char_length(btrim(coalesce(reason, ''))) >= 10)
);
CREATE INDEX IF NOT EXISTS ix_audit_logs_actor_user_id           ON audit_logs (actor_user_id, created_at);
CREATE INDEX IF NOT EXISTS ix_audit_logs_impersonated_by_user_id ON audit_logs (impersonated_by_user_id);
CREATE INDEX IF NOT EXISTS ix_audit_logs_entity                  ON audit_logs (entity_table, entity_id, created_at);
CREATE INDEX IF NOT EXISTS ix_audit_logs_action_created          ON audit_logs (action, created_at);

-- -----------------------------------------------------------------------------
-- 4. Hàm nghiệp vụ (trigger)
-- -----------------------------------------------------------------------------

-- 4.1 Máy trạng thái sổ điểm + tự điền *_at/*_by + ghi audit.
CREATE OR REPLACE FUNCTION gradebooks_guard_transition() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_actor  uuid := app_actor_id();
  v_reason text := app_change_reason();
  v_action text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'DRAFT' THEN
      RAISE EXCEPTION 'Sổ điểm mới phải ở trạng thái DRAFT'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_gradebooks_transition';
    END IF;
    RETURN NEW;
  END IF;

  IF (NEW.class_id, NEW.subject_id, NEW.school_year_id, NEW.semester_id)
     IS DISTINCT FROM (OLD.class_id, OLD.subject_id, OLD.school_year_id, OLD.semester_id) THEN
    RAISE EXCEPTION 'Không được đổi lớp/môn/học kỳ của sổ điểm'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_gradebooks_immutable_keys';
  END IF;

  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  v_action := CASE OLD.status || '>' || NEW.status
    WHEN 'DRAFT>SUBMITTED'    THEN 'GRADEBOOK_SUBMIT'
    WHEN 'SUBMITTED>DRAFT'    THEN 'GRADEBOOK_REJECT'
    WHEN 'SUBMITTED>APPROVED' THEN 'GRADEBOOK_APPROVE'
    WHEN 'APPROVED>LOCKED'    THEN 'GRADEBOOK_LOCK'
    WHEN 'LOCKED>APPROVED'    THEN 'GRADEBOOK_UNLOCK'
  END;

  IF v_action IS NULL THEN
    RAISE EXCEPTION 'Chuyển trạng thái sổ điểm không hợp lệ: % -> %', OLD.status, NEW.status
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_gradebooks_transition';
  END IF;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Thiếu app.actor_user_id khi chuyển trạng thái sổ điểm'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_gradebooks_transition_actor';
  END IF;
  IF v_action IN ('GRADEBOOK_REJECT', 'GRADEBOOK_UNLOCK') AND char_length(coalesce(v_reason, '')) < 10 THEN
    RAISE EXCEPTION 'Trả sổ / mở khóa cần lý do tối thiểu 10 ký tự'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_audit_logs_reason_workflow';
  END IF;

  CASE v_action
    WHEN 'GRADEBOOK_SUBMIT'  THEN NEW.submitted_at := now(); NEW.submitted_by := v_actor;
    WHEN 'GRADEBOOK_REJECT'  THEN NEW.submitted_at := NULL;  NEW.submitted_by := NULL;
    WHEN 'GRADEBOOK_APPROVE' THEN NEW.approved_at  := now(); NEW.approved_by  := v_actor;
    WHEN 'GRADEBOOK_LOCK'    THEN NEW.locked_at    := now(); NEW.locked_by    := v_actor;
    WHEN 'GRADEBOOK_UNLOCK'  THEN NEW.locked_at    := NULL;  NEW.locked_by    := NULL;
  END CASE;

  INSERT INTO audit_logs (actor_user_id, impersonated_by_user_id, action, entity_table, entity_id,
                          before_data, after_data, reason, request_id)
  VALUES (v_actor, app_impersonator_id(), v_action, 'gradebooks', NEW.id,
          jsonb_build_object('status', OLD.status), jsonb_build_object('status', NEW.status),
          v_reason, app_request_id());
  RETURN NEW;
END;
$$;

-- 4.2 Khi khóa sổ: chụp ĐTBmhk vào subject_term_results.
CREATE OR REPLACE FUNCTION gradebooks_snapshot_on_lock() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO subject_term_results (gradebook_id, enrollment_id, class_id, average_score, comment_result, computed_at)
  SELECT v.gradebook_id, v.enrollment_id, v.class_id, v.average_score, v.comment_result, now()
  FROM v_subject_semester_averages v
  WHERE v.gradebook_id = NEW.id
  ON CONFLICT ON CONSTRAINT uq_subject_term_results_gradebook_enrollment
  DO UPDATE SET average_score  = EXCLUDED.average_score,
                comment_result = EXCLUDED.comment_result,
                computed_at    = EXCLUDED.computed_at;
  RETURN NULL;
END;
$$;

-- 4.3 Ghi điểm: chặn khi SUBMITTED/LOCKED; khi APPROVED bắt buộc lý do >= 20 và ghi audit.
CREATE OR REPLACE FUNCTION score_entries_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_gradebook_id uuid;
  v_status       text;
  v_mode         text;
  v_actor        uuid := app_actor_id();
  v_reason       text := app_change_reason();
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_gradebook_id := OLD.gradebook_id;
  ELSE
    v_gradebook_id := NEW.gradebook_id;
  END IF;

  IF TG_OP = 'UPDATE' AND (NEW.gradebook_id, NEW.enrollment_id, NEW.class_id, NEW.component_code, NEW.sequence_no)
       IS DISTINCT FROM (OLD.gradebook_id, OLD.enrollment_id, OLD.class_id, OLD.component_code, OLD.sequence_no) THEN
    RAISE EXCEPTION 'Không được đổi khóa của đầu điểm; hãy xóa mềm và tạo dòng mới'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_score_entries_immutable_keys';
  END IF;

  SELECT g.status, s.evaluation_mode
    INTO v_status, v_mode
  FROM gradebooks g
  JOIN subjects s ON s.id = g.subject_id
  WHERE g.id = v_gradebook_id
  FOR SHARE OF g;                       -- chờ nếu sổ đang được chuyển trạng thái

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sổ điểm % không tồn tại', v_gradebook_id
      USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'fk_score_entries_gradebook';
  END IF;

  IF v_status IN ('SUBMITTED', 'LOCKED') THEN
    RAISE EXCEPTION 'Sổ điểm đang ở trạng thái %, không được sửa điểm', v_status
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_score_entries_gradebook_editable';
  END IF;

  IF TG_OP <> 'DELETE' THEN
    IF (v_mode = 'SCORE' AND NEW.score IS NULL) OR (v_mode = 'COMMENT' AND NEW.comment_result IS NULL) THEN
      RAISE EXCEPTION 'Môn đánh giá kiểu % không nhận giá trị này', v_mode
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_score_entries_evaluation_mode';
    END IF;
    IF TG_OP = 'UPDATE' AND v_actor IS NOT NULL THEN
      NEW.updated_by := v_actor;
    END IF;
  END IF;

  IF v_status = 'APPROVED' THEN
    IF v_actor IS NULL THEN
      RAISE EXCEPTION 'Thiếu app.actor_user_id khi sửa điểm sau duyệt'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_score_entries_actor';
    END IF;
    IF char_length(coalesce(v_reason, '')) < 20 THEN
      RAISE EXCEPTION 'Sửa điểm sau khi sổ đã duyệt cần lý do tối thiểu 20 ký tự'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_audit_logs_reason_post_approval';
    END IF;
    INSERT INTO audit_logs (actor_user_id, impersonated_by_user_id, action, entity_table, entity_id,
                            before_data, after_data, reason, request_id)
    VALUES (v_actor, app_impersonator_id(), 'GRADE_UPDATE_AFTER_APPROVAL', 'score_entries',
            CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END,
            CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END,
            CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END,
            v_reason, app_request_id());
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- 4.4 Trạng thái cảnh báo theo người nhận: OPEN → ACKNOWLEDGED → DISMISSED (DISMISSED là cuối).
CREATE OR REPLACE FUNCTION alert_recipients_guard_transition() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'OPEN' THEN
      RAISE EXCEPTION 'Cảnh báo mới phải ở trạng thái OPEN'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_alert_recipients_transition';
    END IF;
    RETURN NEW;
  END IF;

  IF (NEW.alert_id, NEW.user_id) IS DISTINCT FROM (OLD.alert_id, OLD.user_id) THEN
    RAISE EXCEPTION 'Không được đổi alert_id/user_id'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_alert_recipients_immutable_keys';
  END IF;

  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF NOT ((OLD.status = 'OPEN' AND NEW.status IN ('ACKNOWLEDGED', 'DISMISSED'))
       OR (OLD.status = 'ACKNOWLEDGED' AND NEW.status = 'DISMISSED')) THEN
    RAISE EXCEPTION 'Chuyển trạng thái cảnh báo không hợp lệ: % -> %', OLD.status, NEW.status
      USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_alert_recipients_transition';
  END IF;

  IF NEW.status = 'ACKNOWLEDGED' THEN
    NEW.acknowledged_at := coalesce(NEW.acknowledged_at, now());
  ELSIF NEW.status = 'DISMISSED' THEN
    NEW.dismissed_at := coalesce(NEW.dismissed_at, now());
  END IF;
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Gắn trigger nghiệp vụ (CREATE OR REPLACE TRIGGER: PG14+)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE TRIGGER trg_audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION forbid_audit_mutation();

CREATE OR REPLACE TRIGGER trg_audit_logs_no_truncate
  BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_audit_mutation();

CREATE OR REPLACE TRIGGER trg_students_user_role
  BEFORE INSERT OR UPDATE OF user_id ON students
  FOR EACH ROW EXECUTE FUNCTION enforce_linked_user_role('HS');

CREATE OR REPLACE TRIGGER trg_guardians_user_role
  BEFORE INSERT OR UPDATE OF user_id ON guardians
  FOR EACH ROW EXECUTE FUNCTION enforce_linked_user_role('PH');

CREATE OR REPLACE TRIGGER trg_teachers_user_role
  BEFORE INSERT OR UPDATE OF user_id ON teachers
  FOR EACH ROW EXECUTE FUNCTION enforce_linked_user_role('GV', 'BGH');

CREATE OR REPLACE TRIGGER trg_gradebooks_guard_transition
  BEFORE INSERT OR UPDATE ON gradebooks
  FOR EACH ROW EXECUTE FUNCTION gradebooks_guard_transition();

CREATE OR REPLACE TRIGGER trg_gradebooks_snapshot_on_lock
  AFTER UPDATE OF status ON gradebooks
  FOR EACH ROW
  WHEN (NEW.status = 'LOCKED' AND OLD.status IS DISTINCT FROM 'LOCKED')
  EXECUTE FUNCTION gradebooks_snapshot_on_lock();

CREATE OR REPLACE TRIGGER trg_score_entries_guard
  BEFORE INSERT OR UPDATE OR DELETE ON score_entries
  FOR EACH ROW EXECUTE FUNCTION score_entries_guard();

CREATE OR REPLACE TRIGGER trg_alert_recipients_guard_transition
  BEFORE INSERT OR UPDATE ON alert_recipients
  FOR EACH ROW EXECUTE FUNCTION alert_recipients_guard_transition();

-- -----------------------------------------------------------------------------
-- 6. set_updated_at cho MỌI bảng có cột updated_at (tự dò để không sót bảng).
--    Tên trg_<bảng>_set_updated_at; xếp sau trg_*_guard* theo thứ tự chữ cái.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = current_schema()
      AND c.column_name  = 'updated_at'
      AND t.table_type   = 'BASE TABLE'
  LOOP
    EXECUTE format(
      'CREATE OR REPLACE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      'trg_' || r.table_name || '_set_updated_at', r.table_name);
  END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- 7. Views
-- -----------------------------------------------------------------------------

-- 7.1 Dòng còn hiệu lực (không lộ password_hash).
CREATE OR REPLACE VIEW v_active_users AS
SELECT id, username, full_name, email, phone, avatar_url, status, last_login_at, created_at, updated_at
FROM users
WHERE deleted_at IS NULL;

CREATE OR REPLACE VIEW v_active_students AS
SELECT * FROM students WHERE deleted_at IS NULL;

CREATE OR REPLACE VIEW v_active_classes AS
SELECT * FROM classes WHERE deleted_at IS NULL;

-- 7.2 Role đang hiệu lực của tài khoản.
CREATE OR REPLACE VIEW v_user_active_roles AS
SELECT ur.user_id, ur.role
FROM user_roles ur
JOIN users u ON u.id = ur.user_id
WHERE ur.deleted_at IS NULL AND u.deleted_at IS NULL;

-- 7.3 BOLA (PBI-40): tài khoản HS/PH được xem học sinh nào.
CREATE OR REPLACE VIEW v_user_accessible_students AS
SELECT s.user_id, s.id AS student_id, s.student_code, 'SELF'::text AS relation
FROM students s
JOIN users u ON u.id = s.user_id
WHERE s.deleted_at IS NULL AND u.deleted_at IS NULL
UNION ALL
SELECT g.user_id, s.id AS student_id, s.student_code, 'GUARDIAN'::text AS relation
FROM student_guardians sg
JOIN guardians g ON g.id = sg.guardian_id
JOIN students  s ON s.id = sg.student_id
JOIN users     u ON u.id = g.user_id
WHERE sg.deleted_at IS NULL AND sg.can_view_records
  AND g.deleted_at IS NULL AND s.deleted_at IS NULL AND u.deleted_at IS NULL;

-- 7.4 GVCN hiện tại của từng lớp (thay so khớp tên gvcn_name).
CREATE OR REPLACE VIEW v_current_homerooms AS
SELECT h.class_id, c.name AS class_name, c.school_year_id, h.teacher_id,
       t.user_id AS teacher_user_id, u.full_name AS teacher_name
FROM homeroom_assignments h
JOIN classes  c ON c.id = h.class_id
JOIN teachers t ON t.id = h.teacher_id
JOIN users    u ON u.id = t.user_id
WHERE h.end_date IS NULL AND h.deleted_at IS NULL
  AND c.deleted_at IS NULL AND t.deleted_at IS NULL;

-- 7.5 Lớp hiện tại của học sinh trong năm học ACTIVE (thay students.class_name).
CREATE OR REPLACE VIEW v_student_current_class AS
SELECT s.id AS student_id, s.student_code, s.full_name, s.status,
       ce.enrollment_id, c.id AS class_id, c.name AS class_name, ce.school_year_code
FROM students s
LEFT JOIN LATERAL (
  SELECT e.id AS enrollment_id, e.class_id, sy.code AS school_year_code
  FROM enrollments e
  JOIN school_years sy ON sy.id = e.school_year_id
  WHERE e.student_id = s.id AND e.status = 'ACTIVE' AND e.deleted_at IS NULL
    AND sy.status = 'ACTIVE' AND sy.deleted_at IS NULL
  LIMIT 1
) ce ON true
LEFT JOIN classes c ON c.id = ce.class_id
WHERE s.deleted_at IS NULL;

-- 7.6 ĐTBmhk theo TT22: (ΣTX + 2·GK + 3·CK) / (số TX + 5) = Σ(điểm·hệ số)/Σ hệ số, làm tròn 1 chữ số.
CREATE OR REPLACE VIEW v_subject_semester_averages AS
SELECT
  se.gradebook_id,
  se.enrollment_id,
  se.class_id,
  g.subject_id,
  g.semester_id,
  sub.evaluation_mode,
  CASE WHEN sub.evaluation_mode = 'COMMENT'  THEN 2
       WHEN gs.periods_per_year IS NULL       THEN NULL
       WHEN gs.periods_per_year <= 35         THEN 2
       WHEN gs.periods_per_year <= 70         THEN 3
       ELSE 4 END                                                     AS required_tx_count,
  count(*) FILTER (WHERE se.component_code = 'TX')                     AS tx_count,
  max(se.score) FILTER (WHERE se.component_code = 'GK')                AS gk_score,
  max(se.score) FILTER (WHERE se.component_code = 'CK')                AS ck_score,
  CASE WHEN sub.evaluation_mode = 'SCORE'
        AND count(*) FILTER (WHERE se.component_code = 'GK') = 1
        AND count(*) FILTER (WHERE se.component_code = 'CK') = 1
        AND count(*) FILTER (WHERE se.component_code = 'TX') >= 1
       THEN round(sum(se.score * ac.weight) / sum(ac.weight), 1)
  END                                                                  AS average_score,
  -- Môn nhận xét: Đạt khi CK Đạt và >= 2/3 số lần đánh giá Đạt (CẦN đối chiếu văn bản TT22).
  CASE WHEN sub.evaluation_mode = 'COMMENT'
        AND count(*) FILTER (WHERE se.component_code = 'CK') = 1
       THEN CASE WHEN bool_or(se.component_code = 'CK' AND se.comment_result = 'DAT')
                  AND 3 * count(*) FILTER (WHERE se.comment_result = 'DAT') >= 2 * count(*)
                 THEN 'DAT' ELSE 'CHUA_DAT' END
  END                                                                  AS comment_result
FROM score_entries se
JOIN gradebooks g             ON g.id = se.gradebook_id AND g.deleted_at IS NULL
JOIN subjects sub             ON sub.id = g.subject_id
JOIN classes c                ON c.id = g.class_id
JOIN assessment_components ac ON ac.code = se.component_code
LEFT JOIN grade_subjects gs   ON gs.subject_id = g.subject_id AND gs.grade_level = c.grade_level AND gs.deleted_at IS NULL
WHERE se.deleted_at IS NULL
GROUP BY se.gradebook_id, se.enrollment_id, se.class_id, g.subject_id, g.semester_id,
         sub.evaluation_mode, gs.periods_per_year;

-- 7.7 ĐTBmcn = (ĐTBmhkI + 2·ĐTBmhkII) / 3 (theo học sinh, kể cả khi chuyển lớp giữa năm).
CREATE OR REPLACE VIEW v_subject_year_averages AS
WITH sem AS (
  SELECT e.student_id, e.school_year_id, v.subject_id, s.term_no, v.average_score
  FROM v_subject_semester_averages v
  JOIN enrollments e ON e.id = v.enrollment_id
  JOIN semesters  s ON s.id = v.semester_id
  WHERE v.evaluation_mode = 'SCORE'
)
SELECT student_id, school_year_id, subject_id,
       max(average_score) FILTER (WHERE term_no = 1) AS hk1_average,
       max(average_score) FILTER (WHERE term_no = 2) AS hk2_average,
       round((max(average_score) FILTER (WHERE term_no = 1)
              + 2 * max(average_score) FILTER (WHERE term_no = 2)) / 3, 1) AS year_average
FROM sem
GROUP BY student_id, school_year_id, subject_id;

-- 7.8 Công nợ học phí (thay cột tuitions.status/amount_paid lưu sẵn).
CREATE OR REPLACE VIEW v_tuition_balances AS
SELECT i.id AS invoice_id, i.student_id, i.semester_id, i.amount_due, i.status,
       coalesce(sum(p.amount), 0)                AS amount_paid,
       i.amount_due - coalesce(sum(p.amount), 0) AS balance,
       CASE WHEN i.status <> 'ISSUED'                    THEN i.status
            WHEN coalesce(sum(p.amount), 0) >= i.amount_due THEN 'PAID'
            WHEN coalesce(sum(p.amount), 0) > 0          THEN 'PARTIAL'
            ELSE 'UNPAID' END                    AS payment_status
FROM tuition_invoices i
LEFT JOIN tuition_payments p ON p.invoice_id = i.id AND p.deleted_at IS NULL
WHERE i.deleted_at IS NULL
GROUP BY i.id;

-- -----------------------------------------------------------------------------
-- 8. Dữ liệu tham chiếu tối thiểu (idempotent)
-- -----------------------------------------------------------------------------
INSERT INTO assessment_components (code, name, weight, max_per_semester) VALUES
  ('TX', 'Đánh giá thường xuyên', 1, NULL),
  ('GK', 'Đánh giá giữa kỳ',      2, 1),
  ('CK', 'Đánh giá cuối kỳ',      3, 1)
ON CONFLICT ON CONSTRAINT uq_assessment_components_code DO NOTHING;

INSERT INTO subjects (code, name, evaluation_mode, credits)
SELECT v.code, v.name, 'SCORE', v.credits
FROM (VALUES ('MATH', 'Toán Học', 2::smallint),
             ('LIT',  'Ngữ Văn',  2::smallint),
             ('ENG',  'Tiếng Anh', 2::smallint),
             ('PHYS', 'Vật Lý',   1::smallint),
             ('CHEM', 'Hóa Học',  1::smallint)) AS v(code, name, credits)
WHERE NOT EXISTS (SELECT 1 FROM subjects s WHERE s.code = v.code AND s.deleted_at IS NULL);

INSERT INTO school_years (code, start_date, end_date, status)
SELECT '2025-2026', DATE '2025-09-05', DATE '2026-05-31', 'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM school_years WHERE code = '2025-2026' AND deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM school_years WHERE status = 'ACTIVE' AND deleted_at IS NULL);

INSERT INTO semesters (school_year_id, term_no, start_date, end_date)
SELECT sy.id, v.term_no, v.start_date, v.end_date
FROM school_years sy
CROSS JOIN (VALUES (1::smallint, DATE '2025-09-05', DATE '2026-01-15'),
                   (2::smallint, DATE '2026-01-16', DATE '2026-05-31')) AS v(term_no, start_date, end_date)
WHERE sy.code = '2025-2026' AND sy.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM semesters s WHERE s.school_year_id = sy.id AND s.term_no = v.term_no AND s.deleted_at IS NULL);

-- -----------------------------------------------------------------------------
-- 9. Tự kiểm tra — lỗi ở đây sẽ ROLLBACK toàn bộ script.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_missing text;
BEGIN
  -- 9.1 Mọi FK có index KHÔNG partial với các cột đầu trùng cột FK (đúng thứ tự).
  SELECT string_agg(format('%s.%s', c.conrelid::regclass, c.conname), ', ')
    INTO v_missing
  FROM pg_constraint c
  WHERE c.contype = 'f'
    AND c.connamespace = current_schema()::regnamespace
    AND NOT EXISTS (
      SELECT 1 FROM pg_index i
      WHERE i.indrelid = c.conrelid
        AND i.indpred IS NULL
        AND (i.indkey::int2[])[0:cardinality(c.conkey) - 1] = c.conkey
    );
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'FK chưa có index: %', v_missing;
  END IF;

  -- 9.2 Mọi bảng có updated_at đều có trigger set_updated_at.
  SELECT string_agg(c.table_name, ', ')
    INTO v_missing
  FROM information_schema.columns c
  JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
  WHERE c.table_schema = current_schema() AND c.column_name = 'updated_at' AND t.table_type = 'BASE TABLE'
    AND NOT EXISTS (
      SELECT 1 FROM pg_trigger tg
      WHERE tg.tgrelid = format('%I', c.table_name)::regclass
        AND tg.tgname = 'trg_' || c.table_name || '_set_updated_at'
        AND NOT tg.tgisinternal);
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Bảng thiếu trigger set_updated_at: %', v_missing;
  END IF;

  -- 9.3 Mọi bảng có PK là một cột id kiểu uuid.
  SELECT string_agg(cl.relname, ', ')
    INTO v_missing
  FROM pg_class cl
  WHERE cl.relkind = 'r'
    AND cl.relnamespace = current_schema()::regnamespace
    AND NOT EXISTS (
      SELECT 1 FROM pg_constraint pk
      JOIN pg_attribute a ON a.attrelid = pk.conrelid AND a.attnum = pk.conkey[1]
      WHERE pk.conrelid = cl.oid AND pk.contype = 'p'
        AND cardinality(pk.conkey) = 1 AND a.attname = 'id' AND a.atttypid = 'uuid'::regtype);
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Bảng không có PK uuid "id": %', v_missing;
  END IF;
END
$$;

COMMIT;

-- Trả search_path về mặc định public cho các truy vấn tiếp theo
SET search_path TO public;

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/config/db.js
 * Vai trò: Hồ Chứa Kết Nối Cơ Sở Dữ Liệu (Database Connection Pool & Schema DDL)
 * Kiến trúc: Clean Architecture - Tầng Hạ Tầng Cơ Sở Dữ Liệu (Database Infrastructure)
 * Hệ quản trị CSDL: PostgreSQL 15 (Docker Container trên cổng 5434)
 * Mô tả:
 *   - Khởi tạo hồ chứa kết nối pg.Pool với dung lượng tối đa 10 kết nối đồng thời.
 *   - Định nghĩa hàm query tổng quát hỗ trợ câu truy vấn tham số hóa ($1, $2) chống SQL Injection.
 *   - Tích hợp cơ chế kiên cường dự phòng (Graceful Memory Fallback): nếu CSDL Docker chưa bật,
 *     hệ thống tự động sử dụng kho dữ liệu bộ nhớ tạm thời mà không bị sập.
 *   - Khởi tạo tự động 8 bảng dữ liệu quan hệ chuẩn 3NF (DDL Schema Initialization).
 * ==============================================================================
 */

import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

/**
 * Hồ chứa kết nối cơ sở dữ liệu PostgreSQL (Connection Pool).
 * Sử dụng hồ chứa giúp tái sử dụng các kết nối TCP đã mở, loại bỏ chi phí
 * thiết lập kết nối tốn kém trong mỗi yêu cầu HTTP.
 */
export const pool = new Pool(
  process.env.DATABASE_URL
    ? {
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000
    }
    : {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5434', 10),
      database: process.env.DB_NAME || 'school_management',
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 2000
    }
);

/**
 * query() - Strict: throws nếu có lỗi DB. Dùng cho authentication (UserRepository).
 * @async
 * @param {string} text - Câu lệnh SQL (ví dụ: 'SELECT * FROM students WHERE id = $1')
 * @param {Array<any>} [params=[]] - Mảng giá trị tham số tương ứng với $1, $2, ...
 * @returns {Promise<import('pg').QueryResult>} Kết quả trả về từ PostgreSQL
 */
export async function query(text, params = []) {
  const res = await pool.query(text, params);
  return res;
}

/**
 * querySafe() - Soft: trả null nếu DB lỗi. Dùng cho các repository có in-memory fallback.
 */
export async function querySafe(text, params = []) {
  try {
    const res = await pool.query(text, params);
    return res;
  } catch (err) {
    // Khi CSDL chưa bật hoặc mất kết nối, ghi cảnh báo và trả về null
    // để tầng Repository kích hoạt kho nhớ dự phòng (in-memory fallback).
    // QUAN TRỌNG: phải trả null, KHÔNG trả { rows: [] } — vì các Repository
    // dùng mẫu `if (res && res.rows) return res.rows; return <fallback>;`,
    // object {rows:[]} là truthy nên sẽ bỏ qua fallback và trả dữ liệu rỗng.
    console.warn(`[DB WARN] PostgreSQL query failed ("${text.substring(0, 80).replace(/\n/g, ' ')}..."): ${err.message}. Using fallback memory store.`);
    return null;
  }
}

/**
 * Hàm khởi tạo tự động lược đồ 8 bảng CSDL quan hệ chuẩn 3NF (Data Definition Language)
 * Được gọi một lần duy nhất khi máy chủ Express bắt đầu khởi động.
 * @async
 */
export async function initDatabaseSchema() {
  console.log('[DB INIT] Initializing PostgreSQL database tables...');
  try {
    await query(`
      -- 1. BẢNG TÀI KHOẢN NGƯỜI DÙNG & PHÂN QUYỀN RBAC
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        full_name VARCHAR(100) NOT NULL,
        role VARCHAR(30) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      -- 2. BẢNG HỒ SƠ HỌC SINH TOÀN TRƯỜNG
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
        status VARCHAR(20) DEFAULT 'ACTIVE'
      );

      -- 3. BẢNG SỔ ĐIỂM ĐIỆN TỬ THEO QUY CHẾ THÔNG TƯ 22/2021/TT-BGDĐT
      CREATE TABLE IF NOT EXISTS grade_books (
        id SERIAL PRIMARY KEY,
        student_id INT,
        student_code VARCHAR(30) NOT NULL,
        student_name VARCHAR(100),
        class_name VARCHAR(30),
        subject_name VARCHAR(50),
        semester VARCHAR(10),
        school_year VARCHAR(20),
        score_oral NUMERIC(3, 1),         -- Điểm kiểm tra miệng (hệ số 1)
        score_15m NUMERIC(3, 1),          -- Điểm kiểm tra 15 phút (hệ số 1)
        score_1hour NUMERIC(3, 1),        -- Điểm kiểm tra 1 tiết (hệ số 2)
        score_mid_term NUMERIC(3, 1),     -- Điểm đánh giá giữa kỳ (hệ số 2)
        score_final_term NUMERIC(3, 1),   -- Điểm đánh giá cuối kỳ (hệ số 3)
        average_score NUMERIC(3, 1),      -- Điểm trung bình môn học kỳ
        grade_letter VARCHAR(20),         -- Đánh giá xếp loại môn học (Đạt / Chưa đạt)
        status VARCHAR(20) DEFAULT 'APPROVED' -- Trạng thái: DRAFT / APPROVED / LOCKED
      );

      -- 4. BẢNG ĐIỂM DANH CHUYÊN CẦN HÀNG NGÀY (Hỗ trợ Điểm danh 2 cấp: period 0 = GVCN đầu giờ, 1..10 = GVBM theo tiết)
      CREATE TABLE IF NOT EXISTS attendances (
        id SERIAL PRIMARY KEY,
        student_id INT,
        student_code VARCHAR(30) NOT NULL,
        student_name VARCHAR(100),
        class_name VARCHAR(30),
        att_date VARCHAR(20) NOT NULL,
        period INT NOT NULL DEFAULT 0,    -- 0 = GVCN đầu giờ, 1..10 = tiết học GVBM
        subject_name VARCHAR(100),        -- Tên môn học (khi điểm danh theo tiết)
        recorded_by VARCHAR(100),         -- Username người thực hiện điểm danh
        late_minutes INT NOT NULL DEFAULT 0, -- Số phút đi trễ (khi LATE)
        status VARCHAR(30) NOT NULL,      -- PRESENT / LATE / EXCUSED / UNEXCUSED
        note TEXT
      );

      -- 5. BẢNG ĐƠN XIN NGHỈ PHÉP TỪ PHỤ HUYNH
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

      -- 6. BẢNG THEO DÕI HỌC PHÍ & BIÊN LAI THU TIỀN
      CREATE TABLE IF NOT EXISTS tuitions (
        id SERIAL PRIMARY KEY,
        student_code VARCHAR(30) NOT NULL,
        student_name VARCHAR(100),
        class_name VARCHAR(30),
        semester VARCHAR(10),
        school_year VARCHAR(20),
        item_name VARCHAR(150),
        amount_due NUMERIC(12, 2),        -- Số tiền học phí phải đóng
        amount_paid NUMERIC(12, 2) DEFAULT 0, -- Số tiền thực tế đã nộp
        status VARCHAR(20) DEFAULT 'UNPAID',  -- PAID / PARTIAL / UNPAID
        receipt_no VARCHAR(50)            -- Số biên lai hóa đơn điện tử
      );

      -- Hạn đóng theo ngày Việt Nam; bản ghi cũ chưa đặt hạn giữ NULL.
      ALTER TABLE tuitions ADD COLUMN IF NOT EXISTS due_date DATE;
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
      -- Bổ sung cột item_name cho bảng tuitions nếu bảng đã được khởi tạo trước đó (PBI-43)
      ALTER TABLE tuitions ADD COLUMN IF NOT EXISTS item_name VARCHAR(150);

      -- 7. BẢNG DANH MỤC LỚP HỌC
      CREATE TABLE IF NOT EXISTS school_classes (
        id SERIAL PRIMARY KEY,
        class_name VARCHAR(30) UNIQUE NOT NULL,
        grade_level INT,                  -- Khối lớp: 10, 11, 12
        gvcn_name VARCHAR(100)            -- Tên giáo viên chủ nhiệm phụ trách
      );

      -- 8. BẢNG DANH MỤC MÔN HỌC
      CREATE TABLE IF NOT EXISTS subjects (
        id SERIAL PRIMARY KEY,
        code VARCHAR(20) UNIQUE NOT NULL,
        name VARCHAR(50) NOT NULL,
        credits INT DEFAULT 1,
        evaluation_mode VARCHAR(20) NOT NULL DEFAULT 'SCORE'
      );
      -- Bổ sung cột evaluation_mode (SCORE/COMMENT) theo chuẩn Thông tư 22 (KAN-150)
      ALTER TABLE subjects ADD COLUMN IF NOT EXISTS evaluation_mode VARCHAR(20) NOT NULL DEFAULT 'SCORE';

      -- 8b. BẢNG ĐƠN PHÚC KHẢO ĐIỂM (KAN-163 / PBI-46)
      CREATE TABLE IF NOT EXISTS grade_review_requests (
        id SERIAL PRIMARY KEY,
        student_code VARCHAR(30) NOT NULL,
        subject_name VARCHAR(50) NOT NULL,
        semester VARCHAR(10) DEFAULT 'HK1',
        school_year VARCHAR(20) DEFAULT '2024-2025',
        reason TEXT DEFAULT '',
        current_score NUMERIC(4, 1),
        status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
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

      CREATE TABLE IF NOT EXISTS schedules (
        id SERIAL PRIMARY KEY,
        class_id   VARCHAR(30) NOT NULL,
        week_start VARCHAR(20) NOT NULL,
        day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
        period     INT NOT NULL CHECK (period BETWEEN 1 AND 10),
        subject_name VARCHAR(100),
        teacher_name VARCHAR(100),
        room         VARCHAR(50),
        time_range   VARCHAR(30),
        UNIQUE (class_id, week_start, day_of_week, period)
      );
      CREATE TABLE IF NOT EXISTS grade_book_closures (
        id           SERIAL PRIMARY KEY,
        class_id     VARCHAR(30) NOT NULL,
        class_name   VARCHAR(30) NOT NULL,
        gvcn_name    VARCHAR(100),
        semester     VARCHAR(10) NOT NULL DEFAULT 'HK1',
        school_year  VARCHAR(20) NOT NULL DEFAULT '2024-2025',
        status       VARCHAR(20) NOT NULL DEFAULT 'pending',
        submitted_at TIMESTAMPTZ,
        approved_at  TIMESTAMPTZ,
        UNIQUE (class_id, semester, school_year)
      );
      CREATE TABLE IF NOT EXISTS notifications (
        id          SERIAL PRIMARY KEY,
        title       VARCHAR(255) NOT NULL,
        content     TEXT,
        type        VARCHAR(30)  NOT NULL DEFAULT 'general',
        sender_id   VARCHAR(50),
        recipients  TEXT[],
        sent_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
        status      VARCHAR(20)  NOT NULL DEFAULT 'sent'
      );
      CREATE TABLE IF NOT EXISTS parent_messages (
        id          SERIAL PRIMARY KEY,
        student_id  VARCHAR(30) NOT NULL,
        class_name  VARCHAR(30),
        from_role   VARCHAR(10)  NOT NULL DEFAULT 'gv',
        message     TEXT         NOT NULL,
        sent_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS system_settings (
        key         VARCHAR(100) PRIMARY KEY,
        value       JSONB        NOT NULL,
        updated_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
      );
    `);
    // ===== Chức năng quên mật khẩu + migration homeroom_teacher_id =====
    await query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
      CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx
        ON users (LOWER(email)) WHERE email IS NOT NULL;

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash CHAR(64) NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id
        ON password_reset_tokens (user_id);

      -- Bổ sung trường ảnh đại diện (avatar) cho hồ sơ học sinh phục vụ giao diện thẻ học sinh
      ALTER TABLE students ADD COLUMN IF NOT EXISTS avatar VARCHAR(255);
      -- Bổ sung trường đánh giá hạnh kiểm rèn luyện (conduct_rank) theo Thông tư 22
      ALTER TABLE students ADD COLUMN IF NOT EXISTS conduct_rank VARCHAR(30) DEFAULT 'Tốt';
      -- Bổ sung cột xóa mềm (deleted_at) và khóa lạc quan (version) chuẩn PBI-36 cho bảng students & grade_books
      ALTER TABLE students ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;
      ALTER TABLE grade_books ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;
      ALTER TABLE grade_books ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;

      ALTER TABLE school_classes ADD COLUMN IF NOT EXISTS homeroom_teacher_id INTEGER REFERENCES users(id);

      -- UNIQUE constraint để UPSERT grade_books hoạt động đúng (tránh duplicate rows)
      ALTER TABLE grade_books
        ADD COLUMN IF NOT EXISTS school_year VARCHAR(20);
      ALTER TABLE grade_books
        ADD COLUMN IF NOT EXISTS score_oral_2 NUMERIC(3,1);
      ALTER TABLE grade_books
        ADD COLUMN IF NOT EXISTS score_15m_2  NUMERIC(3,1);
      ALTER TABLE grade_books
        ADD COLUMN IF NOT EXISTS teacher_name VARCHAR(100);
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'uq_grade_books_student_subject_class_sem_year'
        ) THEN
          ALTER TABLE grade_books
            ADD CONSTRAINT uq_grade_books_student_subject_class_sem_year
            UNIQUE (student_code, subject_name, class_name, semester, school_year);
        END IF;
      END $$;
    `);

    // ===== UNIQUE constraint cho homeroom_teacher_id (1 lớp – 1 GVCN) =====
    await query(`
      CREATE UNIQUE INDEX IF NOT EXISTS school_classes_homeroom_unique
        ON school_classes (homeroom_teacher_id)
        WHERE homeroom_teacher_id IS NOT NULL;
    `);

    // ===== Notifications: thêm cột mới cho hệ thống chốt sổ điểm =====
    await query(`
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS sender_role VARCHAR(30);
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS related_class VARCHAR(30);
      ALTER TABLE notifications ADD COLUMN IF NOT EXISTS related_semester VARCHAR(10);
    `);

    // ===== Schedule Templates: lịch cố định hàng tuần (không gắn tuần cụ thể) =====
    await query(`
      CREATE TABLE IF NOT EXISTS schedule_templates (
        id           SERIAL PRIMARY KEY,
        class_id     VARCHAR(30) NOT NULL,
        day_of_week  INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
        period       INT NOT NULL CHECK (period BETWEEN 1 AND 10),
        subject_name VARCHAR(100),
        teacher_name VARCHAR(100),
        room         VARCHAR(50),
        created_at   TIMESTAMPTZ DEFAULT NOW(),
        updated_at   TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (class_id, day_of_week, period)
      );
      ALTER TABLE schedule_templates ADD COLUMN IF NOT EXISTS subject_name VARCHAR(100);
      ALTER TABLE schedule_templates ADD COLUMN IF NOT EXISTS teacher_name VARCHAR(100);
      ALTER TABLE schedule_templates ADD COLUMN IF NOT EXISTS room VARCHAR(50);
    `);

    await query(`-- Liên kết tài khoản học sinh có username khác mã hồ sơ để tra chuyên cần.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS student_profile_code VARCHAR(30)
  REFERENCES public.students(student_code) ON DELETE SET NULL;
UPDATE public.users SET student_profile_code='HS001'
WHERE username='hs.anh' AND role='HS' AND email='anh.hs001@student.hsu.edu.vn'
  AND student_profile_code IS NULL AND EXISTS (SELECT 1 FROM public.students WHERE student_code='HS001');
-- Phân quyền GVBM theo tài khoản tại thời điểm phân công, chỉ nhận tên khớp duy nhất.
CREATE OR REPLACE FUNCTION public.bind_schedule_teacher() RETURNS trigger LANGUAGE plpgsql AS $bind$
BEGIN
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
`);

    // ===== Bổ sung cột & UNIQUE constraint điểm danh 2 cấp (UAT-06) cho attendances (idempotent) =====
    await query(`
      ALTER TABLE attendances ADD COLUMN IF NOT EXISTS period INT NOT NULL DEFAULT 0;
      ALTER TABLE attendances ADD COLUMN IF NOT EXISTS subject_name VARCHAR(100);
      ALTER TABLE attendances ADD COLUMN IF NOT EXISTS recorded_by VARCHAR(100);
      ALTER TABLE attendances ADD COLUMN IF NOT EXISTS late_minutes INT NOT NULL DEFAULT 0;
      ALTER TABLE attendances DROP CONSTRAINT IF EXISTS uq_attendances_student_class_date;
      ALTER TABLE attendances DROP CONSTRAINT IF EXISTS uq_attendance_student_date;
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'uq_attendances_student_class_date_period'
        ) THEN
          ALTER TABLE attendances
            ADD CONSTRAINT uq_attendances_student_class_date_period
            UNIQUE (student_code, class_name, att_date, period);
        END IF;
      END $$;
    `);

    // ===== Backfill schedule_templates từ schedules hiện có (idempotent) =====
    try {
      const backfillTemplates = await pool.query(`
        INSERT INTO schedule_templates (class_id, day_of_week, period, subject_name, teacher_name, room)
        SELECT DISTINCT ON (class_id, day_of_week, period)
          class_id, day_of_week, period, subject_name, teacher_name, room
        FROM schedules
        WHERE subject_name IS NOT NULL
        ORDER BY class_id, day_of_week, period, week_start DESC
        ON CONFLICT (class_id, day_of_week, period) DO UPDATE SET
          subject_name = EXCLUDED.subject_name,
          teacher_name = EXCLUDED.teacher_name,
          room         = EXCLUDED.room,
          updated_at   = NOW();
      `);
      if (backfillTemplates.rowCount > 0) {
        console.log(`[DB INIT] Backfilled ${backfillTemplates.rowCount} schedule_template rows from schedules.`);
      }
    } catch (backfillTemplatesErr) {
      console.warn('[DB INIT] schedule_templates backfill warning:', backfillTemplatesErr.message);
    }

    // ===== BẢNG LỊCH THI (EXAMS) — PBI-49 / KAN-166 =====
    // Thay thế mảng EXAMS hardcode trong StudentExamsPage.jsx bằng dữ liệu thật.
    // exam_date/start_time lưu dạng chuỗi để đồng bộ với attendances.att_date,
    // tránh lệch múi giờ khi so sánh ngày giữa PostgreSQL và trình duyệt.
    await query(`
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
        semester         VARCHAR(10)  NOT NULL DEFAULT 'HK1',
        school_year      VARCHAR(20)  NOT NULL DEFAULT '2026-2027',
        created_at       TIMESTAMPTZ  DEFAULT NOW(),
        updated_at       TIMESTAMPTZ  DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_exams_class_date ON exams(class_name, exam_date);
      CREATE INDEX IF NOT EXISTS idx_exams_semester   ON exams(semester, school_year);
    `);

    // ===== BẢNG NHẬT KÝ RÈN LUYỆN (CONDUCT_RECORDS) — PBI-60 / KAN-177 =====
    // Căn cứ minh bạch để GVCN xếp loại hạnh kiểm theo Thông tư 22/2021/TT-BGDĐT.
    await query(`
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
    `);

    // Backfill homeroom_teacher_id từ gvcn_name → users.full_name (prefix match)
    // Seeder lưu full_name = 'Lê Minh Châu (GVCN 10A1)', còn school_classes.gvcn_name = 'Lê Minh Châu'
    // Chỉ cập nhật các hàng homeroom_teacher_id IS NULL để không ghi đè phân công hợp lệ
    try {
      const backfillResult = await pool.query(`
        UPDATE school_classes sc
        SET homeroom_teacher_id = u.id
        FROM users u
        WHERE u.role = 'GVCN'
          AND u.full_name LIKE sc.gvcn_name || '%'
          AND sc.homeroom_teacher_id IS NULL
      `);
      if (backfillResult.rowCount > 0) {
        console.log(`[DB INIT] Backfilled homeroom_teacher_id for ${backfillResult.rowCount} class(es).`);
      }
      // Báo cáo các lớp chưa khớp
      const unmatched = await pool.query(`
        SELECT class_name, gvcn_name FROM school_classes WHERE homeroom_teacher_id IS NULL AND gvcn_name IS NOT NULL
      `);
      if (unmatched.rows.length > 0) {
        console.warn('[DB INIT] Classes with unmatched homeroom_teacher_id:', unmatched.rows.map(r => `${r.class_name} (gvcn_name: ${r.gvcn_name})`).join(', '));
      }
    } catch (backfillErr) {
      console.warn('[DB INIT] homeroom_teacher_id backfill warning:', backfillErr.message);
    }

    // ===== Parent-Student relations & Message channels =====
    await query(`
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

      -- 9. BẢNG GIAO DỊCH THANH TOÁN HỌC PHÍ (PAYMENTS & AUDIT RECONCILIATION)
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        order_code VARCHAR(50) UNIQUE NOT NULL,
        tuition_id INT NOT NULL REFERENCES tuitions(id) ON DELETE CASCADE,
        student_code VARCHAR(30) NOT NULL,
        amount NUMERIC(12, 2) NOT NULL,
        payment_method VARCHAR(30) DEFAULT 'VIETQR',
        bank_bin VARCHAR(10) DEFAULT '970422',
        bank_account_no VARCHAR(50) DEFAULT '0981316779',
        bank_transaction_id VARCHAR(100),
        status VARCHAR(20) DEFAULT 'OPEN', -- OPEN, PENDING, PAID, REJECTED, EXPIRED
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
      CREATE INDEX IF NOT EXISTS idx_payments_tuition_id ON payments(tuition_id);
      CREATE INDEX IF NOT EXISTS idx_payments_order_code ON payments(order_code);
      CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

      -- Bảng Nhật ký kiểm toán tập trung (Centralized Audit Trail - Non-Repudiation)
      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        timestamp TIMESTAMPTZ DEFAULT NOW(),
        action VARCHAR(50) NOT NULL,
        username VARCHAR(50) NOT NULL,
        role VARCHAR(50) NOT NULL,
        entity VARCHAR(50) NOT NULL,
        entity_id VARCHAR(100),
        previous_value TEXT,
        new_value TEXT,
        ip_address VARCHAR(45)
      );
      CREATE INDEX IF NOT EXISTS idx_audit_logs_user_action ON audit_logs(username, action, timestamp);
      CREATE INDEX IF NOT EXISTS idx_grade_books_class_subject_sem ON grade_books(class_name, subject_name, semester);
      CREATE INDEX IF NOT EXISTS idx_attendances_class_date_status ON attendances(class_name, att_date, status);

      ALTER TABLE parent_messages ADD COLUMN IF NOT EXISTS conversation_type VARCHAR(20) NOT NULL DEFAULT 'GVCN';
      ALTER TABLE parent_messages ADD COLUMN IF NOT EXISTS sender_id INT REFERENCES users(id);
      ALTER TABLE parent_messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

      -- Chuẩn hóa tin nhắn do BGH gửi về đúng kênh BGH
      UPDATE parent_messages
      SET conversation_type = 'BGH'
      WHERE from_role = 'bgh' AND (conversation_type IS NULL OR conversation_type != 'BGH');
    `);


  } catch (err) {
    console.error('[DB INIT ERROR] Không thể khởi tạo schema PostgreSQL:', err.message);
    throw err;
  }
}

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

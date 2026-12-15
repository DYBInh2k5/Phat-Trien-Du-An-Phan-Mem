-- 20261213090000_conduct_records_grade_reviews.sql
-- Migrator tự bọc file trong transaction: KHÔNG viết BEGIN/COMMIT.
--
-- KAN-208 (PBI-91): conduct_records — nhật ký rèn luyện (khen thưởng / vi phạm / nhận xét) của học sinh.
--   Chỉ GVCN của lớp và ADMIN/BGH được tạo/sửa/xóa (kiểm ở service). Xóa = xóa mềm.
-- KAN-219 (PBI-102) + KAN-211 (PBI-94): grade_review_requests — đơn phúc khảo một đầu điểm.
--   HS/PH gửi cho đúng học sinh mình được xem; GV bộ môn được phân công hoặc ADMIN/BGH duyệt.
--   Mỗi đầu điểm chỉ có tối đa 1 đơn đang chờ.

CREATE TABLE IF NOT EXISTS conduct_records (
  id             uuid        NOT NULL DEFAULT uuidv7(),
  enrollment_id  uuid        NOT NULL,
  semester_id    uuid        NOT NULL,
  record_date    date        NOT NULL,
  kind           text        NOT NULL,
  title          text        NOT NULL,
  description    text        NULL,
  recorded_by    uuid        NOT NULL,
  updated_by     uuid        NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  deleted_at     timestamptz NULL,
  CONSTRAINT pk_conduct_records PRIMARY KEY (id),
  CONSTRAINT fk_conduct_records_enrollment_id FOREIGN KEY (enrollment_id) REFERENCES enrollments (id) ON DELETE RESTRICT,
  CONSTRAINT fk_conduct_records_semester_id   FOREIGN KEY (semester_id)   REFERENCES semesters (id)   ON DELETE RESTRICT,
  CONSTRAINT fk_conduct_records_recorded_by   FOREIGN KEY (recorded_by)   REFERENCES users (id)       ON DELETE RESTRICT,
  CONSTRAINT fk_conduct_records_updated_by    FOREIGN KEY (updated_by)    REFERENCES users (id)       ON DELETE RESTRICT,
  CONSTRAINT ck_conduct_records_kind        CHECK (kind IN ('KHEN_THUONG', 'VI_PHAM', 'NHAN_XET')),
  CONSTRAINT ck_conduct_records_title       CHECK (char_length(btrim(title)) BETWEEN 3 AND 200),
  CONSTRAINT ck_conduct_records_description CHECK (description IS NULL OR char_length(description) <= 2000),
  CONSTRAINT ck_conduct_records_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_conduct_records_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_conduct_records_enrollment_id ON conduct_records (enrollment_id, record_date);
CREATE INDEX IF NOT EXISTS ix_conduct_records_semester_id   ON conduct_records (semester_id);
CREATE INDEX IF NOT EXISTS ix_conduct_records_recorded_by   ON conduct_records (recorded_by);
CREATE INDEX IF NOT EXISTS ix_conduct_records_updated_by    ON conduct_records (updated_by);
CREATE OR REPLACE TRIGGER trg_conduct_records_set_updated_at
  BEFORE UPDATE ON conduct_records FOR EACH ROW EXECUTE FUNCTION set_updated_at();


CREATE TABLE IF NOT EXISTS grade_review_requests (
  id              uuid         NOT NULL DEFAULT uuidv7(),
  score_entry_id  uuid         NOT NULL,
  submitted_by    uuid         NOT NULL,
  reason          text         NOT NULL,
  original_score  numeric(3,1) NOT NULL,          -- điểm lúc gửi đơn (đầu điểm có thể bị sửa sau đó)
  status          text         NOT NULL DEFAULT 'PENDING',
  new_score       numeric(3,1) NULL,              -- điểm sau phúc khảo (chỉ khi APPROVED)
  reviewed_by     uuid         NULL,
  reviewed_at     timestamptz  NULL,
  review_note     text         NULL,
  created_at      timestamptz  NOT NULL DEFAULT now(),
  updated_at      timestamptz  NOT NULL DEFAULT now(),
  deleted_at      timestamptz  NULL,
  CONSTRAINT pk_grade_review_requests PRIMARY KEY (id),
  CONSTRAINT fk_grade_review_requests_score_entry_id FOREIGN KEY (score_entry_id) REFERENCES score_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grade_review_requests_submitted_by   FOREIGN KEY (submitted_by)   REFERENCES users (id)         ON DELETE RESTRICT,
  CONSTRAINT fk_grade_review_requests_reviewed_by    FOREIGN KEY (reviewed_by)    REFERENCES users (id)         ON DELETE RESTRICT,
  CONSTRAINT ck_grade_review_requests_reason CHECK (char_length(btrim(reason)) BETWEEN 10 AND 2000),
  CONSTRAINT ck_grade_review_requests_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  CONSTRAINT ck_grade_review_requests_scores CHECK (original_score BETWEEN 0 AND 10
                                                    AND (new_score IS NULL OR new_score BETWEEN 0 AND 10)
                                                    AND ((status = 'APPROVED') = (new_score IS NOT NULL))),
  CONSTRAINT ck_grade_review_requests_review CHECK ((status IN ('APPROVED', 'REJECTED')) = (reviewed_at IS NOT NULL)
                                                    AND (reviewed_at IS NULL) = (reviewed_by IS NULL)
                                                    AND (status <> 'REJECTED' OR review_note IS NOT NULL)),
  CONSTRAINT ck_grade_review_requests_review_note CHECK (review_note IS NULL OR char_length(review_note) <= 2000),
  CONSTRAINT ck_grade_review_requests_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT ck_grade_review_requests_deleted_after_created CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_grade_review_requests_score_entry_id ON grade_review_requests (score_entry_id);
CREATE INDEX IF NOT EXISTS ix_grade_review_requests_submitted_by   ON grade_review_requests (submitted_by);
CREATE INDEX IF NOT EXISTS ix_grade_review_requests_reviewed_by    ON grade_review_requests (reviewed_by);
CREATE INDEX IF NOT EXISTS ix_grade_review_requests_pending
  ON grade_review_requests (created_at) WHERE status = 'PENDING' AND deleted_at IS NULL;
-- Mỗi đầu điểm tối đa 1 đơn đang chờ (chống gửi trùng, kể cả khi 2 request song song).
CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_review_requests_pending_entry
  ON grade_review_requests (score_entry_id) WHERE status = 'PENDING' AND deleted_at IS NULL;
CREATE OR REPLACE TRIGGER trg_grade_review_requests_set_updated_at
  BEFORE UPDATE ON grade_review_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Thông báo trong app cho MỌI vai trò (kể cả HS/PH) + hàng đợi gửi realtime (Pusher Channels).
-- Thông báo được ghi CÙNG transaction với nghiệp vụ (duyệt đơn, điểm danh...), sau đó tiến trình nền
-- gửi lên Pusher và tự thử lại khi lỗi: Pusher sập không làm hỏng nghiệp vụ, cũng không mất tin.

CREATE TABLE IF NOT EXISTS notifications (
  id                 uuid        NOT NULL DEFAULT uuidv7(),
  user_id            uuid        NOT NULL,
  type               text        NOT NULL,              -- 'LEAVE_REVIEWED', 'ATTENDANCE_ABSENT', ...
  title              text        NOT NULL,
  body               text        NOT NULL,
  link               text        NULL,                  -- đường dẫn trong app, vd '/leave-requests/<id>'
  entity_table       text        NULL,
  entity_id          uuid        NULL,
  data               jsonb       NOT NULL DEFAULT '{}',
  dedupe_key         text        NULL,                  -- chống gửi trùng / gộp tin (theo từng người nhận)
  read_at            timestamptz NULL,
  delivery_status    text        NOT NULL DEFAULT 'PENDING',
  delivery_attempts  smallint    NOT NULL DEFAULT 0,
  next_attempt_at    timestamptz NOT NULL DEFAULT now(),
  delivered_at       timestamptz NULL,
  last_error         text        NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_notifications PRIMARY KEY (id),
  CONSTRAINT fk_notifications_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT ck_notifications_type   CHECK (type ~ '^[A-Z][A-Z0-9_]{2,49}$'),
  CONSTRAINT ck_notifications_title  CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  CONSTRAINT ck_notifications_body   CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  CONSTRAINT ck_notifications_link   CHECK (link IS NULL OR (link ~ '^/' AND char_length(link) <= 300)),
  CONSTRAINT ck_notifications_entity CHECK ((entity_table IS NULL) = (entity_id IS NULL)),
  CONSTRAINT ck_notifications_data   CHECK (jsonb_typeof(data) = 'object'),
  CONSTRAINT ck_notifications_delivery_status CHECK (delivery_status IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED')),
  CONSTRAINT ck_notifications_delivery_attempts CHECK (delivery_attempts BETWEEN 0 AND 100),
  CONSTRAINT ck_notifications_updated_after_created CHECK (updated_at >= created_at)
);
CREATE INDEX IF NOT EXISTS ix_notifications_user_created ON notifications (user_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS ix_notifications_user_unread  ON notifications (user_id) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_notifications_pending      ON notifications (next_attempt_at) WHERE delivery_status = 'PENDING';
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_user_dedupe
  ON notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

CREATE OR REPLACE TRIGGER trg_notifications_set_updated_at
  BEFORE UPDATE ON notifications FOR EACH ROW EXECUTE FUNCTION set_updated_at();

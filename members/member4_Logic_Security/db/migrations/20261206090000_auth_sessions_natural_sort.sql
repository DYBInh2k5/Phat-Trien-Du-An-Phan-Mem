-- 1) Trạng thái thu hồi phiên chuyển từ bộ nhớ vào DB: sống qua restart, dùng chung nhiều instance.
--    Không lưu token, chỉ lưu sid/jti (id ngẫu nhiên) + hạn để dọn.
-- 2) Collation sắp xếp "tự nhiên" cho tên lớp: 10A2 trước 10A10 (ICU kn = numeric ordering).

CREATE COLLATION IF NOT EXISTS natural_vi (provider = icu, locale = 'vi-u-kn-true');

-- Phiên đã đăng xuất / bị thu hồi (logout, phát hiện dùng lại refresh token, switch-back).
CREATE TABLE IF NOT EXISTS auth_revoked_sessions (
  sid         text        NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_auth_revoked_sessions PRIMARY KEY (sid),
  CONSTRAINT ck_auth_revoked_sessions_sid CHECK (char_length(sid) BETWEEN 1 AND 100)
);
CREATE INDEX IF NOT EXISTS ix_auth_revoked_sessions_expires_at ON auth_revoked_sessions (expires_at);

-- Refresh token đã dùng (xoay vòng 1 lần); PK làm phép "đánh dấu" nguyên tử.
CREATE TABLE IF NOT EXISTS auth_used_refresh_tokens (
  jti         text        NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_auth_used_refresh_tokens PRIMARY KEY (jti),
  CONSTRAINT ck_auth_used_refresh_tokens_jti CHECK (char_length(jti) BETWEEN 1 AND 100)
);
CREATE INDEX IF NOT EXISTS ix_auth_used_refresh_tokens_expires_at ON auth_used_refresh_tokens (expires_at);

-- "Đăng xuất mọi phiên": token phát hành tại/trước mốc này (ms, theo đồng hồ app) bị từ chối.
CREATE TABLE IF NOT EXISTS auth_user_token_cutoffs (
  user_id            uuid        NOT NULL,
  revoked_before_ms  bigint      NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_auth_user_token_cutoffs PRIMARY KEY (user_id),
  CONSTRAINT fk_auth_user_token_cutoffs_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT ck_auth_user_token_cutoffs_ms CHECK (revoked_before_ms > 0),
  CONSTRAINT ck_auth_user_token_cutoffs_updated_after_created CHECK (updated_at >= created_at)
);
CREATE OR REPLACE TRIGGER trg_auth_user_token_cutoffs_set_updated_at
  BEFORE UPDATE ON auth_user_token_cutoffs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3) Unique tên không phân biệt hoa/thường phải đúng với tiếng Việt: lower() theo collation mặc định
--    của DB (C/libc) không hạ "Ữ" => "ữ", nên "NGỮ VĂN" lọt qua index trùng với "Ngữ văn". Dùng ICU.
DROP INDEX IF EXISTS uq_subjects_name_active;
CREATE UNIQUE INDEX uq_subjects_name_active
  ON subjects (lower(name COLLATE "und-x-icu")) WHERE deleted_at IS NULL;
DROP INDEX IF EXISTS uq_classes_year_name_active;
CREATE UNIQUE INDEX uq_classes_year_name_active
  ON classes (school_year_id, lower(name COLLATE "und-x-icu")) WHERE deleted_at IS NULL;

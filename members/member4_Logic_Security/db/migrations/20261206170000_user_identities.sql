-- Đăng nhập bằng tài khoản bên ngoài (hiện chỉ Google). Mỗi dòng: 1 tài khoản Google <-> 1 tài khoản hệ thống.
-- Không tự tạo tài khoản: người dùng phải đăng nhập bằng mật khẩu trước rồi tự liên kết.
-- subject = claim "sub" của Google (cố định, không đổi khi người dùng đổi email). email chỉ để hiển thị.

CREATE TABLE IF NOT EXISTS user_identities (
  id            uuid        NOT NULL DEFAULT uuidv7(),
  user_id       uuid        NOT NULL,
  provider      text        NOT NULL,
  subject       text        NOT NULL,
  email         text        NULL,
  last_used_at  timestamptz NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_user_identities PRIMARY KEY (id),
  CONSTRAINT fk_user_identities_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT ck_user_identities_provider CHECK (provider IN ('GOOGLE')),
  CONSTRAINT ck_user_identities_subject CHECK (char_length(subject) BETWEEN 1 AND 255),
  CONSTRAINT ck_user_identities_email CHECK (email IS NULL OR char_length(email) <= 320),
  -- 1 tài khoản Google chỉ gắn với 1 người; 1 người chỉ gắn 1 tài khoản Google
  CONSTRAINT uq_user_identities_provider_subject UNIQUE (provider, subject),
  CONSTRAINT uq_user_identities_user_provider UNIQUE (user_id, provider)
);

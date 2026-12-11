-- Tài khoản tự tạo khi đăng nhập Google lần đầu KHÔNG có mật khẩu dùng được (hash của chuỗi ngẫu nhiên).
-- has_password = false => không cho tự hủy liên kết Google (sẽ không còn cách nào đăng nhập);
-- admin đặt lại mật khẩu => true. Mọi tài khoản có sẵn đều có mật khẩu => mặc định true.
ALTER TABLE users ADD COLUMN IF NOT EXISTS has_password boolean NOT NULL DEFAULT true;

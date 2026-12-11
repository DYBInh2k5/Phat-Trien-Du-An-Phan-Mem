-- Sửa lỗi: v_user_active_roles chỉ loại tài khoản đã xóa, chưa loại tài khoản LOCKED / DISABLED.
-- Hệ quả trước đây: cảnh báo gửi theo role vẫn đếm (và ghi alert_recipients cho) người đã bị khóa;
-- gửi tới một role mà mọi người đều bị khóa vẫn tạo được cảnh báo không ai đọc được.
CREATE OR REPLACE VIEW v_user_active_roles AS
SELECT ur.user_id, ur.role
FROM user_roles ur
JOIN users u ON u.id = ur.user_id
WHERE ur.deleted_at IS NULL AND u.deleted_at IS NULL AND u.status = 'ACTIVE';

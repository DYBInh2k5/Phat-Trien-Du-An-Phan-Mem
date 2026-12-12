-- 20261206041023_fix_updated_at_race.sql
-- Migrator tự bọc file trong transaction: KHÔNG viết BEGIN/COMMIT.
-- Đã chạy trên môi trường chung thì KHÔNG sửa file này nữa, hãy tạo migration mới.
--
-- Sửa race condition (tìm thấy bởi E2E: 5 request điểm danh cùng buổi gửi song song):
--   now() = thời điểm BẮT ĐẦU transaction. Transaction B bắt đầu trước, transaction A INSERT + COMMIT sau;
--   khi B UPDATE (ON CONFLICT DO UPDATE) dòng của A thì updated_at = now() của B < created_at của A
--   => vi phạm ck_*_updated_after_created => API trả 422 dù dữ liệu hợp lệ.
-- Cách sửa: updated_at không bao giờ lùi so với giá trị cũ (mà giá trị cũ luôn >= created_at nhờ CHECK).
-- Áp dụng cho MỌI bảng vì tất cả trigger trg_*_set_updated_at dùng chung hàm này.

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := GREATEST(now(), OLD.updated_at);
  RETURN NEW;
END;
$$;

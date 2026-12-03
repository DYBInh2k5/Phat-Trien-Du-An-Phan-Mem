# Hướng dẫn Đóng góp & Quy trình Làm việc Nhóm (Contributing Guide)

Tài liệu này áp dụng cho tất cả thành viên nhóm **Group 2_PTDAPM** khi làm việc trên repository **HTQLLH**.

## 1. Quy tắc nhánh `main` (Branch Protection)
- Nhánh `main` đã bật bảo vệ:
  - ✅ **Require a pull request before merging**: Mọi thay đổi phải đi qua Pull Request.
  - ✅ **Require status checks to pass (`CI Summary Gate`)**: Chỉ được merge khi cả **6/6 CI checks** đều xanh.
- Không push trực tiếp lên `main`.

## 2. Quy trình tạo nhánh & mở Pull Request
```bash
# 1. Cập nhật nhánh main mới nhất
git checkout main
git pull origin main

# 2. Tạo nhánh riêng cho nhiệm vụ / Issue
git checkout -b fix/issue-10-bgh-vietqr

# 3. Code, kiểm thử và commit
git add .
git commit -m "feat(tuition): bổ sung giao diện duyệt VietQR cho BGH (#10)"

# 4. Đẩy nhánh lên GitHub
git push -u origin fix/issue-10-bgh-vietqr
```
Sau đó mở **Pull Request** vào `main`, chọn mẫu PR có sẵn, gắn `Closes #<số_issue>`, đợi `CI Summary Gate` xanh rồi bấm **Merge pull request**.

## 3. Tiêu chuẩn Mã nguồn & Chú thích (`AGENTS.md`)
- Mọi tệp mã nguồn tạo mới hoặc chỉnh sửa **bắt buộc có chú thích tiếng Việt** (Header đầu tệp, JSDoc cho hàm/lớp, inline comments giải thích logic).
- Toàn bộ lược đồ PostgreSQL được quản lý tập trung tại `database/schema.sql`.
- Đồng bộ trạng thái task trên **Jira (`KAN`)**, **ClickUp**, **Trello** và `docs/jira_import_product_backlog.csv`.

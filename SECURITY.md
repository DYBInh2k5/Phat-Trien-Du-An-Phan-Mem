# Chính sách Bảo mật (Security Policy)

## Phiên bản được hỗ trợ

| Phiên bản | Trạng thái hỗ trợ |
| --- | --- |
| `main` (v1.0.0 / Sprint 5–6) | ✅ Đang hỗ trợ & cập nhật bảo mật |
| Các nhánh cũ hơn | ❌ Không còn hỗ trợ |

## Quy tắc bảo mật nội bộ dự án
1. **Không commit bí mật**: Tuyệt đối không đưa `.env`, chuỗi kết nối PostgreSQL, `JWT_SECRET`, khóa API hoặc thông tin tài khoản thật lên Git.
2. **Truy vấn tham số hóa**: Mọi truy vấn SQL phải dùng tham số `$1, $2, ...` (`pg` parameterized queries) để chống SQL Injection.
3. **Phân quyền RBAC**: Mọi route Backend phải kiểm tra JWT (`authenticateToken`) và phân quyền vai trò (`BGH`, `GV`, `HS`, `PH`) trước khi xử lý nghiệp vụ.

## Báo cáo lỗ hổng bảo mật
Nếu phát hiện lỗ hổng bảo mật trong mã nguồn hoặc cấu hình triển khai, vui lòng:
- Không công khai chi tiết khai thác trên Issue công cộng.
- Mở **Private Security Advisory** tại tab **Security** của repository hoặc liên hệ trực tiếp trưởng nhóm qua GitHub `@DYBInh2k5`.

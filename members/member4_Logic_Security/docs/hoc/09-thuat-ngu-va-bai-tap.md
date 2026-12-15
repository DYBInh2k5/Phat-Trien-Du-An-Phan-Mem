# 9. Thuật ngữ & bài tập

## 9.1. Thuật ngữ

### Nghiệp vụ trường học

| Thuật ngữ            | Nghĩa                                                                   |
| -------------------- | ----------------------------------------------------------------------- |
| BGH                  | Ban giám hiệu (hiệu trưởng, hiệu phó)                                   |
| GVCN                 | Giáo viên chủ nhiệm (không phải role, suy ra từ `homeroom_assignments`) |
| GVBM                 | Giáo viên bộ môn (được phân công dạy một môn ở một lớp)                 |
| HS, PH               | Học sinh, phụ huynh                                                     |
| TT22                 | Thông tư 22/2021/TT-BGDĐT về đánh giá học sinh THCS, THPT               |
| TX, GK, CK           | Điểm thường xuyên, giữa kỳ, cuối kỳ                                     |
| ĐTBmhk, ĐTBmcn       | Điểm trung bình môn học kỳ, cả năm                                      |
| Sổ điểm              | Một môn × một lớp × một học kỳ                                          |
| Xếp lớp (enrollment) | Học sinh học ở lớp nào trong năm học nào                                |
| Phân công giảng dạy  | GV nào dạy môn nào, lớp nào, học kỳ nào                                 |

### Kỹ thuật

| Thuật ngữ              | Nghĩa                                                                                | Ở đâu trong dự án              |
| ---------------------- | ------------------------------------------------------------------------------------ | ------------------------------ |
| REST                   | Phong cách thiết kế API theo tài nguyên + method HTTP                                | Chương 1                       |
| Endpoint               | Một cặp method + đường dẫn, vd `POST /auth/login`                                    | Chương 6                       |
| Envelope               | "Vỏ" chung của response: `{ success, data, meta }` / `{ success, error, requestId }` | `route.js`, `error-handler.js` |
| Idempotent             | Gọi nhiều lần cho cùng kết quả như gọi một lần (GET, PUT, DELETE)                    | Chương 1.3                     |
| Middleware             | Hàm chạy giữa request và handler (xác thực, validate, rate limit)                    | `src/common/middleware/`       |
| JWT                    | Token có chữ ký: `header.payload.signature`                                          | `token-service.js`             |
| Access / refresh token | Token ngắn hạn để gọi API / dài hạn để xin token mới                                 | Chương 3.3                     |
| Token rotation         | Mỗi refresh token chỉ dùng 1 lần, dùng xong cấp cái mới                              | `auth.service.js` `refresh`    |
| bcrypt                 | Thuật toán băm mật khẩu chậm có chủ đích (chống dò)                                  | `password-hasher.js`           |
| RBAC                   | Role-Based Access Control — phân quyền theo vai trò                                  | `permissions.js`               |
| BOLA / IDOR            | Đổi id trong URL để xem dữ liệu người khác                                           | `scope.js`                     |
| Impersonation          | Admin đăng nhập thay người khác để hỗ trợ                                            | `switch-role`                  |
| Rate limit             | Giới hạn số request trong một khoảng thời gian                                       | `rate-limit.js`                |
| Fail-open              | Dịch vụ phụ lỗi thì cho qua thay vì chặn hết                                         | Upstash                        |
| Transaction            | Nhóm câu SQL "hoặc tất cả, hoặc không gì cả"                                         | `withTransaction`              |
| Soft delete            | Xóa bằng cách đặt `deleted_at`, không xóa dòng                                       | Mọi bảng chính                 |
| Migration              | File SQL thay đổi schema, chạy theo thứ tự, không sửa lại                            | `db/migrations/`               |
| Trigger                | Hàm DB tự chạy khi INSERT/UPDATE/DELETE                                              | Chương 4.7                     |
| View                   | Câu SELECT được đặt tên, dùng như bảng                                               | Chương 4.6                     |
| 3NF                    | Chuẩn hóa: mỗi sự thật chỉ lưu ở một nơi                                             | Chương 4.1                     |
| Outbox                 | Ghi "việc cần gửi" vào DB cùng transaction, tiến trình khác gửi sau                  | Chương 7.3                     |
| Dependency Injection   | Truyền phụ thuộc vào thay vì tự `import` cứng, để dễ thay khi test                   | `container.js`                 |
| OpenAPI / Swagger      | Chuẩn mô tả API bằng JSON / giao diện thử API                                        | `/api/v1/docs`                 |
| Contract test          | Kiểm response luôn đúng "hợp đồng" đã công bố                                        | E2E `lib/client.js`            |
| Coverage               | Tỉ lệ dòng code được test chạy qua                                                   | `npm run test:coverage`        |
| JWKS                   | Danh sách khóa công khai dạng JSON (Google công bố để kiểm token)                    | `google.js`                    |
| CORS                   | Trình duyệt chỉ cho trang ở origin được phép gọi API                                 | `CORS_ORIGINS`                 |

## 9.2. Bài tập tự học

Làm theo thứ tự, mỗi bài dựa trên bài trước. Gợi ý đáp án nằm trong code và test hiện có.

### Mức 1 — Đọc và gọi API

1. Mở Swagger, đăng nhập `gv.an`, gọi `GET /gradebooks`. Response có `meta` không? Vì sao?
2. Đăng nhập `HS001`, gọi `GET /dashboard/bgh`. Status gì? Lỗi đó do tầng phân quyền nào chặn?
3. Gọi `POST /auth/login` 6 lần liền với mật khẩu sai. Lần thứ 6 trả gì? Header nào cho biết bao lâu nữa thử lại?
4. Đăng nhập, đợi 15 phút (hoặc đặt `ACCESS_TOKEN_TTL_SECONDS=30`), gọi lại `GET /auth/me`. Rồi dùng refresh token
   lấy token mới. Dùng **lại** refresh token cũ lần nữa: chuyện gì xảy ra với token mới vừa nhận?

### Mức 2 — Đọc code

5. Mở `src/common/http/route.js`. Viết lại bằng lời thứ tự middleware cho route `POST /leave-requests`.
6. Trong `scope.js`, GV thấy những học sinh nào? Nếu GV vừa là phụ huynh của một em ở lớp khác thì sao?
7. Trong `gradebooks.service.js`, hàm `transition` làm gì để hai người bấm "duyệt" cùng lúc không làm hỏng dữ liệu?
8. Tìm trigger chặn sửa điểm khi sổ đã khóa. Vì sao cần chặn ở DB khi service đã chặn rồi?

### Mức 3 — Sửa code (kèm test)

9. Thêm query `?subjectId=` cho `GET /gradebooks` (nếu chưa có) hoặc một bộ lọc tương tự. Viết test integration.
10. Thêm permission mới `report:read` cho ADMIN, BGH và một route `GET /reports/summary` trả số học sinh theo khối.
    Chạy `rbac-matrix.test.js`: route mới có tự được kiểm không?
11. Viết migration thêm cột `classes.max_students smallint NULL` + CHECK `> 0`. Chặn xếp lớp khi lớp đã đủ (409).
12. Chạy `npm run docs:api`, mở chương 6: route mới của bài 10 đã xuất hiện chưa?

### Mức 4 — Thiết kế

13. Muốn PH nhận thông báo cả khi đóng app (push notification). Cần thêm gì? (Gợi ý: Pusher Beams / FCM, bảng lưu
    device token, outbox đã có.)
14. Tài khoản tạo từ Google chưa gắn học sinh. Thiết kế API để admin gắn tài khoản đó với hồ sơ học sinh: method, path,
    permission, điều kiện lỗi (409 khi học sinh đã có tài khoản...).
15. Học phí (`tuition_invoices`, `tuition_payments`) đã có bảng nhưng chưa có API. Thiết kế danh sách endpoint và ai
    được gọi.

## 9.3. Đọc thêm

| Chủ đề           | Nguồn                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------- |
| HTTP status code | MDN Web Docs: "HTTP response status codes"                                                |
| REST             | Roy Fielding, luận án chương 5 (gốc của REST); Microsoft "REST API design best practices" |
| Bảo mật API      | OWASP API Security Top 10 (2023)                                                          |
| JWT              | jwt.io (giải mã thử token), RFC 7519                                                      |
| Postgres         | Tài liệu chính thức: Constraints, Triggers, Transaction Isolation                         |
| Express 5        | expressjs.com, mục "Migrating to Express 5"                                               |
| Mermaid          | mermaid.js.org (cú pháp sơ đồ dùng trong tài liệu này)                                    |

---

Trước: [8. Kiểm thử](08-kiem-thu.md) · Về [mục lục](README.md)

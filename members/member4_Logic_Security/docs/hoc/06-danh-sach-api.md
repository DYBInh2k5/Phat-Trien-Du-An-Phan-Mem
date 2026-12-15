# 6. Danh sách API

> File này **sinh tự động** từ khai báo route (`npm run docs:api`), đừng sửa tay. Mô tả đầy đủ, schema request/response
> và nút "Try it out" có ở Swagger: `http://localhost:3000/api/v1/docs`.

Tổng cộng **98 endpoint** trong **14 nhóm**. Mọi đường dẫn bên dưới đều nằm sau tiền tố `/api/v1`
(ví dụ `POST /auth/login` là `POST /api/v1/auth/login`).

Cách đọc bảng:

- **Ai gọi được**: tầng 1 phân quyền (role). Tầng 2 (chỉ dữ liệu của mình / lớp mình) nằm trong service, xem
  [chương 3](03-xac-thuc-phan-quyen.md).
- **Giới hạn**: rate limit. "Theo IP" là giới hạn trước khi đăng nhập; "N / phút / người" là theo tài khoản.
- `{id}` là tham số đường dẫn (uuid).

## Mục lục

- [Auth](#auth)
- [Users](#users)
- [Catalog](#catalog)
- [Students](#students)
- [Teaching assignments](#teaching-assignments)
- [Gradebooks](#gradebooks)
- [Attendance](#attendance)
- [Leave requests](#leave-requests)
- [Conduct records](#conduct-records)
- [Grade review requests](#grade-review-requests)
- [Alerts](#alerts)
- [Dashboard](#dashboard)
- [Uploads](#uploads)
- [Notifications](#notifications)

## Auth

| Method   | Đường dẫn           | Việc                                                                            | Ai gọi được            | Giới hạn            |
| -------- | ------------------- | ------------------------------------------------------------------------------- | ---------------------- | ------------------- |
| `POST`   | `/auth/register`    | HS/PH tự đăng ký (xác minh ngày sinh hoặc SĐT phụ huynh)                        | Công khai              | Theo IP             |
| `POST`   | `/auth/login`       | Đăng nhập, nhận access + refresh token                                          | Công khai              | Theo IP             |
| `POST`   | `/auth/google`      | Đăng nhập bằng Google (gửi Google ID token, nhận access + refresh token)        | Công khai              | Theo IP             |
| `GET`    | `/auth/identities`  | Các tài khoản đăng nhập ngoài đã liên kết (Google) + server có bật Google không | Mọi người đã đăng nhập |                     |
| `POST`   | `/auth/google/link` | Liên kết tài khoản Google vào tài khoản đang đăng nhập (cần nhập lại mật khẩu)  | Mọi người đã đăng nhập | 5 / 15 phút / người |
| `DELETE` | `/auth/google/link` | Hủy liên kết Google (vẫn đăng nhập được bằng mật khẩu)                          | Mọi người đã đăng nhập |                     |
| `POST`   | `/auth/refresh`     | Xoay vòng refresh token                                                         | Công khai              | Theo IP             |
| `POST`   | `/auth/logout`      | Đăng xuất phiên hiện tại                                                        | Mọi người đã đăng nhập |                     |
| `POST`   | `/auth/logout-all`  | Đăng xuất mọi phiên                                                             | Mọi người đã đăng nhập |                     |
| `GET`    | `/auth/me`          | Thông tin tài khoản, học sinh liên kết, lớp chủ nhiệm                           | Mọi người đã đăng nhập |                     |
| `POST`   | `/auth/switch-role` | Admin đăng nhập thay người khác / đổi vai trò demo                              | Mọi người đã đăng nhập |                     |
| `POST`   | `/auth/switch-back` | Quay về tài khoản gốc                                                           | Mọi người đã đăng nhập |                     |

## Users

| Method   | Đường dẫn                  | Việc                                                   | Ai gọi được            | Giới hạn            |
| -------- | -------------------------- | ------------------------------------------------------ | ---------------------- | ------------------- |
| `PATCH`  | `/users/me`                | Cập nhật hồ sơ của tôi (họ tên, email, SĐT, avatarUrl) | Mọi người đã đăng nhập |                     |
| `PUT`    | `/users/me/password`       | Đổi mật khẩu của tôi (đăng xuất mọi phiên)             | Mọi người đã đăng nhập | 5 / 15 phút / người |
| `POST`   | `/users`                   | Admin cấp tài khoản (kèm hồ sơ GV/BGH, HS hoặc PH)     | ADMIN                  |                     |
| `GET`    | `/users`                   | Danh sách tài khoản                                    | ADMIN                  |                     |
| `GET`    | `/users/{id}`              | Chi tiết tài khoản                                     | ADMIN                  |                     |
| `PUT`    | `/users/{id}/password`     | Admin đặt lại mật khẩu                                 | ADMIN                  |                     |
| `POST`   | `/users/{id}/roles`        | Cấp thêm role                                          | ADMIN                  |                     |
| `DELETE` | `/users/{id}/roles/{role}` | Thu hồi role (trừ ADMIN)                               | ADMIN                  |                     |
| `DELETE` | `/users/{id}`              | Xóa mềm tài khoản (trừ ADMIN) và thu hồi mọi phiên     | ADMIN                  |                     |

## Catalog

| Method   | Đường dẫn                     | Việc                                                                  | Ai gọi được    | Giới hạn |
| -------- | ----------------------------- | --------------------------------------------------------------------- | -------------- | -------- |
| `GET`    | `/school-years`               | Danh sách năm học                                                     | Mọi vai trò    |          |
| `POST`   | `/school-years`               | Tạo năm học (luôn ở trạng thái PLANNING)                              | ADMIN, BGH     |          |
| `PATCH`  | `/school-years/{id}`          | Sửa ngày bắt đầu/kết thúc năm học                                     | ADMIN, BGH     |          |
| `POST`   | `/school-years/{id}/activate` | Chuyển sang năm học này (PLANNING → ACTIVE, năm đang ACTIVE → CLOSED) | ADMIN, BGH     |          |
| `POST`   | `/school-years/{id}/close`    | Kết thúc năm học (ACTIVE → CLOSED, không mở lại)                      | ADMIN, BGH     |          |
| `GET`    | `/semesters`                  | Danh sách học kỳ                                                      | Mọi vai trò    |          |
| `POST`   | `/semesters`                  | Tạo học kỳ                                                            | ADMIN, BGH     |          |
| `PATCH`  | `/semesters/{id}`             | Sửa ngày học kỳ (null = bỏ ngày)                                      | ADMIN, BGH     |          |
| `DELETE` | `/semesters/{id}`             | Xóa mềm học kỳ chưa phát sinh dữ liệu                                 | ADMIN, BGH     |          |
| `GET`    | `/subjects`                   | Danh sách môn học                                                     | Mọi vai trò    |          |
| `POST`   | `/subjects`                   | Tạo môn học (kèm số tiết/năm theo khối)                               | ADMIN, BGH     |          |
| `PATCH`  | `/subjects/{id}`              | Sửa môn học (tên, cách đánh giá, hệ số, danh sách khối)               | ADMIN, BGH     |          |
| `DELETE` | `/subjects/{id}`              | Xóa mềm môn học chưa được dùng                                        | ADMIN, BGH     |          |
| `GET`    | `/teachers`                   | Danh sách giáo viên                                                   | ADMIN, BGH, GV |          |
| `GET`    | `/classes`                    | Danh sách lớp (mine=true: lớp tôi chủ nhiệm/dạy)                      | Mọi vai trò    |          |
| `POST`   | `/classes`                    | Tạo lớp                                                               | ADMIN, BGH     |          |
| `GET`    | `/classes/{id}`               | Chi tiết lớp (kèm GVCN hiện tại)                                      | Mọi vai trò    |          |
| `PATCH`  | `/classes/{id}`               | Sửa lớp (tên, khối, phòng)                                            | ADMIN, BGH     |          |
| `DELETE` | `/classes/{id}`               | Xóa mềm lớp chưa phát sinh dữ liệu                                    | ADMIN, BGH     |          |
| `PUT`    | `/classes/{id}/homeroom`      | Phân công / đổi GVCN                                                  | ADMIN, BGH     |          |
| `GET`    | `/classes/{id}/students`      | Học sinh của lớp                                                      | ADMIN, BGH, GV |          |
| `POST`   | `/classes/{id}/enrollments`   | Xếp học sinh vào lớp                                                  | ADMIN, BGH     |          |

## Students

| Method   | Đường dẫn                               | Việc                                                               | Ai gọi được | Giới hạn |
| -------- | --------------------------------------- | ------------------------------------------------------------------ | ----------- | -------- |
| `GET`    | `/students`                             | Danh sách học sinh (lọc theo phạm vi quyền — PBI-40)               | Mọi vai trò |          |
| `POST`   | `/students`                             | Tạo hồ sơ học sinh (photoUrl https)                                | ADMIN, BGH  |          |
| `GET`    | `/students/{id}`                        | Chi tiết học sinh + phụ huynh                                      | Mọi vai trò |          |
| `PATCH`  | `/students/{id}`                        | Cập nhật hồ sơ học sinh                                            | ADMIN, BGH  |          |
| `DELETE` | `/students/{id}`                        | Xóa mềm hồ sơ học sinh                                             | ADMIN, BGH  |          |
| `POST`   | `/students/{id}/guardians`              | Thêm phụ huynh (dùng lại hồ sơ PH nếu trùng SĐT)                   | ADMIN, BGH  |          |
| `PATCH`  | `/students/{id}/guardians/{guardianId}` | Sửa quan hệ học sinh–phụ huynh (quan hệ, liên hệ chính, quyền xem) | ADMIN, BGH  |          |
| `DELETE` | `/students/{id}/guardians/{guardianId}` | Gỡ phụ huynh khỏi học sinh (hồ sơ PH vẫn giữ)                      | ADMIN, BGH  |          |
| `PATCH`  | `/guardians/{id}`                       | Sửa hồ sơ phụ huynh (áp dụng cho mọi con của PH)                   | ADMIN, BGH  |          |
| `GET`    | `/students/{id}/grades`                 | Bảng điểm + kết quả học tập TT22 của học sinh trong học kỳ         | Mọi vai trò |          |

## Teaching assignments

| Method   | Đường dẫn                    | Việc                                       | Ai gọi được    | Giới hạn |
| -------- | ---------------------------- | ------------------------------------------ | -------------- | -------- |
| `GET`    | `/teaching-assignments`      | Danh sách phân công (GV chỉ thấy của mình) | ADMIN, BGH, GV |          |
| `POST`   | `/teaching-assignments`      | Phân công GV dạy môn cho lớp trong học kỳ  | ADMIN, BGH     |          |
| `DELETE` | `/teaching-assignments/{id}` | Hủy phân công (xóa mềm)                    | ADMIN, BGH     |          |

## Gradebooks

| Method | Đường dẫn                  | Việc                                                       | Ai gọi được    | Giới hạn |
| ------ | -------------------------- | ---------------------------------------------------------- | -------------- | -------- |
| `GET`  | `/gradebooks`              | Danh sách sổ điểm trong phạm vi phụ trách                  | ADMIN, BGH, GV |          |
| `POST` | `/gradebooks`              | Mở sổ điểm (lớp + môn + học kỳ) ở trạng thái DRAFT         | ADMIN, BGH, GV |          |
| `GET`  | `/gradebooks/{id}`         | Chi tiết sổ điểm: học sinh, đầu điểm, ĐTBmhk               | ADMIN, BGH, GV |          |
| `GET`  | `/gradebooks/{id}/history` | Lịch sử chuyển trạng thái và sửa điểm sau duyệt (audit)    | ADMIN, BGH, GV |          |
| `PUT`  | `/gradebooks/{id}/scores`  | Nhập/sửa điểm hàng loạt (sau duyệt cần reason >= 20 ký tự) | ADMIN, BGH, GV |          |
| `POST` | `/gradebooks/{id}/submit`  | GV nộp sổ (DRAFT → SUBMITTED)                              | ADMIN, BGH, GV |          |
| `POST` | `/gradebooks/{id}/approve` | BGH duyệt sổ (SUBMITTED → APPROVED)                        | ADMIN, BGH     |          |
| `POST` | `/gradebooks/{id}/reject`  | BGH trả sổ về DRAFT kèm lý do, gửi cảnh báo cho GV         | ADMIN, BGH     |          |
| `POST` | `/gradebooks/{id}/lock`    | Khóa sổ (APPROVED → LOCKED) — BGH hoặc GVCN                | ADMIN, BGH, GV |          |
| `POST` | `/gradebooks/{id}/unlock`  | BGH mở khóa sổ (LOCKED → APPROVED) kèm lý do               | ADMIN, BGH     |          |

## Attendance

| Method | Đường dẫn                           | Việc                                        | Ai gọi được    | Giới hạn |
| ------ | ----------------------------------- | ------------------------------------------- | -------------- | -------- |
| `GET`  | `/attendance`                       | Điểm danh (lọc theo phạm vi quyền — PBI-40) | Mọi vai trò    |          |
| `POST` | `/attendance`                       | Điểm danh một buổi cho lớp                  | ADMIN, BGH, GV |          |
| `GET`  | `/students/{id}/conduct-suggestion` | Gợi ý mức rèn luyện từ chuyên cần           | Mọi vai trò    |          |

## Leave requests

| Method | Đường dẫn                     | Việc                                           | Ai gọi được    | Giới hạn           |
| ------ | ----------------------------- | ---------------------------------------------- | -------------- | ------------------ |
| `GET`  | `/leave-requests`             | Đơn xin nghỉ (lọc theo phạm vi quyền — PBI-40) | Mọi vai trò    |                    |
| `POST` | `/leave-requests`             | HS/PH gửi đơn xin nghỉ (attachmentUrl https)   | HS, PH         | 20 / 1 giờ / người |
| `POST` | `/leave-requests/{id}/review` | Duyệt / từ chối đơn — BGH hoặc GVCN            | ADMIN, BGH, GV |                    |
| `POST` | `/leave-requests/{id}/cancel` | Người gửi hủy đơn đang chờ duyệt               | HS, PH         |                    |

## Conduct records

| Method   | Đường dẫn               | Việc                                                        | Ai gọi được    | Giới hạn |
| -------- | ----------------------- | ----------------------------------------------------------- | -------------- | -------- |
| `GET`    | `/conduct-records`      | Nhật ký rèn luyện (lọc theo phạm vi quyền)                  | Mọi vai trò    |          |
| `GET`    | `/conduct-records/{id}` | Chi tiết một bản ghi rèn luyện                              | Mọi vai trò    |          |
| `POST`   | `/conduct-records`      | Ghi nhật ký rèn luyện (chỉ GVCN của lớp hoặc ADMIN/BGH)     | ADMIN, BGH, GV |          |
| `PATCH`  | `/conduct-records/{id}` | Sửa bản ghi rèn luyện (chỉ GVCN của lớp hoặc ADMIN/BGH)     | ADMIN, BGH, GV |          |
| `DELETE` | `/conduct-records/{id}` | Xóa mềm bản ghi rèn luyện (chỉ GVCN của lớp hoặc ADMIN/BGH) | ADMIN, BGH, GV |          |

## Grade review requests

| Method | Đường dẫn                            | Việc                                                     | Ai gọi được    | Giới hạn           |
| ------ | ------------------------------------ | -------------------------------------------------------- | -------------- | ------------------ |
| `GET`  | `/grade-review-requests`             | Đơn phúc khảo điểm (lọc theo phạm vi quyền)              | Mọi vai trò    |                    |
| `GET`  | `/grade-review-requests/{id}`        | Chi tiết đơn phúc khảo                                   | Mọi vai trò    |                    |
| `POST` | `/grade-review-requests`             | HS/PH gửi đơn phúc khảo một đầu điểm đã công bố          | HS, PH         | 20 / 1 giờ / người |
| `POST` | `/grade-review-requests/{id}/review` | Duyệt đơn phúc khảo (GVBM được phân công hoặc ADMIN/BGH) | ADMIN, BGH, GV |                    |
| `POST` | `/grade-review-requests/{id}/cancel` | Người gửi hủy đơn đang chờ                               | HS, PH         |                    |

## Alerts

| Method | Đường dẫn                  | Việc                                            | Ai gọi được    | Giới hạn           |
| ------ | -------------------------- | ----------------------------------------------- | -------------- | ------------------ |
| `GET`  | `/alerts`                  | Cảnh báo của tôi (lọc theo trạng thái / mức độ) | ADMIN, BGH, GV |                    |
| `POST` | `/alerts`                  | Tạo cảnh báo gửi theo người dùng hoặc role      | ADMIN, BGH     | 60 / 1 giờ / người |
| `POST` | `/alerts/dismiss-all`      | Bỏ qua mọi cảnh báo chưa xử lý của tôi          | ADMIN, BGH, GV |                    |
| `POST` | `/alerts/{id}/acknowledge` | Đánh dấu đã tiếp nhận (OPEN → ACKNOWLEDGED)     | ADMIN, BGH, GV |                    |
| `POST` | `/alerts/{id}/dismiss`     | Bỏ qua cảnh báo (→ DISMISSED)                   | ADMIN, BGH, GV |                    |

## Dashboard

| Method | Đường dẫn         | Việc                                      | Ai gọi được    | Giới hạn |
| ------ | ----------------- | ----------------------------------------- | -------------- | -------- |
| `GET`  | `/dashboard/bgh`  | Tổng quan toàn trường + hoạt động gần đây | ADMIN, BGH     |          |
| `GET`  | `/dashboard/gvcn` | Tổng quan các lớp tôi chủ nhiệm           | ADMIN, BGH, GV |          |
| `GET`  | `/audit-logs`     | Nhật ký kiểm toán (chỉ đọc, append-only)  | ADMIN, BGH     |          |

## Uploads

| Method | Đường dẫn            | Việc                                              | Ai gọi được            | Giới hạn            |
| ------ | -------------------- | ------------------------------------------------- | ---------------------- | ------------------- |
| `POST` | `/uploads/signature` | Lấy chữ ký để upload ảnh/tệp thẳng lên Cloudinary | Mọi người đã đăng nhập | 30 / 1 phút / người |

## Notifications

| Method | Đường dẫn                        | Việc                                                                          | Ai gọi được | Giới hạn            |
| ------ | -------------------------------- | ----------------------------------------------------------------------------- | ----------- | ------------------- |
| `GET`  | `/notifications`                 | Thông báo của tôi (mới nhất trước; unread=true: chỉ chưa đọc)                 | Mọi vai trò |                     |
| `GET`  | `/notifications/unread-count`    | Số thông báo chưa đọc (badge)                                                 | Mọi vai trò |                     |
| `POST` | `/notifications/read-all`        | Đánh dấu đã đọc tất cả                                                        | Mọi vai trò |                     |
| `POST` | `/notifications/{id}/read`       | Đánh dấu đã đọc một thông báo (không phải của mình => 404)                    | Mọi vai trò |                     |
| `GET`  | `/notifications/realtime/config` | Cấu hình Pusher Channels cho client (key, cluster, kênh riêng, auth endpoint) | Mọi vai trò |                     |
| `POST` | `/notifications/realtime/auth`   | Pusher channel authorization (dùng làm authEndpoint của pusher-js)            | Mọi vai trò | 60 / 1 phút / người |

## Ma trận quyền (permission → role)

Định nghĩa ở `src/common/auth/permissions.js`. ✅ = role được gọi các route khai báo permission đó.

| Permission            | ADMIN | BGH | GV  | HS  | PH  |
| --------------------- | :---: | :-: | :-: | :-: | :-: |
| `user:manage`         |  ✅   |     |     |     |     |
| `catalog:read`        |  ✅   | ✅  | ✅  | ✅  | ✅  |
| `student:read`        |  ✅   | ✅  | ✅  | ✅  | ✅  |
| `student:write`       |  ✅   | ✅  |     |     |     |
| `teaching:read`       |  ✅   | ✅  | ✅  |     |     |
| `teaching:manage`     |  ✅   | ✅  |     |     |     |
| `gradebook:read`      |  ✅   | ✅  | ✅  |     |     |
| `gradebook:write`     |  ✅   | ✅  | ✅  |     |     |
| `gradebook:approve`   |  ✅   | ✅  |     |     |     |
| `gradebook:lock`      |  ✅   | ✅  | ✅  |     |     |
| `gradebook:unlock`    |  ✅   | ✅  |     |     |     |
| `grade:read`          |  ✅   | ✅  | ✅  | ✅  | ✅  |
| `attendance:read`     |  ✅   | ✅  | ✅  | ✅  | ✅  |
| `attendance:write`    |  ✅   | ✅  | ✅  |     |     |
| `leave:read`          |  ✅   | ✅  | ✅  | ✅  | ✅  |
| `leave:create`        |       |     |     | ✅  | ✅  |
| `leave:review`        |  ✅   | ✅  | ✅  |     |     |
| `alert:read`          |  ✅   | ✅  | ✅  |     |     |
| `alert:act`           |  ✅   | ✅  | ✅  |     |     |
| `alert:create`        |  ✅   | ✅  |     |     |     |
| `audit:read`          |  ✅   | ✅  |     |     |     |
| `dashboard:bgh`       |  ✅   | ✅  |     |     |     |
| `dashboard:gvcn`      |  ✅   | ✅  | ✅  |     |     |
| `conduct:read`        |  ✅   | ✅  | ✅  | ✅  | ✅  |
| `conduct:write`       |  ✅   | ✅  | ✅  |     |     |
| `grade-review:read`   |  ✅   | ✅  | ✅  | ✅  | ✅  |
| `grade-review:create` |       |     |     | ✅  | ✅  |
| `grade-review:review` |  ✅   | ✅  | ✅  |     |     |
| `notification:read`   |  ✅   | ✅  | ✅  | ✅  | ✅  |

# 1. REST API là gì

> Mục tiêu chương: hiểu một request đi từ client tới server như thế nào, vì sao URL / method / status code được đặt như
> trong dự án này, và đọc được một response bất kỳ của HTQLLH.

## 1.1. API và REST

**API** (Application Programming Interface) là "cửa giao tiếp" để một chương trình gọi chương trình khác. Ở đây, app
web / mobile (client) gọi **HTQLLH School API** (server) qua mạng bằng giao thức **HTTP**.

**REST** (REpresentational State Transfer) là một _phong cách_ thiết kế API trên HTTP, với vài nguyên tắc chính:

| Nguyên tắc               | Nghĩa là                                                                     | Trong dự án                                        |
| ------------------------ | ---------------------------------------------------------------------------- | -------------------------------------------------- |
| Tài nguyên (resource)    | Mọi thứ là một "danh từ" có địa chỉ (URL)                                    | `/students`, `/gradebooks/{id}`, `/leave-requests` |
| Method nói lên hành động | Dùng động từ HTTP thay vì nhét động từ vào URL                               | `GET /students` chứ không phải `/getStudents`      |
| Stateless                | Mỗi request tự mang đủ thông tin (token), server không nhớ "phiên" trong RAM | Header `Authorization: Bearer <token>`             |
| Biểu diễn thống nhất     | Dữ liệu trao đổi bằng một định dạng chung                                    | JSON, bọc trong `{ success, data }`                |
| Mã trạng thái chuẩn      | Kết quả báo bằng HTTP status code                                            | 200, 201, 400, 401, 403, 404, 409, 422, 429, 500   |

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (web / app)
    participant S as HTQLLH API
    participant DB as Postgres (Neon)
    C->>S: GET /api/v1/students/{id}<br/>Authorization: Bearer eyJ...
    S->>S: Kiểm tra token, quyền
    S->>DB: SELECT ... FROM students WHERE id = $1
    DB-->>S: 1 dòng dữ liệu
    S-->>C: 200 OK<br/>{ "success": true, "data": { ... } }
```

## 1.2. Giải phẫu một request HTTP

```http
POST /api/v1/auth/login HTTP/1.1
Host: localhost:3000
Content-Type: application/json

{ "username": "gv.an", "password": "Demo@12345" }
```

| Thành phần   | Ví dụ                           | Ý nghĩa                                                                                               |
| ------------ | ------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Method       | `POST`                          | Hành động                                                                                             |
| Path         | `/api/v1/auth/login`            | Tài nguyên. `/api/v1` là **tiền tố phiên bản**: sau này đổi lớn thì làm `/api/v2`, client cũ không vỡ |
| Path param   | `/students/{id}`                | Xác định _một_ tài nguyên cụ thể                                                                      |
| Query string | `?page=2&limit=20&classId=...`  | Lọc, phân trang, sắp xếp                                                                              |
| Header       | `Authorization`, `Content-Type` | Thông tin kèm theo (ai gọi, body dạng gì)                                                             |
| Body         | JSON                            | Dữ liệu gửi lên (chỉ có ở POST / PUT / PATCH)                                                         |

## 1.3. Method (động từ) và quy ước của dự án

| Method   | Dùng để                                           | Ví dụ trong dự án                                       | Gọi 2 lần có giống 1 lần? (idempotent) |
| -------- | ------------------------------------------------- | ------------------------------------------------------- | -------------------------------------- |
| `GET`    | Đọc, **không** thay đổi dữ liệu                   | `GET /students?classId=...`                             | Có                                     |
| `POST`   | Tạo mới, hoặc **hành động chuyển trạng thái**     | `POST /leave-requests`, `POST /gradebooks/{id}/submit`  | Không                                  |
| `PUT`    | **Thay thế** toàn bộ một thứ                      | `PUT /gradebooks/{id}/scores`, `PUT /users/me/password` | Có                                     |
| `PATCH`  | **Sửa một phần**                                  | `PATCH /students/{id}` (chỉ gửi field cần đổi)          | Có                                     |
| `DELETE` | Xóa (ở đây luôn là **xóa mềm**: đặt `deleted_at`) | `DELETE /classes/{id}`                                  | Có                                     |

Quy ước riêng: hành động nghiệp vụ không phải CRUD (nộp sổ, duyệt đơn, kích hoạt năm học...) luôn có dạng
**`POST /{tài nguyên}/{id}/{hành động}`**: `submit`, `approve`, `reject`, `lock`, `unlock`, `activate`, `close`, `review`,
`cancel`, `acknowledge`, `dismiss`. Lý do: các hành động này có điều kiện (trạng thái hiện tại), có tác dụng phụ
(thông báo, audit) nên không hợp với `PATCH { status: ... }`.

## 1.4. Status code dùng trong dự án

```mermaid
flowchart LR
    R[Response] --> S2["2xx Thành công"]
    R --> S4["4xx Lỗi do client"]
    R --> S5["5xx Lỗi do server"]
    S2 --> A200["200 OK"]
    S2 --> A201["201 Created (tạo mới)"]
    S4 --> B400["400 Sai yêu cầu / sai nghiệp vụ đơn giản"]
    S4 --> B401["401 Chưa đăng nhập / token sai"]
    S4 --> B403["403 Không đủ quyền"]
    S4 --> B404["404 Không có (hoặc không được thấy)"]
    S4 --> B409["409 Xung đột / sai trạng thái"]
    S4 --> B422["422 Dữ liệu không hợp lệ"]
    S4 --> B429["429 Gọi quá nhiều"]
    S5 --> C500["500 Lỗi không lường trước"]
    S5 --> C503["503 Dịch vụ phụ thuộc không sẵn sàng"]
```

| Code | `error.code` thường gặp                                   | Khi nào                                                                                   |
| ---- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 200  | –                                                         | Đọc / sửa / hành động thành công                                                          |
| 201  | –                                                         | Tạo mới thành công (`POST /students`, `POST /leave-requests`...)                          |
| 400  | `BAD_REQUEST`, `REASON_REQUIRED`                          | Mật khẩu hiện tại sai, thiếu lý do khi trả sổ điểm                                        |
| 401  | `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS` | Không có token, token hết hạn, sai mật khẩu                                               |
| 403  | `FORBIDDEN`, `ADMIN_PROTECTED`                            | HS gọi API của BGH; GV nhập điểm lớp không được phân công                                 |
| 404  | `NOT_FOUND`                                               | Không tồn tại **hoặc** tồn tại nhưng bạn không được thấy (chống dò dữ liệu, xem chương 3) |
| 409  | `CONFLICT`, `INVALID_STATE`                               | Trùng username; nộp sổ đã nộp rồi                                                         |
| 422  | `VALIDATION_ERROR`, `BUSINESS_RULE_VIOLATION`             | Body sai kiểu, thiếu field, ngày sai định dạng                                            |
| 429  | `TOO_MANY_REQUESTS`, `ACCOUNT_LOCKED`                     | Vượt rate limit; sai mật khẩu quá nhiều lần                                               |
| 500  | `INTERNAL_ERROR`                                          | Bug. Không bao giờ được xảy ra trong test                                                 |
| 503  | `SERVICE_UNAVAILABLE`                                     | DB / Google / Cloudinary chưa cấu hình hoặc đang lỗi                                      |

**401 hay 403?** 401 = "tôi không biết bạn là ai" (đăng nhập lại). 403 = "tôi biết bạn là ai, nhưng bạn không được
làm việc này".

## 1.5. Định dạng response (envelope)

Mọi response JSON của dự án đều có cùng "vỏ" để client xử lý thống nhất:

```jsonc
// Thành công
{ "success": true, "data": { "id": "01a2...", "fullName": "Nguyễn Thị Ánh" } }

// Thành công, có phân trang
{
  "success": true,
  "data": [ { ... }, { ... } ],
  "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}

// Lỗi: client dựa vào error.code, KHÔNG dựa vào message (message có thể đổi câu chữ)
{
  "success": false,
  "error": { "code": "FORBIDDEN", "message": "Bạn không có quyền thực hiện thao tác này", "details": null },
  "requestId": "3f0c..."
}
```

`requestId` cũng có trong header `X-Request-Id`. Khi báo lỗi, gửi kèm mã này để tra log server.

Code tạo envelope: `src/common/http/route.js` (thành công) và `src/common/middleware/error-handler.js` (lỗi, nơi
**duy nhất** sinh response lỗi).

## 1.6. Phân trang, lọc, sắp xếp

```http
GET /api/v1/students?page=2&limit=20&classId=01a2...&q=ánh&sort=fullName
```

- `page` bắt đầu từ 1, `limit` mặc định 20, tối đa 100. Response luôn kèm `meta`.
- Danh sách nhỏ có giới hạn tự nhiên (năm học, môn, lớp) trả đủ một lần, không phân trang.
- Gửi query lạ (không khai báo) → 422. Đây là chủ ý: gõ sai tên tham số sẽ bị báo ngay thay vì bị lờ đi.

## 1.7. Xác thực bằng Bearer token (tóm tắt)

```mermaid
sequenceDiagram
    participant C as Client
    participant S as API
    C->>S: POST /auth/login { username, password }
    S-->>C: { accessToken (15 phút), refreshToken (7 ngày) }
    C->>S: GET /auth/me (Authorization: Bearer accessToken)
    S-->>C: 200 thông tin tài khoản
    Note over C,S: 15 phút sau access token hết hạn
    C->>S: GET /students
    S-->>C: 401 TOKEN_EXPIRED
    C->>S: POST /auth/refresh { refreshToken }
    S-->>C: cặp token MỚI (token cũ hết dùng được)
```

Chi tiết (vì sao 2 loại token, thu hồi phiên, đăng nhập Google...) ở [chương 3](03-xac-thuc-phan-quyen.md).

## 1.8. Thử ngay

1. `npm run dev` rồi mở `http://localhost:3000/api/v1/docs` (Swagger).
2. Gọi `POST /auth/login` với `gv.an` / `Demo@12345`, copy `accessToken`.
3. Bấm **Authorize**, dán token, thử `GET /auth/me`, `GET /gradebooks`.
4. Thử cố tình sai: bỏ token (401), đăng nhập `HS001` rồi gọi `GET /dashboard/bgh` (403), gửi body thiếu field (422).

Hoặc bằng `curl`:

```bash
TOKEN=$(curl -s localhost:3000/api/v1/auth/login -H 'content-type: application/json' \
  -d '{"username":"gv.an","password":"Demo@12345"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.accessToken')
curl -s localhost:3000/api/v1/auth/me -H "authorization: Bearer $TOKEN"
```

---

Tiếp: [2. Kiến trúc code](02-kien-truc.md)

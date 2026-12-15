# 7. Dịch vụ bên ngoài & cấu hình

> Mục tiêu chương: biết API dựa vào những dịch vụ nào, mỗi dịch vụ để làm gì, nếu nó **sập** thì chuyện gì xảy ra, và
> bật/tắt bằng biến môi trường nào.

## 7.1. Tổng quan

```mermaid
flowchart LR
    C["Client<br/>web / mobile"] -->|"HTTPS JSON"| API["HTQLLH API<br/>(Node + Express)"]
    C -->|"upload file trực tiếp"| CL["Cloudinary<br/>ảnh, tệp"]
    C -->|"WebSocket"| PU["Pusher Channels<br/>thông báo realtime"]
    C -->|"nút Sign in"| GG["Google Identity"]
    API -->|"SQL"| NE[("Neon Postgres")]
    API -->|"REST"| UP["Upstash Redis<br/>rate limit"]
    API -->|"HTTP API"| PU
    API -->|"ký upload"| CL
    API -->|"tải khóa JWKS"| GG
```

| Dịch vụ             | Bắt buộc? | Dùng cho                          | Nếu không cấu hình                                               | Nếu đang lỗi                                             |
| ------------------- | --------- | --------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------- |
| **Neon Postgres**   | Có        | Mọi dữ liệu                       | Không khởi động                                                  | API trả 5xx, `/health` trả 503 "Database không sẵn sàng" |
| **Upstash Redis**   | Không     | Bộ đếm rate limit, khóa tài khoản | Đếm trong RAM (mất khi restart, không chia sẻ giữa nhiều server) | **Cho qua** (fail-open) + ghi log                        |
| **Pusher Channels** | Không     | Đẩy thông báo tức thời            | Thông báo vẫn lưu, client tự gọi API để xem                      | Thử lại sau; nghiệp vụ không bị ảnh hưởng                |
| **Cloudinary**      | Không     | Lưu ảnh / tệp đính kèm            | `/uploads/signature` trả 503                                     | Client không upload được                                 |
| **Google**          | Không     | Đăng nhập bằng Google             | `/auth/google` trả 503                                           | Không tải được khóa → 503                                |

Nguyên tắc thiết kế: **dịch vụ phụ lỗi không được làm hỏng nghiệp vụ chính**.

## 7.2. Neon Postgres

Postgres "serverless": tự ngủ khi không ai dùng (tiết kiệm), tự thức khi có kết nối.

| Biến                  | Host                          | Dùng cho                                            |
| --------------------- | ----------------------------- | --------------------------------------------------- |
| `DATABASE_URL`        | `ep-xxx-pooler...`            | API, đi qua **pgbouncer** (chịu được nhiều kết nối) |
| `DIRECT_DATABASE_URL` | `ep-xxx...` (không `-pooler`) | Migration, seed, reset (DDL, advisory lock)         |

Vì đi qua pgbouncer chế độ transaction, mọi "biến phiên" phải đặt bằng `set_config(..., true)` trong transaction
(chương 2.8). Vì Neon tự ngủ, tiến trình gửi thông báo **không poll** DB liên tục (xem 7.3).

## 7.3. Pusher Channels: thông báo realtime

Dùng mẫu **Transactional Outbox**: ghi thông báo vào DB _cùng transaction_ với nghiệp vụ, rồi một tiến trình nền gửi đi.

```mermaid
sequenceDiagram
    autonumber
    participant S as Service (vd duyệt đơn)
    participant DB as Postgres
    participant D as Dispatcher (nền)
    participant P as Pusher
    participant C as App người nhận
    S->>DB: BEGIN → UPDATE leave_requests → INSERT notifications (PENDING) → COMMIT
    S-->>D: kick() khi response ghi thành công
    D->>DB: SELECT ... WHERE PENDING AND next_attempt_at <= now()<br/>FOR UPDATE SKIP LOCKED LIMIT 50
    D->>P: triggerBatch (10 event / lần)
    alt Pusher OK
        D->>DB: delivery_status = SENT
        P-->>C: event "notification.created" trên kênh private-user-{id}
    else Pusher lỗi
        D->>DB: attempts + 1, next_attempt_at = now + 5s · 2^n
        Note over D,DB: Quá 6 lần → FAILED (tin vẫn xem được trong app)
    end
```

Vì sao không gọi Pusher thẳng trong service?

| Cách                        | Vấn đề                                                                            |
| --------------------------- | --------------------------------------------------------------------------------- |
| Gọi Pusher **trước** COMMIT | Pusher gửi rồi mà transaction rollback → người dùng nhận tin về việc không xảy ra |
| Gọi Pusher **sau** COMMIT   | Server chết giữa chừng → mất tin; Pusher chậm → request chậm                      |
| **Outbox** (cách đang dùng) | Tin chắc chắn có trong DB; gửi lại được; Pusher sập không ảnh hưởng nghiệp vụ     |

Chi tiết khác:

- `FOR UPDATE SKIP LOCKED`: chạy nhiều server thì mỗi tin chỉ một server gửi.
- Dispatcher chỉ chạy khi có request ghi (`kick()`) hoặc tới giờ thử lại; DB lỗi thì lùi dần (5s, 10s... tối đa 15
  phút). Không poll → Neon vẫn ngủ được.
- Kênh `private-user-<userId>`: client phải xin chữ ký qua `POST /notifications/realtime/auth`; server chỉ ký cho đúng
  kênh của chính người đó (kênh người khác → 403).
- Pusher chỉ giao tin khi app **đang mở**. Mở lại app thì gọi `GET /notifications/unread-count`.

## 7.4. Upstash Redis: rate limit

Rate limit kiểu **fixed window** (cửa sổ cố định), mỗi request gửi 1 pipeline 3 lệnh:

```text
INCR    htqllh:rl:login:<sha256(ip|username)>      → số lần trong cửa sổ hiện tại
PEXPIRE htqllh:rl:login:<...> 60000 NX             → đặt hạn 60s nếu chưa có
PTTL    htqllh:rl:login:<...>                      → còn bao lâu (để trả header Retry-After)
```

- Key được **băm SHA-256**: Redis không chứa IP hay username dạng rõ.
- Dùng REST (HTTP) thay vì kết nối TCP: hợp với môi trường serverless, không cần giữ kết nối.
- Timeout 2 giây; Redis lỗi thì **cho request đi qua** và ghi log. Thà tạm mất rate limit còn hơn cả trường không đăng
  nhập được.

Khóa tài khoản (login guard) dùng key riêng `htqllh:lock:<hash username>`: 20 lần sai trong 15 phút (từ bất kỳ IP nào)
→ khóa 15 phút, trả `429 ACCOUNT_LOCKED` + header `Retry-After`.

## 7.5. Cloudinary

Client upload **thẳng** lên Cloudinary bằng chữ ký server cấp (luồng ở chương 5.8). `api_secret` không bao giờ rời
server. Sau đó API chỉ nhận URL đúng cloud + đúng thư mục của loại file đó, nên không ai nhét được link ngoài vào hồ sơ.

## 7.6. Google Identity

Server tải khóa công khai của Google từ `https://www.googleapis.com/oauth2/v3/certs`, cache theo header
`Cache-Control`, và tải lại ngay khi gặp `kid` lạ (Google xoay khóa định kỳ). Không cần client secret vì server chỉ
**kiểm** token, không đổi code lấy token. Cấu hình ở Google Cloud Console → Credentials → OAuth client ID (Web
application) → thêm địa chỉ frontend vào **Authorized JavaScript origins**.

## 7.7. Bảng biến môi trường

Tất cả được kiểm ở `src/config/env.js`; sai là **dừng khởi động**. Mẫu ở `.env.example`. File `.env` thật **không
commit** (đã nằm trong `.gitignore`).

| Biến                                                             | Mặc định                  | Ý nghĩa                                             |
| ---------------------------------------------------------------- | ------------------------- | --------------------------------------------------- |
| `NODE_ENV`                                                       | `development`             | `production` ẩn chi tiết lỗi 500, bật `trust proxy` |
| `PORT`                                                           | `3000`                    | Cổng HTTP                                           |
| `LOG_LEVEL`                                                      | `info`                    | Mức log pino                                        |
| `DATABASE_URL`                                                   | – (bắt buộc)              | Postgres, qua pooler                                |
| `DIRECT_DATABASE_URL`                                            | –                         | Postgres trực tiếp (migration, seed)                |
| `DATABASE_POOL_MAX`                                              | `10`                      | Số kết nối tối đa                                   |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`                        | – (bắt buộc, >= 32 ký tự) | Khóa ký token, phải khác nhau                       |
| `ACCESS_TOKEN_TTL_SECONDS`                                       | `900`                     | Access token sống 15 phút                           |
| `REFRESH_TOKEN_TTL_SECONDS`                                      | `604800`                  | Refresh token sống 7 ngày                           |
| `BCRYPT_ROUNDS`                                                  | `10`                      | Độ khó băm mật khẩu                                 |
| `DEMO_MODE`                                                      | `false`                   | Cho đổi nhanh sang tài khoản demo theo role         |
| `RATE_LIMIT_ENABLED`                                             | `true`                    | Tắt rate limit + khóa tài khoản (chỉ dùng khi test) |
| `SWAGGER_ENABLED`                                                | `true`                    | Bật `/api/v1/docs`                                  |
| `CORS_ORIGINS`                                                   | rỗng                      | Danh sách origin frontend, cách nhau dấu phẩy       |
| `CLOUDINARY_URL`, `CLOUDINARY_FOLDER`                            | rỗng                      | Bật upload                                          |
| `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER` | rỗng                      | Bật realtime (đủ cả 4 hoặc bỏ trống cả 4)           |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`             | rỗng                      | Rate limit dùng Redis (đủ cả 2 hoặc trống cả 2)     |
| `GOOGLE_CLIENT_ID`                                               | rỗng                      | Bật đăng nhập Google                                |
| `GOOGLE_ALLOWED_DOMAIN`                                          | rỗng                      | Chỉ nhận email của tên miền trường                  |
| `GOOGLE_AUTO_SIGNUP`                                             | `true`                    | Gmail chưa liên kết → tự tạo tài khoản HS           |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`            | –                         | Dùng bởi `npm run seed`                             |
| `DEMO_PASSWORD`                                                  | `Demo@12345`              | Mật khẩu tài khoản demo khi `seed:demo`             |
| `TEST_DATABASE_URL`, `E2E_DATABASE_URL`                          | –                         | Database **riêng** cho test (chương 8)              |

**Bí mật** (không bao giờ dán vào chat, commit, log): `DATABASE_URL`, `JWT_*_SECRET`, `CLOUDINARY_URL`,
`PUSHER_SECRET`, `UPSTASH_REDIS_REST_TOKEN`, `ADMIN_PASSWORD`. Lỡ lộ thì **đổi (rotate)** ngay trên trang quản trị của
dịch vụ đó. `GOOGLE_CLIENT_ID`, `PUSHER_KEY` là thông tin công khai (client cũng thấy).

Khi server khởi động, dòng log `API ready` cho biết dịch vụ nào đang bật:

```json
{
  "msg": "API ready",
  "port": 3999,
  "realtime": "pusher",
  "googleSignIn": "on",
  "rateLimitStore": "upstash"
}
```

---

Trước: [6. Danh sách API](06-danh-sach-api.md) · Tiếp: [8. Kiểm thử](08-kiem-thu.md)

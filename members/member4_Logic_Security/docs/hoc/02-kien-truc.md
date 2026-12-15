# 2. Kiến trúc code

> Mục tiêu chương: biết mỗi thư mục làm gì, một request đi qua những lớp nào, và khi cần thêm một API mới thì sửa ở
> đâu.

## 2.1. Công nghệ

| Thành phần           | Dùng                 | Vì sao                                                                   |
| -------------------- | -------------------- | ------------------------------------------------------------------------ |
| Node.js 22, ESM      | Runtime              | JavaScript thuần (không TypeScript), `import/export` chuẩn               |
| Express 5            | Web framework        | Phổ biến, Express 5 tự bắt lỗi của handler `async`                       |
| `pg`                 | Driver Postgres      | Viết SQL tay, không ORM: thấy rõ câu truy vấn, tận dụng ràng buộc của DB |
| Neon Postgres        | Database             | Postgres serverless, tự ngủ khi không dùng                               |
| zod 4                | Kiểm tra dữ liệu vào | Một schema vừa validate vừa sinh tài liệu OpenAPI                        |
| jsonwebtoken, bcrypt | Đăng nhập            | JWT cho token, bcrypt để băm mật khẩu                                    |
| pino                 | Log                  | Log JSON nhanh, mỗi dòng có `reqId`                                      |
| Vitest, supertest    | Test                 | Unit + integration (app thật + DB thật)                                  |
| Biome                | Lint + format        | Một công cụ thay ESLint + Prettier                                       |

## 2.2. Cây thư mục

```text
src/
├── server.js              Khởi động: đọc config → tạo pool DB → createApp → listen
├── app.js                 Tạo Express app (KHÔNG listen) — test dùng trực tiếp
├── container.js           "Lắp ráp": repository → service → module (Dependency Injection thủ công)
├── config/env.js          Đọc + kiểm tra biến môi trường bằng zod (sai là dừng ngay khi khởi động)
├── db/
│   ├── pool.js            Pool kết nối Postgres
│   ├── transaction.js     withTransaction + đặt ngữ cảnh "ai đang thao tác" cho trigger
│   └── migrator.js        Chạy file migration theo thứ tự
├── common/                Dùng chung cho mọi module
│   ├── http/route.js      RouteDef → Express router (trái tim của dự án)
│   ├── middleware/        authenticate, can (RBAC), validate, rate-limit, error-handler...
│   ├── auth/              token, session, permissions, scope (chống BOLA), Google, login-guard, audit
│   ├── errors/            AppError + danh sách mã lỗi
│   ├── cache/upstash.js   Client Redis (Upstash REST)
│   ├── realtime/pusher.js Client Pusher Channels
│   └── media/cloudinary.js Ký upload ảnh
├── docs/openapi.js        Sinh OpenAPI 3.1 từ RouteDef
└── modules/<tên>/         Mỗi nghiệp vụ một thư mục
    ├── *.routes.js        Khai báo route (RouteDef)
    ├── *.service.js       Nghiệp vụ: kiểm tra quyền, quy tắc, transaction
    ├── *.repository.js    SQL thuần
    └── *.schemas.js       Schema zod cho body/query
db/migrations/             File .sql đánh số theo thời gian
scripts/                   migrate, seed, sinh OpenAPI / Postman / tài liệu API
tests/                     unit, integration, e2e (chương 8)
```

Module nhỏ gộp cả 3 lớp vào một file `*.module.js` (vd `attendance.module.js`, `alerts.module.js`), nhưng vẫn tách
hàm `createXRepository` / `createXService` / `xModule`.

## 2.3. Ba lớp: routes → service → repository

```mermaid
flowchart TB
    subgraph HTTP["Lớp HTTP (routes)"]
        R["RouteDef<br/>method, path, permission, schemas, handler"]
    end
    subgraph BIZ["Lớp nghiệp vụ (service)"]
        S["Kiểm tra phạm vi dữ liệu (scope)<br/>Quy tắc nghiệp vụ, trạng thái<br/>Transaction, audit, thông báo"]
    end
    subgraph DATA["Lớp dữ liệu (repository)"]
        Q["Câu SQL có tham số $1, $2<br/>Map snake_case → camelCase"]
    end
    DB[("Postgres<br/>FK, CHECK, UNIQUE, trigger")]
    R -->|"req.user, req.valid"| S
    S -->|"client trong transaction"| Q
    Q --> DB
```

| Lớp        | Được làm                                                       | Không được làm                    |
| ---------- | -------------------------------------------------------------- | --------------------------------- |
| routes     | Khai báo URL, quyền tầng 1, schema; gọi đúng 1 hàm service     | Viết SQL, viết `if` nghiệp vụ     |
| service    | Quyết định "có được làm không", gọi repository, mở transaction | Đọc `req`/`res` của Express       |
| repository | SQL, đổi tên cột                                               | Kiểm tra quyền, ném lỗi nghiệp vụ |
| database   | Ràng buộc cuối cùng (không bao giờ sai dữ liệu dù code có bug) | –                                 |

Nguyên tắc **phòng thủ nhiều lớp**: quy tắc quan trọng (ví dụ "không sửa điểm khi sổ đã khóa") được kiểm ở service
_và_ được trigger DB chặn lần nữa. Code có bug thì DB vẫn giữ dữ liệu đúng.

## 2.4. RouteDef: khai báo một lần, dùng 3 nơi

Thay vì viết `router.post(...)` rải rác, mỗi route là một object:

```js
// src/modules/attendance/attendance.module.js
{
  method: 'post',
  path: '/',                                   // module prefix '/leave-requests'
  rateLimit: { limit: 20, windowMs: 3_600_000 }, // 20 đơn / giờ / người
  summary: 'HS/PH gửi đơn xin nghỉ (attachmentUrl https)',
  permission: 'leave:create',                  // tầng 1: chỉ HS, PH
  status: 201,
  schemas: { body: leaveBody },                // zod: studentId, fromDate, toDate, reason...
  handler: (req) => svc.create(req.user, req.valid.body),
}
```

Cùng object này được dùng để:

```mermaid
flowchart LR
    D["RouteDef<br/>(trong *.routes.js)"] --> E["buildRouter()<br/>Express router chạy thật"]
    D --> O["buildOpenApi()<br/>Swagger /api/v1/docs"]
    D --> P["generate-postman.js<br/>Postman collection"]
    D --> M["generate-api-docs.js<br/>chương 6 của tài liệu này"]
    D --> T["rbac-matrix.test.js<br/>tự kiểm quyền mọi route"]
```

Nhờ vậy tài liệu **không bao giờ lệch** với code, và thêm route mới là tự động được test phân quyền.

## 2.5. Một request đi qua những gì

`buildRouter` (`src/common/http/route.js`) ghép chuỗi middleware theo đúng thứ tự:

```mermaid
flowchart TD
    A["Request vào"] --> B["requestId<br/>gắn X-Request-Id"]
    B --> C["pino-http<br/>ghi log"]
    C --> D["helmet + cors<br/>header bảo mật, origin được phép"]
    D --> E["express.json<br/>đọc body tối đa 1MB"]
    E --> F{"Route có before?"}
    F -->|"có"| G["Rate limit theo IP<br/>(login, register, google, refresh)"]
    F -->|"không"| H
    G --> H{"auth !== false?"}
    H -->|"có"| I["authenticate<br/>kiểm token, phiên, tài khoản ACTIVE"]
    H -->|"route công khai"| L
    I --> J{"rateLimit?"}
    J -->|"có"| K["Rate limit theo người dùng"]
    J -->|"không"| L2
    K --> L2{"permission?"}
    L2 -->|"có"| M["can(permission)<br/>role có quyền không? sai → 403"]
    L2 -->|"không"| L
    M --> L["validate(schemas)<br/>params, query, body → req.valid, sai → 422"]
    L --> N["handler → service → repository → DB"]
    N --> O["Bọc envelope { success, data, meta }"]
    N -.->|"throw lỗi bất kỳ"| P["error-handler<br/>AppError / lỗi Postgres → JSON lỗi"]
```

Điểm hay của Express 5: handler `async` ném lỗi thì lỗi tự chạy xuống `error-handler`, không cần `try/catch` ở mọi
nơi.

## 2.6. Ví dụ đầy đủ: HS gửi đơn xin nghỉ

```mermaid
sequenceDiagram
    autonumber
    participant C as App của HS
    participant MW as Middleware
    participant SV as leaveRequests service
    participant RP as Repository
    participant DB as Postgres
    C->>MW: POST /api/v1/leave-requests { studentId, fromDate, toDate, reason }
    MW->>MW: authenticate (token OK, user ACTIVE)
    MW->>MW: rate limit 20/giờ, can('leave:create') — HS được
    MW->>MW: validate(leaveBody) → req.valid.body
    MW->>SV: create(req.user, body)
    SV->>DB: BEGIN + set_config('app.actor_user_id', ...)
    SV->>SV: fromDate <= toDate? link đính kèm là của mình?
    SV->>RP: studentsService.requireAccessible (HS chỉ xin cho chính mình)
    RP->>DB: SELECT từ v_user_accessible_students
    SV->>RP: repo.create(...)
    RP->>DB: INSERT INTO leave_requests
    SV->>DB: INSERT INTO audit_logs (LEAVE_REQUEST_CREATE)
    SV->>DB: INSERT INTO notifications (cho GVCN)
    SV->>DB: COMMIT
    SV-->>C: 201 { success: true, data: { id, status: "PENDING", ... } }
    Note over SV,DB: Sau COMMIT, dispatcher đẩy thông báo lên Pusher (chương 7)
```

Mọi thứ (đơn, audit, thông báo) nằm trong **một transaction**: lỗi ở bước nào thì không có gì được lưu.

## 2.7. Container: lắp ráp phụ thuộc

`src/container.js` tạo mọi thứ một lần khi khởi động và "tiêm" (inject) vào nhau:

```mermaid
flowchart LR
    CFG[config] --> CT[buildContainer]
    POOL[pool DB] --> CT
    CT --> REPO["repositories<br/>(users, students, gradebooks...)"]
    CT --> INFRA["tokenService, sessionStore,<br/>scope, audit, notifier,<br/>redis, pusher, google"]
    REPO --> SVC[services]
    INFRA --> SVC
    SVC --> MOD["modules<br/>{ prefix, tag, routes }"]
    MOD --> APP["app.js: app.use('/api/v1' + prefix, buildRouter(module))"]
```

Vì sao không `import pool from './db'` trực tiếp trong service? Để test thay được: test truyền `redis` giả, `google`
giả, `pusher` giả vào `createApp(...)` mà không sửa code nghiệp vụ.

## 2.8. Transaction và ngữ cảnh người thao tác

```js
// src/db/transaction.js (rút gọn)
await client.query('BEGIN');
await client.query(
  `SELECT set_config('app.actor_user_id', $1, true),   -- true = chỉ trong transaction này
          set_config('app.change_reason',  $2, true)`,
  [actor.id, reason],
);
const result = await fn(client);
await client.query('COMMIT');
```

Trigger trong DB đọc `app.actor_user_id` để tự ghi `updated_by`, ghi `audit_logs` khi sửa điểm sau duyệt... Dùng
`set_config(..., true)` thay vì `SET` vì Neon đi qua pgbouncer chế độ _transaction_: biến phải chết theo transaction,
không được dính sang request của người khác.

## 2.9. Lỗi

```js
throw Errors.forbidden('Bạn không được phân công dạy môn này ở lớp này'); // → 403 FORBIDDEN
throw Errors.invalidState('Sổ điểm đang ở trạng thái LOCKED'); // → 409 INVALID_STATE
```

`error-handler.js` đổi mọi loại lỗi về một dạng JSON:

| Lỗi                                        | Thành                                                   |
| ------------------------------------------ | ------------------------------------------------------- |
| `AppError` (do code ném)                   | đúng `status` + `code` của nó                           |
| Body không phải JSON                       | 400 `BAD_REQUEST`                                       |
| Body > 1MB                                 | 413 `PAYLOAD_TOO_LARGE`                                 |
| Postgres `23505` (trùng unique)            | 409 `CONFLICT`                                          |
| Postgres `23503` (khóa ngoại)              | 422 `VALIDATION_ERROR`                                  |
| Postgres `23514` (vi phạm CHECK / trigger) | 422 `BUSINESS_RULE_VIOLATION`                           |
| Bất kỳ lỗi nào khác                        | 500 `INTERNAL_ERROR` + ghi log (production ẩn chi tiết) |

## 2.10. Cấu hình

`src/config/env.js` đọc `process.env` qua một schema zod. Thiếu `DATABASE_URL`, JWT secret ngắn hơn 32 ký tự, Client
ID Google sai dạng... thì server **dừng ngay lúc khởi động** với thông báo rõ ràng, thay vì chạy rồi lỗi lúc 2 giờ sáng.
Bảng biến môi trường ở [chương 7](07-dich-vu-ngoai.md#77-bảng-biến-môi-trường).

## 2.11. Công thức: thêm một API mới

1. **Migration** (nếu cần bảng/cột mới): `npm run db:migrate:create -- add_x`, viết SQL, `npm run db:migrate`.
2. **Repository**: thêm hàm SQL.
3. **Service**: thêm hàm nghiệp vụ (quyền tầng 2, quy tắc, transaction, audit).
4. **Routes**: thêm một RouteDef (method, path, `permission`, `schemas`, `handler`).
5. Nếu dùng permission mới: thêm vào `src/common/auth/permissions.js`.
6. **Test**: `tests/integration/<module>.test.js`. Test RBAC tự chạy cho route mới.
7. `npm run openapi && npm run postman && npm run docs:api` để cập nhật tài liệu.
8. `npm run verify` (lint + audit + test).

---

Trước: [1. REST API](01-rest-api.md) · Tiếp: [3. Xác thực & phân quyền](03-xac-thuc-phan-quyen.md)

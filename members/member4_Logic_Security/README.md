# HTQLLH School API v2 — Member 4: Logic & Security (Node.js · Express 5 · Neon Postgres)

> **Phụ trách**: Trần Quang Vinh (`member4_Logic_Security`)
> **Tương thích hệ thống nhóm**:
> - Giữ nguyên 3 file adapter ở root phục vụ QA Suite (`member5_Modules_QA`) và tài liệu RTM: [`gpaCalculationLogic.js`](gpaCalculationLogic.js), [`jwtAuthMiddleware.js`](jwtAuthMiddleware.js), [`rbacMiddleware.js`](rbacMiddleware.js).
> - Giữ nguyên sơ đồ kiến trúc CSDL 26 bảng: [`docs/HTQLLH_ERD.drawio`](docs/HTQLLH_ERD.drawio) và tài liệu OpenAPI 3.1: [`docs/openapi.json`](docs/openapi.json).
>
> **Độ phủ 5 PBI Sprint 6 trong module Member 4 v2**:
> - `PBI-40`: Chặn HS/PH/GV gọi `/api/v1/dashboard/bgh` & `/api/v1/reports/bgh`, lọc BOLA 2 tầng (`scope.js` + `v_user_accessible_students`) tại `/students`, `/students/:id/grades`, `/attendance`, `/leave-requests`.
> - `PBI-45`: RBAC 2 tầng cho khóa/khóa hàng loạt/duyệt/mở khóa sổ điểm (`/gradebooks/lock-all`, `/:id/approve|lock|unlock`), xác thực `/classes` & `/subjects`, liên kết `students.user_id` + `student_code` (claim `stc` trong JWT).
> - `PBI-53`: Trung tâm Cảnh báo Hệ thống (`OPEN/ACKNOWLEDGED/DISMISSED`, `/alerts/:id/acknowledge`, `/alerts/:id/dismiss`, `/alerts/dismiss-all`) kèm Audit Log + `recentActivity` trong `/dashboard/bgh`.
> - `PBI-56`: Phân hệ Phân công Giảng dạy CRUD đầy đủ (`GET/POST/PATCH/DELETE /api/v1/teaching-assignments`, chỉ ADMIN/BGH ghi/sửa/xóa) + ràng buộc GVBM đúng lớp/môn/học kỳ (`scope.isAssignedTeacher`).
> - `PBI-65`: Trigger `trg_audit_logs_no_update_delete` / `trg_audit_logs_no_truncate`, bắt buộc lý do ≥ 20 ký tự khi sửa điểm sau duyệt (BR-05) & API `POST /api/v1/gradebooks/:id/reject` trả sổ về `DRAFT` kèm cảnh báo GV.

API quản lý trường học: tài khoản & phân quyền, danh mục (năm học, học kỳ, môn, lớp), hồ sơ học sinh – phụ huynh,
phân công giảng dạy, sổ điểm theo **Thông tư 22**, điểm danh, đơn xin nghỉ, trung tâm cảnh báo, dashboard và nhật ký
kiểm toán. Mọi API nằm dưới **`/api/v1`**.

- Node.js >= 22.12 (ESM, JavaScript thuần), Express 5, `pg`, `zod` 4
- Database: **Neon Postgres** (PG 18) — schema chuẩn hóa 3NF, khóa chính `uuid` (v7), `created_at / updated_at /
  deleted_at`, ràng buộc FK/CHECK/UNIQUE chặt, audit log bất biến (`db/migrations/`)
- Swagger tại `/api/v1/docs`, Postman collection trong `postman/`
- **Tài liệu học** (REST, kiến trúc, auth, database, nghiệp vụ, kiểm thử, có sơ đồ Mermaid): [`docs/hoc/`](docs/hoc/README.md);
  bảng API sinh tự động bằng `npm run docs:api`
- Biome (lint + format), Husky + commitlint + lint-staged, Vitest + coverage v8

CI/CD chưa có trong repo — nhóm sẽ bổ sung sau. Các lệnh `npm run verify` / `npm ci` / `npm run audit` bên dưới chính là
những bước CI sẽ chạy.

## Chạy nhanh

```bash
npm ci                      # cài đúng theo package-lock.json
cp .env.example .env        # điền DATABASE_URL (pooled) + DIRECT_DATABASE_URL của Neon, đổi 2 JWT secret
npm run db:setup            # = db:migrate + seed:demo (admin + dữ liệu demo), chạy lại an toàn
npm run dev                 # http://localhost:3000 → chuyển tới /api/v1/docs
```

Không dùng Neon: `docker compose up -d` (Postgres 18 local, tự nạp schema lần đầu) rồi đặt
`DATABASE_URL=postgres://htqllh:htqllh_dev@localhost:5432/htqllh`.

### Neon: pooled và direct

| Biến                  | Host                    | Dùng cho                                        |
| --------------------- | ----------------------- | ----------------------------------------------- |
| `DATABASE_URL`        | `ep-xxx-pooler.…`       | API (đi qua pgbouncer, chịu được nhiều kết nối) |
| `DIRECT_DATABASE_URL` | `ep-xxx.…` (bỏ -pooler) | `npm run db:migrate`, seed, reset (DDL)         |

Ngữ cảnh người thao tác (`app.actor_user_id`, `app.change_reason`…) được đặt bằng `set_config(..., true)` **trong từng
transaction**, nên an toàn với pgbouncer chế độ transaction của Neon. Dùng `sslmode=verify-full`.

## Database: migration, seed, reset

| Lệnh                                      | Việc                                                                |
| ----------------------------------------- | ------------------------------------------------------------------- |
| `npm run db:migrate`                      | Áp các migration chưa chạy (ghi vào bảng `schema_migrations`)       |
| `npm run db:migrate:status`               | Trạng thái: `applied` / `pending` / `changed` (file đã chạy bị sửa) |
| `npm run db:migrate:create -- add_x_to_y` | Tạo file `db/migrations/<thời gian>_add_x_to_y.sql`                 |
| `npm run seed` / `seed:demo`              | Tài khoản admin / thêm dữ liệu demo (chạy lại an toàn)              |
| `npm run db:setup`                        | `db:migrate` + `seed:demo`                                          |
| `npm run db:reset -- --yes`               | **Xóa sạch** schema public (chỉ DB dev/demo, chặn ở production)     |

Quy tắc migration:

- Mỗi thay đổi schema là **một file mới**; không sửa file đã chạy trên môi trường chung (migrator sẽ báo `changed` và dừng).
- Không viết `BEGIN/COMMIT` trong file: migrator tự bọc mỗi file trong một transaction (lỗi là rollback cả file).
- Hai người chạy migrate cùng lúc thì một bên chờ (advisory lock).

Tài khoản demo (mật khẩu `DEMO_PASSWORD`, mặc định `Demo@12345`):

| Username     | Vai trò | Ghi chú                                            |
| ------------ | ------- | -------------------------------------------------- |
| `admin`      | ADMIN   | Mật khẩu là `ADMIN_PASSWORD` trong `.env`          |
| `bgh.lan`    | BGH     | Nhận cảnh báo chuyên cần mẫu                       |
| `gv.an`      | GV      | GVCN 10A1, dạy Toán HK1 (có sổ điểm mẫu)           |
| `gv.binh`    | GV      | GVCN 10A2, dạy Văn 10A1                            |
| `HS001`      | HS      | Lớp 10A1, tên "Nguyễn Thị Ánh"                     |
| `HS003`      | HS      | Lớp 10A2, **trùng tên** HS001 (minh họa PBI-45)    |
| `0901234567` | PH      | Phụ huynh của HS001, có một đơn xin nghỉ chờ duyệt |

## Lệnh thường dùng

| Lệnh                        | Việc                                                                            |
| --------------------------- | ------------------------------------------------------------------------------- |
| `npm run dev` / `npm start` | Chạy server (dev có watch). Log JSON gọn bằng pino, không in banner route       |
| `npm run check`             | Biome lint + format (`check:fix` để tự sửa, `ci:check` như CI)                  |
| `npm test`                  | Toàn bộ test. Test tích hợp tự bỏ qua khi thiếu `TEST_DATABASE_URL`             |
| `npm run test:unit`         | Unit test, không cần DB (pre-push hook chạy lệnh này)                           |
| `npm run test:integration`  | Test tích hợp với Postgres thật                                                 |
| `npm run test:coverage`     | Test + coverage HTML tại `coverage/index.html`; fail nếu dưới ngưỡng            |
| `npm run audit`             | Kiểm tra CVE (`npm audit --audit-level=high`); `audit:prod` chỉ dependency chạy |
| `npm run openapi`           | Xuất `docs/openapi.json`                                                        |
| `npm run postman`           | Sinh lại Postman collection + environment từ khai báo route                     |
| `npm run postman:run`       | Chạy collection bằng newman (server phải đang chạy)                             |
| `npm run verify`            | Biome + audit + coverage — chạy trước khi tạo PR                                |

`Makefile` có các lệnh tương đương (`make help`).

## Test và coverage

```text
tests/
  helpers/global-setup.js   Dựng database template bằng migrator (1 lần mỗi lượt chạy)
  helpers/harness.js        Mỗi file test: clone DB từ template + dữ liệu mẫu cố định, login, assert lỗi
  unit/                     Không cần DB: điểm TT22, xếp loại, gợi ý rèn luyện, env, JWT, session, phân quyền, error handler
  integration/              Postgres thật, gọi HTTP qua supertest
    rbac-bola.test.js         PBI-40/45: chặn dashboard theo vai trò, lọc dữ liệu HS/PH theo student_code, 2 HS trùng tên
    gradebooks.test.js        PBI-56/65: phân công GVBM, nộp/duyệt/trả/khóa sổ, lý do >= 20 ký tự, audit bất biến
    alerts.test.js            PBI-53: OPEN → ACKNOWLEDGED → DISMISSED, dismiss-all, chặn người không nhận
    auth-users.test.js        Đăng nhập, refresh xoay vòng, logout, chuyển vai trò, tự đăng ký, quản lý user
    catalog-students.test.js  Danh mục, học sinh, phụ huynh, phân công giảng dạy
    catalog-crud-sessions.test.js  Sửa/xóa môn, lớp, học kỳ, phụ huynh; phiên lưu DB (sống qua restart); verb POST
    attendance-leave.test.js  Điểm danh, đơn xin nghỉ, gợi ý rèn luyện, dashboard, audit log
    app.test.js               Health, Swagger, 404, JSON hỏng, body quá lớn, rate limit, DB sập
```

Test tích hợp cần một Postgres **local** có quyền `CREATE DATABASE` (mỗi file tự tạo rồi xóa DB tạm `htqllh_t_*`).
**Không trỏ `TEST_DATABASE_URL` vào Neon.**

```bash
docker compose up -d
export TEST_DATABASE_URL=postgres://htqllh:htqllh_dev@localhost:5432/postgres
npm run test:coverage       # mở coverage/index.html
```

Ngưỡng coverage (trong `vitest.config.js`): lines/statements/functions >= 95%, branches >= 90%. Hiện tại: ~99% lines,
~96% branches.

### E2E hộp đen (gọi HTTP thật vào server đang chạy)

`tests/e2e/` không import code trong `src/`: chỉ gọi API như một client thật (~1.000 request), gồm 9 kịch bản:

| Kịch bản               | Nội dung                                                                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 01-platform            | Health, OpenAPI hợp lệ, header bảo mật, CORS, X-Request-Id, JSON hỏng, body > 1MB, token giả                                                  |
| 02-auth                | Đăng nhập 5 vai trò, refresh xoay vòng + phát hiện dùng lại, logout, tự đăng ký, đổi mật khẩu, impersonate                                    |
| 03-rbac-matrix         | Sinh từ `/openapi.json`: mọi route × mọi vai trò (401 khi không token, 403 đúng chỗ, không 5xx)                                               |
| 04-school-year-flow    | Năm học → lớp → học sinh → phân công → sổ điểm (nộp/trả/duyệt/sửa sau duyệt/khóa) → bảng điểm HS/PH → điểm danh → đơn nghỉ → cảnh báo → audit |
| 05-security            | BOLA, mass assignment, SQL injection/XSS, ký tự NUL, JSON lồng sâu, dò tài khoản qua thời gian phản hồi                                       |
| 06-concurrency-load    | 300 request song song, tạo trùng đồng thời, điểm danh/duyệt đơn đồng thời                                                                     |
| 09-catalog-maintenance | Sửa/xóa lớp (tên lớp sắp xếp tự nhiên), môn, học kỳ; sửa PH, tắt quyền xem của PH; PATCH cũ cho hành động → 404                               |
| 08-school-year-switch  | Tạo năm mới → thêm học kỳ → kích hoạt (năm cũ tự đóng) → dashboard phản ánh năm mới                                                           |
| 07-rate-limit          | Brute-force đăng nhập, spam đăng ký (chạy cuối)                                                                                               |

Mọi response đều được kiểm "contract": envelope, `requestId` khớp header, status có khai báo trong OpenAPI, không lộ
`password_hash`/stack trace. Kết quả + độ trễ p50/p95 từng endpoint ghi ra `.tmp/e2e-report.json`.

```bash
# 1) DB riêng cho E2E (script từ chối mọi host không phải localhost)
export E2E_DATABASE_URL=postgres://postgres@localhost:5432/htqllh_e2e
npm run e2e:prepare                 # reset -> migrate -> seed demo (admin: E2e@Admin2026, demo: Demo@12345)
# 2) chạy server trỏ vào DB đó (rate limit BẬT, demo mode BẬT)
PORT=4999 DATABASE_URL=$E2E_DATABASE_URL DEMO_MODE=true npm start
# 3) terminal khác
npm run test:e2e                    # đích khác: E2E_BASE_URL=http://host:port
```

Mỗi lượt E2E cần DB sạch và server vừa khởi động lại, vì bộ đếm rate limit nằm trong RAM (server E2E luôn tắt
Upstash/Pusher/Cloudinary trong `.claude/launch.json`, kể cả khi `.env` có giá trị thật).

## Swagger và Postman

- Swagger UI: `GET /api/v1/docs` — spec: `GET /api/v1/openapi.json` (tắt bằng `SWAGGER_ENABLED=false`).
  Bấm **Authorize**, dán `accessToken` lấy từ `POST /api/v1/auth/login`.
- Postman: import `postman/HTQLLH.postman_collection.json` + `postman/HTQLLH-Local.postman_environment.json`.
  1. Chạy một request trong _0. Đăng nhập theo vai trò_ (token tự lưu vào `{{accessToken}}`).
  2. Chạy thư mục _1. Lấy id mẫu_ để điền sẵn `classId`, `studentId`, `semesterId`…
  3. Gọi các API khác; đổi vai trò bằng request Login tương ứng.

Swagger và Postman đều sinh từ **cùng một khai báo route** (`src/common/http/route.js`), nên thêm API mới chỉ cần khai
báo route rồi chạy `npm run postman`. Không sửa tay file JSON trong `postman/`.

## Vai trò và phân quyền

Role lưu ở `user_roles`: `ADMIN`, `BGH` (ban giám hiệu), `GV`, `HS`, `PH`. **GVCN** không phải role riêng mà suy ra từ
bảng phân công chủ nhiệm (`homeroom_assignments`) của năm học hiện tại.

Phân quyền 2 tầng:

1. **Permission → role** (`src/common/auth/permissions.js`): route khai báo `permission`, sai role trả **403**.
2. **Phạm vi dữ liệu** (`src/common/auth/scope.js`, chống BOLA): HS chỉ thấy mình, PH thấy con, GV thấy HS lớp mình
   chủ nhiệm/dạy, ADMIN/BGH thấy toàn trường. Truy cập hồ sơ ngoài phạm vi trả **404** (không lộ sự tồn tại).

| Nghiệp vụ                        | Ai được làm                                               |
| -------------------------------- | --------------------------------------------------------- |
| Duyệt / trả sổ điểm, mở khóa sổ  | ADMIN, BGH                                                |
| Khóa sổ điểm                     | ADMIN, BGH, GVCN của lớp                                  |
| Nhập điểm, nộp sổ                | GV **được phân công** đúng lớp + môn + học kỳ (sai → 403) |
| Phân công giảng dạy / chủ nhiệm  | ADMIN, BGH                                                |
| Duyệt đơn xin nghỉ               | ADMIN, BGH, GVCN lớp hiện tại của học sinh                |
| Dashboard BGH, nhật ký kiểm toán | ADMIN, BGH (HS/PH/GV → 403)                               |
| Dashboard GVCN                   | ADMIN, BGH, GV (HS/PH → 403)                              |
| Cảnh báo                         | Xem/xử lý: người nhận (cán bộ). Tạo: ADMIN, BGH           |
| Quản lý tài khoản                | ADMIN                                                     |

Access token (JWT HS256, 15 phút) chứa `sub` (uuid) và `stc` (mã học sinh với tài khoản HS). Role **không** nằm trong
token mà đọc từ DB mỗi request, nên thu hồi role có hiệu lực ngay. Refresh token xoay vòng; dùng lại token cũ sẽ thu
hồi cả phiên.

Trạng thái thu hồi phiên nằm **trong Postgres** (`auth_revoked_sessions`, `auth_used_refresh_tokens`,
`auth_user_token_cutoffs`), nên logout / đổi mật khẩu / phát hiện dùng lại refresh token vẫn có hiệu lực sau khi restart
và khi chạy nhiều instance. Chỉ lưu id phiên/token, không lưu token. Bản ghi hết hạn tự dọn (tối đa 1 lần/phút).

## Vòng đời năm học

`PLANNING → ACTIVE → CLOSED`, luôn chỉ có **một** năm `ACTIVE` (DB có unique index chặn cả khi gọi đồng thời).

| Bước                                                                              | API                                                                                    |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Tạo năm mới (luôn `PLANNING`)                                                     | `POST /school-years`                                                                   |
| Thêm / sửa / xóa học kỳ, sửa ngày năm học                                         | `POST/PATCH/DELETE /semesters`, `PATCH /school-years/{id}` (học kỳ phải nằm trong năm) |
| Chuyển năm: năm mới `ACTIVE`, năm đang chạy tự `CLOSED` (1 transaction, có audit) | `POST /school-years/{id}/activate` (cần ≥ 1 học kỳ)                                    |
| Kết thúc năm (không mở lại được)                                                  | `POST /school-years/{id}/close`                                                        |

Sau khi chuyển năm, "lớp hiện tại" của học sinh tính theo năm `ACTIVE`: cần tạo lớp và xếp lớp cho năm mới.

## Sửa / xóa danh mục

Xóa luôn là **xóa mềm** và chỉ được khi bản ghi **chưa phát sinh dữ liệu**; nếu còn, trả 409 `INVALID_STATE` kèm danh
sách thứ đang dùng (vd. "đang được dùng bởi phân công giảng dạy, sổ điểm"). Mọi thao tác ghi audit (before/after).
Năm học đã `CLOSED` là dữ liệu lịch sử: không tạo/sửa/xóa học kỳ, lớp của năm đó (409).

| API                                               | Quy tắc chính                                                                                            |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `PATCH /subjects/{id}`                            | Mã môn bất biến. `gradeLevels` thay toàn bộ danh sách khối. Đổi `evaluationMode` khi đã có sổ điểm → 409 |
| `DELETE /subjects/{id}`                           | Chặn khi có phân công, sổ điểm, hoặc là chuyên môn của GV                                                |
| `PATCH /classes/{id}`                             | Tên, phòng (`null` = bỏ), khối. Đổi khối khi lớp đã có dữ liệu → 409. Trùng tên trong năm → 409          |
| `DELETE /classes/{id}`                            | Chặn khi có HS, phân công, sổ điểm, điểm danh. GVCN hiện tại được kết thúc                               |
| `PATCH /semesters/{id}`, `DELETE /semesters/{id}` | Ngày phải nằm trong năm học (400). Năm `ACTIVE` phải còn ≥ 1 học kỳ                                      |
| `PATCH /guardians/{id}`                           | Sửa hồ sơ PH (dùng chung cho mọi con); `null` xóa SĐT/email/nghề nghiệp                                  |
| `PATCH /students/{id}/guardians/{guardianId}`     | Quan hệ, liên hệ chính (luôn chỉ 1 người), `canViewRecords` (tắt → PH mất quyền xem ngay)                |
| `DELETE /students/{id}/guardians/{guardianId}`    | Gỡ liên kết HS–PH, hồ sơ PH vẫn giữ                                                                      |

Tên lớp sắp xếp tự nhiên (`10A2` trước `10A10`, collation ICU `natural_vi`). Unique tên môn/lớp không phân biệt hoa
thường đúng với tiếng Việt ("NGỮ VĂN" trùng "Ngữ văn").

## Upload ảnh / tệp (Cloudinary)

File đi **thẳng từ client lên Cloudinary**, không qua API. API chỉ cấp chữ ký và kiểm URL trả về.

```text
1. POST /api/v1/uploads/signature { "kind": "student-photo" | "avatar" | "leave-attachment" }
     → { uploadUrl, fields: { api_key, timestamp, public_id, allowed_formats, transformation?, signature }, expiresAt }
2. POST uploadUrl (multipart/form-data): mọi trường trong fields + file
     → { secure_url, ... }
3. Gửi secure_url vào API nghiệp vụ: photoUrl (học sinh) / avatarUrl (PATCH /users/me) / attachmentUrl (đơn nghỉ)
```

| kind               | Ai được lấy chữ ký     | Định dạng                          |
| ------------------ | ---------------------- | ---------------------------------- |
| `student-photo`    | ADMIN, BGH             | jpg, png, webp, tự resize ≤ 1024px |
| `avatar`           | mọi người đã đăng nhập | jpg, png, webp, tự resize ≤ 512px  |
| `leave-attachment` | HS, PH                 | jpg, png, webp, pdf                |

- Bật bằng `CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>` trong `.env`. Chưa có → endpoint trả
  503, các trường URL nhận https bất kỳ như trước.
- Khi đã bật: `photoUrl` / `avatarUrl` / `attachmentUrl` chỉ nhận `secure_url` của **đúng cloud, đúng thư mục loại
  đó** (link ngoài, link sai loại → 422). Mỗi lần ký một `public_id` ngẫu nhiên nên không ghi đè file của nhau.
- `api_secret` không bao giờ rời server; chữ ký hết hạn sau 1 giờ (quy định của Cloudinary).
- Tải PDF: tài khoản Cloudinary mới mặc định chặn phát (deliver) file PDF; bật ở Settings > Security nếu cần xem file
  đính kèm.

Ví dụ phía client:

```js
const { data } = await api.post('/uploads/signature', { kind: 'avatar' });
const form = new FormData();
Object.entries(data.fields).forEach(([k, v]) => form.append(k, v));
form.append('file', file);
const uploaded = await fetch(data.uploadUrl, { method: 'POST', body: form }).then((r) => r.json());
await api.patch('/users/me', { avatarUrl: uploaded.secure_url });
```

## Đăng nhập bằng Google

Google chỉ dùng để **chứng minh danh tính**; phiên đăng nhập (access/refresh token, thu hồi phiên, phân quyền) vẫn do
hệ thống tự cấp như đăng nhập bằng mật khẩu. Không dùng Neon Auth, không cần client secret.

```text
Đăng nhập / tự đăng ký:
  POST /auth/google        { idToken }             → { accessToken, refreshToken, user, newAccount } như /auth/login
                                                     Google chưa liên kết => tự tạo tài khoản HS (newAccount: true)
Tài khoản có sẵn (mật khẩu) muốn đăng nhập bằng Google:
  POST /auth/google/link   { idToken, password }   → liên kết; chủ tài khoản nhận thông báo bảo mật
Quản lý:
  GET    /auth/identities                          → { googleEnabled, identities: [{ provider, email, linkedAt, lastUsedAt }] }
  DELETE /auth/google/link                         → hủy liên kết (vẫn đăng nhập được bằng mật khẩu)
```

- **Ai có tài khoản Google cũng đăng ký được** (`GOOGLE_AUTO_SIGNUP=true`, mặc định): Google chưa liên kết → tạo tài
  khoản **role HS**, liên kết luôn, trả `newAccount: true`.
  - Tài khoản mới **chưa gắn hồ sơ học sinh**: đăng nhập, xem thông báo, sửa hồ sơ được; dữ liệu theo học sinh (điểm,
    chuyên cần…) trống hoặc 403/404 cho đến khi admin gắn học sinh. Không route nào lỗi 500 (có test chạy mọi route HS).
  - Tên đăng nhập lấy từ phần trước @ (`Hoc.Sinh@gmail.com` → `hoc.sinh`); trùng thì thêm hậu tố ngẫu nhiên
    (`hs001@gmail.com` → `hs001.a1b2c3`, không chiếm `HS001`). Tên hiển thị lấy từ Google.
  - Mật khẩu là chuỗi ngẫu nhiên không ai biết: tài khoản này **chỉ đăng nhập được bằng Google**.
  - `user.hasPassword = false` (cột `users.has_password`): **không được tự hủy liên kết Google** (409, vì sẽ không còn
    cách nào đăng nhập) và không tự đổi mật khẩu được. Admin đặt mật khẩu (`PUT /users/:id/password`) → `hasPassword = true`,
    từ đó đăng nhập mật khẩu và hủy liên kết bình thường.
  - **Không ghép theo email**: email Google đã thuộc tài khoản khác → `409`; chủ tài khoản đăng nhập mật khẩu rồi
    liên kết. Bấm 2 lần cùng lúc vẫn chỉ tạo 1 tài khoản. Ghi audit `USER_GOOGLE_SIGNUP`.
  - `GOOGLE_AUTO_SIGNUP=false` → chỉ tài khoản đã liên kết mới vào được; chưa liên kết → `401 GOOGLE_NOT_LINKED`.
- Liên kết bắt buộc **nhập lại mật khẩu**: token bị đánh cắp không đủ để gắn Google của kẻ gian vào tài khoản.
- 1 tài khoản ↔ 1 Google (trùng → 409). Không liên kết / hủy được khi admin đang đăng nhập thay (403).
- Server kiểm tra: chữ ký RS256 theo khóa công khai của Google (cache theo `Cache-Control`, tự tải lại khi Google xoay
  khóa), `aud` đúng `GOOGLE_CLIENT_ID` (token cấp cho app khác bị từ chối), `iss` là Google, còn hạn, email đã xác minh.
  Sai → `401 GOOGLE_TOKEN_INVALID`. Không tải được khóa của Google → 503.
- `GOOGLE_ALLOWED_DOMAIN=truong.edu.vn` → chỉ nhận tài khoản Google Workspace của trường (claim `hd`).
- Lưu `sub` của Google (cố định, không đổi khi người dùng đổi email) trong bảng `user_identities`.

Cấu hình: Google Cloud Console → **APIs & Services → Credentials → Create OAuth client ID → Web application**, thêm địa
chỉ frontend (vd `http://localhost:5173`) vào **Authorized JavaScript origins**, rồi đặt `GOOGLE_CLIENT_ID` trong `.env`.

Phía client (Google Identity Services):

```html
<script src="https://accounts.google.com/gsi/client" async></script>
<div id="g_id_onload" data-client_id="<GOOGLE_CLIENT_ID>" data-callback="onGoogle"></div>
<div class="g_id_signin"></div>
<script>
  async function onGoogle({ credential }) {
    const res = await api.post('/auth/google', { idToken: credential });
    // newAccount: true => tài khoản HS mới, chưa gắn học sinh: hiện "chờ nhà trường xác nhận"
    // 409 => email đã có tài khoản: hướng dẫn đăng nhập bằng mật khẩu rồi liên kết Google
  }
</script>
```

**Trang thử cho dev:** chạy `npm run dev` (API ở cổng 3999) và `npm run google:test`, rồi mở `http://localhost:5173`.
Trang này lấy ID token từ nút Google rồi gọi đăng nhập / tự đăng ký, liên kết (sau khi đăng nhập mật khẩu), xem và hủy
liên kết. Nó đọc
Client ID từ `.env`, ẩn token khi hiển thị, và cần `http://localhost:5173` nằm trong `CORS_ORIGINS` lẫn Authorized
JavaScript origins. Mã nguồn ở `scripts/google-test/`.

## Rate limit & khóa tài khoản (Upstash Redis)

**Theo IP** (trước khi đăng nhập):

| Route                 | Giới hạn                       |
| --------------------- | ------------------------------ |
| `POST /auth/login`    | 5 lần / phút / (IP + username) |
| `POST /auth/register` | 10 lần / phút / IP             |
| `POST /auth/refresh`  | 300 lần / phút / IP            |

**Theo người dùng** (sau khi đăng nhập; cả trường dùng chung 1 IP nên đếm theo user mới công bằng). Khai báo
bằng `rateLimit: { limit, windowMs }` trong route, Swagger tự ghi dòng **Giới hạn**:

| Route                               | Giới hạn        | Lý do                                         |
| ----------------------------------- | --------------- | --------------------------------------------- |
| `PUT /users/me/password`            | 5 lần / 15 phút | dò mật khẩu hiện tại bằng token đánh cắp được |
| `POST /uploads/signature`           | 30 lần / phút   | tốn quota Cloudinary                          |
| `POST /leave-requests`              | 20 lần / giờ    | spam đơn => spam thông báo GVCN               |
| `POST /alerts`                      | 60 lần / giờ    | mỗi cảnh báo đẩy thông báo tới nhiều người    |
| `POST /notifications/realtime/auth` | 60 lần / phút   | pusher-js xin chữ ký mỗi lần kết nối lại      |

Quá giới hạn → `429 TOO_MANY_REQUESTS` kèm header `RateLimit` (draft-7) và `Retry-After`.

**Khóa tài khoản** (chống dò mật khẩu từ nhiều IP / botnet): sai mật khẩu **20 lần trong 15 phút** cho cùng một
username (từ bất kỳ IP nào) → tài khoản bị tạm khóa **15 phút**: `429 ACCOUNT_LOCKED`, `Retry-After`,
`details.retryAfterSeconds`. Trong lúc khóa, mật khẩu **đúng** cũng bị từ chối. Đăng nhập đúng → xóa bộ đếm.

- Username không tồn tại cũng bị đếm/khóa y hệt → không dò được tài khoản nào có thật.
- Lúc khóa: ghi audit `ACCOUNT_LOCKED` và gửi thông báo `SECURITY_ACCOUNT_LOCKED` cho chủ tài khoản.
- Đánh đổi đã biết: kẻ xấu có thể cố tình gõ sai để khóa người khác 15 phút. Admin không cần mở khóa thủ công; khóa tự
  hết hạn.

**Lưu ở đâu:** có `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (tab **REST** trong Upstash console) → mọi bộ
đếm nằm trên Redis: dùng chung giữa nhiều instance, không reset khi deploy/restart. Trống → đếm trong RAM. Log khởi
động ghi `rateLimitStore: "upstash" | "memory" | "off"`. `RATE_LIMIT_ENABLED=false` tắt cả rate limit lẫn khóa tài khoản.

- Gọi REST trực tiếp (không thêm SDK); khóa tự hết hạn nên không cần dọn.
- Khóa là SHA-256 của IP / username / user id (`htqllh:rl:...`, `htqllh:lock:...`): không gửi dữ liệu thô sang Upstash.
- Upstash lỗi hoặc chậm quá 2 giây → **cho request đi qua** và ghi log (Redis sập không được làm cả trường không đăng
  nhập được).

## Thông báo (in-app + Pusher Channels)

Mọi vai trò có hộp thông báo riêng. Thông báo được ghi **cùng transaction** với nghiệp vụ, sau đó tiến trình nền đẩy lên
Pusher (outbox): Pusher lỗi không làm hỏng nghiệp vụ, cũng không mất tin (thử lại 5s, 10s, 20s... tối đa 6 lần, sau đó
`FAILED` nhưng vẫn xem được trong app). Tiến trình nền chỉ chạy khi có request ghi / tới giờ thử lại, **không poll**
nên Neon vẫn tự ngủ khi không ai dùng.

| Sự kiện                         | type                                                  | Người nhận                                    |
| ------------------------------- | ----------------------------------------------------- | --------------------------------------------- |
| PH/HS gửi đơn nghỉ              | `LEAVE_SUBMITTED`                                     | GVCN hiện tại của học sinh                    |
| Đơn được duyệt / từ chối        | `LEAVE_REVIEWED`                                      | HS + PH của học sinh                          |
| Vắng không phép                 | `ATTENDANCE_ABSENT`                                   | HS + PH (mỗi buổi 1 lần, ghi lại không trùng) |
| BGH duyệt sổ điểm               | `GRADES_PUBLISHED`                                    | HS + PH cả lớp (không kèm điểm)               |
| BGH mở lại sổ đã khóa           | `GRADEBOOK_UNLOCKED`                                  | GV được phân công môn đó                      |
| GV nộp sổ                       | `GRADEBOOKS_PENDING`                                  | ADMIN + BGH (1 tin gộp mỗi ngày, cập nhật số) |
| Cảnh báo mới (`POST /alerts`)   | theo `alertType`                                      | người nhận cảnh báo                           |
| Admin đặt lại mật khẩu          | `SECURITY_PASSWORD_RESET`                             | chủ tài khoản                                 |
| Tài khoản bị tạm khóa đăng nhập | `SECURITY_ACCOUNT_LOCKED`                             | chủ tài khoản                                 |
| Liên kết / hủy liên kết Google  | `SECURITY_GOOGLE_LINKED` / `SECURITY_GOOGLE_UNLINKED` | chủ tài khoản                                 |
| Dùng lại refresh token cũ       | `SECURITY_SESSION_REVOKED`                            | chủ tài khoản                                 |

Người thực hiện không tự nhận thông báo của chính mình. Nội dung tin **không chứa điểm số hay lý do nghỉ** (Pusher là
dịch vụ bên ngoài); client mở `link` để xem chi tiết qua API có phân quyền.

API: `GET /notifications?unread=true`, `GET /notifications/unread-count`, `POST /notifications/:id/read`,
`POST /notifications/read-all`, `GET /notifications/realtime/config`, `POST /notifications/realtime/auth`.

Realtime (chỉ dùng **Channels**, không cần Beams): bật bằng 4 biến `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`,
`PUSHER_CLUSTER` trong `.env`. Mỗi người dùng nghe kênh riêng `private-user-<userId>`; server chỉ ký cho đúng kênh của
chính mình (kênh khác → 403). Event:

- `notification.created` → `{ id, type, title, body, link, entity, createdAt, unreadCount }`
- `notifications.read` → `{ ids?, all?, unreadCount }` (đồng bộ badge giữa các thiết bị)

```js
import Pusher from 'pusher-js';

const { data: rt } = await api.get('/notifications/realtime/config');
if (rt.enabled) {
  const pusher = new Pusher(rt.key, {
    cluster: rt.cluster,
    channelAuthorization: {
      endpoint: `${API_ORIGIN}${rt.authEndpoint}`,
      transport: 'ajax',
      headersProvider: () => ({ Authorization: `Bearer ${getAccessToken()}` }),
    },
  });
  const channel = pusher.subscribe(rt.channel);
  channel.bind('notification.created', (n) => {
    showToast(n.title);
    setBadge(n.unreadCount);
  });
  channel.bind('notifications.read', (e) => setBadge(e.unreadCount));
}
```

Channels chỉ giao tin khi app/web **đang mở**. Lúc mở lại app, gọi `GET /notifications/unread-count` để lấy lại số
chưa đọc (tin không bao giờ mất vì đã lưu trong DB). Muốn push khi app đóng thì cần Beams/FCM (chưa làm).

## Quy tắc sổ điểm (TT22)

```text
DRAFT ──submit──▶ SUBMITTED ──approve──▶ APPROVED ──lock──▶ LOCKED
  ▲                   │                     ▲                 │
  └──── reject ───────┘                     └──── unlock ─────┘
     (lý do >= 10, gửi cảnh báo cho GV)        (lý do >= 10)
```

- ĐTBmhk = (ΣTX + 2·GK + 3·CK) / (số TX + 5), làm tròn 1 chữ số. ĐTBmcn = (HK1 + 2·HK2) / 3.
- SUBMITTED / LOCKED: không sửa điểm (409). APPROVED: sửa được nhưng **bắt buộc `reason` >= 20 ký tự** (thiếu → 400
  `REASON_REQUIRED`); lý do được trigger DB ghi vào `audit_logs` (`GRADE_UPDATE_AFTER_APPROVAL`).
- Khi khóa sổ, trigger chụp ĐTBmhk vào `subject_term_results`.
- **Công bố điểm:** HS/PH chỉ thấy điểm khi sổ đã được BGH duyệt (`APPROVED` / `LOCKED`), đúng lúc họ nhận thông báo
  `GRADES_PUBLISHED`. Trong `GET /students/:id/grades`, môn chưa duyệt vẫn hiện nhưng không có điểm (`published:
  false`), và học lực chỉ xếp khi mọi môn đã công bố. ADMIN/BGH và GV chủ nhiệm / dạy lớp của em đó thấy cả điểm nháp.
  GV đồng thời là phụ huynh của một em ở lớp mình không dạy thì chỉ thấy như phụ huynh.
- `audit_logs` chỉ cho INSERT: trigger chặn UPDATE / DELETE / TRUNCATE.

## Định dạng response

```jsonc
// thành công
{ "success": true, "data": { ... }, "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }
// lỗi — client dựa vào error.code, không dựa vào message
{ "success": false, "error": { "code": "FORBIDDEN", "message": "...", "details": ... }, "requestId": "..." }
```

Danh sách có phân trang (`?page=&limit=`, mặc định 20, tối đa 100, luôn trả `meta`): `/users`, `/students`,
`/gradebooks`, `/teaching-assignments`, `/attendance`, `/leave-requests`, `/alerts`, `/audit-logs`. Các danh mục nhỏ, có
giới hạn tự nhiên (năm học, học kỳ, môn, giáo viên, lớp, học sinh trong một lớp) trả đủ một lần, không có `meta`.

Quy ước verb: `PATCH` = sửa một phần tài nguyên; `PUT` = thay thế (điểm, mật khẩu, GVCN); **hành động chuyển trạng
thái luôn là `POST /{tài nguyên}/{id}/{hành động}`** (`submit`, `approve`, `activate`, `review`, `cancel`,
`acknowledge`, `dismiss`, `dismiss-all`…).

Mã lỗi: `BAD_REQUEST`, `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS`, `REFRESH_TOKEN_INVALID`, `FORBIDDEN`,
`ADMIN_PROTECTED`, `NOT_FOUND`, `CONFLICT`, `INVALID_STATE`, `REASON_REQUIRED`, `BUSINESS_RULE_VIOLATION`, `VALIDATION_ERROR`,
`TOO_MANY_REQUESTS`, `PAYLOAD_TOO_LARGE`, `INTERNAL_ERROR`, `SERVICE_UNAVAILABLE`. Lỗi ràng buộc của Postgres được đổi sang HTTP (trùng → 409,
vi phạm CHECK → 422 …). Mỗi response có header `X-Request-Id` để tra log.

## Cấu trúc thư mục

```text
db/migrations/                Migration theo version (file đầu = schema v2: bảng, view, trigger, danh mục)
db/legacy/schema.v1.sql       Schema cũ, chỉ để tham khảo
src/
  app.js / server.js          Tạo app (không listen) / khởi động server
  container.js                Ghép repository → service → module (DI thủ công)
  config/env.js               Đọc + kiểm tra biến môi trường (sai là dừng ngay)
  db/                         Pool + withTransaction (đặt ngữ cảnh actor cho trigger)
  common/                     auth (JWT, session, permission, scope, audit), http (route, schema), middleware, errors
  docs/openapi.js             Sinh OpenAPI 3.1 từ khai báo route
  modules/<tên>/              repository (SQL) → service (nghiệp vụ) → routes (khai báo RouteDef)
    academic/domain/          Hàm thuần: điểm TT22, xếp loại, gợi ý rèn luyện
scripts/                      migrate, seed, db-reset, export-openapi, generate-postman
tests/                        unit + integration (xem phần Test)
postman/                      Collection + environment (sinh tự động)
```

## Quy ước commit

Husky chạy: `pre-commit` → Biome trên file đã stage (lint-staged); `commit-msg` → commitlint (Conventional Commits,
ví dụ `feat(gradebooks): thêm API trả sổ`); `pre-push` → unit test.

# 8. Kiểm thử

> Mục tiêu chương: biết dự án có những loại test nào, mỗi loại bắt được lỗi gì, chạy chúng ra sao, và tự viết được một
> test integration.

## 8.1. Kim tự tháp test

```mermaid
flowchart TB
    E2E["E2E hộp đen — 88 test, ~1.250 request<br/>gọi HTTP vào server đang chạy, không import code"]
    INT["Integration — Postgres thật + supertest<br/>mỗi file một database riêng"]
    UNIT["Unit — hàm thuần, không DB<br/>điểm TT22, JWT, rate limit, Google verifier..."]
    E2E --- INT --- UNIT
    style E2E fill:#fde2e2,stroke:#c0392b
    style INT fill:#fff3cd,stroke:#b7950b
    style UNIT fill:#d4efdf,stroke:#1e8449
```

| Loại                              | Số lượng (lúc viết)         | Nhanh?        | Bắt được                                                |
| --------------------------------- | --------------------------- | ------------- | ------------------------------------------------------- |
| Unit (`tests/unit`)               | 10 file                     | Rất nhanh     | Sai công thức, sai logic thuần                          |
| Integration (`tests/integration`) | 20 file                     | Vài chục giây | Sai SQL, sai phân quyền, sai transaction, lỗi ràng buộc |
| Tổng unit + integration           | **365 test**, coverage ~99% |               |                                                         |
| E2E (`tests/e2e`)                 | **88 test**, 102 endpoint   | ~1 phút       | Sai "hợp đồng" API, lỗi chỉ lộ khi chạy server thật     |

## 8.2. Chạy test

```bash
# Unit + integration (cần Postgres LOCAL có quyền CREATE DATABASE — KHÔNG trỏ vào Neon)
export TEST_DATABASE_URL=postgres://postgres@localhost:54329/postgres
npm test                    # hoặc: npx vitest run tests/integration/google-auth.test.js
npm run test:coverage       # mở coverage/index.html để xem dòng nào chưa được test

# Toàn bộ kiểm tra như CI sẽ chạy
npm run verify              # biome ci + npm audit + test:coverage
```

Ngưỡng coverage trong `vitest.config.js`: lines / statements / functions >= 95%, branches >= 90%. Thấp hơn là `npm run
verify` thất bại.

## 8.3. Harness: hạ tầng test integration

```mermaid
sequenceDiagram
    participant V as Vitest
    participant GS as global-setup.js
    participant H as harness.js
    participant PG as Postgres local
    V->>GS: 1 lần mỗi lượt chạy
    GS->>PG: tạo DB template, chạy toàn bộ migration
    loop mỗi file test
        V->>H: h.start()
        H->>PG: CREATE DATABASE htqllh_t_xxx TEMPLATE template
        H->>H: seed dữ liệu mẫu cố định (admin, gv.an, HS001, 10A1, sổ điểm...)
        H->>H: createApp(config, { google giả, redis giả, pusher giả })
        V->>H: các test gọi h.api(...)
        V->>H: h.stop()
        H->>PG: DROP DATABASE htqllh_t_xxx
    end
```

Nhờ clone từ template, mỗi file test có **database sạch riêng** trong ~1 giây, các file chạy song song không đụng nhau.

Các hàm hay dùng:

| Hàm                                                      | Làm gì                                                            |
| -------------------------------------------------------- | ----------------------------------------------------------------- |
| `createHarness(envOverrides, { google, redis, pusher })` | Tạo harness; ghi đè biến môi trường và dịch vụ ngoài bằng bản giả |
| `h.login('gv.an')`                                       | Đăng nhập (mật khẩu test), lưu token vào `h.tokens`               |
| `h.api(method, path, { as, token, body, query })`        | Gọi API; `as: 'gv.an'` tự gắn token của người đó                  |
| `h.expectOk(res)`                                        | Khẳng định thành công, trả `data`                                 |
| `h.expectError(res, 403, 'FORBIDDEN')`                   | Khẳng định lỗi đúng status + code                                 |
| `h.one(sql, params)`, `h.query(...)`                     | Truy vấn DB trực tiếp để kiểm tra kết quả                         |
| `h.ids['user:HS001']`, `h.ids.HS001`, `h.ids.hk1`        | id của dữ liệu mẫu                                                |

### Dịch vụ giả (fake)

| File                                   | Thay cho | Đặc biệt                                                                                         |
| -------------------------------------- | -------- | ------------------------------------------------------------------------------------------------ |
| `helpers/fake-google.js`               | Google   | Khóa RSA **thật**, ký token RS256 **thật** → chạy đúng code kiểm chữ ký; giả xoay khóa, sập JWKS |
| `helpers/fake-redis.js`                | Upstash  | Hỗ trợ đúng các lệnh code dùng (INCR, PEXPIRE NX, PTTL...) + cờ `failing` để giả Redis sập       |
| fake pusher (trong test notifications) | Pusher   | Ghi lại các batch đã gửi, giả lỗi một phần                                                       |

## 8.4. Viết một test integration

```js
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

describe.skipIf(!hasDatabase)('Đơn xin nghỉ', () => {
  const h = createHarness();
  beforeAll(async () => {
    await h.start();
    await h.login('HS001');
    await h.login('HS003');
  });
  afterAll(() => h.stop());

  it('HS003 không xin nghỉ thay HS001 được', async () => {
    const res = await h.api('post', '/leave-requests', {
      as: 'HS003',
      body: {
        studentId: h.ids.HS001,
        fromDate: '2026-12-10',
        toDate: '2026-12-10',
        reason: 'Bị ốm sốt',
      },
    });
    expect([403, 404]).toContain(res.status);
  });
});
```

Mẹo viết test tốt:

- Test **hành vi** (status, code lỗi, dữ liệu trong DB), không test chi tiết cài đặt.
- Mỗi lỗi tìm được → thêm một test tái hiện **trước** khi sửa. Test đỏ, sửa, test xanh.
- Kiểm cả **tác dụng phụ**: không tạo bản ghi thừa, có audit, có thông báo.
- Thử trường hợp xấu: thiếu token, sai role, id của người khác, gọi 2 lần cùng lúc (`Promise.all`).

## 8.5. Test tự sinh: ma trận RBAC

`tests/integration/rbac-matrix.test.js` không liệt kê route bằng tay mà đọc **toàn bộ RouteDef** rồi thử mọi route ×
mọi vai trò:

```mermaid
flowchart LR
    R["Mọi RouteDef"] --> A{"auth !== false?"}
    A -->|"có"| B["Không token → phải 401"]
    A --> C["Với mỗi role ADMIN/BGH/GV/HS/PH"]
    C --> D{"role có permission?"}
    D -->|"không"| E["phải 403 do tầng RBAC"]
    D -->|"có"| F["KHÔNG được bị RBAC chặn,<br/>không được 5xx"]
```

Thêm route mới mà quên khai báo `permission` → test báo ngay.

## 8.6. E2E hộp đen

`tests/e2e/` chỉ gọi HTTP như một client thật, không import gì trong `src/`.

| Kịch bản               | Nội dung                                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| 01-platform            | Health, OpenAPI, header bảo mật, CORS, `X-Request-Id`, JSON hỏng, body > 1MB, route công khai             |
| 02-auth                | Đăng nhập 5 vai trò, refresh xoay vòng, logout, tự đăng ký, đổi mật khẩu, nhập vai, Google khi chưa bật   |
| 03-rbac-matrix         | Sinh từ `/openapi.json`: mọi route × mọi vai trò                                                          |
| 04-school-year-flow    | Năm học → lớp → học sinh → phân công → sổ điểm → bảng điểm HS/PH → điểm danh → đơn nghỉ → cảnh báo        |
| 05-security            | BOLA, mass assignment, SQL injection / XSS, ký tự NUL, JSON lồng sâu, dò tài khoản qua thời gian phản hồi |
| 06-concurrency-load    | 300 request song song, tạo trùng đồng thời                                                                |
| 07-rate-limit          | Brute-force đăng nhập, spam đăng ký, giới hạn theo người dùng                                             |
| 08-school-year-switch  | Kích hoạt năm mới, năm cũ tự đóng                                                                         |
| 09-catalog-maintenance | Sửa/xóa lớp, môn, học kỳ, phụ huynh                                                                       |
| 10-notifications       | Hộp thông báo, đánh dấu đã đọc, realtime khi tắt Pusher                                                   |

Mọi response đều được kiểm **contract**: đúng envelope, `requestId` khớp header, status có khai báo trong OpenAPI,
không lộ hash mật khẩu / stack trace. Kết quả và độ trễ p50/p95 ghi ra `.tmp/e2e-report.json`.

```bash
export E2E_DATABASE_URL=postgres://postgres@localhost:54329/htqllh_e2e
npm run e2e:prepare                                   # reset → migrate → seed (chỉ chấp nhận localhost)
PORT=4999 DATABASE_URL=$E2E_DATABASE_URL DEMO_MODE=true npm start
npm run test:e2e                                      # ở terminal khác
```

E2E **không bao giờ chạy trên Neon** (có bước xóa sạch dữ liệu). Server E2E tắt Upstash, Pusher, Cloudinary, Google.

## 8.7. Một ví dụ test đã bắt được lỗi thật

Khi viết test cho đăng nhập Google, test "tài khoản chỉ có Google tự hủy liên kết" mong đợi 409 nhưng nhận 200: người
dùng tự khóa mình ngoài vĩnh viễn. Cách sửa: thêm cột `users.has_password` (migration `20261206190000`), chặn hủy
liên kết khi `false`. Bài học: test **trường hợp người dùng làm điều "ngớ ngẩn"**, không chỉ đường đi đẹp.

---

Trước: [7. Dịch vụ ngoài](07-dich-vu-ngoai.md) · Tiếp: [9. Thuật ngữ & bài tập](09-thuat-ngu-va-bai-tap.md)

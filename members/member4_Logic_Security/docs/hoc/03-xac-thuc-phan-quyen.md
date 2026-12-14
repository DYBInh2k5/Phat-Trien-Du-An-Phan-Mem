# 3. Xác thực & phân quyền

> Mục tiêu chương: phân biệt **xác thực** (bạn là ai) và **phân quyền** (bạn được làm gì), hiểu vì sao có 2 loại
> token, cách thu hồi phiên, 2 tầng phân quyền, và đăng nhập Google.

## 3.1. Bản đồ chương

```mermaid
flowchart LR
    subgraph AUTHN["Xác thực (Authentication)"]
        L1["Mật khẩu (bcrypt)"]
        L2["Google ID token"]
        L3["JWT access + refresh"]
        L4["Thu hồi phiên"]
    end
    subgraph AUTHZ["Phân quyền (Authorization)"]
        P1["Tầng 1: role → permission<br/>(sai → 403)"]
        P2["Tầng 2: phạm vi dữ liệu<br/>(ngoài phạm vi → 404/403)"]
    end
    subgraph GUARD["Bảo vệ"]
        G1["Rate limit"]
        G2["Khóa tài khoản tạm thời"]
        G3["Audit log"]
    end
    AUTHN --> AUTHZ
```

## 3.2. Mật khẩu

- Lưu **bcrypt hash** (`users.password_hash`, đúng 60 ký tự, DB có CHECK). Không bao giờ lưu hay log mật khẩu gốc.
- Đăng nhập sai user và sai mật khẩu trả **cùng một lỗi** `401 INVALID_CREDENTIALS`. Khi user không tồn tại vẫn chạy
  một phép so bcrypt giả (`verifyDummy`) để thời gian trả lời như nhau → kẻ gian không đoán được username nào có thật.
- Response không bao giờ chứa `passwordHash` (`toPublicUser` bỏ field này; có test E2E kiểm tra).

## 3.3. Hai loại token (JWT)

**JWT** là chuỗi `header.payload.chữ_ký`. Server ký bằng secret; ai sửa payload thì chữ ký sai. Payload chỉ _mã hóa
base64_, **không bí mật**: đừng bao giờ để thông tin nhạy cảm trong đó.

|           | Access token                                                                                                  | Refresh token                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Sống      | 15 phút (`ACCESS_TOKEN_TTL_SECONDS`)                                                                          | 7 ngày (`REFRESH_TOKEN_TTL_SECONDS`)                            |
| Gửi ở đâu | Header `Authorization: Bearer ...` mọi request                                                                | Chỉ body của `POST /auth/refresh`                               |
| Secret    | `JWT_ACCESS_SECRET`                                                                                           | `JWT_REFRESH_SECRET` (khác nhau)                                |
| Claims    | `sub` (user id), `sid` (phiên), `typ: access`, `ims` (lúc ký, ms), `stc` (mã HS), `imp` (admin đang nhập vai) | `sub`, `sid`, `typ: refresh`, `ims`, `jti` (id riêng của token) |

Vì sao 2 loại? Access token ngắn hạn nên lộ cũng chỉ dùng được 15 phút; refresh token dài hạn nhưng ít khi đi trên
mạng và **dùng được đúng 1 lần**.

**Role không nằm trong token.** Mỗi request, `authenticate` đọc user từ DB → admin thu hồi role là có hiệu lực ngay,
không phải chờ token hết hạn.

## 3.4. Đăng nhập, làm mới, đăng xuất

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant A as Auth service
    participant G as Login guard (Redis)
    participant DB as Postgres
    C->>A: POST /auth/login { username, password }
    A->>G: tài khoản này đang bị khóa tạm?
    G-->>A: không
    A->>DB: tìm user + so bcrypt
    alt sai
        A->>G: đếm 1 lần sai (20 lần / 15 phút → khóa 15 phút)
        A-->>C: 401 INVALID_CREDENTIALS
    else đúng
        A->>G: xóa bộ đếm
        A->>DB: last_login_at, audit LOGIN
        A-->>C: { accessToken, refreshToken, user }
    end
```

### Xoay vòng refresh token và phát hiện token bị đánh cắp

```mermaid
sequenceDiagram
    autonumber
    participant U as Người dùng thật
    participant X as Kẻ trộm (có bản sao refresh token R1)
    participant A as API
    U->>A: POST /auth/refresh { R1 }
    A->>A: đánh dấu jti của R1 "đã dùng"
    A-->>U: cặp mới (access2, R2)
    X->>A: POST /auth/refresh { R1 }
    A->>A: jti của R1 đã dùng → có người dùng lại!
    A->>A: thu hồi CẢ phiên (sid), audit REFRESH_REUSE_DETECTED
    A-->>X: 401 REFRESH_TOKEN_INVALID
    A-->>U: thông báo SECURITY_SESSION_REVOKED
    U->>A: request với access2 / R2
    A-->>U: 401 (phiên đã thu hồi → đăng nhập lại)
```

`markRefreshUsed` dùng `INSERT ... ON CONFLICT DO NOTHING`: 2 request refresh song song cùng một token thì chỉ 1
request thắng, an toàn kể cả khi chạy nhiều server.

### Thu hồi phiên được lưu ở đâu

JWT không "xóa" được, nên server lưu **danh sách đen** trong Postgres (chỉ lưu id, không lưu token):

| Bảng                                                   | Dùng cho                                                       | Kiểm tra                            |
| ------------------------------------------------------ | -------------------------------------------------------------- | ----------------------------------- |
| `auth_revoked_sessions (sid)`                          | `POST /auth/logout` (một thiết bị), phát hiện dùng lại refresh | `sid` của token có trong bảng → 401 |
| `auth_user_token_cutoffs (user_id, revoked_before_ms)` | `logout-all`, đổi / đặt lại mật khẩu, xóa tài khoản            | token ký trước mốc này → 401        |
| `auth_used_refresh_tokens (jti)`                       | refresh token đã dùng                                          | dùng lại → thu hồi phiên            |

Bản ghi hết hạn tự dọn (tối đa 1 lần/phút), không cần cron. Lưu trong DB nên đúng cả khi restart hay chạy nhiều
instance.

## 3.5. Middleware `authenticate`

```mermaid
flowchart TD
    A["Header Authorization"] --> B{"Dạng 'Bearer xxx'?"}
    B -->|"không"| X1["401 UNAUTHENTICATED"]
    B -->|"có"| C{"Chữ ký đúng, typ=access,<br/>còn hạn?"}
    C -->|"hết hạn"| X2["401 TOKEN_EXPIRED<br/>(client gọi /auth/refresh)"]
    C -->|"sai"| X1
    C -->|"đúng"| D{"Phiên bị thu hồi?"}
    D -->|"có"| X3["401 Phiên đã bị thu hồi"]
    D -->|"không"| E{"User còn, status ACTIVE?"}
    E -->|"không"| X1
    E -->|"có"| F["req.user = { id, roles (từ DB),<br/>studentCode, sid, impersonatedBy }"]
```

## 3.6. Phân quyền tầng 1: role → permission

5 role (bảng `user_roles`, một người có thể nhiều role):

| Role    | Là ai                                                                  |
| ------- | ---------------------------------------------------------------------- |
| `ADMIN` | Quản trị hệ thống                                                      |
| `BGH`   | Ban giám hiệu                                                          |
| `GV`    | Giáo viên (GVCN **không** là role: suy ra từ bảng phân công chủ nhiệm) |
| `HS`    | Học sinh                                                               |
| `PH`    | Phụ huynh                                                              |

Mỗi route khai báo một `permission`; `src/common/auth/permissions.js` nói role nào có permission đó. Middleware
`can(permission)` chặn sớm bằng **403**. Bảng đầy đủ ở cuối [chương 6](06-danh-sach-api.md#ma-trận-quyền-permission--role).

## 3.7. Phân quyền tầng 2: phạm vi dữ liệu (chống BOLA)

**BOLA** (Broken Object Level Authorization, lỗi số 1 trong OWASP API Top 10): người dùng có quyền gọi API, nhưng đổi
`id` trong URL để xem dữ liệu của người khác. Ví dụ HS001 gọi `GET /students/<id của HS002>/grades`.

Tầng 1 không chặn được (HS _có_ permission `grade:read`). Tầng 2 (`src/common/auth/scope.js`) trả lời câu hỏi "học sinh
nào người này được thấy", **dựa trên quan hệ trong DB**, không so tên:

```mermaid
flowchart TD
    A["actor"] --> B{"ADMIN / BGH?"}
    B -->|"có"| ALL["Toàn trường (null = không giới hạn)"]
    B -->|"không"| C["Gộp (UNION):"]
    C --> HS["HS: chính mình<br/>students.user_id = actor"]
    C --> PH["PH: các con có<br/>student_guardians.can_view_records = true"]
    C --> GV["GV: học sinh đang học lớp mình<br/>chủ nhiệm (homeroom) hoặc được phân công dạy"]
```

| Tình huống                             | Kết quả                            | Vì sao                                                                |
| -------------------------------------- | ---------------------------------- | --------------------------------------------------------------------- |
| HS xem hồ sơ HS khác                   | **404**                            | Không tiết lộ là học sinh đó có tồn tại                               |
| GV mở sổ điểm lớp không phụ trách      | 403                                | Sổ điểm không nhạy cảm như hồ sơ cá nhân                              |
| GVBM mở sổ **môn khác** cùng lớp       | 403                                | Chỉ đúng lớp + môn + học kỳ được phân công (GVCN xem mọi môn của lớp) |
| PH gửi phúc khảo cho HS không phải con | **404**                            | Chỉ HS gắn trực tiếp với tài khoản                                    |
| GV nhập điểm môn không được phân công  | 403                                | Phải đúng lớp + môn + học kỳ                                          |
| PH bị tắt `canViewRecords`             | Mất quyền xem con **ngay lập tức** | Quyền đọc từ DB mỗi request                                           |
| HS/PH xem điểm sổ chưa được BGH duyệt  | Môn đó hiện nhưng không có điểm    | Quy tắc công bố điểm (chương 5)                                       |

Một số quyền "theo vai trò trong lớp" kiểm ở service: khóa sổ (BGH hoặc **GVCN** lớp), duyệt đơn nghỉ (BGH hoặc GVCN
lớp hiện tại của học sinh), ghi nhật ký rèn luyện (BGH hoặc **GVCN** lớp, GV bộ môn không được), duyệt phúc khảo (BGH
hoặc **GV bộ môn** được phân công, GVCN không dạy môn đó thì không được).

## 3.8. Admin đăng nhập thay (impersonation)

`POST /auth/switch-role { targetUserId }` (chỉ ADMIN) cấp một access token cho tài khoản đích, có claim
`imp = id admin`, **không** có refresh token. Mọi audit ghi cả `actor_user_id` lẫn `impersonated_by_user_id`.
`POST /auth/switch-back` để quay về. Khi đang nhập vai thì không được: nhập vai tiếp, liên kết/hủy liên kết Google.

Chế độ demo (`DEMO_MODE=true`) cho phép `{ targetRole: 'GV' }` để xem nhanh giao diện của từng vai trò.

## 3.9. Đăng nhập bằng Google

Google chỉ dùng để **chứng minh danh tính**; sau đó hệ thống tự cấp access/refresh token như đăng nhập mật khẩu.
Không dùng client secret, không dùng Neon Auth.

```mermaid
sequenceDiagram
    autonumber
    participant B as Trình duyệt
    participant GG as Google
    participant A as API
    participant DB as Postgres
    B->>GG: Bấm "Sign in with Google"
    GG-->>B: ID token (JWT do Google ký RS256)
    B->>A: POST /auth/google { idToken }
    A->>GG: Tải khóa công khai (JWKS) — có cache
    A->>A: Kiểm chữ ký, aud = GOOGLE_CLIENT_ID,<br/>iss = Google, còn hạn, email_verified
    A->>DB: user_identities có (GOOGLE, sub)?
    alt đã liên kết
        A-->>B: phiên đăng nhập (newAccount: false)
    else chưa liên kết + GOOGLE_AUTO_SIGNUP=true
        A->>DB: email đã thuộc tài khoản khác? → 409
        A->>DB: tạo user role HS (has_password=false) + liên kết
        A-->>B: phiên đăng nhập (newAccount: true)
    else chưa liên kết + tắt tự đăng ký
        A-->>B: 401 GOOGLE_NOT_LINKED
    end
```

| Quy tắc                                              | Lý do                                                           |
| ---------------------------------------------------- | --------------------------------------------------------------- |
| Danh tính là `sub` của Google, không phải email      | `sub` không đổi khi người dùng đổi email                        |
| Không tự ghép theo email                             | Ai đó tạo Gmail trùng email trong hồ sơ là chiếm được tài khoản |
| Liên kết vào tài khoản có sẵn phải nhập lại mật khẩu | Token bị đánh cắp không đủ để gắn "cửa sau"                     |
| Tài khoản tạo từ Google không tự hủy liên kết được   | Không có mật khẩu → hủy là bị khóa ngoài vĩnh viễn              |
| Thuật toán chỉ nhận RS256                            | Chặn tấn công đổi `alg` sang `none` / `HS256`                   |

## 3.10. Rate limit và khóa tài khoản

| Lớp bảo vệ                   | Khóa theo        | Ngưỡng                          | Hết ngưỡng                                      |
| ---------------------------- | ---------------- | ------------------------------- | ----------------------------------------------- |
| Đăng nhập                    | IP + username    | 5 / phút                        | 429                                             |
| Khóa tài khoản (login guard) | username, mọi IP | 20 lần sai / 15 phút            | 429 `ACCOUNT_LOCKED` 15 phút, báo chủ tài khoản |
| Đăng ký                      | IP               | 10 / phút                       | 429                                             |
| Google                       | IP               | 20 / phút                       | 429                                             |
| Refresh                      | IP               | 300 / phút                      | 429 (nới vì cả trường chung 1 IP)               |
| Theo người dùng              | user id          | khai báo `rateLimit` trên route | 429, vd đổi mật khẩu 5 / 15 phút                |

Bộ đếm nằm trên **Upstash Redis** để đúng khi chạy nhiều server; Redis lỗi thì cho qua (fail-open) và ghi log, không
làm sập đăng nhập. Chi tiết ở [chương 7](07-dich-vu-ngoai.md).

## 3.11. Audit log

Bảng `audit_logs` ghi _ai, làm gì, trên bản ghi nào, trước/sau ra sao, lý do, request id_. Trigger DB **chặn UPDATE /
DELETE / TRUNCATE**: kể cả admin có quyền DB cũng không sửa được lịch sử. Một số hành động được ghi: `LOGIN`,
`LOGIN_FAILED`, `ACCOUNT_LOCKED`, `SWITCH_ROLE`, `USER_GOOGLE_SIGNUP`, `GOOGLE_LINK`, `GRADEBOOK_CREATE`,
`GRADE_UPDATE_AFTER_APPROVAL`, `LEAVE_REQUEST_REVIEW`... Xem qua `GET /audit-logs` (ADMIN, BGH).

---

Trước: [2. Kiến trúc](02-kien-truc.md) · Tiếp: [4. Cơ sở dữ liệu](04-co-so-du-lieu.md)

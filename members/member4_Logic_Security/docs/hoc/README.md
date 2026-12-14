# Bộ tài liệu học HTQLLH School API

Tài liệu này giải thích **toàn bộ** dự án API quản lý trường học: từ REST API là gì, kiến trúc code, đăng nhập và phân
quyền, cơ sở dữ liệu, các luồng nghiệp vụ, đến cách kiểm thử. Mỗi chương có sơ đồ Mermaid (GitHub, VS Code, GitLab,
Obsidian... đều hiển thị được).

## Mục lục

| #   | Chương                                             | Học được gì                                                            | Thời gian đọc |
| --- | -------------------------------------------------- | ---------------------------------------------------------------------- | ------------- |
| 1   | [REST API là gì](01-rest-api.md)                   | HTTP method, status code, envelope, phân trang, Bearer token           | 20 phút       |
| 2   | [Kiến trúc code](02-kien-truc.md)                  | 3 lớp routes → service → repository, RouteDef, middleware, transaction | 30 phút       |
| 3   | [Xác thực & phân quyền](03-xac-thuc-phan-quyen.md) | JWT, refresh xoay vòng, thu hồi phiên, RBAC 2 tầng, BOLA, Google       | 40 phút       |
| 4   | [Cơ sở dữ liệu](04-co-so-du-lieu.md)               | Sơ đồ ER, quy ước bảng, view, trigger, migration                       | 30 phút       |
| 5   | [Luồng nghiệp vụ](05-nghiep-vu.md)                 | Năm học, sổ điểm TT22, điểm danh, đơn nghỉ, cảnh báo, upload           | 30 phút       |
| 6   | [Danh sách API](06-danh-sach-api.md)               | Bảng mọi endpoint + ma trận quyền (**sinh tự động**)                   | tra cứu       |
| 7   | [Dịch vụ ngoài & cấu hình](07-dich-vu-ngoai.md)    | Neon, Upstash, Pusher, Cloudinary, Google, biến môi trường             | 25 phút       |
| 8   | [Kiểm thử](08-kiem-thu.md)                         | Unit, integration, E2E, harness, cách viết test                        | 25 phút       |
| 9   | [Thuật ngữ & bài tập](09-thuat-ngu-va-bai-tap.md)  | Từ điển + 15 bài tập từ dễ đến khó                                     | –             |

## Lộ trình gợi ý

```mermaid
flowchart LR
    A["1. REST API"] --> B["2. Kiến trúc"]
    B --> C["3. Auth & quyền"]
    B --> D["4. Database"]
    C --> E["5. Nghiệp vụ"]
    D --> E
    E --> F["6. Tra cứu API"]
    E --> G["7. Dịch vụ ngoài"]
    E --> H["8. Kiểm thử"]
    H --> I["9. Bài tập"]
```

- **Mới học backend**: đọc 1 → 2 → 5, mở Swagger thử song song, rồi làm bài tập mức 1–2.
- **Cần sửa / thêm tính năng**: 2 (mục 2.11 "thêm một API mới") → 3 → 4 → 8.
- **Làm frontend**: 1 → 3 (đăng nhập, token) → 6 (bảng API) → 7.3 (realtime).

## Bức tranh trong một hình

```mermaid
flowchart TB
    subgraph CLIENT["Client"]
        WEB["Web / Mobile app"]
    end
    subgraph API["HTQLLH API (Node.js + Express 5)"]
        MW["Middleware<br/>requestId · log · helmet · CORS<br/>rate limit · authenticate · RBAC · validate"]
        MOD["12 module nghiệp vụ<br/>auth · users · catalog · students · teaching<br/>gradebooks · attendance · leave · alerts<br/>dashboard · uploads · notifications"]
        DISP["Dispatcher thông báo (nền)"]
    end
    subgraph DATA["Dữ liệu & dịch vụ"]
        PG[("Neon Postgres<br/>33 bảng · 10 view · trigger")]
        RD["Upstash Redis"]
        PS["Pusher"]
        CD["Cloudinary"]
        GG["Google"]
    end
    WEB -->|"HTTPS /api/v1"| MW --> MOD --> PG
    MW --> RD
    MOD --> GG
    MOD --> CD
    DISP --> PG
    DISP --> PS
    PS -->|"realtime"| WEB
    WEB -->|"upload"| CD
```

## Con số

|                         |                    |
| ----------------------- | ------------------ |
| Endpoint                | 98                 |
| Module                  | 12                 |
| Bảng / view             | 33 bảng, 10 view   |
| Migration               | 8                  |
| Test unit + integration | 365, coverage ~99% |
| Test E2E                | 88                 |

## Giữ tài liệu luôn đúng

- Chương 6 sinh từ code: chạy `npm run docs:api` sau khi thêm/sửa route.
- Swagger (`/api/v1/docs`), `docs/openapi.json` (`npm run openapi`) và Postman (`npm run postman`) cũng sinh từ cùng
  nguồn.
- Các chương khác viết tay: sửa nghiệp vụ thì cập nhật chương tương ứng. README gốc của repo là bản tóm tắt vận hành
  (lệnh chạy, cấu hình); bộ tài liệu này là bản giải thích để học.

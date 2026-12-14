# GÓI BÀN GIAO KIỂM THỬ — KAN-199 & KAN-225

- **Dự án**: Hệ thống Quản lý Lớp học & Học vụ (HTQLLH / EduManage Pro) — HSU
- **Người thực hiện**: Nguyễn Minh Quốc Bảo (Member 5 — QA/QC Testing Lead)
- **Ngày đóng gói**: 14/12/2026
- **Nhánh nguồn**: `feat/KAN-199-rbac-regression-tests` và `feat/KAN-225-security-vitest-ci`

---

## 1. KAN-199 / PBI-81 — Bộ kiểm thử hồi quy RBAC & TT22 Cả năm

| Tệp | Nội dung |
| :--- | :--- |
| `members/member5_Modules_QA/tests/unitTestingSuite.test.js` | +41 ca (Test 48–52): công thức ĐTBmcn Cả năm TT22, xếp loại Điều 9, hợp đồng RBAC trên `server.js`, hành vi middleware 5 vai trò, hợp đồng gap detection |
| `members/member5_Modules_QA/tests/gapDetection.test.js` | +10 mục G33–G42 rà soát endpoint siết quyền |
| `members/member5_Modules_QA/playwright/specs/08-rbac-hardened.spec.js` | **Mới** — 8 ca E2E RBAC cho `/bgh/schedule-admin` và `/bgh/reports` |
| `members/member5_Modules_QA/TESTING.md` | Cập nhật 302 ca QA + mục 4.3 mô tả nhóm hồi quy |
| `members/member5_Modules_QA/README.md` | Cập nhật số liệu QA/Playwright/gap |
| `BrainStorm/Week14.md` | Thêm Chương IV ghi nhận tiến độ |
| `timeline.md` | Cập nhật trạng thái Tuần 14 + mục 16 |
| `docs/jira_import_product_backlog.csv` | PBI-81 → **Done** |

**Kết quả**: `npm run test:qa` **302/302 PASS** · `npm run test:playwright` **32/32 PASS** · gap 42 mục (31 OK / 11 thiếu)
**PR**: https://github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem/pull/92 — CI **6/6 xanh**

### Endpoint được khóa hồi quy
| Endpoint | Quyền |
| :--- | :--- |
| `POST` / `DELETE /api/schedules` | `requireBGH` |
| `POST /api/reports/bgh/approve`, `/lock-all`, `/approve-unlock` | `requireBGH` |
| `POST /api/gradebook/lock` | `BGH`, `GVCN` (GV/HS/PH bị 403) |
| `GET /api/cron/daily-alerts` | `CRON_SECRET` hoặc JWT BGH |
| `GET /api/gradebooks/annual-summary` | JWT hợp lệ |

---

## 2. KAN-225 / PBI-108 — Job CI Security Vitest (member4)

| Tệp | Nội dung |
| :--- | :--- |
| `.github/workflows/ci.yml` | Thêm job `security-vitest` chạy `npm run test:unit` của `members/member4_Logic_Security`; thêm vào `needs` + điều kiện của `CI Summary Gate` |
| `docs/jira_import_product_backlog.csv` | PBI-108 → **Done** |

**Kết quả**: **132/132 PASS** (12 file, 4.27s) · CI **7/7 job xanh**
**PR**: https://github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem/pull/94

**Vì sao chỉ chạy `test:unit`**: `vitest.config.js` có `globalSetup` chỉ dựng database template khi có `TEST_DATABASE_URL`; trên CI không có PostgreSQL nên tầng integration tự skip, 132 ca unit (JWT, RBAC, rate-limit, login-guard, input-guard…) vẫn chạy thật.

---

## 3. Trạng thái đồng bộ quản lý dự án

| Nền tảng | KAN-199 | KAN-225 |
| :--- | :--- | :--- |
| **Jira** | ✅ Done | ✅ Done |
| **ClickUp** | ✅ complete | ✅ complete (tạo mới ở Module 11) |
| **Trello** | ⏳ thiếu credential | ⏳ thiếu credential |
| **CSV backlog** | ✅ Done | ✅ Done |

---

## 4. Cách chạy lại

```bash
npm install                                                    # root (@playwright/test)
npm ci --prefix members/member2_Frontend                       # frontend (Vite/Vitest)
npm ci --prefix members/member3_Backend_DB/school-management-nodejs
npm ci --prefix members/member4_Logic_Security                 # Security Vitest

npm run test:qa            # 302 ca QA
npm run test:playwright    # 32 ca E2E
npm run test:gaps          # 42 mục gap detection
npm run test:security      # 132 ca bảo mật member4
```
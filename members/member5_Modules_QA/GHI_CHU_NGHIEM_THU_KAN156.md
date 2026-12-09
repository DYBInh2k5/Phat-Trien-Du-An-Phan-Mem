# NGHIỆM THU KAN-156 — CI/CD & RELEASE TAG v1.0.0

```
================================================================================
DỰ ÁN   : Hệ Thống Quản Lý Lớp học & Học vụ THPT (HTQLLH) — THPT HSU
TÀI LIỆU: Nghiệm thu task KAN-156 / PBI-39
NGƯỜI LẬP: Nguyễn Minh Quốc Bảo (Member 5 — QA/QC Testing Lead)
NGÀY    : 08/12/2026
PHẠM VI : CHỈ phần việc Member 5 — không sửa file/folder của member khác
================================================================================
```

## 1. YÊU CẦU CỦA KAN-156

Theo mô tả task trên Jira và `BrainStorm/Week12.md`, KAN-156 gồm **2 phần**:

| # | Yêu cầu | Kết quả |
| :--: | :--- | :---: |
| 1 | Tạo `.github/workflows/ci.yml` tự động chạy Unit Tests (`npm test`, `unitTestingSuite.test.js`, `vitest run`) khi push/PR nhánh `main` | ✅ **ĐẠT** |
| 2 | Gắn thẻ phát hành **`v1.0.0`** trên GitHub & Bitbucket sau khi nghiệm thu | ✅ **ĐẠT** (GitHub) · ⚠️ Bitbucket chưa |

---

## 2. PHẦN 1 — CI/CD GitHub Actions

### 2.1 Tệp cấu hình
`.github/workflows/ci.yml` — **208 dòng**, 6 job độc lập:

| Job | Nội dung | Trạng thái |
| :--- | :--- | :---: |
| `backend-tests` | `npm ci` + `npm test` cho `members/member3_Backend_DB` | ✅ |
| `qa-automation-suite` | Chạy `unitTestingSuite.test.js` (QA suite member5) | ✅ |
| `frontend-build` | Vitest + `vite build`, upload artifact `dist` | ✅ |
| `e2e-playwright` | Playwright E2E trên Chrome, cần `frontend-build` | ✅ |
| `docker-build` | `docker compose config` + `build` | ✅ |
| `ci-summary` | Cổng tổng hợp, chặn merge nếu job fail | ✅ |

### 2.2 Bằng chứng CI đã vận hành thật

Truy vấn GitHub Actions API ngày 08/12/2026:

| Chỉ số | Giá trị |
| :--- | :--- |
| Tổng số lần chạy workflow | **205** |
| Workflow chính | `HTQLLH Continuous Integration (CI)` |
| Lần chạy gần nhất trên `main` | **#94 — success** |
| Workflow song song | `CodeQL Security Scan` — success |

→ CI **không phải cấu hình "trên giấy"**, đã chạy thật 205 lần trên nhiều nhánh.

### 2.3 Ghi nhận kỹ thuật

Bản CI hiện tại đã được chuyển từ **Cypress → Playwright** cho khớp với bộ E2E thực tế
(`members/member5_Modules_QA/playwright/specs/` — 7 spec / 23 ca).

Còn **2 comment** trong `ci.yml` nhắc chữ "Cypress" ở phần mô tả đầu tệp — chỉ là văn bản
chú thích, **không ảnh hưởng thực thi**, thuộc file của nhóm nên member5 không tự sửa.

---

## 3. PHẦN 2 — RELEASE TAG v1.0.0

### 3.1 Trạng thái TRƯỚC khi thực hiện

| Hạng mục | Giá trị |
| :--- | :---: |
| Tag trên GitHub | **0** |
| GitHub Releases | **0** |
| Tag `v1.0.0` | **CHƯA CÓ** ← đây là phần còn thiếu |

### 3.2 Đã thực hiện ngày 08/12/2026

| Bước | Kết quả |
| :--- | :--- |
| Đọc HEAD nhánh `main` | `8f0868770acb` — *Merge PR #66 từ nhánh docs/upgrade-capstone-report-0512* |
| Tạo annotated tag `v1.0.0` | ✅ tag object `6e1fd18425a8` |
| Tạo ref `refs/tags/v1.0.0` | ✅ |
| Tạo GitHub Release kèm release note | ✅ |

### 3.3 Liên kết phát hành

- **Tag / Release:** https://github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem/releases/tag/v1.0.0

### 3.4 Công cụ tái lập

Script: [`scripts/tao-release-v1.0.0.mjs`](./scripts/tao-release-v1.0.0.mjs)

```bash
# Xem trước, không gửi gì lên GitHub
node members/member5_Modules_QA/scripts/tao-release-v1.0.0.mjs

# Thực thi thật
GITHUB_TOKEN=<token> node members/member5_Modules_QA/scripts/tao-release-v1.0.0.mjs --apply
```

Đặc tính:
- **Idempotent** — tag đã tồn tại thì bỏ qua, chạy nhiều lần không lỗi.
- **Không hardcode token** — đọc từ `GITHUB_TOKEN`, đúng quy tắc bảo mật.
- **Không cần `git` binary** — dùng GitHub REST API (máy Windows của nhóm không có git trong PATH).
- Soạn sẵn release note tiếng Việt theo chuẩn báo cáo đồ án.

---

## 4. KIỂM CHỨNG SAU KHI HOÀN THÀNH

| Hạng mục | Trước | Sau |
| :--- | :---: | :---: |
| `.github/workflows/ci.yml` | Có | **Có** (không đổi) |
| Số tag trên GitHub | 0 | **1** |
| Số release | 0 | **1** |
| Tag `v1.0.0` | ❌ | ✅ |
| Script tái lập trong member5 | ❌ | ✅ |

**Kết luận: KAN-156 ĐẠT yêu cầu** (trừ Bitbucket — xem mục 5).

---

## 5. VIỆC CÒN LẠI — NGOÀI KHẢ NĂNG MEMBER 5

| # | Việc | Lý do chưa làm |
| :--: | :--- | :--- |
| 1 | Gắn tag `v1.0.0` trên **Bitbucket** | Cần credential Bitbucket (`codyisme27205/pt_da_pm`) — máy không có. Nếu có token thì thao tác tương tự qua Bitbucket REST API. |
| 2 | Sửa 2 comment "Cypress" trong `ci.yml` | Thuộc `.github/` — không phải file của member5, giữ nguyên để không ảnh hưởng member khác. |
| 3 | Bật branch protection cho `main` | Thuộc quyền PM/BGH (repo admin), không phải member5. |

---

## 6. PHẠM VI THAY ĐỔI (xác nhận không ảnh hưởng member khác)

| Tệp / thao tác | Thuộc | Ghi chú |
| :--- | :--- | :--- |
| `members/member5_Modules_QA/scripts/tao-release-v1.0.0.mjs` | **member5** | Tạo mới — script tự động hoá |
| `members/member5_Modules_QA/GHI_CHU_NGHIEM_THU_KAN156.md` | **member5** | Tạo mới — tài liệu này |
| Tag `v1.0.0` + GitHub Release | Hạ tầng GitHub | Thao tác qua API, **không sửa file nào trong repo** |

**Không sửa bất kỳ file/folder nào của member1, member2, member3, member4.**

---

**Người lập:** Nguyễn Minh Quốc Bảo — Member 5 (QA/QC Testing Lead)
**Ngày lập:** 08/12/2026

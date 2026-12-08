# GHI CHÚ KIỂM THỬ USE CASE — BẢN HIỆN TẠI

```
================================================================================
DỰ ÁN      : Hệ Thống Quản Lý Lớp Học & Học Vụ THPT (HTQLLH)
NGUỒN      : github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem — nhánh main
BẢN TẢI    : 07/12/2026 15:05 (bản mới nhất)
NGƯỜI TEST : Nguyễn Minh Quốc Bảo (Member 5 — QA/QC Lead)
PHƯƠNG PHÁP: (1) Truy xuất tĩnh UC ↔ code, (2) chạy test thật 3 tầng
================================================================================
```

## 1. KẾT QUẢ TỔNG HỢP

| Tầng kiểm thử | Công cụ | Số ca | Kết quả |
| :--- | :--- | :---: | :---: |
| Truy xuất Use Case ↔ code | `useCaseTraceability.test.js` (mới viết) | **43 UC** | **43 OK · 0 PARTIAL · 0 MISSING** |
| Unit test Backend | `npm test` (member3) | **103** | **103 PASS · 0 FAIL** |
| QA Suite member5 | `unitTestingSuite.test.js` | **258** | **242 PASS · 0 FAIL · 16 SKIP** |
| E2E Playwright (Chrome thật) | `npm run test:playwright` | **23** | **23 PASS · 0 FAIL** |
| Rà soát khoảng trống | `gapDetection.test.js` | **32 hạng mục** | 14 đã có · **18 còn thiếu** |
| **TỔNG ca chạy được** | | **384** | **0 FAIL** |

> 16 ca SKIP của QA Suite là do môi trường chưa cài `xlsx-js-style` ở root
> (các ca ghi/đọc tệp Excel thật) — không phải lỗi sản phẩm.

---

## 2. ĐỐI CHIẾU 43 USE CASE VỚI MÃ NGUỒN

Bộ test mới `members/member5_Modules_QA/tests/useCaseTraceability.test.js` đối chiếu từng UC với:
**route API** (server.js) · **bảng CSDL** (schema.sql + db.js) · **màn hình UI** (frontend + exportEngine).

### Kết quả theo phân hệ

| Phân hệ | Số UC | OK | Ghi chú |
| :--- | :---: | :---: | :--- |
| `UC_AUTH` — Bảo mật | 3 | 3 | Login JWT, đổi mật khẩu, quên/đặt lại mật khẩu đều có |
| `UC_ADM` — Quản trị | 9 | 9 | Schema v2 đã có `school_years`, `semesters`, `teaching_assignments` |
| `UC_GVBM` — GV Bộ môn | 11 | 11 | Nhập điểm, khoá sổ, phúc khảo, xuất Excel |
| `UC_GVCN` — GV Chủ nhiệm | 9 | 9 | Điểm danh, duyệt đơn, hạnh kiểm, sổ liên lạc, PDF |
| `UC_PAR` — Cổng phụ huynh | 7 | 7 | Tra cứu điểm, đơn nghỉ, VietQR, biên lai |
| `UC_STU` — Học sinh | 4 | 4 | TKB + lịch thi (API mới), GPA, chuyên cần, phúc khảo |
| **TỔNG** | **43** | **43** | |

```
[USE CASE SUMMARY] Tổng: 43 | OK: 43 | PARTIAL: 0 | MISSING: 0
```

### 2.1 Hai điểm PHẢI lưu ý về độ tin cậy

Khi kiểm tra lần đầu, bộ test báo 2 UC "PARTIAL" nhưng **cả 2 đều là dương tính giả**, đã sửa tiêu chí:

| UC | Báo sai lần đầu | Thực tế | Cách sửa |
| :--- | :--- | :--- | :--- |
| `UC_ADM_01` Quản lý Năm học/Học kỳ | "Thiếu bảng `academic_terms`" | Schema v2 đã có **`school_years` + `semesters`** (đổi tên so với v1) | Dò theo bảng v2 |
| `UC_GVCN_09` Báo cáo sơ kết Excel | "Thiếu hàm `exportAwardReportToExcel`" | Hàm nằm ở **`member5_Modules_QA/exportEngine.js`**, không phải frontend | Thêm engine vào vùng dò |

→ **Bài học:** tiêu chí "có API + có UI" là điều kiện *cần*, chưa phải *đủ*. Kết quả 43/43 OK **chỉ chứng minh có đường thực thi trong code**, KHÔNG chứng minh nghiệp vụ chạy đúng.

### 2.2 Khoảng trống truy xuất THẬT SỰ (phát hiện mới)

| # | Phát hiện | Bằng chứng |
| :--: | :--- | :--- |
| **T1** | **0/43 UC được test tham chiếu tên** | Quét 20 file test thật (11 backend + 1 QA + 7 Playwright + 1 gapDetection), **không file nào** chứa mã `UC_*`. Chỉ file `useCaseTraceability.test.js` mới của tôi có — nên phải loại ra để tránh tự chứng minh. |
| **T2** | **RTM tuyên bố "43 Use Cases" nhưng chứa 0 mã UC** | `docs/Requirements_Traceability_Matrix.md` header ghi "43 Use Cases, 100% PASS" nhưng toàn văn **không có mã `UC_*` nào** → ma trận truy xuất không thực chất. |
| **T3** | **UAT plan dùng mã riêng, không nối về UC** | `docs/UAT_Testing_Plan.md` có 15 kịch bản `UAT-01..15`, không tham chiếu `UC_*` → không truy được "UC nào được kịch bản nào phủ". |
| **T4** | **Playwright thay Cypress nhưng thiếu 1 spec** | `cypress/` đã bị xoá (0 spec), thay bằng `playwright/specs/` 7 spec / 23 ca — **thiếu spec 08** "chức năng còn thiếu". `cypress.config.js` vẫn còn sót (file mồ côi). |
| **T5** | **`test:e2e` vẫn trỏ Cypress đã bị xoá** | `package.json` còn `"test:e2e": "cypress run"`, `"test:e2e:vi": "...doi-ten-thu-muc-anh.mjs"` nhưng không còn thư mục `cypress/` → chạy sẽ lỗi. |

---

## 3. NHỮNG GÌ ĐÃ THAY ĐỔI SO VỚI BẢN 29/11

| Hạng mục | Bản 29/11 | Bản 07/12 | Đánh giá |
| :--- | :---: | :---: | :--- |
| Backend test | 92 ca | **103 ca** (+11) | ✅ Tốt lên |
| Test mới thêm | — | `exam-conduct-di`, `pbi36-soft-delete-locking`, `pbi44-classes-subjects-crud` | ✅ Phủ PBI-36, PBI-44, KAN-192 |
| E2E | Cypress 8 spec / **35 ca** | Playwright 7 spec / **23 ca** | ⚠️ Đổi công cụ, **giảm 12 ca** (mất spec 08) |
| QA suite | 261 ca | 258 ca | ≈ tương đương |
| Use case traceability | Không có | **43/43 OK** | ✅ Mới bổ sung |
| Schema CSDL | v1 (18 bảng) | **v2 enterprise** (41 bảng, UUID) | ✅ Nâng cấp lớn |
| Gap detection | 14 đã có / 18 thiếu | 14 / 18 | ⚠️ Không đổi — 18 hạng mục vẫn nợ |

### 18 hạng mục còn thiếu (không đổi)

Nhóm B (API có, UI không dùng): duyệt thanh toán, phúc khảo, email phiếu điểm, tính lại GPA.
Nhóm C (chưa có CSDL/API): xoá mềm, academic terms, teaching assignments, system alerts, trigger audit, parent-students API, chuyển lớp, CRUD khoản thu/lớp-môn.
Nhóm D (hạ tầng): Speed Insights, AI SDK, Redis, Cron.

> Ghi chú: schema v2 **đã có** `deleted_at`, `school_years`, `teaching_assignments`, `system_alerts` — nên gapDetection (viết cho schema v1) có thể đã **lỗi thời** ở nhóm C. Cần cập nhật tiêu chí trước khi tin con số 18.

---

## 4. CÁCH TÁI LẬP KIỂM THỬ

```bash
# 1. Truy xuất 43 Use Case ↔ code (không cần DB, không cần browser)
node members/member5_Modules_QA/tests/useCaseTraceability.test.js

# 2. Unit test backend
cd members/member3_Backend_DB/school-management-nodejs && npm test

# 3. QA suite
npm run test:qa

# 4. E2E Playwright (cần build frontend trước)
npm run build
npm run test:playwright
```

---

## 5. KẾT LUẬN

**Đạt:** 43/43 UC có đường thực thi trong code · 384 ca test chạy **0 FAIL** · schema v2 nâng cấp lớn · backend test tăng 92→103 ca.

**Chưa đạt:**
1. **Truy xuất yêu cầu (RTM) không thực chất** — UC ↔ test case chưa nối. Đây là điểm yếu học thuật nghiêm trọng nhất vì đồ án tuyên bố "100% PASS" trên RTM nhưng không có ánh xạ.
2. **E2E giảm từ 35 → 23 ca** khi chuyển Playwright, mất spec 08.
3. **CI/script còn trỏ Cypress đã xoá** (`test:e2e` sẽ fail).
4. **18 hạng mục gap** vẫn nợ, và bộ đo gap đã lỗi thời so với schema v2.

---

**Người lập:** Nguyễn Minh Quốc Bảo — Member 5 (QA/QC Testing Lead)
**Ngày lập:** 07/12/2026 · **Trạng thái:** chỉ kiểm thử + ghi chú, không sửa mã nguồn sản phẩm

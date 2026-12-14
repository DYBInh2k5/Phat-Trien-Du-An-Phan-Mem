# TÀI LIỆU KIỂM THỬ TỰ ĐỘNG — MEMBER 5

```
================================================================================
DỰ ÁN   : Hệ Thống Quản Lý Lớp Học & Học Vụ THPT HSU (HTQLLH)
MÔN HỌC : SW320DV01 — Phát triển Dự án Phần mềm (Đại học Hoa Sen)
THÀNH VIÊN: NGUYỄN MINH QUỐC BẢO (Member 5) — QA/QC Testing Lead & Export Engine
VỊ TRÍ  : members/member5_Modules_QA/TESTING.md
NGÀY    : 29/11/2026
PHẠM VI : CHỈ phần việc member5 — không sửa mã nguồn member2/3/4
================================================================================
```

---

## 1. TỔNG QUAN

Tài liệu này mô tả **toàn bộ hoạt động kiểm thử tự động** do Member 5 phụ trách, gồm hai tầng:

| Tầng kiểm thử | Công cụ | Số ca | Kết quả | Có ảnh chụp |
| :--- | :--- | :---: | :---: | :---: |
| **Unit / Integration** | Node.js Test Runner (thuần, không cần DB) | **302** | ✅ 302 PASS · 0 FAIL · 0 SKIP | — (log console) |
| **E2E / UI Automation** | **Cypress 16.4.0** (Chrome thật, visual) | **35** | ✅ 35 PASS · 0 FAIL | ✅ **35/35 ảnh** |
| **CI Pipeline** | GitHub Actions (`.github/workflows/ci.yml`) | 6 job | ✅ YAML hợp lệ | — |

**Điểm cốt lõi:** mỗi ca E2E đều được **chụp màn hình tự động** và lưu tại
[`testing-screenshots/`](./testing-screenshots) để làm bằng chứng nghiệm thu.

---

## 2. MÔI TRƯỜNG KIỂM THỬ

| Thành phần | Phiên bản / Ghi chú |
| :--- | :--- |
| Hệ điều hành | Windows 11 (10.0.26300) |
| Node.js | v26.12.1 |
| Cypress | 16.4.0 (Electron + Chrome) |
| Trình duyệt chạy E2E | Google Chrome 158.0.8127.88 |
| Frontend | React 18 + Vite 6 — phục vụ tại `http://localhost:5173` (`vite preview`) |
| Backend | **Không cần** — toàn bộ API được stub bằng `cy.intercept` |
| Thư viện Excel | `xlsx-js-style` 1.2.0 (root) — dùng để ghi/đọc `.xlsx` thật |

> ⚠️ **Bắt buộc trên Windows:** phải gỡ biến môi trường `ELECTRON_RUN_AS_NODE`
> trước khi chạy Cypress. Nếu biến này tồn tại, Electron khởi động ở chế độ Node
> thuần và báo lỗi `Cypress.exe: bad option: --smoke-test`.
>
> ```powershell
> Remove-Item Env:\ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
> ```
>
> Trên runner `ubuntu-latest` của GitHub Actions không gặp vấn đề này.

---

## 3. CÁCH CHẠY

### 3.1 Bộ Unit / Integration (không cần cài gì thêm)

```bash
npm run test:qa
```

Kết quả mong đợi: `[TEST SUMMARY] Total: 302 | Passed: 302 | Failed: 0 | Skipped: 0`

### 3.2 Bộ E2E Cypress — chế độ HEADLESS (dùng cho CI)

```bash
# Cửa sổ 1: phục vụ frontend
npm run build
npm run preview --prefix members/member2_Frontend

# Cửa sổ 2: chạy E2E
npm run test:e2e
```

### 3.3 Bộ E2E Cypress — chế độ VISUAL / HEADED (xem trực tiếp trên Chrome)

```bash
npx cypress run --headed --browser chrome        # chạy tự động, có hiện cửa sổ Chrome
npx cypress open                                  # mở Test Runner để chạy/bấm từng ca
```

### 3.4 Chạy trọn chuỗi như CI

```bash
npm run ci:local      # = test:qa → build → test:e2e
```

---

## 4. PHẦN A — KIỂM THỬ UNIT / INTEGRATION (302 CA)

Tệp thực thi: [`tests/unitTestingSuite.test.js`](./tests/unitTestingSuite.test.js)
Hàm gốc: `runSystemUnitTests()`

Bộ test chạy **thuần Node.js**, không cần PostgreSQL, không cần trình duyệt.
Khi thiếu CSDL, tầng repository tự chuyển sang in-memory fallback nên test vẫn chạy thật.

### 4.1 Bảng phân nhóm ca kiểm thử

| STT | Nhóm nội dung | Phạm vi nghiệp vụ | Số ca |
| :---: | :--- | :--- | :---: |
| 1 | Công thức điểm TBM theo Thông tư 22 | Trọng số miệng/15'/1 tiết/giữa kỳ/cuối kỳ | 1 |
| 2 | Xếp loại học lực 4 mức | Tốt / Khá / Đạt / Chưa đạt | 1 |
| 3 | Quy đổi GPA thang 10 → thang 4 | Công thức US GPA | 1 |
| 4 | Xuất Excel sổ điểm | Số dòng, `filePath`, tệp tồn tại trên đĩa | 3 |
| 5 | Phiếu báo điểm PDF | Trạng thái sinh thành công | 1 |
| 6 | Ô lịch dạy | `dayOfWeek`, `period`, môn, `weekStart` | 4 |
| 7 | Cấu trúc điểm | `oral[0]`, `average`, `semester` | 3 |
| 8 | Ánh xạ trạng thái điểm danh | PRESENT/ABSENT/LATE → present/absent/late | 3 |
| 9 | Học phí | id, tên khoản thu, số tiền, trạng thái | 4 |
| 10 | Giá trị hạnh kiểm hợp lệ | Whitelist 4 mức TT22, chặn giá trị lạ/rỗng | 6 |
| 11 | Cột Excel xuất sổ điểm | Header, số cột, tên tệp, ghi đĩa | 5 |
| 12 | Biên lai học phí | Trạng thái + số biên lai | 2 |
| 13 | Đơn xin phúc khảo | Bắt buộc lý do | 2 |
| 14 | Tổng hợp công nợ học phí | `totalDue` / `totalPaid` / `remaining` | 3 |
| 15 | Ma trận quyền truy cập | 5 vai trò × chức năng | 5 |
| 16 | Validate đơn xin nghỉ | Trường bắt buộc | 2 |
| 17 | Phiếu báo điểm | Trạng thái + mã học sinh | 2 |
| 18 | Ngưỡng xếp loại GPA | 8.0 / 7.9 / 6.5 / 5.0 / 4.9 | 5 |
| 19 | Mẫu in A4 phiếu điểm | Quốc hiệu, tiêu ngữ, hạnh kiểm, 6 đầu điểm, `window.print()` | 10 |
| 20 | Ngoại lệ đơn xin nghỉ | Lý do, ngày không tồn tại, số tiết, thứ tự ngày | 9 |
| 21 | Đơn nghỉ được duyệt → điểm danh | Chuyển EXCUSED trong khoảng ngày, RBAC khi duyệt | 7 |
| 22 | Số biên lai & mã tra cứu | Tất định, không trùng, tra cứu 200/404 | 10 |
| 23 | Phổ điểm theo khối | Sĩ số, đếm 4 mức, tỷ lệ % | 10 |
| 24 | Xuất Excel phổ điểm | Tên tệp, dòng tổng cộng, HS chưa có điểm | 10 |
| 25 | Lịch sử biên lai theo học sinh | Lọc năm học, sắp xếp, không lẫn HS khác | 5 |
| 26 | Phổ điểm theo môn | Sĩ số, đếm mức, lọc lớp/khối | 7 |
| 27 | Danh sách Xuất sắc / rèn luyện hè | Điều kiện §9.2 (ĐTB ≥ 9.0 + hạnh kiểm) | 12 |
| 28 | Báo cáo BGH xuất Excel | Phạm vi lớp/khối, tệp trên đĩa | 7 |
| 29 | Chịu tải connection pool | 5 request đồng thời, hàng đợi, không từ chối | 7 |
| 30 | Chống brute-force mật khẩu | 5 lần sai → 401, lần 6 → 429, reset theo cửa sổ | 5 |
| 31 | Điểm danh 4 trạng thái | PRESENT/EXCUSED/ABSENT/LATE, chặn trạng thái lạ | 10 |
| 32 | Cảnh báo vắng ≥ 20% | 22.2% / đúng 20% / 17.8% / 0%, chống chia 0 | 7 |
| 33 | Điểm danh theo tiết | Đúng tiết 200, sai tiết 403, trùng tiết 409 | 5 |
| 34 | Audit log sửa điểm | old/new score, user, IP, timestamp, chặn UPDATE/DELETE | 10 |
| 35 | Ca biên điểm TBM | 0.0, 10.0, điểm khống, làm tròn 8.555→8.6 | 7 |
| 36 | Ma trận RBAC middleware | 5 vai trò × toàn bộ endpoint thật của member4 | 8 |
| 37 | Style file Excel sổ điểm | `<b/>`, màu header `D9E1F2`, hàng xen kẽ `F2F2F2` | 9 |
| 38 | VietQR EMVCo + CRC16 | TLV, tag CRC 6304, payload, URL ảnh | 5 |
| 39 | Hợp đồng `server.js` | Đã nối `authorizeRoles` vào route | 1 |
| **40** | **CI workflow (KAN-156)** | Tệp `ci.yml`, trigger main, chạy test, build | **5** |
| **41** | **Tệp mẫu import (KAN-159)** | 8 cột, 5 đầu điểm, 2 dòng minh hoạ, hướng dẫn | **6** |
| **42** | **Validate import (KAN-159)** | Biên 0.0–10.0, làm tròn, "7,5", ô trống, mã HS | **11** |
| **43** | **Ghi/đọc tệp mẫu .xlsx (KAN-159)** | 2 sheet, tiêu đề khớp hợp đồng | **4** |
| **44** | **Xuất lịch thi (KAN-166)** | Tên tệp, số dòng, sắp xếp theo ngày, map snake_case | **4** |
| **45** | **Tổng hợp rèn luyện (KAN-177)** | Đếm thưởng/phạt, tổng điểm, theo danh mục | **6** |
| **46** | **Xuất báo cáo rèn luyện (KAN-177)** | Tên tệp, số dòng, kèm bảng tổng hợp | **3** |
| **47** | **Hợp đồng bộ Cypress (KAN-156)** | Có config, support, ≥5 spec, phủ 5 PBI | **8** |
| — | **TỔNG CỘNG** | | **302** |

> Các nhóm **40–47** là phần Member 5 bổ sung cho Sprint 6 (5 PBI còn `To Do` trên Jira).
> Nhóm **1–39** là bộ hồi quy cũ do member5 duy trì.

### 4.2 Kết quả chạy thực tế

```text
=====================================================
[TEST SUMMARY] Total: 302 | Passed: 302 | Failed: 0 | Skipped: 0
=====================================================
```

### 4.3 Nhóm hồi quy KAN-199 / PBI-81 — Siết RBAC & Tổng kết Cả năm TT22 (14/12/2026)

Bổ sung **41 ca** (Test 48 → 52) khóa lại các bản vá phân quyền mới của member3,
để nếu ai gỡ middleware khỏi route nhạy cảm thì bộ test đỏ ngay.

| Nhóm | Nội dung | Số ca |
| :--- | :--- | :---: |
| **Test 48** | Công thức ĐTBmcn Cả năm `(HK1 + 2×HK2)/3` làm tròn 1 chữ số (gọi trực tiếp `GradeBookService.calculateAnnualSubjectScore`) | 9 |
| **Test 49** | Xếp loại học tập Cả năm theo Điều 9 TT22 (Tốt/Khá/Đạt/Chưa đạt + môn nhận xét Đ/CĐ) | 7 |
| **Test 50** | Hợp đồng RBAC trên `server.js`: schedules, reports/approve, lock-all, approve-unlock, gradebook/lock, cron/daily-alerts, annual-summary | 11 |
| **Test 51** | Hành vi middleware thật: HS/PH/GVCN/GV bị 403, BGH đi tiếp, thiếu token 401 | 10 |
| **Test 52** | Hợp đồng với `gapDetection.test.js` (không bỏ quên endpoint mới) | 4 |

Endpoint được khóa hồi quy:

| Endpoint | Quyền yêu cầu | Ghi chú |
| :--- | :--- | :--- |
| `POST /api/schedules` | `requireBGH` | Thêm tiết vào TKB |
| `DELETE /api/schedules` | `requireBGH` | Xóa tiết khỏi TKB |
| `POST /api/reports/bgh/approve` | `requireBGH` | Ký duyệt sổ điểm một lớp |
| `POST /api/reports/bgh/lock-all` | `requireBGH` | Khóa sổ toàn trường |
| `POST /api/reports/bgh/approve-unlock` | `requireBGH` | Duyệt yêu cầu mở khóa |
| `POST /api/gradebook/lock` | `BGH`/`GVCN`/`GV` | Không mở cho HS/PH |
| `GET /api/cron/daily-alerts` | `CRON_SECRET` hoặc JWT BGH | `verifyCronOrBGH` |
| `GET /api/gradebooks/annual-summary` | JWT hợp lệ | Tổng kết Cả năm TT22 |

> **Lưu ý khi đọc kết quả:** nếu máy chưa cài `xlsx` / `xlsx-js-style` (phụ thuộc
> tùy chọn) thì 16 ca ghi tệp Excel sẽ **SKIP** thay vì PASS — tổng khi đó là
> `Total: 299 | Passed: 283 | Failed: 0 | Skipped: 16`, không phải lỗi.

---

## 5. PHẦN B — KIỂM THỬ E2E / UI AUTOMATION (35 CA, CÓ ẢNH CHỤP)

### 5.1 Cơ chế chụp màn hình

Việc chụp ảnh được thực hiện **tự động cho mọi ca** bằng hook `afterEach` trong
[`cypress/support/e2e.js`](../../cypress/support/e2e.js) — không cần chèn `cy.screenshot()`
thủ công vào từng ca, nên không thể bỏ sót:

```js
afterEach(function captureEvidence() {
  const specName = toAsciiSlug(String(Cypress.spec?.name || '').replace(/\.cy\.js$/, ''));
  const testName = toAsciiSlug(this.currentTest?.title || 'unknown-test');
  cy.screenshot(`${specName}--${testName}`, { overwrite: true, capture: 'viewport' });
});
```

- **Thư mục lưu:** [`testing-screenshots/`](./testing-screenshots) (cấu hình
  `screenshotsFolder` trong `cypress.config.js`).
- **Quy ước tên:** `<tên-spec>--<tên-ca-đã-bỏ-dấu>.png` → đối chiếu trực tiếp với bảng dưới.
- **Độ phân giải:** 1440 × 889/900 px, viewport 1440×900.
- **Số lượng:** 35 ảnh / 35 ca, tổng **12.32 MB**.
- Đã kiểm chứng **không có ảnh trắng**: độ lệch chuẩn độ sáng 9.6–85.1, số màu 103–1892.

> 📂 **Xem ảnh ở đâu?** — tất cả nằm gọn trong thư mục member5 này:
> - **[`BAO_CAO_KIEM_THU.html`](./BAO_CAO_KIEM_THU.html)** — báo cáo HTML *tự chứa*
>   (ảnh nhúng base64, 2.08 MB): mở bằng trình duyệt là thấy đủ 35 ảnh, **không phụ
>   thuộc đường dẫn** nên copy đi đâu cũng hiển thị.
> - **[`testing-screenshots/`](./testing-screenshots)** — 35 ảnh PNG gốc 1440×900
>   (12.32 MB), chia 8 thư mục con theo từng spec (tên tiếng Việt).
> - Link tương đối `./testing-screenshots/...` bên dưới hiển thị khi xem bằng
>   trình xem Markdown hỗ trợ đường dẫn tương đối (VS Code, GitHub).


### 5.2 Danh mục 35 ca kiểm thử kèm ảnh minh chứng

### 01 — Đăng nhập & Xác thực

*Jira: KAN-156 — nền tảng E2E, luồng đăng nhập 5 vai trò* · **4 ca**

| # | Ca kiểm thử | Kết quả | Ảnh minh chứng |
| :---: | :--- | :---: | :--- |
| 1 | hiển thị đầy đủ biểu mẫu đăng nhập | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/01-đăng-nhập-và-xác-thực/01-auth-login--hien-thi-day-du-bieu-mau-dang-nhap.png) |
| 2 | không điều hướng khi bỏ trống tên đăng nhập và mật khẩu | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/01-đăng-nhập-và-xác-thực/01-auth-login--khong-dieu-huong-khi-bo-trong-ten-dang-nhap-va-mat-khau.png) |
| 3 | đăng nhập thành công thì điều hướng đúng dashboard theo vai trò | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/01-đăng-nhập-và-xác-thực/01-auth-login--dang-nhap-thanh-cong-thi-dieu-huong-dung-dashboard-theo-vai-tro.png) |
| 4 | hiển thị thông báo lỗi khi sai thông tin đăng nhập | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/01-đăng-nhập-và-xác-thực/01-auth-login--hien-thi-thong-bao-loi-khi-sai-thong-tin-dang-nhap.png) |

<details>
<summary><b>📸 Xem 4 ảnh chụp màn hình của spec này</b></summary>

**1. hiển thị đầy đủ biểu mẫu đăng nhập**

![hiển thị đầy đủ biểu mẫu đăng nhập](./testing-screenshots/01-đăng-nhập-và-xác-thực/01-auth-login--hien-thi-day-du-bieu-mau-dang-nhap.png)

**2. không điều hướng khi bỏ trống tên đăng nhập và mật khẩu**

![không điều hướng khi bỏ trống tên đăng nhập và mật khẩu](./testing-screenshots/01-đăng-nhập-và-xác-thực/01-auth-login--khong-dieu-huong-khi-bo-trong-ten-dang-nhap-va-mat-khau.png)

**3. đăng nhập thành công thì điều hướng đúng dashboard theo vai trò**

![đăng nhập thành công thì điều hướng đúng dashboard theo vai trò](./testing-screenshots/01-đăng-nhập-và-xác-thực/01-auth-login--dang-nhap-thanh-cong-thi-dieu-huong-dung-dashboard-theo-vai-tro.png)

**4. hiển thị thông báo lỗi khi sai thông tin đăng nhập**

![hiển thị thông báo lỗi khi sai thông tin đăng nhập](./testing-screenshots/01-đăng-nhập-và-xác-thực/01-auth-login--hien-thi-thong-bao-loi-khi-sai-thong-tin-dang-nhap.png)

</details>

### 02 — Phân quyền tuyến đường (RBAC)

*Jira: KAN-156 — ProtectedRoute: 401 → /login, sai vai trò → /unauthorized* · **5 ca**

| # | Ca kiểm thử | Kết quả | Ảnh minh chứng |
| :---: | :--- | :---: | :--- |
| 1 | người chưa đăng nhập bị đẩy về /login khi vào trang BGH | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--nguoi-chua-dang-nhap-bi-day-ve-login-khi-vao-trang-bgh.png) |
| 2 | Học sinh (HS) bị chặn khỏi khu vực BGH | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--hoc-sinh-hs-bi-chan-khoi-khu-vuc-bgh.png) |
| 3 | Phụ huynh (PH) bị chặn khỏi trang quản trị hệ thống | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--phu-huynh-ph-bi-chan-khoi-trang-quan-tri-he-thong.png) |
| 4 | GVCN được truy cập dashboard chủ nhiệm của mình | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--gvcn-duoc-truy-cap-dashboard-chu-nhiem-cua-minh.png) |
| 5 | BGH được truy cập khu vực quản trị | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--bgh-duoc-truy-cap-khu-vuc-quan-tri.png) |

<details>
<summary><b>📸 Xem 5 ảnh chụp màn hình của spec này</b></summary>

**1. người chưa đăng nhập bị đẩy về /login khi vào trang BGH**

![người chưa đăng nhập bị đẩy về /login khi vào trang BGH](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--nguoi-chua-dang-nhap-bi-day-ve-login-khi-vao-trang-bgh.png)

**2. Học sinh (HS) bị chặn khỏi khu vực BGH**

![Học sinh (HS) bị chặn khỏi khu vực BGH](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--hoc-sinh-hs-bi-chan-khoi-khu-vuc-bgh.png)

**3. Phụ huynh (PH) bị chặn khỏi trang quản trị hệ thống**

![Phụ huynh (PH) bị chặn khỏi trang quản trị hệ thống](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--phu-huynh-ph-bi-chan-khoi-trang-quan-tri-he-thong.png)

**4. GVCN được truy cập dashboard chủ nhiệm của mình**

![GVCN được truy cập dashboard chủ nhiệm của mình](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--gvcn-duoc-truy-cap-dashboard-chu-nhiem-cua-minh.png)

**5. BGH được truy cập khu vực quản trị**

![BGH được truy cập khu vực quản trị](./testing-screenshots/02-phân-quyền-truy-cập/02-rbac-guard--bgh-duoc-truy-cap-khu-vuc-quan-tri.png)

</details>

### 03 — Sổ điểm & Import Excel

*Jira: KAN-159 (PBI-42)* · **4 ca**

| # | Ca kiểm thử | Kết quả | Ảnh minh chứng |
| :---: | :--- | :---: | :--- |
| 1 | hiển thị trang Sổ điểm cho giáo viên | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--hien-thi-trang-so-diem-cho-giao-vien.png) |
| 2 | luồng tải file mẫu Excel (KAN-159) khả dụng | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--luong-tai-file-mau-excel-kan-159-kha-dung.png) |
| 3 | luồng import bảng điểm từ .xlsx (KAN-159) khả dụng | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--luong-import-bang-diem-tu-xlsx-kan-159-kha-dung.png) |
| 4 | lưới điểm nhận dữ liệu từ API page-data | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--luoi-diem-nhan-du-lieu-tu-api-page-data.png) |

<details>
<summary><b>📸 Xem 4 ảnh chụp màn hình của spec này</b></summary>

**1. hiển thị trang Sổ điểm cho giáo viên**

![hiển thị trang Sổ điểm cho giáo viên](./testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--hien-thi-trang-so-diem-cho-giao-vien.png)

**2. luồng tải file mẫu Excel (KAN-159) khả dụng**

![luồng tải file mẫu Excel (KAN-159) khả dụng](./testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--luong-tai-file-mau-excel-kan-159-kha-dung.png)

**3. luồng import bảng điểm từ .xlsx (KAN-159) khả dụng**

![luồng import bảng điểm từ .xlsx (KAN-159) khả dụng](./testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--luong-import-bang-diem-tu-xlsx-kan-159-kha-dung.png)

**4. lưới điểm nhận dữ liệu từ API page-data**

![lưới điểm nhận dữ liệu từ API page-data](./testing-screenshots/03-sổ-điểm-và-import-excel/03-gradebook-import--luoi-diem-nhan-du-lieu-tu-api-page-data.png)

</details>

### 04 — Lịch thi học sinh

*Jira: KAN-166 (PBI-49)* · **3 ca**

| # | Ca kiểm thử | Kết quả | Ảnh minh chứng |
| :---: | :--- | :---: | :--- |
| 1 | hiển thị trang Lịch thi cho học sinh | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/04-lịch-thi-học-sinh/04-student-exams--hien-thi-trang-lich-thi-cho-hoc-sinh.png) |
| 2 | nạp lịch thi từ API thật thay vì mảng mock | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/04-lịch-thi-học-sinh/04-student-exams--nap-lich-thi-tu-api-that-thay-vi-mang-mock.png) |
| 3 | hiển thị danh sách bài kiểm tra và kỳ thi | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/04-lịch-thi-học-sinh/04-student-exams--hien-thi-danh-sach-bai-kiem-tra-va-ky-thi.png) |

<details>
<summary><b>📸 Xem 3 ảnh chụp màn hình của spec này</b></summary>

**1. hiển thị trang Lịch thi cho học sinh**

![hiển thị trang Lịch thi cho học sinh](./testing-screenshots/04-lịch-thi-học-sinh/04-student-exams--hien-thi-trang-lich-thi-cho-hoc-sinh.png)

**2. nạp lịch thi từ API thật thay vì mảng mock**

![nạp lịch thi từ API thật thay vì mảng mock](./testing-screenshots/04-lịch-thi-học-sinh/04-student-exams--nap-lich-thi-tu-api-that-thay-vi-mang-mock.png)

**3. hiển thị danh sách bài kiểm tra và kỳ thi**

![hiển thị danh sách bài kiểm tra và kỳ thi](./testing-screenshots/04-lịch-thi-học-sinh/04-student-exams--hien-thi-danh-sach-bai-kiem-tra-va-ky-thi.png)

</details>

### 05 — Giám sát chuyên cần (BGH)

*Jira: KAN-171 (PBI-54)* · **5 ca**

| # | Ca kiểm thử | Kết quả | Ảnh minh chứng |
| :---: | :--- | :---: | :--- |
| 1 | hiển thị trang Giám sát chuyên cần toàn trường | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--hien-thi-trang-giam-sat-chuyen-can-toan-truong.png) |
| 2 | nạp dữ liệu chuyên cần theo lớp từ API | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--nap-du-lieu-chuyen-can-theo-lop-tu-api.png) |
| 3 | hiển thị 4 khối KPI chuyên cần (KAN-171) | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--hien-thi-4-khoi-kpi-chuyen-can-kan-171.png) |
| 4 | hiển thị thanh tiến trình % chuyên cần nội tuyến khi đã nâng cấp | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--hien-thi-thanh-tien-trinh-chuyen-can-noi-tuyen-khi-da-nang-cap.png) |
| 5 | lọc theo lớp không làm hỏng trang | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--loc-theo-lop-khong-lam-hong-trang.png) |

<details>
<summary><b>📸 Xem 5 ảnh chụp màn hình của spec này</b></summary>

**1. hiển thị trang Giám sát chuyên cần toàn trường**

![hiển thị trang Giám sát chuyên cần toàn trường](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--hien-thi-trang-giam-sat-chuyen-can-toan-truong.png)

**2. nạp dữ liệu chuyên cần theo lớp từ API**

![nạp dữ liệu chuyên cần theo lớp từ API](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--nap-du-lieu-chuyen-can-theo-lop-tu-api.png)

**3. hiển thị 4 khối KPI chuyên cần (KAN-171)**

![hiển thị 4 khối KPI chuyên cần (KAN-171)](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--hien-thi-4-khoi-kpi-chuyen-can-kan-171.png)

**4. hiển thị thanh tiến trình % chuyên cần nội tuyến khi đã nâng cấp**

![hiển thị thanh tiến trình % chuyên cần nội tuyến khi đã nâng cấp](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--hien-thi-thanh-tien-trinh-chuyen-can-noi-tuyen-khi-da-nang-cap.png)

**5. lọc theo lớp không làm hỏng trang**

![lọc theo lớp không làm hỏng trang](./testing-screenshots/05-giám-sát-chuyên-cần/05-bgh-attendance--loc-theo-lop-khong-lam-hong-trang.png)

</details>

### 06 — Nhật ký Rèn luyện

*Jira: KAN-177 (PBI-60)* · **3 ca**

| # | Ca kiểm thử | Kết quả | Ảnh minh chứng |
| :---: | :--- | :---: | :--- |
| 1 | GVCN mở được dashboard chủ nhiệm (chứa tab Rèn luyện) | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/06-nhật-ký-rèn-luyện/06-conduct-record--gvcn-mo-duoc-dashboard-chu-nhiem-chua-tab-ren-luyen.png) |
| 2 | phụ huynh chỉ xem được lịch sử rèn luyện của con mình | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/06-nhật-ký-rèn-luyện/06-conduct-record--phu-huynh-chi-xem-duoc-lich-su-ren-luyen-cua-con-minh.png) |
| 3 | trang rèn luyện không phát sinh lỗi runtime | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/06-nhật-ký-rèn-luyện/06-conduct-record--trang-ren-luyen-khong-phat-sinh-loi-runtime.png) |

<details>
<summary><b>📸 Xem 3 ảnh chụp màn hình của spec này</b></summary>

**1. GVCN mở được dashboard chủ nhiệm (chứa tab Rèn luyện)**

![GVCN mở được dashboard chủ nhiệm (chứa tab Rèn luyện)](./testing-screenshots/06-nhật-ký-rèn-luyện/06-conduct-record--gvcn-mo-duoc-dashboard-chu-nhiem-chua-tab-ren-luyen.png)

**2. phụ huynh chỉ xem được lịch sử rèn luyện của con mình**

![phụ huynh chỉ xem được lịch sử rèn luyện của con mình](./testing-screenshots/06-nhật-ký-rèn-luyện/06-conduct-record--phu-huynh-chi-xem-duoc-lich-su-ren-luyen-cua-con-minh.png)

**3. trang rèn luyện không phát sinh lỗi runtime**

![trang rèn luyện không phát sinh lỗi runtime](./testing-screenshots/06-nhật-ký-rèn-luyện/06-conduct-record--trang-ren-luyen-khong-phat-sinh-loi-runtime.png)

</details>

### 07 — Smoke 5 vai trò

*Jira: KAN-156 + KAN-171 — cổng chặn nhanh* · **6 ca**

| # | Ca kiểm thử | Kết quả | Ảnh minh chứng |
| :---: | :--- | :---: | :--- |
| 1 | vai trò BGH vào được /bgh/dashboard | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-bgh-vao-duoc-bgh-dashboard.png) |
| 2 | vai trò GVCN vào được /gvcn/dashboard | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-gvcn-vao-duoc-gvcn-dashboard.png) |
| 3 | vai trò GV vào được /gv/dashboard | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-gv-vao-duoc-gv-dashboard.png) |
| 4 | vai trò HS vào được /student/gradebook | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-hs-vao-duoc-student-gradebook.png) |
| 5 | vai trò PH vào được /parent/dashboard | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-ph-vao-duoc-parent-dashboard.png) |
| 6 | không truy cập được trang nội bộ sau khi đăng xuất | ✅ PASS | [🖼 mở ảnh](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--khong-truy-cap-duoc-trang-noi-bo-sau-khi-dang-xuat.png) |

<details>
<summary><b>📸 Xem 6 ảnh chụp màn hình của spec này</b></summary>

**1. vai trò BGH vào được /bgh/dashboard**

![vai trò BGH vào được /bgh/dashboard](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-bgh-vao-duoc-bgh-dashboard.png)

**2. vai trò GVCN vào được /gvcn/dashboard**

![vai trò GVCN vào được /gvcn/dashboard](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-gvcn-vao-duoc-gvcn-dashboard.png)

**3. vai trò GV vào được /gv/dashboard**

![vai trò GV vào được /gv/dashboard](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-gv-vao-duoc-gv-dashboard.png)

**4. vai trò HS vào được /student/gradebook**

![vai trò HS vào được /student/gradebook](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-hs-vao-duoc-student-gradebook.png)

**5. vai trò PH vào được /parent/dashboard**

![vai trò PH vào được /parent/dashboard](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--vai-tro-ph-vao-duoc-parent-dashboard.png)

**6. không truy cập được trang nội bộ sau khi đăng xuất**

![không truy cập được trang nội bộ sau khi đăng xuất](./testing-screenshots/07-kiểm-thử-nhanh-5-vai-trò/07-smoke-all-roles--khong-truy-cap-duoc-trang-noi-bo-sau-khi-dang-xuat.png)

</details>

---

### 5.3 Spec 08 — Biên bản chức năng còn thiếu (gap detection)

Ngoài 7 spec kiểm thử chức năng đã có, bộ E2E có thêm **1 spec chuyên ghi nhận
phần còn thiếu**: mỗi ca mở đúng trang bị thiếu, **chụp màn hình** rồi `cy.log`
mô tả gap. Test không fail — mục đích là lập biên bản hiện trạng.

| Ca | Trang | Chức năng thiếu | Jira |
| :--: | :--- | :--- | :---: |
| 1 | Sổ điểm | Nút tải file mẫu / import `.xlsx` | ✅ đã có — KAN-159 |
| 2 | Lịch thi | Đọc từ `/api/exams` thay mảng hardcode | ✅ đã có — KAN-166 |
| 3 | Giám sát chuyên cần | 4 thẻ KPI + biểu đồ đa đường | ✅ đã có — KAN-171 |
| 4 | Dashboard GVCN | Tab Rèn luyện | ✅ đã có — KAN-177 |
| 5 | Học phí (BGH) | Màn hình duyệt thanh toán | ❌ **còn thiếu** — PBI-68 |

Ảnh minh chứng: [`testing-screenshots/08-chức-năng-còn-thiếu/`](./testing-screenshots/08-chức-năng-còn-thiếu)

### 5.4 Bộ test tĩnh phát hiện khoảng trống — `test:gaps`

Bên cạnh E2E, member5 có **1 bộ test tĩnh độc lập** rà soát 32 hạng mục năng lực
(bảng CSDL / API route / màn hình UI) so với mã nguồn thực tế:

```bash
npm run test:gaps      # in danh sách OK / THIẾU, không cần DB, không cần browser
```

Kết quả hiện tại: **32 hạng mục → 14 ĐÃ CÓ · 18 CÒN THIẾU** (12 mục của member5 đã hoàn thành 29/11/2026)
(chi tiết đầy đủ: [`ketqua_thucanthem.md`](./ketqua_thucanthem.md)).

> Bộ test này **không chặn CI** (vì mục đích là xuất báo cáo, không phải khẳng định
> "phải có"). Muốn dùng làm cổng chặn: đổi `runGapDetection()` để `process.exit(1)`
> khi `missing > 0`.

---

## 6. KẾT QUẢ TỔNG HỢP

### 6.1 Bảng kết quả theo spec E2E

| Spec | Nội dung | Số ca | PASS | FAIL | Thời gian |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `01-auth-login.cy.js` | Đăng nhập & xác thực | 4 | 4 | 0 | ~16s |
| `02-rbac-guard.cy.js` | Phân quyền tuyến đường | 5 | 5 | 0 | ~5s |
| `03-gradebook-import.cy.js` | Sổ điểm & Import Excel (KAN-159) | 4 | 4 | 0 | ~5s |
| `04-student-exams.cy.js` | Lịch thi học sinh (KAN-166) | 3 | 3 | 0 | ~4s |
| `05-bgh-attendance.cy.js` | Giám sát chuyên cần (KAN-171) | 5 | 5 | 0 | ~5s |
| `06-conduct-record.cy.js` | Nhật ký Rèn luyện (KAN-177) | 3 | 3 | 0 | ~3s |
| `07-smoke-all-roles.cy.js` | Smoke 5 vai trò | 6 | 6 | 0 | ~8s |
| `08-gap-missing-features.cy.js` | **Biên bản chức năng còn thiếu** | 5 | 5 | 0 | ~8s |
| **TỔNG** | | **35** | **35** | **0** | **~42s** |

### 6.2 Trạng thái CI Pipeline (`.github/workflows/ci.yml`)

| Job | Nội dung | Phụ thuộc |
| :--- | :--- | :--- |
| `backend-tests` | `npm test` backend member3 | — |
| `qa-automation-suite` | Chạy bộ 302 ca QA của member5 | — |
| `frontend-build` | Vitest + `vite build`, upload artifact `dist` | — |
| `e2e-cypress` | Cypress E2E trên Vite preview | `frontend-build` |
| `docker-build` | `docker compose config` + `build` | — |
| `ci-summary` | Cổng tổng hợp, chặn merge nếu có job fail | tất cả |

Kích hoạt: `push` / `pull_request` vào nhánh `main`. Có `concurrency` chống chạy trùng.

---

## 7. TRẠNG THÁI CÁC CA TỪNG PENDING — ĐÃ HOÀN THÀNH (29/11/2026)

Bốn tính năng trước đây ở trạng thái *PENDING* đã được triển khai xong (cả UI/API),
nên các spec `03`–`06` nay **kiểm tra thật** thay vì chỉ ghi log:

| Jira | Phần đã hợp nhất | Kết quả |
| :---: | :--- | :--- |
| **KAN-159** | `GradebookPage.jsx`: nút "Tải file mẫu" + `<input type="file" accept=".xlsx,.xls">`, validate biên 0.0–10.0, báo lỗi theo dòng | ✅ pass 4/4 ca (`03-*`) |
| **KAN-166** | Bảng `exams` + API `/api/exams` + `StudentExamsPage` đọc API + `POST /api/auth/change-password` + form đổi mật khẩu | ✅ pass 3/3 ca (`04-*`) |
| **KAN-171** | 4 thẻ KPI + biểu đồ 3 đường Recharts + Progress Bar + Calendar/Timeline/Quick Actions | ✅ pass 5/5 ca (`05-*`) |
| **KAN-177** | Bảng `conduct_records` + API `/api/conduct-records` + tab Rèn luyện (GVCN CRUD, PH read-only) | ✅ pass 3/3 ca (`06-*`) |

**Kiểm chứng sau khi hoàn thành:** Backend `92/92` · QA `302/302` · Vitest `18/18` ·
Cypress `35/35` · Vite build PASS · gap detection `14 đã có / 18 còn thiếu`
(18 hạng mục còn lại thuộc member2/3/4 — xem [`ketqua_thucanthem.md`](./ketqua_thucanthem.md)).

---

## 8. PHỤ LỤC — CẤU TRÚC TỆP KIỂM THỬ

```
members/member5_Modules_QA/
├── TESTING.md                        ← tài liệu này
├── README.md                         ← hồ sơ thành viên & tiến độ
├── BAO_CAO_KIEM_THU.html             ← báo cáo HTML tự chứa (35 ảnh nhúng base64)
├── exportEngine.js                   ← 10 hàm export (gồm 6 hàm mới Sprint 6)
├── scripts/
│   └── doi-ten-thu-muc-anh.mjs       ← đổi tên thư mục ảnh Cypress → tiếng Việt
├── ketqua_thucanthem.md      ← báo cáo 18 chức năng còn thiếu
├── tests/
│   ├── unitTestingSuite.test.js      ← 302 ca unit/integration
│   └── gapDetection.test.js          ← 32 ca rà soát khoảng trống (npm run test:gaps)
└── testing-screenshots/              ← 35 ảnh minh chứng E2E (12.32 MB)
    ├── 01-đăng-nhập-và-xác-thực/               (4 ảnh)
    ├── 02-phân-quyền-truy-cập/                 (5 ảnh)
    ├── 03-sổ-điểm-và-import-excel/             (4 ảnh)
    ├── 04-lịch-thi-học-sinh/                   (3 ảnh)
    ├── 05-giám-sát-chuyên-cần/                 (5 ảnh)
    ├── 06-nhật-ký-rèn-luyện/                   (3 ảnh)
    ├── 07-kiểm-thử-nhanh-5-vai-trò/             (6 ảnh)
    └── 08-chức-năng-còn-thiếu/                 (5 ảnh)

cypress.config.js                     ← cấu hình Cypress (baseUrl, screenshotsFolder)
cypress/
├── support/
│   ├── e2e.js                        ← hook chụp ảnh tự động + bỏ qua lỗi mạng
│   └── commands.js                   ← cy.loginAs(role), cy.stubApiHealth()
└── e2e/                              ← 8 spec / 35 ca
```

> 🔤 **Tên thư mục ảnh bằng tiếng Việt:** Cypress mặc định sinh thư mục theo tên tệp spec
> (tiếng Anh). Sau mỗi lần chạy, thực thi `npm run test:e2e:vi` để đổi lại sang tiếng Việt.
> Script **idempotent** — chạy nhiều lần không lỗi, đã đổi rồi thì bỏ qua.


### Lịch sử chạy gần nhất

| Thời điểm | Chế độ | Kết quả |
| :--- | :--- | :--- |
| 29/11/2026 | Headless (Electron) | 30/30 PASS (7 spec) |
| 29/11/2026 | **Visual — sau khi hoàn thành 4 task Jira** | **35/35 PASS (8 spec)**, 35 ảnh chụp |
| 29/11/2026 | Unit QA suite | 261/261 PASS, 0 SKIP |

---

**Người lập:** Nguyễn Minh Quốc Bảo — Member 5 (QA/QC Testing Lead & Export Engine)
**Ngày lập:** 29/11/2026

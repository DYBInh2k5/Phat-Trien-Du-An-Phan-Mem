# BÁO CÁO CHỨC NĂNG CÒN THIẾU — HTQLLH

```
================================================================================
DỰ ÁN     : Hệ Thống Quản Lý Lớp Học & Học Vụ THPT HSU (HTQLLH)
NGÀY       : 29/11/2026 (cập nhật sau khi hoàn thành 4 task Jira)
NGƯỜI LẬP  : Nguyễn Minh Quốc Bảo (Member 5 — QA/QC Testing Lead)
PHƯƠNG PHÁP: Kiểm thử tự động phát hiện khoảng trống + E2E có ảnh chụp
KẾT QUẢ    : 32 hạng mục rà soát → 14 ĐÃ CÓ · 18 CÒN THIẾU
             (12/12 hạng mục của 4 task Jira giao member5 ĐÃ HOÀN THÀNH)
================================================================================
```

## 1. CÁCH CHẠY LẠI BỘ TEST NÀY

```bash
# a) Rà soát tĩnh — in danh sách chức năng còn thiếu (không cần DB, không cần browser)
npm run test:gaps

# b) Biên bản hiện trạng giao diện + chụp màn hình
npm run build
npm run preview --prefix members/member2_Frontend     # cửa sổ 1
npx cypress run --headed --browser chrome \
  --spec cypress/e2e/08-gap-missing-features.cy.js    # cửa sổ 2
npm run test:e2e:vi                                   # đổi tên thư mục ảnh sang tiếng Việt
```

**Tệp liên quan:**
- [`tests/gapDetection.test.js`](./tests/gapDetection.test.js) — 32 ca rà soát khoảng trống
- [`../../cypress/e2e/08-gap-missing-features.cy.js`](../../cypress/e2e/08-gap-missing-features.cy.js) — 5 ca E2E có ảnh chụp
- [`testing-screenshots/08-chức-năng-còn-thiếu/`](./testing-screenshots/08-chức-năng-còn-thiếu) — 5 ảnh minh chứng

---

## 2. TỔNG QUAN HIỆN TẠI

| Nhóm | Nội dung | Hạng mục | Đã có | Còn thiếu |
| :--- | :--- | :---: | :---: | :---: |
| **A** | 4 task Jira giao member5 (KAN-159/166/171/177) | 12 | **12** ✅ | **0** |
| **B** | API backend có sẵn nhưng UI không có đường dùng | 5 | 0 | **5** |
| **C** | Năng lực nghiệp vụ chưa có trong CSDL/API | 9 | 0 | **9** |
| **D** | Tích hợp hạ tầng Vercel (AI / Redis / Analytics / Cron) | 4 | 0 | **4** |
| **E** | Đối chứng — hạ tầng QA đã bàn giao | 2 | **2** ✅ | 0 |
| | **TỔNG** | **32** | **14** | **18** |

```
[GAP SUMMARY] Tổng: 32 | Đã có: 14 | Còn THIẾU: 18
```

---

# PHẦN I — ĐÃ HOÀN THÀNH (14 hạng mục)

## 3. NHÓM A — 4 TASK JIRA GIAO MEMBER5: ĐÃ XONG 12/12 ✅

Triển khai ngày **29/11/2026**, gồm cả phần UI/API trước đây còn nợ (member5 trước đó chỉ làm engine + test).

| # | Jira | Chức năng | Đã triển khai ở đâu | Trạng thái |
| :--: | :---: | :--- | :--- | :---: |
| G01 | KAN-159 | Import Excel + tải file mẫu trên Sổ điểm | `GradebookPage.jsx`: `downloadGradebookImportTemplate`, `readGradebookImportFile`, `validateGradebookImportAoa`, `ImportGradebookReportModal` | ✅ |
| G02 | KAN-166 | Bảng CSDL `exams` | `database/schema.sql` + `src/config/db.js` | ✅ |
| G03 | KAN-166 | API `/api/exams` (CRUD) | `ExamRepository` / `ExamService` / `ExamController` + 5 route trong `server.js` | ✅ |
| G04 | KAN-166 | Lịch thi đọc API thật (bỏ mock) | `StudentExamsPage.jsx`: `mapExamRow`, `normalizeExamList`, `deriveExamStatus`, Google Calendar + `.ics` thật | ✅ |
| G05 | KAN-166 | API đổi mật khẩu | `AuthController.changePassword` (bcrypt, tăng `token_version`) + `POST /api/auth/change-password` | ✅ |
| G06 | KAN-166 | Form đổi mật khẩu tại chỗ | `ProfilePage.jsx`: `ChangePasswordModal` + `PasswordField` | ✅ |
| G07 | KAN-171 | 4 thẻ KPI chuyên cần | `BGHAttendanceMonitorPage.jsx` — Có mặt / Vắng / Đi muộn / Tỷ lệ (%) | ✅ |
| G08 | KAN-171 | Biểu đồ đa đường (Recharts) | `BGHAttendanceMonitorPage.jsx` — 3 `Line` present/absent/late | ✅ |
| G09 | KAN-171 | Progress Bar % chuyên cần | *(đã có sẵn từ trước — `style={{width}}`)* | ✅ |
| G10 | KAN-177 | Bảng CSDL `conduct_records` | `database/schema.sql` + `src/config/db.js` | ✅ |
| G11 | KAN-177 | API `/api/conduct-records` | `ConductRecordRepository` / `ConductRecordService` / `ConductRecordController` + 4 route | ✅ |
| G12 | KAN-177 | Tab Rèn luyện | `GVCNDashboardPage.jsx` (CRUD + strip tổng hợp) · `ParentPortalPage.jsx` (read-only) | ✅ |

**Bảo mật đã xử lý trong 4 task này:**
- HS chỉ xem lịch thi / rèn luyện của **chính mình**; PH chỉ xem của **con đã liên kết** (403 nếu không thuộc);
- GVCN giới hạn theo lớp chủ nhiệm (sentinel `'__NO_CLASS__'` → 403);
- `recorded_by` lấy từ **JWT**, không tin body;
- `POST/PUT/DELETE /api/exams` chỉ BGH/GVCN/GV; `DELETE /api/exams/:id` chỉ BGH.

## 4. NHÓM E — HẠ TẦNG QA ĐÃ BÀN GIAO ✅

| # | Jira | Hạng mục | Vị trí |
| :--: | :---: | :--- | :--- |
| G31 | KAN-156 | Đường ống CI/CD GitHub Actions | `.github/workflows/ci.yml` (6 job) |
| G32 | KAN-156 | Bộ E2E Cypress | `cypress/` — 8 spec / 35 ca |

### Kiểm chứng sau khi hoàn thành

| Hạng mục | Trước | Sau |
| :--- | :---: | :---: |
| Gap detection (`npm run test:gaps`) | 3 OK / 29 thiếu | **14 OK / 18 thiếu** |
| Backend test (`npm test`) | 92/92 | **92/92 PASS** |
| QA suite member5 (`npm run test:qa`) | 261/261 | **261/261 PASS** |
| Frontend Vitest | 13/13 | **13/13 PASS** |
| E2E Cypress (8 spec) | 35/35 | **35/35 PASS** |
| Vite build | PASS | **PASS** (13,62 s) |

---

# PHẦN II — CÒN THIẾU 18 HẠNG MỤC (thuộc member2/3/4)

## 5. NHÓM B — API CÓ SẴN NHƯNG UI KHÔNG DÙNG (5/5 thiếu)

> ⚠️ Loại thiếu nguy hiểm nhất: backend làm xong, dữ liệu sẵn sàng, nhưng người dùng
> **không có đường nào bấm tới** → coi như chức năng không tồn tại.

| # | PBI | Chức năng bị "mồ côi" | API backend đã có | Hệ quả |
| :--: | :---: | :--- | :--- | :--- |
| **G13** | PBI-68 | **BGH duyệt / từ chối thanh toán học phí** | `GET /tuition/payments/pending`<br>`POST /tuition/payments/:id/approve`<br>`POST /tuition/payments/:id/reject` | 🔴 PH chuyển khoản xong **không ai duyệt được** trên giao diện → học phí kẹt |
| **G14** | PBI-46 | Bảng **`grade_review_requests`** (phúc khảo điểm) | *(chưa có bảng)* | 🔴 Đơn phúc khảo không lưu bền vững |
| **G15** | PBI-46 | **Màn hình xem/duyệt phúc khảo** | `GET /gradebook/review-requests` | 🔴 HS gửi đơn nhưng **không ai xử lý** |
| **G16** | PBI-52 | **Gửi phiếu điểm qua email** | `POST /gradebook/send-report-email` | 🟠 Có engine email, UI không có nút gửi |
| **G17** | PBI-48 | **Tính lại GPA** cho học sinh | `POST /students/:id/calculate-gpa` | 🟠 Không tính lại được khi sửa điểm |

## 6. NHÓM C — NĂNG LỰC NGHIỆP VỤ CHƯA CÓ TRONG CSDL/API (9/9 thiếu)

| # | PBI | Chức năng thiếu | Ghi chú nghiệp vụ |
| :--: | :---: | :--- | :--- |
| G18 | PBI-36 | **Xoá mềm (`deleted_at`)** bảo tồn học bạ | Hiện xoá là mất vĩnh viễn; sai quy chế lưu trữ học bạ |
| G19 | PBI-62 | **Bảng `academic_terms`** (năm học/học kỳ động) | Học kỳ/năm học đang hardcode, mỗi năm phải sửa code |
| G20 | PBI-56 | **`teaching_assignments`** (phân công giảng dạy) | Không có CSDL phân công → không chặn được trùng tiết theo phân công |
| G21 | PBI-53 | **Trung tâm cảnh báo** (Acknowledge/Dismiss) | Không có nơi ghi nhận cảnh báo hệ thống |
| G22 | PBI-65 | **Trigger bất biến cho `audit_logs`** | Nhật ký kiểm toán **có thể bị UPDATE/DELETE** bằng SQL → mất giá trị pháp lý |
| G23 | PBI-57 | **API `/api/parent-students`** | Không quản lý được 1 phụ huynh – nhiều con qua UI/API |
| G24 | PBI-58 | **Chuyển lớp / Lên lớp hàng loạt** | Cuối năm học phải thao tác tay từng học sinh |
| G25 | PBI-43 | **CRUD Khoản thu học phí** trên UI BGH | Chỉ xem được, không tạo/sửa/xoá khoản thu |
| G26 | PBI-44 | **CRUD Lớp học & Môn học** trên UI | `SystemSettingsPage` chỉ **đọc** danh sách, không thêm/sửa/xoá |

## 7. NHÓM D — TÍCH HỢP HẠ TẦNG CHƯA CÓ (4/4 thiếu)

| # | PBI | Thiếu | Ảnh hưởng |
| :--: | :---: | :--- | :--- |
| G27 | PBI-70 | Vercel **Speed Insights / Web Analytics** | Không đo được Core Web Vitals thực tế |
| G28 | PBI-73 | **Trợ lý AI** (Vercel AI SDK / Gemini) | Chưa có tư vấn quy chế TT22 tự động |
| G29 | PBI-74 | **Cache Redis (Upstash)** | Bảng điểm truy vấn thẳng DB; rate limit chỉ ở mức bộ nhớ |
| G30 | PBI-71 | **Cron job** cảnh báo chuyên cần | Không có cảnh báo tự động hằng ngày |

---

## 8. ẢNH MINH CHỨNG HIỆN TRẠNG (5 ảnh, chụp sau khi hoàn thành)

Chụp tự động bởi `08-gap-missing-features.cy.js` — 4 ảnh đầu xác nhận **đã có chức năng**,
ảnh cuối ghi nhận **còn thiếu**:

| Trang | Nội dung ảnh | Kết quả |
| :--- | :--- | :--- |
| Sổ điểm (GVCN) | Nút "Tải file mẫu" + Import Excel | ✅ đã có — [🖼 xem](./testing-screenshots/08-chức-năng-còn-thiếu/08-gap-missing-features--kan-159-so-diem-chua-co-tai-file-mau-import-excel.png) |
| Lịch thi (HS) | Nạp từ `/api/exams` thay mock | ✅ đã có — [🖼 xem](./testing-screenshots/08-chức-năng-còn-thiếu/08-gap-missing-features--kan-166-lich-thi-van-dung-mang-exams-hardcode-chua-goi-api-exams.png) |
| Giám sát chuyên cần (BGH) | 4 KPI + biểu đồ đa đường | ✅ đã có — [🖼 xem](./testing-screenshots/08-chức-năng-còn-thiếu/08-gap-missing-features--kan-171-giam-sat-chuyen-can-thieu-4-kpi-va-bieu-do-da-duong.png) |
| Dashboard GVCN | Tab Rèn luyện | ✅ đã có — [🖼 xem](./testing-screenshots/08-chức-năng-còn-thiếu/08-gap-missing-features--kan-177-dashboard-gvcn-chua-co-tab-ren-luyen-khen-thuong-vi-pham.png) |
| Học phí (BGH) | Duyệt thanh toán | ❌ **còn thiếu** — [🖼 xem](./testing-screenshots/08-chức-năng-còn-thiếu/08-gap-missing-features--pbi-68-trang-hoc-phi-bgh-chua-co-man-hinh-duyet-thanh-toan.png) |

> Tên tệp ảnh giữ nguyên theo tên ca test ban đầu (chụp trước khi hoàn thành) để không
> phá vỡ liên kết; **nội dung ảnh đã được chụp lại** ở lần chạy sau khi hoàn thành.

---

## 9. ĐỐI CHIẾU VỚI JIRA / PRODUCT BACKLOG

- `docs/jira_import_product_backlog.csv`: **32 PBI `To Do`** / 53 `Done` (1 dòng lỗi định dạng).
- **4 task giao member5** (KAN-159/166/171/177) đã hoàn thành code — Jira vẫn để `To Do`
  vì **chưa ai cập nhật trạng thái** (máy không có `git`, chưa đồng bộ Jira/ClickUp/Trello).
- 18 hạng mục còn thiếu tương ứng các PBI: 68, 46, 52, 48, 36, 62, 56, 53, 65, 57, 58, 43, 44, 70, 73, 74, 71.

---

## 10. THỨ TỰ ƯU TIÊN CHO 18 HẠNG MỤC CÒN LẠI

| Ưu tiên | Hạng mục | Lý do |
| :--: | :--- | :--- |
| **P0** | G13 (duyệt thanh toán), G14–G15 (phúc khảo), G22 (trigger `audit_logs`) | Ảnh hưởng trực tiếp tài chính & tính pháp lý |
| **P1** | G16–G17 (email/GPA), G25–G26 (CRUD UI) | Thiếu UI cho API sẵn có, chi phí thấp |
| **P2** | G18–G21, G23–G24 | Nợ kỹ thuật dài hạn |
| **P3** | G27–G30 | Tích hợp dịch vụ ngoài, không bắt buộc nghiệm thu |

---

## 11. PHÂN CÔNG MEMBER CHO 18 HẠNG MỤC CÒN LẠI

Căn cứ: cột `Assignee` trong `docs/jira_import_product_backlog.csv` + vị trí mã nguồn (`members/memberN_*/`).

| # | Chức năng thiếu | PBI | Giao trên Jira | Code thuộc | **Kết luận** |
| :--: | :--- | :---: | :--- | :--: | :--- |
| G13 | UI duyệt thanh toán học phí | 68 | Võ Hoàng Sơn | member2 | **member2** ✅ khớp |
| G14 | Bảng `grade_review_requests` | 46 | Huỳnh Trung Tính | member3 | **member3** ✅ khớp |
| G15 | Màn hình duyệt phúc khảo | 46 | Huỳnh Trung Tính | member2 | ⚠️ Jira member3 · Code member2 → cần chốt |
| G16 | UI gửi phiếu điểm email | 52 | Huỳnh Trung Tính | member2 | ⚠️ Jira member3 · Code member2 → cần chốt |
| G17 | UI tính lại GPA | 48 | Võ Duy Bình | member2 | ⚠️ Jira member1 · Code member2 → cần chốt |
| G18 | Xoá mềm `deleted_at` | 36 | Võ Duy Bình | member3 | ⚠️ Jira member1 · Code member3 → cần chốt |
| G19 | Bảng `academic_terms` | 62 | Huỳnh Trung Tính | member3 | **member3** ✅ khớp |
| G20 | `teaching_assignments` | 56 | Trần Quang Vinh | member3 | ⚠️ Jira member4 · Code member3 → cần chốt |
| G21 | System Alerts | 53 | Trần Quang Vinh | member4 | **member4** ✅ khớp |
| G22 | Trigger `audit_logs` | 65 | Trần Quang Vinh | member3 | ⚠️ Jira member4 · Code member3 → cần chốt |
| G23 | API `/api/parent-students` | 57 | Huỳnh Trung Tính | member3 | **member3** ✅ khớp |
| G24 | Chuyển lớp / Lên lớp | 58 | Võ Duy Bình | member3 | ⚠️ Jira member1 · Code member3 → cần chốt |
| G25 | CRUD Khoản thu (UI) | 43 | Huỳnh Trung Tính | member2 | ⚠️ Jira member3 · Code member2 → cần chốt |
| G26 | CRUD Lớp/Môn (UI) | 44 | Võ Duy Bình | member2 | ⚠️ Jira member1 · Code member2 → cần chốt |
| G27 | Vercel Speed Insights | 70 | Võ Duy Bình | **không biết** | member1 *(Jira)* — **nơi sửa code: không biết** |
| G28 | Trợ lý AI (AI SDK/Gemini) | 73 | Võ Duy Bình | **không biết** | member1 *(Jira)* — **không biết** |
| G29 | Redis cache (Upstash) | 74 | Võ Duy Bình | **không biết** | member1 *(Jira)* — **không biết** |
| G30 | Cron cảnh báo chuyên cần | 71 | Võ Duy Bình | **không biết** | member1 *(Jira)* — **không biết** |

### Tổng hợp theo member (18 hạng mục còn lại)

| Member | Vai trò | Số hạng mục thuộc code |
| :--- | :--- | :--: |
| member2 | Dev Frontend | **6** (G13, G15, G16, G17, G25, G26) |
| member3 | Dev Backend/DBA | **7** (G14, G18, G19, G20, G22, G23, G24) |
| member4 | Core Logic & Security | **1** (G21) |
| Không biết | — | **4** (G27–G30) |

> **member5 không còn hạng mục nào** — cả 12 hạng mục nhóm A đã hoàn thành.
> **member1** không có hạng mục code nào; chỉ đứng tên Jira cho các PBI hạ tầng/nghiệp vụ.

---

## 12. LỊCH SỬ KIỂM TRA

| Thời điểm | Gap detection | Ghi chú |
| :--- | :---: | :--- |
| 29/11/2026 — trước triển khai | 3 OK / 29 thiếu | 12 hạng mục của member5 còn nợ |
| 29/11/2026 — sau triển khai | **14 OK / 18 thiếu** | 12 hạng mục KAN-159/166/171/177 hoàn thành; 18 còn lại thuộc member2/3/4 |

---

**Người lập:** Nguyễn Minh Quốc Bảo — Member 5 (QA/QC Testing Lead)
**Ngày lập:** 29/11/2026 · **Trạng thái:** chỉ kiểm thử, không sửa mã nguồn sản phẩm ngoài 4 task Jira được giao

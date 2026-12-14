# BrainStorm Tuần 14: Đóng Gói Bản Phát Hành Release v1.0 & Cẩm Nang Hướng Dẫn Sử Dụng (User Manual)

Dự án: **Hệ thống Quản lý Trường học (HTQLLH / EduManage Pro)**  
Môn học: **Phát triển dự án phần mềm (SW320DV01)** - Đại học Hoa Sen (HSU)  
Trưởng nhóm & PM: **Võ Duy Bình (DYBInh2k5)**  

---

## CHƯƠNG I. MỤC TIÊU VÀ PHẠM VI TUẦN 14

### 1. Mục tiêu
Chuẩn bị đầy đủ bộ hồ sơ bàn giao sản phẩm phần mềm phiên bản chính thức (Production Release v1.0.0). Xây dựng tài liệu hướng dẫn sử dụng (User Manual) chi tiết từng bước có hình ảnh minh họa cho cả 5 nhóm đối tượng, giúp người dùng không có kiến thức kỹ thuật vẫn có thể sử dụng thành thạo phần mềm.

### 2. Các thành phần trong bộ phát hành Release v1.0
1. **Mã nguồn đã đóng gói (Source Code Artifacts)**: Gắn thẻ phát hành `tag: v1.0.0` trên GitHub repository.
2. **Tập lệnh Khởi tạo CSDL tự động**: Tệp `database/schema.sql` hoàn chỉnh kèm dữ liệu mẫu niên khóa 2026-2027.
3. **Cẩm nang Người dùng (User Manual)**:
   - Sổ tay dành cho Ban Giám hiệu: Quản trị niên khóa, phê duyệt sổ điểm, thanh tra nhật ký kiểm toán.
   - Sổ tay dành cho Giáo viên: Hướng dẫn nhập điểm, tính điểm tự động, xuất file Excel và điểm danh.
   - Sổ tay dành cho Học sinh & Phụ huynh: Hướng dẫn xem điểm, nộp đơn xin nghỉ học và thanh toán học phí.
4. **Tài liệu Kỹ thuật Quản trị viên (Admin & Deployment Manual)**: Nằm tại `docs/DEPLOYMENT_GUIDE.md` và `docs/API_SPECIFICATION.md`.

---

## CHƯƠNG II. DANH MỤC TÍNH NĂNG HOÀN THIỆN TRONG RELEASE V1.0

- [x] **Xác thực Đa vai trò**: Đăng nhập bằng ID, cấp phát JWT Bearer Token, hỗ trợ chuyển vai trò nhanh (Role Switcher).
- [x] **Phân hệ BGH**: Dashboard thống kê tỷ lệ chuyên cần, quản lý hồ sơ học sinh, khóa/mở khóa sổ điểm, giám sát Audit Log.
- [x] **Phân hệ Giáo viên**: Sổ điểm điện tử môn học, điểm danh chuyên cần, đánh giá học lực theo Thông tư của Bộ GD&ĐT.
- [x] **Phân hệ Học sinh**: Tra cứu bảng điểm cá nhân, GPA thang điểm 10 và 4.0, xem thời khóa biểu và lịch thi.
- [x] **Phân hệ Phụ huynh**: Sổ liên lạc trực tuyến, nộp đơn xin nghỉ học, thanh toán học phí điện tử.
- [x] **Export Engine**: Xuất sổ điểm ra Excel (.xlsx), xuất phiếu báo điểm cá nhân ra PDF (.pdf), xuất dữ liệu thô (.csv).
- [x] **Audit Logging**: Lưu vết mọi thao tác sửa đổi điểm số đảm bảo tính không thể phủ nhận (Non-Repudiation).

---

## CHƯƠNG III. KẾT LUẬN VÀ PHÂN CÔNG THỰC HIỆN

- **Võ Duy Bình (Member 1 - PM & BA)**: Biên soạn cẩm nang hướng dẫn sử dụng và kiểm tra tính toàn vẹn của gói phát hành.
- **Võ Hoàng Sơn (Member 2 - Dev Frontend)**: Tối ưu hóa giao diện người dùng, đảm bảo thông báo trợ giúp (Tooltips), phím tắt và khả năng thích ứng màn hình.
- **Huỳnh Trung Tính (Member 3 - Dev Backend)**: Đóng gói tài liệu API, cấu hình Docker Compose sản xuất và chuẩn bị dữ liệu mẫu seeder.
- **Trần Quang Vinh (Member 4 - Logic Security)**: Rà soát tổng thể an ninh hệ thống, chính sách CORS và kiểm tra bảo vệ khóa bí mật JWT.
- **Nguyễn Minh Quốc Bảo (Member 5 - Tester)**: Đóng gói bộ tài liệu nghiệm thu UAT, gắn thẻ Release v1.0.0 trên GitHub và tổng hợp báo cáo kiểm thử.
- **Trạng thái tuần 14**: Bộ phát hành Release v1.0 đã hoàn tất và sẵn sàng cho buổi bảo vệ đồ án.

---

## CHƯƠNG IV. BỔ SUNG NGÀY 14/12/2026 — HỒI QUY KAN-199 / PBI-81

### 1. Bối cảnh
Backend vừa siết phân quyền một loạt endpoint quản trị và bổ sung API tổng kết điểm
Cả năm theo Thông tư 22. Nếu không có kiểm thử hồi quy, các bản vá này rất dễ bị gỡ
mất khi refactor mà không ai phát hiện.

### 2. Phạm vi đã khóa hồi quy

| Endpoint | Quyền yêu cầu | Ghi chú |
| :--- | :--- | :--- |
| `POST /api/schedules` | `requireBGH` | Thêm tiết vào thời khóa biểu |
| `DELETE /api/schedules` | `requireBGH` | Xóa tiết khỏi thời khóa biểu |
| `POST /api/reports/bgh/approve` | `requireBGH` | Ký duyệt sổ điểm một lớp |
| `POST /api/reports/bgh/lock-all` | `requireBGH` | Khóa sổ toàn trường |
| `POST /api/reports/bgh/approve-unlock` | `requireBGH` | Duyệt yêu cầu mở khóa |
| `POST /api/gradebook/lock` | `BGH` / `GVCN` | GV bộ môn / HS / PH bị chặn |
| `GET /api/cron/daily-alerts` | `CRON_SECRET` hoặc JWT BGH | `verifyCronOrBGH` |
| `GET /api/gradebooks/annual-summary` | JWT hợp lệ | Tổng kết Cả năm TT22 |

Công thức đã khóa bằng kiểm thử: `ĐTBmcn = (ĐTBmhk1 + 2 × ĐTBmhk2) / 3`, làm tròn
1 chữ số thập phân; xếp loại học tập theo Điều 9 TT22 (Tốt / Khá / Đạt / Chưa đạt)
có xét cả môn đánh giá bằng nhận xét Đ/CĐ.

### 3. Kết quả thực thi

| Bộ kiểm thử | Kết quả |
| :--- | :--- |
| `npm run test:qa` (Unit/Integration) | **302 / 302 PASS** · 0 FAIL · 0 SKIP |
| `npm run test:playwright` (E2E) | **32 / 32 PASS** |
| `npm run test:gaps` (phát hiện khoảng trống) | 42 mục — **31 OK / 11 thiếu** |
| `npm run build` (frontend) | PASS |

Bộ QA tăng từ 261 → **302 ca**; Playwright từ 23 → **32 ca** (thêm spec `08-rbac-hardened.spec.js`).

### 4. Khoảng trống ghi nhận (chưa xử lý — thuộc member2/3/4)
- **G40**: API `/api/gradebooks/annual-summary` đã có nhưng **chưa màn hình nào hiển thị**
  điểm Cả năm cho Học sinh / Phụ huynh (trang Sổ điểm hiện chỉ có học kỳ HK1/HK2).
- 11 hạng mục còn lại nằm trong `members/member5_Modules_QA/ketqua_thucanthem.md`.

### 5. Người thực hiện
Nguyễn Minh Quốc Bảo (Member 5 — QA/QC Testing Lead). Nhánh:
`feat/KAN-199-rbac-regression-tests`, Pull Request #92 vào `main`.


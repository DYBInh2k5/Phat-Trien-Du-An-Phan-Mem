# BrainStorm Tuần 13: Báo Cáo Thẩm Định Kỹ Thuật & Nghiệm Thu Người Dùng UAT Toàn Diện (Acceptance Verification)

Dự án: **Hệ thống Quản lý Trường học (HTQLLH / EduManage Pro)**  
Môn học: **Phát triển dự án phần mềm (SW320DV01)** - Đại học Hoa Sen (HSU)  
Trưởng nhóm & PM: **Võ Duy Bình (DYBInh2k5)**  

---

## CHƯƠNG I. MỤC TIÊU VÀ PHẠM VI TUẦN 13

### 1. Mục tiêu
Thực hiện thẩm định chất lượng toàn diện (Final User Acceptance Testing - UAT) trên phiên bản tích hợp đầy đủ của hệ thống. Kiểm chứng sự ăn khớp giữa 43 Use Cases đã cam kết trong tài liệu SRS (`USE_CASES.md`) với trải nghiệm thực tế của 5 nhóm người dùng: Ban Giám hiệu, Giáo viên Chủ nhiệm, Giáo viên Bộ môn, Học sinh và Phụ huynh.

### 2. Các nhóm kịch bản nghiệm thu chính
1. **Quy trình Quản lý Học vụ BGH**: Lập thời khóa biểu, duyệt danh sách giáo viên, đóng băng khóa sổ điểm học kỳ.
2. **Quy trình Chuyên cần & Điểm danh**: GVCN điểm danh trên lớp, hệ thống tự động đẩy cảnh báo về tài khoản phụ huynh nếu học sinh vắng không phép.
3. **Quy trình Sổ điểm & Học lực**: GVBM nhập điểm thi, tự động tính TBM có trọng số, xếp loại học lực theo ngưỡng chuẩn và trích xuất bảng điểm Excel.
4. **Quy trình Dịch vụ Phụ huynh & Học sinh**: Phụ huynh nộp đơn xin nghỉ học trực tuyến, GVCN phê duyệt; tra cứu học phí và thanh toán trực tuyến.

---

## CHƯƠNG II. BẢNG TỔNG HỢP KẾT QUẢ NGHIỆM THU UAT

| Nhóm Chức Năng | Số Ca Kiểm Thử | Số Ca Đạt (Pass) | Tỷ Lệ Đạt (%) | Đánh Giá Nghiệm Thu |
| :--- | :---: | :---: | :---: | :---: |
| **Xác thực & Phân quyền (Auth & RBAC)** | 8 | 8 | 100% | Đạt chuẩn an toàn không trạng thái |
| **Quản lý Hồ sơ & Lớp học** | 10 | 10 | 100% | Dữ liệu đồng bộ và tải nhanh |
| **Sổ điểm & Đánh giá Học lực** | 12 | 12 | 100% | Tính điểm chính xác 100% theo quy chế |
| **Điểm danh & Chuyên cần** | 8 | 8 | 100% | Cảnh báo tự động gửi tức thì |
| **Trích xuất Báo cáo (Export Engine)**| 5 | 5 | 100% | File Excel & PDF hiển thị chuẩn A4 |
| **TỔNG CỘNG** | **43** | **43** | **100%** | **NGHIỆM THU XUẤT SẮC** |

---

## CHƯƠNG III. KẾT LUẬN VÀ PHÂN CÔNG THỰC HIỆN

- **Võ Duy Bình (Member 1 - PM & BA)**: Chủ trì điều phối các buổi nghiệm thu UAT chéo giữa các thành viên, rà soát ma trận RTM và 43 Use Cases.
- **Võ Hoàng Sơn (Member 2 - Dev Frontend)**: Thẩm định nghiệm thu UAT cho 5 nhóm giao diện người dùng (BGH, GVCN, GVBM, Học sinh, Phụ huynh).
- **Huỳnh Trung Tính (Member 3 - Dev Backend)**: Thẩm định tải API và độ trễ phản hồi CSDL PostgreSQL trong các kịch bản nghiệm thu thực tế.
- **Trần Quang Vinh (Member 4 - Logic Security)**: Nghiệm thu an ninh xác thực JWT, cơ chế bảo vệ phân quyền RBAC và ghi nhật ký kiểm toán.
- **Nguyễn Minh Quốc Bảo (Member 5 - Tester)**: Trưởng nhóm QA kiểm thử nghiệm thu người dùng (UAT Lead), tổng hợp biên bản nghiệm thu 43/43 ca kiểm thử đạt PASS 100%.
- **Trạng thái tuần 13**: Toàn bộ 43 Use Cases đã được nghiệm thu với kết quả PASS 100%, sẵn sàng đóng gói bản phát hành chính thức.

## Đối chiếu local ngày 13/12/2026

- **Dashboard và giao diện học kỳ.** BGH, GVCN và GVBM dùng chung khối thống kê, thông báo và hoạt động. BGH có thêm biểu đồ học phí. Quản lý học kỳ hiển thị bảng trạng thái và dùng hộp thoại chung cho thêm hoặc sửa.
- **Phân trang.** Thông báo sổ liên lạc và danh sách tài khoản hiển thị tối đa 20 mục mỗi trang. Nhật ký kiểm toán lọc và phân trang 20 bản ghi tại máy chủ dựa trên bảng hiện có.
- **CSDL local.** Phiên này đã tạo bảng `public.academic_terms` và chỉ mục duy nhất có điều kiện `uq_academic_terms_current` từ lược đồ chuẩn khi bảng còn thiếu. Đối chiếu lại xác nhận 6 kỳ mẫu và đúng một kỳ hiện hành, HK1 2026–2027. Tập lệnh đã được chỉnh để nạp kỳ mẫu còn thiếu mà vẫn giữ lựa chọn kỳ đã kích hoạt. [Lược đồ PostgreSQL](../database/schema.sql)
- **Lịch và chuyên cần.** Lần kiểm tra ban đầu ghi nhận 25/25 tiết mẫu của 10A1 trong tuần 16–22/11 bị trùng phòng hoặc giáo viên. Lần đối chiếu sau đếm được 30 hàng lịch cho tuần này. Hai lần truy vấn diễn ra ở các thời điểm khác nhau và phần kiểm tra xung đột không ghi vào bảng lịch. Trigger thông báo vắng không phép và đoạn chuẩn hóa lịch mẫu có trong lược đồ. Đối chiếu lần này xác nhận PostgreSQL local chưa có trigger.
- **Kiểm thử.** Frontend build thành công và 19/19 kiểm thử đạt. Đã kiểm tra ba dashboard qua Chrome với dữ liệu local. Lint bị chặn vì workspace thiếu `eslint` và frontend chưa có cấu hình type-check.

## Kết quả rà soát Jira và chuẩn bị Pull Request

Đã đối chiếu mã nguồn và đọc lại trạng thái Jira của 17 task do Huỳnh Trung Tính phụ trách ngày 13/12/2026. [Board Jira KAN](https://reputyze-team-vx3aseym.atlassian.net/jira/software/projects/KAN/boards/2)

| Kết quả Jira | Số task | Mã task |
| --- | ---: | --- |
| To Do → In Review | 9 | KAN-169, KAN-174, KAN-180, KAN-215, KAN-218, KAN-221, KAN-228, KAN-229, KAN-231 |
| Giữ In Review | 5 | KAN-151, KAN-202, KAN-206, KAN-207, KAN-210 |
| To Do → In Progress | 3 | KAN-163, KAN-179, KAN-226 |

KAN-163 còn khác tiêu chí về quyền duyệt phúc khảo của giáo viên. KAN-179 còn thiếu đồng bộ kỳ được chọn ở trang Xếp thời khóa biểu BGH. KAN-226 còn dữ liệu lịch mẫu trộn hai quy ước ngày trên PostgreSQL local. Riêng KAN-180 đã có trigger trong lược đồ chuẩn và đang chờ áp dụng trigger trên CSDL local đang sử dụng.

- [x] `npm test` tại thư mục gốc đạt 529 ca, bỏ qua 4 ca và có 0 lỗi. Frontend build thành công và 19/19 ca kiểm thử đạt.
- [x] Đã rà soát chú thích tiếng Việt theo `AGENTS.md`.
- [x] DDL tập trung tại `database/schema.sql`. Đã xác minh bootstrap và nâng cấp trên PostgreSQL thử nghiệm.
- [ ] Xác minh đã xoay mật khẩu Neon và cập nhật cấu hình ở các môi trường sử dụng. Chuỗi kết nối cũ đã được gỡ khỏi script seed và hai ví dụ trong tài liệu hiện tại.
- [ ] Xác nhận CI Summary Gate đạt 6/6. Commit `83e523d` đạt 4/6 job. Docker build thất bại và Summary Gate báo lỗi. Bản sửa ảnh backend Node 22 và điều kiện CI hiện ở local. [Lần chạy CI trên GitHub](https://github.com/TrTinh34/Phat-Trien-Du-An-Phan-Mem/actions/runs/49072684496)

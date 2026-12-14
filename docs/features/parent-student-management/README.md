# Quản lý phụ huynh và liên kết học sinh

## Hiện trạng ngày 12/12/2026

Trạng thái triển khai **PARTIALLY_IMPLEMENTED**, bàn giao **IN_REVIEW**, chờ PO kiểm thử. Backend Express hiện hành truy vấn schema PostgreSQL `public`. Bảng `parent_students` là nguồn xác minh liên kết. Trước thay đổi, một số đường xử lý suy ra mã con từ username và cổng PH chỉ hiển thị một học sinh. Hai trường `students.parent_name` và `parent_phone` tiếp tục phục vụ liên hệ thủ công. Tài khoản PH dùng email trong bảng users.

## Phạm vi và kiểm chứng

| Quy tắc | Vị trí triển khai | Bằng chứng hoặc giới hạn |
|---|---|---|
| BR-01, 02, 03, 07, 08 | ParentManagementRepository, unique index, transaction khóa hàng học sinh | Test PostgreSQL tạo hai phụ huynh và hai học sinh, thay người liên hệ chính, hủy mềm rồi khôi phục cùng ID. Chưa đo tranh chấp đồng thời |
| BR-04, 05, 17, 18, 19 | Trigger kiểm tra role, ParentManagementController và resolveGvcnClass | Đã chạy luồng BGH. Cần UAT GVCN trong và ngoài lớp |
| BR-06, 10, 11, 12, 13 | ParentStudentRepository, parentScope, authMiddleware và truy vấn người nhận email | Chrome và API kiểm chứng thu hồi quyền bảng điểm với JWT đang hoạt động. Cần kiểm tra từng module còn lại |
| BR-09, 16 | ParentManagementRepository.transaction, audit_logs, StudentController | Audit cùng transaction. Cần đối chiếu toàn bộ loại sự kiện và tạo học sinh qua UI |
| BR-14, 15, 20 | Khóa theo mã HS, tạo HS tùy chọn liên kết, hai cờ quyền độc lập | Cần UAT chuyển lớp, chuyển năm, tách quyền xem và liên hệ chính |

## API và giao diện

| Vai trò | Endpoint dưới /api | Nghiệp vụ |
|---|---|---|
| BGH | GET, POST /parents | Danh sách phân trang, tìm lọc và tạo PH cùng các liên kết tùy chọn |
| BGH | GET /parents/statistics | Tổng, đã liên kết, chưa liên kết và đã khóa |
| BGH | GET, PATCH /parents/:id và PATCH /parents/:id/status | Chi tiết, chỉnh sửa, khóa hoặc mở khóa |
| BGH | GET, POST /parents/:id/students | Lịch sử liên kết và thêm nhiều học sinh |
| BGH | PATCH, DELETE /parents/:id/students/:code và POST cùng đường dẫn thêm /restore | Thay quan hệ, quyền xem, liên hệ chính, hủy và khôi phục |
| BGH | POST /parents/import/preview và /confirm | Kiểm tra từng dòng và xác nhận theo lô trong transaction |
| BGH, GVCN | GET /students/:code/parents | GVCN chỉ đọc trong lớp chủ nhiệm |
| PH | GET /parents/me/students | Học sinh còn hiệu lực và được cấp quyền xem |

BGH mở **Quản lý phụ huynh** tại `/parents`. Màn hình hồ sơ học sinh dẫn tới các quan hệ của học sinh đó. Form tạo học sinh hỗ trợ bỏ qua, chọn phụ huynh hiện có hoặc tạo mới. PH chọn học sinh ở `/parent/dashboard`. Lựa chọn được ghi vào URL, được xác minh lại sau khi tải trang. Import Excel đọc workbook trên trình duyệt và gửi các dòng đến API kiểm tra lại khi xác nhận.

## Cơ sở dữ liệu, triển khai và khôi phục

DDL chính nằm trong `database/schema.sql`, phần “Quản lý phụ huynh trên public”. Khối này thêm is_primary_contact, can_view_records, created_by, updated_by, updated_at, deleted_at và deleted_by, các FK người thao tác, index liên kết hoạt động và unique index cho người liên hệ chính. Trigger kiểm tra role khi insert hoặc đổi parent_user_id. Unique theo cặp PH–HS tiếp tục hỗ trợ khôi phục hàng cũ. Backend đồng bộ DDL tại src/config/db.js.

Trước UAT, sao lưu DB thử và xác nhận tên database, host, search_path. Trong một transaction với search_path public, áp dụng riêng khối DDL trên từ ALTER TABLE đến hết CREATE TRIGGER. Đối chiếu số hàng và khóa cặp trước/sau. Kiểm tra pg_indexes và pg_trigger, rà các hàng cũ trỏ đến user đã đổi role. Trên PostgreSQL thử cổng 55439, hai lượt áp dụng liên tiếp trong một transaction đã COMMIT thành công. Nếu DDL lỗi trước commit, dùng ROLLBACK. Sau commit, khôi phục snapshot trên một DB thử riêng để so sánh trước khi quyết định phục hồi dữ liệu. Việc quay lại backend cũ cần đánh giá lại quyền vì phiên bản cũ có thể bỏ qua deleted_at và can_view_records.

## Kết quả kiểm thử

| Kiểm tra | Kết quả thực tế |
|---|---|
| Node, toàn bộ src/tests/*.test.js với PSM_TEST_DB=1 | 138 test, 137 đạt, 1 bỏ qua, 0 lỗi |
| Frontend npm test | 18/18 đạt |
| Frontend npm run build | Thành công, 701 module |
| Chrome BGH | Đăng nhập qua API thật, mở /parents, nhận HTTP 200, mở form tạo PH |
| Chrome PH, parent-portal.e2e.mjs | Hai con, đổi con, F5, API bảng điểm trả 200 trước khi hủy và 403 sau khi hủy trong cùng phiên, chọn lại con còn quyền |
| npm run lint | Bị chặn do môi trường thiếu executable eslint |
| Type checking | Frontend và backend dùng JavaScript, package chưa khai báo script typecheck |

Test bổ sung gồm `src/tests/parent-management.test.js` và `src/tests/parent-portal.e2e.mjs`. Từ gốc repo, chạy Node với đường dẫn đầy đủ tới file E2E sau khi cấu hình cụm PostgreSQL thử dùng một lần trên 127.0.0.1 cổng 55439, DB_NAME, DB_USER, PSM_TEST_DB=1 và CHROME_PATH. E2E tự mở backend và Vite, tạo dữ liệu tổng hợp và đóng server. Chỉ sử dụng DB thử đã có schema.

## Hướng dẫn PO kiểm thử

1. Khởi chạy `npm run dev` trong backend và frontend, trỏ VITE_API_BASE_URL tới backend thử (mặc định http://localhost:8081/api). Mở http://localhost:5173 và đăng nhập BGH.
2. Trong **Quản lý phụ huynh**, tạo PH thứ nhất bằng mật khẩu riêng và liên kết hai học sinh thử khác lớp. Tìm lại theo tên, lớp, trạng thái, kiểm tra cả hai mã trong chi tiết.
3. Tạo PH thứ hai cho học sinh đầu. Đặt làm liên hệ chính, xác nhận thay thế. Mở hồ sơ học sinh, kiểm tra cả hai PH và chỉ một liên hệ chính.
4. Trong **Hồ sơ học sinh**, lần lượt thử tạo HS với phụ huynh sẵn có, với PH mới, và chưa liên kết. Kiểm tra hồ sơ sau khi tải lại. GVCN chỉ được đọc phụ huynh trong lớp mình.
5. Dùng cửa sổ riêng đăng nhập PH, đổi con và đối chiếu điểm, học phí, chuyên cần, sổ liên lạc với dữ liệu khác nhau của hai con. Đổi mã trên URL sang học sinh thứ ba. Trang phải chặn truy cập.
6. BGH hủy liên kết của con đang xem. PH dùng lại phiên cũ, tải lại và kiểm tra kết quả. Khôi phục rồi thử riêng từng thao tác tắt quyền xem, khóa tài khoản và mở khóa.
7. Tải mẫu Excel, thử một lô hợp lệ và một lô có mã HS sai. Kiểm tra số dòng, lỗi từng dòng, dữ liệu sau xác nhận và rollback. Thử sửa quan hệ giữa preview và confirm.
8. Đối chiếu **Nhật ký kiểm toán** theo người thao tác, sự kiện và ID. Kiểm tra lại chức năng học phí, điểm danh, sổ liên lạc và nhắc học phí trên dữ liệu tổng hợp.

## Giới hạn và trạng thái Git

Chưa có bằng chứng đầy đủ cho toàn bộ ma trận DB, PH, SEC, UI và IMP của yêu cầu. Cần bổ sung kiểm thử thiết bị di động, tablet, bàn phím, import Excel trên trình duyệt, GVCN, các ID thanh toán và tin nhắn, người nhận email sau thu hồi và cập nhật liên hệ chính đồng thời. Việc chuyển quyền trên phân hệ thời khóa biểu tiếp tục theo chính sách hiện hành. Kiểm thử browser hiện tập trung ở trang danh sách BGH và dashboard PH. UI thông báo theo tài khoản hoặc vai trò chưa chứng minh được khả năng tách theo từng con.

Baseline sạch trên main tại 4ae834b. Các thay đổi nằm trong working tree, gồm schema, server, auth middleware, các kho dữ liệu, dịch vụ liên quan, điều hướng React, trang PH, hồ sơ HS, hai file test và tài liệu này. Chưa stage, commit, push hay cập nhật ticket bên ngoài. PO quyết định nghiệm thu sau UAT.

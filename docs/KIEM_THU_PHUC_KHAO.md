# Nghiệm thu chức năng phúc khảo điểm

| Vai trò | Thao tác trên giao diện | Kết quả chờ đợi |
| --- | --- | --- |
| BGH | Sổ điểm điện tử → Duyệt phúc khảo → Mở đợt phúc khảo. Chọn môn từ danh mục, kỳ, năm và ngày giờ 24h. | Chỉ đợt đang mở nhận đơn. BGH có thể đóng nhận đơn và tiếp tục xử lý đơn đã nhận. |
| Học sinh | Bảng điểm → Phúc khảo → chọn đợt và đầu điểm → nhập lý do, có thể thêm điểm mong muốn. | Đơn xuất hiện trong Đơn phúc khảo của tôi. Không gửi được đơn trùng hoặc đơn ngoài thời hạn. |
| BGH | Chọn người chấm ban đầu, người chấm lại và liên kết HTTPS của bài thi đã ẩn danh. | Hai người phải khác nhau. Chỉ người được giao được truy cập bài từ danh sách phúc khảo chuyên biệt. |
| Giáo viên được giao | Nhập điểm 0–10 và nhận xét, rồi gửi kết quả chấm lại. | Đơn chờ BGH duyệt. Điểm chính thức chưa đổi. |
| BGH | Duyệt và công bố. Với đơn không đủ điều kiện, thử Từ chối tiếp nhận và ghi lý do. | Nếu điểm đổi, sổ điểm và điểm trung bình cập nhật. Cả kết quả, thông báo và audit được ghi trong cùng giao dịch. |
| Học sinh | Mở lại bảng điểm và Đơn phúc khảo của tôi. | Thấy kết quả, phản hồi và điểm đã công bố. Tài khoản học sinh khác không thấy đơn này. |

Đơn mới vào thẳng **Chờ tiếp nhận**. Đơn cũ ở bước chờ thu phí được chuyển sang **Chờ tiếp nhận** khi cập nhật schema; dữ liệu giao dịch lịch sử được giữ trong CSDL đã có.

## Kiểm tra tự động

- Backend có bài kiểm tra HTTP trong src/tests/grade-review-workflow.test.js. Đặt GRADE_REVIEW_TEST_URL thành http://127.0.0.1:58081/api và cung cấp GRADE_REVIEW_TEST_PASSWORD. Bài kiểm tra được bỏ qua khi thiếu cấu hình này.
- Chạy giao diện với Vite tại http://127.0.0.1:55173 và VITE_API_BASE_URL=http://127.0.0.1:58081/api. Từ gốc repo chạy node members/member5_Modules_QA/scripts/kiem-tra-phuc-khao.mjs. Có thể cấu hình GRADE_REVIEW_CHROME trỏ về Chrome cài sẵn và GRADE_REVIEW_SCREENSHOT để lưu màn hình kết quả.
- Dùng PostgreSQL thử nghiệm riêng. Tạo review-admin (BGH), review-student và review-second (HS), review-first, review-grader, review-other (GV) với cùng mật khẩu thử nghiệm. Hai hồ sơ HS có họ tên trùng tên đăng nhập để khớp dữ liệu thử. Tạo môn Toan Test, HK1 năm 2024-2025, có điểm miệng, giữa kỳ và cuối kỳ. Dòng điểm của review-student ở trạng thái LOCKED. Dùng bộ dữ liệu mới khi chạy lại từ đầu.

## Điều kiện vận hành

- Node chạy local bổ sung lược đồ khi khởi động. Với serverless, áp dụng phần DDL phúc khảo của database/schema.sql trên CSDL đích trước khi sử dụng API mới.
- BGH chịu trách nhiệm chuẩn bị tài liệu ẩn danh và giới hạn quyền truy cập tại nơi lưu tài liệu.
- Đơn cũ còn trong lịch sử. Đơn thiếu khóa liên kết tới đợt và đầu điểm cần được đối soát trước khi chuyển sang quy trình mới.

Khi chạy Vite bằng npm run dev, .env trỏ đến backend local cổng 8081. npm run build dùng .env.production, nơi giữ cấu hình Vercel. Để build thử với backend local, chạy npm run build -- --mode development. Khi khởi động lại backend trên CSDL đang sử dụng, có thể đặt SEED_DEMO_DATA=false để chỉ nâng cấp lược đồ.

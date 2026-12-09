# HƯỚNG DẪN DEMO CHUYÊN ĐỀ LOGGING & AUDIT TRAIL
## Hệ thống Nhật ký Kiểm toán (Audit Log) & Structured Logging
### Hệ thống: HTQLLH / EduManage Pro — Đại học Hoa Sen (SW320DV01)

```
================================================================================
Vị trí tệp : Report_Slide/DEMO_LOGGING_GUIDE.md
Mục đích   : Kịch bản demo & chấm code phần Logging / Audit Trail cho hệ thống
Thời điểm  : 08/12/2026 — Học kỳ 2631
GitHub     : https://github.com/DYBInh2k5/Phat-Trien-Du-An-Phan-Mem
================================================================================
```

---

## PHẦN 1: TỔNG QUAN KIẾN TRÚC LOGGING TRONG HỆ THỐNG

Hệ thống HTQLLH triển khai **2 lớp Logging song song** phục vụ cả vận hành kỹ thuật lẫn thanh tra/giải trình học vụ:

1. **Lớp 1 — Audit Trail (Nhật ký Kiểm toán Nghiệp vụ — Append-Only):**
   * **Backend Utility:** `members/member3_Backend_DB/school-management-nodejs/src/utils/AuditLogger.js`
   * **Clean Architecture:** `AuditLogController.js` → `AuditLogService.js` → `AuditLogger.js` → bảng `audit_logs` (PostgreSQL Neon).
   * **API Route:** `GET /api/audit-logs` trong `server.js` (dòng `454`), bảo vệ bởi `authenticateToken, requireBGH` (chỉ Ban Giám Hiệu được xem).
   * **Frontend UI:** `members/member2_Frontend/src/pages/bgh/AuditLogsPage.jsx` (lọc theo hành động, người dùng, thực thể, khoảng ngày và xuất Excel bằng `exportToExcel`).
   * **Thông tin ghi vết:** `timestamp` (ISO 8601), `action` (`UPDATE_GRADE`, `LOCK_GRADEBOOK`, `DELETE_STUDENT`, `IMPORT_STUDENTS`,...), `username`, `role`, `entity`, `entity_id`, `previous_value`, `new_value`, `ip_address`.

2. **Lớp 2 — Structured & HTTP Request Logging (Log kỹ thuật):**
   * **Backend Chính (`server.js` dòng `307`):** Log mọi HTTP request đi vào API theo định dạng `[HTTP API] ${req.method} ${req.url}` kèm cảnh báo fallback DB (`[DB WARN]`) khi offline.
   * **Module Security & Core Logic (`members/member4_Logic_Security`):** Sử dụng **`pino` (`^10.4.0`) + `pino-http` (`^11.0.0`)** kết hợp formatter chuẩn NestJS (`createLogger` và `createNestFormatter` trong `src/common/logging/`), định dạng `[HTQLLH] <pid> - <time> LOG/WARN [HTTP/Audit] ... +ms`.

---

## PHẦN 2: CHUẨN BỊ TRƯỚC KHI DEMO

1. Chạy toàn bộ hệ thống từ thư mục gốc `PT_DA_PM`:
   ```powershell
   npm run dev
   ```
   * **Frontend:** `http://localhost:5173`
   * **Backend:** `http://localhost:8081/api/health`
2. Mở sẵn 2 cửa sổ:
   * **Trình duyệt:** đăng nhập nhanh bằng tài khoản **Ban Giám Hiệu (BGH)**.
   * **Terminal Backend:** để cô thấy dòng `[HTTP API] ...` và `[AUDIT LOG] ...` in trực tiếp theo thời gian thực khi thao tác.

---

## PHẦN 3: KỊCH BẢN DEMO TỪNG BƯỚC (2 PHÚT)

### Bước 1: Demo giao diện Nhật ký Kiểm toán (`AuditLogsPage.jsx`)
1. Ở menu trái của **BGH**, bấm vào mục **Nhật ký Kiểm toán** (`/bgh/audit-logs`).
2. Giới thiệu các chức năng trên màn hình:
   * Bảng hiển thị lịch sử hành động gắn màu badge theo mức độ rủi ro (`UPDATE_GRADE`, `LOCK_GRADEBOOK`, `DELETE_STUDENT`, `IMPORT_STUDENTS`, ...).
   * Bộ lọc đa điều kiện: **Hành động**, **Người thực hiện**, **Khoảng ngày**.
   * Nút **Xuất Excel** gọi `exportToExcel` từ `utils/exportEngine.js` để xuất biên bản kiểm toán `.xlsx`.

### Bước 2: Demo ghi log thời gian thực (Real-time Audit Trail)
1. Chuyển qua **Sổ điểm điện tử** (hoặc **Hồ sơ Học sinh**), thực hiện 1 thao tác chỉnh sửa dữ liệu (ví dụ sửa điểm hoặc cập nhật hạnh kiểm) rồi bấm **Lưu**.
2. Chỉ ngay vào **Terminal Backend**:
   * Dòng `[HTTP API] PUT /api/...` hiện lên.
   * Dòng `[AUDIT LOG] [2026-...] Người dùng "..." (BGH) thực hiện "..." trên ...` in ra kèm timestamp ISO 8601 và ghi bất đồng bộ xuống bảng `audit_logs` trên Neon PostgreSQL.
3. Quay lại trang **Nhật ký Kiểm toán** và tải lại → bản ghi vừa thao tác xuất hiện ngay ở đầu danh sách.

### Bước 3: Demo phân quyền RBAC trên API Audit Log
> *"Dạ thưa cô, nhật ký kiểm toán chứa dữ liệu nhạy cảm nên trong `server.js` dòng `454`, endpoint `GET /api/audit-logs` gắn middleware `authenticateToken, requireBGH`. Nếu tài khoản GVBM hoặc Học sinh cố gọi trực tiếp sẽ bị chặn với `403 Forbidden`."*

### Bước 4: Demo Structured Logging (`pino` + `createNestFormatter`) bằng Unit Test
Chạy lệnh kiểm thử module Logging trong `members/member4_Logic_Security`:
```powershell
node --test members/member4_Logic_Security/tests/unit/logging.test.js
```
* Chỉ cho cô thấy test kiểm tra định dạng `[HTQLLH]`, `[HTTP] GET /a 200 - 7ms`, `[Audit] LOGIN actor=1 users#5` và tính toán độ trễ `+ms` giữa các dòng log.

---

## PHẦN 4: CÂU HỎI VẶN THƯỜNG GẶP & TRẢ LỜI NHANH

1. **"Vì sao `AuditLogger.log` lưu cả `previous_value` và `new_value`?"**
   → Để phục vụ **Accountability & Non-repudiation (trách nhiệm giải trình)**: khi có khiếu nại sửa điểm hoặc xóa nhầm học sinh, BGH đối soát được chính xác *ai sửa, lúc mấy giờ, từ IP nào, và giá trị trước/sau khi sửa là gì*.
2. **"Nếu Database bị mất kết nối tạm thời thì `AuditLogger` có làm sập API nghiệp vụ không?"**
   → Không. `AuditLogger.log` lưu đồng thời vào bộ nhớ phiên (`auditLogs`) và ghi bất đồng bộ qua `querySafe(...)`, nên không làm crash luồng chính của người dùng.
3. **"Người dùng hoặc Admin có xóa/sửa được log cũ trên giao diện không?"**
   → Không. Giao diện `AuditLogsPage.jsx` và `GET /api/audit-logs` chỉ hỗ trợ **đọc, lọc và xuất Excel (Read-Only / Append-Only)**, không có API `PUT/DELETE /api/audit-logs`.

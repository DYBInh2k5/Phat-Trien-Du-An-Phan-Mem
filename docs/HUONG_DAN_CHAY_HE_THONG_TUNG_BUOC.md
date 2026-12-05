# HƯỚNG DẪN CHẠY TOÀN BỘ HỆ THỐNG TỪNG BƯỚC MỘT (STEP-BY-STEP RUNBOOK)

> **Dự án**: Hệ thống Quản lý Lớp học & Học vụ THPT (**HTQLLH / EduManage Pro**)  
> **Cập nhật**: `05/12/2026` — Áp dụng cho phiên bản mới nhất trên nhánh `main` (đã tích hợp Clean Architecture DI, SePay QR, Soft Delete/Optimistic Locking, CRUD Lớp/Môn & Xuất Excel Chuyên cần).

---

## BƯỚC 1: Chuẩn bị môi trường & Cập nhật mã nguồn mới nhất

1. Kiểm tra đã cài **Node.js (>= 20 / 22 LTS)** và **Git**:
   ```powershell
   node -v
   npm -v
   git --version
   ```
2. Mở terminal tại thư mục gốc dự án (`D:\HSU\2631Semester 1(2026-2027)\PT_DA_PM`) và kéo code mới nhất từ GitHub:
   ```powershell
   git checkout main
   git pull origin main
   ```

---

## BƯỚC 2: Cài đặt thư viện (Dependencies) cho từng phân hệ

Bạn có thể chạy **1 lệnh gộp** từ thư mục gốc:
```powershell
npm install
npm run install:all
```

Hoặc cài **từng cái một** nếu muốn kiểm tra riêng từng phần:
```powershell
# 1. Root workspace (Playwright, concurrently, xlsx-js-style)
npm install

# 2. Backend Node.js + Express + PostgreSQL
cd members/member3_Backend_DB/school-management-nodejs
npm install
cd ../../..

# 3. Frontend React 18 + Vite + Tailwind CSS v3 + Vitest
cd members/member2_Frontend
npm install
cd ../..

# 4. Module Logic & Security (TT22 + RBAC)
cd members/member4_Logic_Security
npm install
cd ../..
```

---

## BƯỚC 3: Kiểm tra Cấu hình `.env` & Cơ sở dữ liệu (Neon hoặc Docker)

### Cách A: Dùng Neon PostgreSQL Cloud (Đang cấu hình sẵn trong `.env` Backend)
Kiểm tra tệp `members/member3_Backend_DB/school-management-nodejs/.env` đã có các biến:
- `PORT=8081`
- `DATABASE_URL=postgresql://...` (kết nối Neon `neondb?sslmode=require`)
- `JWT_SECRET=...`
- `FRONTEND_URL=http://localhost:5173` (khi chạy local) hoặc `https://htqllh-frontend.vercel.app`
- *(Tùy chọn SePay QR thật)*: `SEPAY_BANK_CODE=MBBank`, `SEPAY_ACCOUNT_NO=...`, `SEPAY_ACCOUNT_NAME=...`, `PAYMENT_WEBHOOK_SECRET=...`
- *(Email Gmail SMTP)*: `GMAIL_USER=...`, `GMAIL_APP_PASSWORD=...`

### Cách B: Dùng Docker PostgreSQL Local (Nếu muốn chạy offline hoàn toàn)
```powershell
docker compose up -d postgres-db
# Nạp schema duy nhất (gồm cả public + PBI-36 deleted_at/version + v2_enterprise)
psql -U postgres -h localhost -p 5434 -d school_management -f database/schema.sql
```
*(Nếu không mở DB, Backend tự động dùng **In-Memory Fallback** để bạn vẫn test được bình thường.)*

---

## BƯỚC 4: Chạy Backend API trước để kiểm tra kết nối

Mở **Terminal 1** tại thư mục gốc:
```powershell
cd members/member3_Backend_DB/school-management-nodejs
npm run dev
```
- Kiểm tra Backend đã lên ở cổng `8081` bằng cách mở trình duyệt hoặc chạy:
  ```powershell
  curl http://localhost:8081/api/health
  ```
- Kết quả mong đợi: trả về JSON `{ "status": "OK", ... }`.

---

## BƯỚC 5: Chạy Frontend React SPA

Mở **Terminal 2** tại thư mục gốc:
```powershell
cd members/member2_Frontend
npm run dev
```
- Mở trình duyệt truy cập: **`http://localhost:5173`**

> **Mẹo chạy nhanh cả 2 cùng lúc**: Sau khi đã quen, ở thư mục gốc bạn chỉ cần chạy **`npm run dev`** là khởi động song song cả **FRONTEND (`5173`)** và **BACKEND (`8081`)**.

---

## BƯỚC 6: Chạy lần lượt từng bộ Kiểm thử Tự động (Verify 100%)

Mở một terminal tại thư mục gốc và chạy từng lệnh theo thứ tự:

1. **Kiểm thử Backend Unit Tests (100 ca — DI, TT22, SePay QR, Soft Delete & Optimistic Locking)**:
   ```powershell
   npm run test:backend
   ```
2. **Kiểm thử Logic & Security (Thông tư 22 + RBAC)**:
   ```powershell
   npm run test:security
   ```
3. **Kiểm thử QA Automation Suite Member 5 (261 ca)**:
   ```powershell
   npm run test:qa
   ```
4. **Kiểm tra Build Production & Unit Test Frontend (Vite build + 13 ca Vitest)**:
   ```powershell
   cd members/member2_Frontend
   npm run build
   npx vitest run
   cd ../..
   ```
5. **Kiểm tra Khoảng trống Chức năng (Gap Detection)**:
   ```powershell
   npm run test:gaps
   ```
6. **Chạy Kiểm thử E2E Trình duyệt thật bằng Playwright (23 ca trên Chrome)**:
   *(Lưu ý: đảm bảo Backend `8081` & Frontend `5173` đang chạy hoặc để Playwright tự khởi động theo `playwright.config.js`)*
   ```powershell
   npm run test:playwright
   ```
   Xem báo cáo HTML chi tiết sau khi chạy:
   ```powershell
   npm run test:playwright:report
   ```

---

## BƯỚC 7: Kiểm tra nhanh các Tính năng Mới trên Trình duyệt (`http://localhost:5173`)

1. **Đăng nhập 1-Click 5 vai trò** trên trang Login (`BGH`, `GVCN`, `GVBM`, `HS`, `PH`).
2. **Thanh toán Học phí SePay QR (`PBI-76`)**:
   - Đăng nhập **Phụ huynh (`PH`)** → vào tab **Học phí** → bấm **Thanh toán**.
   - Modal mặc định hiển thị **SePay QR (Ngân hàng)** (`https://qr.sepay.vn/img?...`); có thể chuyển sang tab **QR Demo (Sandbox 0đ)** để test gạch nợ tức thì.
3. **CRUD Lớp học / Môn học & Xuất Excel Chuyên cần (`PBI-44`)**:
   - Đăng nhập **BGH** → vào **Cài đặt Hệ thống** → chọn tab **Lớp học & Môn học** → thử **Thêm / Sửa / Xóa** lớp hoặc môn.
   - Vào **Giám sát Chuyên cần** (BGH) hoặc **Điểm danh** (GVCN/GV) → bấm nút xanh **Xuất Excel Chuyên cần / Xuất Excel** để tải file `.xlsx`.
4. **Soft Delete & Optimistic Locking (`PBI-36`)**:
   - Xóa học sinh sẽ gán `deleted_at` và chuyển `INACTIVE` (giữ nguyên điểm/học bạ trong Neon DB).
   - Cập nhật học sinh/điểm gửi kèm `version` cũ sẽ bị Backend chặn với mã **HTTP `409 Conflict` (`OPTIMISTIC_LOCK_CONFLICT`)**.

---

## BƯỚC 8: Đóng gói Docker Compose (Nếu chạy dạng Container)

```powershell
# Dựng và chạy cả 3 container: PostgreSQL + Backend + Nginx Frontend
docker compose up -d --build

# Xem trạng thái container
docker compose ps

# Tắt khi không dùng nữa
docker compose down
```

---

## BƯỚC 9: Quy trình đẩy code lên GitHub & Bitbucket (Khi có chỉnh sửa)

Vì nhánh `main` đang bật **Branch Protection** (bắt buộc qua Pull Request + **CI Summary Gate 6/6 xanh**):

```powershell
# 1. Tạo nhánh riêng cho thay đổi của bạn
git checkout -b feat/ten-tinh-nang

# 2. Commit & đẩy nhánh lên GitHub + Bitbucket
git add .
git commit -m "feat: mô tả ngắn gọn thay đổi"
git push -u origin feat/ten-tinh-nang

# 3. Lên GitHub mở Pull Request vào main, đợi CI xanh rồi Merge
# 4. Kéo main mới về máy & đồng bộ sang Bitbucket
git checkout main
git pull origin main
git push bitbucket main
```

# 5. Luồng nghiệp vụ

> Mục tiêu chương: hiểu "chuyện gì xảy ra ngoài đời" ứng với từng nhóm API: một năm học được dựng lên thế nào, sổ
> điểm đi qua những trạng thái nào, đơn xin nghỉ được duyệt ra sao.

## 5.1. Bức tranh tổng

```mermaid
flowchart LR
    A["Admin / BGH<br/>dựng năm học"] --> B["Xếp lớp,<br/>phân công GV"]
    B --> C["GV nhập điểm,<br/>điểm danh"]
    C --> D["BGH duyệt sổ điểm"]
    D --> E["HS / PH xem điểm,<br/>nhận thông báo"]
    C --> F["HS / PH gửi đơn nghỉ"]
    F --> G["GVCN / BGH duyệt đơn"]
    G --> E
    C --> H["Cảnh báo<br/>(vắng nhiều, học yếu)"]
    H --> I["Dashboard BGH / GVCN"]
```

## 5.2. Vòng đời năm học

```mermaid
stateDiagram-v2
    [*] --> PLANNING: POST /school-years
    PLANNING --> ACTIVE: POST /school-years/{id}/activate<br/>(cần ít nhất 1 học kỳ)
    ACTIVE --> CLOSED: POST /school-years/{id}/close<br/>hoặc khi năm khác được activate
    CLOSED --> [*]
    note right of ACTIVE
        Luôn chỉ có MỘT năm ACTIVE
        (unique index trong DB)
    end note
    note right of CLOSED
        Dữ liệu lịch sử: không
        sửa học kỳ, lớp nữa
    end note
```

Kích hoạt năm mới là **một transaction**: năm đang `ACTIVE` chuyển `CLOSED`, năm mới chuyển `ACTIVE`, ghi audit. Hai admin
bấm cùng lúc thì unique index chặn người thứ hai.

### Dựng một năm học mới (thứ tự gọi API)

```mermaid
sequenceDiagram
    autonumber
    actor AD as Admin / BGH
    participant API
    AD->>API: POST /school-years { code: "2026-2027", startDate, endDate }
    AD->>API: POST /semesters (HK1), POST /semesters (HK2)
    AD->>API: POST /classes { name: "10A1", gradeLevel: 10, schoolYearId }
    AD->>API: PUT /classes/{id}/homeroom { teacherId } — GVCN
    AD->>API: POST /classes/{id}/enrollments — xếp học sinh vào lớp
    AD->>API: POST /teaching-assignments { teacherId, classId, subjectId, semesterId }
    AD->>API: POST /school-years/{id}/activate
    Note over AD,API: Từ đây "lớp hiện tại" của học sinh tính theo năm mới
```

(Tên đường dẫn chính xác của từng bước xem ở [chương 6](06-danh-sach-api.md#catalog).)

## 5.3. Sổ điểm theo Thông tư 22

Một **sổ điểm** = một môn × một lớp × một học kỳ. GV chỉ tạo/nhập được sổ đúng **phân công** của mình.

```mermaid
stateDiagram-v2
    [*] --> DRAFT: POST /gradebooks
    DRAFT --> SUBMITTED: submit<br/>(GV được phân công)
    SUBMITTED --> APPROVED: approve<br/>(ADMIN, BGH)
    SUBMITTED --> DRAFT: reject + lý do >= 10 ký tự<br/>(ADMIN, BGH) → cảnh báo cho GV
    APPROVED --> LOCKED: lock<br/>(ADMIN, BGH, GVCN lớp)
    LOCKED --> APPROVED: unlock + lý do >= 10 ký tự<br/>(ADMIN, BGH) → báo GV
```

| Trạng thái  | Sửa điểm (`PUT /gradebooks/{id}/scores`)                                                          | HS/PH thấy điểm? |
| ----------- | ------------------------------------------------------------------------------------------------- | ---------------- |
| `DRAFT`     | Được                                                                                              | Không            |
| `SUBMITTED` | **Không** (409) — đang chờ duyệt                                                                  | Không            |
| `APPROVED`  | Được, nhưng **bắt buộc `reason` >= 20 ký tự**, trigger tự ghi audit `GRADE_UPDATE_AFTER_APPROVAL` | **Có**           |
| `LOCKED`    | **Không** (409)                                                                                   | **Có**           |

Chuyển trạng thái dùng khóa dòng (`SELECT ... FOR UPDATE`) và điều kiện `WHERE status = <trạng thái cũ>`: hai người
bấm "duyệt" cùng lúc thì chỉ một người thành công, người kia nhận 409.

### Công thức điểm

| Đại lượng                  | Công thức                                                                          | Ở đâu                                                             |
| -------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| ĐTB môn học kỳ (ĐTBmhk)    | (ΣTX + 2·GK + 3·CK) / (số bài TX + 5), làm tròn 1 chữ số                           | `academic/domain/average.js` + view `v_subject_semester_averages` |
| ĐTB môn cả năm (ĐTBmcn)    | (HK1 + 2·HK2) / 3                                                                  | view `v_subject_year_averages`                                    |
| Môn đánh giá bằng nhận xét | `DAT` / `CHUA_DAT` thay cho điểm số                                                | `subjects.evaluation_mode = 'COMMENT'`                            |
| Kết quả học tập            | `TOT` / `KHA` / `DAT` / `CHUA_DAT` theo ngưỡng TT22; thiếu môn nào → chưa xếp loại | `academic/domain/ranking.js`                                      |

TX = thường xuyên, GK = giữa kỳ, CK = cuối kỳ. Phần `academic/domain` là **hàm thuần** (không DB, không HTTP), nên test
rất dễ: đưa số vào, so số ra.

### Quy tắc công bố điểm

HS/PH chỉ thấy điểm của sổ đã `APPROVED` hoặc `LOCKED`. Trong `GET /students/{id}/grades`, môn chưa duyệt vẫn hiện
(`published: false`) nhưng không có điểm, và học lực chỉ xếp khi **mọi** môn đã công bố. ADMIN/BGH và GVCN lớp đó thấy cả điểm
nháp của mọi môn; GV bộ môn chỉ thấy điểm nháp của **môn mình dạy**, môn khác thấy như HS/PH.

## 5.4. Điểm danh và đơn xin nghỉ

```mermaid
stateDiagram-v2
    [*] --> PENDING: HS / PH gửi đơn<br/>POST /leave-requests
    PENDING --> APPROVED: GVCN / BGH duyệt
    PENDING --> REJECTED: GVCN / BGH từ chối<br/>(bắt buộc ghi chú)
    PENDING --> CANCELLED: Người gửi tự hủy
    APPROVED --> [*]
    REJECTED --> [*]
    CANCELLED --> [*]
```

```mermaid
sequenceDiagram
    autonumber
    actor PH as Phụ huynh
    participant API
    actor GVCN
    actor HS as HS + PH
    PH->>API: POST /leave-requests { studentId, fromDate, toDate, reason }
    API-->>GVCN: thông báo LEAVE_SUBMITTED
    GVCN->>API: POST /leave-requests/{id}/review { decision: APPROVED }
    API-->>HS: thông báo LEAVE_REVIEWED
    GVCN->>API: POST /attendance (điểm danh buổi đó: ABSENT_EXCUSED, leaveRequestId)
    Note over GVCN,API: Nếu vắng không phép (ABSENT_UNEXCUSED)<br/>HS + PH nhận ATTENDANCE_ABSENT (mỗi buổi 1 lần)
```

Điểm danh theo **buổi** (`SANG` / `CHIEU`), 4 trạng thái: `PRESENT`, `ABSENT_EXCUSED`, `ABSENT_UNEXCUSED`, `LATE`. Ghi lại
cùng buổi là cập nhật (upsert), không tạo trùng.

Từ số buổi vắng / đi muộn, API **gợi ý** mức rèn luyện (`GET /students/{id}/conduct-suggestion`); quyết định chính thức vẫn là của
GVCN:

| Gợi ý    | Vắng không phép tối đa | Đi muộn tối đa |
| -------- | ---------------------- | -------------- |
| Tốt      | 2                      | 3              |
| Khá      | 5                      | 8              |
| Đạt      | 10                     | 15             |
| Chưa đạt | hơn mức trên           | hơn mức trên   |

## 5.5. Cảnh báo (alerts)

Cảnh báo dành cho **cán bộ** (ADMIN, BGH, GV): học sinh vắng nhiều, học yếu, sổ điểm bị trả... Một cảnh báo gửi tới
nhiều người; mỗi người có trạng thái riêng:

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> ACKNOWLEDGED: acknowledge (đã tiếp nhận)
    OPEN --> DISMISSED: dismiss (bỏ qua)
    ACKNOWLEDGED --> DISMISSED: dismiss
    DISMISSED --> [*]
```

Trigger DB chặn đi ngược (ví dụ `DISMISSED → OPEN`). ADMIN/BGH tạo cảnh báo thủ công qua `POST /alerts`, gửi theo danh
sách người hoặc theo role (chỉ người dùng đang ACTIVE mới nhận).

## 5.6. Thông báo (notifications)

Khác cảnh báo: thông báo dành cho **mọi vai trò**, là hộp tin trong app (kiểu chuông thông báo) và được đẩy realtime.

| Sự kiện                                                                                         | Ai nhận                          |
| ----------------------------------------------------------------------------------------------- | -------------------------------- |
| Đơn nghỉ mới                                                                                    | GVCN của học sinh                |
| Đơn được duyệt / từ chối                                                                        | HS + PH                          |
| Vắng không phép                                                                                 | HS + PH                          |
| Sổ điểm được duyệt                                                                              | HS + PH cả lớp (không kèm điểm)  |
| GV nộp sổ                                                                                       | ADMIN + BGH (gộp 1 tin mỗi ngày) |
| Mở khóa sổ                                                                                      | GV được phân công                |
| Sự kiện bảo mật (đặt lại mật khẩu, khóa tạm, liên kết Google, phát hiện dùng lại refresh token) | Chủ tài khoản                    |

Nội dung tin **không chứa điểm hay lý do nghỉ** (vì đi qua dịch vụ ngoài là Pusher); client bấm vào `link` để xem chi
tiết qua API có phân quyền. Cơ chế gửi ở [chương 7](07-dich-vu-ngoai.md#73-pusher-channels-thông-báo-realtime).

## 5.7. Tài khoản

| Cách có tài khoản | API                                                                 | Ghi chú                                            |
| ----------------- | ------------------------------------------------------------------- | -------------------------------------------------- |
| Admin cấp         | `POST /users`                                                       | Kèm hồ sơ GV/BGH, HS hoặc PH                       |
| HS tự đăng ký     | `POST /auth/register { role: "HS", studentCode, dateOfBirth, ... }` | Mã HS + ngày sinh phải khớp hồ sơ nhà trường       |
| PH tự đăng ký     | `POST /auth/register { role: "PH", studentCode, phone, ... }`       | SĐT phải khớp SĐT phụ huynh nhà trường đã lưu      |
| Gmail bất kỳ      | `POST /auth/google`                                                 | Tạo tài khoản HS **chưa gắn hồ sơ**; admin gắn sau |

Xác minh thất bại luôn trả cùng một câu "Không xác minh được thông tin học sinh" (không nói sai mã hay sai ngày sinh)
để không bị dò dữ liệu.

## 5.8. Upload ảnh / tệp

File đi **thẳng** từ client lên Cloudinary, không qua server của mình (đỡ băng thông, không lo file lớn):

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant A as API
    participant CL as Cloudinary
    C->>A: POST /uploads/signature { kind: "avatar" }
    A-->>C: { uploadUrl, fields (có chữ ký, public_id ngẫu nhiên) }
    C->>CL: POST uploadUrl (multipart: fields + file)
    CL-->>C: { secure_url }
    C->>A: PATCH /users/me { avatarUrl: secure_url }
    A->>A: Kiểm URL đúng cloud + đúng thư mục "avatar" (sai → 422)
```

| kind               | Ai lấy chữ ký | Định dạng                        |
| ------------------ | ------------- | -------------------------------- |
| `student-photo`    | ADMIN, BGH    | jpg, png, webp (tự thu ≤ 1024px) |
| `avatar`           | mọi người     | jpg, png, webp (≤ 512px)         |
| `leave-attachment` | HS, PH        | jpg, png, webp, pdf              |

## 5.9. Nhật ký rèn luyện

Mỗi dòng `conduct_records` là một sự việc: khen thưởng (`KHEN_THUONG`), vi phạm (`VI_PHAM`) hoặc nhận xét (`NHAN_XET`),
gắn với học sinh trong lớp của năm học (`enrollment`) và một học kỳ. Đây là dữ liệu để GVCN cân nhắc khi xếp loại rèn
luyện, cùng với gợi ý từ chuyên cần (`GET /students/{id}/conduct-suggestion`).

| Thao tác                                            | Ai                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------- |
| `GET /conduct-records`, `GET /conduct-records/{id}` | Theo phạm vi: HS mình, PH con, GV lớp mình dạy/chủ nhiệm, BGH tất cả |
| `POST`, `PATCH /{id}`, `DELETE /{id}`               | Chỉ **GVCN hiện tại** của lớp hoặc ADMIN/BGH                         |

Ngày ghi nhận phải nằm trong học kỳ. Xóa là xóa mềm, mọi thao tác đều ghi audit (`CONDUCT_RECORD_*`).

## 5.10. Phúc khảo điểm

```mermaid
stateDiagram-v2
    [*] --> PENDING: HS/PH gửi đơn (điểm đã công bố)
    PENDING --> APPROVED: GVBM/BGH chấp nhận + newScore
    PENDING --> REJECTED: GVBM/BGH từ chối + ghi chú
    PENDING --> CANCELLED: người gửi hủy
    APPROVED --> [*]
    REJECTED --> [*]
    CANCELLED --> [*]
```

- **Gửi** (`POST /grade-review-requests`): HS cho chính mình, PH cho con (kiểm qua `student_guardians`). Chỉ đầu điểm
  của sổ `APPROVED`/`LOCKED`, chỉ môn cho điểm số. Mỗi đầu điểm tối đa **1 đơn đang chờ** (unique index trong DB).
- **Duyệt** (`POST /grade-review-requests/{id}/review`): GV bộ môn được phân công hoặc ADMIN/BGH. Chấp nhận thì điểm
  được sửa ngay trong cùng transaction, audit ghi lý do "Phúc khảo theo đơn …".
- **Sổ đã khóa**: chấp nhận trả 409, BGH phải mở khóa sổ trước (không có đường vòng ghi đè điểm khi sổ `LOCKED`).
  Từ chối thì vẫn làm được.
- GV bộ môn nhận thông báo khi có đơn; HS, PH và người gửi nhận thông báo kết quả.

## 5.11. Dashboard và kiểm toán

| API                   | Ai             | Cho xem                                   |
| --------------------- | -------------- | ----------------------------------------- |
| `GET /dashboard/bgh`  | ADMIN, BGH     | Tổng quan toàn trường + hoạt động gần đây |
| `GET /dashboard/gvcn` | ADMIN, BGH, GV | Tổng quan các lớp mình chủ nhiệm          |
| `GET /audit-logs`     | ADMIN, BGH     | Nhật ký kiểm toán (chỉ đọc)               |

---

Trước: [4. Cơ sở dữ liệu](04-co-so-du-lieu.md) · Tiếp: [6. Danh sách API](06-danh-sach-api.md)

/** Dịch vụ email hiển thị học kỳ do sổ điểm cung cấp.
 * Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/EmailService.js
 * Vai trò: Dịch Vụ Định Dạng & Gửi Email Nghiệp Vụ (Email Gateway Service)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng / Cổng Giao Tiếp Email (Email Gateway)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Tách khỏi nodemailer, nhận mailSender qua Constructor DI)
 * Mô tả:
 *   - Xây dựng nội dung HTML/Text an toàn chống XSS (escapeHtml) cho 3 nghiệp vụ cốt lõi:
 *     1. Đặt lại mật khẩu (Forgot Password).
 *     2. Biên lai xác nhận đóng học phí VietQR thành công.
 *     3. Phiếu báo điểm học kỳ chuẩn Thông tư 22/2021/TT-BGDĐT.
 *   - Không phụ thuộc cứng vào thư viện hạ tầng `nodemailer`; nhận hàm gửi qua Constructor DI.
 * ==============================================================================
 */

/**
 * Mã hóa ký tự đặc biệt HTML nhằm ngăn chặn chèn mã độc XSS trong nội dung email
 * @param {string|number|null|undefined} value - Chuỗi đầu vào
 * @returns {string} Chuỗi đã thoát ký tự HTML nguy hiểm
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Định dạng số tiền VNĐ phục vụ hiển thị trong email biên lai học phí
 * @param {number|string} amount - Số tiền cần định dạng
 * @returns {string} Chuỗi định dạng tiền tệ (ví dụ: 2.500.000 VNĐ)
 */
function formatVnd(amount) {
  const num = Number(amount) || 0;
  return `${num.toLocaleString('vi-VN')} VNĐ`;
}

/**
 * Lớp EmailService - Xây dựng mẫu email học vụ và điều phối gửi qua bộ vận chuyển được tiêm vào
 */
export class EmailService {
  /**
   * Khởi tạo dịch vụ Email với hàm gửi thư hạ tầng được tiêm qua Constructor DI
   * @param {Object} [deps={}] - Các phụ thuộc được tiêm vào
   * @param {Function} [deps.mailSender] - Hàm bất đồng bộ nhận ({ from, to, subject, text, html }) để gửi thư
   */
  constructor({ mailSender = null } = {}) {
    this.mailSender = mailSender;
  }

  /**
   * Kiểm tra tính hợp lệ của địa chỉ nhận và chuyển tiếp yêu cầu gửi thư xuống bộ vận chuyển
   * @async
   * @param {{ to: string, subject: string, text: string, html: string }} mailOptions
   * @returns {Promise<Object>} Kết quả gửi thư
   * @throws {Error} Khi địa chỉ email người nhận không hợp lệ hoặc chưa cấu hình mailSender
   */
  async sendMail({ to, subject, text, html }) {
    if (!to || typeof to !== 'string' || !to.includes('@')) {
      throw new Error('Địa chỉ email người nhận không hợp lệ.');
    }
    if (typeof this.mailSender !== 'function') {
      throw new Error('Chưa cấu hình bộ vận chuyển email (mailSender) cho EmailService.');
    }

    const defaultSender = process.env.MAIL_FROM
      || (process.env.GMAIL_USER ? `"HTQLLH - THPT HSU" <${process.env.GMAIL_USER}>` : '"HTQLLH - THPT HSU" <no-reply@htqllh.local>');

    return this.mailSender({
      from: defaultSender,
      to,
      subject,
      text,
      html,
    });
  }

  /**
   * Gửi một email tổng hợp công nợ sắp đến hạn của các học sinh liên kết.
   * Cập nhật 12/12/2026 (Codex), tầng dịch vụ email học vụ.
   * @param {Object} payload - Email phụ huynh, tên và danh sách khoản còn nợ.
   * @returns {Promise<Object>} Phản hồi từ cổng SMTP.
   * @throws {Error} Khi email hoặc kết nối không hợp lệ.
   */
  async sendTuitionReminderEmail({ to, parentName, items }) {
    const currency = (amount) => formatVnd(amount);
    const rows = items.map((item) => {
      const due = item.due_date.split('-').reverse().join('/');
      return `• ${item.student_name || item.student_code} — ${item.item_name || 'Học phí'}: còn ${currency(item.outstanding)}, hạn đóng ${due}.`;
    });
    return this.sendMail({
      to,
      subject: '[HTQLLH] Nhắc hạn đóng học phí',
      text: [`Kính gửi ${parentName || 'Quý phụ huynh'},`, '', 'Các khoản thu sắp đến hạn:',
        ...rows, '', 'Vui lòng vào Cổng phụ huynh để xem chi tiết và thanh toán.'].join('\n'),
    });
  }

  /**
   * 1. Gửi email hướng dẫn đặt lại mật khẩu (Forgot Password)
   * @async
   * @param {{ to: string, fullName?: string, resetLink: string, expiresInMinutes: number }} params
   * @returns {Promise<Object>}
   */
  async sendPasswordResetEmail({ to, fullName, resetLink, expiresInMinutes }) {
    const name = escapeHtml(fullName || 'bạn');
    return this.sendMail({
      to,
      subject: 'Đặt lại mật khẩu tài khoản HTQLLH',
      text: [
        `Xin chào ${fullName || 'bạn'},`,
        '',
        'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.',
        `Mở liên kết sau để đặt mật khẩu mới (hết hạn sau ${expiresInMinutes} phút, chỉ dùng được một lần):`,
        resetLink,
        '',
        'Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.',
      ].join('\n'),
      html: `
        <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1f2937;line-height:1.55">
          <h2 style="color:#1e3a8a;margin-bottom:12px">Hệ thống Quản lý Trường học HTQLLH</h2>
          <p>Xin chào ${name},</p>
          <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.</p>
          <p>
            <a href="${escapeHtml(resetLink)}"
               style="display:inline-block;padding:10px 18px;background:#1d4ed8;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold">
              Đặt mật khẩu mới
            </a>
          </p>
          <p style="font-size:14px">Liên kết hết hạn sau ${expiresInMinutes} phút và chỉ dùng được một lần.</p>
          <p style="font-size:14px">Nếu nút không hoạt động, sao chép địa chỉ này vào trình duyệt:<br>
            <span style="word-break:break-all">${escapeHtml(resetLink)}</span></p>
          <p style="font-size:14px;color:#6b7280">Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.</p>
        </div>`,
    });
  }

  /**
   * 2. Gửi email biên lai xác nhận thanh toán học phí thành công cho Phụ huynh
   * @async
   * @param {Object} params - Thông tin biên lai học phí
   * @returns {Promise<Object>}
   */
  async sendTuitionReceiptEmail({
    to,
    parentName,
    studentCode,
    studentName,
    itemName,
    amount,
    receiptNo,
    orderCode,
    paidAt,
  }) {
    const safeParent = escapeHtml(parentName || 'Quý Phụ huynh');
    const safeStudent = escapeHtml(studentName || studentCode);
    const safeItem = escapeHtml(itemName || 'Khoản thu học phí');
    const formattedAmount = formatVnd(amount);
    const formattedDate = paidAt ? new Date(paidAt).toLocaleString('vi-VN') : new Date().toLocaleString('vi-VN');

    return this.sendMail({
      to,
      subject: `[HTQLLH] Biên lai xác nhận đóng học phí thành công - ${receiptNo}`,
      text: [
        `Kính gửi ${parentName || 'Quý Phụ huynh'},`,
        '',
        `Nhà trường xác nhận đã nhận thanh toán học phí cho học sinh ${studentName || studentCode} (${studentCode}).`,
        `- Khoản thu: ${itemName || 'Học phí'}`,
        `- Số tiền: ${formattedAmount}`,
        `- Mã biên lai: ${receiptNo}`,
        `- Mã giao dịch: ${orderCode}`,
        `- Thời gian: ${formattedDate}`,
        '',
        'Trân trọng,',
        'Phòng Tài vụ - Trường THPT HSU (HTQLLH)',
      ].join('\n'),
      html: `
        <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1f2937;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden">
          <div style="background:#1e3a8a;color:#ffffff;padding:16px 24px">
            <h2 style="margin:0;font-size:18px">BIÊN LAI XÁC NHẬN THANH TOÁN HỌC PHÍ</h2>
            <p style="margin:4px 0 0;font-size:13px;opacity:0.9">Hệ thống Quản lý Trường học HTQLLH - THPT HSU</p>
          </div>
          <div style="padding:20px 24px;line-height:1.6">
            <p>Kính gửi <strong>${safeParent}</strong>,</p>
            <p>Nhà trường trân trọng thông báo giao dịch thanh toán học phí cho học sinh <strong>${safeStudent}</strong> (Mã HS: <strong>${escapeHtml(studentCode)}</strong>) đã được xác nhận thành công.</p>
            <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">
              <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280">Khoản thu</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:bold;text-align:right">${safeItem}</td></tr>
              <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280">Số tiền đã đóng</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:bold;color:#059669;text-align:right">${escapeHtml(formattedAmount)}</td></tr>
              <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280">Mã biên lai</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:bold;text-align:right">${escapeHtml(receiptNo)}</td></tr>
              <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#6b7280">Mã giao dịch</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:right">${escapeHtml(orderCode)}</td></tr>
              <tr><td style="padding:8px;color:#6b7280">Thời gian ghi nhận</td><td style="padding:8px;text-align:right">${escapeHtml(formattedDate)}</td></tr>
            </table>
            <p style="font-size:13px;color:#6b7280">Quý Phụ huynh có thể xem lại biên lai điện tử bất cứ lúc nào tại Cổng Thông Tin Phụ Huynh.</p>
          </div>
        </div>`,
    });
  }

  /**
   * 3. Gửi email Phiếu báo điểm học kỳ chuẩn Thông tư 22 cho Phụ huynh
   * @async
   * @param {Object} params - Thông tin học sinh và danh sách điểm các môn
   * @returns {Promise<Object>}
   */
  async sendGradeReportEmail({
    to,
    parentName,
    studentCode,
    studentName,
    className,
    semester = '',
    schoolYear = '',
    grades = [],
  }) {
    const safeParent = escapeHtml(parentName || 'Quý Phụ huynh');
    const safeStudent = escapeHtml(studentName || studentCode);
    const fmt = (v) => (v !== null && v !== undefined && v !== '' ? v : '—');

    const rowsHtml = grades.map((g) => {
      const subject = escapeHtml(g.subjectName || g.subject_name || 'Môn học');
      const oral = fmt(g.scoreOral ?? g.score_oral);
      const s15 = fmt(g.score15m ?? g.score_15m);
      const s1h = fmt(g.score1Hour ?? g.score_1hour);
      const mid = fmt(g.scoreMidTerm ?? g.score_mid_term);
      const fin = fmt(g.scoreFinalTerm ?? g.score_final_term);
      const avg = fmt(g.averageScore ?? g.average_score);
      const rank = escapeHtml(g.gradeLetter || g.grade_letter || '—');
      return `
        <tr>
          <td style="padding:8px;border:1px solid #e5e7eb;font-weight:bold">${subject}</td>
          <td style="padding:8px;border:1px solid #e5e7eb;text-align:center">${oral}</td>
          <td style="padding:8px;border:1px solid #e5e7eb;text-align:center">${s15}</td>
          <td style="padding:8px;border:1px solid #e5e7eb;text-align:center">${s1h}</td>
          <td style="padding:8px;border:1px solid #e5e7eb;text-align:center">${mid}</td>
          <td style="padding:8px;border:1px solid #e5e7eb;text-align:center">${fin}</td>
          <td style="padding:8px;border:1px solid #e5e7eb;text-align:center;font-weight:bold;color:#1d4ed8">${avg}</td>
          <td style="padding:8px;border:1px solid #e5e7eb;text-align:center">${rank}</td>
        </tr>`;
    }).join('');

    const textLines = grades.map((g) => {
      const subject = g.subjectName || g.subject_name || 'Môn học';
      const avg = fmt(g.averageScore ?? g.average_score);
      const rank = g.gradeLetter || g.grade_letter || '—';
      return `- ${subject}: ĐTB = ${avg} (${rank})`;
    });

    return this.sendMail({
      to,
      subject: `[HTQLLH] Phiếu báo điểm ${semester} (${schoolYear}) - ${studentName || studentCode}`,
      text: [
        `Kính gửi ${parentName || 'Quý Phụ huynh'},`,
        '',
        `Nhà trường gửi bảng kết quả học tập ${semester} năm học ${schoolYear} của học sinh ${studentName || studentCode} (Mã HS: ${studentCode}, Lớp: ${className || '—'}):`,
        ...textLines,
        '',
        'Trân trọng,',
        'Giáo viên Chủ nhiệm & Ban Giám Hiệu - THPT HSU',
      ].join('\n'),
      html: `
        <div style="font-family:Arial,Helvetica,sans-serif;max-width:680px;margin:0 auto;color:#1f2937;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden">
          <div style="background:#1e3a8a;color:#ffffff;padding:16px 24px">
            <h2 style="margin:0;font-size:18px">PHIẾU BÁO ĐIỂM HỌC KỲ (${escapeHtml(semester)} - ${escapeHtml(schoolYear)})</h2>
            <p style="margin:4px 0 0;font-size:13px;opacity:0.9">Chuẩn Thông tư 22/2021/TT-BGDĐT — Trường THPT HSU</p>
          </div>
          <div style="padding:20px 24px;line-height:1.55">
            <p>Kính gửi <strong>${safeParent}</strong>,</p>
            <p>Nhà trường xin gửi bảng tổng hợp điểm số của học sinh <strong>${safeStudent}</strong> (Mã HS: <strong>${escapeHtml(studentCode)}</strong>, Lớp: <strong>${escapeHtml(className || '—')}</strong>):</p>
            <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px">
              <thead>
                <tr style="background:#f3f4f6">
                  <th style="padding:8px;border:1px solid #e5e7eb;text-align:left">Môn học</th>
                  <th style="padding:8px;border:1px solid #e5e7eb">Miệng</th>
                  <th style="padding:8px;border:1px solid #e5e7eb">15p</th>
                  <th style="padding:8px;border:1px solid #e5e7eb">1 Tiết</th>
                  <th style="padding:8px;border:1px solid #e5e7eb">Giữa kỳ</th>
                  <th style="padding:8px;border:1px solid #e5e7eb">Cuối kỳ</th>
                  <th style="padding:8px;border:1px solid #e5e7eb">ĐTB</th>
                  <th style="padding:8px;border:1px solid #e5e7eb">Xếp loại</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml || '<tr><td colspan="8" style="padding:12px;text-align:center;color:#6b7280">Chưa có dữ liệu điểm trong học kỳ này.</td></tr>'}
              </tbody>
            </table>
            <p style="font-size:13px;color:#6b7280">Phụ huynh có thể đăng nhập Cổng Thông Tin Phụ Huynh để gửi yêu cầu phúc khảo hoặc trao đổi trực tiếp với GVCN.</p>
          </div>
        </div>`,
    });
  }
}

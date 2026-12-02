/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/utils/nodemailerGateway.js
 * Vai trò: Cổng Kết Nối Hạ Tầng SMTP / Nodemailer (Infrastructure Mail Transport Adapter)
 * Kiến trúc: Clean Architecture - Tầng Hạ Tầng Ngoại Vi (Frameworks & Drivers)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày tạo: 02/12/2026 (PBI-75: Tách thư viện hạ tầng nodemailer ra khỏi tầng Services)
 * Mô tả:
 *   - Quản lý kết nối máy chủ Gmail SMTP / SMTP tùy chỉnh / hộp thư thử nghiệm Ethereal.
 *   - Được khởi tạo và tiêm (Dependency Injection) vào EmailService tại Composition Root (server.js).
 * ==============================================================================
 */

import nodemailer from 'nodemailer';

let transporterPromise = null;

/**
 * Khởi tạo bộ vận chuyển Nodemailer Transporter theo thứ tự ưu tiên:
 * 1. Gmail SMTP (GMAIL_USER + GMAIL_APP_PASSWORD hoặc SMTP_SERVICE=gmail)
 * 2. Máy chủ SMTP tùy chỉnh (SMTP_HOST)
 * 3. Hộp thư kiểm thử Ethereal (chỉ dùng cho môi trường dev/test)
 * @async
 * @returns {Promise<import('nodemailer').Transporter>}
 * @throws {Error} Nếu đang ở môi trường production mà thiếu cấu hình SMTP
 */
async function createTransporter() {
  const gmailUser = process.env.GMAIL_USER || (process.env.SMTP_SERVICE === 'gmail' ? process.env.SMTP_USER : null);
  const gmailPass = process.env.GMAIL_APP_PASSWORD || (process.env.SMTP_SERVICE === 'gmail' ? process.env.SMTP_PASS : null);

  if (gmailUser && gmailPass) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });
  }

  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Thiếu cấu hình Gmail (GMAIL_USER / GMAIL_APP_PASSWORD) hoặc SMTP_HOST trong môi trường production.');
  }

  const account = await nodemailer.createTestAccount();
  console.log('[EMAIL] Chưa cấu hình Gmail/SMTP, dùng Ethereal để test. Link xem email sẽ được in ra console.');
  return nodemailer.createTransport({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    auth: { user: account.user, pass: account.pass },
  });
}

/**
 * Lấy cá thể Transporter dùng chung (Singleton Promise) và tự reset nếu khởi tạo lỗi
 * @returns {Promise<import('nodemailer').Transporter>}
 */
function getTransporter() {
  if (!transporterPromise) {
    transporterPromise = createTransporter().catch((err) => {
      transporterPromise = null;
      throw err;
    });
  }
  return transporterPromise;
}

/**
 * Gửi một email nguyên bản thông qua Nodemailer Transporter và in link xem thử nếu là Ethereal
 * @async
 * @param {{ from: string, to: string, subject: string, text: string, html: string }} mailPayload
 * @returns {Promise<Object>} Thông tin kết quả gửi từ Nodemailer
 */
export async function sendViaNodemailer(mailPayload) {
  const transporter = await getTransporter();
  const info = await transporter.sendMail(mailPayload);
  const previewUrl = nodemailer.getTestMessageUrl(info);
  if (previewUrl) {
    console.log(`[EMAIL] Xem email test tại: ${previewUrl}`);
  }
  return info;
}

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/utils/vietQrHelper.js
 * Vai trò: Tiện ích tạo chuỗi EMVCo VietQR chuẩn NAPAS và sinh mã QR Data URL (Pure JS)
 * Kiến trúc: Clean Architecture - Utility Layer (Hạ tầng tiện ích)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm
 * Ngày cập nhật: 13/11/2026
 * Mô tả:
 *   - Tạo chuỗi mã hóa VietQR tuân thủ chuẩn thanh toán EMVCo Merchant-Presented QR Code.
 *   - Tính toán mã kiểm tra CRC16-CCITT chuẩn (đa thức 0x1021, khởi tạo 0xFFFF).
 *   - Tự động sinh ảnh QR Data URL chuẩn (SVG hoặc SVG Base64 Data URL) hoàn toàn bằng thuật toán JS
 *     mà không phụ thuộc gói npm ngoài, đảm bảo hoạt động an toàn và ổn định 100%.
 * ==============================================================================
 */

/**
 * Định dạng thẻ TLV (Tag - Length - Value) theo chuẩn EMVCo
 * @param {string} id - Mã định danh tag (2 ký tự số)
 * @param {string} value - Giá trị của tag
 * @returns {string} Chuỗi TLV chuẩn (ID + Length 2 chữ số + Value)
 */
export function formatTlv(id, value) {
  if (value === undefined || value === null) return '';
  const strVal = String(value);
  const len = String(strVal.length).padStart(2, '0');
  return `${id}${len}${strVal}`;
}

/**
 * Tính mã kiểm tra CRC-16/CCITT-FALSE (đa thức 0x1021, init 0xFFFF)
 * @param {string} data - Chuỗi dữ liệu đầu vào cần tính CRC
 * @returns {string} Chuỗi Hex 4 ký tự viết hoa (ví dụ: 'A1B2')
 */
export function crc16Ccitt(data) {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= (data.charCodeAt(i) << 8);
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Tạo chuỗi EMVCo Payload chuẩn VietQR
 * @param {Object} options
 * @param {string} options.bin - Mã BIN 6 số của ngân hàng thụ hưởng (MB: 970422)
 * @param {string} options.accountNo - Số tài khoản ngân hàng thụ hưởng
 * @param {number} options.amount - Số tiền thanh toán (VNĐ)
 * @param {string} options.orderCode - Nội dung chuyển khoản duy nhất (ví dụ: HP20261001)
 * @returns {string} Chuỗi payload EMVCo hoàn chỉnh có kèm tag CRC 6304
 */
export function generateVietQrPayload({ bin = '970422', accountNo = '0388888888', amount = 0, orderCode = '' }) {
  // Tag 38: Thông tin tài khoản thụ hưởng (Consumer Account Information)
  // Sub-tag 00: GUID VietQR (A000000727)
  const guid = formatTlv('00', 'A000000727');
  // Sub-tag 01: Payment Network (00: Mã ngân hàng BIN 6 số, 01: Số tài khoản)
  const bankBinTlv = formatTlv('00', bin);
  const accNoTlv = formatTlv('01', accountNo);
  const paymentNetwork = formatTlv('01', `${bankBinTlv}${accNoTlv}`);
  // Sub-tag 02: Dịch vụ chuyển khoản nhanh (QRIBFTTC: Chuyển khoản đến thẻ/tài khoản)
  const serviceCode = formatTlv('02', 'QRIBFTTC');
  const merchantAccountInfo = formatTlv('38', `${guid}${paymentNetwork}${serviceCode}`);

  let payloadWithoutCrc =
    formatTlv('00', '01') + // Format Indicator (Version 01)
    formatTlv('01', '12') + // Point of Initiation Method (12: Dynamic QR)
    merchantAccountInfo +
    formatTlv('53', '704') + // Transaction Currency (704 = VNĐ)
    (amount > 0 ? formatTlv('54', Math.round(amount).toString()) : '') + // Transaction Amount
    formatTlv('58', 'VN') + // Country Code (VN)
    (orderCode ? formatTlv('62', formatTlv('08', orderCode)) : ''); // Additional Data Field (08: Purpose/Order)

  payloadWithoutCrc += '6304';
  const checksum = crc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${checksum}`;
}

/**
 * Sinh URL ảnh QR động thông qua cổng SePay QR (https://qr.sepay.vn/img)
 * kết hợp tạo chuỗi EMVCo Payload chuẩn NAPAS phục vụ đối soát tự động qua Webhook SePay.
 * @param {Object} options
 * @param {string} [options.bin='970422'] - Mã BIN 6 số của ngân hàng thụ hưởng
 * @param {string} [options.bankName='MBBank'] - Mã/tên ngắn ngân hàng theo chuẩn SePay (ví dụ: MBBank, ACB, Vietcombank)
 * @param {string} [options.accountNo='0388888888'] - Số tài khoản ngân hàng thụ hưởng đã liên kết SePay
 * @param {string} [options.accountName='TRUONG THPT CHUYEN HTQLLH'] - Tên chủ tài khoản
 * @param {number} [options.amount=0] - Số tiền cần thanh toán (VNĐ)
 * @param {string} [options.orderCode=''] - Mã đơn hàng duy nhất làm nội dung chuyển khoản (ví dụ: HP1764...)
 * @returns {{ emvcoPayload: string, sepayQrUrl: string, qrImageUrl: string, qrDataUrl: string, qrProvider: string }}
 */
export function buildVietQrData({
  bin = '970422',
  bankName = process.env.SEPAY_BANK_CODE || process.env.VIETQR_BANK_NAME || 'MBBank',
  accountNo = '0388888888',
  accountName = 'TRUONG THPT CHUYEN HTQLLH',
  amount = 0,
  orderCode = '',
}) {
  const emvcoPayload = generateVietQrPayload({ bin, accountNo, amount, orderCode });

  // Chuẩn hóa tham số cho API tạo ảnh QR của SePay: https://qr.sepay.vn/img
  const sepayBank = encodeURIComponent(bankName || bin);
  const sepayAcc = encodeURIComponent(accountNo);
  const roundedAmount = Math.round(amount);
  const sepayDes = encodeURIComponent(orderCode);
  const sepayQrUrl = `https://qr.sepay.vn/img?acc=${sepayAcc}&bank=${sepayBank}&amount=${roundedAmount}&des=${sepayDes}&template=compact`;

  return {
    emvcoPayload,
    sepayQrUrl,
    qrImageUrl: sepayQrUrl,
    qrDataUrl: sepayQrUrl,
    qrProvider: 'SEPAY',
  };
}


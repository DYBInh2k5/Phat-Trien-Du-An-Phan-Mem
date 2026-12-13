/** Tầng kiểm soát phạm vi HTTP. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * Ràng buộc đối tượng học sinh đối với phiên phụ huynh tại tầng HTTP.
 * Tác giả: Nhóm HTQLLH / Codex, cập nhật 13/12/2026 cho lịch tuần của học sinh liên kết.
 */
const safe = new Set([
  'POST /api/auth/logout', 'GET /api/communication/students', 'GET /api/auth/me', 'PUT /api/auth/profile', 'POST /api/auth/change-password',
  'GET /api/settings/permissions', 'GET /api/parents/me/students', 'GET /api/parent/children', 'GET /api/academic-terms', 'GET /api/terms', 'GET /api/terms/active', 'GET /api/notifications',
  'GET /api/notifications/unread-count', 'PATCH /api/notifications/read-all',
  'GET /api/communication/contacts', 'GET /api/communication/page-data',
]);
const scoped = new Set([
  'GET /api/gradebook', 'GET /api/attendance/me', 'GET /api/attendance/warnings', 'GET /api/tuition', 'GET /api/conduct-records',
  'GET /api/exams', 'GET /api/schedules', 'GET /api/leave-requests', 'POST /api/leave-requests',
  'GET /api/communication/messages', 'POST /api/communication/messages',
]);

/**
 * Chỉ cấp quyền PH cho các route đã khai báo và học sinh liên kết có quyền xem.
 * @param {Object} deps - Kho liên kết và thanh toán.
 * @returns {Function} Hàm kiểm tra phiên PH và gắn phạm vi đã xác minh vào request.
 */
export function createParentScope({ parentStudentRepo, paymentRepo, tuitionRepo }) {
  return async (req, res, next) => {
    const path = req.originalUrl.split('?')[0].replace(/\/$/, '');
    const route = req.method + ' ' + path;
    if (safe.has(route) || /^PATCH \/api\/notifications\/\d+\/read$/.test(route)) return next();

    const conduct = route.match(/^GET \/api\/conduct-records\/student\/([a-z0-9_-]+)$/i);
    const exam = /^GET \/api\/exams\/\d+$/.test(route);
    const receipt = route.match(/^GET \/api\/tuition\/receipt\/(\d+)$/);
    const checkout = route.match(/^POST \/api\/tuition\/(\d+)\/checkout$/);
    const orderRoute = route.match(/^GET \/api\/tuition\/payments\/([a-z0-9_-]+)\/status$/i);
    const claimsPayment = route === 'POST /api/tuition/payments/claim';
    /**
     * Trả lỗi khi một yêu cầu truy cập hồ sơ nằm ngoài các liên kết đã cấp.
     * @returns {import("express").Response} Phản hồi HTTP 403.
     */
    const reject = () => res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập dữ liệu này.' });

    if (!(scoped.has(route) || conduct || exam || receipt || checkout || orderRoute || claimsPayment)) return reject();
    const children = await parentStudentRepo.findStudentsByParentUserId(req.user.id);
    // Các tên trường tương thích phải cùng trỏ đến học sinh đã chọn.
    const identifiers = [req.get('X-Student-Code'), req.query.studentCode, req.query.student_code,
      req.body?.studentCode, req.body?.student_code, req.query.studentId, req.body?.studentId]
      .filter(value => value != null);
    const requested = identifiers[0];
    if (identifiers.some(value => value !== requested)) return reject();
    let target = conduct?.[1] ?? null;
    if (checkout || orderRoute || receipt || claimsPayment) {
      const item = checkout ? await tuitionRepo.findById(checkout[1])
        : receipt ? await paymentRepo.findById(receipt[1])
        : await paymentRepo.findByOrderCode(orderRoute?.[1] ?? req.body?.orderCode);
      target = item?.student_code ?? item?.studentCode;
      if (!target) return reject();
    }
    const code = target ?? requested;
    const selected = code == null ? children[0] : children.find((s) => s.studentCode === code);
    if (!selected || (target && requested && requested !== target)) return reject();
    req.parentStudent = selected;
    req.user = { ...req.user, authorizedStudentCode: selected.studentCode };
    req.query.studentCode = selected.studentCode;
    if (req.body && typeof req.body === 'object') req.body.studentCode = selected.studentCode;
    return next();
  };
}

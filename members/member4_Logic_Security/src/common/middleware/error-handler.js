import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';

/** Mã lỗi Postgres -> HTTP. Ràng buộc chặt nằm ở DB nên đây là lưới an toàn cuối cùng. */
const PG_ERRORS = Object.freeze({
  23505: [409, ERROR_CODES.CONFLICT, 'Dữ liệu đã tồn tại'],
  23503: [
    422,
    ERROR_CODES.VALIDATION_ERROR,
    'Dữ liệu tham chiếu không tồn tại hoặc đang được dùng',
  ],
  23514: [422, ERROR_CODES.BUSINESS_RULE_VIOLATION, 'Dữ liệu vi phạm ràng buộc nghiệp vụ'],
  23502: [422, ERROR_CODES.VALIDATION_ERROR, 'Thiếu dữ liệu bắt buộc'],
  '22P02': [422, ERROR_CODES.VALIDATION_ERROR, 'Dữ liệu sai định dạng'],
  22003: [422, ERROR_CODES.VALIDATION_ERROR, 'Giá trị vượt giới hạn'],
  // Ký tự không mã hóa được (vd NUL) — validate đã chặn trước, đây là lưới an toàn
  22021: [422, ERROR_CODES.VALIDATION_ERROR, 'Dữ liệu chứa ký tự không hợp lệ'],
  '22P05': [422, ERROR_CODES.VALIDATION_ERROR, 'Dữ liệu chứa ký tự không hợp lệ'],
  42501: [403, ERROR_CODES.FORBIDDEN, 'Cơ sở dữ liệu từ chối thao tác này'],
});

function body(requestId, code, message, details) {
  const error = { code, message };
  if (details !== undefined) {
    error.details = details;
  }
  return { success: false, error, requestId };
}

/** Nơi DUY NHẤT sinh response lỗi. */
export function createErrorHandler({ logger, isProduction }) {
  // Express nhận diện error-handler qua đúng 4 tham số nên _next phải có mặt
  return (err, req, res, _next) => {
    if (err instanceof AppError) {
      if (err.status === 429 && Number.isInteger(err.details?.retryAfterSeconds)) {
        res.set('Retry-After', String(err.details.retryAfterSeconds));
      }
      return res.status(err.status).json(body(req.id, err.code, err.message, err.details));
    }
    if (err?.type === 'entity.parse.failed') {
      return res
        .status(400)
        .json(body(req.id, ERROR_CODES.BAD_REQUEST, 'Body không phải JSON hợp lệ'));
    }
    if (err?.type === 'entity.too.large') {
      return res
        .status(413)
        .json(body(req.id, ERROR_CODES.PAYLOAD_TOO_LARGE, 'Dữ liệu gửi lên quá lớn'));
    }
    // Lỗi 4xx do Express / thư viện ném (vd URL có mã %XX hỏng => URIError status 400):
    // giữ mã 4xx, KHÔNG trả nguyên message của thư viện ra ngoài.
    const clientStatus = err?.status ?? err?.statusCode;
    if (
      err instanceof URIError ||
      (Number.isInteger(clientStatus) && clientStatus >= 400 && clientStatus < 500)
    ) {
      return res
        .status(Number.isInteger(clientStatus) && clientStatus < 500 ? clientStatus : 400)
        .json(body(req.id, ERROR_CODES.BAD_REQUEST, 'Yêu cầu không hợp lệ'));
    }
    const pg = typeof err?.code === 'string' ? PG_ERRORS[err.code] : undefined;
    if (pg) {
      const [status, code, message] = pg;
      const details = err.constraint ? { constraint: err.constraint } : undefined;
      return res.status(status).json(body(req.id, code, message, details));
    }
    logger.error({ err, requestId: req.id }, 'unhandled error');
    const message = isProduction ? 'Lỗi hệ thống' : `Lỗi hệ thống: ${err?.message ?? 'unknown'}`;
    return res.status(500).json(body(req.id, ERROR_CODES.INTERNAL_ERROR, message));
  };
}

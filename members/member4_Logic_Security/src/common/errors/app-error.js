import { ERROR_CODES } from './error-codes.js';

/** Lỗi nghiệp vụ "đã biết". Chỉ error-handler mới biến nó thành HTTP response. */
export class AppError extends Error {
  /**
   * @param {{ status: number, code: string, message: string, details?: unknown }} params
   */
  constructor({ status, code, message, details }) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const make = (status, code) => (message, details) =>
  new AppError({ status, code, message, details });

/** Factory để ném lỗi gọn: throw Errors.notFound('Học sinh') */
export const Errors = Object.freeze({
  badRequest: make(400, ERROR_CODES.BAD_REQUEST),
  reasonRequired: (minLength) =>
    new AppError({
      status: 400,
      code: ERROR_CODES.REASON_REQUIRED,
      message: `Cần nhập lý do tối thiểu ${minLength} ký tự`,
      details: { minLength },
    }),
  unauthenticated: (message = 'Chưa đăng nhập hoặc token không hợp lệ') =>
    new AppError({ status: 401, code: ERROR_CODES.UNAUTHENTICATED, message }),
  tokenExpired: () =>
    new AppError({ status: 401, code: ERROR_CODES.TOKEN_EXPIRED, message: 'Token đã hết hạn' }),
  invalidCredentials: () =>
    new AppError({
      status: 401,
      code: ERROR_CODES.INVALID_CREDENTIALS,
      message: 'Sai tên đăng nhập hoặc mật khẩu',
    }),
  refreshTokenInvalid: () =>
    new AppError({
      status: 401,
      code: ERROR_CODES.REFRESH_TOKEN_INVALID,
      message: 'Refresh token không hợp lệ, đã hết hạn hoặc đã bị thu hồi',
    }),
  forbidden: (message = 'Bạn không có quyền thực hiện thao tác này') =>
    new AppError({ status: 403, code: ERROR_CODES.FORBIDDEN, message }),
  /** Tài khoản/role ADMIN được bảo vệ: không thu hồi role ADMIN, không xóa tài khoản ADMIN. */
  adminProtected: (message) =>
    new AppError({ status: 403, code: ERROR_CODES.ADMIN_PROTECTED, message }),
  notFound: (what = 'Tài nguyên') =>
    new AppError({ status: 404, code: ERROR_CODES.NOT_FOUND, message: `${what} không tồn tại` }),
  conflict: make(409, ERROR_CODES.CONFLICT),
  serviceUnavailable: make(503, ERROR_CODES.SERVICE_UNAVAILABLE),
  invalidState: make(409, ERROR_CODES.INVALID_STATE),
  validation: (details) =>
    new AppError({
      status: 422,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Dữ liệu không hợp lệ',
      details,
    }),
});

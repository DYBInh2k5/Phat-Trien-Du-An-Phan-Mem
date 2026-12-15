import { z } from 'zod';

export const uuidSchema = z.uuid({ message: 'Phải là UUID hợp lệ' });

export const idParamSchema = z.strictObject({ id: uuidSchema });

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, 'Ngày không hợp lệ');

/** Điểm 0-10, tối đa 1 chữ số thập phân (khớp numeric(3,1)). */
export const scoreSchema = z
  .number()
  .min(0, 'Điểm phải từ 0 đến 10')
  .max(10, 'Điểm phải từ 0 đến 10')
  .refine((value) => Math.abs(value * 10 - Math.round(value * 10)) < 1e-9, {
    message: 'Điểm chỉ được có tối đa 1 chữ số thập phân',
  });

export const passwordSchema = z
  .string()
  .min(8, 'Mật khẩu tối thiểu 8 ký tự')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Mật khẩu quá dài (tối đa 72 byte)',
  })
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), {
    message: 'Mật khẩu phải có cả chữ và số',
  });

/** URL ảnh (avatar, ảnh hồ sơ, file đính kèm): chỉ https, khớp CHECK của DB. */
export const imageUrlSchema = z
  .url({ protocol: /^https$/, message: 'URL phải bắt đầu bằng https://' })
  .max(2048);

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{9,11}$/, 'Số điện thoại gồm 9-11 chữ số');

export const studentCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9_-]{1,29}$/, 'Mã học sinh gồm A-Z, 0-9, _ - (2-30 ký tự)');

export const booleanQuery = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

/* ---------- Văn bản tiếng Việt ---------- */

// Ký tự vô hình hay lẫn vào khi copy (zero-width, BOM, soft hyphen): bỏ đi.
const INVISIBLE = /[​-‍⁠﻿­]/g;
// Ký tự điều khiển (NUL, ESC...) trừ tab/xuống dòng (sẽ được gộp thành khoảng trắng).
// biome-ignore lint/suspicious/noControlCharactersInRegex: chủ đích là bắt ký tự điều khiển
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: chủ đích là bỏ ký tự điều khiển
const CONTROL_ALL = /[\u0000-\u001F\u007F-\u009F]/g;

/** Bỏ ký tự điều khiển rồi chuẩn hóa (dùng cho dữ liệu từ bên ngoài, vd tên Google). */
export const sanitizeText = (value) => normalizeText(value.replace(CONTROL_ALL, ' '));

/**
 * Chuẩn hóa chuỗi người dùng nhập: NFC (macOS/iOS gửi NFD — nhìn giống hệt nhưng khác byte,
 * làm tìm kiếm trượt và lọt bản ghi trùng), bỏ ký tự vô hình, gộp khoảng trắng, cắt hai đầu.
 */
export function normalizeText(value) {
  return value.normalize('NFC').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}

const noControlChars = (value) => !CONTROL.test(value);

/** Họ tên: chuẩn hóa rồi mới đếm độ dài (100 chữ NFD = 300 code point vẫn là 100 chữ). */
export const personNameSchema = z
  .string()
  .max(1000)
  .refine(noControlChars, 'Họ tên chứa ký tự không hợp lệ')
  .transform(normalizeText)
  .pipe(z.string().min(1, 'Họ tên không được để trống').max(100, 'Họ tên tối đa 100 ký tự'));

/** Từ khóa tìm kiếm: chuẩn hóa giống lúc lưu để NFD / NFC đều khớp. */
export const searchQuerySchema = z
  .string()
  .max(200)
  .refine(noControlChars, 'Từ khóa chứa ký tự không hợp lệ')
  .transform(normalizeText)
  .pipe(z.string().min(1).max(50));

/** Ngày sinh: ngày hợp lệ và không ở tương lai. */
export const birthDateSchema = dateStringSchema.refine(
  (value) => value <= new Date().toISOString().slice(0, 10),
  'Ngày sinh không được ở tương lai',
);

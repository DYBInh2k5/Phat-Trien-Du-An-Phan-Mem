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

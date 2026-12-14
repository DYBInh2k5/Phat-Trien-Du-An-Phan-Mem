import { z } from 'zod';
import { ALL_ROLES, ROLES } from '../../common/auth/permissions.js';
import { paginationShape, sortSchema } from '../../common/http/pagination.js';
import {
  dateStringSchema,
  imageUrlSchema,
  passwordSchema,
  personNameSchema,
  phoneSchema,
  searchQuerySchema,
  studentCodeSchema,
  uuidSchema,
} from '../../common/http/schemas.js';

const username = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._-]{3,50}$/, 'username chỉ gồm A-Z a-z 0-9 . _ - (3-50 ký tự)');
const fullName = personNameSchema;
const email = z.email().max(254);

/** Tự đăng ký: chỉ HS / PH, bắt buộc xác minh bằng dữ liệu nhà trường đã lưu. */
export const selfRegisterBody = z.discriminatedUnion('role', [
  z.strictObject({
    role: z.literal(ROLES.HS),
    studentCode: studentCodeSchema,
    dateOfBirth: dateStringSchema,
    password: passwordSchema,
  }),
  z.strictObject({
    role: z.literal(ROLES.PH),
    studentCode: studentCodeSchema,
    phone: phoneSchema,
    password: passwordSchema,
  }),
]);

/** Admin cấp tài khoản. Hồ sơ đi kèm: GV/BGH -> staffCode; HS -> studentCode; PH -> guardianId. */
export const adminCreateUserBody = z
  .strictObject({
    username,
    password: passwordSchema,
    fullName,
    email: email.optional(),
    phone: phoneSchema.optional(),
    roles: z.array(z.enum(ALL_ROLES)).min(1).max(5),
    staffCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9_-]{1,29}$/)
      .optional(),
    specializationSubjectId: uuidSchema.optional(),
    studentCode: studentCodeSchema.optional(),
    guardianId: uuidSchema.optional(),
  })
  .superRefine((body, ctx) => {
    const roles = new Set(body.roles);
    if (roles.size !== body.roles.length) {
      ctx.addIssue({ code: 'custom', path: ['roles'], message: 'roles bị trùng' });
    }
    if ((roles.has(ROLES.GV) || roles.has(ROLES.BGH)) && !body.staffCode) {
      ctx.addIssue({ code: 'custom', path: ['staffCode'], message: 'GV/BGH cần staffCode' });
    }
    if (roles.has(ROLES.HS) && !body.studentCode) {
      ctx.addIssue({ code: 'custom', path: ['studentCode'], message: 'HS cần studentCode' });
    }
    if (roles.has(ROLES.PH) && !body.guardianId) {
      ctx.addIssue({ code: 'custom', path: ['guardianId'], message: 'PH cần guardianId' });
    }
  });

export const listUsersQuery = z.strictObject({
  ...paginationShape,
  role: z.enum(ALL_ROLES).optional(),
  q: searchQuerySchema.optional(),
  sort: sortSchema(['username', 'fullName', 'createdAt'], 'username'),
});

export const resetPasswordBody = z.strictObject({ newPassword: passwordSchema });

export const changePasswordBody = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});

export const updateProfileBody = z
  .strictObject({
    fullName: fullName.optional(),
    email: email.nullable().optional(),
    phone: phoneSchema.nullable().optional(),
    avatarUrl: imageUrlSchema.nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Cần gửi ít nhất một field' });

export const roleBody = z.strictObject({ role: z.enum(ALL_ROLES) });
export const roleParams = z.strictObject({ id: uuidSchema, role: z.enum(ALL_ROLES) });

import { z } from 'zod';
import { paginationShape, sortSchema } from '../../common/http/pagination.js';
import {
  dateStringSchema,
  idParamSchema,
  imageUrlSchema,
  phoneSchema,
  studentCodeSchema,
  uuidSchema,
} from '../../common/http/schemas.js';

const STATUS = ['ACTIVE', 'INACTIVE', 'TRANSFERRED', 'GRADUATED', 'DROPPED'];

const profile = {
  fullName: z.string().trim().min(1).max(100),
  gender: z.enum(['NAM', 'NU']).nullable().optional(),
  dateOfBirth: dateStringSchema.nullable().optional(),
  photoUrl: imageUrlSchema.nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  admissionDate: dateStringSchema.nullable().optional(),
  nationalId: z
    .string()
    .regex(/^[0-9]{12}$/, 'Số định danh gồm 12 chữ số')
    .nullable()
    .optional(),
};

const createBody = z.strictObject({ studentCode: studentCodeSchema, ...profile });
const updateBody = z
  .strictObject({
    ...profile,
    fullName: profile.fullName.optional(),
    status: z.enum(STATUS).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, { message: 'Cần gửi ít nhất một field' });

const listQuery = z.strictObject({
  ...paginationShape,
  classId: uuidSchema.optional(),
  q: z.string().trim().min(1).max(50).optional(),
  status: z.enum(STATUS).optional(),
  sort: sortSchema(['studentCode', 'fullName', 'createdAt'], 'studentCode'),
});

const RELATIONSHIP = ['CHA', 'ME', 'NGUOI_GIAM_HO', 'KHAC'];
const nonEmpty = (schema) =>
  schema.refine((b) => Object.keys(b).length > 0, { message: 'Cần ít nhất 1 trường để cập nhật' });

const guardianLinkParams = z.strictObject({ id: uuidSchema, guardianId: uuidSchema });

const guardianLinkPatch = nonEmpty(
  z.strictObject({
    relationship: z.enum(RELATIONSHIP).optional(),
    isPrimaryContact: z.boolean().optional(),
    canViewRecords: z.boolean().optional(),
  }),
);

/** null = xóa giá trị (SĐT, email, nghề nghiệp). */
const guardianPatch = nonEmpty(
  z.strictObject({
    fullName: z.string().trim().min(1).max(100).optional(),
    phone: phoneSchema.nullable().optional(),
    email: z.email().nullable().optional(),
    occupation: z.string().trim().max(100).nullable().optional(),
  }),
);

const guardianBody = z.strictObject({
  fullName: z.string().trim().min(1).max(100),
  phone: phoneSchema.optional(),
  email: z.email().optional(),
  occupation: z.string().trim().max(100).optional(),
  relationship: z.enum(RELATIONSHIP),
  isPrimaryContact: z.boolean().default(false),
});

/** @returns {{ prefix: string, tag: string, routes: import('../../common/http/route.js').RouteDef[] }} */
export function studentsModule({ studentsService: svc }) {
  return {
    prefix: '/students',
    tag: 'Students',
    routes: [
      {
        method: 'get',
        path: '/',
        summary: 'Danh sách học sinh (lọc theo phạm vi quyền — PBI-40)',
        permission: 'student:read',
        list: true,
        schemas: { query: listQuery },
        handler: (req) => svc.list(req.user, req.valid.query),
      },
      {
        method: 'post',
        path: '/',
        summary: 'Tạo hồ sơ học sinh (photoUrl https)',
        permission: 'student:write',
        status: 201,
        schemas: { body: createBody },
        handler: (req) => svc.create(req.user, req.valid.body),
      },
      {
        method: 'get',
        path: '/:id',
        summary: 'Chi tiết học sinh + phụ huynh',
        permission: 'student:read',
        schemas: { params: idParamSchema },
        handler: (req) => svc.get(req.user, req.valid.params.id),
      },
      {
        method: 'patch',
        path: '/:id',
        summary: 'Cập nhật hồ sơ học sinh',
        permission: 'student:write',
        schemas: { params: idParamSchema, body: updateBody },
        handler: (req) => svc.update(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'delete',
        path: '/:id',
        summary: 'Xóa mềm hồ sơ học sinh',
        permission: 'student:write',
        schemas: { params: idParamSchema },
        handler: (req) => svc.remove(req.user, req.valid.params.id),
      },
      {
        method: 'post',
        path: '/:id/guardians',
        summary: 'Thêm phụ huynh (dùng lại hồ sơ PH nếu trùng SĐT)',
        permission: 'student:write',
        status: 201,
        schemas: { params: idParamSchema, body: guardianBody },
        handler: (req) => svc.addGuardian(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'patch',
        path: '/:id/guardians/:guardianId',
        summary: 'Sửa quan hệ học sinh–phụ huynh (quan hệ, liên hệ chính, quyền xem)',
        description:
          'Đặt `isPrimaryContact: true` sẽ bỏ cờ liên hệ chính của PH khác. `canViewRecords: false` => PH không xem được kết quả HS này.',
        permission: 'student:write',
        schemas: { params: guardianLinkParams, body: guardianLinkPatch },
        handler: (req) =>
          svc.updateGuardianLink(
            req.user,
            req.valid.params.id,
            req.valid.params.guardianId,
            req.valid.body,
          ),
      },
      {
        method: 'delete',
        path: '/:id/guardians/:guardianId',
        summary: 'Gỡ phụ huynh khỏi học sinh (hồ sơ PH vẫn giữ)',
        permission: 'student:write',
        schemas: { params: guardianLinkParams },
        handler: (req) =>
          svc.unlinkGuardian(req.user, req.valid.params.id, req.valid.params.guardianId),
      },
    ],
  };
}

/** @returns {{ prefix: string, tag: string, routes: import('../../common/http/route.js').RouteDef[] }} */
export function guardiansModule({ studentsService: svc }) {
  return {
    prefix: '/guardians',
    tag: 'Students',
    routes: [
      {
        method: 'patch',
        path: '/:id',
        summary: 'Sửa hồ sơ phụ huynh (áp dụng cho mọi con của PH)',
        permission: 'student:write',
        schemas: { params: idParamSchema, body: guardianPatch },
        handler: (req) => svc.updateGuardian(req.user, req.valid.params.id, req.valid.body),
      },
    ],
  };
}

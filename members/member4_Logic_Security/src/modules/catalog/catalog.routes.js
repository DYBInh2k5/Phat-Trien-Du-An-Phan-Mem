import { z } from 'zod';
import {
  booleanQuery,
  dateStringSchema,
  idParamSchema,
  uuidSchema,
} from '../../common/http/schemas.js';

const schoolYearBody = z
  .strictObject({
    code: z
      .string()
      .regex(/^\d{4}-\d{4}$/, 'code dạng YYYY-YYYY')
      .refine((v) => Number(v.slice(5)) === Number(v.slice(0, 4)) + 1, 'Năm sau = năm trước + 1'),
    startDate: dateStringSchema,
    endDate: dateStringSchema,
    // Năm mới luôn là PLANNING; mở năm học phải qua /activate (kiểm điều kiện + đóng năm cũ)
    status: z.literal('PLANNING').default('PLANNING'),
  })
  .refine((b) => b.startDate < b.endDate, { message: 'startDate phải trước endDate' });

const schoolYearPatch = z
  .strictObject({ startDate: dateStringSchema.optional(), endDate: dateStringSchema.optional() })
  .refine((b) => b.startDate !== undefined || b.endDate !== undefined, {
    message: 'Cần ít nhất startDate hoặc endDate',
  });

/** PATCH: body phải có ít nhất 1 trường. */
const nonEmpty = (schema) =>
  schema.refine((b) => Object.keys(b).length > 0, { message: 'Cần ít nhất 1 trường để cập nhật' });

const semesterPatch = nonEmpty(
  z.strictObject({
    startDate: dateStringSchema.nullable().optional(),
    endDate: dateStringSchema.nullable().optional(),
  }),
);

const semesterBody = z.strictObject({
  schoolYearId: uuidSchema,
  termNo: z.union([z.literal(1), z.literal(2)]),
  startDate: dateStringSchema.optional(),
  endDate: dateStringSchema.optional(),
});

const gradeLevelsSchema = z
  .array(
    z.strictObject({
      gradeLevel: z.number().int().min(6).max(12),
      periodsPerYear: z.number().int().min(1).max(400),
    }),
  )
  .max(7)
  .refine((list) => new Set(list.map((g) => g.gradeLevel)).size === list.length, {
    message: 'gradeLevel bị trùng',
  });

const subjectName = z.string().trim().min(1).max(100);
const subjectBody = z.strictObject({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{1,19}$/),
  name: subjectName,
  evaluationMode: z.enum(['SCORE', 'COMMENT']).default('SCORE'),
  credits: z.number().int().min(1).max(10).default(1),
  gradeLevels: gradeLevelsSchema.optional(),
});

/** Mã môn bất biến (gửi code => 422). gradeLevels: thay TOÀN BỘ danh sách khối. */
const subjectPatch = nonEmpty(
  z.strictObject({
    name: subjectName.optional(),
    evaluationMode: z.enum(['SCORE', 'COMMENT']).optional(),
    credits: z.number().int().min(1).max(10).optional(),
    gradeLevels: gradeLevelsSchema.optional(),
  }),
);

const className = z.string().trim().min(1).max(30);
const classBody = z.strictObject({
  schoolYearId: uuidSchema,
  gradeLevel: z.number().int().min(6).max(12),
  name: className,
  room: z.string().trim().max(30).optional(),
});

/** Không đổi được năm học của lớp; room = null để xóa phòng. */
const classPatch = nonEmpty(
  z.strictObject({
    gradeLevel: z.number().int().min(6).max(12).optional(),
    name: className.optional(),
    room: z.string().trim().max(30).nullable().optional(),
  }),
);

/** @returns {{ prefix: string, tag: string, routes: import('../../common/http/route.js').RouteDef[] }} */
export function catalogModule({ catalogService: svc }) {
  return {
    prefix: '',
    tag: 'Catalog',
    routes: [
      {
        method: 'get',
        path: '/school-years',
        summary: 'Danh sách năm học',
        permission: 'catalog:read',
        handler: () => svc.listSchoolYears(),
      },
      {
        method: 'post',
        path: '/school-years',
        summary: 'Tạo năm học (luôn ở trạng thái PLANNING)',
        description: 'Mở năm học bằng `POST /school-years/{id}/activate`.',
        permission: 'student:write',
        status: 201,
        schemas: { body: schoolYearBody },
        handler: (req) => svc.createSchoolYear(req.user, req.valid.body),
      },
      {
        method: 'patch',
        path: '/school-years/:id',
        summary: 'Sửa ngày bắt đầu/kết thúc năm học',
        description:
          'Năm đã CLOSED => 409. Các học kỳ phải còn nằm trong khoảng ngày mới (nếu không => 409).',
        permission: 'student:write',
        schemas: { params: idParamSchema, body: schoolYearPatch },
        handler: (req) => svc.updateSchoolYear(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'post',
        path: '/school-years/:id/activate',
        summary: 'Chuyển sang năm học này (PLANNING → ACTIVE, năm đang ACTIVE → CLOSED)',
        description:
          'Một transaction duy nhất; cần ít nhất 1 học kỳ. Trả `{ activated, closed }` (`closed` = null nếu trước đó chưa có năm ACTIVE).',
        permission: 'student:write',
        schemas: { params: idParamSchema },
        handler: (req) => svc.activateSchoolYear(req.user, req.valid.params.id),
      },
      {
        method: 'post',
        path: '/school-years/:id/close',
        summary: 'Kết thúc năm học (ACTIVE → CLOSED, không mở lại)',
        permission: 'student:write',
        schemas: { params: idParamSchema },
        handler: (req) => svc.closeSchoolYear(req.user, req.valid.params.id),
      },
      {
        method: 'get',
        path: '/semesters',
        summary: 'Danh sách học kỳ',
        permission: 'catalog:read',
        schemas: { query: z.strictObject({ schoolYearId: uuidSchema.optional() }) },
        handler: (req) => svc.listSemesters(req.valid.query),
      },
      {
        method: 'post',
        path: '/semesters',
        summary: 'Tạo học kỳ',
        permission: 'student:write',
        status: 201,
        schemas: { body: semesterBody },
        handler: (req) => svc.createSemester(req.user, req.valid.body),
      },
      {
        method: 'patch',
        path: '/semesters/:id',
        summary: 'Sửa ngày học kỳ (null = bỏ ngày)',
        description: 'Ngày phải nằm trong năm học (400). Năm học đã CLOSED => 409.',
        permission: 'student:write',
        schemas: { params: idParamSchema, body: semesterPatch },
        handler: (req) => svc.updateSemester(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'delete',
        path: '/semesters/:id',
        summary: 'Xóa mềm học kỳ chưa phát sinh dữ liệu',
        description:
          '409 nếu đã có phân công/sổ điểm/học phí, năm học đã CLOSED, hoặc là học kỳ cuối cùng của năm ACTIVE.',
        permission: 'student:write',
        schemas: { params: idParamSchema },
        handler: (req) => svc.removeSemester(req.user, req.valid.params.id),
      },
      {
        method: 'get',
        path: '/subjects',
        summary: 'Danh sách môn học',
        permission: 'catalog:read',
        handler: () => svc.listSubjects(),
      },
      {
        method: 'post',
        path: '/subjects',
        summary: 'Tạo môn học (kèm số tiết/năm theo khối)',
        permission: 'student:write',
        status: 201,
        schemas: { body: subjectBody },
        handler: (req) => svc.createSubject(req.user, req.valid.body),
      },
      {
        method: 'patch',
        path: '/subjects/:id',
        summary: 'Sửa môn học (tên, cách đánh giá, hệ số, danh sách khối)',
        description:
          'Mã môn không đổi được. `gradeLevels` thay toàn bộ danh sách khối. Đổi `evaluationMode` khi môn đã có sổ điểm => 409.',
        permission: 'student:write',
        schemas: { params: idParamSchema, body: subjectPatch },
        handler: (req) => svc.updateSubject(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'delete',
        path: '/subjects/:id',
        summary: 'Xóa mềm môn học chưa được dùng',
        description: '409 nếu môn đã có phân công, sổ điểm, hoặc là chuyên môn của giáo viên.',
        permission: 'student:write',
        schemas: { params: idParamSchema },
        handler: (req) => svc.removeSubject(req.user, req.valid.params.id),
      },
      {
        method: 'get',
        path: '/teachers',
        summary: 'Danh sách giáo viên',
        permission: 'teaching:read',
        handler: () => svc.listTeachers(),
      },
      {
        method: 'get',
        path: '/classes',
        summary: 'Danh sách lớp (mine=true: lớp tôi chủ nhiệm/dạy)',
        permission: 'catalog:read',
        schemas: {
          query: z.strictObject({ schoolYearId: uuidSchema.optional(), mine: booleanQuery }),
        },
        handler: (req) => svc.listClasses(req.user, req.valid.query),
      },
      {
        method: 'post',
        path: '/classes',
        summary: 'Tạo lớp',
        permission: 'student:write',
        status: 201,
        schemas: { body: classBody },
        handler: (req) => svc.createClass(req.user, req.valid.body),
      },
      {
        method: 'get',
        path: '/classes/:id',
        summary: 'Chi tiết lớp (kèm GVCN hiện tại)',
        permission: 'catalog:read',
        schemas: { params: idParamSchema },
        handler: (req) => svc.getClass(req.valid.params.id),
      },
      {
        method: 'patch',
        path: '/classes/:id',
        summary: 'Sửa lớp (tên, khối, phòng)',
        description:
          'Năm học đã CLOSED => 409. Đổi khối khi lớp đã có dữ liệu => 409. Trùng tên trong năm => 409.',
        permission: 'student:write',
        schemas: { params: idParamSchema, body: classPatch },
        handler: (req) => svc.updateClass(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'delete',
        path: '/classes/:id',
        summary: 'Xóa mềm lớp chưa phát sinh dữ liệu',
        description:
          '409 nếu lớp đã có học sinh, phân công, sổ điểm hoặc điểm danh, hay năm học đã CLOSED. GVCN hiện tại được kết thúc.',
        permission: 'student:write',
        schemas: { params: idParamSchema },
        handler: (req) => svc.removeClass(req.user, req.valid.params.id),
      },
      {
        method: 'put',
        path: '/classes/:id/homeroom',
        summary: 'Phân công / đổi GVCN',
        permission: 'teaching:manage',
        schemas: { params: idParamSchema, body: z.strictObject({ teacherId: uuidSchema }) },
        handler: (req) => svc.setHomeroom(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'get',
        path: '/classes/:id/students',
        summary: 'Học sinh của lớp',
        permission: 'teaching:read',
        schemas: { params: idParamSchema },
        handler: (req) => svc.listClassStudents(req.user, req.valid.params.id),
      },
      {
        method: 'post',
        path: '/classes/:id/enrollments',
        summary: 'Xếp học sinh vào lớp',
        permission: 'student:write',
        status: 201,
        schemas: {
          params: idParamSchema,
          body: z.strictObject({ studentId: uuidSchema, enrolledOn: dateStringSchema.optional() }),
        },
        handler: (req) => svc.enroll(req.user, req.valid.params.id, req.valid.body),
      },
    ],
  };
}

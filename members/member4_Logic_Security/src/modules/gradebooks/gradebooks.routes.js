import { z } from 'zod';
import { paginationShape } from '../../common/http/pagination.js';
import { idParamSchema, scoreSchema, uuidSchema } from '../../common/http/schemas.js';

const entrySchema = z
  .strictObject({
    enrollmentId: uuidSchema,
    componentCode: z.enum(['TX', 'GK', 'CK']),
    sequenceNo: z.number().int().min(1).max(9).default(1),
    score: scoreSchema.optional(),
    commentResult: z.enum(['DAT', 'CHUA_DAT']).optional(),
    isMakeup: z.boolean().default(false),
    note: z.string().trim().max(500).optional(),
    remove: z.boolean().optional(),
  })
  .refine((e) => e.componentCode === 'TX' || e.sequenceNo === 1, {
    message: 'Chỉ đầu điểm TX mới có sequenceNo > 1',
    path: ['sequenceNo'],
  })
  .refine((e) => e.remove || (e.score === undefined) !== (e.commentResult === undefined), {
    message: 'Mỗi đầu điểm cần đúng một trong hai: score hoặc commentResult',
  });

const saveScoresBody = z.strictObject({
  entries: z
    .array(entrySchema)
    .min(1)
    .max(500)
    .refine(
      (entries) =>
        new Set(entries.map((e) => `${e.enrollmentId}|${e.componentCode}|${e.sequenceNo}`)).size ===
        entries.length,
      { message: 'entries không được trùng (enrollmentId, componentCode, sequenceNo)' },
    ),
  reason: z.string().trim().max(1000).optional(),
});

const reasonBody = z.strictObject({ reason: z.string().trim().max(1000) });

const listQuery = z.strictObject({
  ...paginationShape,
  classId: uuidSchema.optional(),
  semesterId: uuidSchema.optional(),
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'LOCKED']).optional(),
});

const createBody = z.strictObject({
  classId: uuidSchema,
  subjectId: uuidSchema,
  semesterId: uuidSchema,
});

/** Sổ điểm DRAFT → SUBMITTED → APPROVED → LOCKED (PBI-56, PBI-65). */
export function gradebooksModule({ gradebooksService: svc }) {
  return {
    prefix: '/gradebooks',
    tag: 'Gradebooks',
    routes: [
      {
        method: 'get',
        path: '/',
        summary: 'Danh sách sổ điểm trong phạm vi phụ trách',
        permission: 'gradebook:read',
        list: true,
        schemas: { query: listQuery },
        handler: (req) => svc.list(req.user, req.valid.query),
      },
      {
        method: 'post',
        path: '/',
        summary: 'Mở sổ điểm (lớp + môn + học kỳ) ở trạng thái DRAFT',
        permission: 'gradebook:write',
        status: 201,
        schemas: { body: createBody },
        handler: (req) => svc.create(req.user, req.valid.body),
      },
      {
        method: 'post',
        path: '/lock-all',
        summary: 'Khóa hàng loạt toàn bộ sổ điểm đã duyệt trong học kỳ (chỉ ADMIN/BGH — PBI-45)',
        permission: 'gradebook:lock-all',
        schemas: { body: z.strictObject({ semesterId: uuidSchema }) },
        handler: (req) => svc.lockAll(req.user, req.valid.body),
      },
      {
        method: 'get',
        path: '/:id',
        summary: 'Chi tiết sổ điểm: học sinh, đầu điểm, ĐTBmhk',
        permission: 'gradebook:read',
        schemas: { params: idParamSchema },
        handler: (req) => svc.get(req.user, req.valid.params.id),
      },
      {
        method: 'get',
        path: '/:id/history',
        summary: 'Lịch sử chuyển trạng thái và sửa điểm sau duyệt (audit)',
        permission: 'gradebook:read',
        schemas: { params: idParamSchema },
        handler: (req) => svc.history(req.user, req.valid.params.id),
      },
      {
        method: 'put',
        path: '/:id/scores',
        summary: 'Nhập/sửa điểm hàng loạt (sau duyệt cần reason >= 20 ký tự)',
        description:
          'GV chỉ sửa được sổ điểm được phân công (403). Sổ SUBMITTED/LOCKED trả 409. Sổ APPROVED thiếu lý do trả 400 REASON_REQUIRED.',
        permission: 'gradebook:write',
        schemas: { params: idParamSchema, body: saveScoresBody },
        handler: (req) => svc.saveScores(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'post',
        path: '/:id/submit',
        summary: 'GV nộp sổ (DRAFT → SUBMITTED)',
        permission: 'gradebook:write',
        schemas: { params: idParamSchema },
        handler: (req) => svc.submit(req.user, req.valid.params.id),
      },
      {
        method: 'post',
        path: '/:id/approve',
        summary: 'BGH duyệt sổ (SUBMITTED → APPROVED)',
        permission: 'gradebook:approve',
        schemas: { params: idParamSchema },
        handler: (req) => svc.approve(req.user, req.valid.params.id),
      },
      {
        method: 'post',
        path: '/:id/reject',
        summary: 'BGH trả sổ về DRAFT kèm lý do, gửi cảnh báo cho GV',
        permission: 'gradebook:approve',
        schemas: { params: idParamSchema, body: reasonBody },
        handler: (req) => svc.reject(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'post',
        path: '/:id/lock',
        summary: 'Khóa sổ (APPROVED → LOCKED) — BGH hoặc GVCN',
        permission: 'gradebook:lock',
        schemas: { params: idParamSchema },
        handler: (req) => svc.lock(req.user, req.valid.params.id),
      },
      {
        method: 'post',
        path: '/:id/unlock',
        summary: 'BGH mở khóa sổ (LOCKED → APPROVED) kèm lý do',
        permission: 'gradebook:unlock',
        schemas: { params: idParamSchema, body: reasonBody },
        handler: (req) => svc.unlock(req.user, req.valid.params.id, req.valid.body),
      },
    ],
  };
}

/** Bảng điểm theo học sinh (mount dưới /students). */
export function studentGradesModule({ gradebooksService: svc }) {
  return {
    prefix: '/students',
    tag: 'Students',
    routes: [
      {
        method: 'get',
        path: '/:id/grades',
        summary: 'Bảng điểm + kết quả học tập TT22 của học sinh trong học kỳ',
        description:
          'HS/PH chỉ thấy điểm của sổ **đã được BGH duyệt** (`APPROVED` / `LOCKED`, `published: true`). Môn chưa duyệt vẫn có trong danh sách nhưng `entries: []`, `averageScore` / `commentResult` = null, và `academicResult` = null cho tới khi mọi môn được công bố. ADMIN/BGH và GV chủ nhiệm / dạy lớp của học sinh thấy cả điểm chưa duyệt (kèm `gradebookStatus`).',
        permission: 'grade:read',
        schemas: { params: idParamSchema, query: z.strictObject({ semesterId: uuidSchema }) },
        handler: (req) => svc.studentGrades(req.user, req.valid.params.id, req.valid.query),
      },
    ],
  };
}

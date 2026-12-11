/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member4_Logic_Security/src/modules/teaching-assignments/teaching-assignments.module.js
 * Vai trò: Phân hệ Phân công Giảng dạy GVBM theo Lớp/Môn/Học kỳ (PBI-56)
 * Kiến trúc: Clean Architecture - Repository / Service / Routes
 * Tác giả: Trần Quang Vinh (Member 4 - Logic & Security)
 * Ngày cập nhật: 07/12/2026
 * ==============================================================================
 */
import { z } from 'zod';
import { isManager } from '../../common/auth/permissions.js';
import { Errors } from '../../common/errors/app-error.js';
import { buildMeta, pagedQuery, paginationShape, toOffset } from '../../common/http/pagination.js';
import { idParamSchema, uuidSchema } from '../../common/http/schemas.js';
import { actorContext, withTransaction } from '../../db/transaction.js';

const SELECT = `
  SELECT ta.id, ta.teacher_id, t.user_id AS teacher_user_id, t.staff_code, u.full_name AS teacher_name,
         ta.class_id, c.name AS class_name, ta.subject_id, s.code AS subject_code, s.name AS subject_name,
         ta.school_year_id, sy.code AS school_year_code, ta.semester_id, sm.code AS semester_code,
         ta.created_at
  FROM teaching_assignments ta
  JOIN teachers t ON t.id = ta.teacher_id
  JOIN users u ON u.id = t.user_id
  JOIN classes c ON c.id = ta.class_id
  JOIN subjects s ON s.id = ta.subject_id
  JOIN school_years sy ON sy.id = ta.school_year_id
  JOIN semesters sm ON sm.id = ta.semester_id
  WHERE ta.deleted_at IS NULL`;

const toAssignment = (r) =>
  r && {
    id: r.id,
    teacher: {
      id: r.teacher_id,
      userId: r.teacher_user_id,
      staffCode: r.staff_code,
      fullName: r.teacher_name,
    },
    class: { id: r.class_id, name: r.class_name },
    subject: { id: r.subject_id, code: r.subject_code, name: r.subject_name },
    schoolYear: { id: r.school_year_id, code: r.school_year_code },
    semester: { id: r.semester_id, code: r.semester_code },
    createdAt: r.created_at,
  };

export function createTeachingAssignmentsRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    async list({ teacherUserId, classId, semesterId, limit, offset }, client) {
      const { rows, total } = await pagedQuery(exec(client), {
        sql: `${SELECT}
           AND ($1::uuid IS NULL OR t.user_id = $1)
           AND ($2::uuid IS NULL OR ta.class_id = $2)
           AND ($3::uuid IS NULL OR ta.semester_id = $3)`,
        params: [teacherUserId ?? null, classId ?? null, semesterId ?? null],
        orderBy: 'sy.code DESC, sm.code, c.name COLLATE natural_vi, s.code, ta.id',
        limit,
        offset,
      });
      return { items: rows.map(toAssignment), total };
    },
    async findById(id, client) {
      const { rows } = await exec(client).query(`${SELECT} AND ta.id = $1`, [id]);
      return toAssignment(rows[0]);
    },
    /** school_year_id lấy từ lớp; FK ghép (semester, school_year) chặn học kỳ của năm khác. */
    async create({ teacherId, classId, subjectId, semesterId }, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO teaching_assignments (teacher_id, class_id, subject_id, school_year_id, semester_id)
         SELECT $1, c.id, $3, c.school_year_id, $4 FROM classes c WHERE c.id = $2 AND c.deleted_at IS NULL
         RETURNING id`,
        [teacherId, classId, subjectId, semesterId],
      );
      return rows[0]?.id ?? null;
    },
    /**
     * Cập nhật phân công giảng dạy (đổi GV, lớp, môn hoặc học kỳ).
     * Lấy school_year_id tương ứng từ bảng classes để bảo toàn FK ghép (semester_id, school_year_id).
     * @param {string} id - UUID phân công cần cập nhật
     * @param {{ teacherId?: string, classId?: string, subjectId?: string, semesterId?: string }} patch
     * @param {import('pg').PoolClient} [client]
     * @returns {Promise<boolean>} true nếu cập nhật thành công
     */
    async update(id, patch, client) {
      const { rowCount } = await exec(client).query(
        `UPDATE teaching_assignments ta
         SET teacher_id = COALESCE($2, ta.teacher_id),
             class_id = COALESCE($3, ta.class_id),
             school_year_id = c.school_year_id,
             subject_id = COALESCE($4, ta.subject_id),
             semester_id = COALESCE($5, ta.semester_id)
         FROM classes c
         WHERE ta.id = $1
           AND ta.deleted_at IS NULL
           AND c.id = COALESCE($3, ta.class_id)
           AND c.deleted_at IS NULL`,
        [
          id,
          patch.teacherId ?? null,
          patch.classId ?? null,
          patch.subjectId ?? null,
          patch.semesterId ?? null,
        ],
      );
      return rowCount === 1;
    },
    async softDelete(id, client) {
      const { rowCount } = await exec(client).query(
        'UPDATE teaching_assignments SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL',
        [id],
      );
      return rowCount === 1;
    },
  };
}

export function createTeachingAssignmentsService({ pool, repo, audit }) {
  return {
    /** BGH/ADMIN xem tất cả; GV chỉ xem phân công của chính mình. */
    async list(actor, query) {
      const { items, total } = await repo.list({
        ...query,
        teacherUserId: isManager(actor) ? undefined : actor.id,
        offset: toOffset(query),
      });
      return { items, meta: buildMeta(query, total) };
    },

    create: (actor, input) =>
      withTransaction(
        pool,
        async (client) => {
          const id = await repo.create(input, client);
          if (!id) {
            throw Errors.notFound('Lớp');
          }
          await audit.record(
            actor,
            'TEACHING_ASSIGNMENT_CREATE',
            { entity: 'teaching_assignments', entityId: id, after: input },
            client,
          );
          return repo.findById(id, client);
        },
        actorContext(actor),
      ),

    /**
     * Cập nhật thông tin phân công giảng dạy (chỉ ADMIN/BGH) và ghi Audit Log before/after.
     * @param {object} actor - Người thực hiện đã xác thực
     * @param {string} id - UUID phân công giảng dạy
     * @param {{ teacherId?: string, classId?: string, subjectId?: string, semesterId?: string }} input
     */
    update: (actor, id, input) =>
      withTransaction(
        pool,
        async (client) => {
          const before = await repo.findById(id, client);
          if (!before) {
            throw Errors.notFound('Phân công giảng dạy');
          }
          const updated = await repo.update(id, input, client);
          if (!updated) {
            throw Errors.notFound('Lớp');
          }
          const after = await repo.findById(id, client);
          await audit.record(
            actor,
            'TEACHING_ASSIGNMENT_UPDATE',
            {
              entity: 'teaching_assignments',
              entityId: id,
              before: {
                teacherId: before.teacher.id,
                classId: before.class.id,
                subjectId: before.subject.id,
                semesterId: before.semester.id,
              },
              after: {
                teacherId: after.teacher.id,
                classId: after.class.id,
                subjectId: after.subject.id,
                semesterId: after.semester.id,
              },
            },
            client,
          );
          return after;
        },
        actorContext(actor),
      ),

    remove: (actor, id) =>
      withTransaction(
        pool,
        async (client) => {
          const before = await repo.findById(id, client);
          if (!before || !(await repo.softDelete(id, client))) {
            throw Errors.notFound('Phân công giảng dạy');
          }
          await audit.record(
            actor,
            'TEACHING_ASSIGNMENT_DELETE',
            {
              entity: 'teaching_assignments',
              entityId: id,
              before: { teacherId: before.teacher.id, classId: before.class.id },
            },
            client,
          );
          return null;
        },
        actorContext(actor),
      ),
  };
}

const createBody = z.strictObject({
  teacherId: uuidSchema,
  classId: uuidSchema,
  subjectId: uuidSchema,
  semesterId: uuidSchema,
});

const updateBody = z
  .strictObject({
    teacherId: uuidSchema.optional(),
    classId: uuidSchema.optional(),
    subjectId: uuidSchema.optional(),
    semesterId: uuidSchema.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Cần cung cấp ít nhất một trường để cập nhật phân công giảng dạy',
  });

const listQuery = z.strictObject({
  ...paginationShape,
  classId: uuidSchema.optional(),
  semesterId: uuidSchema.optional(),
});

/** PBI-56: phân công giảng dạy. Ghi/xóa chỉ ADMIN/BGH. */
export function teachingAssignmentsModule({ teachingAssignmentsService: svc }) {
  return {
    prefix: '/teaching-assignments',
    tag: 'Teaching assignments',
    routes: [
      {
        method: 'get',
        path: '/',
        summary: 'Danh sách phân công (GV chỉ thấy của mình)',
        permission: 'teaching:read',
        list: true,
        schemas: { query: listQuery },
        handler: (req) => svc.list(req.user, req.valid.query),
      },
      {
        method: 'post',
        path: '/',
        summary: 'Phân công GV dạy môn cho lớp trong học kỳ',
        permission: 'teaching:manage',
        status: 201,
        schemas: { body: createBody },
        handler: (req) => svc.create(req.user, req.valid.body),
      },
      {
        method: 'patch',
        path: '/:id',
        summary: 'Cập nhật phân công giảng dạy (đổi GV, lớp, môn hoặc học kỳ)',
        permission: 'teaching:manage',
        schemas: { params: idParamSchema, body: updateBody },
        handler: (req) => svc.update(req.user, req.valid.params.id, req.valid.body),
      },
      {
        method: 'delete',
        path: '/:id',
        summary: 'Hủy phân công (xóa mềm)',
        permission: 'teaching:manage',
        schemas: { params: idParamSchema },
        handler: (req) => svc.remove(req.user, req.valid.params.id),
      },
    ],
  };
}

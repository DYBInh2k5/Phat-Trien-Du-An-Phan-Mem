import { Errors } from '../../common/errors/app-error.js';
import { buildMeta, toOffset } from '../../common/http/pagination.js';
import { NO_MEDIA } from '../../common/media/cloudinary.js';
import { actorContext, withTransaction } from '../../db/transaction.js';

export function createStudentsService({
  pool,
  studentsRepository: repo,
  scope,
  audit,
  media = NO_MEDIA,
}) {
  /** Chống BOLA: không tồn tại và không có quyền đều trả 404 để không lộ id hợp lệ. */
  async function requireAccessible(actor, id, client) {
    const student = await repo.findById(id, client);
    if (!student || !(await scope.canAccessStudent(actor, id, client))) {
      throw Errors.notFound('Học sinh');
    }
    return student;
  }

  async function requireLink(studentId, guardianId, client) {
    const link = await repo.findGuardianLink(studentId, guardianId, client);
    if (!link) {
      throw Errors.notFound('Phụ huynh của học sinh này');
    }
    return link;
  }

  return {
    requireAccessible,

    /** PBI-40: HS/PH chỉ thấy mình/con mình; GV chỉ thấy HS lớp mình phụ trách. */
    async list(actor, query) {
      const ids = await scope.studentIds(actor);
      const { items, total } = await repo.list({ ...query, ids, offset: toOffset(query) });
      return { items, meta: buildMeta(query, total) };
    },

    async get(actor, id) {
      const student = await requireAccessible(actor, id);
      return { ...student, guardians: await repo.listGuardians(id) };
    },

    create: (actor, input) =>
      withTransaction(
        pool,
        async (client) => {
          media.assertOwnedUrl('student-photo', input.photoUrl, 'photoUrl');
          const id = await repo.create(input, client);
          await audit.record(
            actor,
            'STUDENT_CREATE',
            { entity: 'students', entityId: id, after: { studentCode: input.studentCode } },
            client,
          );
          return repo.findById(id, client);
        },
        actorContext(actor),
      ),

    update: (actor, id, patch) =>
      withTransaction(
        pool,
        async (client) => {
          const before = await requireAccessible(actor, id, client);
          media.assertOwnedUrl('student-photo', patch.photoUrl, 'photoUrl');
          await repo.update(id, patch, client);
          const { nationalId: _hidden, ...safePatch } = patch;
          await audit.record(
            actor,
            'STUDENT_UPDATE',
            {
              entity: 'students',
              entityId: id,
              before: { status: before.status },
              after: safePatch,
            },
            client,
          );
          return repo.findById(id, client);
        },
        actorContext(actor),
      ),

    remove: (actor, id) =>
      withTransaction(
        pool,
        async (client) => {
          await requireAccessible(actor, id, client);
          await repo.softDelete(id, client);
          await audit.record(actor, 'STUDENT_DELETE', { entity: 'students', entityId: id }, client);
          return null;
        },
        actorContext(actor),
      ),

    addGuardian: (actor, studentId, input) =>
      withTransaction(
        pool,
        async (client) => {
          await requireAccessible(actor, studentId, client);
          const guardianId = await repo.upsertGuardian(input, client);
          await repo.linkGuardian(
            {
              studentId,
              guardianId,
              relationship: input.relationship,
              isPrimaryContact: input.isPrimaryContact,
            },
            client,
          );
          await audit.record(
            actor,
            'STUDENT_GUARDIAN_LINK',
            { entity: 'students', entityId: studentId, after: { guardianId } },
            client,
          );
          return repo.listGuardians(studentId, client);
        },
        actorContext(actor),
      ),

    /** Sửa hồ sơ phụ huynh (dùng chung cho mọi con của PH đó). */
    updateGuardian: (actor, guardianId, patch) =>
      withTransaction(
        pool,
        async (client) => {
          const before = await repo.findGuardian(guardianId, client);
          if (!before) {
            throw Errors.notFound('Phụ huynh');
          }
          await repo.updateGuardian(guardianId, patch, client);
          const after = await repo.findGuardian(guardianId, client);
          await audit.record(
            actor,
            'GUARDIAN_UPDATE',
            { entity: 'guardians', entityId: guardianId, before, after },
            client,
          );
          return after;
        },
        actorContext(actor),
      ),

    /** Sửa quan hệ HS–PH: quan hệ, liên hệ chính (chỉ 1 người), quyền xem kết quả học tập. */
    updateGuardianLink: (actor, studentId, guardianId, patch) =>
      withTransaction(
        pool,
        async (client) => {
          await requireAccessible(actor, studentId, client);
          const link = await requireLink(studentId, guardianId, client);
          await repo.updateGuardianLink(link, { ...patch, studentId }, client);
          await audit.record(
            actor,
            'STUDENT_GUARDIAN_UPDATE',
            {
              entity: 'students',
              entityId: studentId,
              before: { guardianId, ...link },
              after: { guardianId, ...patch },
            },
            client,
          );
          return repo.listGuardians(studentId, client);
        },
        actorContext(actor),
      ),

    /** Gỡ PH khỏi HS (xóa mềm liên kết). PH có tài khoản sẽ mất quyền xem HS này ngay. */
    unlinkGuardian: (actor, studentId, guardianId) =>
      withTransaction(
        pool,
        async (client) => {
          await requireAccessible(actor, studentId, client);
          const link = await requireLink(studentId, guardianId, client);
          await repo.unlinkGuardian(link.id, client);
          await audit.record(
            actor,
            'STUDENT_GUARDIAN_UNLINK',
            { entity: 'students', entityId: studentId, before: { guardianId, ...link } },
            client,
          );
          return repo.listGuardians(studentId, client);
        },
        actorContext(actor),
      ),
  };
}

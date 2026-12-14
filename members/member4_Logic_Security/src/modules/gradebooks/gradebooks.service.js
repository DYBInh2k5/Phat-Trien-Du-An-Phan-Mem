import { isManager } from '../../common/auth/permissions.js';
import { Errors } from '../../common/errors/app-error.js';
import { buildMeta, toOffset } from '../../common/http/pagination.js';
import { actorContext, withTransaction } from '../../db/transaction.js';
import { classifyAcademicResult } from '../academic/domain/index.js';
import { assertRosterMembers } from '../academic/roster.js';
import { assertYearOpen } from '../academic/year-guard.js';
import { NO_NOTIFIER } from '../notifications/notifications.module.js';

/** BR-05: sửa điểm sau khi sổ đã duyệt cần lý do >= 20 ký tự (khớp trigger score_entries_guard). */
export const POST_APPROVAL_REASON_MIN = 20;
/** Trả sổ / mở khóa cần lý do >= 10 ký tự (khớp trigger gradebooks_guard_transition). */
export const WORKFLOW_REASON_MIN = 10;

/** Sổ điểm đã BGH duyệt => điểm được công bố cho HS/PH. */
const PUBLISHED_STATUSES = new Set(['APPROVED', 'LOCKED']);

export function createGradebooksService({
  pool,
  gradebooksRepository: repo,
  alertsRepository,
  catalogRepository,
  studentsService,
  scope,
  audit,
  notifier = NO_NOTIFIER,
}) {
  async function requireGradebook(id, client, options) {
    const gradebook = await repo.findById(id, client, options);
    if (!gradebook) {
      throw Errors.notFound('Sổ điểm');
    }
    return gradebook;
  }

  const keyOf = (gradebook) => ({
    classId: gradebook.class.id,
    subjectId: gradebook.subject.id,
    semesterId: gradebook.semester.id,
  });

  /** PBI-56: GV chỉ thao tác sổ điểm của lớp + môn + học kỳ được phân công. */
  async function assertCanEdit(actor, gradebook, client) {
    if (isManager(actor) || (await scope.isAssignedTeacher(actor, keyOf(gradebook), client))) {
      return;
    }
    throw Errors.forbidden('Bạn không được phân công dạy môn này ở lớp này');
  }

  /** KAN-233: GVBM chỉ xem sổ đúng lớp + môn + học kỳ được phân công; GVCN xem mọi môn của lớp. */
  async function assertCanView(actor, gradebook, client) {
    if (!(await scope.canViewGradebook(actor, keyOf(gradebook), client))) {
      throw Errors.forbidden('Bạn không được phân công dạy môn này ở lớp này');
    }
  }

  function assertReason(reason, min) {
    if (!reason || reason.trim().length < min) {
      throw Errors.reasonRequired(min);
    }
  }

  /** Chuyển trạng thái; trigger DB ghi audit + điền *_at/*_by bằng ngữ cảnh actor/reason. */
  function transition(
    actor,
    id,
    { from, to, reason = null, check, after, allowClosedYear = false },
  ) {
    return withTransaction(
      pool,
      async (client) => {
        const gradebook = await requireGradebook(id, client, { forUpdate: true });
        await check(gradebook, client);
        if (!allowClosedYear) {
          await assertYearOpen(client, { classId: gradebook.class.id });
        }
        if (gradebook.status !== from || !(await repo.transition(id, from, to, client))) {
          throw Errors.invalidState(
            `Sổ điểm đang ở trạng thái ${gradebook.status}, cần ${from} để chuyển sang ${to}`,
          );
        }
        if (after) {
          await after(gradebook, client);
        }
        return repo.findById(id, client);
      },
      actorContext(actor, reason),
    );
  }

  return {
    async list(actor, query) {
      const { items, total } = await repo.list({
        ...query,
        viewerUserId: isManager(actor) ? null : actor.id,
        offset: toOffset(query),
      });
      return { items, meta: buildMeta(query, total) };
    },

    create: (actor, input) =>
      withTransaction(
        pool,
        async (client) => {
          if (!isManager(actor) && !(await scope.isAssignedTeacher(actor, input, client))) {
            throw Errors.forbidden('Bạn không được phân công dạy môn này ở lớp này');
          }
          await assertYearOpen(client, { classId: input.classId });
          const id = await repo.create(input, client);
          if (!id) {
            throw Errors.notFound('Lớp');
          }
          await audit.record(
            actor,
            'GRADEBOOK_CREATE',
            { entity: 'gradebooks', entityId: id, after: input },
            client,
          );
          return repo.findById(id, client);
        },
        actorContext(actor),
      ),

    async get(actor, id) {
      const gradebook = await requireGradebook(id);
      await assertCanView(actor, gradebook);
      const [roster, entries, averages] = await Promise.all([
        repo.listRoster(gradebook.class.id),
        repo.listEntries(id),
        repo.listAverages(id),
      ]);
      const students = roster.map((student) => ({
        ...student,
        entries: entries.filter((entry) => entry.enrollmentId === student.enrollmentId),
        result: averages.get(student.enrollmentId) ?? null,
      }));
      return { ...gradebook, students };
    },

    async history(actor, id) {
      const gradebook = await requireGradebook(id);
      await assertCanView(actor, gradebook);
      return repo.history(id);
    },

    /**
     * Nhập/sửa điểm hàng loạt. DRAFT: tự do; APPROVED: bắt buộc lý do >= 20 (BR-05, ghi audit);
     * SUBMITTED/LOCKED: không được sửa.
     */
    async saveScores(actor, id, { entries, reason }) {
      const gradebook = await requireGradebook(id);
      await assertCanEdit(actor, gradebook);
      if (gradebook.status === 'SUBMITTED' || gradebook.status === 'LOCKED') {
        throw Errors.invalidState(`Sổ điểm đang ở trạng thái ${gradebook.status}, không được sửa`);
      }
      if (gradebook.status === 'APPROVED') {
        assertReason(reason, POST_APPROVAL_REASON_MIN);
      }
      const mode = gradebook.subject.evaluationMode;
      const wrongMode = entries.find(
        (entry) =>
          !entry.remove &&
          (mode === 'SCORE' ? entry.score === undefined : entry.commentResult === undefined),
      );
      if (wrongMode) {
        throw Errors.validation([
          {
            in: 'body',
            field: 'entries',
            message:
              mode === 'SCORE'
                ? 'Môn cho điểm: mỗi đầu điểm cần "score"'
                : 'Môn đánh giá bằng nhận xét: mỗi đầu điểm cần "commentResult"',
          },
        ]);
      }
      return withTransaction(
        pool,
        async (client) => {
          // Khóa dòng sổ điểm để không đua với submit/lock đồng thời.
          const current = await requireGradebook(id, client, { forUpdate: true });
          if (current.status !== gradebook.status) {
            throw Errors.invalidState('Trạng thái sổ điểm vừa thay đổi, vui lòng tải lại');
          }
          await assertYearOpen(client, { classId: gradebook.class.id });
          await assertRosterMembers(
            client,
            gradebook.class.id,
            entries
              .map((e, i) => ({
                enrollmentId: e.enrollmentId,
                field: `entries[${i}].enrollmentId`,
                remove: e.remove,
              }))
              .filter((e) => !e.remove),
          );
          for (const entry of entries) {
            if (entry.remove) {
              await repo.removeEntry({ gradebookId: id, entry }, client);
            } else {
              await repo.upsertEntry(
                { gradebookId: id, classId: gradebook.class.id, actorId: actor.id, entry },
                client,
              );
            }
          }
          if (gradebook.status === 'DRAFT') {
            await audit.record(
              actor,
              'GRADE_SAVE',
              { entity: 'gradebooks', entityId: id, after: { count: entries.length } },
              client,
            );
          }
          return null;
        },
        actorContext(actor, reason ?? null),
      ).then(() => this.get(actor, id));
    },

    submit: (actor, id) =>
      transition(actor, id, {
        from: 'DRAFT',
        to: 'SUBMITTED',
        check: (gradebook, client) => assertCanEdit(actor, gradebook, client),
        after: (_gradebook, client) => notifier.gradebookPending(actor, client),
      }),

    approve: (actor, id) =>
      transition(actor, id, {
        from: 'SUBMITTED',
        to: 'APPROVED',
        check: async () => {},
        after: (gradebook, client) => notifier.gradebookApproved(actor, gradebook, client),
      }),

    /** BGH trả sổ về DRAFT kèm lý do và gửi thông báo cho GV (PBI-65). */
    reject(actor, id, { reason }) {
      assertReason(reason, WORKFLOW_REASON_MIN);
      return transition(actor, id, {
        from: 'SUBMITTED',
        to: 'DRAFT',
        reason,
        check: async () => {},
        after: async (gradebook, client) => {
          const recipients = new Set(await repo.assignedTeacherUserIds(keyOf(gradebook), client));
          if (gradebook.submittedBy) {
            recipients.add(gradebook.submittedBy);
          }
          await alertsRepository.create(
            {
              alertType: 'GRADEBOOK_REJECTED',
              severity: 'WARNING',
              title: `Sổ điểm ${gradebook.subject.name} lớp ${gradebook.class.name} bị trả lại`,
              message: reason,
              relatedEntityTable: 'gradebooks',
              relatedEntityId: gradebook.id,
              details: { semester: gradebook.semester.code, schoolYear: gradebook.schoolYear.code },
              createdBy: actor.id,
              recipientIds: [...recipients],
            },
            client,
          );
        },
      });
    },

    /** Khóa sổ: ADMIN/BGH hoặc GVCN của lớp (PBI-45). Trigger DB chụp ĐTBmhk vào subject_term_results. */
    lock: (actor, id) =>
      transition(actor, id, {
        from: 'APPROVED',
        to: 'LOCKED',
        // Chốt sổ cuối năm vẫn được làm sau khi năm đã đóng (chỉ khóa thêm, không đổi điểm).
        allowClosedYear: true,
        check: async (gradebook, client) => {
          if (
            !isManager(actor) &&
            !(await scope.isHomeroomTeacher(actor, gradebook.class.id, client))
          ) {
            throw Errors.forbidden('Chỉ BGH hoặc GVCN của lớp được khóa sổ');
          }
        },
      }),

    unlock(actor, id, { reason }) {
      assertReason(reason, WORKFLOW_REASON_MIN);
      return transition(actor, id, {
        from: 'LOCKED',
        to: 'APPROVED',
        reason,
        check: async () => {},
        after: async (gradebook, client) =>
          notifier.gradebookUnlocked(
            actor,
            gradebook,
            await repo.assignedTeacherUserIds(keyOf(gradebook), client),
            client,
          ),
      });
    },

    /** Bảng điểm 1 học sinh / học kỳ + kết quả học tập theo TT22 (PBI-40: chống BOLA). */
    async studentGrades(actor, studentId, { semesterId }) {
      const student = await studentsService.requireAccessible(actor, studentId);
      const semester = await catalogRepository.findSemester(semesterId);
      if (!semester) {
        throw Errors.notFound('Học kỳ');
      }
      const all = await repo.studentSemesterGrades(studentId, semesterId);
      // HS/PH chỉ thấy điểm của sổ đã được BGH duyệt. Môn chưa duyệt vẫn liệt kê (biết là còn thiếu)
      // nhưng ẩn điểm => học lực chỉ xếp khi mọi môn đã công bố, không xếp trên một phần số môn.
      // KAN-233: GVBM chỉ thấy điểm chưa công bố của môn mình dạy; GVCN/BGH thấy mọi môn.
      const staffSubjects = await scope.staffSubjectIds(actor, { studentId, semesterId });
      const subjects = all.map((item) => {
        const published = PUBLISHED_STATUSES.has(item.gradebookStatus);
        const staff = staffSubjects === null || staffSubjects.includes(item.subject.id);
        if (staff || published) {
          return { ...item, published };
        }
        return { ...item, published, entries: [], averageScore: null, commentResult: null };
      });
      const scored = subjects.filter((item) => item.subject.evaluationMode === 'SCORE');
      const commented = subjects.filter((item) => item.subject.evaluationMode === 'COMMENT');
      return {
        student: { id: student.id, studentCode: student.studentCode, fullName: student.fullName },
        semester,
        subjects,
        academicResult: classifyAcademicResult({
          scoreAverages: scored.map((item) => item.averageScore),
          commentResults: commented.map((item) => item.commentResult),
        }),
      };
    },
  };
}

import { Errors } from '../../common/errors/app-error.js';
import { actorContext, withTransaction } from '../../db/transaction.js';

export function createCatalogService({ pool, catalogRepository: repo, scope, audit }) {
  /** Ghi + audit trong cùng transaction. */
  const write = (actor, action, entity, fn) =>
    withTransaction(
      pool,
      async (client) => {
        const result = await fn(client);
        await audit.record(
          actor,
          action,
          { entity, entityId: result?.id ?? null, after: result ?? undefined },
          client,
        );
        return result;
      },
      actorContext(actor),
    );

  async function requireSchoolYear(id, client, options) {
    const year = await repo.findSchoolYear(id, client, options);
    if (!year) {
      throw Errors.notFound('Năm học');
    }
    return year;
  }

  async function requireSemester(id, client) {
    const semester = await repo.findSemester(id, client);
    if (!semester) {
      throw Errors.notFound('Học kỳ');
    }
    return semester;
  }

  async function requireSubject(id, client) {
    const subject = await repo.findSubject(id, client);
    if (!subject) {
      throw Errors.notFound('Môn học');
    }
    return subject;
  }

  /** Năm học đã CLOSED là dữ liệu lịch sử: không thêm/sửa/xóa học kỳ, lớp của năm đó. */
  async function requireOpenYear(schoolYearId, client) {
    const year = await requireSchoolYear(schoolYearId, client);
    if (year.status === 'CLOSED') {
      throw Errors.invalidState(`Năm học ${year.code} đã đóng, không thể thay đổi`);
    }
    return year;
  }

  /** Ngày học kỳ phải nằm trong năm học và bắt đầu trước khi kết thúc. */
  function checkSemesterDates(year, startDate, endDate) {
    if (startDate && endDate && startDate >= endDate) {
      throw Errors.badRequest('startDate phải trước endDate');
    }
    for (const date of [startDate, endDate]) {
      if (date && (date < year.startDate || date > year.endDate)) {
        throw Errors.badRequest(
          `Ngày học kỳ phải nằm trong năm học ${year.code} (${year.startDate} → ${year.endDate})`,
        );
      }
    }
  }

  /** Còn dữ liệu tham chiếu => 409 kèm danh sách để người dùng biết phải gỡ gì trước. */
  async function ensureUnused(kind, id, label, client) {
    const usedBy = await repo.usage(kind, id, client);
    if (usedBy.length > 0) {
      throw Errors.invalidState(`Không thể xóa ${label}: đang được dùng bởi ${usedBy.join(', ')}`);
    }
  }

  /** Sửa/xóa + audit (before/after) trong cùng transaction. */
  const change = (actor, fn) => withTransaction(pool, fn, actorContext(actor));

  async function requireClass(classId, client) {
    const klass = await repo.findClass(classId, client);
    if (!klass) {
      throw Errors.notFound('Lớp');
    }
    return klass;
  }

  return {
    listSchoolYears: () => repo.listSchoolYears(),
    createSchoolYear: (actor, input) =>
      write(actor, 'SCHOOL_YEAR_CREATE', 'school_years', (c) => repo.createSchoolYear(input, c)),

    /** Sửa ngày bắt đầu/kết thúc. Năm đã đóng thì không sửa; các học kỳ phải còn nằm trong năm học. */
    updateSchoolYear: (actor, id, patch) =>
      withTransaction(
        pool,
        async (client) => {
          const year = await requireSchoolYear(id, client, { forUpdate: true });
          if (year.status === 'CLOSED') {
            throw Errors.invalidState('Năm học đã đóng, không thể sửa');
          }
          const startDate = patch.startDate ?? year.startDate;
          const endDate = patch.endDate ?? year.endDate;
          if (startDate >= endDate) {
            throw Errors.badRequest('startDate phải trước endDate');
          }
          const outside = (await repo.listSemesters(id, client)).filter(
            (s) => (s.startDate && s.startDate < startDate) || (s.endDate && s.endDate > endDate),
          );
          if (outside.length > 0) {
            throw Errors.invalidState(
              `Học kỳ ${outside.map((s) => s.code).join(', ')} nằm ngoài khoảng ngày mới`,
            );
          }
          const updated = await repo.updateSchoolYearDates(id, patch, client);
          await audit.record(
            actor,
            'SCHOOL_YEAR_UPDATE',
            { entity: 'school_years', entityId: id, before: year, after: updated },
            client,
          );
          return updated;
        },
        actorContext(actor),
      ),

    /**
     * Chuyển năm học: PLANNING -> ACTIVE và năm đang ACTIVE (nếu có) -> CLOSED trong CÙNG transaction.
     * Index uq_school_years_single_active ở DB đảm bảo không bao giờ có 2 năm ACTIVE kể cả khi gọi đồng thời.
     */
    activateSchoolYear: (actor, id) =>
      withTransaction(
        pool,
        async (client) => {
          const current = await repo.findActiveSchoolYear(client, { forUpdate: true });
          const year = await requireSchoolYear(id, client, { forUpdate: true });
          if (year.status === 'ACTIVE') {
            throw Errors.invalidState('Năm học này đang hoạt động');
          }
          if (year.status === 'CLOSED') {
            throw Errors.invalidState('Năm học đã đóng, không thể mở lại');
          }
          if ((await repo.countSemesters(id, client)) === 0) {
            throw Errors.invalidState('Cần tạo ít nhất 1 học kỳ trước khi kích hoạt năm học');
          }
          const closed = current
            ? await repo.setSchoolYearStatus(current.id, 'CLOSED', client)
            : null;
          const activated = await repo.setSchoolYearStatus(id, 'ACTIVE', client);
          await audit.record(
            actor,
            'SCHOOL_YEAR_ACTIVATE',
            {
              entity: 'school_years',
              entityId: id,
              before: { status: year.status, previousActive: current?.code ?? null },
              after: { status: 'ACTIVE', closed: closed?.code ?? null },
            },
            client,
          );
          return { activated, closed };
        },
        actorContext(actor),
      ),

    /** Kết thúc năm học: ACTIVE -> CLOSED (không mở lại được). */
    closeSchoolYear: (actor, id) =>
      withTransaction(
        pool,
        async (client) => {
          const year = await requireSchoolYear(id, client, { forUpdate: true });
          if (year.status !== 'ACTIVE') {
            throw Errors.invalidState(
              `Chỉ đóng được năm học đang hoạt động (hiện tại: ${year.status})`,
            );
          }
          const closed = await repo.setSchoolYearStatus(id, 'CLOSED', client);
          await audit.record(
            actor,
            'SCHOOL_YEAR_CLOSE',
            {
              entity: 'school_years',
              entityId: id,
              before: { status: 'ACTIVE' },
              after: { status: 'CLOSED' },
            },
            client,
          );
          return closed;
        },
        actorContext(actor),
      ),

    listSemesters: (query) => repo.listSemesters(query.schoolYearId),
    createSemester: (actor, input) =>
      write(actor, 'SEMESTER_CREATE', 'semesters', async (client) => {
        const year = await requireOpenYear(input.schoolYearId, client);
        checkSemesterDates(year, input.startDate, input.endDate);
        return repo.createSemester(input, client);
      }),

    updateSemester: (actor, id, patch) =>
      change(actor, async (client) => {
        const before = await requireSemester(id, client);
        const year = await requireOpenYear(before.schoolYearId, client);
        const startDate = patch.startDate === undefined ? before.startDate : patch.startDate;
        const endDate = patch.endDate === undefined ? before.endDate : patch.endDate;
        checkSemesterDates(year, startDate, endDate);
        const after = await repo.updateSemesterDates(id, { startDate, endDate }, client);
        await audit.record(
          actor,
          'SEMESTER_UPDATE',
          { entity: 'semesters', entityId: id, before, after },
          client,
        );
        return after;
      }),

    /** Chỉ xóa học kỳ chưa phát sinh dữ liệu; năm ACTIVE phải còn ít nhất 1 học kỳ. */
    removeSemester: (actor, id) =>
      change(actor, async (client) => {
        const before = await requireSemester(id, client);
        const year = await requireOpenYear(before.schoolYearId, client);
        await ensureUnused('semester', id, `học kỳ ${before.code}`, client);
        if (year.status === 'ACTIVE' && (await repo.countSemesters(year.id, client)) <= 1) {
          throw Errors.invalidState('Năm học đang hoạt động phải còn ít nhất 1 học kỳ');
        }
        await repo.softDeleteSemester(id, client);
        await audit.record(
          actor,
          'SEMESTER_DELETE',
          { entity: 'semesters', entityId: id, before },
          client,
        );
        return null;
      }),

    listSubjects: () => repo.listSubjects(),
    createSubject: (actor, input) =>
      write(actor, 'SUBJECT_CREATE', 'subjects', async (client) => {
        const subject = await repo.createSubject(input, client);
        for (const item of input.gradeLevels ?? []) {
          await repo.upsertGradeSubject({ ...item, subjectId: subject.id }, client);
        }
        return repo.findSubject(subject.id, client);
      }),

    /** Mã môn bất biến. Đổi cách đánh giá (điểm ⇄ nhận xét) khi đã có sổ điểm => 409. */
    updateSubject: (actor, id, patch) =>
      change(actor, async (client) => {
        const before = await requireSubject(id, client);
        if (patch.evaluationMode && patch.evaluationMode !== before.evaluationMode) {
          const usedBy = await repo.usage('subject', id, client);
          if (usedBy.includes('sổ điểm')) {
            throw Errors.invalidState('Môn đã có sổ điểm, không thể đổi cách đánh giá');
          }
        }
        await repo.updateSubject(id, patch, client);
        if (patch.gradeLevels) {
          await repo.replaceGradeLevels(id, patch.gradeLevels, client);
          for (const item of patch.gradeLevels) {
            await repo.upsertGradeSubject({ ...item, subjectId: id }, client);
          }
        }
        const after = await repo.findSubject(id, client);
        await audit.record(
          actor,
          'SUBJECT_UPDATE',
          { entity: 'subjects', entityId: id, before, after },
          client,
        );
        return after;
      }),

    removeSubject: (actor, id) =>
      change(actor, async (client) => {
        const before = await requireSubject(id, client);
        await ensureUnused('subject', id, `môn ${before.code}`, client);
        await repo.softDeleteSubject(id, client);
        await audit.record(
          actor,
          'SUBJECT_DELETE',
          { entity: 'subjects', entityId: id, before },
          client,
        );
        return null;
      }),

    listTeachers: () => repo.listTeachers(),

    async listClasses(actor, query) {
      const classIds = query.mine ? await scope.classIds(actor) : null;
      return repo.listClasses({ schoolYearId: query.schoolYearId, classIds });
    },
    getClass: (id) => requireClass(id),
    createClass: (actor, input) =>
      write(actor, 'CLASS_CREATE', 'classes', async (client) => {
        await requireOpenYear(input.schoolYearId, client);
        return repo.findClass(await repo.createClass(input, client), client);
      }),

    /** Đổi khối khi lớp đã có học sinh => 409 (khối quyết định môn học & số tiết). */
    updateClass: (actor, id, patch) =>
      change(actor, async (client) => {
        const before = await requireClass(id, client);
        await requireOpenYear(before.schoolYearId, client);
        if (patch.gradeLevel !== undefined && patch.gradeLevel !== before.gradeLevel) {
          if ((await repo.usage('class', id, client)).length > 0) {
            throw Errors.invalidState('Lớp đã phát sinh dữ liệu, không thể đổi khối');
          }
        }
        await repo.updateClass(id, patch, client);
        const after = await repo.findClass(id, client);
        await audit.record(
          actor,
          'CLASS_UPDATE',
          { entity: 'classes', entityId: id, before, after },
          client,
        );
        return after;
      }),

    removeClass: (actor, id) =>
      change(actor, async (client) => {
        const before = await requireClass(id, client);
        await requireOpenYear(before.schoolYearId, client);
        await ensureUnused('class', id, `lớp ${before.name}`, client);
        await repo.softDeleteClass(id, client);
        await audit.record(
          actor,
          'CLASS_DELETE',
          { entity: 'classes', entityId: id, before },
          client,
        );
        return null;
      }),

    setHomeroom: (actor, classId, { teacherId }) =>
      write(actor, 'HOMEROOM_ASSIGN', 'classes', async (client) => {
        const klass = await requireClass(classId, client);
        await requireOpenYear(klass.schoolYearId, client);
        if (!(await repo.findTeacher(teacherId, client))) {
          throw Errors.notFound('Giáo viên');
        }
        await repo.setHomeroom({ classId, schoolYearId: klass.schoolYearId, teacherId }, client);
        return repo.findClass(classId, client);
      }),

    enroll: (actor, classId, input) =>
      write(actor, 'ENROLLMENT_CREATE', 'enrollments', async (client) => {
        const klass = await requireClass(classId, client);
        await requireOpenYear(klass.schoolYearId, client);
        // Hồ sơ đã xóa mềm / không tồn tại => 404 (trước đây lọt xuống DB thành 409 / 422 khó hiểu).
        if (!(await repo.studentExists(input.studentId, client))) {
          throw Errors.notFound('Học sinh');
        }
        const id = await repo.enroll(
          { ...input, classId, schoolYearId: klass.schoolYearId },
          client,
        );
        return { id, classId, studentId: input.studentId };
      }),

    /** HS của lớp: ADMIN/BGH hoặc GV chủ nhiệm/dạy lớp (chống BOLA). */
    async listClassStudents(actor, classId) {
      await requireClass(classId);
      const allowed = await scope.classIds(actor);
      if (allowed !== null && !allowed.includes(classId)) {
        throw Errors.forbidden('Bạn không phụ trách lớp này');
      }
      return repo.listClassStudents(classId);
    },
  };
}

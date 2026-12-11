import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

describe.skipIf(!hasDatabase)('Catalog, Students, Teaching assignments', () => {
  const h = createHarness();
  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'gv.chi', 'HS001']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  describe('Danh mục', () => {
    let yearId;
    let classId;

    it('năm học / học kỳ', async () => {
      const years = h.expectOk(await h.api('get', '/school-years', { as: 'HS001' }));
      expect(years.map((y) => y.code)).toContain('2025-2026');
      h.expectError(
        await h.api('post', '/school-years', {
          as: 'gv.an',
          body: { code: '2026-2027', startDate: '2026-09-01', endDate: '2027-05-31' },
        }),
        403,
      );
      h.expectError(
        await h.api('post', '/school-years', {
          as: 'bgh.lan',
          body: { code: '2026-2028', startDate: '2026-09-01', endDate: '2027-05-31' },
        }),
        422,
      );
      const year = h.expectOk(
        await h.api('post', '/school-years', {
          as: 'bgh.lan',
          body: { code: '2026-2027', startDate: '2026-09-01', endDate: '2027-05-31' },
        }),
        201,
      );
      yearId = year.id;
      expect(year.status).toBe('PLANNING');
      h.expectError(
        await h.api('post', '/school-years', {
          as: 'bgh.lan',
          body: { code: '2026-2027', startDate: '2026-09-01', endDate: '2027-05-31' },
        }),
        409,
      );
      const sem = h.expectOk(
        await h.api('post', '/semesters', {
          as: 'bgh.lan',
          body: { schoolYearId: yearId, termNo: 1, startDate: '2026-09-01', endDate: '2027-01-15' },
        }),
        201,
      );
      expect(sem.termNo).toBe(1);
      const sems = h.expectOk(
        await h.api('get', '/semesters', { as: 'gv.an', query: { schoolYearId: yearId } }),
      );
      expect(sems).toHaveLength(1);
      h.expectError(
        await h.api('post', '/semesters', {
          as: 'bgh.lan',
          body: { schoolYearId: h.ids.HS001, termNo: 2 },
        }),
        404, // năm học không tồn tại
      );
    });

    it('môn học kèm số tiết theo khối', async () => {
      const subject = h.expectOk(
        await h.api('post', '/subjects', {
          as: 'bgh.lan',
          body: {
            code: 'robot',
            name: 'Robotics',
            gradeLevels: [{ gradeLevel: 10, periodsPerYear: 70 }],
          },
        }),
        201,
      );
      expect(subject).toMatchObject({ code: 'ROBOT', evaluationMode: 'SCORE' });
      const list = h.expectOk(await h.api('get', '/subjects', { as: 'gv.an' }));
      expect(list.find((s) => s.code === 'ROBOT').gradeLevels).toEqual([
        { gradeLevel: 10, periodsPerYear: 70 },
      ]);
      h.expectError(
        await h.api('post', '/subjects', { as: 'bgh.lan', body: { code: 'ROBOT', name: 'Trùng' } }),
        409,
      );
    });

    it('lớp, GVCN, xếp lớp', async () => {
      const klass = h.expectOk(
        await h.api('post', '/classes', {
          as: 'bgh.lan',
          body: { schoolYearId: h.ids.year, gradeLevel: 11, name: '11B1', room: 'P201' },
        }),
        201,
      );
      classId = klass.id;
      h.expectError(
        await h.api('post', '/classes', {
          as: 'bgh.lan',
          body: { schoolYearId: h.ids.year, gradeLevel: 11, name: '11B1' },
        }),
        409,
      );
      h.expectError(
        await h.api('put', `/classes/${classId}/homeroom`, {
          as: 'gv.an',
          body: { teacherId: h.ids['teacher:gv.chi'] },
        }),
        403,
      );
      const withHomeroom = h.expectOk(
        await h.api('put', `/classes/${classId}/homeroom`, {
          as: 'bgh.lan',
          body: { teacherId: h.ids['teacher:gv.chi'] },
        }),
      );
      expect(withHomeroom.homeroomTeacher.fullName).toBe('Đỗ Thị Chi');
      // Một GV chỉ chủ nhiệm 1 lớp / năm học: gv.an đang chủ nhiệm 10A1
      h.expectError(
        await h.api('put', `/classes/${classId}/homeroom`, {
          as: 'bgh.lan',
          body: { teacherId: h.ids['teacher:gv.an'] },
        }),
        409,
      );

      const student = h.expectOk(
        await h.api('post', '/students', {
          as: 'bgh.lan',
          body: {
            studentCode: 'hs010',
            fullName: 'Trần Văn Mới',
            gender: 'NAM',
            dateOfBirth: '2009-05-05',
          },
        }),
        201,
      );
      h.expectOk(
        await h.api('post', `/classes/${classId}/enrollments`, {
          as: 'bgh.lan',
          body: { studentId: student.id, enrolledOn: '2025-09-05' },
        }),
        201,
      );
      h.expectError(
        await h.api('post', `/classes/${classId}/enrollments`, {
          as: 'bgh.lan',
          body: { studentId: student.id },
        }),
        409,
      );
      const roster = h.expectOk(
        await h.api('get', `/classes/${classId}/students`, { as: 'gv.chi' }),
      );
      expect(roster.map((s) => s.studentCode)).toEqual(['HS010']);

      const detail = h.expectOk(await h.api('get', `/classes/${classId}`, { as: 'HS001' }));
      expect(detail).toMatchObject({ name: '11B1', room: 'P201' });
      h.expectError(await h.api('get', `/classes/${h.ids.HS001}`, { as: 'HS001' }), 404);
      const list = h.expectOk(
        await h.api('get', '/classes', { as: 'bgh.lan', query: { schoolYearId: h.ids.year } }),
      );
      expect(list.map((c) => c.name)).toEqual(['10A1', '10A2', '11B1']);
      const teachers = h.expectOk(await h.api('get', '/teachers', { as: 'gv.an' }));
      expect(teachers).toHaveLength(3);
      h.expectError(await h.api('get', '/teachers', { as: 'HS001' }), 403);
    });
  });

  describe('Học sinh', () => {
    let student;

    it('CRUD + validate + xóa mềm', async () => {
      h.expectError(
        await h.api('post', '/students', {
          as: 'gv.an',
          body: { studentCode: 'HS099', fullName: 'A' },
        }),
        403,
      );
      h.expectError(
        await h.api('post', '/students', {
          as: 'bgh.lan',
          body: { studentCode: 'HS099', fullName: 'A', photoUrl: 'ftp://x' },
        }),
        422,
      );
      student = h.expectOk(
        await h.api('post', '/students', {
          as: 'bgh.lan',
          body: { studentCode: 'HS099', fullName: 'Lý Thu Hà', nationalId: '001234567890' },
        }),
        201,
      );
      h.expectError(
        await h.api('post', '/students', {
          as: 'bgh.lan',
          body: { studentCode: 'HS099', fullName: 'B' },
        }),
        409,
      );
      const updated = h.expectOk(
        await h.api('patch', `/students/${student.id}`, {
          as: 'bgh.lan',
          body: { address: 'Hà Nội', photoUrl: 'https://cdn.example.com/hs099.jpg' },
        }),
      );
      expect(updated).toMatchObject({
        address: 'Hà Nội',
        photoUrl: 'https://cdn.example.com/hs099.jpg',
      });
      h.expectError(
        await h.api('patch', `/students/${h.ids.year}`, { as: 'bgh.lan', body: { address: 'x' } }),
        404,
      );

      const guardians = h.expectOk(
        await h.api('post', `/students/${student.id}/guardians`, {
          as: 'bgh.lan',
          body: {
            fullName: 'Lý Văn Bố',
            phone: '0933333333',
            relationship: 'CHA',
            isPrimaryContact: true,
          },
        }),
        201,
      );
      expect(guardians).toEqual([
        expect.objectContaining({ fullName: 'Lý Văn Bố', relationship: 'CHA' }),
      ]);
      // Upsert theo SĐT: cùng phụ huynh gắn cho HS khác
      h.expectOk(
        await h.api('post', `/students/${h.ids.HS002}/guardians`, {
          as: 'bgh.lan',
          body: { fullName: 'Lý Văn Bố', phone: '0933333333', relationship: 'KHAC' },
        }),
        201,
      );
      const count = await h.one(
        "SELECT count(*)::int AS n FROM guardians WHERE phone = '0933333333'",
      );
      expect(count.n).toBe(1);

      const search = h.expectOk(
        await h.api('get', '/students', {
          as: 'bgh.lan',
          query: { q: 'thu hà', sort: '-fullName' },
        }),
      );
      expect(search.map((s) => s.studentCode)).toEqual(['HS099']);
      const byClass = h.expectOk(
        await h.api('get', '/students', { as: 'bgh.lan', query: { classId: h.ids['10A1'] } }),
      );
      expect(byClass).toHaveLength(2);

      h.expectOk(await h.api('delete', `/students/${student.id}`, { as: 'bgh.lan' }));
      h.expectError(await h.api('get', `/students/${student.id}`, { as: 'bgh.lan' }), 404);
      h.expectError(await h.api('delete', `/students/${student.id}`, { as: 'bgh.lan' }), 404);
    });
  });

  describe('Phân công giảng dạy (PBI-56)', () => {
    let assignment;

    it('BGH phân công; GV chỉ xem của mình; trùng => 409; xóa mềm', async () => {
      const body = {
        teacherId: h.ids['teacher:gv.chi'],
        classId: h.ids['10A2'],
        subjectId: h.ids.MATH,
        semesterId: h.ids.hk1,
      };
      assignment = h.expectOk(
        await h.api('post', '/teaching-assignments', { as: 'bgh.lan', body }),
        201,
      );
      expect(assignment).toMatchObject({
        teacher: { id: h.ids['teacher:gv.chi'] },
        class: { name: '10A2' },
      });
      h.expectError(await h.api('post', '/teaching-assignments', { as: 'bgh.lan', body }), 409);
      h.expectError(
        await h.api('post', '/teaching-assignments', {
          as: 'bgh.lan',
          body: { ...body, teacherId: h.ids.HS001 },
        }),
        422,
      );

      const mine = h.expectOk(await h.api('get', '/teaching-assignments', { as: 'gv.chi' }));
      expect(mine).toHaveLength(1);
      const all = h.expectOk(
        await h.api('get', '/teaching-assignments', {
          as: 'bgh.lan',
          query: { classId: h.ids['10A1'], semesterId: h.ids.hk1 },
        }),
      );
      expect(all).toHaveLength(3);
      h.expectError(await h.api('get', '/teaching-assignments', { as: 'HS001' }), 403);

      // gv.chi giờ thấy HS lớp 10A2 và mở được sổ điểm môn Toán lớp 10A2
      const students = h.expectOk(await h.api('get', '/students', { as: 'gv.chi' }));
      // HS010 thuộc 11B1 do gv.chi chủ nhiệm
      expect(students.map((s) => s.studentCode)).toEqual(['HS003', 'HS010']);
      h.expectOk(
        await h.api('post', '/gradebooks', {
          as: 'gv.chi',
          body: { classId: h.ids['10A2'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 },
        }),
        201,
      );

      h.expectError(
        await h.api('patch', `/teaching-assignments/${assignment.id}`, {
          as: 'gv.chi',
          body: { teacherId: h.ids['teacher:gv.an'] },
        }),
        403,
      );
      h.expectError(
        await h.api('patch', `/teaching-assignments/${assignment.id}`, {
          as: 'bgh.lan',
          body: {},
        }),
        422,
      );
      const updatedAssignment = h.expectOk(
        await h.api('patch', `/teaching-assignments/${assignment.id}`, {
          as: 'bgh.lan',
          body: { teacherId: h.ids['teacher:gv.an'] },
        }),
      );
      expect(updatedAssignment.teacher.id).toBe(h.ids['teacher:gv.an']);
      // Hoàn tác về gv.chi để giữ nguyên ngữ cảnh kiểm tra xóa mềm bên dưới
      h.expectOk(
        await h.api('patch', `/teaching-assignments/${assignment.id}`, {
          as: 'bgh.lan',
          body: { teacherId: h.ids['teacher:gv.chi'] },
        }),
      );

      h.expectError(
        await h.api('delete', `/teaching-assignments/${assignment.id}`, { as: 'gv.chi' }),
        403,
      );
      h.expectOk(
        await h.api('delete', `/teaching-assignments/${assignment.id}`, { as: 'bgh.lan' }),
      );
      h.expectError(
        await h.api('delete', `/teaching-assignments/${assignment.id}`, { as: 'bgh.lan' }),
        404,
      );
      expect(h.expectOk(await h.api('get', '/teaching-assignments', { as: 'gv.chi' }))).toEqual([]);
    });
  });
});

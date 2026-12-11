import { describe, expect, it } from 'vitest';
import { call, FAKE_ID, fail, ok, uid } from '../lib/client.js';
import { ACCOUNTS } from './02-auth.js';

/** Sửa / xóa danh mục + phụ huynh qua API thật. Chạy TRƯỚC 08 (khi năm demo còn ACTIVE). */
export default () =>
  describe('09. Bảo trì danh mục & phụ huynh', () => {
    const BGH = ACCOUNTS.BGH;
    const s = {};

    it('lớp: tên sắp xếp tự nhiên; sửa; xóa lớp trống; lớp có HS => 409', async () => {
      const year = ok(await call('get', '/school-years', { as: BGH })).find(
        (y) => y.status === 'ACTIVE',
      );
      s.year = year;
      const created = ok(
        await call('post', '/classes', {
          as: BGH,
          body: { schoolYearId: year.id, gradeLevel: 12, name: '12A10' },
        }),
        201,
      );
      ok(
        await call('post', '/classes', {
          as: BGH,
          body: { schoolYearId: year.id, gradeLevel: 12, name: '12A9' },
        }),
        201,
      );
      const names = ok(await call('get', '/classes', { as: BGH, query: { schoolYearId: year.id } }))
        .filter((c) => c.gradeLevel === 12)
        .map((c) => c.name);
      const natural = [...names].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
      expect(names).toEqual(natural);
      expect(names.indexOf('12A9')).toBeLessThan(names.indexOf('12A10'));

      const renamed = ok(
        await call('patch', `/classes/${created.id}`, {
          as: BGH,
          body: { name: '12A11', room: 'P.512' },
        }),
      );
      expect(renamed).toMatchObject({ name: '12A11', room: 'P.512' });
      fail(
        await call('patch', `/classes/${created.id}`, { as: ACCOUNTS.GV, body: { room: 'X' } }),
        403,
      );
      ok(await call('delete', `/classes/${created.id}`, { as: BGH }));
      fail(await call('get', `/classes/${created.id}`, { as: BGH }), 404);

      const busy = ok(
        await call('get', '/classes', { as: BGH, query: { schoolYearId: year.id } }),
      ).find((c) => c.name === '10A1');
      const res = await call('delete', `/classes/${busy.id}`, { as: BGH });
      fail(res, 409, 'INVALID_STATE');
      expect(res.body.error.message).toContain('học sinh');
    });

    it('môn học: tạo → sửa (kể cả danh sách khối) → xóa; môn đang dạy => 409', async () => {
      const code = `E2E${uid()}`.replace(/[^A-Z0-9]/g, '').slice(0, 12);
      const subject = ok(
        await call('post', '/subjects', {
          as: BGH,
          body: {
            code,
            name: `Môn thử ${code}`,
            gradeLevels: [{ gradeLevel: 10, periodsPerYear: 35 }],
          },
        }),
        201,
      );
      const updated = ok(
        await call('patch', `/subjects/${subject.id}`, {
          as: BGH,
          body: {
            evaluationMode: 'COMMENT',
            gradeLevels: [{ gradeLevel: 11, periodsPerYear: 70 }],
          },
        }),
      );
      expect(updated).toMatchObject({ code, evaluationMode: 'COMMENT' });
      expect(updated.gradeLevels).toEqual([{ gradeLevel: 11, periodsPerYear: 70 }]);
      fail(await call('patch', `/subjects/${subject.id}`, { as: BGH, body: { code: 'NEW' } }), 422);
      ok(await call('delete', `/subjects/${subject.id}`, { as: BGH }));
      fail(await call('delete', `/subjects/${subject.id}`, { as: BGH }), 404);

      const taught = ok(
        await call('get', '/teaching-assignments', { as: BGH, query: { limit: 1 } }),
      )[0];
      fail(await call('delete', `/subjects/${taught.subject.id}`, { as: BGH }), 409);
    });

    it('học kỳ: năm PLANNING thêm/sửa/xóa học kỳ; ngoài khoảng năm => 400', async () => {
      const year = ok(
        await call('post', '/school-years', {
          as: BGH,
          body: { code: '2033-2034', startDate: '2033-09-05', endDate: '2034-05-31' },
        }),
        201,
      );
      fail(
        await call('post', '/semesters', {
          as: BGH,
          body: {
            schoolYearId: year.id,
            termNo: 1,
            startDate: '2033-01-01',
            endDate: '2033-12-31',
          },
        }),
        400,
      );
      const hk1 = ok(
        await call('post', '/semesters', {
          as: BGH,
          body: {
            schoolYearId: year.id,
            termNo: 1,
            startDate: '2033-09-05',
            endDate: '2034-01-15',
          },
        }),
        201,
      );
      const moved = ok(
        await call('patch', `/semesters/${hk1.id}`, { as: BGH, body: { endDate: '2034-01-20' } }),
      );
      expect(moved.endDate).toBe('2034-01-20');
      fail(
        await call('patch', `/semesters/${hk1.id}`, { as: BGH, body: { endDate: '2035-01-01' } }),
        400,
      );
      ok(await call('delete', `/semesters/${hk1.id}`, { as: BGH }));
      fail(await call('patch', `/semesters/${FAKE_ID}`, { as: BGH, body: { endDate: null } }), 404);
    });

    it('phụ huynh: sửa hồ sơ; tắt quyền xem => PH mất quyền ngay; bật lại', async () => {
      const me = ok(await call('get', '/auth/me', { as: ACCOUNTS.PH }));
      const childId = me.linkedStudentIds[0];
      expect(childId).toBeTruthy();
      ok(await call('get', `/students/${childId}`, { as: ACCOUNTS.PH }));
      const child = ok(await call('get', `/students/${childId}`, { as: BGH }));
      const guardian = child.guardians.find((g) => g.hasAccount);
      const edited = ok(
        await call('patch', `/guardians/${guardian.id}`, {
          as: BGH,
          body: { occupation: 'Giáo viên' },
        }),
      );
      expect(edited.occupation).toBe('Giáo viên');

      const link = `/students/${childId}/guardians/${guardian.id}`;
      ok(await call('patch', link, { as: BGH, body: { canViewRecords: false } }));
      fail(await call('get', `/students/${childId}`, { as: ACCOUNTS.PH }), 404);
      ok(await call('patch', link, { as: BGH, body: { canViewRecords: true } }));
      ok(await call('get', `/students/${childId}`, { as: ACCOUNTS.PH }));
      fail(await call('delete', `/students/${childId}/guardians/${FAKE_ID}`, { as: BGH }), 404);
      fail(await call('patch', link, { as: ACCOUNTS.PH, body: { canViewRecords: true } }), 403);
    });

    it('hành động chuyển trạng thái chỉ nhận POST (PATCH cũ => 404)', async () => {
      for (const path of [
        `/leave-requests/${FAKE_ID}/review`,
        `/leave-requests/${FAKE_ID}/cancel`,
        `/alerts/${FAKE_ID}/acknowledge`,
        '/alerts/dismiss-all',
      ]) {
        fail(await call('patch', path, { as: BGH, body: {} }), 404, 'NOT_FOUND');
      }
    });
  });

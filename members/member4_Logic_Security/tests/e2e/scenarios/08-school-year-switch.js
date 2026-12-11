import { describe, expect, it } from 'vitest';
import { call, fail, ok } from '../lib/client.js';
import { ACCOUNTS } from './02-auth.js';

/** Chạy SAU các kịch bản nghiệp vụ: chuyển năm học làm mọi lớp năm cũ không còn là "hiện tại". */
export default () =>
  describe('08. Chuyển năm học qua API', () => {
    const BGH = ACCOUNTS.BGH;
    const s = {};

    it('chuẩn bị năm mới (PLANNING) + 2 học kỳ', async () => {
      const years = ok(await call('get', '/school-years', { as: BGH }));
      s.old = years.find((y) => y.status === 'ACTIVE');
      expect(s.old).toBeTruthy();
      s.year = ok(
        await call('post', '/school-years', {
          as: BGH,
          body: { code: '2031-2032', startDate: '2031-09-05', endDate: '2032-05-31' },
        }),
        201,
      );
      expect(s.year.status).toBe('PLANNING');
      fail(
        await call('post', `/school-years/${s.year.id}/activate`, { as: BGH }),
        409,
        'INVALID_STATE',
      );
      for (const [termNo, startDate, endDate] of [
        [1, '2031-09-05', '2032-01-15'],
        [2, '2032-01-16', '2032-05-31'],
      ]) {
        ok(
          await call('post', '/semesters', {
            as: BGH,
            body: { schoolYearId: s.year.id, termNo, startDate, endDate },
          }),
          201,
        );
      }
    });

    it('chỉ ADMIN/BGH được chuyển năm', async () => {
      for (const who of [ACCOUNTS.GV, ACCOUNTS.HS, ACCOUNTS.PH]) {
        fail(await call('post', `/school-years/${s.year.id}/activate`, { as: who }), 403);
      }
    });

    it('kích hoạt: năm cũ tự đóng; dashboard phản ánh năm mới chưa có lớp', async () => {
      const before = ok(await call('get', '/dashboard/bgh', { as: BGH }));
      expect(before.currentClasses).toBeGreaterThan(0);
      const result = ok(await call('post', `/school-years/${s.year.id}/activate`, { as: BGH }));
      expect(result.activated.status).toBe('ACTIVE');
      expect(result.closed).toMatchObject({ id: s.old.id, status: 'CLOSED' });
      const after = ok(await call('get', '/dashboard/bgh', { as: BGH }));
      expect(after.currentClasses).toBe(0);
      const years = ok(await call('get', '/school-years', { as: ACCOUNTS.HS }));
      expect(years.filter((y) => y.status === 'ACTIVE').map((y) => y.id)).toEqual([s.year.id]);
    });

    it('năm đã đóng: không mở lại, không sửa ngày', async () => {
      fail(await call('post', `/school-years/${s.old.id}/activate`, { as: BGH }), 409);
      fail(
        await call('patch', `/school-years/${s.old.id}`, {
          as: BGH,
          body: { endDate: '2026-06-30' },
        }),
        409,
      );
    });

    it('audit ghi lại việc chuyển năm', async () => {
      const logs = ok(
        await call('get', '/audit-logs', {
          as: ACCOUNTS.ADMIN,
          query: { action: 'SCHOOL_YEAR_ACTIVATE' },
        }),
      );
      expect(logs.some((l) => l.entityId === s.year.id)).toBe(true);
    });
  });

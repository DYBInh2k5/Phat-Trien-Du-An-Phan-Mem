import { describe, expect, it } from 'vitest';
import { call, ok, uid } from '../lib/client.js';
import { ACCOUNTS } from './02-auth.js';

const p95 = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.95)];

/** Bắn n request song song, theo từng đợt `wave` để mô phỏng tải thực tế. */
async function burst(n, wave, make) {
  const results = [];
  for (let i = 0; i < n; i += wave) {
    results.push(
      ...(await Promise.all(Array.from({ length: Math.min(wave, n - i) }, (_, k) => make(i + k)))),
    );
  }
  return results;
}

export default () =>
  describe('06. Đồng thời & tải', () => {
    const BGH = ACCOUNTS.BGH;
    const ctx = {};

    it('300 request đọc song song (đợt 50) nhiều vai trò: 0 lỗi, p95 < 500ms (pool DB chỉ 10 kết nối)', async () => {
      const plan = [
        [BGH, '/students'],
        [BGH, '/dashboard/bgh'],
        [ACCOUNTS.GV, '/gradebooks'],
        [ACCOUNTS.GV, '/dashboard/gvcn'],
        [ACCOUNTS.HS, '/auth/me'],
        [ACCOUNTS.PH, '/leave-requests'],
      ];
      const results = await burst(300, 50, (i) => {
        const [as, path] = plan[i % plan.length];
        return call('get', path, { as });
      });
      const statuses = new Set(results.map((r) => r.status));
      expect([...statuses]).toEqual([200]);
      const latency = p95(results.map((r) => r.ms));
      expect(latency, `p95 ${latency.toFixed(1)}ms`).toBeLessThan(500);
    });

    it('5 request tạo CÙNG mã học sinh cùng lúc: đúng 1 thành công, còn lại 409 (không 500)', async () => {
      const code = `R${uid()}`;
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          call('post', '/students', { as: BGH, body: { studentCode: code, fullName: 'Đua Mã' } }),
        ),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
      ctx.student = results.find((r) => r.status === 201).data.id;
    });

    it('5 request xếp cùng 1 học sinh vào lớp cùng lúc: đúng 1 thành công', async () => {
      const classes = ok(await call('get', '/classes', { as: BGH }));
      ctx.class = classes.find((c) => c.name === '10A1').id;
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          call('post', `/classes/${ctx.class}/enrollments`, {
            as: BGH,
            body: { studentId: ctx.student },
          }),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.every((r) => r.status === 201 || r.status === 409)).toBe(true);
    });

    it('5 request tạo cùng môn / cùng năm học cùng lúc: đúng 1 thành công', async () => {
      const code = `RACE${uid()}`.slice(0, 20);
      const subjects = await Promise.all(
        Array.from({ length: 5 }, () =>
          call('post', '/subjects', { as: BGH, body: { code, name: 'Đua' } }),
        ),
      );
      expect(subjects.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
      const years = await Promise.all(
        Array.from({ length: 5 }, () =>
          call('post', '/school-years', {
            as: BGH,
            body: { code: '2050-2051', startDate: '2050-09-01', endDate: '2051-05-31' },
          }),
        ),
      );
      expect(years.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    });

    it('điểm danh cùng buổi gửi 5 lần song song: không lỗi, không nhân bản bản ghi', async () => {
      const roster = ok(await call('get', `/classes/${ctx.class}/students`, { as: BGH }));
      const records = roster.map((r, i) => ({
        enrollmentId: r.enrollmentId,
        status: i % 2 ? 'LATE' : 'PRESENT',
      }));
      const body = { classId: ctx.class, date: '2025-12-02', session: 'CHIEU', records };
      const results = await Promise.all(
        Array.from({ length: 5 }, () => call('post', '/attendance', { as: BGH, body })),
      );
      expect(results.every((r) => r.status === 200)).toBe(true);
      const rows = ok(
        await call('get', '/attendance', {
          as: BGH,
          query: { classId: ctx.class, from: '2025-12-02', to: '2025-12-02' },
        }),
      );
      expect(rows).toHaveLength(records.length);
    });

    it('5 người duyệt cùng 1 đơn nghỉ: đúng 1 lần duyệt được ghi nhận', async () => {
      const hs = ok(await call('get', '/auth/me', { as: ACCOUNTS.HS }));
      const leave = ok(
        await call('post', '/leave-requests', {
          as: ACCOUNTS.HS,
          body: {
            studentId: hs.linkedStudentIds[0],
            fromDate: '2025-12-08',
            toDate: '2025-12-08',
            reason: 'Đi khám răng',
          },
        }),
        201,
      );
      const results = await Promise.all(
        [BGH, BGH, ACCOUNTS.GV, ACCOUNTS.GV, ACCOUNTS.ADMIN].map((as) =>
          call('post', `/leave-requests/${leave.id}/review`, {
            as,
            body: { decision: 'APPROVED' },
          }),
        ),
      );
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.every((r) => r.status === 200 || r.status === 409)).toBe(true);
    });

    it('server vẫn khỏe sau toàn bộ đợt tải', async () => {
      const health = ok(await call('get', '/health'));
      expect(health.database).toBe('up');
    });
  });

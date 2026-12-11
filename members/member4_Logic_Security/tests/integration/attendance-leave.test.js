import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

describe.skipIf(!hasDatabase)('Attendance, leave requests, dashboard', () => {
  const h = createHarness();
  let leave;

  beforeAll(async () => {
    await h.start();
    for (const u of [
      'admin',
      'bgh.lan',
      'gv.an',
      'gv.binh',
      'gv.chi',
      'HS001',
      'HS003',
      'ph.huong',
    ]) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  describe('Đơn xin nghỉ', () => {
    it('PH gửi đơn cho con; gửi cho HS khác => 404; ngày sai => 422', async () => {
      const body = {
        studentId: h.ids.HS001,
        fromDate: '2025-10-06',
        toDate: '2025-10-07',
        fromSession: 'SANG',
        reason: 'Đi khám răng định kỳ',
        attachmentUrl: 'https://cdn.example.com/giay-kham.jpg',
      };
      leave = h.expectOk(await h.api('post', '/leave-requests', { as: 'ph.huong', body }), 201);
      expect(leave).toMatchObject({ status: 'PENDING', studentCode: 'HS001' });
      h.expectError(
        await h.api('post', '/leave-requests', {
          as: 'ph.huong',
          body: { ...body, studentId: h.ids.HS003 },
        }),
        404,
      );
      h.expectError(
        await h.api('post', '/leave-requests', {
          as: 'ph.huong',
          body: { ...body, toDate: '2025-10-01' },
        }),
        422,
      );
      h.expectError(await h.api('post', '/leave-requests', { as: 'gv.an', body }), 403);
    });

    it('PBI-40: HS/PH chỉ thấy đơn của mình; GV thấy HS lớp mình', async () => {
      h.expectOk(
        await h.api('post', '/leave-requests', {
          as: 'HS003',
          body: {
            studentId: h.ids.HS003,
            fromDate: '2025-10-08',
            toDate: '2025-10-08',
            reason: 'Việc gia đình',
          },
        }),
        201,
      );
      const hs1 = h.expectOk(await h.api('get', '/leave-requests', { as: 'HS001' }));
      expect(hs1.map((l) => l.studentCode)).toEqual(['HS001']);
      const hs3 = h.expectOk(await h.api('get', '/leave-requests', { as: 'HS003' }));
      expect(hs3.map((l) => l.studentCode)).toEqual(['HS003']);
      const gv = h.expectOk(
        await h.api('get', '/leave-requests', { as: 'gv.an', query: { status: 'PENDING' } }),
      );
      expect(gv.map((l) => l.studentCode)).toEqual(['HS001']);
      const bgh = h.expectOk(await h.api('get', '/leave-requests', { as: 'bgh.lan' }));
      expect(bgh).toHaveLength(2);
    });

    it('Duyệt đơn: chỉ GVCN của HS hoặc BGH; từ chối cần ghi chú', async () => {
      h.expectError(
        await h.api('post', `/leave-requests/${leave.id}/review`, {
          as: 'gv.binh',
          body: { decision: 'APPROVED' },
        }),
        403,
      );
      h.expectError(
        await h.api('post', `/leave-requests/${leave.id}/review`, {
          as: 'gv.an',
          body: { decision: 'REJECTED' },
        }),
        400,
        'REASON_REQUIRED',
      );
      const approved = h.expectOk(
        await h.api('post', `/leave-requests/${leave.id}/review`, {
          as: 'gv.an',
          body: { decision: 'APPROVED', note: 'Đồng ý' },
        }),
      );
      expect(approved).toMatchObject({ status: 'APPROVED', reviewedBy: h.ids['user:gv.an'] });
      h.expectError(
        await h.api('post', `/leave-requests/${leave.id}/review`, {
          as: 'bgh.lan',
          body: { decision: 'APPROVED' },
        }),
        409,
      );
      h.expectError(
        await h.api('post', `/leave-requests/${h.ids.HS001}/review`, {
          as: 'bgh.lan',
          body: { decision: 'APPROVED' },
        }),
        404,
      );
    });

    it('Hủy đơn: chỉ người gửi, chỉ khi PENDING', async () => {
      const other = h.expectOk(
        await h.api('post', '/leave-requests', {
          as: 'ph.huong',
          body: {
            studentId: h.ids.HS001,
            fromDate: '2025-11-01',
            toDate: '2025-11-01',
            reason: 'Về quê có việc',
          },
        }),
        201,
      );
      h.expectError(
        await h.api('post', `/leave-requests/${other.id}/cancel`, { as: 'HS001' }),
        403,
      );
      const cancelled = h.expectOk(
        await h.api('post', `/leave-requests/${other.id}/cancel`, { as: 'ph.huong' }),
      );
      expect(cancelled.status).toBe('CANCELLED');
      h.expectError(
        await h.api('post', `/leave-requests/${other.id}/cancel`, { as: 'ph.huong' }),
        409,
      );
    });
  });

  describe('Điểm danh + gợi ý rèn luyện', () => {
    it('GV phụ trách điểm danh lớp; GV khác => 403', async () => {
      const body = {
        classId: h.ids['10A1'],
        date: '2025-10-06',
        records: [
          {
            enrollmentId: h.ids['enrollment:HS001'],
            status: 'ABSENT_EXCUSED',
            leaveRequestId: leave.id,
          },
          { enrollmentId: h.ids['enrollment:HS002'], status: 'LATE', note: 'Trễ 10 phút' },
        ],
      };
      h.expectError(await h.api('post', '/attendance', { as: 'gv.chi', body }), 403);
      h.expectError(await h.api('post', '/attendance', { as: 'HS001', body }), 403);
      expect(h.expectOk(await h.api('post', '/attendance', { as: 'gv.an', body }))).toEqual({
        saved: 2,
      });
      // Ghi lại cùng buổi => cập nhật (không nhân bản)
      h.expectOk(
        await h.api('post', '/attendance', {
          as: 'bgh.lan',
          body: {
            ...body,
            records: [{ enrollmentId: h.ids['enrollment:HS002'], status: 'ABSENT_UNEXCUSED' }],
          },
        }),
      );
      for (const date of ['2025-10-07', '2025-10-08', '2025-10-09']) {
        h.expectOk(
          await h.api('post', '/attendance', {
            as: 'gv.an',
            body: {
              classId: h.ids['10A1'],
              date,
              session: 'CHIEU',
              records: [{ enrollmentId: h.ids['enrollment:HS002'], status: 'ABSENT_UNEXCUSED' }],
            },
          }),
        );
      }
    });

    it('PBI-40: HS chỉ thấy điểm danh của mình', async () => {
      const own = h.expectOk(await h.api('get', '/attendance', { as: 'HS001' }));
      expect(own.map((r) => r.studentCode)).toEqual(['HS001']);
      expect(h.expectOk(await h.api('get', '/attendance', { as: 'HS003' }))).toEqual([]);
      const gv = h.expectOk(
        await h.api('get', '/attendance', {
          as: 'gv.an',
          query: { classId: h.ids['10A1'], from: '2025-10-06', to: '2025-10-06' },
        }),
      );
      expect(gv).toHaveLength(2);
      h.expectError(
        await h.api('get', '/attendance', {
          as: 'gv.an',
          query: { from: '2025-10-09', to: '2025-10-01' },
        }),
        422,
      );
    });

    it('Gợi ý rèn luyện theo chuyên cần (chống BOLA)', async () => {
      const s = h.expectOk(
        await h.api('get', `/students/${h.ids.HS002}/conduct-suggestion`, { as: 'gv.an' }),
      );
      expect(s.attendance).toMatchObject({ unexcused: 4, late: 0 });
      expect(s.suggestedConduct).toBe('KHA');
      const own = h.expectOk(
        await h.api('get', `/students/${h.ids.HS001}/conduct-suggestion`, {
          as: 'ph.huong',
          query: { from: '2025-10-01', to: '2025-10-31' },
        }),
      );
      expect(own.suggestedConduct).toBe('TOT');
      h.expectError(
        await h.api('get', `/students/${h.ids.HS002}/conduct-suggestion`, { as: 'ph.huong' }),
        404,
      );
      h.expectError(
        await h.api('get', `/students/${h.ids.HS001}/conduct-suggestion`, {
          as: 'ph.huong',
          query: { from: '2025-12-01', to: '2025-10-01' },
        }),
        422,
      );
    });
  });

  describe('Dashboard + audit logs', () => {
    it('Dashboard BGH: số liệu toàn trường + hoạt động gần đây', async () => {
      const data = h.expectOk(await h.api('get', '/dashboard/bgh', { as: 'bgh.lan' }));
      expect(data).toMatchObject({
        activeStudents: 3,
        currentClasses: 2,
        teachers: 3,
        pendingLeaveRequests: 1,
      });
      expect(data.recentActivity.length).toBeGreaterThan(0);
    });

    it('Dashboard GVCN: lớp chủ nhiệm', async () => {
      const data = h.expectOk(await h.api('get', '/dashboard/gvcn', { as: 'gv.an' }));
      expect(data.homeroomClasses).toEqual([
        expect.objectContaining({ className: '10A1', students: 2 }),
      ]);
      const none = h.expectOk(await h.api('get', '/dashboard/gvcn', { as: 'gv.chi' }));
      expect(none.homeroomClasses).toEqual([]);
    });

    it('Audit log: lọc + phân trang', async () => {
      const res = await h.api('get', '/audit-logs', {
        as: 'admin',
        query: { action: 'LEAVE_REQUEST_REVIEW', limit: 5 },
      });
      const items = h.expectOk(res);
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        entityTable: 'leave_requests',
        actor: { id: h.ids['user:gv.an'] },
      });
      const byActor = h.expectOk(
        await h.api('get', '/audit-logs', {
          as: 'bgh.lan',
          query: { actorUserId: h.ids['user:ph.huong'], entityTable: 'leave_requests' },
        }),
      );
      expect(byActor.length).toBeGreaterThanOrEqual(2);
      h.expectError(
        await h.api('get', '/audit-logs', { as: 'admin', query: { action: 'drop table' } }),
        422,
      );
    });
  });
});

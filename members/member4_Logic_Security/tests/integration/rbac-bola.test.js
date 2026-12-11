import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/** Tiêu chí nghiệm thu PBI-40 (BOLA/RBAC) và PBI-45 (RBAC route mutation + student_code). */
describe.skipIf(!hasDatabase)('RBAC & BOLA (PBI-40, PBI-45)', () => {
  const h = createHarness();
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

  it('GET /classes và /subjects không có token => 401', async () => {
    h.expectError(await h.api('get', '/classes'), 401, 'UNAUTHENTICATED');
    h.expectError(await h.api('get', '/subjects'), 401, 'UNAUTHENTICATED');
    h.expectOk(await h.api('get', '/subjects', { as: 'HS001' }));
  });

  it('HS/PH/GV gọi dashboard BGH & reports BGH => 403; HS/PH gọi dashboard GVCN => 403', async () => {
    for (const u of ['HS001', 'ph.huong', 'gv.an']) {
      h.expectError(await h.api('get', '/dashboard/bgh', { as: u }), 403, 'FORBIDDEN');
      h.expectError(await h.api('get', '/reports/bgh', { as: u }), 403, 'FORBIDDEN');
      h.expectError(await h.api('get', '/audit-logs', { as: u }), 403, 'FORBIDDEN');
    }
    const report = h.expectOk(
      await h.api('get', '/reports/bgh', { as: 'bgh.lan', query: { semesterId: h.ids.hk1 } }),
    );
    expect(report).toHaveProperty('gradebooksByStatus');
    expect(report).toHaveProperty('submissionRate');
    for (const u of ['HS001', 'ph.huong']) {
      h.expectError(await h.api('get', '/dashboard/gvcn', { as: u }), 403, 'FORBIDDEN');
    }
  });

  it('HS/PH/GV không gọi được route chỉ dành cho BGH (lock-all/approve/teaching-assignments)', async () => {
    const body = {
      teacherId: h.ids['teacher:gv.chi'],
      classId: h.ids['10A1'],
      subjectId: h.ids.MATH,
      semesterId: h.ids.hk1,
    };
    for (const u of ['HS001', 'ph.huong', 'gv.an']) {
      h.expectError(
        await h.api('post', '/teaching-assignments', { as: u, body }),
        403,
        'FORBIDDEN',
      );
      h.expectError(
        await h.api('post', '/gradebooks/lock-all', {
          as: u,
          body: { semesterId: h.ids.hk1 },
        }),
        403,
        'FORBIDDEN',
      );
    }
    const lockRes = h.expectOk(
      await h.api('post', '/gradebooks/lock-all', {
        as: 'bgh.lan',
        body: { semesterId: h.ids.hk1 },
      }),
    );
    expect(lockRes).toMatchObject({ semesterId: h.ids.hk1 });
    expect(typeof lockRes.lockedCount).toBe('number');
  });

  it('HS chỉ thấy chính mình trong GET /students (lọc theo liên kết tài khoản, không theo tên)', async () => {
    const data = h.expectOk(await h.api('get', '/students', { as: 'HS001' }));
    expect(data.map((s) => s.studentCode)).toEqual(['HS001']);
    const other = h.expectOk(await h.api('get', '/students', { as: 'HS003' }));
    expect(other.map((s) => s.studentCode)).toEqual(['HS003']);
  });

  it('PH chỉ thấy con mình; GV thấy HS lớp mình phụ trách; BGH thấy tất cả', async () => {
    const ph = h.expectOk(await h.api('get', '/students', { as: 'ph.huong' }));
    expect(ph.map((s) => s.studentCode)).toEqual(['HS001']);
    const gv = h.expectOk(await h.api('get', '/students', { as: 'gv.an' }));
    expect(gv.map((s) => s.studentCode)).toEqual(['HS001', 'HS002']);
    const gvChi = h.expectOk(await h.api('get', '/students', { as: 'gv.chi' }));
    expect(gvChi).toEqual([]);
    const res = await h.api('get', '/students', { as: 'bgh.lan', query: { limit: 2 } });
    expect(h.expectOk(res)).toHaveLength(2);
    expect(res.body.meta).toMatchObject({ total: 3, totalPages: 2 });
  });

  it('Truy cập hồ sơ học sinh khác (BOLA) => 404', async () => {
    h.expectError(await h.api('get', `/students/${h.ids.HS003}`, { as: 'HS001' }), 404);
    h.expectError(await h.api('get', `/students/${h.ids.HS003}`, { as: 'gv.an' }), 404);
    const own = h.expectOk(await h.api('get', `/students/${h.ids.HS001}`, { as: 'ph.huong' }));
    expect(own.guardians[0]).toMatchObject({ fullName: 'Nguyễn Thị Hương', relationship: 'ME' });
    expect(own.currentClass.className).toBe('10A1');
  });

  it('Hai học sinh trùng tên vẫn chỉ xem đúng điểm của mình (theo student_code)', async () => {
    h.expectError(
      await h.api('get', `/students/${h.ids.HS003}/grades`, {
        as: 'HS001',
        query: { semesterId: h.ids.hk1 },
      }),
      404,
    );
    const own = h.expectOk(
      await h.api('get', `/students/${h.ids.HS001}/grades`, {
        as: 'HS001',
        query: { semesterId: h.ids.hk1 },
      }),
    );
    expect(own.student.studentCode).toBe('HS001');
  });

  it('JWT của HS có studentCode (claim stc)', async () => {
    const payload = JSON.parse(
      Buffer.from(h.tokens.HS001.split('.')[1], 'base64url').toString('utf8'),
    );
    expect(payload.stc).toBe('HS001');
    expect(payload.sub).toBe(h.ids['user:HS001']);
    const me = h.expectOk(await h.api('get', '/auth/me', { as: 'HS001' }));
    expect(me.user.studentCode).toBe('HS001');
    expect(me.linkedStudentIds).toEqual([h.ids.HS001]);
  });

  it('HS gọi POST /leave-requests/:id/review => 403', async () => {
    const created = h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: {
          studentId: h.ids.HS001,
          fromDate: '2025-10-01',
          toDate: '2025-10-02',
          reason: 'Bị sốt cao',
        },
      }),
      201,
    );
    h.expectError(
      await h.api('post', `/leave-requests/${created.id}/review`, {
        as: 'HS001',
        body: { decision: 'APPROVED' },
      }),
      403,
      'FORBIDDEN',
    );
  });

  it('Lớp: GV xem HS lớp mình, không xem lớp khác', async () => {
    const list = h.expectOk(
      await h.api('get', `/classes/${h.ids['10A1']}/students`, { as: 'gv.an' }),
    );
    expect(list).toHaveLength(2);
    h.expectError(
      await h.api('get', `/classes/${h.ids['10A2']}/students`, { as: 'gv.an' }),
      403,
      'FORBIDDEN',
    );
    const mine = h.expectOk(
      await h.api('get', '/classes', { as: 'gv.an', query: { mine: 'true' } }),
    );
    expect(mine.map((c) => c.name)).toEqual(['10A1']);
  });
});

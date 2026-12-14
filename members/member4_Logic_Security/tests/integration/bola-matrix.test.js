import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Ma trận chống BOLA: MỌI tài khoản × MỌI học sinh × MỌI API đọc dữ liệu học sinh.
 * Fixture: 10A1 (GVCN gv.an; gv.an dạy Toán, gv.binh dạy Văn) có HS001, HS002; 10A2 (GVCN gv.binh) có HS003;
 * ph.huong là PH của HS001; gv.chi không phụ trách lớp nào.
 */
const STUDENTS = ['HS001', 'HS002', 'HS003'];
const SEES = {
  admin: STUDENTS,
  'bgh.lan': STUDENTS,
  'gv.an': ['HS001', 'HS002'],
  'gv.binh': STUDENTS, // dạy 10A1 + chủ nhiệm 10A2
  'gv.chi': [],
  HS001: ['HS001'],
  HS003: ['HS003'],
  'ph.huong': ['HS001'],
};
const ACTORS = Object.keys(SEES);
const cells = ACTORS.flatMap((actor) =>
  STUDENTS.map((student) => [actor, student, SEES[actor].includes(student)]),
);

describe.skipIf(!hasDatabase)('Ma trận BOLA: tài khoản × học sinh × API', () => {
  const h = createHarness();

  beforeAll(async () => {
    await h.start();
    for (const u of ACTORS) {
      await h.login(u);
    }
    // Mỗi học sinh có đủ loại dữ liệu: điểm danh, đơn nghỉ, nhật ký rèn luyện.
    for (const [klass, codes] of [
      ['10A1', ['HS001', 'HS002']],
      ['10A2', ['HS003']],
    ]) {
      h.expectOk(
        await h.api('post', '/attendance', {
          as: 'bgh.lan',
          body: {
            classId: h.ids[klass],
            date: '2025-10-20',
            records: codes.map((c) => ({
              enrollmentId: h.ids[`enrollment:${c}`],
              status: 'LATE',
            })),
          },
        }),
      );
    }
    for (const code of STUDENTS) {
      await h.query(
        `INSERT INTO leave_requests (student_id, submitted_by, from_date, to_date, reason)
         VALUES ($1, $2, '2025-10-21', '2025-10-21', 'Việc gia đình')`,
        [h.ids[code], h.ids['user:admin']],
      );
      h.expectOk(
        await h.api('post', '/conduct-records', {
          as: 'bgh.lan',
          body: {
            studentId: h.ids[code],
            semesterId: h.ids.hk1,
            recordDate: '2025-10-20',
            kind: 'NHAN_XET',
            title: `Nhận xét ${code}`,
          },
        }),
        201,
      );
    }
  });
  afterAll(() => h.stop());

  const status = (visible) => (visible ? 200 : 404);

  it.each(cells)('GET /students/{id}: %s xem %s => thấy=%s', async (actor, code, visible) => {
    const res = await h.api('get', `/students/${h.ids[code]}`, { as: actor });
    expect(res.status, JSON.stringify(res.body)).toBe(status(visible));
  });

  it.each(cells)(
    'GET /students/{id}/grades: %s xem %s => thấy=%s',
    async (actor, code, visible) => {
      const res = await h.api('get', `/students/${h.ids[code]}/grades`, {
        as: actor,
        query: { semesterId: h.ids.hk1 },
      });
      expect(res.status, JSON.stringify(res.body)).toBe(status(visible));
    },
  );

  it.each(cells)(
    'GET /students/{id}/conduct-suggestion: %s xem %s => thấy=%s',
    async (actor, code, visible) => {
      const res = await h.api('get', `/students/${h.ids[code]}/conduct-suggestion`, { as: actor });
      expect(res.status, JSON.stringify(res.body)).toBe(status(visible));
    },
  );

  // Danh sách lọc theo studentId: ngoài phạm vi => rỗng (không lỗi, không lộ dữ liệu).
  for (const path of ['/attendance', '/leave-requests', '/conduct-records']) {
    it.each(cells)(
      `GET ${path}?studentId: %s lọc %s => có dữ liệu=%s`,
      async (actor, code, visible) => {
        const items = h.expectOk(
          await h.api('get', path, { as: actor, query: { studentId: h.ids[code] } }),
        );
        expect(items.length > 0, path).toBe(visible);
      },
    );
  }

  it.each(ACTORS)('GET /students: %s chỉ thấy đúng tập học sinh của mình', async (actor) => {
    const items = h.expectOk(await h.api('get', '/students', { as: actor, query: { limit: 100 } }));
    expect(items.map((s) => s.studentCode).sort()).toEqual([...SEES[actor]].sort());
  });

  for (const path of ['/attendance', '/leave-requests', '/conduct-records']) {
    it.each(ACTORS)(
      `GET ${path} (không lọc): %s chỉ nhận dữ liệu của học sinh mình thấy`,
      async (actor) => {
        const items = h.expectOk(await h.api('get', path, { as: actor, query: { limit: 100 } }));
        const codes = new Set(items.map((x) => x.studentCode ?? x.student?.studentCode));
        for (const c of codes) {
          expect(SEES[actor], `${actor} thấy ${c}`).toContain(c);
        }
        expect(codes.size).toBe(SEES[actor].length);
      },
    );
  }

  it.each(cells)('POST /leave-requests: %s gửi cho %s', async (actor, code) => {
    const res = await h.api('post', '/leave-requests', {
      as: actor,
      body: {
        studentId: h.ids[code],
        fromDate: '2025-11-03',
        toDate: '2025-11-03',
        reason: 'Đi khám bệnh',
      },
    });
    const linked = { HS001: ['HS001'], HS003: ['HS003'], 'ph.huong': ['HS001'] }[actor];
    if (!linked) {
      expect(res.status).toBe(403); // cán bộ không gửi đơn
    } else {
      expect(res.status, JSON.stringify(res.body)).toBe(linked.includes(code) ? 201 : 404);
    }
  });

  it.each(cells)('POST /conduct-records: %s ghi cho %s', async (actor, code) => {
    const res = await h.api('post', '/conduct-records', {
      as: actor,
      body: {
        studentId: h.ids[code],
        semesterId: h.ids.hk1,
        recordDate: '2025-10-22',
        kind: 'KHEN_THUONG',
        title: 'Khen thưởng',
      },
    });
    const homeroomOf = { HS001: 'gv.an', HS002: 'gv.an', HS003: 'gv.binh' };
    let expected;
    if (['HS001', 'HS003', 'ph.huong'].includes(actor)) {
      expected = 403; // tầng 1: HS/PH không có quyền ghi
    } else if (['admin', 'bgh.lan'].includes(actor) || homeroomOf[code] === actor) {
      expected = 201;
    } else {
      expected = SEES[actor].includes(code) ? 403 : 404; // thấy nhưng không phải GVCN => 403
    }
    expect(res.status, JSON.stringify(res.body)).toBe(expected);
  });

  it.each([
    ['gv.an', '10A1', 200],
    ['gv.an', '10A2', 403],
    ['gv.binh', '10A1', 200], // dạy Văn 10A1: điểm danh theo lớp, không theo môn
    ['gv.binh', '10A2', 200],
    ['gv.chi', '10A1', 403],
    ['bgh.lan', '10A2', 200],
    ['admin', '10A1', 200],
    ['HS001', '10A1', 403],
    ['ph.huong', '10A1', 403],
  ])('POST /attendance: %s điểm danh lớp %s => %s', async (actor, klass, expected) => {
    const code = klass === '10A1' ? 'HS001' : 'HS003';
    const res = await h.api('post', '/attendance', {
      as: actor,
      body: {
        classId: h.ids[klass],
        date: '2025-10-23',
        records: [{ enrollmentId: h.ids[`enrollment:${code}`], status: 'PRESENT' }],
      },
    });
    expect(res.status, JSON.stringify(res.body)).toBe(expected);
  });
});

describe.skipIf(!hasDatabase)('Điểm danh + đơn nghỉ: case biên', () => {
  const h = createHarness();
  const e = (code) => h.ids[`enrollment:${code}`];
  const record = (body, as = 'gv.an') =>
    h.api('post', '/attendance', {
      as,
      body: { classId: h.ids['10A1'], date: '2025-11-10', ...body },
    });
  let approvedLeave;
  let pendingLeave;

  beforeAll(async () => {
    await h.start();
    for (const u of ['bgh.lan', 'gv.an', 'gv.binh', 'HS001', 'HS003', 'ph.huong']) {
      await h.login(u);
    }
    const leave = (as, studentId, extra = {}) =>
      h.api('post', '/leave-requests', {
        as,
        body: {
          studentId,
          fromDate: '2025-11-10',
          toDate: '2025-11-11',
          reason: 'Ốm, có giấy bác sĩ',
          ...extra,
        },
      });
    approvedLeave = h.expectOk(await leave('ph.huong', h.ids.HS001), 201);
    h.expectOk(
      await h.api('post', `/leave-requests/${approvedLeave.id}/review`, {
        as: 'gv.an',
        body: { decision: 'APPROVED' },
      }),
    );
    pendingLeave = h.expectOk(
      await leave('HS001', h.ids.HS001, { fromDate: '2025-11-20', toDate: '2025-11-20' }),
      201,
    );
  });
  afterAll(() => h.stop());

  it('Học sinh lớp khác trong danh sách => 4xx, không lưu gì (transaction)', async () => {
    const res = await record({
      records: [
        { enrollmentId: e('HS001'), status: 'PRESENT' },
        { enrollmentId: e('HS003'), status: 'PRESENT' },
      ],
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM attendance_records WHERE attendance_date = '2025-11-10'",
    );
    expect(n).toBe(0);
  });

  it('Trùng học sinh trong một lần gửi => 422', async () => {
    h.expectError(
      await record({
        records: [
          { enrollmentId: e('HS001'), status: 'PRESENT' },
          { enrollmentId: e('HS001'), status: 'LATE' },
        ],
      }),
      422,
    );
  });

  it('Validate: >100 dòng, danh sách rỗng, ngày sai, buổi sai, trạng thái sai => 422', async () => {
    const many = Array.from({ length: 101 }, () => ({
      enrollmentId: e('HS001'),
      status: 'PRESENT',
    }));
    for (const body of [
      { records: many },
      { records: [] },
      { date: '2025-13-01', records: [{ enrollmentId: e('HS001'), status: 'PRESENT' }] },
      { session: 'TOI', records: [{ enrollmentId: e('HS001'), status: 'PRESENT' }] },
      { records: [{ enrollmentId: e('HS001'), status: 'ABSENT' }] },
    ]) {
      h.expectError(await record(body), 422);
    }
  });

  it('Vắng có phép phải kèm đơn hoặc ghi chú; gắn đơn mà trạng thái khác => 422', async () => {
    h.expectError(
      await record({ records: [{ enrollmentId: e('HS001'), status: 'ABSENT_EXCUSED' }] }),
      422,
    );
    h.expectError(
      await record({
        records: [
          { enrollmentId: e('HS001'), status: 'PRESENT', leaveRequestId: approvedLeave.id },
        ],
      }),
      422,
    );
    h.expectOk(
      await record({
        records: [
          { enrollmentId: e('HS002'), status: 'ABSENT_EXCUSED', note: 'Gia đình gọi điện' },
        ],
      }),
    );
  });

  it('Gắn đơn nghỉ của HỌC SINH KHÁC => 422', async () => {
    h.expectError(
      await record({
        records: [
          { enrollmentId: e('HS002'), status: 'ABSENT_EXCUSED', leaveRequestId: approvedLeave.id },
        ],
      }),
      422,
    );
  });

  it('Gắn đơn CHƯA DUYỆT => 422; đơn không phủ ngày điểm danh => 422', async () => {
    h.expectError(
      await record({
        date: '2025-11-20',
        records: [
          { enrollmentId: e('HS001'), status: 'ABSENT_EXCUSED', leaveRequestId: pendingLeave.id },
        ],
      }),
      422,
    );
    h.expectError(
      await record({
        date: '2025-11-12',
        records: [
          { enrollmentId: e('HS001'), status: 'ABSENT_EXCUSED', leaveRequestId: approvedLeave.id },
        ],
      }),
      422,
    );
  });

  it('Gắn đúng đơn đã duyệt, đúng ngày => lưu; ghi lại cùng buổi thì cập nhật, không nhân bản', async () => {
    const body = {
      records: [
        { enrollmentId: e('HS001'), status: 'ABSENT_EXCUSED', leaveRequestId: approvedLeave.id },
      ],
    };
    h.expectOk(await record(body));
    h.expectOk(await record({ ...body, date: '2025-11-11' }));
    h.expectOk(await record({ records: [{ enrollmentId: e('HS001'), status: 'LATE' }] }));
    const rows = await h.query(
      `SELECT status, leave_request_id FROM attendance_records
       WHERE enrollment_id = $1 AND attendance_date = '2025-11-10' AND deleted_at IS NULL`,
      [e('HS001')],
    );
    expect(rows.rows).toEqual([{ status: 'LATE', leave_request_id: null }]);
  });

  it('Buổi sáng và chiều là 2 bản ghi riêng', async () => {
    h.expectOk(
      await record({ session: 'CHIEU', records: [{ enrollmentId: e('HS002'), status: 'LATE' }] }),
    );
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM attendance_records WHERE enrollment_id = $1 AND attendance_date = '2025-11-10'",
      [e('HS002')],
    );
    expect(n).toBe(2);
  });

  it('Lọc danh sách theo khoảng ngày; from > to => 422', async () => {
    const list = async (query) =>
      h.expectOk(await h.api('get', '/attendance', { as: 'bgh.lan', query }));
    expect((await list({ from: '2025-11-11', to: '2025-11-11' })).map((r) => r.date)).toEqual([
      '2025-11-11',
    ]);
    expect(await list({ from: '2025-12-01' })).toEqual([]);
    h.expectError(
      await h.api('get', '/attendance', {
        as: 'bgh.lan',
        query: { from: '2025-11-12', to: '2025-11-10' },
      }),
      422,
    );
  });

  it('Đơn nghỉ: buổi không hợp lệ, lý do quá ngắn, link http => 422', async () => {
    for (const extra of [
      { fromSession: 'TOI' },
      { reason: 'abc' },
      { attachmentUrl: 'http://cdn.example.com/a.jpg' },
      { fromDate: '2025-11-30', toDate: '2025-11-29' },
    ]) {
      h.expectError(
        await h.api('post', '/leave-requests', {
          as: 'ph.huong',
          body: {
            studentId: h.ids.HS001,
            fromDate: '2025-11-25',
            toDate: '2025-11-25',
            reason: 'Việc gia đình',
            ...extra,
          },
        }),
        422,
      );
    }
  });

  it('Duyệt đơn: GVBM dạy lớp (không phải GVCN) => 403; GVCN lớp khác => 404', async () => {
    h.expectError(
      await h.api('post', `/leave-requests/${pendingLeave.id}/review`, {
        as: 'gv.binh',
        body: { decision: 'APPROVED' },
      }),
      403,
    );
    const hs3 = h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'HS003',
        body: {
          studentId: h.ids.HS003,
          fromDate: '2025-11-25',
          toDate: '2025-11-25',
          reason: 'Ốm sốt',
        },
      }),
      201,
    );
    h.expectError(
      await h.api('post', `/leave-requests/${hs3.id}/review`, {
        as: 'gv.an',
        body: { decision: 'APPROVED' },
      }),
      404,
    );
    h.expectOk(
      await h.api('post', `/leave-requests/${hs3.id}/review`, {
        as: 'gv.binh',
        body: { decision: 'REJECTED', note: 'Thiếu giấy xác nhận' },
      }),
    );
  });

  it('Hủy đơn: PH hủy đơn HS tự gửi => 403; đơn đã duyệt => 409', async () => {
    h.expectError(
      await h.api('post', `/leave-requests/${pendingLeave.id}/cancel`, { as: 'ph.huong' }),
      403,
    );
    h.expectError(
      await h.api('post', `/leave-requests/${approvedLeave.id}/cancel`, { as: 'ph.huong' }),
      409,
    );
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Xóa mềm phải NHẤT QUÁN: học sinh đã xóa không được lọt ra ở bất kỳ API đọc nào,
 * không nhận dữ liệu mới, và không làm hỏng dữ liệu của học sinh khác.
 * Cách kiểm: tìm chuỗi id / mã HS trong TOÀN BỘ JSON trả về (không phụ thuộc tên field).
 */
describe.skipIf(!hasDatabase)('Xóa mềm học sinh: biến mất nhất quán ở mọi API', () => {
  const h = createHarness();
  let book;
  let deletedId;

  const READS = () => [
    ['/students', { limit: 100 }],
    [`/classes/${h.ids['10A1']}/students`],
    ['/attendance', { limit: 100 }],
    ['/leave-requests', { limit: 100 }],
    ['/conduct-records', { limit: 100 }],
    ['/grade-review-requests', { limit: 100 }],
    ['/gradebooks', { limit: 100 }],
    [`/gradebooks/${book.id}`],
    ['/dashboard/gvcn'],
  ];

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an']) {
      await h.login(u);
    }
    deletedId = h.ids.HS002;
    // HS002 có đủ loại dữ liệu trước khi bị xóa.
    h.expectOk(
      await h.api('post', '/attendance', {
        as: 'gv.an',
        body: {
          classId: h.ids['10A1'],
          date: '2025-10-07',
          records: ['HS001', 'HS002'].map((c) => ({
            enrollmentId: h.ids[`enrollment:${c}`],
            status: 'LATE',
          })),
        },
      }),
    );
    await h.query(
      `INSERT INTO leave_requests (student_id, submitted_by, from_date, to_date, reason)
       VALUES ($1, $2, '2025-10-08', '2025-10-08', 'Việc gia đình')`,
      [deletedId, h.ids['user:admin']],
    );
    h.expectOk(
      await h.api('post', '/conduct-records', {
        as: 'gv.an',
        body: {
          studentId: deletedId,
          semesterId: h.ids.hk1,
          recordDate: '2025-10-08',
          kind: 'VI_PHAM',
          title: 'Đi học muộn',
        },
      }),
      201,
    );
    book = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: 'gv.an',
        body: { classId: h.ids['10A1'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 },
      }),
      201,
    );
    h.expectOk(
      await h.api('put', `/gradebooks/${book.id}/scores`, {
        as: 'gv.an',
        body: {
          entries: ['HS001', 'HS002'].map((c) => ({
            enrollmentId: h.ids[`enrollment:${c}`],
            componentCode: 'GK',
            score: 7,
          })),
        },
      }),
    );
    // Đối chứng: TRƯỚC khi xóa, HS002 xuất hiện ở mọi API (chứng minh cách dò id có tác dụng).
    for (const [path, query] of READS()) {
      const res = await h.api('get', path, { as: 'bgh.lan', query });
      expect(res.status, path).toBe(200);
      if (!['/dashboard/gvcn', '/grade-review-requests', '/gradebooks'].includes(path)) {
        expect(JSON.stringify(res.body), `đối chứng ${path}`).toContain(deletedId);
      }
    }
    h.expectOk(await h.api('delete', `/students/${deletedId}`, { as: 'bgh.lan' }));
  });
  afterAll(() => h.stop());

  it('không API đọc nào còn trả id của học sinh đã xóa', async () => {
    const leaks = [];
    for (const [path, query] of READS()) {
      for (const as of ['bgh.lan', 'gv.an']) {
        const res = await h.api('get', path, { as, query });
        expect(res.status, path).toBe(200);
        const text = JSON.stringify(res.body);
        if (text.includes(deletedId) || text.includes(h.ids['enrollment:HS002'])) {
          leaks.push(`${as} ${path}`);
        }
      }
    }
    expect(leaks).toEqual([]);
  });

  it('học sinh còn lại không bị ảnh hưởng (HS001 vẫn đủ dữ liệu)', async () => {
    for (const [path, query] of READS().slice(0, 3)) {
      const res = await h.api('get', path, { as: 'bgh.lan', query });
      expect(JSON.stringify(res.body), path).toContain(h.ids.HS001);
    }
  });

  it('đọc trực tiếp theo id => 404 ở mọi API chi tiết', async () => {
    for (const path of [
      `/students/${deletedId}`,
      `/students/${deletedId}/grades?semesterId=${h.ids.hk1}`,
      `/students/${deletedId}/conduct-suggestion`,
    ]) {
      h.expectError(await h.api('get', path, { as: 'bgh.lan' }), 404);
    }
  });

  it('không ghi thêm được dữ liệu mới cho học sinh đã xóa', async () => {
    const enrollmentId = h.ids['enrollment:HS002'];
    const attendance = await h.api('post', '/attendance', {
      as: 'gv.an',
      body: {
        classId: h.ids['10A1'],
        date: '2025-10-09',
        records: [{ enrollmentId, status: 'PRESENT' }],
      },
    });
    expect(attendance.status).toBeGreaterThanOrEqual(400);
    const scores = await h.api('put', `/gradebooks/${book.id}/scores`, {
      as: 'gv.an',
      body: { entries: [{ enrollmentId, componentCode: 'CK', score: 9 }] },
    });
    expect(scores.status).toBeGreaterThanOrEqual(400);
    h.expectError(
      await h.api('post', '/conduct-records', {
        as: 'gv.an',
        body: {
          studentId: deletedId,
          semesterId: h.ids.hk1,
          recordDate: '2025-10-09',
          kind: 'NHAN_XET',
          title: 'Thử ghi',
        },
      }),
      404,
    );
    h.expectError(
      await h.api('post', `/classes/${h.ids['10A2']}/enrollments`, {
        as: 'bgh.lan',
        body: { studentId: deletedId },
      }),
      404,
    );
    h.expectError(
      await h.api('patch', `/students/${deletedId}`, {
        as: 'bgh.lan',
        body: { fullName: 'Tên mới' },
      }),
      404,
    );
  });

  it('xóa lại => 404; dữ liệu gốc vẫn còn trong DB (xóa mềm, không mất lịch sử)', async () => {
    h.expectError(await h.api('delete', `/students/${deletedId}`, { as: 'bgh.lan' }), 404);
    const { n } = await h.one(
      `SELECT (SELECT count(*) FROM attendance_records ar JOIN enrollments e ON e.id = ar.enrollment_id
               WHERE e.student_id = $1)
            + (SELECT count(*) FROM conduct_records cr JOIN enrollments e ON e.id = cr.enrollment_id
               WHERE e.student_id = $1)::int AS n`,
      [deletedId],
    );
    expect(Number(n)).toBeGreaterThanOrEqual(2);
  });

  it('sĩ số / thống kê không còn đếm học sinh đã xóa', async () => {
    const students = h.expectOk(
      await h.api('get', `/classes/${h.ids['10A1']}/students`, { as: 'bgh.lan' }),
    );
    expect(students.map((s) => s.studentCode ?? s.student?.studentCode)).toEqual(['HS001']);
  });
});

describe.skipIf(!hasDatabase)('Xóa mềm học sinh có tài khoản: tài khoản HS và PH', () => {
  const h = createHarness();

  beforeAll(async () => {
    await h.start();
    for (const u of ['bgh.lan', 'HS001', 'ph.huong']) {
      await h.login(u);
    }
    h.expectOk(await h.api('delete', `/students/${h.ids.HS001}`, { as: 'bgh.lan' }));
  });
  afterAll(() => h.stop());

  it('PH không còn thấy con đã bị xóa hồ sơ', async () => {
    const items = h.expectOk(await h.api('get', '/students', { as: 'ph.huong' }));
    expect(items).toEqual([]);
    h.expectError(await h.api('get', `/students/${h.ids.HS001}`, { as: 'ph.huong' }), 404);
  });

  it('HS và PH không gửi được đơn / phúc khảo cho hồ sơ đã xóa', async () => {
    for (const as of ['HS001', 'ph.huong']) {
      h.expectError(
        await h.api('post', '/leave-requests', {
          as,
          body: {
            studentId: h.ids.HS001,
            fromDate: '2025-10-20',
            toDate: '2025-10-20',
            reason: 'Ốm sốt cao',
          },
        }),
        404,
      );
    }
  });

  it('HS đăng nhập lại không thấy dữ liệu học sinh nào', async () => {
    const res = await h.api('post', '/auth/login', {
      body: { username: 'HS001', password: 'Test@12345' },
    });
    if (res.status === 200) {
      h.tokens.HS001 = res.body.data.accessToken;
      expect(h.expectOk(await h.api('get', '/students', { as: 'HS001' }))).toEqual([]);
    } else {
      expect(res.status).toBe(401);
    }
  });
});

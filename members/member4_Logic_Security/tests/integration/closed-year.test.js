import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Năm học đã CLOSED là dữ liệu lịch sử: vẫn ĐỌC được, nhưng mọi thao tác GHI vào dữ liệu
 * của năm đó (điểm danh, điểm, sổ điểm, rèn luyện, đơn nghỉ, phúc khảo, xếp lớp, phân công) => 409.
 * Dữ liệu được chuẩn bị đầy đủ TRƯỚC khi đóng năm, rồi thử từng thao tác SAU khi đóng.
 */
describe.skipIf(!hasDatabase)('Năm học đã đóng: chỉ đọc', () => {
  const h = createHarness();
  const ctx = {};
  const e1 = () => h.ids['enrollment:HS001'];

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'gv.binh', 'HS001', 'ph.huong']) {
      await h.login(u);
    }
    // --- Dữ liệu năm 2025-2026 khi còn ACTIVE ---
    h.expectOk(
      await h.api('post', '/attendance', {
        as: 'gv.an',
        body: {
          classId: h.ids['10A1'],
          date: '2025-10-01',
          records: [{ enrollmentId: e1(), status: 'LATE' }],
        },
      }),
    );
    ctx.draftBook = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: 'gv.an',
        body: { classId: h.ids['10A1'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 },
      }),
      201,
    );
    ctx.approvedBook = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: 'gv.binh',
        body: { classId: h.ids['10A1'], subjectId: h.ids.LIT, semesterId: h.ids.hk1 },
      }),
      201,
    );
    h.expectOk(
      await h.api('put', `/gradebooks/${ctx.approvedBook.id}/scores`, {
        as: 'gv.binh',
        body: { entries: [{ enrollmentId: e1(), componentCode: 'CK', score: 6 }] },
      }),
    );
    h.expectOk(await h.api('post', `/gradebooks/${ctx.approvedBook.id}/submit`, { as: 'gv.binh' }));
    h.expectOk(
      await h.api('post', `/gradebooks/${ctx.approvedBook.id}/approve`, { as: 'bgh.lan' }),
    );
    ctx.conduct = h.expectOk(
      await h.api('post', '/conduct-records', {
        as: 'gv.an',
        body: {
          studentId: h.ids.HS001,
          semesterId: h.ids.hk1,
          recordDate: '2025-10-02',
          kind: 'NHAN_XET',
          title: 'Ngoan',
        },
      }),
      201,
    );
    ctx.leave = h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: {
          studentId: h.ids.HS001,
          fromDate: '2025-10-03',
          toDate: '2025-10-03',
          reason: 'Ốm sốt nhẹ',
        },
      }),
      201,
    );
    ctx.review = h.expectOk(
      await h.api('post', '/grade-review-requests', {
        as: 'HS001',
        body: {
          studentId: h.ids.HS001,
          gradebookId: ctx.approvedBook.id,
          componentCode: 'CK',
          reason: 'Em nghĩ bị chấm thiếu ý',
        },
      }),
      201,
    );
    ctx.newStudent = h.expectOk(
      await h.api('post', '/students', {
        as: 'bgh.lan',
        body: { studentCode: 'CLS01', fullName: 'Học Sinh Muộn' },
      }),
      201,
    );
    ctx.assignmentId = (
      await h.one(
        'SELECT id FROM teaching_assignments WHERE class_id = $1 AND deleted_at IS NULL LIMIT 1',
        [h.ids['10A1']],
      )
    ).id;
    // --- Đóng năm ---
    h.expectOk(await h.api('post', `/school-years/${h.ids.year}/close`, { as: 'bgh.lan' }));
  });
  afterAll(() => h.stop());

  const WRITES = [
    [
      'điểm danh',
      'gv.an',
      'post',
      () => '/attendance',
      () => ({
        classId: h.ids['10A1'],
        date: '2025-10-05',
        records: [{ enrollmentId: e1(), status: 'PRESENT' }],
      }),
    ],
    [
      'sửa điểm danh cũ',
      'gv.an',
      'post',
      () => '/attendance',
      () => ({
        classId: h.ids['10A1'],
        date: '2025-10-01',
        records: [{ enrollmentId: e1(), status: 'PRESENT' }],
      }),
    ],
    [
      'mở sổ điểm mới',
      'gv.an',
      'post',
      () => '/gradebooks',
      () => ({ classId: h.ids['10A1'], subjectId: h.ids.GDTC, semesterId: h.ids.hk1 }),
    ],
    [
      'nhập điểm sổ DRAFT',
      'gv.an',
      'put',
      () => `/gradebooks/${ctx.draftBook.id}/scores`,
      () => ({ entries: [{ enrollmentId: e1(), componentCode: 'GK', score: 9 }] }),
    ],
    [
      'nộp sổ DRAFT',
      'gv.an',
      'post',
      () => `/gradebooks/${ctx.draftBook.id}/submit`,
      () => undefined,
    ],
    [
      'sửa điểm sổ đã duyệt (có lý do)',
      'bgh.lan',
      'put',
      () => `/gradebooks/${ctx.approvedBook.id}/scores`,
      () => ({
        entries: [{ enrollmentId: e1(), componentCode: 'CK', score: 10 }],
        reason: 'Sửa điểm sau khi năm học đã đóng',
      }),
    ],
    [
      'ghi rèn luyện',
      'gv.an',
      'post',
      () => '/conduct-records',
      () => ({
        studentId: h.ids.HS001,
        semesterId: h.ids.hk1,
        recordDate: '2025-10-06',
        kind: 'VI_PHAM',
        title: 'Muộn',
      }),
    ],
    [
      'sửa rèn luyện',
      'gv.an',
      'patch',
      () => `/conduct-records/${ctx.conduct.id}`,
      () => ({ title: 'Sửa sau khi đóng' }),
    ],
    [
      'xóa rèn luyện',
      'gv.an',
      'delete',
      () => `/conduct-records/${ctx.conduct.id}`,
      () => undefined,
    ],
    [
      'duyệt đơn nghỉ (BGH)',
      'bgh.lan',
      'post',
      () => `/leave-requests/${ctx.leave.id}/review`,
      () => ({ decision: 'APPROVED' }),
    ],
    [
      'gửi đơn nghỉ ngày trong năm cũ',
      'ph.huong',
      'post',
      () => '/leave-requests',
      () => ({
        studentId: h.ids.HS001,
        fromDate: '2026-03-02',
        toDate: '2026-03-02',
        reason: 'Về quê có việc',
      }),
    ],
    [
      'duyệt phúc khảo (đổi điểm)',
      'bgh.lan',
      'post',
      () => `/grade-review-requests/${ctx.review.id}/review`,
      () => ({ decision: 'APPROVED', newScore: 9 }),
    ],
    [
      'gửi phúc khảo mới',
      'ph.huong',
      'post',
      () => '/grade-review-requests',
      () => ({
        studentId: h.ids.HS001,
        gradebookId: ctx.approvedBook.id,
        componentCode: 'CK',
        reason: 'Xin chấm lại bài thi',
      }),
    ],
    [
      'xếp lớp vào năm cũ',
      'bgh.lan',
      'post',
      () => `/classes/${h.ids['10A1']}/enrollments`,
      () => ({ studentId: ctx.newStudent.id }),
    ],
    [
      'phân công dạy năm cũ',
      'bgh.lan',
      'post',
      () => '/teaching-assignments',
      () => ({
        teacherId: h.ids['teacher:gv.chi'],
        classId: h.ids['10A1'],
        subjectId: h.ids.GDTC,
        semesterId: h.ids.hk2,
      }),
    ],
    [
      'đổi GVCN lớp năm cũ',
      'bgh.lan',
      'put',
      () => `/classes/${h.ids['10A1']}/homeroom`,
      () => ({ teacherId: h.ids['teacher:gv.chi'] }),
    ],
    [
      'xóa phân công năm cũ',
      'bgh.lan',
      'delete',
      () => `/teaching-assignments/${ctx.assignmentId}`,
      () => undefined,
    ],
  ];

  it.each(WRITES)('%s => 409, không đổi dữ liệu', async (_name, as, method, path, body) => {
    const before = await h.one('SELECT count(*)::int AS n FROM audit_logs');
    const res = await h.api(method, path(), { as, body: body() });
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    const after = await h.one('SELECT count(*)::int AS n FROM audit_logs');
    expect(after.n).toBe(before.n);
  });

  it('dữ liệu cũ vẫn nguyên vẹn sau mọi lần thử', async () => {
    const att = await h.one(
      "SELECT status FROM attendance_records WHERE enrollment_id = $1 AND attendance_date = '2025-10-01'",
      [e1()],
    );
    expect(att.status).toBe('LATE');
    const score = await h.one(
      "SELECT score FROM score_entries WHERE gradebook_id = $1 AND component_code = 'CK' AND deleted_at IS NULL",
      [ctx.approvedBook.id],
    );
    expect(score.score).toBe(6);
    const { status } = await h.one('SELECT status FROM leave_requests WHERE id = $1', [
      ctx.leave.id,
    ]);
    expect(status).toBe('PENDING');
  });

  it('vẫn ĐỌC được mọi dữ liệu lịch sử', async () => {
    for (const [as, path, query] of [
      ['bgh.lan', `/gradebooks/${ctx.approvedBook.id}`],
      ['gv.an', '/attendance', { classId: h.ids['10A1'] }],
      ['ph.huong', '/conduct-records', { studentId: h.ids.HS001 }],
      ['HS001', `/students/${h.ids.HS001}/grades`, { semesterId: h.ids.hk1 }],
      ['HS001', '/grade-review-requests'],
      ['bgh.lan', '/leave-requests'],
    ]) {
      const res = await h.api('get', path, { as, query });
      expect(res.status, `${as} ${path} ${JSON.stringify(res.body)}`).toBe(200);
    }
  });

  it('HỦY đơn / phúc khảo đang chờ vẫn được (người gửi rút lại, không đổi dữ liệu học tập)', async () => {
    h.expectOk(await h.api('post', `/leave-requests/${ctx.leave.id}/cancel`, { as: 'ph.huong' }));
    h.expectOk(
      await h.api('post', `/grade-review-requests/${ctx.review.id}/cancel`, { as: 'HS001' }),
    );
  });

  it('BGH vẫn khóa được sổ đã duyệt của năm cũ (chốt sổ cuối năm)', async () => {
    const locked = h.expectOk(
      await h.api('post', `/gradebooks/${ctx.approvedBook.id}/lock`, { as: 'bgh.lan' }),
    );
    expect(locked.status).toBe('LOCKED');
    h.expectError(
      await h.api('post', `/gradebooks/${ctx.approvedBook.id}/unlock`, {
        as: 'bgh.lan',
        body: { reason: 'Mở lại sổ năm đã đóng' },
      }),
      409,
    );
  });
});

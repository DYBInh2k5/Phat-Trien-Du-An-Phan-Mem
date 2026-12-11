import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

const LONG_REASON = 'Phúc khảo bài kiểm tra cuối kỳ, chấm sót câu 3';

/** PBI-56 (phân công GVBM) + PBI-65 (audit bất biến, lý do sửa sau duyệt, BGH trả sổ). */
describe.skipIf(!hasDatabase)('Gradebooks workflow (PBI-56, PBI-65)', () => {
  const h = createHarness();
  let mathBook;
  let litBook;

  const tx = (code, sequenceNo, score) => ({
    enrollmentId: h.ids[`enrollment:${code}`],
    componentCode: 'TX',
    sequenceNo,
    score,
  });
  const comp = (code, componentCode, score) => ({
    enrollmentId: h.ids[`enrollment:${code}`],
    componentCode,
    score,
  });

  beforeAll(async () => {
    await h.start();
    for (const u of ['bgh.lan', 'gv.an', 'gv.binh', 'gv.chi', 'HS001', 'ph.huong']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  it('GV mở sổ điểm của môn được phân công; môn không được phân công => 403', async () => {
    const body = { classId: h.ids['10A1'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 };
    h.expectError(await h.api('post', '/gradebooks', { as: 'gv.binh', body }), 403, 'FORBIDDEN');
    mathBook = h.expectOk(await h.api('post', '/gradebooks', { as: 'gv.an', body }), 201);
    expect(mathBook).toMatchObject({ status: 'DRAFT', subject: { code: 'MATH' } });
    h.expectError(await h.api('post', '/gradebooks', { as: 'gv.an', body }), 409, 'CONFLICT');
    litBook = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: 'bgh.lan',
        body: { ...body, subjectId: h.ids.LIT },
      }),
      201,
    );
    h.expectError(
      await h.api('post', '/gradebooks', {
        as: 'bgh.lan',
        body: { ...body, classId: h.ids.HS001 },
      }),
      404,
    );
  });

  it('PBI-56: GVBM sửa điểm lớp/môn không được phân công => 403', async () => {
    const res = await h.api('put', `/gradebooks/${mathBook.id}/scores`, {
      as: 'gv.binh',
      body: { entries: [tx('HS001', 1, 8)] },
    });
    h.expectError(res, 403, 'FORBIDDEN');
    h.expectError(
      await h.api('put', `/gradebooks/${litBook.id}/scores`, {
        as: 'gv.chi',
        body: { entries: [tx('HS001', 1, 8)] },
      }),
      403,
    );
    h.expectError(await h.api('get', `/gradebooks/${mathBook.id}`, { as: 'gv.chi' }), 403);
  });

  it('Validate đầu điểm: TX chỉ có sequence > 1, điểm 0..10, không trùng', async () => {
    const bad = [
      { entries: [{ ...comp('HS001', 'GK', 8), sequenceNo: 2 }] },
      { entries: [tx('HS001', 1, 11)] },
      { entries: [tx('HS001', 1, 8), tx('HS001', 1, 9)] },
      { entries: [{ ...tx('HS001', 1, 8), commentResult: 'DAT' }] },
      { entries: [] },
    ];
    for (const body of bad) {
      h.expectError(
        await h.api('put', `/gradebooks/${mathBook.id}/scores`, { as: 'gv.an', body }),
        422,
        'VALIDATION_ERROR',
      );
    }
    h.expectError(
      await h.api('put', `/gradebooks/${mathBook.id}/scores`, {
        as: 'gv.an',
        body: {
          entries: [
            { enrollmentId: h.ids['enrollment:HS001'], componentCode: 'CK', commentResult: 'DAT' },
          ],
        },
      }),
      422,
      'VALIDATION_ERROR',
    );
  });

  it('Nhập điểm + ĐTBmhk theo TT22: TX 8,7 – GK 6.5 – CK 9 => 7.9', async () => {
    const data = h.expectOk(
      await h.api('put', `/gradebooks/${mathBook.id}/scores`, {
        as: 'gv.an',
        body: {
          entries: [
            tx('HS001', 1, 8),
            tx('HS001', 2, 7),
            comp('HS001', 'GK', 6.5),
            comp('HS001', 'CK', 9),
            tx('HS002', 1, 5),
            tx('HS002', 2, 6),
          ],
        },
      }),
    );
    const hs1 = data.students.find((s) => s.studentCode === 'HS001');
    expect(hs1.entries).toHaveLength(4);
    expect(hs1.result).toMatchObject({ txCount: 2, averageScore: 7.9 });
    const hs2 = data.students.find((s) => s.studentCode === 'HS002');
    expect(hs2.result.averageScore).toBeNull();

    // Sửa (UPDATE) + xóa một đầu điểm trong DRAFT
    const again = h.expectOk(
      await h.api('put', `/gradebooks/${mathBook.id}/scores`, {
        as: 'gv.an',
        body: { entries: [tx('HS002', 2, 6.5), { ...tx('HS002', 1, 5), remove: true }] },
      }),
    );
    const hs2b = again.students.find((s) => s.studentCode === 'HS002');
    expect(hs2b.entries.map((e) => [e.sequenceNo, e.score])).toEqual([[2, 6.5]]);
  });

  it('Danh sách sổ điểm theo phạm vi; GV khác không thấy', async () => {
    const mine = h.expectOk(await h.api('get', '/gradebooks', { as: 'gv.an' }));
    expect(mine.map((g) => g.subject.code).sort()).toEqual(['LIT', 'MATH']);
    const none = h.expectOk(await h.api('get', '/gradebooks', { as: 'gv.chi' }));
    expect(none).toEqual([]);
    const filtered = h.expectOk(
      await h.api('get', '/gradebooks', {
        as: 'bgh.lan',
        query: { status: 'DRAFT', semesterId: h.ids.hk1 },
      }),
    );
    expect(filtered).toHaveLength(2);
    h.expectError(await h.api('get', '/gradebooks', { as: 'HS001' }), 403);
  });

  it('Nộp sổ: GV không được phân công => 403; SUBMITTED không được sửa (409)', async () => {
    h.expectError(await h.api('post', `/gradebooks/${mathBook.id}/submit`, { as: 'gv.binh' }), 403);
    const submitted = h.expectOk(
      await h.api('post', `/gradebooks/${mathBook.id}/submit`, { as: 'gv.an' }),
    );
    expect(submitted.status).toBe('SUBMITTED');
    expect(submitted.submittedBy).toBe(h.ids['user:gv.an']);
    h.expectError(
      await h.api('post', `/gradebooks/${mathBook.id}/submit`, { as: 'gv.an' }),
      409,
      'INVALID_STATE',
    );
    h.expectError(
      await h.api('put', `/gradebooks/${mathBook.id}/scores`, {
        as: 'gv.an',
        body: { entries: [tx('HS001', 3, 9)] },
      }),
      409,
      'INVALID_STATE',
    );
  });

  it('PBI-65: BGH trả sổ về DRAFT cần lý do; GV nhận cảnh báo GRADEBOOK_REJECTED', async () => {
    h.expectError(
      await h.api('post', `/gradebooks/${mathBook.id}/reject`, {
        as: 'gv.an',
        body: { reason: 'x'.repeat(20) },
      }),
      403,
    );
    h.expectError(
      await h.api('post', `/gradebooks/${mathBook.id}/reject`, {
        as: 'bgh.lan',
        body: { reason: 'ngắn' },
      }),
      400,
      'REASON_REQUIRED',
    );
    const rejected = h.expectOk(
      await h.api('post', `/gradebooks/${mathBook.id}/reject`, {
        as: 'bgh.lan',
        body: { reason: 'Thiếu điểm thường xuyên của HS002' },
      }),
    );
    expect(rejected.status).toBe('DRAFT');
    const alerts = h.expectOk(await h.api('get', '/alerts', { as: 'gv.an' }));
    expect(alerts[0]).toMatchObject({
      alertType: 'GRADEBOOK_REJECTED',
      status: 'OPEN',
      message: 'Thiếu điểm thường xuyên của HS002',
      relatedEntity: { table: 'gradebooks', id: mathBook.id },
    });
    h.expectError(
      await h.api('post', `/gradebooks/${mathBook.id}/reject`, {
        as: 'bgh.lan',
        body: { reason: 'Trả lại lần nữa cho chắc' },
      }),
      409,
      'INVALID_STATE',
    );
  });

  it('Duyệt sổ: chỉ BGH; sửa sau duyệt thiếu/ngắn lý do => 400, đủ lý do => ghi audit', async () => {
    h.expectOk(await h.api('post', `/gradebooks/${mathBook.id}/submit`, { as: 'gv.an' }));
    h.expectError(await h.api('post', `/gradebooks/${mathBook.id}/approve`, { as: 'gv.an' }), 403);
    const approved = h.expectOk(
      await h.api('post', `/gradebooks/${mathBook.id}/approve`, { as: 'bgh.lan' }),
    );
    expect(approved).toMatchObject({ status: 'APPROVED', approvedBy: h.ids['user:bgh.lan'] });

    const body = { entries: [comp('HS001', 'CK', 9.5)] };
    h.expectError(
      await h.api('put', `/gradebooks/${mathBook.id}/scores`, { as: 'gv.an', body }),
      400,
      'REASON_REQUIRED',
    );
    h.expectError(
      await h.api('put', `/gradebooks/${mathBook.id}/scores`, {
        as: 'gv.an',
        body: { ...body, reason: 'chấm lại' },
      }),
      400,
      'REASON_REQUIRED',
    );
    const data = h.expectOk(
      await h.api('put', `/gradebooks/${mathBook.id}/scores`, {
        as: 'gv.an',
        body: { ...body, reason: LONG_REASON },
      }),
    );
    // (8 + 7 + 2*6.5 + 3*9.5) / 7 = 8.07 => 8.1
    expect(data.students.find((s) => s.studentCode === 'HS001').result.averageScore).toBe(8.1);

    const audit = await h.one(
      "SELECT reason, actor_user_id FROM audit_logs WHERE action = 'GRADE_UPDATE_AFTER_APPROVAL'",
    );
    expect(audit).toEqual({ reason: LONG_REASON, actor_user_id: h.ids['user:gv.an'] });
  });

  it('PBI-65: audit_logs bất biến — UPDATE/DELETE/TRUNCATE bị chặn ở DB', async () => {
    await expect(h.query("UPDATE audit_logs SET reason = 'sửa lén'")).rejects.toThrow();
    await expect(h.query('DELETE FROM audit_logs')).rejects.toThrow();
    await expect(h.query('TRUNCATE audit_logs')).rejects.toThrow();
  });

  it('Lịch sử sổ điểm gồm chuyển trạng thái + sửa điểm sau duyệt', async () => {
    const history = h.expectOk(
      await h.api('get', `/gradebooks/${mathBook.id}/history`, { as: 'gv.an' }),
    );
    const actions = history.map((item) => item.action);
    expect(actions).toEqual(expect.arrayContaining(['GRADE_UPDATE_AFTER_APPROVAL']));
    expect(history.some((item) => item.reason === 'Thiếu điểm thường xuyên của HS002')).toBe(true);
    h.expectError(await h.api('get', `/gradebooks/${mathBook.id}/history`, { as: 'gv.chi' }), 403);
  });

  it('Khóa sổ: GVBM không phải GVCN => 403; GVCN khóa được; LOCKED không sửa; BGH mở khóa cần lý do', async () => {
    // gv.binh dạy LIT ở 10A1 nhưng không phải GVCN 10A1
    h.expectError(await h.api('post', `/gradebooks/${mathBook.id}/lock`, { as: 'gv.binh' }), 403);
    const locked = h.expectOk(
      await h.api('post', `/gradebooks/${mathBook.id}/lock`, { as: 'gv.an' }),
    );
    expect(locked.status).toBe('LOCKED');
    const snapshot = await h.one(
      'SELECT average_score FROM subject_term_results WHERE enrollment_id = $1',
      [h.ids['enrollment:HS001']],
    );
    expect(Number(snapshot.average_score)).toBe(8.1);

    h.expectError(
      await h.api('put', `/gradebooks/${mathBook.id}/scores`, {
        as: 'gv.an',
        body: { entries: [comp('HS001', 'CK', 10)], reason: LONG_REASON },
      }),
      409,
    );
    h.expectError(
      await h.api('post', `/gradebooks/${mathBook.id}/unlock`, {
        as: 'gv.an',
        body: { reason: LONG_REASON },
      }),
      403,
    );
    h.expectError(
      await h.api('post', `/gradebooks/${mathBook.id}/unlock`, {
        as: 'bgh.lan',
        body: { reason: '' },
      }),
      400,
    );
    const unlocked = h.expectOk(
      await h.api('post', `/gradebooks/${mathBook.id}/unlock`, {
        as: 'bgh.lan',
        body: { reason: LONG_REASON },
      }),
    );
    expect(unlocked.status).toBe('APPROVED');
    h.expectOk(await h.api('post', `/gradebooks/${mathBook.id}/lock`, { as: 'bgh.lan' }));
    h.expectError(
      await h.api('post', `/gradebooks/${mathBook.id}/approve`, { as: 'bgh.lan' }),
      409,
    );
  });

  it('Bảng điểm học sinh: HS/PH xem điểm của mình kèm kết quả TT22', async () => {
    const grades = h.expectOk(
      await h.api('get', `/students/${h.ids.HS001}/grades`, {
        as: 'ph.huong',
        query: { semesterId: h.ids.hk1 },
      }),
    );
    const math = grades.subjects.find((s) => s.subject.code === 'MATH');
    expect(math).toMatchObject({ gradebookStatus: 'LOCKED', averageScore: 8.1 });
    expect(math.entries).toHaveLength(4);
    // Môn LIT chưa có điểm => chưa xếp loại học lực
    expect(grades.academicResult).toBeNull();
    h.expectError(
      await h.api('get', `/students/${h.ids.HS001}/grades`, {
        as: 'ph.huong',
        query: { semesterId: h.ids.HS001 },
      }),
      404,
    );
  });

  it('Môn đánh giá nhận xét (GDTC): bắt buộc commentResult', async () => {
    const book = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: 'gv.an',
        body: { classId: h.ids['10A1'], subjectId: h.ids.GDTC, semesterId: h.ids.hk1 },
      }),
      201,
    );
    h.expectError(
      await h.api('put', `/gradebooks/${book.id}/scores`, {
        as: 'gv.an',
        body: { entries: [tx('HS001', 1, 8)] },
      }),
      422,
    );
    const data = h.expectOk(
      await h.api('put', `/gradebooks/${book.id}/scores`, {
        as: 'gv.an',
        body: {
          entries: [
            { enrollmentId: h.ids['enrollment:HS001'], componentCode: 'CK', commentResult: 'DAT' },
          ],
        },
      }),
    );
    expect(data.students[0].entries[0].commentResult).toBe('DAT');
  });

  it('Sổ điểm không tồn tại => 404; id sai định dạng => 422', async () => {
    h.expectError(await h.api('get', `/gradebooks/${h.ids.HS001}`, { as: 'bgh.lan' }), 404);
    h.expectError(await h.api('get', '/gradebooks/abc', { as: 'bgh.lan' }), 422);
  });

  it('Chỉ công bố điểm đã duyệt: HS/PH không thấy điểm của sổ chưa duyệt; GV dạy lớp và BGH vẫn thấy', async () => {
    // Sổ GDTC (đánh giá nhận xét) vẫn DRAFT, HS001 đã có "DAT" từ test phía trên; sổ MATH đã LOCKED
    const view = async (as) =>
      h.expectOk(
        await h.api('get', `/students/${h.ids.HS001}/grades`, {
          as,
          query: { semesterId: h.ids.hk1 },
        }),
      );
    const pick = (grades, code) => grades.subjects.find((s) => s.subject.code === code);

    for (const as of ['HS001', 'ph.huong']) {
      const grades = await view(as);
      expect(pick(grades, 'GDTC')).toMatchObject({
        gradebookStatus: 'DRAFT',
        published: false,
        subject: { evaluationMode: 'COMMENT' },
        entries: [],
        averageScore: null,
        commentResult: null,
      });
      // sổ đã duyệt + khóa thì thấy điểm
      expect(pick(grades, 'MATH')).toMatchObject({ published: true, averageScore: 8.1 });
      expect(pick(grades, 'MATH').entries.length).toBeGreaterThan(0);
      // còn môn chưa công bố => chưa xếp học lực
      expect(grades.academicResult).toBeNull();
      expect(JSON.stringify(pick(grades, 'GDTC'))).not.toContain('DAT');
    }

    for (const as of ['gv.an', 'bgh.lan']) {
      const gdtc = pick(await view(as), 'GDTC');
      expect(gdtc).toMatchObject({ published: false, commentResult: 'DAT' });
      expect(gdtc.entries).toEqual([
        expect.objectContaining({ componentCode: 'CK', commentResult: 'DAT', score: null }),
      ]);
    }

    // GV không dạy lớp 10A1 nhưng là phụ huynh của HS001 => chỉ được xem như phụ huynh
    await h.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'PH')", [
      h.ids['user:gv.chi'],
    ]);
    const g = await h.one(
      "INSERT INTO guardians (full_name, phone, user_id) VALUES ('Lê Chi', '0909999999', $1) RETURNING id",
      [h.ids['user:gv.chi']],
    );
    await h.query(
      "INSERT INTO student_guardians (student_id, guardian_id, relationship) VALUES ($1, $2, 'CHA')",
      [h.ids.HS001, g.id],
    );
    await h.login('gv.chi');
    expect(pick(await view('gv.chi'), 'GDTC')).toMatchObject({ entries: [], commentResult: null });
  });
});

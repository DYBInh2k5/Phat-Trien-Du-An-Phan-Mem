import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFakeRedis } from '../helpers/fake-redis.js';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Case biên cho KAN-208 / KAN-211 / KAN-219 / KAN-233. Mỗi describe một database riêng vì nhiều case
 * sửa dữ liệu nền (chuyển lớp, kết thúc chủ nhiệm, hủy phân công, thu hồi quyền PH).
 * Fixture: 10A1 GVCN gv.an (dạy MATH + GDTC HK1); gv.binh dạy LIT 10A1 HK1, GVCN 10A2;
 * HS001, HS002 ở 10A1; HS003 ở 10A2; ph.huong là PH của HS001; gv.chi không phụ trách lớp nào.
 */
const USERS = ['admin', 'bgh.lan', 'gv.an', 'gv.binh', 'gv.chi', 'HS001', 'HS003', 'ph.huong'];
const RANDOM_ID = '01900000-0000-7000-8000-000000000000';
const REASON = 'Em nghĩ bài kiểm tra bị chấm sót một câu';

function setup(h) {
  const entry = (code, componentCode, score, sequenceNo = 1) => ({
    enrollmentId: h.ids[`enrollment:${code}`],
    componentCode,
    sequenceNo,
    score,
  });

  /** Mở sổ 10A1, nhập điểm, (tùy chọn) nộp + BGH duyệt. */
  async function book(subject, teacher, entries, { semester = 'hk1', approve = true } = {}) {
    const created = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: teacher,
        body: { classId: h.ids['10A1'], subjectId: h.ids[subject], semesterId: h.ids[semester] },
      }),
      201,
    );
    if (entries.length > 0) {
      h.expectOk(
        await h.api('put', `/gradebooks/${created.id}/scores`, { as: teacher, body: { entries } }),
      );
    }
    if (approve) {
      h.expectOk(await h.api('post', `/gradebooks/${created.id}/submit`, { as: teacher }));
      h.expectOk(await h.api('post', `/gradebooks/${created.id}/approve`, { as: 'bgh.lan' }));
    }
    return created;
  }

  return { entry, book };
}

// ======================================================================================= KAN-233
describe.skipIf(!hasDatabase)('KAN-233 (biên): quyền xem sổ điểm đổi theo phân công', () => {
  const h = createHarness();
  const { entry, book } = setup(h);
  const books = {};
  const view = (as, id) => h.api('get', `/gradebooks/${id}`, { as });

  beforeAll(async () => {
    await h.start();
    for (const u of USERS) {
      await h.login(u);
    }
    books.math = await book('MATH', 'gv.an', [entry('HS001', 'CK', 7)], { approve: false });
    books.lit = await book('LIT', 'gv.binh', [entry('HS001', 'CK', 5)], { approve: false });
    // Sổ Văn HK2: gv.binh chỉ được phân công Văn HK1.
    books.litHk2 = await book('LIT', 'bgh.lan', [], { semester: 'hk2', approve: false });
  });
  afterAll(() => h.stop());

  it('Phân công theo HỌC KỲ: dạy Văn HK1 không xem được sổ Văn HK2', async () => {
    h.expectError(await view('gv.binh', books.litHk2.id), 403);
    h.expectOk(await view('gv.an', books.litHk2.id)); // GVCN 10A1
  });

  it('Lọc danh sách kết hợp classId / semesterId vẫn giữ phạm vi', async () => {
    const list = async (as, query) =>
      h.expectOk(await h.api('get', '/gradebooks', { as, query })).map((b) => b.id);
    expect(await list('gv.binh', { classId: h.ids['10A1'] })).toEqual([books.lit.id]);
    expect(await list('gv.binh', { semesterId: h.ids.hk2 })).toEqual([]);
    expect(await list('gv.an', { semesterId: h.ids.hk2 })).toEqual([books.litHk2.id]);
    expect(await list('gv.binh', { classId: h.ids['10A2'] })).toEqual([]);
  });

  it('Sổ không tồn tại => 404; id sai định dạng => 422 (không phải 500)', async () => {
    h.expectError(await view('gv.binh', RANDOM_ID), 404);
    h.expectError(await view('gv.binh', 'khong-phai-uuid'), 422);
  });

  it('Hủy phân công => GVBM mất quyền xem ngay (không cần đăng nhập lại)', async () => {
    const { id } = await h.one(
      `SELECT ta.id FROM teaching_assignments ta JOIN teachers t ON t.id = ta.teacher_id
       WHERE t.user_id = $1 AND ta.subject_id = $2`,
      [h.ids['user:gv.binh'], h.ids.LIT],
    );
    h.expectOk(await view('gv.binh', books.lit.id));
    h.expectOk(await h.api('delete', `/teaching-assignments/${id}`, { as: 'bgh.lan' }));
    h.expectError(await view('gv.binh', books.lit.id), 403);
    expect(h.expectOk(await h.api('get', '/gradebooks', { as: 'gv.binh' }))).toEqual([]);
    // Không còn dạy 10A1 => không còn thấy học sinh 10A1.
    h.expectError(
      await h.api('get', `/students/${h.ids.HS001}/grades`, {
        as: 'gv.binh',
        query: { semesterId: h.ids.hk1 },
      }),
      404,
    );
  });

  it('Kết thúc chủ nhiệm => GV chỉ còn xem môn mình dạy', async () => {
    h.expectOk(await view('gv.an', books.lit.id));
    await h.query(
      `UPDATE homeroom_assignments SET end_date = start_date
       WHERE class_id = $1 AND teacher_id = $2`,
      [h.ids['10A1'], h.ids['teacher:gv.an']],
    );
    h.expectError(await view('gv.an', books.lit.id), 403);
    h.expectOk(await view('gv.an', books.math.id));
    const grades = h.expectOk(
      await h.api('get', `/students/${h.ids.HS001}/grades`, {
        as: 'gv.an',
        query: { semesterId: h.ids.hk1 },
      }),
    );
    const count = (code) => grades.subjects.find((s) => s.subject.code === code).entries.length;
    expect(count('MATH')).toBe(1);
    expect(count('LIT')).toBe(0); // Văn chưa công bố, gv.an không còn là GVCN
  });
});

// ======================================================================================= KAN-208
describe.skipIf(!hasDatabase)('KAN-208 (biên): nhật ký rèn luyện', () => {
  const h = createHarness();
  const base = () => ({
    studentId: h.ids.HS001,
    semesterId: h.ids.hk1,
    recordDate: '2025-10-01',
    kind: 'NHAN_XET',
    title: 'Hăng hái phát biểu',
  });
  const create = (as, body) => h.api('post', '/conduct-records', { as, body });
  let r1;

  beforeAll(async () => {
    await h.start();
    for (const u of USERS) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  it('ADMIN ghi được; HK2 với ngày trong HK2 => 201', async () => {
    r1 = h.expectOk(await create('admin', base()), 201);
    const hk2 = h.expectOk(
      await create('gv.an', {
        ...base(),
        semesterId: h.ids.hk2,
        recordDate: '2026-02-10',
        kind: 'VI_PHAM',
        title: 'Quên mang sách',
      }),
      201,
    );
    expect(hk2.semester.code).toBe('HK2');
  });

  it('Ngày ở biên học kỳ: ngày đầu / ngày cuối hợp lệ, lệch 1 ngày => 422', async () => {
    h.expectOk(await create('gv.an', { ...base(), recordDate: '2025-09-05' }), 201);
    h.expectOk(await create('gv.an', { ...base(), recordDate: '2026-01-15' }), 201);
    h.expectError(await create('gv.an', { ...base(), recordDate: '2025-09-04' }), 422);
    h.expectError(await create('gv.an', { ...base(), recordDate: '2026-01-16' }), 422);
  });

  it('Học sinh / học kỳ không tồn tại => 404', async () => {
    h.expectError(await create('bgh.lan', { ...base(), studentId: RANDOM_ID }), 404);
    h.expectError(await create('bgh.lan', { ...base(), semesterId: RANDOM_ID }), 404);
  });

  it('Học kỳ của năm học mà học sinh chưa được xếp lớp => 422', async () => {
    const year = await h.one(
      `INSERT INTO school_years (code, start_date, end_date, status)
       VALUES ('2026-2027', '2026-09-05', '2027-05-31', 'PLANNING') RETURNING id`,
    );
    const sem = await h.one(
      `INSERT INTO semesters (school_year_id, term_no, start_date, end_date)
       VALUES ($1, 1, '2026-09-05', '2027-01-15') RETURNING id`,
      [year.id],
    );
    h.expectError(
      await create('bgh.lan', { ...base(), semesterId: sem.id, recordDate: '2026-10-01' }),
      422,
    );
  });

  it('Validate body: title toàn khoảng trắng, mô tả quá dài, ngày sai định dạng, thiếu field => 422', async () => {
    for (const body of [
      { ...base(), title: '     ' },
      { ...base(), description: 'x'.repeat(2001) },
      { ...base(), recordDate: '01/10/2025' },
      { ...base(), recordDate: '2025-02-30' },
      { ...base(), studentId: 'abc' },
      { kind: 'NHAN_XET', title: 'Thiếu học sinh' },
    ]) {
      h.expectError(await create('gv.an', body), 422);
    }
    const trimmed = h.expectOk(
      await create('gv.an', { ...base(), title: '  Giúp bạn học yếu  ' }),
      201,
    );
    expect(trimmed.title).toBe('Giúp bạn học yếu');
  });

  it('PATCH: đổi kind; field lạ / kind sai => 422; id không tồn tại => 404', async () => {
    const updated = h.expectOk(
      await h.api('patch', `/conduct-records/${r1.id}`, {
        as: 'gv.an',
        body: { kind: 'KHEN_THUONG', description: 'Được cô khen trước lớp' },
      }),
    );
    expect(updated).toMatchObject({ kind: 'KHEN_THUONG', description: 'Được cô khen trước lớp' });
    expect(updated.recordedBy.id).toBe(h.ids['user:admin']); // người tạo không đổi
    for (const body of [{ kind: 'KHAC' }, { recordedBy: h.ids['user:gv.an'] }, { title: 'a' }]) {
      h.expectError(await h.api('patch', `/conduct-records/${r1.id}`, { as: 'gv.an', body }), 422);
    }
    h.expectError(
      await h.api('patch', `/conduct-records/${RANDOM_ID}`, {
        as: 'gv.an',
        body: { title: 'Không có' },
      }),
      404,
    );
    h.expectError(await h.api('get', '/conduct-records/khong-phai-uuid', { as: 'gv.an' }), 422);
  });

  it('Lọc + phân trang: studentId, classId, semesterId, kind, limit', async () => {
    const list = async (query) =>
      (await h.api('get', '/conduct-records', { as: 'bgh.lan', query })).body;
    const all = await list({});
    expect(all.meta.total).toBeGreaterThanOrEqual(5);
    const page = await list({ limit: 2, page: 1 });
    expect(page.data).toHaveLength(2);
    expect(page.meta.total).toBe(all.meta.total);
    expect((await list({ semesterId: h.ids.hk2 })).data.map((r) => r.semester.code)).toEqual([
      'HK2',
    ]);
    expect((await list({ classId: h.ids['10A2'] })).data).toEqual([]);
    expect((await list({ kind: 'KHEN_THUONG' })).data.map((r) => r.id)).toEqual([r1.id]);
    const dates = all.data.map((r) => r.recordDate);
    expect(dates).toEqual([...dates].sort().reverse()); // mới nhất trước
    h.expectError(
      await h.api('get', '/conduct-records', { as: 'bgh.lan', query: { kind: 'X' } }),
      422,
    );
  });

  it('PH bị tắt canViewRecords => không còn thấy nhật ký của con', async () => {
    expect(
      h.expectOk(await h.api('get', '/conduct-records', { as: 'ph.huong' })).length,
    ).toBeGreaterThan(0);
    await h.query('UPDATE student_guardians SET can_view_records = false WHERE student_id = $1', [
      h.ids.HS001,
    ]);
    expect(h.expectOk(await h.api('get', '/conduct-records', { as: 'ph.huong' }))).toEqual([]);
    h.expectError(await h.api('get', `/conduct-records/${r1.id}`, { as: 'ph.huong' }), 404);
    await h.query('UPDATE student_guardians SET can_view_records = true WHERE student_id = $1', [
      h.ids.HS001,
    ]);
  });

  it('Chuyển lớp giữa năm: ghi vào lớp MỚI, quyền ghi theo GVCN lớp mới', async () => {
    await h.query(
      `UPDATE enrollments SET status = 'TRANSFERRED', left_on = enrolled_on WHERE id = $1`,
      [h.ids['enrollment:HS002']],
    );
    await h.query(
      'INSERT INTO enrollments (student_id, class_id, school_year_id) VALUES ($1, $2, $3)',
      [h.ids.HS002, h.ids['10A2'], h.ids.year],
    );
    const body = { ...base(), studentId: h.ids.HS002, title: 'Ngày đầu ở lớp mới' };
    h.expectError(await create('gv.an', body), 404); // không còn thấy HS002
    const rec = h.expectOk(await create('gv.binh', body), 201);
    expect(rec.class.name).toBe('10A2');
  });

  it('Kết thúc chủ nhiệm => mất quyền sửa/xóa bản ghi cũ ngay; GVCN mới được sửa', async () => {
    await h.query(
      'UPDATE homeroom_assignments SET end_date = start_date WHERE class_id = $1 AND teacher_id = $2',
      [h.ids['10A1'], h.ids['teacher:gv.an']],
    );
    await h.query(
      'INSERT INTO homeroom_assignments (class_id, school_year_id, teacher_id) VALUES ($1, $2, $3)',
      [h.ids['10A1'], h.ids.year, h.ids['teacher:gv.chi']],
    );
    await h.login('gv.chi');
    const patch = { title: 'Sửa sau khi đổi GVCN' };
    h.expectError(
      await h.api('patch', `/conduct-records/${r1.id}`, { as: 'gv.an', body: patch }),
      403,
    );
    h.expectError(await h.api('delete', `/conduct-records/${r1.id}`, { as: 'gv.an' }), 403);
    h.expectOk(await h.api('patch', `/conduct-records/${r1.id}`, { as: 'gv.chi', body: patch }));
  });

  it('Bản ghi đã xóa không còn trong danh sách; audit ghi before/after', async () => {
    h.expectOk(await h.api('delete', `/conduct-records/${r1.id}`, { as: 'bgh.lan' }));
    const ids = h
      .expectOk(await h.api('get', '/conduct-records', { as: 'bgh.lan', query: { limit: 100 } }))
      .map((r) => r.id);
    expect(ids).not.toContain(r1.id);
    const audit = await h.one(
      "SELECT before_data, after_data FROM audit_logs WHERE action = 'CONDUCT_RECORD_UPDATE' AND entity_id = $1 ORDER BY created_at LIMIT 1",
      [r1.id],
    );
    expect(audit.before_data).toMatchObject({ kind: 'NHAN_XET' });
    expect(audit.after_data).toMatchObject({ kind: 'KHEN_THUONG' });
  });
});

// =============================================================================== KAN-211 / 219
describe.skipIf(!hasDatabase)('KAN-211 / KAN-219 (biên): đơn phúc khảo', () => {
  const h = createHarness();
  const { entry, book } = setup(h);
  const books = {};
  const body = (extra = {}) => ({
    studentId: h.ids.HS001,
    gradebookId: books.math.id,
    componentCode: 'CK',
    reason: REASON,
    ...extra,
  });
  const create = (as, b) => h.api('post', '/grade-review-requests', { as, body: b });
  const review = (as, id, b) =>
    h.api('post', `/grade-review-requests/${id}/review`, { as, body: b });

  beforeAll(async () => {
    await h.start();
    for (const u of USERS) {
      await h.login(u);
    }
    books.math = await book('MATH', 'gv.an', [
      entry('HS001', 'TX', 6, 1),
      entry('HS001', 'TX', 7, 2),
      entry('HS001', 'GK', 6),
      entry('HS001', 'CK', 7),
      entry('HS002', 'CK', 4),
    ]);
  });
  afterAll(() => h.stop());

  it('Validate body: componentCode sai, sequenceNo ngoài 1..9, lý do quá dài, field lạ => 422', async () => {
    for (const b of [
      body({ componentCode: 'XX' }),
      body({ sequenceNo: 0 }),
      body({ sequenceNo: 10 }),
      body({ reason: 'x'.repeat(2001) }),
      body({ reason: '         ' }),
      body({ score: 10 }),
      body({ gradebookId: 'abc' }),
    ]) {
      h.expectError(await create('HS001', b), 422);
    }
  });

  it('Phúc khảo đầu điểm TX lần 2 (sequenceNo) và đúng điểm gốc', async () => {
    const r = h.expectOk(await create('HS001', body({ componentCode: 'TX', sequenceNo: 2 })), 201);
    expect(r).toMatchObject({ componentCode: 'TX', sequenceNo: 2, originalScore: 7 });
    h.expectError(await create('HS001', body({ componentCode: 'TX', sequenceNo: 3 })), 404);
  });

  it('Sổ không tồn tại / không phải sổ của học sinh => 404', async () => {
    h.expectError(await create('HS001', body({ gradebookId: RANDOM_ID })), 404);
    h.expectError(await create('HS003', body({ studentId: h.ids.HS003 })), 404); // HS003 không học 10A1
  });

  it('Gửi đồng thời 2 đơn cho cùng đầu điểm => đúng 1 đơn được tạo', async () => {
    const results = await Promise.all([create('HS001', body()), create('ph.huong', body())]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const { n } = await h.one(
      `SELECT count(*)::int AS n FROM grade_review_requests r
       JOIN score_entries se ON se.id = r.score_entry_id
       WHERE se.gradebook_id = $1 AND se.component_code = 'CK' AND r.status = 'PENDING'`,
      [books.math.id],
    );
    expect(n).toBe(1);
  });

  it('Duyệt đồng thời 2 lần => 1 thành công, 1 bị 409; điểm chỉ đổi 1 lần', async () => {
    const pending = h
      .expectOk(
        await h.api('get', '/grade-review-requests', {
          as: 'gv.an',
          query: { status: 'PENDING', gradebookId: books.math.id },
        }),
      )
      .find((r) => r.componentCode === 'CK');
    const results = await Promise.all([
      review('gv.an', pending.id, { decision: 'APPROVED', newScore: 8, note: 'Cộng câu 3' }),
      review('bgh.lan', pending.id, { decision: 'REJECTED', note: 'Giữ nguyên' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const final = h.expectOk(
      await h.api('get', `/grade-review-requests/${pending.id}`, { as: 'admin' }),
    );
    const score = (
      await h.one(
        `SELECT score FROM score_entries WHERE gradebook_id = $1 AND enrollment_id = $2
         AND component_code = 'CK' AND deleted_at IS NULL`,
        [books.math.id, h.ids['enrollment:HS001']],
      )
    ).score;
    expect(score).toBe(final.status === 'APPROVED' ? 8 : 7);
  });

  it('Validate duyệt: newScore ngoài 0..10 / 2 chữ số thập phân / decision lạ => 422', async () => {
    const r = h.expectOk(await create('HS001', body({ componentCode: 'GK' })), 201);
    for (const b of [
      { decision: 'APPROVED', newScore: 11 },
      { decision: 'APPROVED', newScore: -1 },
      { decision: 'APPROVED', newScore: 6.55 },
      { decision: 'MAYBE', note: 'x' },
      { decision: 'REJECTED', note: '' },
    ]) {
      h.expectError(await review('gv.an', r.id, b), 422);
    }
    h.expectError(await review('gv.an', RANDOM_ID, { decision: 'REJECTED', note: 'x' }), 404);
    h.expectError(await review('gv.an', 'abc', { decision: 'REJECTED', note: 'x' }), 422);
    // ADMIN duyệt được; điểm 0 là hợp lệ.
    const done = h.expectOk(await review('admin', r.id, { decision: 'APPROVED', newScore: 0 }));
    expect(done).toMatchObject({ status: 'APPROVED', newScore: 0, currentScore: 0 });
  });

  it('GV sửa điểm sau khi có đơn: originalScore giữ nguyên, currentScore là điểm mới', async () => {
    const r = h.expectOk(await create('HS001', body({ componentCode: 'TX', sequenceNo: 1 })), 201);
    h.expectOk(
      await h.api('put', `/gradebooks/${books.math.id}/scores`, {
        as: 'gv.an',
        body: {
          entries: [entry('HS001', 'TX', 6.5, 1)],
          reason: 'Nhập nhầm điểm TX1, sửa lại theo bài làm',
        },
      }),
    );
    const now = h.expectOk(await h.api('get', `/grade-review-requests/${r.id}`, { as: 'HS001' }));
    expect(now).toMatchObject({ originalScore: 6, currentScore: 6.5, status: 'PENDING' });
  });

  it('Người gửi bị thu hồi quyền (PH tắt canViewRecords) => không gửi, không xem, không hủy được đơn của mình', async () => {
    const own = h.expectOk(await create('ph.huong', body({ componentCode: 'GK' })), 201);
    await h.query('UPDATE student_guardians SET can_view_records = false WHERE student_id = $1', [
      h.ids.HS001,
    ]);
    h.expectError(await create('ph.huong', body({ componentCode: 'CK' })), 404);
    expect(h.expectOk(await h.api('get', '/grade-review-requests', { as: 'ph.huong' }))).toEqual(
      [],
    );
    h.expectError(await h.api('get', `/grade-review-requests/${own.id}`, { as: 'ph.huong' }), 404);
    h.expectError(
      await h.api('post', `/grade-review-requests/${own.id}/cancel`, { as: 'ph.huong' }),
      404,
    );
    // HS vẫn thấy đơn PH gửi cho mình.
    h.expectOk(await h.api('get', `/grade-review-requests/${own.id}`, { as: 'HS001' }));
    await h.query('UPDATE student_guardians SET can_view_records = true WHERE student_id = $1', [
      h.ids.HS001,
    ]);
    h.expectOk(await h.api('post', `/grade-review-requests/${own.id}/cancel`, { as: 'ph.huong' }));
  });

  it('Hủy phân công => GVBM không còn xem / duyệt được đơn của môn đó', async () => {
    // gv.binh dạy Văn: tạo sổ Văn đã duyệt + đơn, rồi hủy phân công.
    books.lit = await book('LIT', 'gv.binh', [entry('HS001', 'CK', 5)]);
    const r = h.expectOk(await create('HS001', body({ gradebookId: books.lit.id })), 201);
    h.expectOk(await h.api('get', `/grade-review-requests/${r.id}`, { as: 'gv.binh' }));
    const { id } = await h.one(
      `SELECT ta.id FROM teaching_assignments ta JOIN teachers t ON t.id = ta.teacher_id
       WHERE t.user_id = $1 AND ta.subject_id = $2`,
      [h.ids['user:gv.binh'], h.ids.LIT],
    );
    h.expectOk(await h.api('delete', `/teaching-assignments/${id}`, { as: 'bgh.lan' }));
    h.expectError(await h.api('get', `/grade-review-requests/${r.id}`, { as: 'gv.binh' }), 404);
    h.expectError(await review('gv.binh', r.id, { decision: 'APPROVED', newScore: 6 }), 404);
    books.litReview = r;
  });

  it('Thông báo: chỉ GV được phân công môn đó nhận; người duyệt không tự nhận', async () => {
    const recipients = async (type, entityId) =>
      (
        await h.query('SELECT user_id FROM notifications WHERE type = $1 AND entity_id = $2', [
          type,
          entityId,
        ])
      ).rows.map((r) => r.user_id);
    // Đơn Văn tạo lúc gv.binh còn được phân công => chỉ gv.binh nhận, gv.an (GVCN) không.
    expect(await recipients('GRADE_REVIEW_SUBMITTED', books.litReview.id)).toEqual([
      h.ids['user:gv.binh'],
    ]);
    const done = h.expectOk(
      await review('bgh.lan', books.litReview.id, { decision: 'REJECTED', note: 'Đúng đáp án' }),
    );
    const got = await recipients('GRADE_REVIEW_REVIEWED', done.id);
    expect(got).not.toContain(h.ids['user:bgh.lan']);
    expect(got.sort()).toEqual([h.ids['user:HS001'], h.ids['user:ph.huong']].sort());
  });

  it('Lọc danh sách: status, studentId, gradebookId; phân trang', async () => {
    const list = async (query) =>
      (await h.api('get', '/grade-review-requests', { as: 'bgh.lan', query })).body;
    const all = await list({ limit: 100 });
    expect(all.meta.total).toBe(all.data.length);
    expect((await list({ status: 'REJECTED' })).data.every((r) => r.status === 'REJECTED')).toBe(
      true,
    );
    expect((await list({ gradebookId: books.lit.id })).data.map((r) => r.id)).toEqual([
      books.litReview.id,
    ]);
    expect((await list({ studentId: h.ids.HS003 })).data).toEqual([]);
    const page = await list({ limit: 1 });
    expect(page.data).toHaveLength(1);
    expect(page.meta.total).toBe(all.meta.total);
    h.expectError(
      await h.api('get', '/grade-review-requests', { as: 'bgh.lan', query: { status: 'DONE' } }),
      422,
    );
  });

  it('Audit đủ vòng đời đơn: CREATE, REVIEW, CANCEL', async () => {
    const r = h.expectOk(
      await create('ph.huong', body({ studentId: h.ids.HS001, componentCode: 'GK' })),
      201,
    );
    h.expectOk(await h.api('post', `/grade-review-requests/${r.id}/cancel`, { as: 'ph.huong' }));
    const { rows } = await h.query(
      "SELECT DISTINCT action FROM audit_logs WHERE action LIKE 'GRADE_REVIEW_%'",
    );
    expect(rows.map((x) => x.action).sort()).toEqual([
      'GRADE_REVIEW_CANCEL',
      'GRADE_REVIEW_CREATE',
      'GRADE_REVIEW_REVIEW',
    ]);
  });
});

// ============================================================================ Đầu điểm bị xóa
describe.skipIf(!hasDatabase)('KAN-219 (biên): đầu điểm bị xóa sau khi có đơn', () => {
  const h = createHarness();
  const { entry, book } = setup(h);
  let math;
  let pending;

  beforeAll(async () => {
    await h.start();
    for (const u of USERS) {
      await h.login(u);
    }
    math = await book('MATH', 'gv.an', [entry('HS001', 'TX', 6, 1), entry('HS001', 'CK', 7)]);
    pending = h.expectOk(
      await h.api('post', '/grade-review-requests', {
        as: 'HS001',
        body: { studentId: h.ids.HS001, gradebookId: math.id, componentCode: 'TX', reason: REASON },
      }),
      201,
    );
    h.expectOk(
      await h.api('put', `/gradebooks/${math.id}/scores`, {
        as: 'gv.an',
        body: {
          entries: [{ ...entry('HS001', 'TX', 6, 1), remove: true }],
          reason: 'Bài TX1 không tính vì học sinh nghỉ có phép',
        },
      }),
    );
  });
  afterAll(() => h.stop());

  it('Đơn vẫn xem được nhưng báo đầu điểm đã bị xóa, không lộ điểm cũ', async () => {
    const r = h.expectOk(
      await h.api('get', `/grade-review-requests/${pending.id}`, { as: 'HS001' }),
    );
    expect(r).toMatchObject({ entryRemoved: true, currentScore: null, originalScore: 6 });
  });

  it('Chấp nhận => 409 và KHÔNG hồi sinh điểm đã xóa', async () => {
    h.expectError(
      await h.api('post', `/grade-review-requests/${pending.id}/review`, {
        as: 'gv.an',
        body: { decision: 'APPROVED', newScore: 9 },
      }),
      409,
      'INVALID_STATE',
    );
    const row = await h.one(
      `SELECT score, deleted_at FROM score_entries WHERE gradebook_id = $1 AND component_code = 'TX'`,
      [math.id],
    );
    expect(row).toMatchObject({ score: 6 });
    expect(row.deleted_at).not.toBeNull();
  });

  it('Từ chối vẫn được để đóng đơn', async () => {
    h.expectOk(
      await h.api('post', `/grade-review-requests/${pending.id}/review`, {
        as: 'gv.an',
        body: { decision: 'REJECTED', note: 'Đầu điểm đã bị hủy' },
      }),
    );
  });
});

// ================================================================================== Rate limit
describe.skipIf(!hasDatabase)('KAN-219 (biên): rate limit gửi đơn phúc khảo', () => {
  const h = createHarness({ RATE_LIMIT_ENABLED: 'true' }, { redis: createFakeRedis() });
  const { entry, book } = setup(h);

  beforeAll(async () => {
    await h.start();
    for (const u of ['bgh.lan', 'gv.an', 'HS001']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  it('20 lần / giờ / người; lần 21 => 429', async () => {
    const math = await book('MATH', 'gv.an', [entry('HS001', 'CK', 7)]);
    const b = { studentId: h.ids.HS001, gradebookId: math.id, componentCode: 'CK', reason: REASON };
    for (let i = 0; i < 20; i += 1) {
      const r = h.expectOk(
        await h.api('post', '/grade-review-requests', { as: 'HS001', body: b }),
        201,
      );
      h.expectOk(await h.api('post', `/grade-review-requests/${r.id}/cancel`, { as: 'HS001' }));
    }
    h.expectError(
      await h.api('post', '/grade-review-requests', { as: 'HS001', body: b }),
      429,
      'TOO_MANY_REQUESTS',
    );
  });
});

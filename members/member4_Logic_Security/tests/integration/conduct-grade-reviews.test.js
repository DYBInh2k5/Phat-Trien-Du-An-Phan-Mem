import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Fixture (harness): 10A1 GVCN gv.an; gv.an dạy MATH + GDTC 10A1 HK1; gv.binh dạy LIT 10A1 HK1 và là GVCN 10A2.
 * HS001, HS002 ở 10A1; HS003 ở 10A2; ph.huong là PH của HS001; gv.chi không phụ trách lớp nào.
 */
describe.skipIf(!hasDatabase)('KAN-208 / KAN-211 / KAN-219 / KAN-233', () => {
  const h = createHarness();
  const books = {};

  const entry = (code, componentCode, score) => ({
    enrollmentId: h.ids[`enrollment:${code}`],
    componentCode,
    score,
  });

  /** Mở sổ, nhập điểm, (tùy chọn) nộp + BGH duyệt. */
  async function prepareBook(subject, teacher, entries, { approve = true } = {}) {
    const book = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: teacher,
        body: { classId: h.ids['10A1'], subjectId: h.ids[subject], semesterId: h.ids.hk1 },
      }),
      201,
    );
    h.expectOk(
      await h.api('put', `/gradebooks/${book.id}/scores`, { as: teacher, body: { entries } }),
    );
    if (approve) {
      h.expectOk(await h.api('post', `/gradebooks/${book.id}/submit`, { as: teacher }));
      h.expectOk(await h.api('post', `/gradebooks/${book.id}/approve`, { as: 'bgh.lan' }));
    }
    return book;
  }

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

  // ------------------------------------------------------------------ KAN-233
  describe('KAN-233: GVBM chỉ xem sổ điểm đúng lớp + môn được phân công', () => {
    beforeAll(async () => {
      books.math = await prepareBook(
        'MATH',
        'gv.an',
        [entry('HS001', 'CK', 7), entry('HS001', 'GK', 6)],
        {
          approve: false,
        },
      );
      books.lit = await prepareBook('LIT', 'gv.binh', [entry('HS001', 'CK', 5)], {
        approve: false,
      });
    });

    it('gv.binh (dạy Văn 10A1) không xem được sổ Toán 10A1 và lịch sử của nó', async () => {
      h.expectError(await h.api('get', `/gradebooks/${books.math.id}`, { as: 'gv.binh' }), 403);
      h.expectError(
        await h.api('get', `/gradebooks/${books.math.id}/history`, { as: 'gv.binh' }),
        403,
      );
      h.expectOk(await h.api('get', `/gradebooks/${books.lit.id}`, { as: 'gv.binh' }));
    });

    it('GVCN (gv.an) xem mọi môn của lớp mình; BGH xem tất cả; GV khác 403', async () => {
      h.expectOk(await h.api('get', `/gradebooks/${books.lit.id}`, { as: 'gv.an' }));
      h.expectOk(await h.api('get', `/gradebooks/${books.math.id}`, { as: 'bgh.lan' }));
      h.expectError(await h.api('get', `/gradebooks/${books.lit.id}`, { as: 'gv.chi' }), 403);
    });

    it('Danh sách sổ điểm lọc theo môn được phân công', async () => {
      const codes = async (as) =>
        h.expectOk(await h.api('get', '/gradebooks', { as })).map((b) => b.subject.code);
      expect(await codes('gv.binh')).toEqual(['LIT']);
      expect((await codes('gv.an')).sort()).toEqual(['LIT', 'MATH']);
      expect((await codes('bgh.lan')).sort()).toEqual(['LIT', 'MATH']);
      expect(await codes('gv.chi')).toEqual([]);
    });

    it('Bảng điểm HS: GVBM chỉ thấy điểm CHƯA công bố của môn mình dạy', async () => {
      const grades = async (as) =>
        h.expectOk(
          await h.api('get', `/students/${h.ids.HS001}/grades`, {
            as,
            query: { semesterId: h.ids.hk1 },
          }),
        );
      const bySubject = (data) =>
        Object.fromEntries(data.subjects.map((s) => [s.subject.code, s.entries.length]));
      expect(bySubject(await grades('gv.binh'))).toMatchObject({ MATH: 0, LIT: 1 });
      expect(bySubject(await grades('gv.an'))).toMatchObject({ MATH: 2, LIT: 1 });
      expect(bySubject(await grades('HS001'))).toMatchObject({ MATH: 0, LIT: 0 });
    });

    it('Sổ đã công bố: GVBM thấy điểm môn khác như HS/PH', async () => {
      h.expectOk(await h.api('post', `/gradebooks/${books.math.id}/submit`, { as: 'gv.an' }));
      h.expectOk(await h.api('post', `/gradebooks/${books.math.id}/approve`, { as: 'bgh.lan' }));
      h.expectOk(await h.api('post', `/gradebooks/${books.lit.id}/submit`, { as: 'gv.binh' }));
      h.expectOk(await h.api('post', `/gradebooks/${books.lit.id}/approve`, { as: 'bgh.lan' }));
      const data = h.expectOk(
        await h.api('get', `/students/${h.ids.HS001}/grades`, {
          as: 'gv.binh',
          query: { semesterId: h.ids.hk1 },
        }),
      );
      const math = data.subjects.find((s) => s.subject.code === 'MATH');
      expect(math).toMatchObject({ published: true });
      expect(math.entries).toHaveLength(2);
    });
  });

  // ------------------------------------------------------------------ KAN-208
  describe('KAN-208: nhật ký rèn luyện — chỉ GVCN của lớp và BGH được ghi', () => {
    let record;
    const body = () => ({
      studentId: h.ids.HS001,
      semesterId: h.ids.hk1,
      recordDate: '2025-10-10',
      kind: 'VI_PHAM',
      title: 'Đi học muộn',
      description: 'Đến lớp lúc 7h20',
    });

    it('GVCN ghi được; GVBM dạy lớp => 403; GV ngoài lớp => 404; HS => 403', async () => {
      record = h.expectOk(
        await h.api('post', '/conduct-records', { as: 'gv.an', body: body() }),
        201,
      );
      expect(record).toMatchObject({
        kind: 'VI_PHAM',
        recordDate: '2025-10-10',
        student: { studentCode: 'HS001' },
        class: { name: '10A1' },
        semester: { code: 'HK1' },
        recordedBy: { id: h.ids['user:gv.an'] },
      });
      h.expectError(
        await h.api('post', '/conduct-records', { as: 'gv.binh', body: body() }),
        403,
        'FORBIDDEN',
      );
      h.expectError(await h.api('post', '/conduct-records', { as: 'gv.chi', body: body() }), 404);
      h.expectError(await h.api('post', '/conduct-records', { as: 'HS001', body: body() }), 403);
      h.expectError(await h.api('post', '/conduct-records', { as: 'ph.huong', body: body() }), 403);
    });

    it('BGH ghi cho mọi lớp; GVCN 10A2 ghi cho HS lớp mình', async () => {
      h.expectOk(
        await h.api('post', '/conduct-records', {
          as: 'bgh.lan',
          body: { ...body(), kind: 'KHEN_THUONG', title: 'Đạt giải nhì Toán cấp trường' },
        }),
        201,
      );
      h.expectOk(
        await h.api('post', '/conduct-records', {
          as: 'gv.binh',
          body: {
            ...body(),
            studentId: h.ids.HS003,
            kind: 'NHAN_XET',
            title: 'Tích cực phát biểu',
          },
        }),
        201,
      );
    });

    it('Validate: ngày ngoài học kỳ, kind sai, field lạ => 422', async () => {
      for (const bad of [
        { ...body(), recordDate: '2026-03-01' },
        { ...body(), kind: 'KHAC' },
        { ...body(), title: 'ab' },
        { ...body(), enrollmentId: h.ids['enrollment:HS001'] },
      ]) {
        h.expectError(await h.api('post', '/conduct-records', { as: 'gv.an', body: bad }), 422);
      }
    });

    it('Xem theo phạm vi: HS/PH chỉ của mình/con; HS khác => 404', async () => {
      const list = async (as, query) =>
        h.expectOk(await h.api('get', '/conduct-records', { as, query }));
      expect((await list('HS001')).map((r) => r.student.studentCode)).toEqual(['HS001', 'HS001']);
      expect((await list('ph.huong')).every((r) => r.student.studentCode === 'HS001')).toBe(true);
      expect((await list('HS003')).map((r) => r.student.studentCode)).toEqual(['HS003']);
      expect(await list('bgh.lan', { kind: 'NHAN_XET' })).toHaveLength(1);
      expect(await list('gv.chi')).toEqual([]);
      h.expectError(await h.api('get', `/conduct-records/${record.id}`, { as: 'HS003' }), 404);
      h.expectOk(await h.api('get', `/conduct-records/${record.id}`, { as: 'ph.huong' }));
    });

    it('Sửa / xóa: GVBM => 403; GVCN được; xóa mềm rồi => 404', async () => {
      const patch = { title: 'Đi học muộn 15 phút', description: null };
      h.expectError(
        await h.api('patch', `/conduct-records/${record.id}`, { as: 'gv.binh', body: patch }),
        403,
      );
      const updated = h.expectOk(
        await h.api('patch', `/conduct-records/${record.id}`, { as: 'gv.an', body: patch }),
      );
      expect(updated).toMatchObject({
        title: 'Đi học muộn 15 phút',
        description: null,
        updatedBy: h.ids['user:gv.an'],
      });
      h.expectError(
        await h.api('patch', `/conduct-records/${record.id}`, {
          as: 'gv.an',
          body: { recordDate: '2026-02-01' },
        }),
        422,
      );
      h.expectError(
        await h.api('patch', `/conduct-records/${record.id}`, { as: 'gv.an', body: {} }),
        422,
      );
      h.expectError(await h.api('delete', `/conduct-records/${record.id}`, { as: 'gv.binh' }), 403);
      h.expectOk(await h.api('delete', `/conduct-records/${record.id}`, { as: 'gv.an' }));
      h.expectError(await h.api('get', `/conduct-records/${record.id}`, { as: 'gv.an' }), 404);
      h.expectError(await h.api('delete', `/conduct-records/${record.id}`, { as: 'gv.an' }), 404);
      const actions = await h.query(
        "SELECT action FROM audit_logs WHERE entity_id = $1 AND action LIKE 'CONDUCT_RECORD_%' ORDER BY created_at",
        [record.id],
      );
      expect(actions.rows.map((r) => r.action)).toEqual([
        'CONDUCT_RECORD_CREATE',
        'CONDUCT_RECORD_UPDATE',
        'CONDUCT_RECORD_DELETE',
      ]);
    });
  });

  // ------------------------------------------------------------------ KAN-211 + KAN-219
  describe('KAN-211 / KAN-219: đơn phúc khảo điểm', () => {
    let mathReview;
    let litReview;
    const reviewBody = (extra = {}) => ({
      studentId: h.ids.HS001,
      gradebookId: books.math.id,
      componentCode: 'CK',
      reason: 'Em nghĩ bài cuối kỳ bị chấm sót câu 3',
      ...extra,
    });
    const scoreOf = async (gradebookId, componentCode) =>
      (
        await h.one(
          `SELECT score FROM score_entries
           WHERE gradebook_id = $1 AND enrollment_id = $2 AND component_code = $3 AND deleted_at IS NULL`,
          [gradebookId, h.ids['enrollment:HS001'], componentCode],
        )
      ).score;

    it('HS gửi đơn cho chính mình; trùng đơn đang chờ => 409', async () => {
      mathReview = h.expectOk(
        await h.api('post', '/grade-review-requests', { as: 'HS001', body: reviewBody() }),
        201,
      );
      expect(mathReview).toMatchObject({
        status: 'PENDING',
        originalScore: 7,
        currentScore: 7,
        componentCode: 'CK',
        subject: { id: h.ids.MATH },
        student: { studentCode: 'HS001' },
        submittedBy: h.ids['user:HS001'],
      });
      h.expectError(
        await h.api('post', '/grade-review-requests', { as: 'ph.huong', body: reviewBody() }),
        409,
      );
    });

    it('KAN-211 chống IDOR: PH/HS gửi cho học sinh không phải con/mình => 404; GV => 403', async () => {
      h.expectError(
        await h.api('post', '/grade-review-requests', {
          as: 'ph.huong',
          body: reviewBody({ studentId: h.ids.HS002 }),
        }),
        404,
      );
      h.expectError(
        await h.api('post', '/grade-review-requests', {
          as: 'HS003',
          body: reviewBody({ componentCode: 'GK' }),
        }),
        404,
      );
      h.expectError(
        await h.api('post', '/grade-review-requests', { as: 'gv.an', body: reviewBody() }),
        403,
      );
    });

    it('Đầu điểm không tồn tại => 404; lý do ngắn => 422; môn nhận xét => 422; sổ chưa duyệt => 409', async () => {
      h.expectError(
        await h.api('post', '/grade-review-requests', {
          as: 'HS001',
          body: reviewBody({ componentCode: 'TX' }),
        }),
        404,
      );
      h.expectError(
        await h.api('post', '/grade-review-requests', {
          as: 'HS001',
          body: reviewBody({ reason: 'ngắn' }),
        }),
        422,
      );
      const gdtc = await prepareBook('GDTC', 'gv.an', [
        { enrollmentId: h.ids['enrollment:HS001'], componentCode: 'CK', commentResult: 'DAT' },
      ]);
      h.expectError(
        await h.api('post', '/grade-review-requests', {
          as: 'HS001',
          body: reviewBody({ gradebookId: gdtc.id }),
        }),
        422,
      );
      // Sổ còn DRAFT => điểm chưa công bố, chưa phúc khảo được.
      await h.query(
        `INSERT INTO teaching_assignments (teacher_id, class_id, subject_id, school_year_id, semester_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [h.ids['teacher:gv.an'], h.ids['10A1'], h.ids.MATH, h.ids.year, h.ids.hk2],
      );
      const draft = h.expectOk(
        await h.api('post', '/gradebooks', {
          as: 'gv.an',
          body: { classId: h.ids['10A1'], subjectId: h.ids.MATH, semesterId: h.ids.hk2 },
        }),
        201,
      );
      h.expectOk(
        await h.api('put', `/gradebooks/${draft.id}/scores`, {
          as: 'gv.an',
          body: { entries: [entry('HS001', 'CK', 9)] },
        }),
      );
      h.expectError(
        await h.api('post', '/grade-review-requests', {
          as: 'HS001',
          body: reviewBody({ gradebookId: draft.id }),
        }),
        409,
        'INVALID_STATE',
      );
    });

    it('Xem theo phạm vi: PH thấy đơn của con; GVBM môn khác / HS khác => 404', async () => {
      h.expectOk(await h.api('get', `/grade-review-requests/${mathReview.id}`, { as: 'ph.huong' }));
      h.expectOk(await h.api('get', `/grade-review-requests/${mathReview.id}`, { as: 'gv.an' }));
      for (const as of ['gv.binh', 'gv.chi', 'HS003']) {
        h.expectError(await h.api('get', `/grade-review-requests/${mathReview.id}`, { as }), 404);
      }
      const list = async (as) =>
        h.expectOk(await h.api('get', '/grade-review-requests', { as })).map((r) => r.id);
      expect(await list('ph.huong')).toEqual([mathReview.id]);
      expect(await list('gv.binh')).toEqual([]);
      expect(await list('HS003')).toEqual([]);
      expect(await list('bgh.lan')).toEqual([mathReview.id]);
    });

    it('GVBM được phân công nhận thông báo đơn mới (không lộ điểm)', async () => {
      const n = await h.one(
        "SELECT body FROM notifications WHERE user_id = $1 AND type = 'GRADE_REVIEW_SUBMITTED'",
        [h.ids['user:gv.an']],
      );
      expect(n.body).toContain('HS001');
      expect(n.body).not.toMatch(/\b7\b/);
    });

    it('Duyệt: GVCN không dạy môn => 403; thiếu newScore => 422; từ chối thiếu ghi chú => 400', async () => {
      litReview = h.expectOk(
        await h.api('post', '/grade-review-requests', {
          as: 'ph.huong',
          body: reviewBody({ gradebookId: books.lit.id }),
        }),
        201,
      );
      // gv.an là GVCN 10A1 (xem được) nhưng không dạy Văn => không được duyệt.
      h.expectOk(await h.api('get', `/grade-review-requests/${litReview.id}`, { as: 'gv.an' }));
      h.expectError(
        await h.api('post', `/grade-review-requests/${litReview.id}/review`, {
          as: 'gv.an',
          body: { decision: 'APPROVED', newScore: 6 },
        }),
        403,
      );
      h.expectError(
        await h.api('post', `/grade-review-requests/${litReview.id}/review`, {
          as: 'HS001',
          body: { decision: 'APPROVED', newScore: 6 },
        }),
        403,
      );
      h.expectError(
        await h.api('post', `/grade-review-requests/${litReview.id}/review`, {
          as: 'gv.binh',
          body: { decision: 'APPROVED' },
        }),
        422,
      );
      h.expectError(
        await h.api('post', `/grade-review-requests/${litReview.id}/review`, {
          as: 'gv.binh',
          body: { decision: 'REJECTED' },
        }),
        400,
        'REASON_REQUIRED',
      );
    });

    it('Chấp nhận: sửa điểm trong sổ APPROVED, ghi audit có lý do, báo HS + PH', async () => {
      const reviewed = h.expectOk(
        await h.api('post', `/grade-review-requests/${litReview.id}/review`, {
          as: 'gv.binh',
          body: { decision: 'APPROVED', newScore: 6.5, note: 'Chấm lại, cộng 1.5 điểm câu 3' },
        }),
      );
      expect(reviewed).toMatchObject({
        status: 'APPROVED',
        originalScore: 5,
        newScore: 6.5,
        currentScore: 6.5,
        reviewedBy: h.ids['user:gv.binh'],
      });
      expect(await scoreOf(books.lit.id, 'CK')).toBe(6.5);
      const audit = await h.one(
        "SELECT reason FROM audit_logs WHERE action = 'GRADE_UPDATE_AFTER_APPROVAL' AND reason LIKE $1",
        [`%${litReview.id}%`],
      );
      expect(audit.reason).toContain('Chấm lại');
      const recipients = await h.query(
        "SELECT user_id FROM notifications WHERE type = 'GRADE_REVIEW_REVIEWED' AND entity_id = $1",
        [litReview.id],
      );
      expect(recipients.rows.map((r) => r.user_id).sort()).toEqual(
        [h.ids['user:HS001'], h.ids['user:ph.huong']].sort(),
      );
      h.expectError(
        await h.api('post', `/grade-review-requests/${litReview.id}/review`, {
          as: 'gv.binh',
          body: { decision: 'REJECTED', note: 'Duyệt lại' },
        }),
        409,
      );
    });

    it('KAN-227: sổ LOCKED => không ghi đè điểm qua phúc khảo; vẫn từ chối được', async () => {
      h.expectOk(await h.api('post', `/gradebooks/${books.math.id}/lock`, { as: 'gv.an' }));
      h.expectError(
        await h.api('post', `/grade-review-requests/${mathReview.id}/review`, {
          as: 'gv.an',
          body: { decision: 'APPROVED', newScore: 8 },
        }),
        409,
        'INVALID_STATE',
      );
      expect(await scoreOf(books.math.id, 'CK')).toBe(7);
      const rejected = h.expectOk(
        await h.api('post', `/grade-review-requests/${mathReview.id}/review`, {
          as: 'bgh.lan',
          body: { decision: 'REJECTED', note: 'Đã chấm lại, giữ nguyên điểm' },
        }),
      );
      expect(rejected).toMatchObject({ status: 'REJECTED', newScore: null, currentScore: 7 });
    });

    it('Hủy đơn: chỉ người gửi, chỉ khi đang chờ', async () => {
      const pending = h.expectOk(
        await h.api('post', '/grade-review-requests', {
          as: 'ph.huong',
          body: reviewBody({ componentCode: 'GK' }),
        }),
        201,
      );
      h.expectError(
        await h.api('post', `/grade-review-requests/${pending.id}/cancel`, { as: 'HS001' }),
        403,
      );
      const cancelled = h.expectOk(
        await h.api('post', `/grade-review-requests/${pending.id}/cancel`, { as: 'ph.huong' }),
      );
      expect(cancelled.status).toBe('CANCELLED');
      h.expectError(
        await h.api('post', `/grade-review-requests/${pending.id}/cancel`, { as: 'ph.huong' }),
        409,
      );
      // Hủy xong thì gửi lại được (chỉ chặn trùng đơn ĐANG CHỜ).
      h.expectOk(
        await h.api('post', '/grade-review-requests', {
          as: 'HS001',
          body: reviewBody({ componentCode: 'GK' }),
        }),
        201,
      );
    });
  });
});

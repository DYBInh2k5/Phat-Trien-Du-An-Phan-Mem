import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Máy trạng thái sổ điểm, kiểm VÉT CẠN: mọi trạng thái × mọi thao tác × người thao tác.
 *   DRAFT ──submit──▶ SUBMITTED ──approve──▶ APPROVED ──lock──▶ LOCKED
 *     ▲──── reject ─────┘                       ▲──── unlock ─────┘
 * Mỗi ô dùng một lớp + sổ riêng (tạo bằng SQL) để các ô không ảnh hưởng nhau.
 * Sau mỗi thao tác kiểm cả mã HTTP lẫn trạng thái THẬT trong DB (thất bại thì không được đổi).
 */
const LONG = 'Sửa điểm theo đơn phúc khảo đã được duyệt';
const STATES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'LOCKED'];

/** [tên, actor, method, path hậu tố, body, kết quả theo trạng thái: [status HTTP, trạng thái sau]] */
const ACTIONS = [
  [
    'nhập điểm không lý do (GVBM)',
    'gv.an',
    'put',
    'scores',
    (h) => ({ entries: [score(h, 6)] }),
    { DRAFT: [200], SUBMITTED: [409], APPROVED: [400], LOCKED: [409] },
  ],
  [
    'nhập điểm có lý do >= 20 (GVBM)',
    'gv.an',
    'put',
    'scores',
    (h) => ({ entries: [score(h, 6)], reason: LONG }),
    { DRAFT: [200], SUBMITTED: [409], APPROVED: [200], LOCKED: [409] },
  ],
  [
    'nhập điểm bởi GV không được phân công',
    'gv.chi',
    'put',
    'scores',
    (h) => ({ entries: [score(h, 6)], reason: LONG }),
    { DRAFT: [403], SUBMITTED: [403], APPROVED: [403], LOCKED: [403] },
  ],
  [
    'nộp sổ (GVBM)',
    'gv.an',
    'post',
    'submit',
    null,
    { DRAFT: [200, 'SUBMITTED'], SUBMITTED: [409], APPROVED: [409], LOCKED: [409] },
  ],
  [
    'nộp sổ bởi GV không được phân công',
    'gv.chi',
    'post',
    'submit',
    null,
    { DRAFT: [403], SUBMITTED: [403], APPROVED: [403], LOCKED: [403] },
  ],
  [
    'duyệt (BGH)',
    'bgh.lan',
    'post',
    'approve',
    null,
    { DRAFT: [409], SUBMITTED: [200, 'APPROVED'], APPROVED: [409], LOCKED: [409] },
  ],
  [
    'duyệt bởi GV',
    'gv.an',
    'post',
    'approve',
    null,
    { DRAFT: [403], SUBMITTED: [403], APPROVED: [403], LOCKED: [403] },
  ],
  [
    'trả sổ có lý do (BGH)',
    'bgh.lan',
    'post',
    'reject',
    () => ({ reason: 'Thiếu điểm TX của 2 em' }),
    { DRAFT: [409], SUBMITTED: [200, 'DRAFT'], APPROVED: [409], LOCKED: [409] },
  ],
  [
    'khóa sổ (BGH)',
    'bgh.lan',
    'post',
    'lock',
    null,
    { DRAFT: [409], SUBMITTED: [409], APPROVED: [200, 'LOCKED'], LOCKED: [409] },
  ],
  [
    'khóa sổ bởi GVBM không phải GVCN',
    'gv.an',
    'post',
    'lock',
    null,
    { DRAFT: [403], SUBMITTED: [403], APPROVED: [403], LOCKED: [403] },
  ],
  [
    'mở khóa có lý do (BGH)',
    'bgh.lan',
    'post',
    'unlock',
    () => ({ reason: 'Cần sửa điểm phúc khảo' }),
    { DRAFT: [409], SUBMITTED: [409], APPROVED: [409], LOCKED: [200, 'APPROVED'] },
  ],
  [
    'mở khóa bởi GV',
    'gv.an',
    'post',
    'unlock',
    () => ({ reason: 'Cần sửa điểm phúc khảo' }),
    { DRAFT: [403], SUBMITTED: [403], APPROVED: [403], LOCKED: [403] },
  ],
];

function score(h, value) {
  return { enrollmentId: h.cell.enrollmentId, componentCode: 'CK', score: value };
}

const CELLS = ACTIONS.flatMap((action) => STATES.map((state) => [action[0], state, action]));

describe.skipIf(!hasDatabase)('Máy trạng thái sổ điểm: vét cạn trạng thái × thao tác', () => {
  const h = createHarness();
  const cells = new Map();

  /** Lớp riêng + 1 học sinh + phân công gv.an dạy Toán HK1; GVCN là gv.chi (không ai trong ma trận). */
  async function newCell(index) {
    const klass = await h.one(
      'INSERT INTO classes (school_year_id, grade_level, name) VALUES ($1, 10, $2) RETURNING id',
      [h.ids.year, `SM${index}`],
    );
    const student = await h.one(
      'INSERT INTO students (student_code, full_name) VALUES ($1, $2) RETURNING id',
      [`SM${String(index).padStart(3, '0')}`, `Học sinh ${index}`],
    );
    const enrollment = await h.one(
      'INSERT INTO enrollments (student_id, class_id, school_year_id) VALUES ($1, $2, $3) RETURNING id',
      [student.id, klass.id, h.ids.year],
    );
    await h.query(
      `INSERT INTO teaching_assignments (teacher_id, class_id, subject_id, school_year_id, semester_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [h.ids['teacher:gv.an'], klass.id, h.ids.MATH, h.ids.year, h.ids.hk1],
    );
    return { classId: klass.id, enrollmentId: enrollment.id };
  }

  async function bringTo(cell, state) {
    h.cell = cell;
    const book = h.expectOk(
      await h.api('post', '/gradebooks', {
        as: 'gv.an',
        body: { classId: cell.classId, subjectId: h.ids.MATH, semesterId: h.ids.hk1 },
      }),
      201,
    );
    h.expectOk(
      await h.api('put', `/gradebooks/${book.id}/scores`, {
        as: 'gv.an',
        body: { entries: [score(h, 5)] },
      }),
    );
    const steps = { DRAFT: [], SUBMITTED: ['submit'], APPROVED: ['submit', 'approve'] };
    steps.LOCKED = [...steps.APPROVED, 'lock'];
    for (const step of steps[state]) {
      h.expectOk(
        await h.api('post', `/gradebooks/${book.id}/${step}`, {
          as: step === 'submit' ? 'gv.an' : 'bgh.lan',
        }),
      );
    }
    return book.id;
  }

  beforeAll(async () => {
    await h.start();
    for (const u of ['bgh.lan', 'gv.an', 'gv.chi']) {
      await h.login(u);
    }
    let i = 0;
    for (const [name, state] of CELLS) {
      const cell = await newCell(i);
      i += 1;
      cell.gradebookId = await bringTo(cell, state);
      cells.set(`${name}|${state}`, cell);
    }
  });
  afterAll(() => h.stop());

  it.each(CELLS)('%s khi sổ đang %s', async (name, state, action) => {
    const [, actor, method, suffix, makeBody, expected] = action;
    const cell = cells.get(`${name}|${state}`);
    h.cell = cell;
    const [status, next = state] = expected[state];
    const res = await h.api(method, `/gradebooks/${cell.gradebookId}/${suffix}`, {
      as: actor,
      body: makeBody ? makeBody(h) : undefined,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    const { status: stored } = await h.one('SELECT status FROM gradebooks WHERE id = $1', [
      cell.gradebookId,
    ]);
    expect(stored).toBe(next);
  });

  it('thao tác thất bại không để lại dấu: điểm không đổi ở sổ SUBMITTED / LOCKED', async () => {
    for (const state of ['SUBMITTED', 'LOCKED']) {
      const cell = cells.get(`nhập điểm có lý do >= 20 (GVBM)|${state}`);
      const { score: value } = await h.one(
        'SELECT score FROM score_entries WHERE gradebook_id = $1 AND deleted_at IS NULL',
        [cell.gradebookId],
      );
      expect(value).toBe(5);
    }
  });

  it('mỗi lần chuyển trạng thái thành công đều có đúng 1 dòng audit', async () => {
    const cell = cells.get('khóa sổ (BGH)|APPROVED');
    const { rows } = await h.query(
      `SELECT action FROM audit_logs WHERE entity_id = $1 AND action LIKE 'GRADEBOOK_%'
       ORDER BY created_at, id`,
      [cell.gradebookId],
    );
    expect(rows.map((r) => r.action)).toEqual([
      'GRADEBOOK_CREATE',
      'GRADEBOOK_SUBMIT',
      'GRADEBOOK_APPROVE',
      'GRADEBOOK_LOCK',
    ]);
  });

  it('trả sổ / mở khóa: lý do thiếu, 9 ký tự => 400; đúng 10 ký tự (biên) => 200', async () => {
    const cell = await newCell(900);
    const id = await bringTo(cell, 'SUBMITTED');
    for (const reason of ['', '123456789']) {
      h.expectError(
        await h.api('post', `/gradebooks/${id}/reject`, { as: 'bgh.lan', body: { reason } }),
        400,
        'REASON_REQUIRED',
      );
    }
    h.expectOk(
      await h.api('post', `/gradebooks/${id}/reject`, {
        as: 'bgh.lan',
        body: { reason: '1234567890' },
      }),
    );
    h.expectError(await h.api('post', `/gradebooks/${id}/reject`, { as: 'bgh.lan' }), 422);
  });

  it('GVCN của lớp (không dạy môn) được khóa sổ; GVCN lớp khác thì không', async () => {
    const cell = await newCell(901);
    await h.query(
      'INSERT INTO homeroom_assignments (class_id, school_year_id, teacher_id) VALUES ($1, $2, $3)',
      [cell.classId, h.ids.year, h.ids['teacher:gv.chi']],
    );
    const id = await bringTo(cell, 'APPROVED');
    await h.login('gv.binh');
    h.expectError(await h.api('post', `/gradebooks/${id}/lock`, { as: 'gv.binh' }), 403);
    const locked = h.expectOk(await h.api('post', `/gradebooks/${id}/lock`, { as: 'gv.chi' }));
    expect(locked.status).toBe('LOCKED');
  });
});

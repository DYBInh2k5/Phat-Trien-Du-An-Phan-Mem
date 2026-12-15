import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  calcSemesterAverage,
  calcYearAverage,
  classifyAcademicResult,
} from '../../src/modules/academic/domain/index.js';
import { createHarness, hasDatabase } from '../helpers/harness.js';
import { seeded } from '../helpers/seeded.js';

/**
 * Công thức điểm tồn tại ở HAI nơi: hàm JS (domain) và view SQL (v_subject_semester_averages,
 * v_subject_year_averages). Test này nạp hàng trăm bộ điểm ngẫu nhiên (seed cố định) vào DB rồi so
 * từng kết quả với hàm JS: lệch dù 0.1 điểm là đỏ.
 */
const STUDENTS = 60;

/** Quy tắc môn nhận xét trong view (bản JS để đối chiếu): CK Đạt và >= 2/3 số lần Đạt. */
function commentRule(entries) {
  const ck = entries.find((e) => e.code === 'CK');
  if (!ck) {
    return null;
  }
  const dat = entries.filter((e) => e.value === 'DAT').length;
  return ck.value === 'DAT' && 3 * dat >= 2 * entries.length ? 'DAT' : 'CHUA_DAT';
}

describe.skipIf(!hasDatabase)('So khớp công thức điểm JS ↔ SQL (TT22)', () => {
  const h = createHarness();
  const rand = seeded(2026);
  const score = () => Math.round(rand() * 100) / 10;
  const enrollments = [];
  const expected = new Map(); // `${gradebookId}|${enrollmentId}` -> giá trị JS
  const expectedComment = new Map();
  const books = {};

  async function insertEntries(gradebookId, rows) {
    await h.query(
      `INSERT INTO score_entries (gradebook_id, enrollment_id, class_id, component_code, sequence_no,
                                  score, comment_result, entered_by)
       SELECT $1, e, $2, c, s, sc, cr, $3
       FROM unnest($4::uuid[], $5::text[], $6::int[], $7::numeric[], $8::text[]) AS t(e, c, s, sc, cr)`,
      [
        gradebookId,
        h.ids['10A1'],
        h.ids['user:gv.an'],
        rows.map((r) => r.enrollmentId),
        rows.map((r) => r.code),
        rows.map((r) => r.seq),
        rows.map((r) => r.score ?? null),
        rows.map((r) => r.comment ?? null),
      ],
    );
  }

  async function createBook(subject, semester) {
    const { id } = await h.one(
      `INSERT INTO gradebooks (class_id, subject_id, school_year_id, semester_id)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [h.ids['10A1'], h.ids[subject], h.ids.year, h.ids[semester]],
    );
    return id;
  }

  /** Mỗi học sinh: 1..4 đầu TX + GK + CK; ~10% thiếu GK hoặc CK (=> null). */
  async function fillScoreBook(gradebookId) {
    const rows = [];
    for (const enrollmentId of enrollments) {
      const tx = Array.from({ length: 1 + Math.floor(rand() * 4) }, () => score());
      const gk = rand() < 0.05 ? null : score();
      const ck = rand() < 0.05 ? null : score();
      for (const [i, value] of tx.entries()) {
        rows.push({ enrollmentId, code: 'TX', seq: i + 1, score: value });
      }
      if (gk !== null) {
        rows.push({ enrollmentId, code: 'GK', seq: 1, score: gk });
      }
      if (ck !== null) {
        rows.push({ enrollmentId, code: 'CK', seq: 1, score: ck });
      }
      expected.set(`${gradebookId}|${enrollmentId}`, calcSemesterAverage({ tx, gk, ck }));
    }
    await insertEntries(gradebookId, rows);
  }

  beforeAll(async () => {
    await h.start();
    await h.login('gv.an');
    // 60 học sinh mới trong 10A1 (ngoài HS001, HS002 của fixture).
    for (let i = 0; i < STUDENTS; i += 1) {
      const { id } = await h.one(
        'INSERT INTO students (student_code, full_name) VALUES ($1, $2) RETURNING id',
        [`P${String(i).padStart(3, '0')}`, `Học sinh ${i}`],
      );
      const e = await h.one(
        'INSERT INTO enrollments (student_id, class_id, school_year_id) VALUES ($1, $2, $3) RETURNING id',
        [id, h.ids['10A1'], h.ids.year],
      );
      enrollments.push(e.id);
    }
    books.mathHk1 = await createBook('MATH', 'hk1');
    books.mathHk2 = await createBook('MATH', 'hk2');
    books.litHk1 = await createBook('LIT', 'hk1');
    for (const id of [books.mathHk1, books.mathHk2, books.litHk1]) {
      await fillScoreBook(id);
    }
    // Môn nhận xét: 1..5 lần đánh giá TX + CK, xác suất Đạt 75%.
    books.gdtc = await createBook('GDTC', 'hk1');
    const rows = [];
    for (const enrollmentId of enrollments) {
      const list = Array.from({ length: 1 + Math.floor(rand() * 5) }, (_, i) => ({
        enrollmentId,
        code: 'TX',
        seq: i + 1,
        comment: rand() < 0.75 ? 'DAT' : 'CHUA_DAT',
      }));
      if (rand() < 0.95) {
        list.push({ enrollmentId, code: 'CK', seq: 1, comment: rand() < 0.8 ? 'DAT' : 'CHUA_DAT' });
      }
      rows.push(...list);
      expectedComment.set(
        enrollmentId,
        commentRule(list.map((r) => ({ code: r.code, value: r.comment }))),
      );
    }
    await insertEntries(books.gdtc, rows);
  });
  afterAll(() => h.stop());

  it(`ĐTBmhk: view SQL = hàm JS cho ${STUDENTS * 3} học sinh × sổ`, async () => {
    const { rows } = await h.query(
      `SELECT gradebook_id, enrollment_id, average_score FROM v_subject_semester_averages
       WHERE gradebook_id = ANY($1)`,
      [[books.mathHk1, books.mathHk2, books.litHk1]],
    );
    expect(rows).toHaveLength(STUDENTS * 3);
    const mismatches = rows.filter(
      (r) => r.average_score !== expected.get(`${r.gradebook_id}|${r.enrollment_id}`),
    );
    expect(mismatches).toEqual([]);
    // Có cả trường hợp thiếu điểm (null) để chắc nhánh "chưa đủ" cũng được so.
    expect(rows.some((r) => r.average_score === null)).toBe(true);
  });

  it('ĐTBmcn: view SQL = calcYearAverage(HK1, HK2)', async () => {
    const { rows } = await h.query(
      `SELECT e.id AS enrollment_id, y.hk1_average, y.hk2_average, y.year_average
       FROM v_subject_year_averages y
       JOIN enrollments e ON e.student_id = y.student_id AND e.school_year_id = y.school_year_id
       WHERE y.subject_id = $1 AND e.id = ANY($2)`,
      [h.ids.MATH, enrollments],
    );
    expect(rows).toHaveLength(STUDENTS);
    for (const r of rows) {
      const hk1 = expected.get(`${books.mathHk1}|${r.enrollment_id}`);
      const hk2 = expected.get(`${books.mathHk2}|${r.enrollment_id}`);
      expect([r.hk1_average, r.hk2_average]).toEqual([hk1, hk2]);
      expect(r.year_average, r.enrollment_id).toBe(calcYearAverage(hk1, hk2));
    }
  });

  it('Môn nhận xét: view SQL = quy tắc "CK Đạt và >= 2/3 số lần Đạt"', async () => {
    const { rows } = await h.query(
      'SELECT enrollment_id, comment_result FROM v_subject_semester_averages WHERE gradebook_id = $1',
      [books.gdtc],
    );
    expect(rows).toHaveLength(STUDENTS);
    for (const r of rows) {
      expect(r.comment_result, r.enrollment_id).toBe(expectedComment.get(r.enrollment_id));
    }
    const values = new Set(rows.map((r) => r.comment_result));
    expect(values.has('DAT') && values.has('CHUA_DAT')).toBe(true);
  });

  it('API trả đúng số của view: GET /gradebooks/{id} (cả lớp)', async () => {
    const book = h.expectOk(await h.api('get', `/gradebooks/${books.mathHk1}`, { as: 'gv.an' }));
    const sample = book.students.filter((s) => enrollments.includes(s.enrollmentId));
    expect(sample).toHaveLength(STUDENTS);
    for (const s of sample) {
      expect(s.result?.averageScore ?? null).toBe(
        expected.get(`${books.mathHk1}|${s.enrollmentId}`),
      );
    }
  });

  it('API bảng điểm học sinh: học lực = classifyAcademicResult trên chính các ĐTB đó', async () => {
    for (const enrollmentId of enrollments.slice(0, 15)) {
      const { student_id: studentId } = await h.one(
        'SELECT student_id FROM enrollments WHERE id = $1',
        [enrollmentId],
      );
      const data = h.expectOk(
        await h.api('get', `/students/${studentId}/grades`, {
          as: 'gv.an',
          query: { semesterId: h.ids.hk1 },
        }),
      );
      const scored = data.subjects.filter((s) => s.subject.evaluationMode === 'SCORE');
      const commented = data.subjects.filter((s) => s.subject.evaluationMode === 'COMMENT');
      const bookOf = { [h.ids.MATH]: books.mathHk1, [h.ids.LIT]: books.litHk1 };
      expect(scored).toHaveLength(2);
      for (const s of scored) {
        expect(s.averageScore).toBe(expected.get(`${bookOf[s.subject.id]}|${enrollmentId}`));
      }
      expect(data.academicResult).toBe(
        classifyAcademicResult({
          scoreAverages: scored.map((s) => s.averageScore),
          commentResults: commented.map((s) => s.commentResult),
        }),
      );
    }
  });
});

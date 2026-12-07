import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Lớp bảo vệ cuối cùng nằm ở DB: kể cả code API có bug hoặc ai đó sửa thẳng bằng SQL,
 * các luật nghiệp vụ quan trọng vẫn đúng. Test gọi SQL trực tiếp, không qua API.
 */
describe.skipIf(!hasDatabase)('Ràng buộc & trigger trong database', () => {
  const h = createHarness();
  let book;
  let commentBook;

  /** Chạy SQL trong transaction với ngữ cảnh actor (giống withTransaction của API). */
  async function asActor(actorId, reason, fn) {
    const client = await h.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        "SELECT set_config('app.actor_user_id', $1, true), set_config('app.change_reason', $2, true)",
        [actorId ?? '', reason ?? ''],
      );
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  const rejects = (promise, pattern) => expect(promise).rejects.toThrow(pattern);
  const status = async (id) =>
    (await h.one('SELECT status FROM gradebooks WHERE id = $1', [id])).status;
  const move = (id, to, actor, reason) =>
    asActor(actor, reason, (c) =>
      c.query('UPDATE gradebooks SET status = $2 WHERE id = $1', [id, to]),
    );
  const entry = (gradebookId, code, component, seq, score, extra = {}) =>
    h.query(
      `INSERT INTO score_entries (gradebook_id, enrollment_id, class_id, component_code, sequence_no,
                                  score, comment_result, entered_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        gradebookId,
        h.ids[`enrollment:${code}`],
        extra.classId ?? h.ids['10A1'],
        component,
        seq,
        score,
        extra.comment ?? null,
        h.ids['user:gv.an'],
      ],
    );

  beforeAll(async () => {
    await h.start();
    const insert = (subject) =>
      h.one(
        `INSERT INTO gradebooks (class_id, subject_id, school_year_id, semester_id)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [h.ids['10A1'], h.ids[subject], h.ids.year, h.ids.hk1],
      );
    book = (await insert('MATH')).id;
    commentBook = (await insert('GDTC')).id;
  });
  afterAll(() => h.stop());

  describe('sổ điểm (máy trạng thái)', () => {
    it('sổ mới bắt buộc DRAFT; không trùng lớp+môn+học kỳ', async () => {
      await rejects(
        h.query(
          `INSERT INTO gradebooks (class_id, subject_id, school_year_id, semester_id, status)
           VALUES ($1, $2, $3, $4, 'APPROVED')`,
          [h.ids['10A2'], h.ids.MATH, h.ids.year, h.ids.hk1],
        ),
        /DRAFT/,
      );
      await rejects(
        h.query(
          'INSERT INTO gradebooks (class_id, subject_id, school_year_id, semester_id) VALUES ($1, $2, $3, $4)',
          [h.ids['10A1'], h.ids.MATH, h.ids.year, h.ids.hk1],
        ),
        /duplicate key|uq_/,
      );
    });

    it('chặn nhảy cóc (DRAFT → APPROVED / LOCKED) và chuyển không có actor', async () => {
      await rejects(move(book, 'APPROVED', h.ids['user:bgh.lan']), /không hợp lệ/);
      await rejects(move(book, 'LOCKED', h.ids['user:bgh.lan']), /không hợp lệ/);
      await rejects(move(book, 'SUBMITTED', null), /actor_user_id/);
      expect(await status(book)).toBe('DRAFT');
    });

    it('không đổi được lớp/môn/học kỳ của sổ', async () => {
      await rejects(
        h.query('UPDATE gradebooks SET subject_id = $2 WHERE id = $1', [book, h.ids.LIT]),
        /Không được đổi/,
      );
    });

    it('submit tự điền submitted_at/by + ghi audit; trả sổ cần lý do >= 10 và xóa submitted_*', async () => {
      await entry(book, 'HS001', 'TX', 1, 8);
      await entry(book, 'HS001', 'GK', 1, 7);
      await entry(book, 'HS001', 'CK', 1, 9);
      await move(book, 'SUBMITTED', h.ids['user:gv.an']);
      const submitted = await h.one(
        'SELECT submitted_by, submitted_at FROM gradebooks WHERE id = $1',
        [book],
      );
      expect(submitted.submitted_by).toBe(h.ids['user:gv.an']);
      expect(submitted.submitted_at).toBeInstanceOf(Date);

      await rejects(move(book, 'DRAFT', h.ids['user:bgh.lan'], 'ngắn'), /10 ký tự/);
      await move(book, 'DRAFT', h.ids['user:bgh.lan'], 'Thiếu điểm TX lần 2');
      const rejected = await h.one('SELECT submitted_by FROM gradebooks WHERE id = $1', [book]);
      expect(rejected.submitted_by).toBeNull();

      const { rows } = await h.query(
        "SELECT action, reason FROM audit_logs WHERE entity_id = $1 AND entity_table = 'gradebooks' ORDER BY created_at",
        [book],
      );
      expect(rows.map((r) => r.action)).toEqual(['GRADEBOOK_SUBMIT', 'GRADEBOOK_REJECT']);
      expect(rows[1].reason).toBe('Thiếu điểm TX lần 2');
    });
  });

  describe('đầu điểm', () => {
    it('CHECK: điểm 0..10, một trong score/comment, sequence > 1 chỉ cho TX', async () => {
      await rejects(
        entry(book, 'HS002', 'TX', 1, 11),
        /ck_score_entries_score|numeric field overflow/,
      );
      await rejects(entry(book, 'HS002', 'TX', 1, -1), /ck_score_entries_score/);
      await rejects(entry(book, 'HS002', 'GK', 2, 7), /ck_score_entries_sequence_no/);
      await rejects(entry(book, 'HS002', 'TX', 10, 7), /ck_score_entries_sequence_no/);
      await rejects(
        entry(book, 'HS002', 'TX', 1, 7, { comment: 'DAT' }),
        /ck_score_entries_one_value/,
      );
      await rejects(entry(book, 'HS002', 'TX', 1, null), /one_value|không nhận/);
    });

    it('không trùng (sổ, học sinh, đầu điểm, lần)', async () => {
      await rejects(entry(book, 'HS001', 'TX', 1, 5), /duplicate key|uq_/);
    });

    it('học sinh lớp khác không vào được sổ của lớp này (FK kép enrollment + class)', async () => {
      await rejects(entry(book, 'HS003', 'TX', 1, 5), /foreign key|fk_/);
      await rejects(
        entry(book, 'HS003', 'TX', 1, 5, { classId: h.ids['10A2'] }),
        /foreign key|fk_|lớp/,
      );
    });

    it('đúng kiểu môn: môn nhận xét không nhận điểm số và ngược lại', async () => {
      await rejects(entry(commentBook, 'HS001', 'CK', 1, 8), /evaluation_mode|không nhận/);
      await rejects(
        entry(book, 'HS002', 'CK', 1, null, { comment: 'DAT' }),
        /evaluation_mode|không nhận/,
      );
      await entry(commentBook, 'HS001', 'CK', 1, null, { comment: 'DAT' });
    });

    it('không đổi khóa của đầu điểm', async () => {
      await rejects(
        h.query(
          "UPDATE score_entries SET sequence_no = 3 WHERE gradebook_id = $1 AND component_code = 'TX'",
          [book],
        ),
        /immutable|Không được đổi khóa/,
      );
    });

    it('sổ SUBMITTED / LOCKED: chặn INSERT, UPDATE, DELETE', async () => {
      await move(book, 'SUBMITTED', h.ids['user:gv.an']);
      await rejects(entry(book, 'HS002', 'TX', 1, 5), /SUBMITTED/);
      await rejects(
        h.query('UPDATE score_entries SET score = 10 WHERE gradebook_id = $1', [book]),
        /SUBMITTED/,
      );
      await rejects(
        h.query('DELETE FROM score_entries WHERE gradebook_id = $1', [book]),
        /SUBMITTED/,
      );
    });

    it('sổ APPROVED: sửa cần actor + lý do >= 20, ghi audit kèm before/after', async () => {
      await move(book, 'APPROVED', h.ids['user:bgh.lan']);
      const update = (actor, reason) =>
        asActor(actor, reason, (c) =>
          c.query(
            "UPDATE score_entries SET score = 9.5 WHERE gradebook_id = $1 AND component_code = 'CK'",
            [book],
          ),
        );
      await rejects(update(null, 'Lý do đủ dài hơn hai mươi ký tự'), /actor_user_id/);
      await rejects(update(h.ids['user:gv.an'], 'quá ngắn'), /20 ký tự/);
      await update(h.ids['user:gv.an'], 'Phúc khảo: chấm sót câu 3 phần tự luận');
      const audit = await h.one(
        "SELECT before_data->>'score' AS before, after_data->>'score' AS after, reason FROM audit_logs WHERE action = 'GRADE_UPDATE_AFTER_APPROVAL'",
      );
      expect(audit).toEqual({
        before: '9.0',
        after: '9.5',
        reason: 'Phúc khảo: chấm sót câu 3 phần tự luận',
      });
      const row = await h.one(
        "SELECT updated_by FROM score_entries WHERE gradebook_id = $1 AND component_code = 'CK'",
        [book],
      );
      expect(row.updated_by).toBe(h.ids['user:gv.an']);
    });

    it('view ĐTBmhk + khóa sổ chụp snapshot vào subject_term_results', async () => {
      // (8 + 2*7 + 3*9.5) / 6 = 8.4166 => 8.4
      const avg = await h.one(
        'SELECT average_score, tx_count, required_tx_count FROM v_subject_semester_averages WHERE gradebook_id = $1 AND enrollment_id = $2',
        [book, h.ids['enrollment:HS001']],
      );
      expect(avg).toMatchObject({ average_score: 8.4, required_tx_count: 4 });
      expect(Number(avg.tx_count)).toBe(1);
      await move(book, 'LOCKED', h.ids['user:bgh.lan']);
      const snap = await h.one(
        'SELECT average_score FROM subject_term_results WHERE gradebook_id = $1',
        [book],
      );
      expect(snap.average_score).toBe(8.4);
      await rejects(move(book, 'APPROVED', h.ids['user:bgh.lan'], 'ngắn'), /10 ký tự/);
      await rejects(move(book, 'DRAFT', h.ids['user:bgh.lan'], 'Lý do đủ dài'), /không hợp lệ/);
    });

    it('ĐTBmcn = (HK1 + 2·HK2) / 3 qua view năm học', async () => {
      const hk2 = await h.one(
        `INSERT INTO gradebooks (class_id, subject_id, school_year_id, semester_id) VALUES ($1, $2, $3, $4) RETURNING id`,
        [h.ids['10A1'], h.ids.MATH, h.ids.year, h.ids.hk2],
      );
      await entry(hk2.id, 'HS001', 'TX', 1, 10);
      await entry(hk2.id, 'HS001', 'GK', 1, 10);
      await entry(hk2.id, 'HS001', 'CK', 1, 10);
      const year = await h.one(
        'SELECT hk1_average, hk2_average, year_average FROM v_subject_year_averages WHERE student_id = $1 AND subject_id = $2',
        [h.ids.HS001, h.ids.MATH],
      );
      // (8.4 + 2*10) / 3 = 9.47 => 9.5
      expect(year).toEqual({ hk1_average: 8.4, hk2_average: 10, year_average: 9.5 });
    });
  });

  describe('cảnh báo theo người nhận', () => {
    let alertId;

    beforeAll(async () => {
      alertId = (
        await h.one(
          "INSERT INTO system_alerts (alert_type, severity, title, message) VALUES ('TEST_ALERT', 'INFO', 't', 'm') RETURNING id",
        )
      ).id;
    });

    it('mới phải OPEN; ACK/DISMISS tự điền thời điểm; DISMISSED là trạng thái cuối', async () => {
      await rejects(
        h.query(
          "INSERT INTO alert_recipients (alert_id, user_id, status) VALUES ($1, $2, 'DISMISSED')",
          [alertId, h.ids['user:bgh.lan']],
        ),
        /OPEN/,
      );
      await h.query('INSERT INTO alert_recipients (alert_id, user_id) VALUES ($1, $2)', [
        alertId,
        h.ids['user:bgh.lan'],
      ]);
      const set = (s) =>
        h.query('UPDATE alert_recipients SET status = $3 WHERE alert_id = $1 AND user_id = $2', [
          alertId,
          h.ids['user:bgh.lan'],
          s,
        ]);
      await set('ACKNOWLEDGED');
      await set('DISMISSED');
      const row = await h.one(
        'SELECT acknowledged_at, dismissed_at FROM alert_recipients WHERE alert_id = $1',
        [alertId],
      );
      expect(row.acknowledged_at).toBeInstanceOf(Date);
      expect(row.dismissed_at).toBeInstanceOf(Date);
      await rejects(set('OPEN'), /không hợp lệ/);
      await rejects(set('ACKNOWLEDGED'), /không hợp lệ/);
      await rejects(
        h.query('UPDATE alert_recipients SET user_id = $2 WHERE alert_id = $1', [
          alertId,
          h.ids['user:gv.an'],
        ]),
        /Không được đổi/,
      );
    });
  });

  describe('hồ sơ, tài khoản, xóa mềm', () => {
    it('chỉ gắn hồ sơ học sinh với tài khoản có role HS', async () => {
      await rejects(
        h.query('UPDATE students SET user_id = $2 WHERE id = $1', [
          h.ids.HS002,
          h.ids['user:gv.an'],
        ]),
        /ck_students_user_role|role/,
      );
    });

    it('username không phân biệt hoa thường; được dùng lại sau khi xóa mềm', async () => {
      const hash = (await h.one('SELECT password_hash FROM users WHERE username = $1', ['admin']))
        .password_hash;
      await rejects(
        h.query(
          "INSERT INTO users (username, password_hash, full_name) VALUES ('ADMIN', $1, 'x')",
          [hash],
        ),
        /uq_users_username_active/,
      );
      await h.query("UPDATE users SET deleted_at = now() WHERE username = 'gv.chi'");
      await h.query(
        "INSERT INTO users (username, password_hash, full_name) VALUES ('GV.CHI', $1, 'mới')",
        [hash],
      );
    });

    it('mã học sinh KHÔNG được tái sử dụng kể cả khi đã xóa mềm', async () => {
      await h.query("UPDATE students SET deleted_at = now() WHERE student_code = 'HS002'");
      await rejects(
        h.query("INSERT INTO students (student_code, full_name) VALUES ('HS002', 'Người khác')"),
        /uq_students_student_code/,
      );
      await h.query("UPDATE students SET deleted_at = NULL WHERE student_code = 'HS002'");
    });

    it('CHECK định dạng: SĐT, email, URL ảnh https, mật khẩu phải là bcrypt', async () => {
      const id = h.ids['user:bgh.lan'];
      await rejects(
        h.query("UPDATE users SET phone = '12ab' WHERE id = $1", [id]),
        /ck_users_phone_format/,
      );
      await rejects(
        h.query("UPDATE users SET email = 'khong-hop-le' WHERE id = $1", [id]),
        /ck_users_email_format/,
      );
      await rejects(
        h.query("UPDATE users SET avatar_url = 'http://x/a.png' WHERE id = $1", [id]),
        /ck_users_avatar_url/,
      );
      await rejects(
        h.query("UPDATE users SET password_hash = 'plaintext' WHERE id = $1", [id]),
        /ck_users_password_hash/,
      );
      await rejects(
        h.query("UPDATE students SET photo_url = 'ftp://x' WHERE id = $1", [h.ids.HS001]),
        /ck_students_photo_url/,
      );
    });

    it('updated_at tự cập nhật; created_at không đổi', async () => {
      const before = await h.one('SELECT created_at, updated_at FROM students WHERE id = $1', [
        h.ids.HS001,
      ]);
      await new Promise((resolve) => setTimeout(resolve, 15));
      await h.query("UPDATE students SET address = 'Đà Nẵng' WHERE id = $1", [h.ids.HS001]);
      const after = await h.one('SELECT created_at, updated_at FROM students WHERE id = $1', [
        h.ids.HS001,
      ]);
      expect(after.created_at).toEqual(before.created_at);
      expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
    });

    it('khóa chính uuid v7 tăng dần theo thời gian', async () => {
      const { rows } = await h.query('SELECT uuidv7() AS a');
      const { rows: later } = await h.query('SELECT uuidv7() AS b');
      expect(rows[0].a.charAt(14)).toBe('7');
      expect(later[0].b > rows[0].a).toBe(true);
    });

    it('xóa cứng bị chặn bởi FK RESTRICT (phải xóa mềm)', async () => {
      await rejects(
        h.query('DELETE FROM classes WHERE id = $1', [h.ids['10A1']]),
        /foreign key|fk_/,
      );
    });
  });

  describe('đơn nghỉ & điểm danh', () => {
    it('đơn: từ ngày <= đến ngày; REJECTED bắt buộc ghi chú; vắng có phép phải gắn đơn', async () => {
      const insert = (from, to) =>
        h.query(
          'INSERT INTO leave_requests (student_id, submitted_by, from_date, to_date, reason) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [h.ids.HS001, h.ids['user:ph.huong'], from, to, 'Bị ốm nặng'],
        );
      await rejects(insert('2025-10-05', '2025-10-01'), /ck_leave_requests/);
      const { rows } = await insert('2025-10-01', '2025-10-02');
      await rejects(
        h.query(
          "UPDATE leave_requests SET status = 'REJECTED', reviewed_at = now(), reviewed_by = $2 WHERE id = $1",
          [rows[0].id, h.ids['user:gv.an']],
        ),
        /ck_leave_requests_review/,
      );
      await rejects(
        h.query(
          `INSERT INTO attendance_records (enrollment_id, class_id, attendance_date, session, status, recorded_by)
           VALUES ($1, $2, '2025-10-01', 'SANG', 'ABSENT_EXCUSED', $3)`,
          [h.ids['enrollment:HS001'], h.ids['10A1'], h.ids['user:gv.an']],
        ),
        /ck_attendance_records_excused/,
      );
    });
  });

  describe('updated_at khi ghi đồng thời (race tìm thấy bởi E2E)', () => {
    it('transaction bắt đầu TRƯỚC khi dòng được tạo vẫn UPDATE được, updated_at không lùi', async () => {
      const early = new pg.Client({ connectionString: h.url });
      const late = new pg.Client({ connectionString: h.url });
      await early.connect();
      await late.connect();
      try {
        // B mở transaction trước => now() của B bị "đóng băng" tại thời điểm này
        await early.query('BEGIN');
        await early.query('SELECT now()');
        await new Promise((resolve) => setTimeout(resolve, 30));
        // A tạo dòng và commit SAU đó => created_at của dòng > now() của B
        const { rows } = await late.query(
          "INSERT INTO subjects (code, name) VALUES ('RACE_TS', 'Đua thời gian') RETURNING id, created_at",
        );
        // Trước khi sửa: ck_subjects_updated_after_created => lỗi 23514
        const { rows: updated } = await early.query(
          "UPDATE subjects SET name = 'Đã sửa' WHERE id = $1 RETURNING created_at, updated_at",
          [rows[0].id],
        );
        await early.query('COMMIT');
        expect(updated[0].updated_at.getTime()).toBeGreaterThanOrEqual(
          updated[0].created_at.getTime(),
        );
      } finally {
        await early.end();
        await late.end();
      }
    });

    it('updated_at vẫn tiến lên với UPDATE bình thường', async () => {
      const before = await h.one("SELECT updated_at FROM subjects WHERE code = 'RACE_TS'");
      await new Promise((resolve) => setTimeout(resolve, 5));
      const after = await h.one(
        "UPDATE subjects SET name = 'Sửa lần 2' WHERE code = 'RACE_TS' RETURNING updated_at",
      );
      expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
    });
  });
});

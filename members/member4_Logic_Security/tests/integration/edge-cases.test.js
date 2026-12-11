import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase, PASSWORD } from '../helpers/harness.js';

const REASON = 'Phúc khảo bài kiểm tra cuối kỳ, chấm sót câu 3';

describe.skipIf(!hasDatabase)('Ca biên: đồng thời, bảo mật, xóa mềm, phân trang', () => {
  const h = createHarness();

  const openBook = async (subject = 'MATH', as = 'gv.an') =>
    h.expectOk(
      await h.api('post', '/gradebooks', {
        as,
        body: { classId: h.ids['10A1'], subjectId: h.ids[subject], semesterId: h.ids.hk1 },
      }),
      201,
    );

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

  describe('đồng thời', () => {
    it('2 request nộp cùng một sổ cùng lúc: đúng 1 thành công, 1 nhận 409', async () => {
      const book = await openBook();
      const results = await Promise.all([
        h.api('post', `/gradebooks/${book.id}/submit`, { as: 'gv.an' }),
        h.api('post', `/gradebooks/${book.id}/submit`, { as: 'gv.an' }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const approvals = await Promise.all(
        [1, 2, 3].map(() => h.api('post', `/gradebooks/${book.id}/approve`, { as: 'bgh.lan' })),
      );
      expect(approvals.filter((r) => r.status === 200)).toHaveLength(1);
      const { n } = await h.one(
        "SELECT count(*)::int AS n FROM audit_logs WHERE entity_id = $1 AND action = 'GRADEBOOK_APPROVE'",
        [book.id],
      );
      expect(n).toBe(1);
    });

    it('2 người cùng mở một sổ: 1 tạo được, 1 nhận 409 (không tạo trùng)', async () => {
      const body = { classId: h.ids['10A1'], subjectId: h.ids.LIT, semesterId: h.ids.hk1 };
      const results = await Promise.all([
        h.api('post', '/gradebooks', { as: 'gv.binh', body }),
        h.api('post', '/gradebooks', { as: 'bgh.lan', body }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    });

    it('nhập điểm song song nhiều lần vào cùng ô: không sinh dòng trùng', async () => {
      const book = h.expectOk(
        await h.api('post', '/gradebooks', {
          as: 'gv.an',
          body: { classId: h.ids['10A1'], subjectId: h.ids.GDTC, semesterId: h.ids.hk1 },
        }),
        201,
      );
      const save = (result) =>
        h.api('put', `/gradebooks/${book.id}/scores`, {
          as: 'gv.an',
          body: {
            entries: [
              {
                enrollmentId: h.ids['enrollment:HS002'],
                componentCode: 'CK',
                commentResult: result,
              },
            ],
          },
        });
      const results = await Promise.all([save('DAT'), save('CHUA_DAT'), save('DAT')]);
      expect(results.every((r) => r.status < 500)).toBe(true);
      const { n } = await h.one(
        'SELECT count(*)::int AS n FROM score_entries WHERE gradebook_id = $1 AND deleted_at IS NULL',
        [book.id],
      );
      expect(n).toBe(1);
    });
  });

  describe('bảo mật', () => {
    it('chặn mass assignment: field lạ => 422 (không tự nâng quyền được)', async () => {
      h.expectError(
        await h.api('patch', '/users/me', { as: 'HS001', body: { roles: ['ADMIN'] } }),
        422,
      );
      h.expectError(
        await h.api('patch', '/users/me', {
          as: 'HS001',
          body: { fullName: 'A', status: 'ACTIVE' },
        }),
        422,
      );
      h.expectError(
        await h.api('post', '/students', {
          as: 'bgh.lan',
          body: { studentCode: 'HS777', fullName: 'A', userId: h.ids['user:admin'] },
        }),
        422,
      );
      const me = h.expectOk(await h.api('get', '/auth/me', { as: 'HS001' }));
      expect(me.user.roles).toEqual(['HS']);
    });

    it('chuỗi kiểu SQL injection trong tìm kiếm chỉ là dữ liệu', async () => {
      for (const q of ["' OR 1=1 --", "'; DROP TABLE students; --", '%', '_']) {
        const students = h.expectOk(
          await h.api('get', '/students', { as: 'bgh.lan', query: { q } }),
        );
        expect(students).toEqual([]);
        h.expectOk(await h.api('get', '/users', { as: 'admin', query: { q } }));
      }
      const { n } = await h.one('SELECT count(*)::int AS n FROM students');
      expect(n).toBe(3);
    });

    it('tìm kiếm tiếng Việt có dấu, không phân biệt hoa thường', async () => {
      const found = h.expectOk(
        await h.api('get', '/students', { as: 'bgh.lan', query: { q: 'nguyễn thị ánh' } }),
      );
      expect(found.map((s) => s.studentCode)).toEqual(['HS001', 'HS003']);
    });

    it('thu hồi role có hiệu lực NGAY với token đang dùng (role đọc từ DB mỗi request)', async () => {
      h.expectOk(
        await h.api('post', `/users/${h.ids['user:gv.chi']}/roles`, {
          as: 'admin',
          body: { role: 'BGH' },
        }),
      );
      h.expectOk(await h.api('get', '/dashboard/bgh', { as: 'gv.chi' }));
      h.expectOk(
        await h.api('delete', `/users/${h.ids['user:gv.chi']}/roles/BGH`, { as: 'admin' }),
      );
      h.expectError(await h.api('get', '/dashboard/bgh', { as: 'gv.chi' }), 403);
    });

    it('tài khoản bị khóa: không login được (cùng thông báo), token cũ hết hiệu lực', async () => {
      const session = await h.login('HS003');
      await h.query("UPDATE users SET status = 'LOCKED' WHERE id = $1", [h.ids['user:HS003']]);
      const res = await h.api('post', '/auth/login', {
        body: { username: 'HS003', password: PASSWORD },
      });
      h.expectError(res, 401, 'INVALID_CREDENTIALS');
      h.expectError(await h.api('get', '/auth/me', { token: session.accessToken }), 401);
      h.expectError(
        await h.api('post', '/auth/refresh', { body: { refreshToken: session.refreshToken } }),
        401,
      );
      await h.query("UPDATE users SET status = 'ACTIVE' WHERE id = $1", [h.ids['user:HS003']]);
    });

    it('đăng nhập không phân biệt hoa thường username', async () => {
      const res = await h.api('post', '/auth/login', {
        body: { username: 'BGH.LAN', password: PASSWORD },
      });
      expect(h.expectOk(res).user.username).toBe('bgh.lan');
    });

    it('impersonate: thao tác được ghi audit kèm người đang đăng nhập thay', async () => {
      const imp = h.expectOk(
        await h.api('post', '/auth/switch-role', {
          as: 'admin',
          body: { targetUserId: h.ids['user:gv.an'] },
        }),
      );
      h.expectOk(
        await h.api('post', '/leave-requests', {
          token: (await h.login('ph.huong')).accessToken,
          body: {
            studentId: h.ids.HS001,
            fromDate: '2025-12-01',
            toDate: '2025-12-01',
            reason: 'Đi khám bệnh',
          },
        }),
        201,
      );
      const leave = (await h.one("SELECT id FROM leave_requests WHERE reason = 'Đi khám bệnh'")).id;
      h.expectOk(
        await h.api('post', `/leave-requests/${leave}/review`, {
          token: imp.accessToken,
          body: { decision: 'APPROVED' },
        }),
      );
      const audit = await h.one(
        "SELECT actor_user_id, impersonated_by_user_id FROM audit_logs WHERE action = 'LEAVE_REQUEST_REVIEW' AND entity_id = $1",
        [leave],
      );
      expect(audit).toEqual({
        actor_user_id: h.ids['user:gv.an'],
        impersonated_by_user_id: h.ids['user:admin'],
      });
    });

    it('bị hủy phân công thì mất quyền sửa điểm ngay', async () => {
      const assignment = h.expectOk(
        await h.api('post', '/teaching-assignments', {
          as: 'bgh.lan',
          body: {
            teacherId: h.ids['teacher:gv.chi'],
            classId: h.ids['10A2'],
            subjectId: h.ids.LIT,
            semesterId: h.ids.hk1,
          },
        }),
        201,
      );
      const book = h.expectOk(
        await h.api('post', '/gradebooks', {
          as: 'gv.chi',
          body: { classId: h.ids['10A2'], subjectId: h.ids.LIT, semesterId: h.ids.hk1 },
        }),
        201,
      );
      const entries = [{ enrollmentId: h.ids['enrollment:HS003'], componentCode: 'TX', score: 9 }];
      h.expectOk(
        await h.api('put', `/gradebooks/${book.id}/scores`, { as: 'gv.chi', body: { entries } }),
      );
      h.expectOk(
        await h.api('delete', `/teaching-assignments/${assignment.id}`, { as: 'bgh.lan' }),
      );
      h.expectError(
        await h.api('put', `/gradebooks/${book.id}/scores`, { as: 'gv.chi', body: { entries } }),
        403,
      );
      h.expectError(await h.api('get', `/gradebooks/${book.id}`, { as: 'gv.chi' }), 403);
    });

    it('GVCN lớp khác duyệt đơn của HS lớp mình (gv.binh – HS003) được; GV ngoài phạm vi => 404', async () => {
      const leave = h.expectOk(
        await h.api('post', '/leave-requests', {
          as: 'HS003',
          body: {
            studentId: h.ids.HS003,
            fromDate: '2025-11-03',
            toDate: '2025-11-03',
            reason: 'Việc gia đình',
          },
        }),
        201,
      );
      h.expectError(
        await h.api('post', `/leave-requests/${leave.id}/review`, {
          as: 'gv.an',
          body: { decision: 'APPROVED' },
        }),
        404, // gv.an không phụ trách HS003 => không thấy đơn
      );
      const done = h.expectOk(
        await h.api('post', `/leave-requests/${leave.id}/review`, {
          as: 'gv.binh',
          body: { decision: 'REJECTED', note: 'Cần giấy xác nhận' },
        }),
      );
      expect(done).toMatchObject({ status: 'REJECTED', reviewNote: 'Cần giấy xác nhận' });
    });
  });

  describe('dữ liệu & validate', () => {
    it('điểm danh học sinh không thuộc lớp => 422 (FK kép)', async () => {
      h.expectError(
        await h.api('post', '/attendance', {
          as: 'bgh.lan',
          body: {
            classId: h.ids['10A1'],
            date: '2025-10-10',
            records: [{ enrollmentId: h.ids['enrollment:HS003'], status: 'PRESENT' }],
          },
        }),
        422,
      );
    });

    it('vắng có phép phải kèm đơn => vi phạm ràng buộc trả 422 BUSINESS_RULE_VIOLATION', async () => {
      const res = await h.api('post', '/attendance', {
        as: 'gv.an',
        body: {
          classId: h.ids['10A1'],
          date: '2025-10-10',
          records: [{ enrollmentId: h.ids['enrollment:HS002'], status: 'ABSENT_EXCUSED' }],
        },
      });
      h.expectError(res, 422, 'BUSINESS_RULE_VIOLATION');
      expect(res.body.error.details.constraint).toBe('ck_attendance_records_excused');
    });

    it('giới hạn kích thước lô: > 500 đầu điểm / > 100 bản ghi điểm danh => 422', async () => {
      const book = (await h.one("SELECT id FROM gradebooks WHERE status = 'DRAFT' LIMIT 1")).id;
      const entries = Array.from({ length: 501 }, (_, i) => ({
        enrollmentId: h.ids['enrollment:HS001'],
        componentCode: 'TX',
        sequenceNo: (i % 9) + 1,
        score: 5,
      }));
      h.expectError(
        await h.api('put', `/gradebooks/${book}/scores`, { as: 'bgh.lan', body: { entries } }),
        422,
      );
      const records = Array.from({ length: 101 }, () => ({
        enrollmentId: h.ids['enrollment:HS001'],
        status: 'PRESENT',
      }));
      h.expectError(
        await h.api('post', '/attendance', {
          as: 'bgh.lan',
          body: { classId: h.ids['10A1'], date: '2025-10-11', records },
        }),
        422,
      );
    });

    it('phân trang: trang vượt quá => rỗng; limit/page sai => 422', async () => {
      const res = await h.api('get', '/students', { as: 'bgh.lan', query: { page: 9, limit: 2 } });
      expect(h.expectOk(res)).toEqual([]);
      expect(res.body.meta).toEqual({ page: 9, limit: 2, total: 3, totalPages: 2 });
      h.expectError(await h.api('get', '/students', { as: 'bgh.lan', query: { limit: 101 } }), 422);
      h.expectError(await h.api('get', '/students', { as: 'bgh.lan', query: { page: 0 } }), 422);
      h.expectError(await h.api('get', '/students', { as: 'bgh.lan', query: { foo: 'bar' } }), 422);
      h.expectError(
        await h.api('get', '/audit-logs', { as: 'admin', query: { limit: 'abc' } }),
        422,
      );
    });

    it('học kỳ chưa có sổ điểm: bảng điểm rỗng, chưa xếp loại', async () => {
      const grades = h.expectOk(
        await h.api('get', `/students/${h.ids.HS001}/grades`, {
          as: 'HS001',
          query: { semesterId: h.ids.hk2 },
        }),
      );
      expect(grades).toMatchObject({ subjects: [], academicResult: null });
      expect(grades.semester.termNo).toBe(2);
    });

    it('xóa mềm học sinh: biến mất khỏi danh sách/lớp, mã không tái sử dụng', async () => {
      const s = h.expectOk(
        await h.api('post', '/students', {
          as: 'bgh.lan',
          body: { studentCode: 'HS500', fullName: 'Tạm Thời' },
        }),
        201,
      );
      h.expectOk(
        await h.api('post', `/classes/${h.ids['10A2']}/enrollments`, {
          as: 'bgh.lan',
          body: { studentId: s.id },
        }),
        201,
      );
      h.expectOk(await h.api('delete', `/students/${s.id}`, { as: 'bgh.lan' }));
      const roster = h.expectOk(
        await h.api('get', `/classes/${h.ids['10A2']}/students`, { as: 'bgh.lan' }),
      );
      expect(roster.map((x) => x.studentCode)).toEqual(['HS003']);
      h.expectError(
        await h.api('post', '/students', {
          as: 'bgh.lan',
          body: { studentCode: 'HS500', fullName: 'Khác' },
        }),
        409,
      );
      const row = await h.one('SELECT deleted_at FROM students WHERE id = $1', [s.id]);
      expect(row.deleted_at).toBeInstanceOf(Date);
    });

    it('cảnh báo gửi tới user không tồn tại => 422 (FK), không tạo nửa vời', async () => {
      const before = await h.one('SELECT count(*)::int AS n FROM system_alerts');
      h.expectError(
        await h.api('post', '/alerts', {
          as: 'bgh.lan',
          body: {
            alertType: 'TEST_ALERT',
            title: 't',
            message: 'm',
            recipientUserIds: [h.ids.HS001],
          },
        }),
        422,
      );
      const after = await h.one('SELECT count(*)::int AS n FROM system_alerts');
      expect(after.n).toBe(before.n);
    });

    it('lỗi giữa transaction => rollback toàn bộ (tạo user + hồ sơ GV trùng mã)', async () => {
      h.expectError(
        await h.api('post', '/users', {
          as: 'admin',
          body: {
            username: 'gv.trung',
            password: PASSWORD,
            fullName: 'Trùng Mã',
            roles: ['GV'],
            staffCode: 'GV001',
          },
        }),
        409,
      );
      expect(await h.one("SELECT id FROM users WHERE username = 'gv.trung'")).toBeUndefined();
    });

    it('sửa điểm sau duyệt qua API: lý do đúng 20 ký tự được chấp nhận (biên)', async () => {
      const book = (
        await h.one(
          "SELECT g.id FROM gradebooks g JOIN subjects s ON s.id = g.subject_id WHERE g.status = 'APPROVED' AND s.code = 'MATH'",
        )
      ).id;
      const body = (reason) => ({
        entries: [{ enrollmentId: h.ids['enrollment:HS001'], componentCode: 'TX', score: 6 }],
        reason,
      });
      h.expectError(
        await h.api('put', `/gradebooks/${book}/scores`, {
          as: 'gv.an',
          body: body('x'.repeat(19)),
        }),
        400,
        'REASON_REQUIRED',
      );
      h.expectError(
        await h.api('put', `/gradebooks/${book}/scores`, {
          as: 'gv.an',
          body: body(`   ${'x'.repeat(19)}   `),
        }),
        400,
      );
      h.expectOk(
        await h.api('put', `/gradebooks/${book}/scores`, {
          as: 'gv.an',
          body: body('x'.repeat(20)),
        }),
      );
      h.expectOk(
        await h.api('put', `/gradebooks/${book}/scores`, { as: 'gv.an', body: body(REASON) }),
      );
    });
  });
});

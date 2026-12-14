import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase, PASSWORD } from '../helpers/harness.js';

/**
 * Đua request: bắn N request GIỐNG NHAU cùng lúc vào cùng một tài nguyên.
 * Luật chung: đúng 1 thành công, phần còn lại nhận 4xx rõ ràng (thường 409), KHÔNG 500,
 * và trong DB không có bản ghi trùng.
 */
const N = 8;
const statuses = async (fn) =>
  (await Promise.all(Array.from({ length: N }, (_, i) => fn(i)))).map((r) => r.status);
const count = (list, value) => list.filter((s) => s === value).length;

describe.skipIf(!hasDatabase)('Đua request trên nhiều API', () => {
  const h = createHarness();

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'gv.binh', 'HS001', 'ph.huong']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  it('tạo học sinh cùng mã: 1 × 201, còn lại 409, DB có đúng 1 dòng', async () => {
    const list = await statuses(() =>
      h.api('post', '/students', {
        as: 'bgh.lan',
        body: { studentCode: 'RACE01', fullName: 'Đua Một' },
      }),
    );
    expect(count(list, 201), String(list)).toBe(1);
    expect(count(list, 409), String(list)).toBe(N - 1);
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM students WHERE student_code = 'RACE01'",
    );
    expect(n).toBe(1);
  });

  it('tự đăng ký cùng một học sinh: đúng 1 tài khoản được tạo', async () => {
    const list = await statuses(() =>
      h.api('post', '/auth/register', {
        body: { role: 'HS', studentCode: 'HS002', dateOfBirth: '2010-07-02', password: PASSWORD },
      }),
    );
    expect(count(list, 201), String(list)).toBe(1);
    expect(
      list.every((s) => s === 201 || s === 409),
      String(list),
    ).toBe(true);
    const { n } = await h.one(`SELECT count(*)::int AS n FROM users WHERE username = 'HS002'`);
    expect(n).toBe(1);
  });

  it('PH tự đăng ký cùng SĐT: đúng 1 tài khoản, hồ sơ PH gắn đúng 1 user', async () => {
    const list = await statuses(() =>
      h.api('post', '/auth/register', {
        body: { role: 'PH', studentCode: 'HS002', phone: '0912345678', password: PASSWORD },
      }),
    );
    expect(count(list, 201), String(list)).toBe(1);
    expect(
      list.every((s) => s === 201 || s === 409),
      String(list),
    ).toBe(true);
    const { user_id: userId } = await h.one('SELECT user_id FROM guardians WHERE id = $1', [
      h.ids.guardianTu,
    ]);
    expect(userId).toBeTruthy();
  });

  it('xếp cùng một HS vào lớp (năm khác) song song: đúng 1 enrollment ACTIVE', async () => {
    const student = h.expectOk(
      await h.api('post', '/students', {
        as: 'bgh.lan',
        body: { studentCode: 'RACE02', fullName: 'Đua Hai' },
      }),
      201,
    );
    const list = await statuses((i) =>
      h.api('post', `/classes/${h.ids[i % 2 ? '10A1' : '10A2']}/enrollments`, {
        as: 'bgh.lan',
        body: { studentId: student.id },
      }),
    );
    expect(count(list, 201), String(list)).toBe(1);
    expect(count(list, 409), String(list)).toBe(N - 1);
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM enrollments WHERE student_id = $1 AND status = 'ACTIVE' AND deleted_at IS NULL",
      [student.id],
    );
    expect(n).toBe(1);
  });

  it('thêm cùng một PH (cùng SĐT) cho HS song song: 1 hồ sơ PH, 1 liên kết', async () => {
    const list = await statuses(() =>
      h.api('post', `/students/${h.ids.HS003}/guardians`, {
        as: 'bgh.lan',
        body: { fullName: 'Võ Thị Mai', phone: '0987000111', relationship: 'ME' },
      }),
    );
    expect(count(list, 201), String(list)).toBe(1);
    expect(
      list.every((s) => s === 201 || s === 409),
      String(list),
    ).toBe(true);
    const { g, l } = await h.one(
      `SELECT (SELECT count(*)::int FROM guardians WHERE phone = '0987000111') AS g,
              (SELECT count(*)::int FROM student_guardians sg JOIN guardians gu ON gu.id = sg.guardian_id
               WHERE gu.phone = '0987000111' AND sg.deleted_at IS NULL) AS l`,
    );
    expect({ g, l }).toEqual({ g: 1, l: 1 });
  });

  it('điểm danh cùng buổi song song (khác trạng thái): 1 dòng / HS, không 500', async () => {
    const STATUS = ['PRESENT', 'LATE', 'ABSENT_UNEXCUSED'];
    const list = await statuses((i) =>
      h.api('post', '/attendance', {
        as: i % 2 ? 'gv.an' : 'bgh.lan',
        body: {
          classId: h.ids['10A1'],
          date: '2025-10-15',
          records: [{ enrollmentId: h.ids['enrollment:HS001'], status: STATUS[i % 3] }],
        },
      }),
    );
    expect(
      list.every((s) => s === 200 || s === 409),
      String(list),
    ).toBe(true);
    expect(count(list, 200)).toBeGreaterThanOrEqual(1);
    const { n } = await h.one(
      `SELECT count(*)::int AS n FROM attendance_records
       WHERE enrollment_id = $1 AND attendance_date = '2025-10-15' AND deleted_at IS NULL`,
      [h.ids['enrollment:HS001']],
    );
    expect(n).toBe(1);
  });

  it('duyệt và từ chối cùng một đơn nghỉ cùng lúc: đúng 1 quyết định thắng', async () => {
    const leave = h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: {
          studentId: h.ids.HS001,
          fromDate: '2025-10-16',
          toDate: '2025-10-16',
          reason: 'Đi khám răng',
        },
      }),
      201,
    );
    const list = await statuses((i) =>
      h.api('post', `/leave-requests/${leave.id}/review`, {
        as: i % 2 ? 'gv.an' : 'bgh.lan',
        body: i % 2 ? { decision: 'APPROVED' } : { decision: 'REJECTED', note: 'Không hợp lệ' },
      }),
    );
    expect(count(list, 200), String(list)).toBe(1);
    expect(count(list, 409), String(list)).toBe(N - 1);
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM audit_logs WHERE entity_id = $1 AND action LIKE 'LEAVE_REQUEST_%REVIEW%'",
      [leave.id],
    );
    expect(n).toBeLessThanOrEqual(1);
  });

  it('hủy đơn và duyệt đơn cùng lúc: kết quả cuối nhất quán với response', async () => {
    const leave = h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: {
          studentId: h.ids.HS001,
          fromDate: '2025-10-17',
          toDate: '2025-10-17',
          reason: 'Đi khám mắt',
        },
      }),
      201,
    );
    const [cancel, review] = await Promise.all([
      h.api('post', `/leave-requests/${leave.id}/cancel`, { as: 'ph.huong' }),
      h.api('post', `/leave-requests/${leave.id}/review`, {
        as: 'gv.an',
        body: { decision: 'APPROVED' },
      }),
    ]);
    expect([cancel.status, review.status].sort()).toEqual([200, 409]);
    const { status } = await h.one('SELECT status FROM leave_requests WHERE id = $1', [leave.id]);
    expect(status).toBe(cancel.status === 200 ? 'CANCELLED' : 'APPROVED');
  });

  it('cấp cùng một role song song: không trùng role, không 500', async () => {
    const list = await statuses(() =>
      h.api('post', `/users/${h.ids['user:gv.binh']}/roles`, {
        as: 'admin',
        body: { role: 'BGH' },
      }),
    );
    expect(
      list.every((s) => s < 500),
      String(list),
    ).toBe(true);
    expect(count(list, 200)).toBeGreaterThanOrEqual(1);
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM user_roles WHERE user_id = $1 AND role = 'BGH' AND deleted_at IS NULL",
      [h.ids['user:gv.binh']],
    );
    expect(n).toBe(1);
  });

  it('PATCH cùng một bản ghi rèn luyện song song: bản cuối là một trong các bản gửi, không trộn field', async () => {
    const rec = h.expectOk(
      await h.api('post', '/conduct-records', {
        as: 'gv.an',
        body: {
          studentId: h.ids.HS001,
          semesterId: h.ids.hk1,
          recordDate: '2025-10-18',
          kind: 'NHAN_XET',
          title: 'Gốc',
        },
      }),
      201,
    );
    const list = await statuses((i) =>
      h.api('patch', `/conduct-records/${rec.id}`, {
        as: 'gv.an',
        body: { title: `Bản ${i}`, description: `Mô tả ${i}` },
      }),
    );
    expect(
      list.every((s) => s === 200),
      String(list),
    ).toBe(true);
    const row = await h.one('SELECT title, description FROM conduct_records WHERE id = $1', [
      rec.id,
    ]);
    expect(row.title.replace('Bản', 'Mô tả')).toBe(row.description);
  });

  it('xóa cùng một bản ghi song song: 1 × 200, còn lại 404', async () => {
    const rec = h.expectOk(
      await h.api('post', '/conduct-records', {
        as: 'gv.an',
        body: {
          studentId: h.ids.HS001,
          semesterId: h.ids.hk1,
          recordDate: '2025-10-19',
          kind: 'NHAN_XET',
          title: 'Sẽ xóa',
        },
      }),
      201,
    );
    const list = await statuses(() =>
      h.api('delete', `/conduct-records/${rec.id}`, { as: 'gv.an' }),
    );
    expect(count(list, 200), String(list)).toBe(1);
    expect(count(list, 404), String(list)).toBe(N - 1);
  });

  it('acknowledge cùng một cảnh báo song song: 1 × 200, còn lại 409', async () => {
    const alert = h.expectOk(
      await h.api('post', '/alerts', {
        as: 'admin',
        body: {
          alertType: 'RACE_TEST',
          title: 'Đua',
          message: 'Đua',
          recipientUserIds: [h.ids['user:gv.an']],
        },
      }),
      201,
    );
    const list = await statuses(() =>
      h.api('post', `/alerts/${alert.id}/acknowledge`, { as: 'gv.an' }),
    );
    expect(count(list, 200), String(list)).toBe(1);
    expect(count(list, 409), String(list)).toBe(N - 1);
  });

  it('refresh cùng một refresh token song song: đúng 1 lần xoay thành công', async () => {
    const session = await h.login('HS003');
    const list = await statuses(() =>
      h.api('post', '/auth/refresh', { body: { refreshToken: session.refreshToken } }),
    );
    expect(count(list, 200), String(list)).toBe(1);
    expect(count(list, 401), String(list)).toBe(N - 1);
  });
});

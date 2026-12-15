import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Số liệu dashboard phải khớp "sự thật" đếm trực tiếp trong DB, kể cả khi có dữ liệu nhiễu:
 * học sinh đã xóa mềm, đơn đã duyệt / hủy, điểm danh hôm khác, sổ điểm năm khác.
 * "Hôm nay" là ngày theo giờ Việt Nam (trường học ở VN), không phải giờ UTC của server DB.
 */
const vnToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

describe.skipIf(!hasDatabase)('Dashboard khớp số liệu thật', () => {
  const h = createHarness();

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'gv.binh', 'ph.huong', 'HS001']) {
      await h.login(u);
    }
    const today = vnToday();
    // Điểm danh hôm nay (giờ VN): HS001 vắng, HS002 vắng, HS003 (10A2) vắng; thêm 1 dòng hôm qua (nhiễu).
    for (const [code, klass, date, status] of [
      ['HS001', '10A1', today, 'ABSENT_UNEXCUSED'],
      ['HS002', '10A1', today, 'ABSENT_UNEXCUSED'],
      ['HS003', '10A2', today, 'ABSENT_UNEXCUSED'],
      ['HS001', '10A1', '2025-10-01', 'ABSENT_UNEXCUSED'],
    ]) {
      await h.query(
        `INSERT INTO attendance_records (enrollment_id, class_id, attendance_date, session, status, recorded_by)
         VALUES ($1, $2, $3, 'SANG', $4, $5)`,
        [h.ids[`enrollment:${code}`], h.ids[klass], date, status, h.ids['user:admin']],
      );
    }
    // Đơn: 1 PENDING mỗi HS + 1 đơn đã hủy (nhiễu).
    for (const code of ['HS001', 'HS002', 'HS003']) {
      await h.query(
        `INSERT INTO leave_requests (student_id, submitted_by, from_date, to_date, reason)
         VALUES ($1, $2, '2025-11-03', '2025-11-03', 'Việc gia đình')`,
        [h.ids[code], h.ids['user:admin']],
      );
    }
    await h.query(
      `INSERT INTO leave_requests (student_id, submitted_by, from_date, to_date, reason, status)
       VALUES ($1, $2, '2025-11-04', '2025-11-04', 'Đã hủy rồi', 'CANCELLED')`,
      [h.ids.HS001, h.ids['user:admin']],
    );
    // Sổ điểm 10A1.
    h.expectOk(
      await h.api('post', '/gradebooks', {
        as: 'gv.an',
        body: { classId: h.ids['10A1'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 },
      }),
      201,
    );
    // Nhiễu: HS002 bị xóa hồ sơ => không còn được đếm ở bất cứ đâu.
    h.expectOk(await h.api('delete', `/students/${h.ids.HS002}`, { as: 'bgh.lan' }));
  });
  afterAll(() => h.stop());

  it('dashboard GVCN (gv.an, lớp 10A1): sĩ số, vắng hôm nay, đơn chờ duyệt không đếm HS đã xóa', async () => {
    const data = h.expectOk(await h.api('get', '/dashboard/gvcn', { as: 'gv.an' }));
    expect(data.homeroomClasses).toHaveLength(1);
    expect(data.homeroomClasses[0]).toMatchObject({
      className: '10A1',
      students: 1,
      absentToday: 1,
      pendingLeaveRequests: 1,
      gradebooksByStatus: { DRAFT: 1 },
    });
  });

  it('dashboard GVCN chỉ chứa lớp mình chủ nhiệm (gv.binh => 10A2, không có 10A1 dù có dạy)', async () => {
    const data = h.expectOk(await h.api('get', '/dashboard/gvcn', { as: 'gv.binh' }));
    expect(data.homeroomClasses.map((c) => c.className)).toEqual(['10A2']);
    expect(data.homeroomClasses[0]).toMatchObject({
      students: 1,
      absentToday: 1,
      pendingLeaveRequests: 1,
    });
  });

  it('dashboard BGH khớp truy vấn đếm trực tiếp', async () => {
    const data = h.expectOk(await h.api('get', '/dashboard/bgh', { as: 'bgh.lan' }));
    const truth = await h.one(
      `SELECT
         (SELECT count(*)::int FROM students WHERE deleted_at IS NULL AND status = 'ACTIVE') AS active,
         (SELECT count(*)::int FROM classes c JOIN school_years y ON y.id = c.school_year_id
           WHERE c.deleted_at IS NULL AND y.status = 'ACTIVE') AS classes,
         (SELECT count(*)::int FROM teachers WHERE deleted_at IS NULL) AS teachers,
         (SELECT count(*)::int FROM leave_requests lr JOIN students s ON s.id = lr.student_id
           WHERE lr.deleted_at IS NULL AND s.deleted_at IS NULL AND lr.status = 'PENDING') AS pending`,
    );
    expect(data).toMatchObject({
      activeStudents: truth.active,
      currentClasses: truth.classes,
      teachers: truth.teachers,
      pendingLeaveRequests: truth.pending,
    });
    expect(truth.pending).toBe(2); // HS001 + HS003; HS002 đã xóa, đơn hủy không tính
    expect(data.recentActivity.length).toBeGreaterThan(0);
    expect(data.recentActivity.length).toBeLessThanOrEqual(10);
  });

  it('openAlerts: chỉ đếm cảnh báo OPEN của CHÍNH người xem', async () => {
    const send = async (recipientUserIds) =>
      h.expectOk(
        await h.api('post', '/alerts', {
          as: 'admin',
          body: { alertType: 'DASH_TEST', title: 'T', message: 'M', recipientUserIds },
        }),
        201,
      );
    const a1 = await send([h.ids['user:gv.an']]);
    await send([h.ids['user:gv.an'], h.ids['user:gv.binh']]);
    await send([h.ids['user:gv.binh']]);
    h.expectOk(await h.api('post', `/alerts/${a1.id}/acknowledge`, { as: 'gv.an' }));
    const an = h.expectOk(await h.api('get', '/dashboard/gvcn', { as: 'gv.an' }));
    const binh = h.expectOk(await h.api('get', '/dashboard/gvcn', { as: 'gv.binh' }));
    expect(an.openAlerts).toBe(1);
    expect(binh.openAlerts).toBe(2);
  });

  it('"hôm nay" tính theo giờ Việt Nam kể cả khi session DB ở múi giờ khác', async () => {
    const client = await h.pool.connect();
    try {
      for (const tz of ['UTC', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
        await client.query(`SET TIME ZONE '${tz}'`);
        const { rows } = await client.query(
          "SELECT to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') AS d",
        );
        expect(rows[0].d, tz).toBe(vnToday());
      }
      await client.query('RESET TIME ZONE');
    } finally {
      client.release();
    }
  });

  it('HS / PH không xem được dashboard nào (403)', async () => {
    for (const as of ['HS001', 'ph.huong']) {
      h.expectError(await h.api('get', '/dashboard/gvcn', { as }), 403);
      h.expectError(await h.api('get', '/dashboard/bgh', { as }), 403);
    }
  });

  it('sau khi đóng năm học: không còn lớp hiện tại, GVCN không còn lớp chủ nhiệm', async () => {
    h.expectOk(await h.api('post', `/school-years/${h.ids.year}/close`, { as: 'bgh.lan' }));
    const bgh = h.expectOk(await h.api('get', '/dashboard/bgh', { as: 'bgh.lan' }));
    expect(bgh.currentClasses).toBe(0);
    const gv = h.expectOk(await h.api('get', '/dashboard/gvcn', { as: 'gv.an' }));
    expect(gv.homeroomClasses).toEqual([]);
  });
});

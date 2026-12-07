import pino from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { API, createHarness, hasDatabase, PASSWORD } from '../helpers/harness.js';

const MISSING = '01900000-0000-7000-8000-000000000000';

describe.skipIf(!hasDatabase)('Phiên đăng nhập lưu trong Postgres', () => {
  const h = createHarness();
  /** "Khởi động lại server": app mới (container + store mới) trên cùng database. */
  const restart = () =>
    createApp({ config: h.config, pool: h.pool, logger: pino({ level: 'silent' }) });
  const call = (app, method, path, { token, body } = {}) => {
    let req = request(app)[method](`${API}${path}`);
    if (token) {
      req = req.set('Authorization', `Bearer ${token}`);
    }
    return body === undefined ? req : req.send(body);
  };
  const login = async (app, username) => {
    const res = await call(app, 'post', '/auth/login', { body: { username, password: PASSWORD } });
    expect(res.status).toBe(200);
    return res.body.data;
  };

  beforeAll(h.start);
  afterAll(() => h.stop());

  it('logout vẫn có hiệu lực sau khi restart server', async () => {
    const app1 = restart();
    const session = await login(app1, 'gv.an');
    expect((await call(app1, 'post', '/auth/logout', { token: session.accessToken })).status).toBe(
      200,
    );
    const app2 = restart();
    const res = await call(app2, 'get', '/auth/me', { token: session.accessToken });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/thu hồi/);
    const refreshed = await call(app2, 'post', '/auth/refresh', {
      body: { refreshToken: session.refreshToken },
    });
    expect(refreshed.status).toBe(401);
    const { n } = await h.one('SELECT count(*)::int AS n FROM auth_revoked_sessions');
    expect(n).toBeGreaterThanOrEqual(1);
  });

  it('dùng lại refresh token ở instance khác => phát hiện reuse, thu hồi cả phiên', async () => {
    const app1 = restart();
    const session = await login(app1, 'bgh.lan');
    const first = await call(app1, 'post', '/auth/refresh', {
      body: { refreshToken: session.refreshToken },
    });
    expect(first.status).toBe(200);
    const app2 = restart();
    const reuse = await call(app2, 'post', '/auth/refresh', {
      body: { refreshToken: session.refreshToken },
    });
    expect(reuse.status).toBe(401);
    // Token mới cấp từ lần refresh hợp lệ cũng chết theo phiên
    expect(
      (await call(app2, 'get', '/auth/me', { token: first.body.data.accessToken })).status,
    ).toBe(401);
    const audit = await h.one(
      "SELECT count(*)::int AS n FROM audit_logs WHERE action = 'REFRESH_REUSE_DETECTED'",
    );
    expect(audit.n).toBe(1);
  });

  it('refresh song song cùng 1 token: đúng 1 request thắng', async () => {
    const app = restart();
    const session = await login(app, 'gv.binh');
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        call(app, 'post', '/auth/refresh', { body: { refreshToken: session.refreshToken } }),
      ),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 401)).toHaveLength(4);
  });

  it('logout-all: mọi token cũ chết kể cả sau restart; đăng nhập lại thì dùng được', async () => {
    const app1 = restart();
    const a = await login(app1, 'gv.chi');
    const b = await login(app1, 'gv.chi');
    expect((await call(app1, 'post', '/auth/logout-all', { token: a.accessToken })).status).toBe(
      200,
    );
    const app2 = restart();
    for (const token of [a.accessToken, b.accessToken]) {
      expect((await call(app2, 'get', '/auth/me', { token })).status).toBe(401);
    }
    await new Promise((resolve) => setTimeout(resolve, 5)); // token mới phải phát hành SAU mốc
    const fresh = await login(app2, 'gv.chi');
    expect((await call(app2, 'get', '/auth/me', { token: fresh.accessToken })).status).toBe(200);
    const row = await h.one(
      'SELECT revoked_before_ms FROM auth_user_token_cutoffs WHERE user_id = $1',
      [h.ids['user:gv.chi']],
    );
    expect(Number(row.revoked_before_ms)).toBeGreaterThan(0);
  });
});

describe.skipIf(!hasDatabase)('Sửa / xóa danh mục, phụ huynh; thống nhất verb', () => {
  const h = createHarness();
  const s = {};

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'gv.chi', 'HS001', 'ph.huong']) {
      await h.login(u);
    }
    // Năm học cũ đã đóng (dữ liệu lịch sử)
    s.closedYear = (
      await h.one(
        "INSERT INTO school_years (code, start_date, end_date, status) VALUES ('2020-2021', '2020-09-05', '2021-05-31', 'CLOSED') RETURNING id",
      )
    ).id;
    s.closedSemester = (
      await h.one(
        "INSERT INTO semesters (school_year_id, term_no, start_date, end_date) VALUES ($1, 1, '2020-09-05', '2021-01-15') RETURNING id",
        [s.closedYear],
      )
    ).id;
    s.closedClass = (
      await h.one(
        "INSERT INTO classes (school_year_id, grade_level, name) VALUES ($1, 10, '10A9') RETURNING id",
        [s.closedYear],
      )
    ).id;
  });
  afterAll(() => h.stop());

  describe('môn học', () => {
    it('PATCH tên/hệ số; mã môn bất biến; body rỗng => 422; trùng tên => 409; GV => 403', async () => {
      const updated = h.expectOk(
        await h.api('patch', `/subjects/${h.ids.GDTC}`, {
          as: 'bgh.lan',
          body: { name: 'Giáo dục thể chất (GDTC)', credits: 2 },
        }),
      );
      expect(updated).toMatchObject({ code: 'GDTC', name: 'Giáo dục thể chất (GDTC)', credits: 2 });
      for (const body of [{}, { code: 'PE' }, { credits: 11 }]) {
        h.expectError(
          await h.api('patch', `/subjects/${h.ids.GDTC}`, { as: 'bgh.lan', body }),
          422,
        );
      }
      const lit = (await h.api('get', '/subjects', { as: 'bgh.lan' })).body.data.find(
        (x) => x.code === 'LIT',
      );
      h.expectError(
        await h.api('patch', `/subjects/${h.ids.GDTC}`, {
          as: 'bgh.lan',
          body: { name: lit.name.toUpperCase() },
        }),
        409,
      );
      h.expectError(
        await h.api('patch', `/subjects/${h.ids.GDTC}`, { as: 'gv.an', body: { credits: 1 } }),
        403,
      );
      h.expectError(
        await h.api('patch', `/subjects/${MISSING}`, { as: 'bgh.lan', body: { credits: 1 } }),
        404,
      );
    });

    it('gradeLevels thay toàn bộ danh sách khối; trùng khối => 422', async () => {
      const updated = h.expectOk(
        await h.api('patch', `/subjects/${h.ids.GDTC}`, {
          as: 'bgh.lan',
          body: {
            gradeLevels: [
              { gradeLevel: 11, periodsPerYear: 70 },
              { gradeLevel: 12, periodsPerYear: 35 },
            ],
          },
        }),
      );
      expect(updated.gradeLevels).toEqual([
        { gradeLevel: 11, periodsPerYear: 70 },
        { gradeLevel: 12, periodsPerYear: 35 },
      ]);
      h.expectError(
        await h.api('patch', `/subjects/${h.ids.GDTC}`, {
          as: 'bgh.lan',
          body: {
            gradeLevels: [
              { gradeLevel: 11, periodsPerYear: 70 },
              { gradeLevel: 11, periodsPerYear: 35 },
            ],
          },
        }),
        422,
      );
    });

    it('đổi cách đánh giá khi môn đã có sổ điểm => 409', async () => {
      h.expectOk(
        await h.api('post', '/gradebooks', {
          as: 'gv.an',
          body: { classId: h.ids['10A1'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 },
        }),
        201,
      );
      const res = await h.api('patch', `/subjects/${h.ids.MATH}`, {
        as: 'bgh.lan',
        body: { evaluationMode: 'COMMENT' },
      });
      h.expectError(res, 409, 'INVALID_STATE');
      // Gửi lại đúng cách đánh giá hiện tại thì không sao
      h.expectOk(
        await h.api('patch', `/subjects/${h.ids.MATH}`, {
          as: 'bgh.lan',
          body: { evaluationMode: 'SCORE' },
        }),
      );
    });

    it('xóa: môn đang dùng => 409 kèm lý do; môn chưa dùng => xóa mềm, mã dùng lại được', async () => {
      const inUse = await h.api('delete', `/subjects/${h.ids.MATH}`, { as: 'bgh.lan' });
      h.expectError(inUse, 409, 'INVALID_STATE');
      expect(inUse.body.error.message).toMatch(/phân công giảng dạy.*sổ điểm/);

      const music = h.expectOk(
        await h.api('post', '/subjects', {
          as: 'bgh.lan',
          body: {
            code: 'MUSIC',
            name: 'Âm nhạc',
            gradeLevels: [{ gradeLevel: 10, periodsPerYear: 35 }],
          },
        }),
        201,
      );
      h.expectError(await h.api('delete', `/subjects/${music.id}`, { as: 'gv.an' }), 403);
      expect(
        h.expectOk(await h.api('delete', `/subjects/${music.id}`, { as: 'bgh.lan' })),
      ).toBeNull();
      const subjects = h.expectOk(await h.api('get', '/subjects', { as: 'bgh.lan' }));
      expect(subjects.map((x) => x.code)).not.toContain('MUSIC');
      h.expectError(await h.api('delete', `/subjects/${music.id}`, { as: 'bgh.lan' }), 404);
      h.expectOk(
        await h.api('post', '/subjects', {
          as: 'bgh.lan',
          body: { code: 'MUSIC', name: 'Âm nhạc' },
        }),
        201,
      );
      const audit = await h.one(
        "SELECT before_data FROM audit_logs WHERE action = 'SUBJECT_DELETE' AND entity_id = $1",
        [music.id],
      );
      expect(audit.before_data).toMatchObject({ code: 'MUSIC' });
    });
  });

  describe('lớp', () => {
    it('sắp xếp tên lớp tự nhiên: 10A1, 10A2, 10A10', async () => {
      s.class10 = h.expectOk(
        await h.api('post', '/classes', {
          as: 'bgh.lan',
          body: { schoolYearId: h.ids.year, gradeLevel: 10, name: '10A10', room: 'P.301' },
        }),
        201,
      );
      const classes = h.expectOk(
        await h.api('get', '/classes', { as: 'bgh.lan', query: { schoolYearId: h.ids.year } }),
      );
      expect(classes.filter((c) => c.gradeLevel === 10).map((c) => c.name)).toEqual([
        '10A1',
        '10A2',
        '10A10',
      ]);
    });

    it('PATCH tên/phòng/khối; trùng tên (không phân biệt hoa thường) => 409', async () => {
      const updated = h.expectOk(
        await h.api('patch', `/classes/${s.class10.id}`, {
          as: 'bgh.lan',
          body: { name: '11A1', gradeLevel: 11, room: null },
        }),
      );
      expect(updated).toMatchObject({ name: '11A1', gradeLevel: 11, room: null });
      h.expectError(
        await h.api('patch', `/classes/${s.class10.id}`, { as: 'bgh.lan', body: { name: '10a1' } }),
        409,
      );
      for (const body of [{}, { schoolYearId: h.ids.year }, { gradeLevel: 13 }]) {
        h.expectError(
          await h.api('patch', `/classes/${s.class10.id}`, { as: 'bgh.lan', body }),
          422,
        );
      }
      h.expectError(
        await h.api('patch', `/classes/${s.class10.id}`, { as: 'gv.an', body: { room: 'X' } }),
        403,
      );
    });

    it('lớp đã có học sinh: không đổi khối, không xóa (409)', async () => {
      h.expectError(
        await h.api('patch', `/classes/${h.ids['10A1']}`, {
          as: 'bgh.lan',
          body: { gradeLevel: 11 },
        }),
        409,
      );
      // Đổi tên / phòng vẫn được
      h.expectOk(
        await h.api('patch', `/classes/${h.ids['10A1']}`, {
          as: 'bgh.lan',
          body: { room: 'P.101' },
        }),
      );
      const res = await h.api('delete', `/classes/${h.ids['10A1']}`, { as: 'bgh.lan' });
      h.expectError(res, 409);
      expect(res.body.error.message).toContain('học sinh đã xếp lớp');
    });

    it('xóa lớp trống có GVCN: GV đó được nhận lớp khác cùng năm', async () => {
      h.expectOk(
        await h.api('put', `/classes/${s.class10.id}/homeroom`, {
          as: 'bgh.lan',
          body: { teacherId: h.ids['teacher:gv.chi'] },
        }),
      );
      expect(
        h.expectOk(await h.api('delete', `/classes/${s.class10.id}`, { as: 'bgh.lan' })),
      ).toBeNull();
      h.expectError(await h.api('get', `/classes/${s.class10.id}`, { as: 'bgh.lan' }), 404);
      const other = h.expectOk(
        await h.api('post', '/classes', {
          as: 'bgh.lan',
          body: { schoolYearId: h.ids.year, gradeLevel: 11, name: '11A2' },
        }),
        201,
      );
      h.expectOk(
        await h.api('put', `/classes/${other.id}/homeroom`, {
          as: 'bgh.lan',
          body: { teacherId: h.ids['teacher:gv.chi'] },
        }),
      );
      h.expectError(await h.api('delete', `/classes/${MISSING}`, { as: 'bgh.lan' }), 404);
    });

    it('năm học đã CLOSED: không tạo/sửa/xóa lớp (409)', async () => {
      h.expectError(
        await h.api('post', '/classes', {
          as: 'bgh.lan',
          body: { schoolYearId: s.closedYear, gradeLevel: 10, name: '10A8' },
        }),
        409,
      );
      h.expectError(
        await h.api('patch', `/classes/${s.closedClass}`, { as: 'bgh.lan', body: { room: 'A' } }),
        409,
      );
      h.expectError(await h.api('delete', `/classes/${s.closedClass}`, { as: 'bgh.lan' }), 409);
    });
  });

  describe('phụ huynh', () => {
    it('PATCH hồ sơ PH: null xóa giá trị; SĐT sai => 422; GV => 403; không có => 404', async () => {
      const updated = h.expectOk(
        await h.api('patch', `/guardians/${h.ids.guardianTu}`, {
          as: 'bgh.lan',
          body: { phone: null, occupation: 'Kỹ sư', email: 'tu@example.com' },
        }),
      );
      expect(updated).toMatchObject({ phone: null, occupation: 'Kỹ sư', email: 'tu@example.com' });
      const student = h.expectOk(await h.api('get', `/students/${h.ids.HS002}`, { as: 'bgh.lan' }));
      expect(student.guardians[0]).toMatchObject({ fullName: 'Phạm Văn Tú', occupation: 'Kỹ sư' });
      for (const body of [{}, { phone: '12ab' }, { fullName: '' }, { relationship: 'ME' }]) {
        h.expectError(
          await h.api('patch', `/guardians/${h.ids.guardianTu}`, { as: 'bgh.lan', body }),
          422,
        );
      }
      h.expectError(
        await h.api('patch', `/guardians/${h.ids.guardianTu}`, {
          as: 'gv.an',
          body: { occupation: 'X' },
        }),
        403,
      );
      h.expectError(
        await h.api('patch', `/guardians/${MISSING}`, { as: 'bgh.lan', body: { occupation: 'X' } }),
        404,
      );
    });

    it('liên hệ chính luôn chỉ 1 người; đổi qua lại được', async () => {
      const list = h.expectOk(
        await h.api('post', `/students/${h.ids.HS001}/guardians`, {
          as: 'bgh.lan',
          body: {
            fullName: 'Nguyễn Văn Bố',
            phone: '0987654321',
            relationship: 'CHA',
            isPrimaryContact: true,
          },
        }),
        201,
      );
      s.father = list.find((g) => g.fullName === 'Nguyễn Văn Bố');
      expect(list.filter((g) => g.isPrimaryContact).map((g) => g.id)).toEqual([s.father.id]);
      const after = h.expectOk(
        await h.api('patch', `/students/${h.ids.HS001}/guardians/${h.ids.guardianHuong}`, {
          as: 'bgh.lan',
          body: { isPrimaryContact: true, relationship: 'NGUOI_GIAM_HO' },
        }),
      );
      const huong = after.find((g) => g.id === h.ids.guardianHuong);
      expect(huong).toMatchObject({ isPrimaryContact: true, relationship: 'NGUOI_GIAM_HO' });
      expect(after.filter((g) => g.isPrimaryContact)).toHaveLength(1);
    });

    it('canViewRecords=false => PH mất quyền xem HS ngay (404); bật lại thì xem được', async () => {
      h.expectOk(await h.api('get', `/students/${h.ids.HS001}`, { as: 'ph.huong' }));
      h.expectOk(
        await h.api('patch', `/students/${h.ids.HS001}/guardians/${h.ids.guardianHuong}`, {
          as: 'bgh.lan',
          body: { canViewRecords: false },
        }),
      );
      h.expectError(await h.api('get', `/students/${h.ids.HS001}`, { as: 'ph.huong' }), 404);
      h.expectOk(
        await h.api('patch', `/students/${h.ids.HS001}/guardians/${h.ids.guardianHuong}`, {
          as: 'bgh.lan',
          body: { canViewRecords: true },
        }),
      );
      h.expectOk(await h.api('get', `/students/${h.ids.HS001}`, { as: 'ph.huong' }));
    });

    it('gỡ PH khỏi HS: PH mất quyền; cặp không tồn tại => 404; hồ sơ PH vẫn còn', async () => {
      // PH của HS002 không gắn với HS001
      h.expectError(
        await h.api('delete', `/students/${h.ids.HS001}/guardians/${h.ids.guardianTu}`, {
          as: 'bgh.lan',
        }),
        404,
      );
      h.expectError(
        await h.api('delete', `/students/${h.ids.HS001}/guardians/${s.father.id}`, {
          as: 'gv.an',
        }),
        403,
      );
      const remaining = h.expectOk(
        await h.api('delete', `/students/${h.ids.HS001}/guardians/${s.father.id}`, {
          as: 'bgh.lan',
        }),
      );
      expect(remaining.map((g) => g.id)).toEqual([h.ids.guardianHuong]);
      h.expectError(
        await h.api('delete', `/students/${h.ids.HS001}/guardians/${s.father.id}`, {
          as: 'bgh.lan',
        }),
        404,
      );
      h.expectOk(
        await h.api('delete', `/students/${h.ids.HS001}/guardians/${h.ids.guardianHuong}`, {
          as: 'bgh.lan',
        }),
      );
      h.expectError(await h.api('get', `/students/${h.ids.HS001}`, { as: 'ph.huong' }), 404);
      // Liên kết lại (cùng SĐT) dùng lại đúng hồ sơ PH cũ => PH có tài khoản xem lại được
      h.expectOk(
        await h.api('post', `/students/${h.ids.HS001}/guardians`, {
          as: 'bgh.lan',
          body: { fullName: 'Nguyễn Thị Hương', phone: '0901234567', relationship: 'ME' },
        }),
        201,
      );
      h.expectOk(await h.api('get', `/students/${h.ids.HS001}`, { as: 'ph.huong' }));
    });
  });

  describe('học kỳ', () => {
    it('tạo/sửa ngày ngoài năm học => 400; null bỏ ngày; năm CLOSED => 409', async () => {
      h.expectError(
        await h.api('post', '/semesters', {
          as: 'bgh.lan',
          body: { schoolYearId: s.closedYear, termNo: 2 },
        }),
        409,
      );
      h.expectError(
        await h.api('patch', `/semesters/${h.ids.hk2}`, {
          as: 'bgh.lan',
          body: { endDate: '2030-01-01' },
        }),
        400,
      );
      const year = (await h.api('get', '/school-years', { as: 'bgh.lan' })).body.data.find(
        (y) => y.id === h.ids.year,
      );
      h.expectError(
        await h.api('patch', `/semesters/${h.ids.hk2}`, {
          as: 'bgh.lan',
          body: { startDate: year.endDate, endDate: year.startDate },
        }),
        400,
      );
      const cleared = h.expectOk(
        await h.api('patch', `/semesters/${h.ids.hk2}`, {
          as: 'bgh.lan',
          body: { startDate: null, endDate: null },
        }),
      );
      expect(cleared).toMatchObject({ startDate: null, endDate: null });
      h.expectError(
        await h.api('patch', `/semesters/${s.closedSemester}`, {
          as: 'bgh.lan',
          body: { endDate: '2021-01-10' },
        }),
        409,
      );
      h.expectError(
        await h.api('patch', `/semesters/${h.ids.hk2}`, { as: 'HS001', body: { endDate: null } }),
        403,
      );
    });

    it('xóa: học kỳ đang dùng => 409; học kỳ trống => xóa, tạo lại được; năm ACTIVE phải còn ≥ 1', async () => {
      const inUse = await h.api('delete', `/semesters/${h.ids.hk1}`, { as: 'bgh.lan' });
      h.expectError(inUse, 409);
      expect(inUse.body.error.message).toContain('HK1');
      expect(
        h.expectOk(await h.api('delete', `/semesters/${h.ids.hk2}`, { as: 'bgh.lan' })),
      ).toBeNull();
      h.expectError(await h.api('delete', `/semesters/${h.ids.hk2}`, { as: 'bgh.lan' }), 404);
      const hk2 = h.expectOk(
        await h.api('post', '/semesters', {
          as: 'bgh.lan',
          body: { schoolYearId: h.ids.year, termNo: 2 },
        }),
        201,
      );
      // Gỡ hết dữ liệu của HK1 để chỉ còn ràng buộc "năm ACTIVE phải còn ≥ 1 học kỳ"
      await h.query('UPDATE gradebooks SET deleted_at = now() WHERE semester_id = $1', [h.ids.hk1]);
      await h.query('UPDATE teaching_assignments SET deleted_at = now() WHERE semester_id = $1', [
        h.ids.hk1,
      ]);
      h.expectOk(await h.api('delete', `/semesters/${hk2.id}`, { as: 'bgh.lan' }));
      const last = await h.api('delete', `/semesters/${h.ids.hk1}`, { as: 'bgh.lan' });
      h.expectError(last, 409);
      expect(last.body.error.message).toContain('ít nhất 1 học kỳ');
    });
  });

  describe('verb thống nhất: hành động chuyển trạng thái dùng POST', () => {
    it('PATCH cũ cho review/cancel/acknowledge/dismiss => 404 (route không còn)', async () => {
      for (const path of [
        `/leave-requests/${MISSING}/review`,
        `/leave-requests/${MISSING}/cancel`,
        `/alerts/${MISSING}/acknowledge`,
        `/alerts/${MISSING}/dismiss`,
        '/alerts/dismiss-all',
      ]) {
        h.expectError(await h.api('patch', path, { as: 'admin', body: {} }), 404, 'NOT_FOUND');
      }
      h.expectOk(await h.api('post', '/alerts/dismiss-all', { as: 'gv.an' }));
    });
  });
});

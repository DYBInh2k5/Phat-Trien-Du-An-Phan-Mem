import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

describe.skipIf(!hasDatabase)('Chuyển năm học (PATCH / activate / close)', () => {
  const h = createHarness();
  let next;

  const years = async () => h.expectOk(await h.api('get', '/school-years', { as: 'bgh.lan' }));
  const createYear = async (code, startDate, endDate) =>
    h.expectOk(
      await h.api('post', '/school-years', { as: 'bgh.lan', body: { code, startDate, endDate } }),
      201,
    );
  const addSemester = (schoolYearId, termNo, startDate, endDate) =>
    h.api('post', '/semesters', {
      as: 'bgh.lan',
      body: { schoolYearId, termNo, startDate, endDate },
    });

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'HS001']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  it('tạo năm học luôn là PLANNING; không tạo thẳng ACTIVE/CLOSED được', async () => {
    for (const status of ['ACTIVE', 'CLOSED']) {
      h.expectError(
        await h.api('post', '/school-years', {
          as: 'bgh.lan',
          body: { code: '2026-2027', startDate: '2026-09-05', endDate: '2027-05-31', status },
        }),
        422,
      );
    }
    next = await createYear('2026-2027', '2026-09-05', '2027-05-31');
    expect(next.status).toBe('PLANNING');
  });

  it('PATCH ngày: hợp lệ thì cập nhật; ngược ngày => 400; body rỗng => 422; HS => 403', async () => {
    const updated = h.expectOk(
      await h.api('patch', `/school-years/${next.id}`, {
        as: 'bgh.lan',
        body: { endDate: '2027-06-15' },
      }),
    );
    expect(updated).toMatchObject({ startDate: '2026-09-05', endDate: '2027-06-15' });
    h.expectError(
      await h.api('patch', `/school-years/${next.id}`, {
        as: 'bgh.lan',
        body: { startDate: '2027-07-01' },
      }),
      400,
    );
    h.expectError(
      await h.api('patch', `/school-years/${next.id}`, { as: 'bgh.lan', body: {} }),
      422,
    );
    h.expectError(
      await h.api('patch', `/school-years/${next.id}`, {
        as: 'bgh.lan',
        body: { code: '2030-2031' },
      }),
      422,
    );
    h.expectError(
      await h.api('patch', `/school-years/${next.id}`, {
        as: 'HS001',
        body: { endDate: '2027-05-31' },
      }),
      403,
    );
    h.expectError(
      await h.api('patch', '/school-years/01900000-0000-7000-8000-000000000000', {
        as: 'bgh.lan',
        body: { endDate: '2027-05-31' },
      }),
      404,
    );
  });

  it('kích hoạt khi chưa có học kỳ => 409 (không đổi gì)', async () => {
    h.expectError(
      await h.api('post', `/school-years/${next.id}/activate`, { as: 'bgh.lan' }),
      409,
      'INVALID_STATE',
    );
    const list = await years();
    expect(list.find((y) => y.code === '2025-2026').status).toBe('ACTIVE');
    expect(list.find((y) => y.code === '2026-2027').status).toBe('PLANNING');
  });

  it('PATCH không được làm học kỳ rơi ra ngoài năm học => 409', async () => {
    h.expectOk(await addSemester(next.id, 1, '2026-09-05', '2027-01-15'), 201);
    h.expectOk(await addSemester(next.id, 2, '2027-01-16', '2027-06-15'), 201);
    const res = await h.api('patch', `/school-years/${next.id}`, {
      as: 'bgh.lan',
      body: { endDate: '2027-05-31' },
    });
    h.expectError(res, 409, 'INVALID_STATE');
    expect(res.body.error.message).toContain('HK2');
  });

  it('kích hoạt: năm mới ACTIVE, năm cũ CLOSED trong 1 transaction + audit', async () => {
    const result = h.expectOk(
      await h.api('post', `/school-years/${next.id}/activate`, { as: 'bgh.lan' }),
    );
    expect(result.activated).toMatchObject({ id: next.id, status: 'ACTIVE' });
    expect(result.closed).toMatchObject({ code: '2025-2026', status: 'CLOSED' });
    const list = await years();
    expect(list.filter((y) => y.status === 'ACTIVE').map((y) => y.code)).toEqual(['2026-2027']);
    const audit = await h.one(
      "SELECT after_data FROM audit_logs WHERE action = 'SCHOOL_YEAR_ACTIVATE' AND entity_id = $1",
      [next.id],
    );
    expect(audit.after_data).toMatchObject({ status: 'ACTIVE', closed: '2025-2026' });
  });

  it('sau khi chuyển năm: học sinh chưa xếp lớp năm mới thì không còn lớp hiện tại', async () => {
    const student = h.expectOk(await h.api('get', `/students/${h.ids.HS001}`, { as: 'bgh.lan' }));
    expect(student.currentClass).toBeNull();
    const inOldClass = h.expectOk(
      await h.api('get', '/students', { as: 'bgh.lan', query: { classId: h.ids['10A1'] } }),
    );
    expect(inOldClass).toEqual([]);
  });

  it('kích hoạt lại năm đang ACTIVE / mở lại năm đã CLOSED => 409; năm đã đóng không sửa được', async () => {
    h.expectError(await h.api('post', `/school-years/${next.id}/activate`, { as: 'bgh.lan' }), 409);
    h.expectError(
      await h.api('post', `/school-years/${h.ids.year}/activate`, { as: 'bgh.lan' }),
      409,
    );
    h.expectError(
      await h.api('patch', `/school-years/${h.ids.year}`, {
        as: 'bgh.lan',
        body: { endDate: '2026-06-30' },
      }),
      409,
    );
  });

  it('2 năm PLANNING kích hoạt đồng thời: đúng 1 thành công, luôn chỉ có 1 năm ACTIVE', async () => {
    const a = await createYear('2027-2028', '2027-09-05', '2028-05-31');
    const b = await createYear('2028-2029', '2028-09-05', '2029-05-31');
    h.expectOk(await addSemester(a.id, 1, '2027-09-05', '2028-01-15'), 201);
    h.expectOk(await addSemester(b.id, 1, '2028-09-05', '2029-01-15'), 201);
    const results = await Promise.all([
      h.api('post', `/school-years/${a.id}/activate`, { as: 'bgh.lan' }),
      h.api('post', `/school-years/${b.id}/activate`, { as: 'admin' }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses[0]).toBe(200);
    expect(results.every((r) => r.status === 200 || r.status === 409)).toBe(true);
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM school_years WHERE status = 'ACTIVE' AND deleted_at IS NULL",
    );
    expect(n).toBe(1);
  });

  it('đóng năm: chỉ năm ACTIVE; đóng xong thì không còn năm nào ACTIVE', async () => {
    const active = (await years()).find((y) => y.status === 'ACTIVE');
    const planning = (await years()).find((y) => y.status === 'PLANNING');
    if (planning) {
      h.expectError(
        await h.api('post', `/school-years/${planning.id}/close`, { as: 'bgh.lan' }),
        409,
      );
    }
    h.expectError(await h.api('post', `/school-years/${active.id}/close`, { as: 'gv.an' }), 403);
    const closed = h.expectOk(
      await h.api('post', `/school-years/${active.id}/close`, { as: 'bgh.lan' }),
    );
    expect(closed.status).toBe('CLOSED');
    expect((await years()).filter((y) => y.status === 'ACTIVE')).toEqual([]);
    h.expectError(await h.api('post', `/school-years/${active.id}/close`, { as: 'bgh.lan' }), 409);
  });
});

describe.skipIf(!hasDatabase)('Phân trang các danh sách lớn', () => {
  const h = createHarness();

  beforeAll(async () => {
    await h.start();
    for (const u of ['bgh.lan', 'gv.an', 'HS001']) {
      await h.login(u);
    }
    // 12 buổi điểm danh × 2 học sinh lớp 10A1 = 24 bản ghi
    for (let day = 1; day <= 12; day++) {
      h.expectOk(
        await h.api('post', '/attendance', {
          as: 'gv.an',
          body: {
            classId: h.ids['10A1'],
            date: `2025-11-${String(day).padStart(2, '0')}`,
            records: [
              { enrollmentId: h.ids['enrollment:HS001'], status: 'PRESENT' },
              { enrollmentId: h.ids['enrollment:HS002'], status: day % 3 ? 'PRESENT' : 'LATE' },
            ],
          },
        }),
      );
    }
  });
  afterAll(() => h.stop());

  it('mọi danh sách đều trả meta phân trang', async () => {
    for (const path of ['/gradebooks', '/teaching-assignments', '/attendance', '/leave-requests']) {
      const res = await h.api('get', path, { as: 'bgh.lan' });
      h.expectOk(res);
      expect(res.body.meta, path).toMatchObject({ page: 1, limit: 20 });
      expect(Number.isInteger(res.body.meta.total), path).toBe(true);
    }
  });

  it('điểm danh: hết bị cắt ngầm ở 1000 dòng; duyệt hết các trang ra đủ, không trùng, đúng thứ tự', async () => {
    const first = await h.api('get', '/attendance', { as: 'bgh.lan', query: { limit: 10 } });
    expect(h.expectOk(first)).toHaveLength(10);
    expect(first.body.meta).toEqual({ page: 1, limit: 10, total: 24, totalPages: 3 });
    const seen = [];
    for (let page = 1; page <= 3; page++) {
      seen.push(
        ...h.expectOk(
          await h.api('get', '/attendance', { as: 'bgh.lan', query: { limit: 10, page } }),
        ),
      );
    }
    expect(seen).toHaveLength(24);
    expect(new Set(seen.map((r) => r.id)).size).toBe(24);
    const dates = seen.map((r) => r.attendanceDate);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it('trang vượt quá cuối => rỗng nhưng total vẫn đúng; lọc + phân trang kết hợp', async () => {
    const beyond = await h.api('get', '/attendance', {
      as: 'bgh.lan',
      query: { page: 99, limit: 10 },
    });
    expect(h.expectOk(beyond)).toEqual([]);
    expect(beyond.body.meta.total).toBe(24);
    const late = await h.api('get', '/attendance', {
      as: 'bgh.lan',
      query: { studentId: h.ids.HS002, from: '2025-11-01', to: '2025-11-06', limit: 2 },
    });
    expect(late.body.meta).toMatchObject({ total: 6, totalPages: 3 });
  });

  it('phạm vi quyền vẫn áp dụng khi phân trang: HS chỉ đếm bản ghi của mình', async () => {
    const own = await h.api('get', '/attendance', { as: 'HS001', query: { limit: 5 } });
    expect(own.body.meta.total).toBe(12);
    expect(h.expectOk(own).every((r) => r.studentCode === 'HS001')).toBe(true);
  });

  it('tham số phân trang sai => 422 ở cả 4 danh sách', async () => {
    for (const path of ['/gradebooks', '/teaching-assignments', '/attendance', '/leave-requests']) {
      for (const query of [{ limit: 101 }, { page: 0 }, { limit: 'abc' }]) {
        h.expectError(await h.api('get', path, { as: 'bgh.lan', query }), 422);
      }
    }
  });

  it('sổ điểm + phân công: limit=1 đi từng trang không trùng', async () => {
    for (const path of ['/gradebooks', '/teaching-assignments']) {
      const first = await h.api('get', path, { as: 'bgh.lan', query: { limit: 1 } });
      const total = first.body.meta.total;
      const ids = [];
      for (let page = 1; page <= total; page++) {
        ids.push(
          ...h
            .expectOk(await h.api('get', path, { as: 'bgh.lan', query: { limit: 1, page } }))
            .map((x) => x.id),
        );
      }
      expect(new Set(ids).size, path).toBe(total);
    }
  });
});

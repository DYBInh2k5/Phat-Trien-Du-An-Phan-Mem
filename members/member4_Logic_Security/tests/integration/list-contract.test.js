import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';
import { listRoutes } from '../helpers/routes.js';

/**
 * Hợp đồng phân trang SINH TỰ ĐỘNG cho mọi route khai báo `list: true`:
 * meta đúng công thức, page/limit biên, trang vượt quá, không trùng / sót bản ghi giữa các trang.
 */
describe.skipIf(!hasDatabase)('Hợp đồng phân trang: mọi route danh sách', () => {
  const h = createHarness();
  let lists = [];

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'HS001']) {
      await h.login(u);
    }
    // Có dữ liệu ở mọi bảng được liệt kê: cảnh báo, đơn nghỉ, điểm danh, rèn luyện, audit...
    h.expectOk(
      await h.api('post', '/attendance', {
        as: 'gv.an',
        body: {
          classId: h.ids['10A1'],
          date: '2025-10-06',
          records: ['HS001', 'HS002'].map((c) => ({
            enrollmentId: h.ids[`enrollment:${c}`],
            status: 'PRESENT',
          })),
        },
      }),
    );
    for (let i = 0; i < 3; i += 1) {
      h.expectOk(
        await h.api('post', '/alerts', {
          as: 'admin',
          body: {
            alertType: 'MANUAL',
            severity: 'INFO',
            title: `Thông báo số ${i}`,
            message: 'Nội dung',
            recipientRoles: ['BGH', 'GV'],
          },
        }),
        201,
      );
      h.expectOk(
        await h.api('post', '/conduct-records', {
          as: 'gv.an',
          body: {
            studentId: h.ids.HS001,
            semesterId: h.ids.hk1,
            recordDate: `2025-10-0${i + 1}`,
            kind: 'NHAN_XET',
            title: `Nhận xét ${i}`,
          },
        }),
        201,
      );
    }
    lists = listRoutes(h.config).filter(
      (r) => r.list && r.method === 'get' && !r.fullPath.includes(':'),
    );
  });
  afterAll(() => h.stop());

  const get = (def, query) =>
    h.api('get', def.fullPath, {
      as: def.permission === 'notification:read' ? 'gv.an' : 'admin',
      query,
    });

  it('có đủ route danh sách', () => {
    expect(lists.length).toBeGreaterThanOrEqual(10);
  });

  it('mặc định page=1, limit=20; meta.totalPages = ceil(total/limit), tối thiểu 1', async () => {
    for (const def of lists) {
      const res = await get(def, {});
      expect(res.status, def.fullPath).toBe(200);
      const { meta, data } = res.body;
      expect(meta, def.fullPath).toMatchObject({ page: 1, limit: 20 });
      expect(meta.totalPages, def.fullPath).toBe(Math.max(1, Math.ceil(meta.total / meta.limit)));
      expect(data.length, def.fullPath).toBeLessThanOrEqual(20);
      expect(data.length, def.fullPath).toBe(Math.min(meta.total, 20));
    }
  });

  it.each([
    [{ page: '0' }],
    [{ page: '-1' }],
    [{ page: 'abc' }],
    [{ page: '1.5' }],
    [{ limit: '0' }],
    [{ limit: '101' }],
    [{ limit: '-5' }],
    [{ limit: '' }],
  ])('tham số phân trang sai %j => 422 ở mọi route', async (query) => {
    for (const def of lists) {
      const res = await get(def, query);
      expect(res.status, `${def.fullPath} ${JSON.stringify(query)}`).toBe(422);
    }
  });

  it('limit=100 (biên trên) hợp lệ', async () => {
    for (const def of lists) {
      expect((await get(def, { limit: '100' })).status, def.fullPath).toBe(200);
    }
  });

  it('trang vượt quá => mảng rỗng, total không đổi', async () => {
    for (const def of lists) {
      const first = (await get(def, {})).body.meta;
      const far = await get(def, { page: '9999' });
      expect(far.status, def.fullPath).toBe(200);
      expect(far.body.data, def.fullPath).toEqual([]);
      expect(far.body.meta.total, def.fullPath).toBe(first.total);
    }
  });

  it('duyệt từng trang limit=1: không trùng, không sót, khớp đúng danh sách đầy đủ', async () => {
    for (const def of lists) {
      const full = (await get(def, { limit: '100' })).body;
      if (full.meta.total > 100) {
        continue;
      }
      const seen = [];
      for (let page = 1; page <= full.meta.total; page += 1) {
        const res = await get(def, { page: String(page), limit: '1' });
        expect(res.body.data, `${def.fullPath} p${page}`).toHaveLength(1);
        expect(res.body.meta.totalPages, def.fullPath).toBe(full.meta.total);
        seen.push(res.body.data[0].id ?? JSON.stringify(res.body.data[0]));
      }
      expect(new Set(seen).size, `${def.fullPath} trùng bản ghi giữa các trang`).toBe(seen.length);
      expect(seen, `${def.fullPath} thứ tự giữa các trang`).toEqual(
        full.data.map((x) => x.id ?? JSON.stringify(x)),
      );
    }
  });

  it('tham số không khai báo => 422 (không âm thầm bỏ qua)', async () => {
    for (const def of lists) {
      expect((await get(def, { khongCo: '1' })).status, def.fullPath).toBe(422);
    }
  });
});

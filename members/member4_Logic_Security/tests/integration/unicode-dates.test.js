import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Tiếng Việt có 2 cách mã hóa cùng hiển thị giống hệt nhau:
 *   NFC  "ễ" = 1 ký tự (U+1EC5)  — bàn phím Windows / hầu hết web
 *   NFD  "ễ" = e + ̂ + ̃ (3 code point) — macOS / iOS, copy từ PDF, file Excel cũ
 * Người dùng không phân biệt được, nên hệ thống phải coi chúng là MỘT.
 */
const NFC = (s) => s.normalize('NFC');
const NFD = (s) => s.normalize('NFD');

describe.skipIf(!hasDatabase)('Tiếng Việt / Unicode', () => {
  const h = createHarness();
  const create = (body) =>
    h.api('post', '/students', {
      as: 'bgh.lan',
      body: { gender: 'NU', dateOfBirth: '2010-03-04', ...body },
    });
  const search = async (q) =>
    h.expectOk(await h.api('get', '/students', { as: 'bgh.lan', query: { q, limit: 100 } }));

  beforeAll(async () => {
    await h.start();
    await h.login('bgh.lan');
    await h.login('admin');
  });
  afterAll(() => h.stop());

  it('mẫu thử thật sự khác nhau ở mức byte (đối chứng)', () => {
    expect(NFD('Nguyễn')).not.toBe(NFC('Nguyễn'));
    expect(NFD('Nguyễn').length).toBeGreaterThan(NFC('Nguyễn').length);
  });

  it('tên nhập dạng NFD được lưu thành NFC', async () => {
    const s = h.expectOk(
      await create({ studentCode: 'UNI001', fullName: NFD('Trần Thị Ngọc Ánh') }),
      201,
    );
    expect(s.fullName).toBe(NFC('Trần Thị Ngọc Ánh'));
    const { full_name: stored } = await h.one('SELECT full_name FROM students WHERE id = $1', [
      s.id,
    ]);
    expect(stored).toBe(NFC(stored));
  });

  it('tìm kiếm dạng NFD vẫn ra tên lưu dạng NFC và ngược lại', async () => {
    h.expectOk(await create({ studentCode: 'UNI002', fullName: NFC('Lê Hoàng Yến') }), 201);
    for (const q of [NFD('Yến'), NFC('Yến'), NFD('hoàng yến'), NFC('LÊ HOÀNG')]) {
      expect(
        (await search(q)).map((s) => s.studentCode),
        JSON.stringify(q),
      ).toContain('UNI002');
    }
    expect((await search(NFC('Ánh'))).map((s) => s.studentCode)).toContain('UNI001');
  });

  it('% và _ trong từ khóa là ký tự thường, không phải wildcard', async () => {
    expect(await search('%')).toEqual([]);
    expect(await search('_')).toEqual([]);
    expect(await search('U_I')).toEqual([]);
    expect(await search('\\')).toEqual([]);
  });

  it('tên chỉ có khoảng trắng / ký tự vô hình => 422', async () => {
    for (const fullName of ['   ', '​', '​​ ', '\t\n', ' ']) {
      h.expectError(await create({ studentCode: 'UNI099', fullName }), 422);
    }
  });

  it('ký tự điều khiển (NUL, ESC) trong tên => 422; NUL không làm sập Postgres', async () => {
    for (const fullName of ['Nguyễn\u0000Văn', 'A\u001b[31mB']) {
      const res = await create({ studentCode: 'UNI098', fullName });
      expect(res.status, JSON.stringify(res.body)).toBe(422);
    }
  });

  it('khoảng trắng thừa giữa các từ được gộp; đầu/cuối bị cắt', async () => {
    const s = h.expectOk(
      await create({ studentCode: 'UNI003', fullName: '  Phạm   Văn  Đức  ' }),
      201,
    );
    expect(s.fullName).toBe('Phạm Văn Đức');
  });

  it('tên 100 ký tự tiếng Việt có dấu (biên) được nhận; 101 => 422', async () => {
    h.expectOk(await create({ studentCode: 'UNI004', fullName: 'Ễ'.repeat(100) }), 201);
    h.expectError(await create({ studentCode: 'UNI005', fullName: 'Ễ'.repeat(101) }), 422);
    // NFD của 100 chữ "Ễ" là 300 code point nhưng vẫn là 100 chữ sau chuẩn hóa.
    h.expectOk(await create({ studentCode: 'UNI006', fullName: NFD('Ễ'.repeat(100)) }), 201);
  });

  it('emoji / chữ ngoài BMP trong tên không gây lỗi 500', async () => {
    const res = await create({ studentCode: 'UNI007', fullName: 'Bé Na 🌸' });
    expect([201, 422]).toContain(res.status);
  });

  it('tìm user theo họ tên cũng chuẩn hóa NFC', async () => {
    const items = h.expectOk(
      await h.api('get', '/users', { as: 'admin', query: { q: NFD('Lan'), limit: 100 } }),
    );
    expect(items.map((u) => u.username)).toContain('bgh.lan');
  });

  it('tên NFD khi sửa hồ sơ (PATCH) cũng được chuẩn hóa', async () => {
    const s = h.expectOk(await create({ studentCode: 'UNI008', fullName: 'Tạm' }), 201);
    const updated = h.expectOk(
      await h.api('patch', `/students/${s.id}`, {
        as: 'bgh.lan',
        body: { fullName: NFD('Đỗ Thùy Dương') },
      }),
    );
    expect(updated.fullName).toBe(NFC('Đỗ Thùy Dương'));
  });
});

describe.skipIf(!hasDatabase)('Ngày biên', () => {
  const h = createHarness();
  const create = (dateOfBirth, studentCode) =>
    h.api('post', '/students', {
      as: 'bgh.lan',
      body: { studentCode, fullName: 'Học Sinh Ngày', gender: 'NAM', dateOfBirth },
    });

  beforeAll(async () => {
    await h.start();
    await h.login('bgh.lan');
    await h.login('gv.an');
  });
  afterAll(() => h.stop());

  it.each([
    ['2012-02-29', 201], // năm nhuận
    ['2011-02-29', 422], // không nhuận
    ['2000-02-29', 201], // chia hết 400 => nhuận
    ['1900-02-29', 422], // chia hết 100 nhưng không chia hết 400 => KHÔNG nhuận
    ['2010-04-31', 422],
    ['2010-12-31', 201],
    ['2010-00-10', 422],
    ['2010-13-01', 422],
    ['2010-1-01', 422],
    ['10-01-2010', 422],
    ['2010-01-01T00:00:00Z', 422],
    ['2010/01/01', 422],
    ['', 422],
  ])('ngày sinh %s => %s', async (date, status) => {
    const code = `ND${Math.abs([...date].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 99999)}`;
    const res = await create(date, code);
    expect(res.status, JSON.stringify(res.body)).toBe(status);
  });

  it('ngày sinh ở tương lai => 422', async () => {
    h.expectError(await create('2099-01-01', 'NDFUTURE'), 422);
  });

  it('điểm danh đúng ngày đầu và ngày cuối học kỳ được; ngày ngoài mọi học kỳ / ngoài năm học => 422', async () => {
    const body = (date) => ({
      classId: h.ids['10A1'],
      date,
      records: [{ enrollmentId: h.ids['enrollment:HS001'], status: 'PRESENT' }],
    });
    for (const date of ['2025-09-05', '2026-01-15', '2026-01-16', '2026-05-31']) {
      h.expectOk(await h.api('post', '/attendance', { as: 'gv.an', body: body(date) }));
    }
    for (const date of ['2025-09-04', '2026-06-01', '2030-01-01']) {
      const res = await h.api('post', '/attendance', { as: 'gv.an', body: body(date) });
      expect(res.status, `${date} ${JSON.stringify(res.body)}`).toBe(422);
    }
  });

  it('đơn nghỉ: một ngày (from = to) hợp lệ; kéo dài qua 2 học kỳ vẫn nhận', async () => {
    await h.login('ph.huong');
    for (const [fromDate, toDate] of [
      ['2025-11-10', '2025-11-10'],
      ['2026-01-14', '2026-01-19'],
    ]) {
      h.expectOk(
        await h.api('post', '/leave-requests', {
          as: 'ph.huong',
          body: { studentId: h.ids.HS001, fromDate, toDate, reason: 'Về quê có việc' },
        }),
        201,
      );
    }
  });
});

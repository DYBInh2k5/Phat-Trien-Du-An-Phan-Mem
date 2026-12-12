import { describe, expect, it } from 'vitest';
import { BASE_URL, call, DEMO_PASSWORD, fail, login, ok, session, uid } from '../lib/client.js';
import { ACCOUNTS } from './02-auth.js';

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

export default () =>
  describe('05. Bảo mật & dữ liệu rác', () => {
    const BGH = ACCOUNTS.BGH;
    const outsider = `gv.ngoai.${uid().toLowerCase()}`;
    const ids = {};

    it('chuẩn bị: lấy id học sinh seed, tạo 1 GV "người ngoài" không phụ trách ai', async () => {
      const all = ok(await call('get', '/students', { as: BGH, query: { limit: 100 } }));
      for (const code of ['HS001', 'HS002', 'HS003']) {
        ids[code] = all.find((x) => x.studentCode === code)?.id;
        expect(ids[code], code).toBeTruthy();
      }
      ok(
        await call('post', '/users', {
          as: ACCOUNTS.ADMIN,
          body: {
            username: outsider,
            password: DEMO_PASSWORD,
            fullName: 'GV Người Ngoài',
            roles: ['GV'],
            staffCode: `N${uid()}`,
          },
        }),
        201,
      );
      await login(outsider);
    });

    it('BOLA: mọi endpoint dữ liệu học sinh trả 404 (không lộ tồn tại) với người ngoài phạm vi', async () => {
      const semesters = ok(await call('get', '/semesters', { as: BGH }));
      const semesterId = semesters[0].id;
      const cases = [
        ['HS003', 'HS001'],
        ['HS001', 'HS003'],
        [ACCOUNTS.PH, 'HS002'],
        [ACCOUNTS.PH, 'HS003'],
        [outsider, 'HS001'],
        [outsider, 'HS003'],
      ];
      for (const [who, target] of cases) {
        const id = ids[target];
        fail(await call('get', `/students/${id}`, { as: who }), 404);
        fail(await call('get', `/students/${id}/grades`, { as: who, query: { semesterId } }), 404);
        fail(await call('get', `/students/${id}/conduct-suggestion`, { as: who }), 404);
        // Danh sách lọc theo học sinh ngoài phạm vi => rỗng hoặc 404, không bao giờ lộ dữ liệu
        for (const path of ['/attendance', '/leave-requests']) {
          const res = await call('get', path, { as: who, query: { studentId: id } });
          if (res.status === 200) {
            expect(res.data, `${who} ${path} ${target}`).toEqual([]);
          } else {
            expect(res.status).toBe(404);
          }
        }
      }
      const visible = ok(await call('get', '/students', { as: outsider }));
      expect(visible).toEqual([]);
    });

    it('BOLA ghi: người ngoài không gửi đơn nghỉ / điểm danh cho học sinh không phụ trách', async () => {
      fail(
        await call('post', '/leave-requests', {
          as: 'HS003',
          body: {
            studentId: ids.HS001,
            fromDate: '2025-12-01',
            toDate: '2025-12-01',
            reason: 'Giả mạo đơn',
          },
        }),
        404,
      );
      const classes = ok(await call('get', '/classes', { as: BGH }));
      const res = await call('post', '/attendance', {
        as: outsider,
        body: {
          classId: classes[0].id,
          date: '2025-12-01',
          records: [{ enrollmentId: classes[0].id, status: 'PRESENT' }],
        },
      });
      expect([403, 404]).toContain(res.status);
    });

    it('mass assignment: thêm field hệ thống (id, createdAt, deletedAt, status, roles) => 422 ở mọi endpoint tạo', async () => {
      const extra = {
        id: '01900000-0000-7000-8000-000000000001',
        createdAt: '2000-01-01',
        deletedAt: null,
      };
      const bodies = [
        ['/students', { studentCode: `M${uid()}`, fullName: 'Mass Assign' }],
        ['/subjects', { code: `M${uid()}`, name: 'Môn' }],
        ['/school-years', { code: '2040-2041', startDate: '2040-09-05', endDate: '2041-05-31' }],
        ['/alerts', { alertType: 'MASS_TEST', title: 't', message: 'm', recipientRoles: ['BGH'] }],
      ];
      for (const [path, body] of bodies) {
        for (const [key, value] of Object.entries(extra)) {
          fail(
            await call('post', path, { as: BGH, body: { ...body, [key]: value } }),
            422,
            'VALIDATION_ERROR',
          );
        }
      }
      fail(await call('patch', '/users/me', { as: 'HS001', body: { roles: ['ADMIN'] } }), 422);
      fail(await call('patch', '/users/me', { as: 'HS001', body: { status: 'ACTIVE' } }), 422);
      fail(
        await call('patch', `/students/${ids.HS001}`, { as: BGH, body: { studentCode: 'HS999' } }),
        422,
      );
    });

    it('prototype pollution qua JSON (__proto__, constructor) bị chặn, server không bị ảnh hưởng', async () => {
      for (const raw of [
        '{"username":"a","password":"b","__proto__":{"isAdmin":true}}',
        '{"username":"a","password":"b","constructor":{"prototype":{"isAdmin":true}}}',
      ]) {
        const res = await call('post', '/auth/login', {
          rawBody: raw,
          headers: { 'content-type': 'application/json' },
        });
        expect([401, 422]).toContain(res.status);
      }
      ok(await call('get', '/auth/me', { as: 'HS001' }));
      expect({}.isAdmin).toBeUndefined();
    });

    it('chuỗi độc hại chỉ là dữ liệu: SQL injection, XSS, emoji, ký tự điều khiển', async () => {
      const probes = [
        "' OR '1'='1",
        "'; DROP TABLE users; --",
        '<script>alert(1)</script>',
        '😀🏫',
        '%',
        '_',
        '\\',
        '$1',
        'ﬁ',
        'İ',
      ];
      for (const q of probes) {
        const res = await call('get', '/students', { as: BGH, query: { q } });
        expect(res.status, q).toBe(200);
        const users = await call('get', '/users', { as: ACCOUNTS.ADMIN, query: { q } });
        expect(users.status, q).toBe(200);
      }
      const xss = ok(
        await call('post', '/students', {
          as: BGH,
          body: {
            studentCode: `X${uid()}`,
            fullName: '<img src=x onerror=alert(1)> Tèo',
            address: "Robert'); DROP TABLE students;--",
          },
        }),
        201,
      );
      const back = ok(await call('get', `/students/${xss.id}`, { as: BGH }));
      expect(back.fullName).toBe('<img src=x onerror=alert(1)> Tèo');
      expect(back.address).toBe("Robert'); DROP TABLE students;--");
      ok(await call('get', '/students', { as: BGH })); // bảng students vẫn còn
    });

    // Bug thật tìm được bởi E2E: trước đây ?q=a%00b làm Postgres ném lỗi encoding => 500
    it('ký tự NUL (\\u0000) ở query/body/path => 422, không làm sập truy vấn (500)', async () => {
      const q = fail(
        await call('get', '/students', { as: BGH, query: { q: 'a\u0000b' } }),
        422,
        'VALIDATION_ERROR',
      );
      expect(q.details).toEqual([
        { in: 'query', field: 'q', message: 'Chứa ký tự không hợp lệ (NUL)' },
      ]);
      fail(
        await call('post', '/students', {
          as: BGH,
          body: { studentCode: `N${uid()}`, fullName: 'Tên\u0000Lỗi' },
        }),
        422,
      );
      fail(
        await call('post', '/auth/login', { body: { username: 'ad\u0000min', password: 'x' } }),
        422,
      );
      fail(await call('get', `/students/${ids.HS001}%00`, { as: BGH }), 422);
      fail(
        await call('post', '/alerts', {
          as: BGH,
          body: {
            alertType: 'NUL_TEST',
            title: 't',
            message: 'm',
            details: { 'k\u0000': 1 },
            recipientRoles: ['BGH'],
          },
        }),
        422,
      );
    });

    it('tham số phân trang/ID kỳ quặc => 4xx sạch sẽ', async () => {
      for (const query of [
        { page: 0 },
        { page: -1 },
        { page: 1.5 },
        { page: 'abc' },
        { limit: 0 },
        { limit: 101 },
        { limit: '99999999999999999999' },
        { sort: 'id;DROP' },
        { sort: '--fullName' },
        { status: 'deleted' },
        { q: 'x'.repeat(51) },
      ]) {
        const res = await call('get', '/students', { as: BGH, query });
        expect(res.status, JSON.stringify(query)).toBe(422);
      }
      // Tham số lặp lại ?page=1&page=2
      const dup = await fetch(`${BASE_URL}/api/v1/students?page=1&page=2`, {
        headers: { authorization: `Bearer ${session(BGH).accessToken}` },
      });
      expect(dup.status).toBe(422);
      for (const id of [
        '00000000-0000-0000-0000-000000000000',
        'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF',
        '01900000-0000-7000-8000-00000000000Z',
        '1',
        "1' OR '1'='1",
      ]) {
        const res = await call('get', `/students/${encodeURIComponent(id)}`, { as: BGH });
        expect([404, 422], id).toContain(res.status);
      }
    });

    it('JSON lồng rất sâu / mảng khổng lồ => 4xx, server vẫn sống', async () => {
      const deep = `${'{"a":'.repeat(5000)}1${'}'.repeat(5000)}`;
      const res = await call('post', '/students', {
        as: BGH,
        rawBody: deep,
        headers: { 'content-type': 'application/json' },
      });
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      const manyIds = Array.from({ length: 501 }, () => ids.HS001);
      fail(
        await call('post', '/alerts', {
          as: BGH,
          body: { alertType: 'BIG_TEST', title: 't', message: 'm', recipientUserIds: manyIds },
        }),
        422,
      );
      ok(await call('get', '/health'));
    });

    it('không dò được tài khoản qua thời gian phản hồi đăng nhập', async () => {
      const exist = [];
      const ghost = [];
      for (let i = 0; i < 3; i++) {
        exist.push(
          (
            await call('post', '/auth/login', {
              body: { username: 'bgh.lan', password: `Sai@${i}xxxx` },
            })
          ).ms,
        );
        ghost.push(
          (
            await call('post', '/auth/login', {
              body: { username: `ma.${uid()}`, password: 'Sai@12345' },
            })
          ).ms,
        );
      }
      const ratio = median(exist) / median(ghost);
      // Có user thì phải so bcrypt; không có user cũng phải "giả vờ" so bcrypt => thời gian tương đương
      expect(ratio, `exist ${median(exist)}ms vs ghost ${median(ghost)}ms`).toBeLessThan(3);
      expect(ratio).toBeGreaterThan(1 / 3);
    });

    it('response không bao giờ chứa password_hash / refresh token của người khác', async () => {
      const users = await call('get', '/users', { as: ACCOUNTS.ADMIN, query: { limit: 100 } });
      // hasPassword (true/false) là cờ công khai; cấm mọi thứ chứa chính mật khẩu / hash
      const LEAK = /password_?hash|"password"|\$2[aby]\$/i;
      const raw = JSON.stringify(users.body);
      expect(raw).not.toMatch(LEAK);
      expect(users.data.every((u) => typeof u.hasPassword === 'boolean')).toBe(true);
      const detail = await call('get', `/users/${users.data[0].id}`, { as: ACCOUNTS.ADMIN });
      expect(JSON.stringify(detail.body)).not.toMatch(LEAK);
    });
  });

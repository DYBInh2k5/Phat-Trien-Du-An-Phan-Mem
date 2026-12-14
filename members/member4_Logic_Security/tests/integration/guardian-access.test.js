import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Quyền phụ huynh theo TRẠNG THÁI LIÊN KẾT, kiểm trên MỌI API đọc dữ liệu học sinh:
 *   LINKED       : liên kết bình thường            => thấy
 *   NO_VIEW      : canViewRecords = false           => không thấy gì (404 / danh sách rỗng)
 *   UNLINKED     : BGH gỡ liên kết                  => không thấy gì
 *   RELINKED     : liên kết lại                     => thấy lại (không mất dữ liệu cũ)
 * Đổi trạng thái qua API thật (PATCH / DELETE / POST guardians), có hiệu lực ngay với token đang dùng.
 */
describe.skipIf(!hasDatabase)('Phụ huynh: trạng thái liên kết × mọi API đọc', () => {
  const h = createHarness();
  const link = () => `/students/${h.ids.HS001}/guardians/${h.ids.guardianHuong}`;

  /** Mọi kênh đọc dữ liệu HS001 của PH. Trả về số kênh thấy được dữ liệu. */
  async function visibleChannels() {
    const id = h.ids.HS001;
    const seen = [];
    const detail = async (name, path, query) => {
      const res = await h.api('get', path, { as: 'ph.huong', query });
      expect([200, 404], `${name} ${res.status}`).toContain(res.status);
      if (res.status === 200) {
        seen.push(name);
      }
    };
    const list = async (name, path, query) => {
      const res = await h.api('get', path, { as: 'ph.huong', query });
      expect(res.status, name).toBe(200);
      if (JSON.stringify(res.body.data).includes(id)) {
        seen.push(name);
      }
    };
    await detail('chi tiết HS', `/students/${id}`);
    await detail('bảng điểm', `/students/${id}/grades`, { semesterId: h.ids.hk1 });
    await detail('gợi ý rèn luyện', `/students/${id}/conduct-suggestion`);
    await list('DS học sinh', '/students');
    await list('điểm danh', '/attendance', { studentId: id });
    await list('đơn nghỉ', '/leave-requests');
    await list('rèn luyện', '/conduct-records');
    return seen;
  }

  beforeAll(async () => {
    await h.start();
    for (const u of ['bgh.lan', 'gv.an', 'ph.huong']) {
      await h.login(u);
    }
    // Có dữ liệu ở mọi kênh.
    h.expectOk(
      await h.api('post', '/attendance', {
        as: 'gv.an',
        body: {
          classId: h.ids['10A1'],
          date: '2025-10-01',
          records: [{ enrollmentId: h.ids['enrollment:HS001'], status: 'LATE' }],
        },
      }),
    );
    h.expectOk(
      await h.api('post', '/conduct-records', {
        as: 'gv.an',
        body: {
          studentId: h.ids.HS001,
          semesterId: h.ids.hk1,
          recordDate: '2025-10-01',
          kind: 'KHEN_THUONG',
          title: 'Giúp bạn',
        },
      }),
      201,
    );
    h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: {
          studentId: h.ids.HS001,
          fromDate: '2025-10-02',
          toDate: '2025-10-02',
          reason: 'Đi khám bệnh',
        },
      }),
      201,
    );
  });
  afterAll(() => h.stop());

  it('LINKED: thấy dữ liệu ở cả 7 kênh', async () => {
    expect(await visibleChannels()).toHaveLength(7);
  });

  it('NO_VIEW (canViewRecords=false): 0 kênh, có hiệu lực ngay với token cũ', async () => {
    h.expectOk(await h.api('patch', link(), { as: 'bgh.lan', body: { canViewRecords: false } }));
    expect(await visibleChannels()).toEqual([]);
  });

  it('NO_VIEW: không gửi được đơn nghỉ / phúc khảo cho con', async () => {
    h.expectError(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: {
          studentId: h.ids.HS001,
          fromDate: '2025-10-05',
          toDate: '2025-10-05',
          reason: 'Việc gia đình',
        },
      }),
      404,
    );
  });

  it('NO_VIEW: không nhận thông báo mới về con (đơn được duyệt, vắng học)', async () => {
    const before = h.expectOk(
      await h.api('get', '/notifications/unread-count', { as: 'ph.huong' }),
    );
    const leave = await h.one("SELECT id FROM leave_requests WHERE status = 'PENDING' LIMIT 1");
    h.expectOk(
      await h.api('post', `/leave-requests/${leave.id}/review`, {
        as: 'gv.an',
        body: { decision: 'APPROVED' },
      }),
    );
    h.expectOk(
      await h.api('post', '/attendance', {
        as: 'gv.an',
        body: {
          classId: h.ids['10A1'],
          date: '2025-10-06',
          records: [{ enrollmentId: h.ids['enrollment:HS001'], status: 'ABSENT_UNEXCUSED' }],
        },
      }),
    );
    const after = h.expectOk(await h.api('get', '/notifications/unread-count', { as: 'ph.huong' }));
    expect(after).toEqual(before);
  });

  it('PH không tự bật lại quyền của mình (403)', async () => {
    h.expectError(
      await h.api('patch', link(), { as: 'ph.huong', body: { canViewRecords: true } }),
      403,
    );
  });

  it('bật lại: thấy lại đủ 7 kênh, kể cả dữ liệu phát sinh lúc bị tắt', async () => {
    h.expectOk(await h.api('patch', link(), { as: 'bgh.lan', body: { canViewRecords: true } }));
    expect(await visibleChannels()).toHaveLength(7);
    const att = h.expectOk(
      await h.api('get', '/attendance', { as: 'ph.huong', query: { studentId: h.ids.HS001 } }),
    );
    expect(att.map((a) => a.date)).toContain('2025-10-06');
    // Đối chứng cho test "không nhận thông báo": khi có quyền thì vắng học PHẢI sinh thông báo.
    const before = h.expectOk(
      await h.api('get', '/notifications/unread-count', { as: 'ph.huong' }),
    );
    h.expectOk(
      await h.api('post', '/attendance', {
        as: 'gv.an',
        body: {
          classId: h.ids['10A1'],
          date: '2025-10-07',
          records: [{ enrollmentId: h.ids['enrollment:HS001'], status: 'ABSENT_UNEXCUSED' }],
        },
      }),
    );
    const after = h.expectOk(await h.api('get', '/notifications/unread-count', { as: 'ph.huong' }));
    expect(JSON.stringify(after)).not.toBe(JSON.stringify(before));
  });

  it('UNLINKED (BGH gỡ liên kết): 0 kênh; hồ sơ PH vẫn còn', async () => {
    h.expectOk(await h.api('delete', link(), { as: 'bgh.lan' }));
    expect(await visibleChannels()).toEqual([]);
    const { n } = await h.one(
      'SELECT count(*)::int AS n FROM guardians WHERE id = $1 AND deleted_at IS NULL',
      [h.ids.guardianHuong],
    );
    expect(n).toBe(1);
  });

  it('gỡ lại lần nữa => 404; sửa liên kết đã gỡ => 404', async () => {
    h.expectError(await h.api('delete', link(), { as: 'bgh.lan' }), 404);
    h.expectError(
      await h.api('patch', link(), { as: 'bgh.lan', body: { canViewRecords: true } }),
      404,
    );
  });

  it('RELINKED (thêm lại bằng cùng SĐT): dùng lại hồ sơ PH cũ, tài khoản thấy lại đủ', async () => {
    h.expectOk(
      await h.api('post', `/students/${h.ids.HS001}/guardians`, {
        as: 'bgh.lan',
        body: { fullName: 'Nguyễn Thị Hương', phone: '0901234567', relationship: 'ME' },
      }),
      201,
    );
    const { n } = await h.one(
      "SELECT count(*)::int AS n FROM guardians WHERE phone = '0901234567'",
    );
    expect(n).toBe(1);
    expect(await visibleChannels()).toHaveLength(7);
  });
});

describe.skipIf(!hasDatabase)('Tài khoản nhiều vai trò: GV + PH', () => {
  const h = createHarness();

  beforeAll(async () => {
    await h.start();
    // gv.chi (không phụ trách lớp nào) đồng thời là PH của HS003 (lớp 10A2, GVCN gv.binh).
    await h.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'PH')", [
      h.ids['user:gv.chi'],
    ]);
    const g = await h.one(
      "INSERT INTO guardians (full_name, phone, user_id) VALUES ('Giáo Viên Chi', '0933000444', $1) RETURNING id",
      [h.ids['user:gv.chi']],
    );
    await h.query(
      "INSERT INTO student_guardians (student_id, guardian_id, relationship) VALUES ($1, $2, 'CHA')",
      [h.ids.HS003, g.id],
    );
    for (const u of ['gv.chi', 'gv.binh']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  it('thấy đúng con mình (HS003), không thấy HS khác', async () => {
    const items = h.expectOk(
      await h.api('get', '/students', { as: 'gv.chi', query: { limit: 100 } }),
    );
    expect(items.map((s) => s.studentCode)).toEqual(['HS003']);
  });

  it('được gửi đơn nghỉ cho con (quyền PH)', async () => {
    h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'gv.chi',
        body: {
          studentId: h.ids.HS003,
          fromDate: '2025-10-10',
          toDate: '2025-10-10',
          reason: 'Con bị sốt',
        },
      }),
      201,
    );
  });

  it('KHÔNG dùng quyền GV lên con mình: tự duyệt đơn, ghi rèn luyện, điểm danh lớp con => 403', async () => {
    const leave = await h.one("SELECT id FROM leave_requests WHERE status = 'PENDING' LIMIT 1");
    h.expectError(
      await h.api('post', `/leave-requests/${leave.id}/review`, {
        as: 'gv.chi',
        body: { decision: 'APPROVED' },
      }),
      403,
    );
    h.expectError(
      await h.api('post', '/conduct-records', {
        as: 'gv.chi',
        body: {
          studentId: h.ids.HS003,
          semesterId: h.ids.hk1,
          recordDate: '2025-10-10',
          kind: 'KHEN_THUONG',
          title: 'Tự khen con',
        },
      }),
      403,
    );
    h.expectError(
      await h.api('post', '/attendance', {
        as: 'gv.chi',
        body: {
          classId: h.ids['10A2'],
          date: '2025-10-10',
          records: [{ enrollmentId: h.ids['enrollment:HS003'], status: 'PRESENT' }],
        },
      }),
      403,
    );
  });

  it('không mở / sửa được sổ điểm lớp con (không được phân công)', async () => {
    h.expectError(
      await h.api('post', '/gradebooks', {
        as: 'gv.chi',
        body: { classId: h.ids['10A2'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 },
      }),
      403,
    );
  });

  it('GVCN thật (gv.binh) duyệt được đơn do PH-kiêm-GV gửi', async () => {
    const leave = await h.one("SELECT id FROM leave_requests WHERE status = 'PENDING' LIMIT 1");
    h.expectOk(
      await h.api('post', `/leave-requests/${leave.id}/review`, {
        as: 'gv.binh',
        body: { decision: 'APPROVED' },
      }),
    );
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

/**
 * Audit đầy đủ: mỗi request ghi THÀNH CÔNG để lại đúng các dòng audit mong đợi, gắn đúng
 * người làm + request id; request THẤT BẠI không để lại dòng nào (transaction rollback cả audit).
 * Mỗi request gửi x-request-id riêng để truy đúng dòng audit của nó.
 */
describe.skipIf(!hasDatabase)('Audit đầy đủ cho thao tác ghi', () => {
  const h = createHarness();
  const ctx = {};

  /** Gọi API kèm request id riêng; trả { res, rows } với rows = audit của đúng request đó. */
  async function traced(method, path, { as, body } = {}) {
    const requestId = randomUUID();
    const res = await h.api(method, path, { as, body }).set('x-request-id', requestId);
    const { rows } = await h.query(
      `SELECT action, actor_user_id, entity_table, entity_id, before_data, after_data, reason
       FROM audit_logs WHERE request_id = $1 ORDER BY created_at, id`,
      [requestId],
    );
    return { res, rows };
  }

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'ph.huong']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  /** [mô tả, actor, method, path(ctx), body(ctx), action mong đợi, lưu kết quả vào ctx] */
  const SUCCESS = [
    [
      'tạo học sinh',
      'bgh.lan',
      'post',
      () => '/students',
      () => ({ studentCode: 'AUD01', fullName: 'Kiểm Toán' }),
      'STUDENT_CREATE',
      (d) => {
        ctx.student = d;
      },
    ],
    [
      'sửa học sinh',
      'bgh.lan',
      'patch',
      () => `/students/${ctx.student.id}`,
      () => ({ address: 'Huế' }),
      'STUDENT_UPDATE',
    ],
    [
      'xếp lớp',
      'bgh.lan',
      'post',
      () => `/classes/${h.ids['10A1']}/enrollments`,
      () => ({ studentId: ctx.student.id }),
      'ENROLLMENT_CREATE',
    ],
    [
      'thêm PH',
      'bgh.lan',
      'post',
      () => `/students/${ctx.student.id}/guardians`,
      () => ({ fullName: 'Phụ Huynh Kiểm', phone: '0977000222', relationship: 'CHA' }),
      'STUDENT_GUARDIAN_LINK',
      (d) => {
        ctx.guardianId = d[0].guardianId ?? d[0].id;
      },
    ],
    [
      'sửa hồ sơ PH',
      'bgh.lan',
      'patch',
      () => `/guardians/${ctx.guardianId}`,
      () => ({ occupation: 'Kỹ sư' }),
      'GUARDIAN_UPDATE',
    ],
    [
      'tạo môn',
      'admin',
      'post',
      () => '/subjects',
      () => ({ code: 'AUDSUB', name: 'Môn Kiểm Toán', evaluationMode: 'SCORE' }),
      'SUBJECT_CREATE',
      (d) => {
        ctx.subject = d;
      },
    ],
    [
      'sửa môn',
      'admin',
      'patch',
      () => `/subjects/${ctx.subject.id}`,
      () => ({ name: 'Môn Kiểm Toán 2' }),
      'SUBJECT_UPDATE',
    ],
    [
      'xóa môn',
      'admin',
      'delete',
      () => `/subjects/${ctx.subject.id}`,
      () => undefined,
      'SUBJECT_DELETE',
    ],
    [
      'điểm danh',
      'gv.an',
      'post',
      () => '/attendance',
      () => ({
        classId: h.ids['10A1'],
        date: '2025-10-21',
        records: [{ enrollmentId: h.ids['enrollment:HS001'], status: 'LATE' }],
      }),
      'ATTENDANCE_RECORD',
    ],
    [
      'PH gửi đơn',
      'ph.huong',
      'post',
      () => '/leave-requests',
      () => ({
        studentId: h.ids.HS001,
        fromDate: '2025-10-22',
        toDate: '2025-10-22',
        reason: 'Ốm nhẹ ở nhà',
      }),
      'LEAVE_REQUEST_CREATE',
      (d) => {
        ctx.leave = d;
      },
    ],
    [
      'GVCN duyệt đơn',
      'gv.an',
      'post',
      () => `/leave-requests/${ctx.leave.id}/review`,
      () => ({ decision: 'APPROVED' }),
      'LEAVE_REQUEST_REVIEW',
    ],
    [
      'ghi rèn luyện',
      'gv.an',
      'post',
      () => '/conduct-records',
      () => ({
        studentId: h.ids.HS001,
        semesterId: h.ids.hk1,
        recordDate: '2025-10-22',
        kind: 'KHEN_THUONG',
        title: 'Nhặt được của rơi',
      }),
      'CONDUCT_RECORD_CREATE',
      (d) => {
        ctx.conduct = d;
      },
    ],
    [
      'sửa rèn luyện',
      'gv.an',
      'patch',
      () => `/conduct-records/${ctx.conduct.id}`,
      () => ({ title: 'Nhặt được ví' }),
      'CONDUCT_RECORD_UPDATE',
    ],
    [
      'xóa rèn luyện',
      'gv.an',
      'delete',
      () => `/conduct-records/${ctx.conduct.id}`,
      () => undefined,
      'CONDUCT_RECORD_DELETE',
    ],
    [
      'mở sổ điểm',
      'gv.an',
      'post',
      () => '/gradebooks',
      () => ({ classId: h.ids['10A1'], subjectId: h.ids.MATH, semesterId: h.ids.hk1 }),
      'GRADEBOOK_CREATE',
      (d) => {
        ctx.book = d;
      },
    ],
    [
      'nhập điểm',
      'gv.an',
      'put',
      () => `/gradebooks/${ctx.book.id}/scores`,
      () => ({
        entries: [{ enrollmentId: h.ids['enrollment:HS001'], componentCode: 'GK', score: 8 }],
      }),
      'GRADE_SAVE',
    ],
    [
      'tạo cảnh báo',
      'admin',
      'post',
      () => '/alerts',
      () => ({
        alertType: 'AUDIT_TEST',
        title: 'T',
        message: 'M',
        recipientUserIds: [h.ids['user:gv.an']],
      }),
      'ALERT_CREATE',
      (d) => {
        ctx.alert = d;
      },
    ],
    [
      'tiếp nhận cảnh báo',
      'gv.an',
      'post',
      () => `/alerts/${ctx.alert.id}/acknowledge`,
      () => undefined,
      'ALERT_ACKNOWLEDGE',
    ],
    [
      'cấp role',
      'admin',
      'post',
      () => `/users/${h.ids['user:gv.chi']}/roles`,
      () => ({ role: 'BGH' }),
      'USER_ROLE_GRANT',
    ],
    [
      'thu hồi role',
      'admin',
      'delete',
      () => `/users/${h.ids['user:gv.chi']}/roles/BGH`,
      () => undefined,
      'USER_ROLE_REVOKE',
    ],
    [
      'xóa học sinh',
      'bgh.lan',
      'delete',
      () => `/students/${ctx.student.id}`,
      () => undefined,
      'STUDENT_DELETE',
    ],
  ];

  it.each(SUCCESS)(
    '%s => có audit đúng action, đúng người, đúng request',
    async (_n, as, method, path, body, action, save) => {
      const { res, rows } = await traced(method, path(), { as, body: body() });
      expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
      save?.(res.body.data);
      expect(
        rows.map((r) => r.action),
        JSON.stringify(rows),
      ).toContain(action);
      for (const row of rows) {
        expect(row.actor_user_id).toBe(h.ids[`user:${as}`]);
      }
      // Không bao giờ ghi mật khẩu / hash vào audit.
      expect(JSON.stringify(rows)).not.toMatch(/password|\$2[aby]\$/i);
    },
  );

  it('chuỗi chuyển trạng thái sổ điểm: mỗi bước đúng 1 dòng audit', async () => {
    for (const [step, as, action] of [
      ['submit', 'gv.an', 'GRADEBOOK_SUBMIT'],
      ['approve', 'bgh.lan', 'GRADEBOOK_APPROVE'],
      ['lock', 'bgh.lan', 'GRADEBOOK_LOCK'],
    ]) {
      const { res, rows } = await traced('post', `/gradebooks/${ctx.book.id}/${step}`, { as });
      expect(res.status).toBe(200);
      expect(rows.map((r) => r.action)).toEqual([action]);
      expect(rows[0].entity_id).toBe(ctx.book.id);
    }
  });

  it.each([
    ['422 validate', 'bgh.lan', 'post', '/students', { studentCode: '!', fullName: '' }],
    ['403 RBAC', 'gv.an', 'post', '/students', { studentCode: 'AUD02', fullName: 'Không Quyền' }],
    [
      '404 không có',
      'bgh.lan',
      'delete',
      '/students/00000000-0000-4000-8000-000000000000',
      undefined,
    ],
    [
      '409 trùng mã',
      'bgh.lan',
      'post',
      '/students',
      { studentCode: 'HS001', fullName: 'Trùng Mã' },
    ],
    ['409 sai trạng thái', 'bgh.lan', 'post', '/gradebooks/{book}/approve', undefined],
    ['403 xử lý cảnh báo người khác', 'bgh.lan', 'post', '/alerts/{alert}/dismiss', undefined],
  ])('thất bại (%s) => không có dòng audit nào', async (_n, as, method, rawPath, body) => {
    const path = rawPath.replace('{book}', ctx.book.id).replace('{alert}', ctx.alert.id);
    const { res, rows } = await traced(method, path, { as, body });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(rows).toEqual([]);
  });

  it('lỗi ở giữa transaction (sau khi đã ghi một phần) => audit cũng rollback', async () => {
    // Dòng 2 sai lớp => cả lần điểm danh bị hủy, kể cả audit.
    const { res, rows } = await traced('post', '/attendance', {
      as: 'bgh.lan',
      body: {
        classId: h.ids['10A1'],
        date: '2025-10-23',
        records: [
          { enrollmentId: h.ids['enrollment:HS001'], status: 'PRESENT' },
          { enrollmentId: h.ids['enrollment:HS003'], status: 'PRESENT' },
        ],
      },
    });
    expect(res.status).toBe(422);
    expect(rows).toEqual([]);
  });

  it('audit_logs là append-only: UPDATE / DELETE / TRUNCATE đều bị chặn ở DB', async () => {
    for (const sql of [
      "UPDATE audit_logs SET action = 'HACKED'",
      'DELETE FROM audit_logs',
      'TRUNCATE audit_logs',
    ]) {
      await expect(h.query(sql), sql).rejects.toThrow(/append-only/);
    }
  });

  it('chỉ ADMIN/BGH đọc được audit; GV/PH => 403', async () => {
    h.expectOk(await h.api('get', '/audit-logs', { as: 'bgh.lan' }));
    for (const as of ['gv.an', 'ph.huong']) {
      h.expectError(await h.api('get', '/audit-logs', { as }), 403);
    }
  });
});

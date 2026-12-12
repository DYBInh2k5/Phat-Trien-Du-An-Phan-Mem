import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase } from '../helpers/harness.js';

const CLOUD = 'test-cloud';
const asset = (folder, ext = 'jpg') =>
  `https://res.cloudinary.com/${CLOUD}/image/upload/v1765000000/htqllh/${folder}/0190abcd.${ext}`;

describe.skipIf(!hasDatabase)('Upload Cloudinary (đã cấu hình)', () => {
  const h = createHarness({ CLOUDINARY_URL: `cloudinary://111222333:test-secret@${CLOUD}` });

  beforeAll(async () => {
    await h.start();
    for (const u of ['admin', 'bgh.lan', 'gv.an', 'HS001', 'ph.huong']) {
      await h.login(u);
    }
  });
  afterAll(() => h.stop());

  it('cấp chữ ký theo quyền từng loại; không lộ secret; chưa đăng nhập => 401', async () => {
    const sig = h.expectOk(
      await h.api('post', '/uploads/signature', { as: 'bgh.lan', body: { kind: 'student-photo' } }),
    );
    expect(sig.uploadUrl).toBe(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`);
    expect(sig.fields.public_id).toMatch(/^htqllh\/students\/[0-9a-f-]{36}$/);
    expect(sig.fields.signature).toMatch(/^[0-9a-f]{40}$/);
    expect(JSON.stringify(sig)).not.toContain('test-secret');

    const again = h.expectOk(
      await h.api('post', '/uploads/signature', { as: 'bgh.lan', body: { kind: 'student-photo' } }),
    );
    expect(again.fields.public_id).not.toBe(sig.fields.public_id); // không ghi đè file của nhau

    h.expectOk(
      await h.api('post', '/uploads/signature', { as: 'HS001', body: { kind: 'avatar' } }),
    );
    h.expectOk(
      await h.api('post', '/uploads/signature', {
        as: 'ph.huong',
        body: { kind: 'leave-attachment' },
      }),
    );
    h.expectError(
      await h.api('post', '/uploads/signature', { as: 'gv.an', body: { kind: 'student-photo' } }),
      403,
    );
    h.expectError(
      await h.api('post', '/uploads/signature', {
        as: 'gv.an',
        body: { kind: 'leave-attachment' },
      }),
      403,
    );
    for (const body of [{}, { kind: 'exe' }, { kind: 'avatar', folder: '../x' }]) {
      h.expectError(await h.api('post', '/uploads/signature', { as: 'admin', body }), 422);
    }
    h.expectError(await h.api('post', '/uploads/signature', { body: { kind: 'avatar' } }), 401);
  });

  it('ảnh học sinh: chỉ nhận secure_url đúng thư mục; null xóa được', async () => {
    const path = `/students/${h.ids.HS002}`;
    for (const photoUrl of [
      'https://evil.example/a.jpg',
      asset('avatars'),
      `https://res.cloudinary.com/other/image/upload/htqllh/students/a.jpg`,
    ]) {
      const res = await h.api('patch', path, { as: 'bgh.lan', body: { photoUrl } });
      h.expectError(res, 422, 'VALIDATION_ERROR');
      expect(res.body.error.details[0].field).toBe('photoUrl');
    }
    const updated = h.expectOk(
      await h.api('patch', path, { as: 'bgh.lan', body: { photoUrl: asset('students') } }),
    );
    expect(updated.photoUrl).toBe(asset('students'));
    expect(
      h.expectOk(await h.api('patch', path, { as: 'bgh.lan', body: { photoUrl: null } })).photoUrl,
    ).toBeNull();
  });

  it('tạo học sinh với ảnh lạ => 422 và KHÔNG tạo bản ghi', async () => {
    const body = {
      studentCode: 'HS900',
      fullName: 'Lê Văn Mới',
      photoUrl: 'https://evil.example/x.jpg',
    };
    h.expectError(await h.api('post', '/students', { as: 'bgh.lan', body }), 422);
    expect(await h.one("SELECT 1 FROM students WHERE student_code = 'HS900'")).toBeUndefined();
    const created = h.expectOk(
      await h.api('post', '/students', {
        as: 'bgh.lan',
        body: { ...body, photoUrl: asset('students', 'webp') },
      }),
      201,
    );
    expect(created.photoUrl).toBe(asset('students', 'webp'));
  });

  it('avatar ở /users/me và tệp đính kèm đơn nghỉ cũng được kiểm', async () => {
    h.expectError(
      await h.api('patch', '/users/me', { as: 'HS001', body: { avatarUrl: asset('students') } }),
      422,
    );
    const me = h.expectOk(
      await h.api('patch', '/users/me', {
        as: 'HS001',
        body: { avatarUrl: asset('avatars', 'png') },
      }),
    );
    expect(me.avatarUrl).toBe(asset('avatars', 'png'));

    const leave = {
      studentId: h.ids.HS001,
      fromDate: '2025-11-03',
      toDate: '2025-11-03',
      reason: 'Đi khám bệnh',
    };
    h.expectError(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: { ...leave, attachmentUrl: 'https://drive.example/giay-kham.pdf' },
      }),
      422,
    );
    const created = h.expectOk(
      await h.api('post', '/leave-requests', {
        as: 'ph.huong',
        body: { ...leave, attachmentUrl: asset('leave-requests', 'pdf') },
      }),
      201,
    );
    expect(created.attachmentUrl).toBe(asset('leave-requests', 'pdf'));
  });
});

describe.skipIf(!hasDatabase)('Upload Cloudinary (chưa cấu hình)', () => {
  const h = createHarness();

  beforeAll(async () => {
    await h.start();
    await h.login('bgh.lan');
  });
  afterAll(() => h.stop());

  it('lấy chữ ký => 503 SERVICE_UNAVAILABLE; URL https bất kỳ vẫn nhận như cũ', async () => {
    h.expectError(
      await h.api('post', '/uploads/signature', { as: 'bgh.lan', body: { kind: 'avatar' } }),
      503,
      'SERVICE_UNAVAILABLE',
    );
    h.expectOk(
      await h.api('patch', `/students/${h.ids.HS002}`, {
        as: 'bgh.lan',
        body: { photoUrl: 'https://cdn.example/a.jpg' },
      }),
    );
  });
});

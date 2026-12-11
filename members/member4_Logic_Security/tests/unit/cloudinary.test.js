import { describe, expect, it } from 'vitest';
import {
  createMediaService,
  parseCloudinaryUrl,
  signParams,
  UPLOAD_KINDS,
} from '../../src/common/media/cloudinary.js';
import { loadConfig } from '../../src/config/env.js';

const CLOUD = { cloudName: 'demo-school', apiKey: '1234567890', apiSecret: 'abcd' };
const NOW = 1_765_000_000_000;
const media = createMediaService({
  cloudinary: CLOUD,
  folder: 'htqllh',
  now: () => NOW,
  newId: () => 'fixed-id',
});
const actor = (...roles) => ({ id: 'u', roles });

describe('Cloudinary: chữ ký + cấu hình', () => {
  it('khớp ví dụ chính thức trong tài liệu Cloudinary', () => {
    expect(
      signParams(
        {
          eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
          public_id: 'sample_image',
          timestamp: 1315060510,
        },
        'abcd',
      ),
    ).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('bỏ tham số rỗng, mảng nối bằng dấu phẩy, không phụ thuộc thứ tự khai báo', () => {
    const a = signParams({ timestamp: 1, allowed_formats: ['jpg', 'png'], x: '' }, 's');
    const b = signParams({ allowed_formats: 'jpg,png', timestamp: 1, y: undefined }, 's');
    expect(a).toBe(b);
  });

  it('parse CLOUDINARY_URL; env sai dạng => dừng khởi động', () => {
    expect(parseCloudinaryUrl('cloudinary://key:se:cret@my-cloud')).toEqual({
      apiKey: 'key',
      apiSecret: 'se:cret',
      cloudName: 'my-cloud',
    });
    for (const bad of ['', 'https://x', 'cloudinary://key@cloud', 'cloudinary://k:s@']) {
      expect(parseCloudinaryUrl(bad)).toBeNull();
    }
    const base = {
      DATABASE_URL: 'postgres://x',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
    };
    expect(loadConfig(base).cloudinary).toBeNull();
    expect(() => loadConfig({ ...base, CLOUDINARY_URL: 'cloudinary://broken' })).toThrow(
      /CLOUDINARY_URL/,
    );
    expect(() => loadConfig({ ...base, CLOUDINARY_FOLDER: '../etc' })).toThrow(/CLOUDINARY_FOLDER/);
  });
});

describe('Cloudinary: cấp chữ ký upload', () => {
  it('trả đủ field đã ký; public_id nằm đúng thư mục theo loại', () => {
    const sig = media.createUploadSignature(actor('BGH'), 'student-photo');
    expect(sig.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-school/image/upload');
    expect(sig.fields).toMatchObject({
      api_key: '1234567890',
      public_id: 'htqllh/students/fixed-id',
      timestamp: NOW / 1000,
      allowed_formats: 'jpg,jpeg,png,webp',
      transformation: 'c_limit,w_1024,h_1024',
    });
    const { api_key: _k, signature, ...signed } = sig.fields;
    expect(signature).toBe(signParams(signed, 'abcd'));
    expect(sig.expiresAt).toBe(new Date(NOW + 3_600_000).toISOString());
    expect(JSON.stringify(sig)).not.toContain('abcd'); // không bao giờ lộ secret
  });

  it('tệp đính kèm cho phép pdf và không resize', () => {
    const sig = media.createUploadSignature(actor('PH'), 'leave-attachment');
    expect(sig.fields.allowed_formats).toContain('pdf');
    expect(sig.fields).not.toHaveProperty('transformation');
  });

  it('quyền theo loại: avatar ai cũng được; ảnh HS chỉ ADMIN/BGH; đính kèm chỉ HS/PH', () => {
    for (const roles of [['HS'], ['PH'], ['GV'], ['ADMIN']]) {
      expect(() => media.createUploadSignature(actor(...roles), 'avatar')).not.toThrow();
    }
    for (const roles of [['GV'], ['HS'], ['PH']]) {
      expect(() => media.createUploadSignature(actor(...roles), 'student-photo')).toThrow(
        expect.objectContaining({ status: 403 }),
      );
    }
    expect(() => media.createUploadSignature(actor('GV'), 'leave-attachment')).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });

  it('chưa cấu hình => 503; kiểm URL bỏ qua (giữ hành vi cũ)', () => {
    const off = createMediaService({ cloudinary: null, folder: 'htqllh' });
    expect(off.enabled).toBe(false);
    expect(() => off.createUploadSignature(actor('ADMIN'), 'avatar')).toThrow(
      expect.objectContaining({ status: 503, code: 'SERVICE_UNAVAILABLE' }),
    );
    expect(() =>
      off.assertOwnedUrl('avatar', 'https://anywhere.example/a.png', 'avatarUrl'),
    ).not.toThrow();
  });
});

describe('Cloudinary: chỉ nhận URL của chính mình', () => {
  const base = 'https://res.cloudinary.com/demo-school/image/upload';
  const ok = [
    ['student-photo', `${base}/v1765000000/htqllh/students/0190abcd-ef01.jpg`],
    ['student-photo', `${base}/htqllh/students/abc_DEF-1.webp`],
    ['avatar', `${base}/v1/htqllh/avatars/x.png`],
    ['leave-attachment', `${base}/v2/htqllh/leave-requests/doc.pdf`],
  ];
  const bad = [
    ['student-photo', 'https://evil.example/htqllh/students/a.jpg', 'host khác'],
    [
      'student-photo',
      'https://res.cloudinary.com/other-cloud/image/upload/htqllh/students/a.jpg',
      'cloud khác',
    ],
    ['student-photo', `${base}/htqllh/avatars/a.jpg`, 'sai thư mục loại'],
    ['avatar', `${base}/htqllh/avatars/a.pdf`, 'pdf không được làm avatar'],
    ['student-photo', `${base}/htqllh/students/../avatars/a.jpg`, 'path traversal'],
    ['student-photo', `${base}/w_100/htqllh/students/a.jpg`, 'transformation lạ'],
    ['student-photo', `${base}/htqllh/students/a.jpg?x=1`, 'query string'],
    [
      'student-photo',
      `http://res.cloudinary.com/demo-school/image/upload/htqllh/students/a.jpg`,
      'http',
    ],
  ];

  it.each(ok)('%s nhận %s', (kind, url) => {
    expect(() => media.assertOwnedUrl(kind, url, 'f')).not.toThrow();
  });

  it.each(bad)('%s từ chối %s (%s)', (kind, url) => {
    expect(() => media.assertOwnedUrl(kind, url, 'photoUrl')).toThrow(
      expect.objectContaining({ status: 422, code: 'VALIDATION_ERROR' }),
    );
  });

  it('null/undefined (xóa ảnh / không đổi) luôn được', () => {
    expect(() => media.assertOwnedUrl('avatar', null, 'avatarUrl')).not.toThrow();
    expect(() => media.assertOwnedUrl('avatar', undefined, 'avatarUrl')).not.toThrow();
  });

  it('mọi loại upload đều có thư mục riêng', () => {
    const folders = Object.values(UPLOAD_KINDS).map((k) => k.folder);
    expect(new Set(folders).size).toBe(folders.length);
  });
});

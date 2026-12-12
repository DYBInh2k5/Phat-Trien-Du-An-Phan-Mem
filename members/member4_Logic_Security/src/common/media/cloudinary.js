import { createHash, randomUUID } from 'node:crypto';
import { hasPermission } from '../auth/permissions.js';
import { Errors } from '../errors/app-error.js';

/**
 * Upload thẳng từ client lên Cloudinary bằng chữ ký do API cấp (file KHÔNG đi qua server):
 *   1) POST /uploads/signature { kind }  -> API kiểm quyền, trả tham số đã ký (hạn 1 giờ, theo Cloudinary)
 *   2) client POST multipart tới uploadUrl với file + đúng các tham số đó
 *   3) client gửi secure_url Cloudinary trả về vào API nghiệp vụ (photoUrl / avatarUrl / attachmentUrl);
 *      API chỉ nhận URL thuộc đúng cloud + đúng thư mục của loại file đó.
 * Không dùng SDK: chữ ký Cloudinary là SHA-1 của tham số (sắp xếp a→z) + api_secret.
 */

/** Loại upload: thư mục, định dạng cho phép, resize khi upload, quyền cần có (null = mọi người đã đăng nhập). */
export const UPLOAD_KINDS = Object.freeze({
  'student-photo': {
    folder: 'students',
    formats: ['jpg', 'jpeg', 'png', 'webp'],
    transformation: 'c_limit,w_1024,h_1024',
    permission: 'student:write',
  },
  avatar: {
    folder: 'avatars',
    formats: ['jpg', 'jpeg', 'png', 'webp'],
    transformation: 'c_limit,w_512,h_512',
    permission: null,
  },
  'leave-attachment': {
    folder: 'leave-requests',
    formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
    transformation: null,
    permission: 'leave:create',
  },
});

/** cloudinary://<api_key>:<api_secret>@<cloud_name> (biến CLOUDINARY_URL chuẩn của Cloudinary). */
export function parseCloudinaryUrl(value) {
  const match = /^cloudinary:\/\/([^:/@\s]+):([^@\s]+)@([A-Za-z0-9_-]+)$/.exec(value ?? '');
  return match ? { apiKey: match[1], apiSecret: match[2], cloudName: match[3] } : null;
}

/** Chữ ký upload của Cloudinary: bỏ file/cloud_name/resource_type/api_key, sắp xếp, nối &, + secret, SHA-1. */
export function signParams(params, apiSecret) {
  const toSign = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== '')
    .sort()
    .map((key) => `${key}=${Array.isArray(params[key]) ? params[key].join(',') : params[key]}`)
    .join('&');
  return createHash('sha1').update(`${toSign}${apiSecret}`).digest('hex');
}

/** Dùng khi không truyền media service (unit test, module không cần upload). */
export const NO_MEDIA = Object.freeze({ enabled: false, assertOwnedUrl() {} });

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * @param {{ cloudinary: { cloudName: string, apiKey: string, apiSecret: string } | null, folder: string,
 *           now?: () => number, newId?: () => string }} options
 */
export function createMediaService({ cloudinary, folder, now = Date.now, newId = randomUUID }) {
  const prefix = (kind) => `${folder}/${UPLOAD_KINDS[kind].folder}`;
  const patterns = Object.fromEntries(
    Object.entries(UPLOAD_KINDS).map(([kind, def]) => [
      kind,
      cloudinary &&
        new RegExp(
          `^https://res\\.cloudinary\\.com/${escapeRegex(cloudinary.cloudName)}/image/upload/` +
            `(?:v\\d+/)?${escapeRegex(prefix(kind))}/[A-Za-z0-9_-]+\\.(?:${def.formats.join('|')})$`,
        ),
    ]),
  );

  return {
    enabled: Boolean(cloudinary),

    createUploadSignature(actor, kind) {
      if (!cloudinary) {
        throw Errors.serviceUnavailable('Chưa cấu hình upload (thiếu CLOUDINARY_URL)');
      }
      const def = UPLOAD_KINDS[kind];
      if (def.permission && !hasPermission(actor.roles, def.permission)) {
        throw Errors.forbidden();
      }
      const params = {
        allowed_formats: def.formats.join(','),
        public_id: `${prefix(kind)}/${newId()}`,
        timestamp: Math.floor(now() / 1000),
        transformation: def.transformation ?? undefined,
      };
      const fields = Object.fromEntries(
        Object.entries(params).filter(([, value]) => value !== undefined),
      );
      return {
        uploadUrl: `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/image/upload`,
        // Gửi NGUYÊN các field này (multipart/form-data) kèm "file"
        fields: {
          ...fields,
          api_key: cloudinary.apiKey,
          signature: signParams(fields, cloudinary.apiSecret),
        },
        allowedFormats: def.formats,
        expiresAt: new Date((fields.timestamp + 3600) * 1000).toISOString(),
      };
    },

    /**
     * Khi đã bật Cloudinary: URL ảnh/tệp phải là secure_url của chính cloud này, đúng thư mục loại file
     * (chặn gắn link ngoài, link của loại khác). null/undefined = không đổi/xóa => bỏ qua.
     */
    assertOwnedUrl(kind, url, field) {
      if (!cloudinary || url === null || url === undefined || patterns[kind].test(url)) {
        return;
      }
      throw Errors.validation([
        {
          in: 'body',
          field,
          message: `URL phải là file đã upload qua POST /uploads/signature (kind=${kind})`,
        },
      ]);
    },
  };
}

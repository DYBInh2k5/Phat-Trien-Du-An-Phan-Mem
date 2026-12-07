import { z } from 'zod';
import { UPLOAD_KINDS } from '../../common/media/cloudinary.js';

const KINDS = /** @type {[string, ...string[]]} */ (Object.keys(UPLOAD_KINDS));

/** @returns {{ prefix: string, tag: string, routes: import('../../common/http/route.js').RouteDef[] }} */
export function uploadsModule({ mediaService }) {
  return {
    prefix: '/uploads',
    tag: 'Uploads',
    routes: [
      {
        method: 'post',
        path: '/signature',
        rateLimit: { limit: 30, windowMs: 60_000 },
        summary: 'Lấy chữ ký để upload ảnh/tệp thẳng lên Cloudinary',
        description: [
          'File **không** đi qua API. Cách dùng:',
          '1. Gọi endpoint này với `kind` → nhận `uploadUrl` + `fields` (hạn dùng tới `expiresAt`).',
          '2. `POST uploadUrl` dạng `multipart/form-data`: gửi nguyên mọi trường trong `fields` + `file`.',
          '3. Lấy `secure_url` Cloudinary trả về, gửi vào API nghiệp vụ.',
          '',
          '| kind | Ai được lấy | Định dạng | Dùng cho |',
          '|---|---|---|---|',
          '| `student-photo` | ADMIN, BGH | jpg, png, webp (resize ≤ 1024px) | `photoUrl` của học sinh |',
          '| `avatar` | mọi người đã đăng nhập | jpg, png, webp (resize ≤ 512px) | `avatarUrl` ở `PATCH /users/me` |',
          '| `leave-attachment` | HS, PH | jpg, png, webp, pdf | `attachmentUrl` của đơn xin nghỉ |',
          '',
          'Khi server đã bật Cloudinary, các trường URL trên chỉ nhận đúng `secure_url` của loại tương ứng (khác → 422).',
          'Server chưa cấu hình `CLOUDINARY_URL` → 503.',
          '',
          '**Role:** ADMIN, BGH, GV, HS, PH — quyền chi tiết theo `kind` ở bảng trên (sai → 403).',
        ].join('\n'),
        errors: [503],
        schemas: { body: z.strictObject({ kind: z.enum(KINDS) }) },
        handler: (req) => mediaService.createUploadSignature(req.user, req.valid.body.kind),
      },
    ],
  };
}

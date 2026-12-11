import { z } from 'zod';
import { ALL_ROLES } from '../../common/auth/permissions.js';
import { uuidSchema } from '../../common/http/schemas.js';

export const loginBody = z.strictObject({
  username: z.string().trim().min(1).max(50),
  // Login không áp luật độ mạnh mật khẩu (chỉ giới hạn độ dài để chống DoS bcrypt)
  password: z.string().min(1).max(128),
});

export const refreshBody = z.strictObject({ refreshToken: z.string().min(20).max(2048) });

export const switchRoleBody = z.union([
  z.strictObject({ targetRole: z.enum(ALL_ROLES) }),
  z.strictObject({ targetUserId: uuidSchema }),
]);

/** Google ID token (credential từ Google Identity Services). */
const googleIdToken = z.string().trim().min(20).max(4096);
export const googleLoginBody = z.strictObject({ idToken: googleIdToken });
export const googleLinkBody = z.strictObject({
  idToken: googleIdToken,
  password: z.string().min(1).max(128),
});

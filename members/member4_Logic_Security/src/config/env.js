import { z } from 'zod';
import { parseCloudinaryUrl } from '../common/media/cloudinary.js';

const booleanString = (defaultValue) =>
  z
    .enum(['true', 'false'])
    .default(defaultValue)
    .transform((value) => value === 'true');

/** Chuỗi rỗng / toàn khoảng trắng = không đặt (để "PUSHER_KEY=" trong .env nghĩa là tắt). */
const blankAsUnset = (schema) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : (v?.trim?.() ?? v)),
    schema.optional(),
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // Neon: dùng connection string POOLED (host có "-pooler") cho API.
  DATABASE_URL: z.string().min(1, 'DATABASE_URL là bắt buộc'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET phải >= 32 ký tự'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET phải >= 32 ký tự'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(604800),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
  DEMO_MODE: booleanString('false'),
  RATE_LIMIT_ENABLED: booleanString('true'),
  SWAGGER_ENABLED: booleanString('true'),
  // Upload ảnh/tệp: cloudinary://<api_key>:<api_secret>@<cloud_name> (Cloudinary Console > API Keys). Trống = tắt.
  CLOUDINARY_URL: z
    .string()
    .trim()
    .default('')
    .refine(
      (v) => v === '' || parseCloudinaryUrl(v),
      'CLOUDINARY_URL dạng cloudinary://key:secret@cloud',
    ),
  CLOUDINARY_FOLDER: z
    .string()
    .regex(/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/, 'CLOUDINARY_FOLDER chỉ gồm a-z 0-9 _ - /')
    .default('htqllh'),
  // Pusher Channels (thông báo realtime). Để trống cả 4 = tắt realtime (thông báo vẫn lưu, xem qua API);
  // điền thiếu 1 biến => dừng khởi động.
  PUSHER_APP_ID: blankAsUnset(z.string().regex(/^\d+$/, 'PUSHER_APP_ID là số')),
  PUSHER_KEY: blankAsUnset(z.string()),
  PUSHER_SECRET: blankAsUnset(z.string()),
  PUSHER_CLUSTER: blankAsUnset(
    z.string().regex(/^[a-z0-9-]+$/, 'PUSHER_CLUSTER dạng ap1, eu, us2...'),
  ),
  // Upstash Redis (REST): bộ đếm rate limit dùng chung giữa các instance, không mất khi restart.
  // Để trống cả 2 = đếm trong RAM như cũ; điền thiếu 1 biến => dừng khởi động.
  UPSTASH_REDIS_REST_URL: blankAsUnset(
    z.url({ protocol: /^https$/, error: 'UPSTASH_REDIS_REST_URL dạng https://<tên>.upstash.io' }),
  ),
  UPSTASH_REDIS_REST_TOKEN: blankAsUnset(z.string()),
  // Đăng nhập bằng Google: OAuth Client ID loại "Web application" (Google Cloud Console). Trống = tắt.
  GOOGLE_CLIENT_ID: blankAsUnset(
    z
      .string()
      .regex(
        /[.]apps[.]googleusercontent[.]com$/,
        'GOOGLE_CLIENT_ID dạng <số>-<mã>.apps.googleusercontent.com',
      ),
  ),
  // Chỉ nhận tài khoản Google Workspace của trường (vd truong.edu.vn). Trống = mọi tài khoản Google.
  GOOGLE_ALLOWED_DOMAIN: blankAsUnset(
    z
      .string()
      .toLowerCase()
      .regex(/^[a-z0-9-]+([.][a-z0-9-]+)+$/, 'GOOGLE_ALLOWED_DOMAIN dạng truong.edu.vn'),
  ),
  // Google chưa liên kết => tự tạo tài khoản HS (chưa gắn học sinh). false => bắt liên kết từ tài khoản có sẵn.
  GOOGLE_AUTO_SIGNUP: booleanString('true'),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
});

/**
 * Đọc và kiểm tra biến môi trường. Thiếu/sai là dừng ngay (fail fast).
 * @param {Record<string, string | undefined>} source
 */
export function loadConfig(source = process.env) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Cấu hình môi trường không hợp lệ:\n${lines.join('\n')}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production' && env.DEMO_MODE) {
    throw new Error('DEMO_MODE không được bật ở production');
  }
  const pusherVars = ['PUSHER_APP_ID', 'PUSHER_KEY', 'PUSHER_SECRET', 'PUSHER_CLUSTER'];
  const pusherSet = pusherVars.filter((name) => env[name]);
  if (pusherSet.length > 0 && pusherSet.length < pusherVars.length) {
    throw new Error(`Thiếu biến Pusher: ${pusherVars.filter((n) => !env[n]).join(', ')}`);
  }
  if (Boolean(env.UPSTASH_REDIS_REST_URL) !== Boolean(env.UPSTASH_REDIS_REST_TOKEN)) {
    throw new Error(
      `Thiếu biến Upstash: ${env.UPSTASH_REDIS_REST_URL ? 'UPSTASH_REDIS_REST_TOKEN' : 'UPSTASH_REDIS_REST_URL'}`,
    );
  }
  if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    throw new Error('JWT_ACCESS_SECRET và JWT_REFRESH_SECRET phải khác nhau');
  }
  return Object.freeze({
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    databasePoolMax: env.DATABASE_POOL_MAX,
    jwt: Object.freeze({
      accessSecret: env.JWT_ACCESS_SECRET,
      refreshSecret: env.JWT_REFRESH_SECRET,
      accessTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
      refreshTtlSeconds: env.REFRESH_TOKEN_TTL_SECONDS,
    }),
    bcryptRounds: env.BCRYPT_ROUNDS,
    demoMode: env.DEMO_MODE,
    rateLimitEnabled: env.RATE_LIMIT_ENABLED,
    swaggerEnabled: env.SWAGGER_ENABLED,
    corsOrigins: env.CORS_ORIGINS,
    cloudinary: parseCloudinaryUrl(env.CLOUDINARY_URL),
    cloudinaryFolder: env.CLOUDINARY_FOLDER,
    pusher:
      env.PUSHER_APP_ID && env.PUSHER_KEY && env.PUSHER_SECRET && env.PUSHER_CLUSTER
        ? Object.freeze({
            appId: env.PUSHER_APP_ID,
            key: env.PUSHER_KEY,
            secret: env.PUSHER_SECRET,
            cluster: env.PUSHER_CLUSTER,
          })
        : null,
    google: env.GOOGLE_CLIENT_ID
      ? Object.freeze({
          clientId: env.GOOGLE_CLIENT_ID,
          allowedDomain: env.GOOGLE_ALLOWED_DOMAIN ?? null,
          autoSignup: env.GOOGLE_AUTO_SIGNUP,
        })
      : null,
    redis: env.UPSTASH_REDIS_REST_URL
      ? Object.freeze({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })
      : null,
  });
}

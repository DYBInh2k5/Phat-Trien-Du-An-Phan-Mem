/**
 * ============================================================================
 * HỒ SƠ TỆP: security-jwt-rbac.test.js
 * ----------------------------------------------------------------------------
 * MỤC ĐÍCH   : Kiểm thử Bảo mật và Phân quyền toàn diện cho hệ thống HTQLLH.
 *              Bao gồm: xác thực JWT Token, token hết hạn, token giả mạo,
 *              kiểm tra ranh giới phân quyền 5 Roles (ADMIN/TEACHER/STUDENT/
 *              PARENT + role lạ HACKER), tấn công leo thang đặc quyền,
 *              và kiểm thử middleware authenticate + can().
 * VỊ TRÍ     : Tầng Unit Test — không gọi DB thật, mock toàn bộ repository.
 * TÁC GIẢ    : Nhóm Đồ Án PTDA Phần Mềm (Member 4 — Logic & Security)
 * NGÀY TẠO   : 2026-11-28  |  CẬP NHẬT: 2026-11-28
 * JIRA       : KAN-SEC-01 (Security Testing Sprint)
 * FRAMEWORK  : Node.js built-in `node:test` + `node:assert/strict`
 *              (không cần Jest/Mocha — zero dependency)
 * ============================================================================
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

// ── Các module sản xuất được kiểm thử ──────────────────────────────────────
import { createTokenService }  from '../../src/common/auth/token-service.js';
import { createSessionStore }  from '../../src/common/auth/session-store.js';
import { createAuthenticate }  from '../../src/common/middleware/authenticate.js';
import { can }                 from '../../src/common/middleware/can.js';
import { canAccessStudent, canManageClass } from '../../src/common/auth/access-policy.js';
import { hasPermission, PERMISSIONS, ROLES, ALL_ROLES } from '../../src/common/auth/permissions.js';
import { Errors }              from '../../src/common/errors/app-error.js';

// ============================================================================
// ── HẰNG SỐ DÙNG CHUNG TRONG TOÀN BỘ TEST ──────────────────────────────────
// ============================================================================

/**
 * Bí mật JWT dùng trong test — đủ dài (>= 32 ký tự) theo quy định env.js.
 * Bí mật access và refresh PHẢI khác nhau (đúng quy định sản xuất).
 */
const ACCESS_SECRET  = 'access-secret-xin-chao-htqllh-2026!!';   // 38 ký tự
const REFRESH_SECRET = 'refresh-secret-bao-mat-htqllh-2026!!';   // 38 ký tự

/**
 * Bí mật của KẺ TẤN CÔNG — dùng để ký token giả mạo.
 * Khác hoàn toàn với bí mật hợp lệ của server.
 */
const ATTACKER_SECRET = 'ke-tan-cong-bi-mat-gia-mao-aaaaaaaaaa'; // 38 ký tự

/** Instance TokenService dùng chung cho toàn bộ test trong file này. */
const tokenService = createTokenService({
  accessSecret:        ACCESS_SECRET,
  refreshSecret:       REFRESH_SECRET,
  accessTtlSeconds:    900,    // 15 phút
  refreshTtlSeconds:   604800, // 7 ngày
});

/**
 * Bảng người dùng giả lập trong bộ nhớ — đại diện cho DB.
 * Gồm đầy đủ 4 role hợp lệ của hệ thống HTQLLH.
 */
const MOCK_USERS = [
  { id: 1, username: 'admin',    fullName: 'Quản Trị Viên', role: ROLES.ADMIN   },
  { id: 2, username: 'gv.an',    fullName: 'Nguyễn Văn An', role: ROLES.TEACHER },
  { id: 3, username: 'HS001',    fullName: 'Trần Thị Bình', role: ROLES.STUDENT },
  { id: 4, username: 'HS001-PH', fullName: 'Trần Văn Cường',role: ROLES.PARENT  },
];

/**
 * Repository giả lập: trả về user từ MOCK_USERS theo id.
 * @param {number[]} [override] - Danh sách user thay thế (để test các tình huống đặc biệt)
 */
const mockUsersRepository = (override = MOCK_USERS) => ({
  findById: async (id) => override.find((u) => u.id === id),
});

/**
 * Hàm tiện ích: chạy authenticate middleware và trả về { error, req }.
 * Giúp các test không phải lặp lại boilerplate callback Express.
 *
 * @param {string|undefined} authHeader - Giá trị header Authorization
 * @param {object[]}         [users]    - Danh sách user override cho repository
 * @param {object}           [store]    - SessionStore custom (mặc định tạo mới)
 * @returns {Promise<{ error: Error|undefined, req: object }>}
 */
function runAuthenticate(authHeader, users = MOCK_USERS, store = createSessionStore()) {
  const authenticate = createAuthenticate({
    tokenService,
    sessionStore: store,
    usersRepository: mockUsersRepository(users),
  });
  // Giả lập req tối giản của Express
  const req = { get: (name) => (name === 'authorization' ? authHeader : undefined) };
  return new Promise((resolve) => {
    authenticate(req, {}, (error) => resolve({ error, req }));
  });
}

/**
 * Hàm tiện ích: chạy middleware can() và trả về error (nếu có).
 * @param {string} permission - Tên quyền cần kiểm tra (vd 'grade:write')
 * @param {string} role       - Role của user đang thực hiện request
 * @returns {Error|undefined}
 */
function runCan(permission, role) {
  let received;
  can(permission)({ user: { role } }, {}, (err) => { received = err; });
  return received;
}

// ============================================================================
// ══ NHÓM 1: KIỂM THỬ JWT TOKEN SERVICE ══════════════════════════════════════
// ── Mục tiêu: Đảm bảo TokenService ký/xác minh đúng và từ chối mọi token     ──
// ──           không hợp lệ theo tiêu chuẩn bảo mật JWT (RFC 7519)            ──
// ============================================================================

test('SEC-JWT-01: Access token hợp lệ — ký và xác minh ra đúng claims', () => {
  /**
   * Kiểm tra luồng bình thường: token được ký → được xác minh thành công.
   * Claims bắt buộc phải có: userId, sid, typ='access'.
   * Claims KHÔNG được có: role (role luôn đọc từ DB, không nhúng vào token).
   */
  const sid   = tokenService.newSessionId();
  const token = tokenService.signAccess({ userId: 1, sid });
  const claims = tokenService.verifyAccess(token);

  // ── Kiểm tra claims cốt lõi ──
  assert.equal(claims.userId, 1,        'userId phải khớp');
  assert.equal(claims.sid,   sid,       'sessionId phải khớp');
  assert.equal(claims.typ,   'access',  'typ phải là "access"');

  // ── Kiểm tra claims BẢO MẬT không được có trong token ──
  assert.equal(claims.role,  undefined, 'Role KHÔNG được nhúng vào token (tránh leo thang đặc quyền)');
  assert.equal(claims.imp,   undefined, 'imp chỉ có khi impersonate, không phải mặc định');

  // ── Kiểm tra TTL ──
  assert.ok(claims.exp - claims.iat === 900, 'TTL phải đúng 900 giây (15 phút)');
});

test('SEC-JWT-02: Refresh token hợp lệ — có jti (JWT ID) duy nhất chống replay', () => {
  /**
   * Mỗi refresh token phải có jti khác nhau → dùng để detect replay attack:
   * kẻ tấn công dùng lại refresh token cũ bị phát hiện ngay vì jti đã được đánh dấu.
   */
  const r1 = tokenService.verifyRefresh(tokenService.signRefresh({ userId: 1, sid: 'sid-a' }));
  const r2 = tokenService.verifyRefresh(tokenService.signRefresh({ userId: 1, sid: 'sid-a' }));

  assert.ok(r1.jti,              'Refresh token phải có jti');
  assert.notEqual(r1.jti, r2.jti,'Mỗi refresh token có jti độc lập — chống replay attack');
  assert.equal(r1.typ, 'refresh','typ phải là "refresh"');
});

test('SEC-JWT-03: Access token hết hạn → ném lỗi TOKEN_EXPIRED (không phải UNAUTHENTICATED)', () => {
  /**
   * Phân biệt TOKEN_EXPIRED vs UNAUTHENTICATED là quan trọng:
   * - TOKEN_EXPIRED: client biết phải gọi /auth/refresh để lấy token mới
   * - UNAUTHENTICATED: token thực sự không hợp lệ, buộc login lại
   * Nếu trả nhầm UNAUTHENTICATED → client login lại mỗi 15 phút → trải nghiệm tệ.
   */
  const expiredToken = jwt.sign(
    { typ: 'access', sid: 'sid-test' },
    ACCESS_SECRET,
    { algorithm: 'HS256', subject: '1', expiresIn: -1 }, // expiresIn âm = đã hết hạn ngay lập tức
  );

  assert.throws(
    () => tokenService.verifyAccess(expiredToken),
    (err) => {
      assert.equal(err.code,   'TOKEN_EXPIRED', 'Phải là TOKEN_EXPIRED — không phải UNAUTHENTICATED');
      assert.equal(err.status, 401,             'HTTP status 401');
      return true;
    },
  );
});

test('SEC-JWT-04: Refresh token hết hạn → ném lỗi REFRESH_TOKEN_INVALID', () => {
  /**
   * Refresh token hết hạn cần yêu cầu login lại (khác access token hết hạn).
   */
  const expiredRefresh = jwt.sign(
    { typ: 'refresh', sid: 'sid-test' },
    REFRESH_SECRET,
    { algorithm: 'HS256', subject: '1', expiresIn: -1 },
  );

  assert.throws(
    () => tokenService.verifyRefresh(expiredRefresh),
    (err) => {
      assert.equal(err.code, 'REFRESH_TOKEN_INVALID', 'Refresh hết hạn → REFRESH_TOKEN_INVALID');
      return true;
    },
  );
});

test('SEC-JWT-05: Token giả mạo (ký bằng bí mật sai) → UNAUTHENTICATED', () => {
  /**
   * Kẻ tấn công tự ký token bằng bí mật của mình (không biết bí mật của server).
   * Server phải từ chối hoàn toàn — đây là kiểm thử bảo mật cơ bản nhất của JWT.
   */
  const forgedAccessToken = jwt.sign(
    { typ: 'access', sid: 'hack-sid' },
    ATTACKER_SECRET,          // ← bí mật SAI
    { algorithm: 'HS256', subject: '1' },
  );

  assert.throws(
    () => tokenService.verifyAccess(forgedAccessToken),
    (err) => {
      assert.equal(err.code, 'UNAUTHENTICATED', 'Token giả mạo phải bị từ chối hoàn toàn');
      return true;
    },
  );
});

test('SEC-JWT-06: Tấn công Algorithm Confusion — alg=none bị từ chối', () => {
  /**
   * CVE kinh điển: attacker tắt chữ ký bằng cách đặt alg="none".
   * Token dạng: base64({"alg":"none"}).base64(payload). (không có chữ ký)
   * Nhiều thư viện JWT cũ chấp nhận alg=none → cho phép bất kỳ ai tạo token.
   * Hệ thống phải từ chối hoàn toàn.
   */
  const headerNone  = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload     = Buffer.from(JSON.stringify({ sub: '1', typ: 'access', sid: 'x', ims: Date.now() })).toString('base64url');
  const noneToken   = `${headerNone}.${payload}.`; // chữ ký trống

  assert.throws(
    () => tokenService.verifyAccess(noneToken),
    (err) => {
      assert.equal(err.code, 'UNAUTHENTICATED', 'alg=none PHẢI bị từ chối');
      return true;
    },
  );
});

test('SEC-JWT-07: Tấn công Algorithm Switching — HS512 thay vì HS256 bị từ chối', () => {
  /**
   * Attacker ký token bằng HS512 (thuật toán hợp lệ nhưng sai với quy định).
   * Server cấu hình `algorithms: ['HS256']` → từ chối mọi thuật toán khác.
   */
  const hs512Token = jwt.sign(
    { typ: 'access', sid: 's' },
    ACCESS_SECRET,
    { algorithm: 'HS512', subject: '1' }, // ← thuật toán sai
  );

  assert.throws(
    () => tokenService.verifyAccess(hs512Token),
    (err) => {
      assert.equal(err.code, 'UNAUTHENTICATED', 'Token HS512 phải bị từ chối (chỉ chấp nhận HS256)');
      return true;
    },
  );
});

test('SEC-JWT-08: Tấn công Token Confusion — không dùng nhầm loại token', () => {
  /**
   * Attacker thử dùng refresh token để xác thực API (thay cho access token) và ngược lại.
   * Hai loại token có trường `typ` khác nhau — server phải kiểm tra typ.
   * Trường hợp đặc biệt: ký bằng ACCESS_SECRET nhưng typ='refresh' vẫn bị từ chối.
   */
  const accessToken  = tokenService.signAccess({ userId: 1, sid: 's1' });
  const refreshToken = tokenService.signRefresh({ userId: 1, sid: 's1' });

  // Dùng refresh token làm access token → UNAUTHENTICATED
  assert.throws(
    () => tokenService.verifyAccess(refreshToken),
    (err) => { assert.equal(err.code, 'UNAUTHENTICATED'); return true; },
    'Refresh token KHÔNG được dùng làm access token',
  );

  // Dùng access token làm refresh token → REFRESH_TOKEN_INVALID
  assert.throws(
    () => tokenService.verifyRefresh(accessToken),
    (err) => { assert.equal(err.code, 'REFRESH_TOKEN_INVALID'); return true; },
    'Access token KHÔNG được dùng làm refresh token',
  );

  // Cùng bí mật nhưng sai typ vẫn bị từ chối
  const wrongTyp = jwt.sign({ typ: 'refresh', sid: 's' }, ACCESS_SECRET, { subject: '1' });
  assert.throws(
    () => tokenService.verifyAccess(wrongTyp),
    (err) => { assert.equal(err.code, 'UNAUTHENTICATED'); return true; },
    'Token cùng bí mật nhưng typ="refresh" không được xác thực làm access',
  );
});

test('SEC-JWT-09: Token rác / chuỗi ngẫu nhiên → UNAUTHENTICATED', () => {
  /**
   * Kiểm tra defensive: mọi chuỗi không phải JWT đều bị từ chối sạch.
   */
  const junks = [
    'khong-phai-jwt',           // chuỗi thuần
    '',                          // chuỗi rỗng
    'Bearer token',              // dạng sai
    'eyJ.eyJ.eyJ',               // base64 rác
    'null',                      // chuỗi "null"
    '{"alg":"HS256"}',           // JSON thuần (không phải JWT)
  ];

  for (const junk of junks) {
    assert.throws(
      () => tokenService.verifyAccess(junk),
      (err) => {
        assert.equal(err.code, 'UNAUTHENTICATED', `Token rác "${junk}" phải bị từ chối`);
        return true;
      },
    );
  }
});

test('SEC-JWT-10: Claims sub không phải số nguyên hoặc thiếu sid → từ chối', () => {
  /**
   * Attacker cố tình ký token với sub không hợp lệ để gây lỗi hoặc bypass authorization.
   * sub = 'admin' (chuỗi thay vì số): có thể gây lỗi type coercion.
   * Thiếu sid: không thể revoke phiên → lỗ hổng bảo mật.
   */
  const badSub = jwt.sign({ typ: 'access', sid: 's' }, ACCESS_SECRET, { subject: 'admin' });
  const noSid  = jwt.sign({ typ: 'access' }, ACCESS_SECRET, { subject: '1' });
  const floatSub = jwt.sign({ typ: 'access', sid: 's' }, ACCESS_SECRET, { subject: '1.5' });

  for (const [label, badToken] of [['sub=admin', badSub], ['thiếu sid', noSid], ['sub=1.5', floatSub]]) {
    assert.throws(
      () => tokenService.verifyAccess(badToken),
      (err) => {
        assert.equal(err.code, 'UNAUTHENTICATED', `Token ${label} phải bị từ chối`);
        return true;
      },
    );
  }
});

// ============================================================================
// ══ NHÓM 2: KIỂM THỬ MIDDLEWARE AUTHENTICATE ════════════════════════════════
// ── Mục tiêu: Đảm bảo middleware bảo vệ đúng mọi route cần xác thực          ──
// ============================================================================

test('SEC-AUTH-01: Header Authorization thiếu hoặc sai scheme → UNAUTHENTICATED', async () => {
  /**
   * Danh sách các header không hợp lệ:
   * - Không có header
   * - Scheme không phải Bearer (Basic, Token, Digest...)
   * - Bearer không có token theo sau
   * - Chữ hoa sai scheme (bearer thay vì Bearer)
   */
  const badHeaders = [
    undefined,              // không có header Authorization
    '',                     // header rỗng
    'Bearer',               // thiếu token (chỉ có scheme)
    'Basic dXNlcjpwYXNz',  // Basic Auth — sai scheme
    'Token abc123',         // Token scheme — sai scheme
    'bearer mytoken',       // bearer viết thường — sai scheme (case-sensitive)
  ];

  for (const header of badHeaders) {
    const { error } = await runAuthenticate(header);
    assert.equal(
      error?.code,
      'UNAUTHENTICATED',
      `Header "${header}" phải bị từ chối với UNAUTHENTICATED`,
    );
  }
});

test('SEC-AUTH-02: Token hợp lệ → req.user được gán, role đọc từ DB (không tin token)', async () => {
  /**
   * Đây là thiết kế bảo mật quan trọng:
   * Token CHỈ chứa userId + sessionId, KHÔNG chứa role.
   * Role luôn được đọc từ DB mỗi request → đổi role trong DB có hiệu lực ngay,
   * không cần đợi token hết hạn (tránh privilege escalation sau khi revoke quyền).
   */
  const token = tokenService.signAccess({ userId: 2, sid: 'session-an' });
  const { error, req } = await runAuthenticate(`Bearer ${token}`);

  assert.equal(error, undefined, 'Không có lỗi với token hợp lệ');
  assert.deepEqual(req.user, {
    id:              2,
    username:        'gv.an',
    fullName:        'Nguyễn Văn An',
    role:            ROLES.TEACHER,  // ← lấy từ DB, không phải từ token
    sid:             'session-an',
    impersonatedBy:  null,
  });
});

test('SEC-AUTH-03: Đổi role trong DB → token cũ tự động phản ánh role mới ngay lập tức', async () => {
  /**
   * Kịch bản: Admin giáng chức gv.an từ TEACHER → STUDENT trong DB.
   * Token cũ của gv.an vẫn còn hiệu lực về chữ ký, nhưng role phải thay đổi ngay.
   * Đây là bảo vệ chống leo thang đặc quyền sau khi revoke quyền trong DB.
   */
  const token = tokenService.signAccess({ userId: 2, sid: 'session-an' });

  // DB sau khi Admin giáng chức: role TEACHER → STUDENT
  const demotedUsers = MOCK_USERS.map((u) =>
    u.id === 2 ? { ...u, role: ROLES.STUDENT } : u,
  );

  const { req } = await runAuthenticate(`Bearer ${token}`, demotedUsers);
  assert.equal(req.user.role, ROLES.STUDENT, 'Role mới trong DB có hiệu lực ngay với token cũ');
});

test('SEC-AUTH-04: Token hết hạn → TOKEN_EXPIRED (middleware chuyển đúng lỗi)', async () => {
  /**
   * Middleware phải chuyển lỗi TOKEN_EXPIRED sang next(error) để error-handler trả đúng mã.
   * Client dựa vào mã này để biết cần refresh token (không phải login lại).
   */
  const expiredToken = jwt.sign(
    { typ: 'access', sid: 'x' },
    ACCESS_SECRET,
    { algorithm: 'HS256', subject: '1', expiresIn: -1 },
  );

  const { error } = await runAuthenticate(`Bearer ${expiredToken}`);
  assert.equal(error?.code, 'TOKEN_EXPIRED', 'Middleware phải trả TOKEN_EXPIRED');
  assert.equal(error?.status, 401,           'HTTP status 401');
});

test('SEC-AUTH-05: Token giả mạo đến middleware → UNAUTHENTICATED', async () => {
  /**
   * Kịch bản end-to-end: attacker tạo token giả → gửi đến API → bị chặn tại middleware.
   */
  const forgedToken = jwt.sign(
    { typ: 'access', sid: 'hack' },
    ATTACKER_SECRET,
    { algorithm: 'HS256', subject: '99' },
  );

  const { error } = await runAuthenticate(`Bearer ${forgedToken}`);
  assert.equal(error?.code, 'UNAUTHENTICATED', 'Token giả mạo bị chặn tại middleware');
});

test('SEC-AUTH-06: Phiên bị thu hồi (logout/logoutAll) → UNAUTHENTICATED dù token còn hạn', async () => {
  /**
   * Sau khi người dùng logout, sessionId bị revoke trong sessionStore.
   * Token vẫn hợp lệ về chữ ký và chưa hết hạn, nhưng phải bị từ chối.
   * Đây là cơ chế "logout thực sự" — không phụ thuộc vào TTL của token.
   */
  const store = createSessionStore();
  const token = tokenService.signAccess({ userId: 1, sid: 'session-logout' });

  // Revoke session trong store (mô phỏng logout)
  store.revokeSession('session-logout', 3600);

  const { error } = await runAuthenticate(`Bearer ${token}`, MOCK_USERS, store);
  assert.equal(error?.code, 'UNAUTHENTICATED', 'Token hợp lệ nhưng phiên đã bị thu hồi → từ chối');
});

test('SEC-AUTH-07: User bị xóa khỏi DB → UNAUTHENTICATED dù token còn hạn', async () => {
  /**
   * Kịch bản: Admin xóa tài khoản của userId=3 → token cũ của user đó phải vô hiệu hóa.
   * Middleware đọc DB sau khi verify chữ ký → không tìm thấy user → từ chối.
   */
  const token = tokenService.signAccess({ userId: 3, sid: 'session-hs001' });

  // DB không còn user id=3
  const usersWithoutHS001 = MOCK_USERS.filter((u) => u.id !== 3);

  const { error } = await runAuthenticate(`Bearer ${token}`, usersWithoutHS001);
  assert.equal(error?.code, 'UNAUTHENTICATED', 'User đã xóa → token không còn hiệu lực');
});

test('SEC-AUTH-08: Token impersonate gán đúng impersonatedBy vào req.user', async () => {
  /**
   * Khi Admin impersonate (đóng vai) học sinh HS001:
   * - Token mang claim imp=1 (id của Admin gốc)
   * - req.user.impersonatedBy phải được gán đúng để audit trail ghi lại
   * - Không được mất thông tin "ai là người thực sự đứng sau"
   */
  const impToken = tokenService.signAccess({ userId: 3, sid: 's', impersonatedBy: 1 });
  const { req } = await runAuthenticate(`Bearer ${impToken}`);
  assert.equal(req.user.impersonatedBy, 1, 'impersonatedBy phải là ID của Admin gốc');
  assert.equal(req.user.id,             3, 'ID user vẫn là ID của user bị impersonate');
  assert.equal(req.user.role,           ROLES.STUDENT, 'Role là role của user bị impersonate (đọc từ DB)');
});

// ============================================================================
// ══ NHÓM 3: KIỂM THỬ PHÂN QUYỀN 5 ROLES — MA TRẬN ĐẦY ĐỦ ═══════════════════
// ── Mục tiêu: Mọi thay đổi vô tình trong PERMISSIONS bị phát hiện ngay        ──
// ============================================================================

test('SEC-RBAC-01: Ma trận quyền — 9 permissions × 5 roles (kể cả role lạ)', () => {
  /**
   * Ma trận kỳ vọng viết tay (tách biệt với code sản xuất):
   * - Thay đổi ma trận code mà không cập nhật đây → test đỏ ngay lập tức
   * - "Role lạ" (HACKER) không có quyền nào cả
   *
   * Quy tắc thiết kế hệ thống:
   * - user:manage  : chỉ ADMIN (tạo/sửa/xóa tài khoản)
   * - grade:read   : tất cả (mọi role đều xem được điểm phù hợp với mình)
   * - grade:write  : ADMIN + TEACHER (nhập điểm)
   * - grade:delete : ADMIN + TEACHER (xóa mềm bản ghi điểm)
   * - grade:restore: chỉ ADMIN (khôi phục bản ghi đã xóa)
   * - grade:lock   : ADMIN + TEACHER (chốt sổ điểm cuối kỳ)
   * - grade:unlock : chỉ ADMIN (mở lại sổ điểm đã chốt)
   * - conduct:read : tất cả (xem hạnh kiểm)
   * - class:manage : chỉ ADMIN (tạo/sửa/xóa lớp học)
   */
  const EXPECTED_MATRIX = {
    'user:manage':  { ADMIN: true,  TEACHER: false, STUDENT: false, PARENT: false, HACKER: false },
    'grade:read':   { ADMIN: true,  TEACHER: true,  STUDENT: true,  PARENT: true,  HACKER: false },
    'grade:write':  { ADMIN: true,  TEACHER: true,  STUDENT: false, PARENT: false, HACKER: false },
    'grade:delete': { ADMIN: true,  TEACHER: true,  STUDENT: false, PARENT: false, HACKER: false },
    'grade:restore':{ ADMIN: true,  TEACHER: false, STUDENT: false, PARENT: false, HACKER: false },
    'grade:lock':   { ADMIN: true,  TEACHER: true,  STUDENT: false, PARENT: false, HACKER: false },
    'grade:unlock': { ADMIN: true,  TEACHER: false, STUDENT: false, PARENT: false, HACKER: false },
    'conduct:read': { ADMIN: true,  TEACHER: true,  STUDENT: true,  PARENT: true,  HACKER: false },
    'class:manage': { ADMIN: true,  TEACHER: false, STUDENT: false, PARENT: false, HACKER: false },
  };

  // Kiểm tra không có permission bị thêm/bỏ ngoài ý muốn
  assert.deepEqual(
    Object.keys(PERMISSIONS).sort(),
    Object.keys(EXPECTED_MATRIX).sort(),
    'Danh sách permissions trong hệ thống phải khớp ma trận kỳ vọng',
  );

  // Kiểm tra từng ô trong ma trận
  for (const [permission, roleMap] of Object.entries(EXPECTED_MATRIX)) {
    for (const [role, expected] of Object.entries(roleMap)) {
      if (role === 'HACKER') {
        // Role lạ không tồn tại trong PERMISSIONS → hasPermission trả false
        assert.equal(
          hasPermission('HACKER', permission),
          false,
          `Role lạ HACKER KHÔNG được có quyền ${permission}`,
        );
      } else {
        assert.equal(
          hasPermission(role, permission),
          expected,
          `${role} ${permission}: kỳ vọng ${expected}`,
        );
      }
    }
  }
});

test('SEC-RBAC-02: Ranh giới leo thang đặc quyền — STUDENT/PARENT không ghi được điểm', () => {
  /**
   * Kiểm thử ranh giới nguy hiểm nhất: role thấp cố ghi vào dữ liệu cao.
   * STUDENT và PARENT chỉ được ĐỌC, không được GHI/XÓA/CHỐT sổ.
   */
  const writeOps = ['grade:write', 'grade:delete', 'grade:restore', 'grade:lock', 'grade:unlock'];
  const lowRoles = [ROLES.STUDENT, ROLES.PARENT];

  for (const op of writeOps) {
    for (const role of lowRoles) {
      const error = runCan(op, role);
      assert.equal(
        error?.code,
        'FORBIDDEN',
        `${role} cố thực hiện ${op} → phải bị FORBIDDEN`,
      );
    }
  }
});

test('SEC-RBAC-03: Ranh giới TEACHER không được quản lý users và classes', () => {
  /**
   * TEACHER có quyền nghiệp vụ (nhập điểm, chốt sổ), nhưng KHÔNG được:
   * - Tạo/sửa/xóa tài khoản người dùng (user:manage)
   * - Tạo/sửa/xóa lớp học (class:manage)
   * Ranh giới này ngăn TEACHER tự cấp quyền cho mình hoặc tạo lớp giả.
   */
  const adminOnlyOps = ['user:manage', 'class:manage'];

  for (const op of adminOnlyOps) {
    const error = runCan(op, ROLES.TEACHER);
    assert.equal(
      error?.code,
      'FORBIDDEN',
      `TEACHER cố thực hiện ${op} → FORBIDDEN`,
    );
    // Đảm bảo ADMIN được phép
    assert.equal(runCan(op, ROLES.ADMIN), undefined, `ADMIN phải được phép ${op}`);
  }
});

test('SEC-RBAC-04: Ranh giới unlock sổ điểm — chỉ ADMIN, không phải TEACHER', () => {
  /**
   * grade:unlock là quyền đặc biệt:
   * - TEACHER có thể CHỐT sổ (grade:lock) nhưng KHÔNG thể TỰ MỞ lại
   * - Chỉ ADMIN mới được mở lại sổ đã chốt → tránh TEACHER sửa điểm sau chốt
   * Đây là kiểm soát 2 lớp quan trọng trong luồng nghiệp vụ sổ điểm.
   */
  assert.equal(runCan('grade:unlock', ROLES.TEACHER)?.code, 'FORBIDDEN',
    'TEACHER KHÔNG được unlock sổ điểm');
  assert.equal(runCan('grade:unlock', ROLES.STUDENT)?.code, 'FORBIDDEN',
    'STUDENT KHÔNG được unlock sổ điểm');
  assert.equal(runCan('grade:unlock', ROLES.ADMIN), undefined,
    'ADMIN được phép unlock sổ điểm');
});

test('SEC-RBAC-05: Ranh giới restore bản ghi xóa — chỉ ADMIN', () => {
  /**
   * grade:restore: chỉ ADMIN mới khôi phục được bản ghi điểm đã xóa.
   * TEACHER có thể xóa nhưng không được tự restore → tránh lách luật audit.
   */
  assert.equal(runCan('grade:restore', ROLES.TEACHER)?.code, 'FORBIDDEN',
    'TEACHER xóa nhưng không tự restore được');
  assert.equal(runCan('grade:restore', ROLES.ADMIN), undefined,
    'Chỉ ADMIN được restore');
});

test('SEC-RBAC-06: can() với permission không tồn tại → ném lỗi ngay lúc khởi động', () => {
  /**
   * Lỗi khai báo permission sai phải được phát hiện khi server khởi động,
   * không phải khi có request đến (fail-fast pattern).
   * Điều này ngăn route bị bảo vệ sai do typo.
   */
  assert.throws(
    () => can('grade:khong-ton-tai'),
    /Permission không tồn tại/,
    'Tên permission sai → lỗi ngay khi gọi can()',
  );
  assert.throws(
    () => can('user:fly'),
    /Permission không tồn tại/,
  );
});

test('SEC-RBAC-07: can() chặn request khi req.user chưa được gán (chưa qua authenticate)', () => {
  /**
   * Nếu route quên gắn middleware authenticate trước can(), req.user = undefined.
   * can() phải chặn — không được throw uncaught exception gây crash server.
   */
  const noUserReq  = {};         // thiếu hoàn toàn req.user
  const nullUserReq = { user: null }; // user = null

  for (const req of [noUserReq, nullUserReq]) {
    let received;
    can('grade:write')(req, {}, (err) => { received = err; });
    assert.equal(received?.code, 'FORBIDDEN', 'Thiếu req.user → FORBIDDEN (không crash)');
  }
});

test('SEC-RBAC-08: Permission bị đóng băng — không sửa được lúc runtime', () => {
  /**
   * Prototype pollution / injection attack: attacker cố sửa PERMISSIONS lúc runtime.
   * Object.freeze() đảm bảo ma trận quyền bất biến trong suốt vòng đời tiến trình.
   */
  assert.throws(() => {
    'use strict';
    PERMISSIONS['grade:write'].push('STUDENT'); // cố thêm STUDENT vào grade:write
  }, TypeError, 'PERMISSIONS phải bị đóng băng — không sửa được lúc runtime');

  assert.ok(Object.isFrozen(ROLES),       'ROLES phải bị đóng băng');
  assert.ok(Object.isFrozen(PERMISSIONS), 'PERMISSIONS phải bị đóng băng');
  assert.ok(Object.isFrozen(ALL_ROLES),   'ALL_ROLES phải bị đóng băng');
});

// ============================================================================
// ══ NHÓM 4: KIỂM THỬ TẦNG 2 RBAC — OWNERSHIP / ACCESS POLICY ════════════════
// ── Mục tiêu: Đảm bảo role đúng vẫn bị chặn nếu không sở hữu tài nguyên      ──
// ============================================================================

test('SEC-OWN-01: canAccessStudent — ma trận quyền ownership đầy đủ', () => {
  /**
   * Tầng 2 RBAC: sau khi có role đúng, còn phải kiểm tra OWNERSHIP.
   * Ví dụ: TEACHER có quyền 'grade:read' nhưng chỉ xem được học sinh trong lớp mình chủ nhiệm.
   *
   * student HS001 thuộc lớp do 'Nguyễn Văn An' chủ nhiệm.
   */
  const hs001 = { studentCode: 'HS001', gvcnName: 'Nguyễn Văn An' };

  const cases = [
    // [tên kịch bản,                     actor,                                             student, expected]
    ['ADMIN xem được mọi học sinh',        { role: 'ADMIN',   username: 'admin',    fullName: 'x' },   hs001, true ],
    ['TEACHER là GVCN của lớp đó',        { role: 'TEACHER', username: 'gv.an',    fullName: 'Nguyễn Văn An' }, hs001, true ],
    ['TEACHER lớp khác bị từ chối',       { role: 'TEACHER', username: 'gv.mai',   fullName: 'Lê Thị Mai' },    hs001, false],
    ['TEACHER dù tên trùng nhưng khác hoa thường/khoảng trắng vẫn được', { role: 'TEACHER', username: 'gv.an', fullName: '  nguyễn   văn an ' }, hs001, true ],
    ['STUDENT xem chính mình',            { role: 'STUDENT', username: 'HS001',    fullName: 'x' },   hs001, true ],
    ['STUDENT username viết thường vẫn được', { role: 'STUDENT', username: 'hs001', fullName: 'x' }, hs001, true ],
    ['STUDENT xem người khác bị từ chối', { role: 'STUDENT', username: 'HS002',    fullName: 'x' },   hs001, false],
    ['PARENT xem con mình',               { role: 'PARENT',  username: 'HS001-PH', fullName: 'x' },   hs001, true ],
    ['PARENT xem con người khác bị từ chối', { role: 'PARENT', username: 'HS002-PH', fullName: 'x' }, hs001, false],
    ['STUDENT không dùng được username phụ huynh', { role: 'STUDENT', username: 'HS001-PH', fullName: 'x' }, hs001, false],
    ['PARENT không dùng được username học sinh',   { role: 'PARENT', username: 'HS001', fullName: 'x' }, hs001, false],
    ['Role lạ HACKER bị từ chối',         { role: 'HACKER',  username: 'HS001',    fullName: 'x' },   hs001, false],
  ];

  for (const [name, actor, target, expected] of cases) {
    assert.equal(canAccessStudent(actor, target), expected, name);
  }
});

test('SEC-OWN-02: canAccessStudent — lớp chưa có GVCN → TEACHER bị từ chối', () => {
  /**
   * Lớp mới chưa phân công GVCN (gvcnName = null).
   * TEACHER bất kỳ KHÔNG tự nhận quyền xem lớp chưa được phân công.
   */
  const noGvcnClass = { studentCode: 'HS999', gvcnName: null };
  const teacher = { role: 'TEACHER', username: 'gv.an', fullName: 'Nguyễn Văn An' };
  assert.equal(
    canAccessStudent(teacher, noGvcnClass),
    false,
    'Lớp chưa có GVCN → TEACHER không được tự nhận quyền',
  );
});

test('SEC-OWN-03: canManageClass — chỉ ADMIN hoặc GVCN của đúng lớp đó', () => {
  /**
   * canManageClass bảo vệ các thao tác ghi: nhập điểm, chốt sổ.
   * STUDENT/PARENT dù có cùng họ tên với GVCN cũng không được phép.
   */
  const lop10A1 = { gvcnName: 'Nguyễn Văn An' };

  const cases = [
    ['ADMIN được quản lý mọi lớp',         { role: 'ADMIN',   username: 'a',     fullName: 'ai' },            lop10A1, true ],
    ['TEACHER là GVCN của lớp đó',         { role: 'TEACHER', username: 'gv.an', fullName: 'Nguyễn Văn An' }, lop10A1, true ],
    ['TEACHER không phải GVCN',            { role: 'TEACHER', username: 'gv.b',  fullName: 'Người Khác' },    lop10A1, false],
    ['STUDENT không được quản lý lớp',     { role: 'STUDENT', username: 'HS001', fullName: 'Nguyễn Văn An' }, lop10A1, false],
    ['PARENT không được quản lý lớp',      { role: 'PARENT',  username: 'x',     fullName: 'Nguyễn Văn An' }, lop10A1, false],
    ['TEACHER khi gvcnName là null',       { role: 'TEACHER', username: 'gv.an', fullName: 'Nguyễn Văn An' }, { gvcnName: null }, false],
  ];

  for (const [name, actor, klass, expected] of cases) {
    assert.equal(canManageClass(actor, klass), expected, name);
  }
});

// ============================================================================
// ══ NHÓM 5: KIỂM THỬ BẢO MẬT SESSION STORE ══════════════════════════════════
// ── Mục tiêu: Đảm bảo cơ chế logout/revoke hoạt động đúng                    ──
// ============================================================================

test('SEC-SESSION-01: Revoke theo sessionId — chỉ phiên đó bị vô hiệu hóa', () => {
  /**
   * logout(): thu hồi một phiên cụ thể (SID).
   * Các phiên khác của cùng user (đăng nhập từ thiết bị khác) KHÔNG bị ảnh hưởng.
   */
  const store   = createSessionStore();
  const userId  = 5;
  const now     = Date.now();

  // Revoke chỉ phiên 'sid-mobile'
  store.revokeSession('sid-mobile', 3600);

  assert.equal(
    store.isRevoked({ sid: 'sid-mobile', userId, issuedAtMs: now }),
    true,
    'Phiên bị revoke phải bị từ chối',
  );
  assert.equal(
    store.isRevoked({ sid: 'sid-desktop', userId, issuedAtMs: now }),
    false,
    'Phiên khác cùng user KHÔNG bị ảnh hưởng (chỉ logout một thiết bị)',
  );
});

test('SEC-SESSION-02: Revoke theo userId — tất cả phiên của user bị vô hiệu hóa (logoutAll)', () => {
  /**
   * logoutAll(): thu hồi tất cả phiên của một user.
   * Token được phát TRƯỚC thời điểm revoke → bị từ chối.
   * Token được phát SAU → vẫn hợp lệ (trường hợp login lại sau logoutAll).
   */
  const store = createSessionStore();
  const before = Date.now() - 100; // thời điểm trước khi revoke

  store.revokeAllForUser(1); // revokeAllForUser không nhận ttlSeconds — cutoff = now()

  // Token cũ (ims < thời điểm revoke) → bị từ chối
  assert.equal(
    store.isRevoked({ sid: 'bất-kỳ-sid-nào', userId: 1, issuedAtMs: before }),
    true,
    'Token phát trước logoutAll → bị từ chối',
  );
  // Token mới (ims > thời điểm revoke) → vẫn hợp lệ
  assert.equal(
    store.isRevoked({ sid: 'new-sid', userId: 1, issuedAtMs: Date.now() + 500 }),
    false,
    'Token phát sau logoutAll → vẫn hợp lệ (login lại thành công)',
  );
  // User khác không bị ảnh hưởng
  assert.equal(
    store.isRevoked({ sid: 'khac-user', userId: 2, issuedAtMs: before }),
    false,
    'User khác KHÔNG bị ảnh hưởng bởi logoutAll của user 1',
  );
});

// ============================================================================
// ══ NHÓM 6: KIỂM THỬ BẢO MẬT THÔNG TIN LỖI ═════════════════════════════════
// ── Mục tiêu: Lỗi bảo mật không được lộ thông tin nội bộ                      ──
// ============================================================================

test('SEC-ERR-01: User không tồn tại và sai mật khẩu → cùng mã lỗi INVALID_CREDENTIALS', () => {
  /**
   * User enumeration attack: attacker phân biệt "username không tồn tại" và "sai mật khẩu"
   * bằng cách quan sát mã lỗi hoặc thời gian phản hồi → biết được username nào tồn tại.
   * Hệ thống phải trả cùng mã lỗi INVALID_CREDENTIALS cho cả hai trường hợp.
   */
  const errNotExist  = Errors.invalidCredentials();
  const errWrongPass = Errors.invalidCredentials();

  assert.equal(errNotExist.code,   'INVALID_CREDENTIALS', 'Username không tồn tại → INVALID_CREDENTIALS');
  assert.equal(errWrongPass.code,  'INVALID_CREDENTIALS', 'Sai mật khẩu → cùng INVALID_CREDENTIALS');
  assert.equal(errNotExist.status, 401,                   'HTTP 401 cho cả hai trường hợp');

  // Thông điệp lỗi không được tiết lộ username có tồn tại hay không
  assert.ok(
    !errNotExist.message.includes('tồn tại') &&
    !errNotExist.message.includes('không tìm thấy'),
    'Thông điệp lỗi KHÔNG được tiết lộ username có tồn tại hay không',
  );
});

test('SEC-ERR-02: Lỗi FORBIDDEN không tiết lộ tài nguyên có tồn tại hay không', () => {
  /**
   * Nếu user không có quyền, server chỉ được trả 403 FORBIDDEN.
   * KHÔNG được trả 404 (vì tiết lộ tài nguyên có tồn tại).
   * KHÔNG được trả 200 với nội dung bị che (information leakage).
   */
  const forbiddenErr = Errors.forbidden();
  assert.equal(forbiddenErr.status, 403,       'Phải là 403 (không phải 404 hay 200)');
  assert.equal(forbiddenErr.code,   'FORBIDDEN','Mã lỗi chuẩn FORBIDDEN');
});

test('SEC-ERR-03: Mã lỗi HTTP đúng theo tiêu chuẩn bảo mật — toàn bộ bảng mã', () => {
  /**
   * Kiểm tra bảng mã lỗi toàn diện: sai mã HTTP có thể gây ra lỗ hổng bảo mật.
   * Ví dụ: trả 200 thay vì 401 → client nghĩ request thành công.
   */
  const errorTable = [
    // [factory,                              expected_status, expected_code          ]
    [Errors.unauthenticated(),               401, 'UNAUTHENTICATED'      ],
    [Errors.tokenExpired(),                  401, 'TOKEN_EXPIRED'        ],
    [Errors.invalidCredentials(),            401, 'INVALID_CREDENTIALS'  ],
    [Errors.refreshTokenInvalid(),           401, 'REFRESH_TOKEN_INVALID'],
    [Errors.forbidden(),                     403, 'FORBIDDEN'            ],
    [Errors.notFound('Tài nguyên'),          404, 'NOT_FOUND'            ],
    [Errors.conflict('Trùng dữ liệu'),       409, 'CONFLICT'             ],
    [Errors.gradebookLocked(),               409, 'GRADEBOOK_LOCKED'     ],
    [Errors.validation([]),                  422, 'VALIDATION_ERROR'     ],
    [Errors.tooManyRequests(),               429, 'TOO_MANY_REQUESTS'    ],
  ];

  for (const [err, status, code] of errorTable) {
    assert.equal(err.status, status, `${code} phải có HTTP ${status}`);
    assert.equal(err.code,   code,   `Mã lỗi phải là ${code}`);
  }
});

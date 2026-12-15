import { randomBytes } from 'node:crypto';
import { NO_LOGIN_GUARD } from '../../common/auth/login-guard.js';
import { hasRole, ROLES } from '../../common/auth/permissions.js';
import { AppError, Errors } from '../../common/errors/app-error.js';
import { ERROR_CODES } from '../../common/errors/error-codes.js';
import { sanitizeText } from '../../common/http/schemas.js';
import { withTransaction } from '../../db/transaction.js';
import { NO_NOTIFIER } from '../notifications/notifications.module.js';
import { toPublicUser } from '../users/users.repository.js';

/**
 * Tên đăng nhập gợi ý từ email Google: phần trước @, chỉ giữ ký tự hợp lệ (^[A-Za-z0-9._-]{3,50}$).
 * @param {string} email
 */
export function usernameFromEmail(email) {
  const base = email
    .split('@')[0]
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]+/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 40)
    .replace(/[._-]+$/g, '');
  return base.length >= 3 ? base : `google.${base || 'user'}`;
}

export function createAuthService({
  config,
  pool,
  usersRepository,
  scope,
  passwordHasher,
  tokenService,
  sessionStore,
  audit,
  notifier = NO_NOTIFIER,
  loginGuard = NO_LOGIN_GUARD,
  google = null,
  identitiesRepository = null,
}) {
  const GOOGLE = 'GOOGLE';
  function requireGoogle() {
    if (!google) {
      throw Errors.serviceUnavailable('Chưa bật đăng nhập Google (thiếu GOOGLE_CLIENT_ID)');
    }
  }
  /** Liên kết / hủy liên kết là thao tác của CHÍNH chủ: không làm thay khi đang nhập vai. */
  function forbidImpersonation(actor) {
    if (actor.impersonatedBy) {
      throw Errors.forbidden('Không thể đổi liên kết Google khi đang đăng nhập thay người khác');
    }
  }
  const identityView = (i) => ({
    provider: i.provider,
    email: i.email,
    linkedAt: i.createdAt,
    lastUsedAt: i.lastUsedAt,
  });

  /** Phát hành token cho một phiên mới. studentCode nằm trong access token (PBI-45). */
  function issueSession(user, { withRefresh = true, impersonatedBy } = {}) {
    const sid = tokenService.newSessionId();
    const result = {
      accessToken: tokenService.signAccess({
        userId: user.id,
        sid,
        studentCode: user.studentCode,
        impersonatedBy,
      }),
      tokenType: 'Bearer',
      expiresIn: tokenService.accessTtlSeconds,
      user: toPublicUser(user),
    };
    if (withRefresh) {
      result.refreshToken = tokenService.signRefresh({ userId: user.id, sid });
    }
    if (impersonatedBy) {
      result.impersonatedBy = impersonatedBy;
    }
    return result;
  }

  /**
   * Google chưa liên kết => tạo tài khoản HS mới (chưa gắn hồ sơ học sinh; admin gắn sau) + liên kết luôn.
   * Không ghép theo email: email đã thuộc tài khoản khác => 409 (đăng nhập mật khẩu rồi liên kết).
   * Mật khẩu là chuỗi ngẫu nhiên không ai biết: tài khoản chỉ đăng nhập được bằng Google.
   */
  async function signUpWithGoogle(profile, meta) {
    const passwordHash = await passwordHasher.hash(randomBytes(32).toString('base64url'));
    try {
      const userId = await withTransaction(pool, async (client) => {
        if (await usersRepository.emailInUse(profile.email, client)) {
          throw Errors.conflict(
            'Email Google này đã thuộc một tài khoản trong hệ thống. Đăng nhập bằng mật khẩu rồi liên kết Google trong phần Tài khoản',
          );
        }
        const base = usernameFromEmail(profile.email);
        let username = base;
        for (let i = 0; await usersRepository.findByUsername(username, client); i += 1) {
          if (i >= 5) {
            throw Errors.conflict('Không tạo được tên đăng nhập, vui lòng thử lại');
          }
          username = `${base}.${randomBytes(3).toString('hex')}`;
        }
        // Tên từ Google cũng chuẩn hóa như tên nhập tay (NFC, bỏ ký tự vô hình / điều khiển).
        const fullName = sanitizeText(profile.name ?? '').slice(0, 100) || base;
        const id = await usersRepository.create(
          { username, passwordHash, fullName, email: profile.email, hasPassword: false },
          client,
        );
        await usersRepository.grantRole(id, ROLES.HS, null, client);
        const identity = await identitiesRepository.insert(
          { userId: id, provider: GOOGLE, subject: profile.sub, email: profile.email },
          client,
        );
        if (!identity) {
          throw Errors.conflict('Tài khoản Google này vừa được liên kết, vui lòng đăng nhập lại');
        }
        await identitiesRepository.touch(identity.id, profile.email, client);
        await audit.record(
          { id },
          'USER_GOOGLE_SIGNUP',
          { entity: 'users', entityId: id, after: { role: ROLES.HS, method: GOOGLE }, ...meta },
          client,
        );
        return id;
      });
      return usersRepository.findById(userId);
    } catch (error) {
      // 2 lần bấm cùng lúc: unique index chặn bản thứ 2
      if (error?.code === '23505') {
        throw Errors.conflict('Tài khoản đang được tạo, vui lòng đăng nhập lại');
      }
      throw error;
    }
  }

  return {
    async login({ username, password }, meta) {
      // Đang bị khóa => từ chối luôn, kể cả mật khẩu đúng (không cho dò tiếp)
      await loginGuard.assertNotLocked(username);
      const user = await usersRepository.findByUsername(username);
      const valid = user?.hasPassword
        ? await passwordHasher.verify(password, user.passwordHash)
        : await passwordHasher.verifyDummy(password);
      // cùng một thông báo cho "sai user", "sai mật khẩu" và "tài khoản bị khóa"
      if (!user || !valid || user.status !== 'ACTIVE') {
        await audit.record(null, 'LOGIN_FAILED', {
          entity: 'users',
          entityId: user?.id ?? null,
          after: { username },
          ...meta,
        });
        if ((await loginGuard.recordFailure(username)) && user) {
          await audit.record(null, 'ACCOUNT_LOCKED', {
            entity: 'users',
            entityId: user.id,
            after: { failures: loginGuard.maxFailures },
            ...meta,
          });
          await notifier.security(user.id, {
            type: 'SECURITY_ACCOUNT_LOCKED',
            title: 'Tài khoản bị tạm khóa đăng nhập',
            body: 'Có người đăng nhập sai mật khẩu nhiều lần vào tài khoản của bạn nên hệ thống tạm khóa 15 phút. Nếu không phải bạn, hãy đổi mật khẩu.',
          });
        }
        throw Errors.invalidCredentials();
      }
      await loginGuard.reset(username);
      await usersRepository.touchLastLogin(user.id);
      await audit.record(user, 'LOGIN', { entity: 'users', entityId: user.id, ...meta });
      return issueSession(user);
    },

    /** Xoay vòng refresh token: mỗi token dùng đúng 1 lần; dùng lại => thu hồi cả phiên. */
    async refresh({ refreshToken }) {
      const claims = tokenService.verifyRefresh(refreshToken);
      if (
        await sessionStore.isRevoked({
          sid: claims.sid,
          userId: claims.userId,
          issuedAtMs: claims.ims,
        })
      ) {
        throw Errors.refreshTokenInvalid();
      }
      if (!(await sessionStore.markRefreshUsed(claims.jti, tokenService.refreshTtlSeconds))) {
        await sessionStore.revokeSession(claims.sid, tokenService.refreshTtlSeconds);
        await audit.record({ id: claims.userId }, 'REFRESH_REUSE_DETECTED', {
          entity: 'users',
          entityId: claims.userId,
        });
        await notifier.security(claims.userId, {
          type: 'SECURITY_SESSION_REVOKED',
          title: 'Phiên đăng nhập bị thu hồi',
          body: 'Phát hiện một phiên đăng nhập của bạn bị dùng lại bất thường nên đã bị đăng xuất. Nếu không phải bạn, hãy đổi mật khẩu.',
        });
        throw Errors.refreshTokenInvalid();
      }
      const user = await usersRepository.findById(claims.userId);
      if (user?.status !== 'ACTIVE') {
        throw Errors.refreshTokenInvalid();
      }
      return {
        accessToken: tokenService.signAccess({
          userId: user.id,
          sid: claims.sid,
          studentCode: user.studentCode,
        }),
        refreshToken: tokenService.signRefresh({ userId: user.id, sid: claims.sid }),
        tokenType: 'Bearer',
        expiresIn: tokenService.accessTtlSeconds,
        user: toPublicUser(user),
      };
    },

    async logout(actor) {
      await sessionStore.revokeSession(actor.sid, tokenService.refreshTtlSeconds);
      await audit.record(actor, 'LOGOUT', { entity: 'users', entityId: actor.id });
      return null;
    },

    async logoutAll(actor) {
      await sessionStore.revokeAllForUser(actor.id);
      await audit.record(actor, 'LOGOUT_ALL', { entity: 'users', entityId: actor.id });
      return null;
    },

    async me(actor) {
      const user = await usersRepository.findById(actor.id);
      return {
        user: toPublicUser(user),
        sessionId: actor.sid,
        impersonatedBy: actor.impersonatedBy,
        linkedStudentIds: await scope.linkedStudentIds(actor),
        homeroomClassIds: await scope.homeroomClassIds(actor),
      };
    },

    /**
     * Quick Role Switcher.
     *  - targetUserId : chỉ ADMIN thật (impersonate), mọi môi trường.
     *  - targetRole   : chỉ khi DEMO_MODE=true, đổi sang tài khoản đầu tiên của role đó.
     * Chỉ cấp access token (không refresh); luôn kèm claim imp để truy vết và switch-back.
     */
    async switchRole(actor, input) {
      if (actor.impersonatedBy) {
        throw Errors.forbidden(
          'Đang ở chế độ chuyển vai trò. Hãy quay lại tài khoản gốc (switch-back) trước.',
        );
      }
      let target;
      if ('targetUserId' in input) {
        if (!hasRole(actor, ROLES.ADMIN)) {
          throw Errors.forbidden('Chỉ Admin mới được đăng nhập thay người khác');
        }
        target = await usersRepository.findById(input.targetUserId);
        if (!target) {
          throw Errors.notFound('Người dùng');
        }
      } else {
        if (!config.demoMode) {
          throw Errors.forbidden('Chế độ demo đang tắt');
        }
        target = await usersRepository.findFirstByRole(input.targetRole);
        if (!target) {
          throw Errors.notFound(`Tài khoản demo vai trò ${input.targetRole}`);
        }
      }
      await audit.record(actor, 'SWITCH_ROLE', {
        entity: 'users',
        entityId: target.id,
        after: { roles: target.roles },
      });
      return issueSession(target, { withRefresh: false, impersonatedBy: actor.id });
    },

    /** Quay về tài khoản gốc, cấp phiên mới đầy đủ. */
    async switchBack(actor) {
      if (!actor.impersonatedBy) {
        throw Errors.badRequest('Bạn không ở chế độ chuyển vai trò');
      }
      const original = await usersRepository.findById(actor.impersonatedBy);
      if (!original) {
        throw Errors.unauthenticated();
      }
      await sessionStore.revokeSession(actor.sid, tokenService.accessTtlSeconds);
      await audit.record(original, 'SWITCH_BACK', { entity: 'users', entityId: actor.id });
      return issueSession(original);
    },

    /**
     * Đăng nhập bằng Google: Google chỉ chứng minh danh tính, phiên vẫn do hệ thống cấp.
     * Chưa liên kết => 401 GOOGLE_NOT_LINKED (không tự tạo tài khoản, không ghép theo email).
     */
    async loginWithGoogle({ idToken }, meta) {
      requireGoogle();
      const profile = await google.verify(idToken);
      const identity = await identitiesRepository.findBySubject(GOOGLE, profile.sub);
      if (!identity && config.google?.autoSignup) {
        const created = await signUpWithGoogle(profile, meta);
        await usersRepository.touchLastLogin(created.id);
        await audit.record(created, 'LOGIN', {
          entity: 'users',
          entityId: created.id,
          after: { method: GOOGLE },
          ...meta,
        });
        return { ...issueSession(created), newAccount: true };
      }
      const user = identity ? await usersRepository.findById(identity.userId) : null;
      if (!identity) {
        await audit.record(null, 'LOGIN_FAILED', {
          entity: 'users',
          entityId: null,
          after: { method: GOOGLE, reason: 'NOT_LINKED' },
          ...meta,
        });
        throw new AppError({
          status: 401,
          code: ERROR_CODES.GOOGLE_NOT_LINKED,
          message:
            'Tài khoản Google này chưa liên kết. Đăng nhập bằng mật khẩu rồi liên kết Google trong phần Tài khoản',
        });
      }
      if (user?.status !== 'ACTIVE') {
        await audit.record(null, 'LOGIN_FAILED', {
          entity: 'users',
          entityId: identity.userId,
          after: { method: GOOGLE },
          ...meta,
        });
        throw Errors.invalidCredentials();
      }
      await identitiesRepository.touch(identity.id, profile.email);
      await usersRepository.touchLastLogin(user.id);
      await audit.record(user, 'LOGIN', {
        entity: 'users',
        entityId: user.id,
        after: { method: GOOGLE },
        ...meta,
      });
      return { ...issueSession(user), newAccount: false };
    },

    async identities(actor) {
      const items = identitiesRepository ? await identitiesRepository.listForUser(actor.id) : [];
      return { googleEnabled: Boolean(google), identities: items.map(identityView) };
    },

    /**
     * Liên kết Google vào tài khoản đang đăng nhập. Bắt buộc nhập lại mật khẩu: token bị đánh cắp
     * không đủ để gắn Google của kẻ gian (sẽ thành cửa vào lâu dài).
     */
    async linkGoogle(actor, { idToken, password }) {
      requireGoogle();
      forbidImpersonation(actor);
      const user = await usersRepository.findById(actor.id);
      if (!(await passwordHasher.verify(password, user.passwordHash))) {
        throw Errors.badRequest('Mật khẩu hiện tại không đúng');
      }
      const profile = await google.verify(idToken);
      const identity = await identitiesRepository.insert({
        userId: actor.id,
        provider: GOOGLE,
        subject: profile.sub,
        email: profile.email,
      });
      if (!identity) {
        const owner = await identitiesRepository.findBySubject(GOOGLE, profile.sub);
        throw Errors.conflict(
          owner && owner.userId !== actor.id
            ? 'Tài khoản Google này đã liên kết với một tài khoản khác'
            : 'Bạn đã liên kết một tài khoản Google, hãy hủy liên kết trước',
        );
      }
      await audit.record(actor, 'GOOGLE_LINK', {
        entity: 'users',
        entityId: actor.id,
        after: { email: profile.email },
      });
      await notifier.security(actor.id, {
        type: 'SECURITY_GOOGLE_LINKED',
        title: 'Đã liên kết tài khoản Google',
        body: 'Tài khoản của bạn vừa được liên kết để đăng nhập bằng Google. Nếu không phải bạn, hãy hủy liên kết và đổi mật khẩu.',
      });
      return identityView(identity);
    },

    async unlinkGoogle(actor) {
      forbidImpersonation(actor);
      const existing = identitiesRepository
        ? await identitiesRepository.findForUser(actor.id, GOOGLE)
        : null;
      if (!existing) {
        throw Errors.notFound('Liên kết Google');
      }
      const user = await usersRepository.findById(actor.id);
      if (!user.hasPassword) {
        throw Errors.conflict(
          'Tài khoản này chỉ đăng nhập bằng Google: hủy liên kết sẽ không còn cách nào đăng nhập. Nhờ quản trị viên đặt mật khẩu trước',
        );
      }
      if (!(await identitiesRepository.remove(actor.id, GOOGLE))) {
        throw Errors.notFound('Liên kết Google');
      }
      await audit.record(actor, 'GOOGLE_UNLINK', {
        entity: 'users',
        entityId: actor.id,
        before: { email: existing.email },
      });
      await notifier.security(actor.id, {
        type: 'SECURITY_GOOGLE_UNLINKED',
        title: 'Đã hủy liên kết Google',
        body: 'Tài khoản của bạn không còn đăng nhập được bằng Google. Nếu không phải bạn, hãy đổi mật khẩu.',
      });
      return { unlinked: true };
    },
  };
}

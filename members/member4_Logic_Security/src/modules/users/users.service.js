import { ROLES } from '../../common/auth/permissions.js';
import { Errors } from '../../common/errors/app-error.js';
import { buildMeta, toOffset } from '../../common/http/pagination.js';
import { NO_MEDIA } from '../../common/media/cloudinary.js';
import { actorContext, withTransaction } from '../../db/transaction.js';
import { NO_NOTIFIER } from '../notifications/notifications.module.js';
import { toPublicUser } from './users.repository.js';

const VERIFY_FAILED = 'Không xác minh được thông tin học sinh. Vui lòng kiểm tra lại.';

export function createUsersService({
  pool,
  usersRepository,
  passwordHasher,
  sessionStore,
  audit,
  media = NO_MEDIA,
  notifier = NO_NOTIFIER,
}) {
  async function ensureUsernameFree(username, client) {
    if (await usersRepository.findByUsername(username, client)) {
      throw Errors.conflict('Tên đăng nhập đã tồn tại');
    }
  }

  async function loadPublic(id, client) {
    return toPublicUser(await usersRepository.findById(id, client));
  }

  return {
    /** HS/PH tự đăng ký; xác minh bằng ngày sinh (HS) hoặc SĐT phụ huynh nhà trường đã lưu. */
    async selfRegister(input, meta) {
      const passwordHash = await passwordHasher.hash(input.password);
      return withTransaction(pool, async (client) => {
        const student = await usersRepository.findStudentForRegistration(input.studentCode, client);
        if (student?.status !== 'ACTIVE') {
          throw Errors.badRequest(VERIFY_FAILED);
        }
        let userId;
        if (input.role === ROLES.HS) {
          if (student.date_of_birth !== input.dateOfBirth) {
            throw Errors.badRequest(VERIFY_FAILED);
          }
          if (student.user_id) {
            throw Errors.conflict('Học sinh này đã có tài khoản');
          }
          await ensureUsernameFree(student.student_code, client);
          userId = await usersRepository.create(
            { username: student.student_code, passwordHash, fullName: student.full_name },
            client,
          );
          await usersRepository.grantRole(userId, ROLES.HS, null, client);
          await usersRepository.linkStudent(student.id, userId, client);
        } else {
          const guardian = await usersRepository.findGuardianOfStudentByPhone(
            student.id,
            input.phone,
            client,
          );
          if (!guardian) {
            throw Errors.badRequest(VERIFY_FAILED);
          }
          if (guardian.user_id) {
            throw Errors.conflict('Phụ huynh này đã có tài khoản');
          }
          await ensureUsernameFree(guardian.phone, client);
          userId = await usersRepository.create(
            {
              username: guardian.phone,
              passwordHash,
              fullName: guardian.full_name,
              phone: guardian.phone,
              email: guardian.email,
            },
            client,
          );
          await usersRepository.grantRole(userId, ROLES.PH, null, client);
          await usersRepository.linkGuardian(guardian.id, userId, client);
        }
        await audit.record(
          { id: userId },
          'USER_SELF_REGISTER',
          { entity: 'users', entityId: userId, after: { role: input.role }, ...meta },
          client,
        );
        return loadPublic(userId, client);
      });
    },

    /** Admin cấp tài khoản + gắn hồ sơ (teachers / students / guardians) trong cùng transaction. */
    async createByAdmin(actor, input) {
      const passwordHash = await passwordHasher.hash(input.password);
      return withTransaction(
        pool,
        async (client) => {
          await ensureUsernameFree(input.username, client);
          const userId = await usersRepository.create({ ...input, passwordHash }, client);
          for (const role of input.roles) {
            await usersRepository.grantRole(userId, role, actor.id, client);
          }
          if (input.staffCode) {
            await usersRepository.createTeacher(
              {
                userId,
                staffCode: input.staffCode,
                specializationSubjectId: input.specializationSubjectId,
              },
              client,
            );
          }
          if (input.studentCode) {
            const student = await usersRepository.findStudentForRegistration(
              input.studentCode,
              client,
            );
            if (!student) {
              throw Errors.notFound('Học sinh');
            }
            if (student.user_id) {
              throw Errors.conflict('Học sinh này đã có tài khoản');
            }
            await usersRepository.linkStudent(student.id, userId, client);
          }
          if (input.guardianId) {
            const guardian = await usersRepository.findGuardianById(input.guardianId, client);
            if (!guardian) {
              throw Errors.notFound('Phụ huynh');
            }
            if (guardian.user_id) {
              throw Errors.conflict('Phụ huynh này đã có tài khoản');
            }
            await usersRepository.linkGuardian(guardian.id, userId, client);
          }
          await audit.record(
            actor,
            'USER_CREATE',
            {
              entity: 'users',
              entityId: userId,
              after: { username: input.username, roles: input.roles },
            },
            client,
          );
          return loadPublic(userId, client);
        },
        actorContext(actor),
      );
    },

    async list(query) {
      const { items, total } = await usersRepository.list({
        role: query.role,
        q: query.q,
        sort: query.sort,
        limit: query.limit,
        offset: toOffset(query),
      });
      return { items: items.map(toPublicUser), meta: buildMeta(query, total) };
    },

    async getById(id) {
      const user = await usersRepository.findById(id);
      if (!user) {
        throw Errors.notFound('Người dùng');
      }
      return toPublicUser(user);
    },

    async updateProfile(actor, patch) {
      media.assertOwnedUrl('avatar', patch.avatarUrl, 'avatarUrl');
      return withTransaction(
        pool,
        async (client) => {
          await usersRepository.updateProfile(actor.id, patch, client);
          await audit.record(
            actor,
            'USER_PROFILE_UPDATE',
            { entity: 'users', entityId: actor.id, after: patch },
            client,
          );
          return loadPublic(actor.id, client);
        },
        actorContext(actor),
      );
    },

    async changePassword(actor, { currentPassword, newPassword }) {
      const user = await usersRepository.findById(actor.id);
      if (!user.hasPassword) {
        throw Errors.badRequest(
          'Tài khoản đăng nhập bằng Google chưa có mật khẩu. Nhờ quản trị viên đặt mật khẩu trước',
        );
      }
      if (!(await passwordHasher.verify(currentPassword, user.passwordHash))) {
        throw Errors.badRequest('Mật khẩu hiện tại không đúng');
      }
      await usersRepository.updatePassword(actor.id, await passwordHasher.hash(newPassword));
      await sessionStore.revokeAllForUser(actor.id);
      await audit.record(actor, 'USER_PASSWORD_CHANGE', { entity: 'users', entityId: actor.id });
      return null;
    },

    async resetPassword(actor, userId, newPassword) {
      if (!(await usersRepository.findById(userId))) {
        throw Errors.notFound('Người dùng');
      }
      await usersRepository.updatePassword(userId, await passwordHasher.hash(newPassword));
      await sessionStore.revokeAllForUser(userId); // đổi mật khẩu => đăng xuất mọi phiên
      await notifier.security(userId, {
        type: 'SECURITY_PASSWORD_RESET',
        title: 'Mật khẩu đã được đặt lại',
        body: 'Quản trị viên vừa đặt lại mật khẩu tài khoản của bạn; mọi phiên đăng nhập cũ đã bị đăng xuất.',
      });
      await audit.record(actor, 'USER_PASSWORD_RESET', { entity: 'users', entityId: userId });
      return null;
    },

    async grantRole(actor, userId, role) {
      if (!(await usersRepository.findById(userId))) {
        throw Errors.notFound('Người dùng');
      }
      await withTransaction(
        pool,
        async (client) => {
          await usersRepository.grantRole(userId, role, actor.id, client);
          await audit.record(
            actor,
            'USER_ROLE_GRANT',
            { entity: 'users', entityId: userId, after: { role } },
            client,
          );
        },
        actorContext(actor),
      );
      return loadPublic(userId);
    },

    async revokeRole(actor, userId, role) {
      if (role === ROLES.ADMIN) {
        throw Errors.adminProtected('Không thể thu hồi role ADMIN');
      }
      const revoked = await withTransaction(
        pool,
        async (client) => {
          const ok = await usersRepository.revokeRole(userId, role, client);
          if (ok) {
            await audit.record(
              actor,
              'USER_ROLE_REVOKE',
              { entity: 'users', entityId: userId, before: { role } },
              client,
            );
          }
          return ok;
        },
        actorContext(actor),
      );
      if (!revoked) {
        throw Errors.notFound('Role của người dùng');
      }
      return loadPublic(userId);
    },

    async remove(actor, userId) {
      if (userId === actor.id) {
        throw Errors.badRequest('Không thể tự xóa tài khoản của chính mình');
      }
      await withTransaction(
        pool,
        async (client) => {
          // Kiểm tra trong cùng transaction để không lọt khi vừa được cấp ADMIN song song
          const target = await usersRepository.findById(userId, client);
          if (!target) {
            throw Errors.notFound('Người dùng');
          }
          if (target.roles.includes(ROLES.ADMIN)) {
            throw Errors.adminProtected('Không thể xóa tài khoản có role ADMIN');
          }
          await usersRepository.softDelete(userId, client);
          await audit.record(actor, 'USER_DELETE', { entity: 'users', entityId: userId }, client);
        },
        actorContext(actor),
      );
      await sessionStore.revokeAllForUser(userId);
      return null;
    },
  };
}

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, hasDatabase, PASSWORD } from '../helpers/harness.js';

/**
 * Bảo vệ tài khoản ADMIN:
 *  - Không thu hồi được role ADMIN của bất kỳ ai (kể cả chính mình) => 403 ADMIN_PROTECTED
 *  - Không xóa mềm được tài khoản đang có role ADMIN => 403 ADMIN_PROTECTED
 *  - Thao tác bị chặn không để lại dấu vết (không đổi dữ liệu, không ghi audit)
 */
describe.skipIf(!hasDatabase)('Bảo vệ tài khoản ADMIN', () => {
  const h = createHarness();
  let admin2;
  let hybrid; // vừa ADMIN vừa GV

  const activeRoles = async (userId) =>
    (
      await h.query(
        'SELECT role FROM user_roles WHERE user_id = $1 AND deleted_at IS NULL ORDER BY role',
        [userId],
      )
    ).rows.map((r) => r.role);

  const auditCount = async (action, entityId) =>
    (
      await h.one(
        'SELECT count(*)::int AS n FROM audit_logs WHERE action = $1 AND entity_id = $2',
        [action, entityId],
      )
    ).n;

  let staffSeq = 900;
  const createUser = async (username, roles) =>
    h.expectOk(
      await h.api('post', '/users', {
        as: 'admin',
        body: {
          username,
          password: PASSWORD,
          fullName: `Tài khoản ${username}`,
          roles,
          // GV/BGH bắt buộc có hồ sơ giáo viên
          ...(roles.includes('GV') ? { staffCode: `GV${staffSeq++}` } : {}),
        },
      }),
      201,
    );

  beforeAll(async () => {
    await h.start();
    await h.login('admin');
    await h.login('bgh.lan');
    admin2 = await createUser('admin.hai', ['ADMIN']);
    hybrid = await createUser('admin.gv', ['ADMIN', 'GV']);
    await h.login('admin.hai');
  });
  afterAll(() => h.stop());

  describe('thu hồi role ADMIN', () => {
    it('admin tự thu hồi ADMIN của mình => 403 ADMIN_PROTECTED', async () => {
      const res = await h.api('delete', `/users/${h.ids['user:admin']}/roles/ADMIN`, {
        as: 'admin',
      });
      h.expectError(res, 403, 'ADMIN_PROTECTED');
      expect(res.body.error.message).toBe('Không thể thu hồi role ADMIN');
      expect(await activeRoles(h.ids['user:admin'])).toEqual(['ADMIN']);
    });

    it('admin thu hồi ADMIN của admin khác => 403, role vẫn còn', async () => {
      h.expectError(
        await h.api('delete', `/users/${admin2.id}/roles/ADMIN`, { as: 'admin' }),
        403,
        'ADMIN_PROTECTED',
      );
      h.expectError(
        await h.api('delete', `/users/${h.ids['user:admin']}/roles/ADMIN`, { as: 'admin.hai' }),
        403,
        'ADMIN_PROTECTED',
      );
      expect(await activeRoles(admin2.id)).toEqual(['ADMIN']);
    });

    it('user vừa ADMIN vừa GV: thu hồi GV được, ADMIN thì không', async () => {
      h.expectError(
        await h.api('delete', `/users/${hybrid.id}/roles/ADMIN`, { as: 'admin' }),
        403,
        'ADMIN_PROTECTED',
      );
      const after = h.expectOk(
        await h.api('delete', `/users/${hybrid.id}/roles/GV`, { as: 'admin' }),
      );
      expect(after.roles).toEqual(['ADMIN']);
      expect(await activeRoles(hybrid.id)).toEqual(['ADMIN']);
    });

    it('chặn ADMIN kể cả khi user không có role đó (không lộ thông tin qua 404)', async () => {
      h.expectError(
        await h.api('delete', `/users/${h.ids['user:gv.an']}/roles/ADMIN`, { as: 'admin' }),
        403,
        'ADMIN_PROTECTED',
      );
    });

    it('thu hồi bị chặn thì không ghi audit USER_ROLE_REVOKE', async () => {
      expect(await auditCount('USER_ROLE_REVOKE', admin2.id)).toBe(0);
      expect(await auditCount('USER_ROLE_REVOKE', h.ids['user:admin'])).toBe(0);
      // Thu hồi GV ở test trên thì có ghi
      expect(await auditCount('USER_ROLE_REVOKE', hybrid.id)).toBe(1);
    });

    it('role viết thường / role lạ => 422 ở tầng validate', async () => {
      h.expectError(
        await h.api('delete', `/users/${admin2.id}/roles/admin`, { as: 'admin' }),
        422,
        'VALIDATION_ERROR',
      );
      h.expectError(
        await h.api('delete', `/users/${admin2.id}/roles/ROOT`, { as: 'admin' }),
        422,
        'VALIDATION_ERROR',
      );
    });

    it('người không có quyền user:manage bị chặn ở tầng RBAC trước (FORBIDDEN, không phải ADMIN_PROTECTED)', async () => {
      h.expectError(
        await h.api('delete', `/users/${admin2.id}/roles/ADMIN`, { as: 'bgh.lan' }),
        403,
        'FORBIDDEN',
      );
    });
  });

  describe('xóa mềm tài khoản ADMIN', () => {
    it('admin tự xóa mình => 400 (luật "không tự xóa" vẫn giữ)', async () => {
      h.expectError(await h.api('delete', `/users/${h.ids['user:admin']}`, { as: 'admin' }), 400);
    });

    it('admin xóa admin khác => 403 ADMIN_PROTECTED, tài khoản vẫn dùng được', async () => {
      const res = await h.api('delete', `/users/${admin2.id}`, { as: 'admin' });
      h.expectError(res, 403, 'ADMIN_PROTECTED');
      expect(res.body.error.message).toBe('Không thể xóa tài khoản có role ADMIN');
      const row = await h.one('SELECT deleted_at FROM users WHERE id = $1', [admin2.id]);
      expect(row.deleted_at).toBeNull();
      // Phiên của admin bị nhắm tới KHÔNG bị thu hồi
      h.expectOk(await h.api('get', '/auth/me', { as: 'admin.hai' }));
      expect(await auditCount('USER_DELETE', admin2.id)).toBe(0);
    });

    it('user có ADMIN kèm role khác cũng không xóa được', async () => {
      h.expectError(
        await h.api('delete', `/users/${hybrid.id}`, { as: 'admin' }),
        403,
        'ADMIN_PROTECTED',
      );
    });

    it('vừa được cấp ADMIN là được bảo vệ ngay', async () => {
      const gv = await createUser('gv.sap.len', ['GV']);
      h.expectOk(
        await h.api('post', `/users/${gv.id}/roles`, { as: 'admin', body: { role: 'ADMIN' } }),
      );
      h.expectError(
        await h.api('delete', `/users/${gv.id}`, { as: 'admin' }),
        403,
        'ADMIN_PROTECTED',
      );
      h.expectError(
        await h.api('delete', `/users/${gv.id}/roles/ADMIN`, { as: 'admin' }),
        403,
        'ADMIN_PROTECTED',
      );
    });

    it('user thường vẫn xóa được: mất phiên, không login lại được, có audit', async () => {
      const gv = await createUser('gv.tam', ['GV']);
      const session = await h.login('gv.tam');
      h.expectOk(await h.api('delete', `/users/${gv.id}`, { as: 'admin' }));
      h.expectError(await h.api('get', '/auth/me', { token: session.accessToken }), 401);
      h.expectError(
        await h.api('post', '/auth/login', { body: { username: 'gv.tam', password: PASSWORD } }),
        401,
        'INVALID_CREDENTIALS',
      );
      expect(await auditCount('USER_DELETE', gv.id)).toBe(1);
      // Xóa rồi thì role cũng bị gỡ hết
      expect(await activeRoles(gv.id)).toEqual([]);
    });

    it('user không tồn tại / id sai định dạng => 404 / 422', async () => {
      h.expectError(
        await h.api('delete', '/users/00000000-0000-7000-8000-000000000000', { as: 'admin' }),
        404,
      );
      h.expectError(await h.api('delete', '/users/not-a-uuid', { as: 'admin' }), 422);
    });

    it('BGH/GV không gọi được API xóa user (RBAC)', async () => {
      h.expectError(
        await h.api('delete', `/users/${admin2.id}`, { as: 'bgh.lan' }),
        403,
        'FORBIDDEN',
      );
    });

    it('danh sách admin vẫn đủ sau mọi lần thử', async () => {
      const admins = h.expectOk(
        await h.api('get', '/users', { as: 'admin', query: { role: 'ADMIN', limit: 100 } }),
      );
      expect(admins.map((u) => u.username).sort()).toEqual(
        ['admin', 'admin.gv', 'admin.hai', 'gv.sap.len'].sort(),
      );
    });
  });
});

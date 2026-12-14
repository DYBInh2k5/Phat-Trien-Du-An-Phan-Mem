/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/pbi92-103-106-113-binh.test.js
 * Vai trò: Kiểm thử đơn vị cho các task của Võ Duy Bình (PBI-92, PBI-103, PBI-106, PBI-113)
 * Kiến trúc: Node.js Test Runner (node --test)
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 14/12/2026
 * ==============================================================================
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { StudentService } from '../services/StudentService.js';
import { UserService } from '../services/UserService.js';
import { AiAssistantService } from '../services/AiAssistantService.js';
import { authorizeRoles } from '../../../../member4_Logic_Security/rbacMiddleware.js';

describe('Võ Duy Bình Tasks — PBI-92, PBI-103, PBI-106, PBI-113', () => {
  it('PBI-92: Middleware staffRead chặn HS/PH truy cập API báo cáo (403 Forbidden) và cho phép BGH/GVCN', () => {
    const staffRead = authorizeRoles('BGH', 'GVCN', 'GV');

    let status403 = null;
    staffRead({ user: { role: 'HS' } }, { status: (c) => { status403 = c; return { json: () => {} }; } }, () => {});
    assert.equal(status403, 403);

    let phStatus = null;
    staffRead({ user: { role: 'PH' } }, { status: (c) => { phStatus = c; return { json: () => {} }; } }, () => {});
    assert.equal(phStatus, 403);

    let nextCalled = false;
    staffRead({ user: { role: 'BGH' } }, {}, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
  });

  it('PBI-106: StudentService.getDeletedStudents & restoreStudent khôi phục học sinh đã xóa mềm', async () => {
    const deletedRow = { id: 9, student_code: 'HS009', full_name: 'Lý Quốc Luân', deleted_at: '2026-12-14T10:00:00Z' };
    const restoredRow = { ...deletedRow, deleted_at: null, status: 'ACTIVE' };
    let auditRecorded = null;

    const studentService = new StudentService({
      studentRepo: {
        findDeleted: async () => [deletedRow],
        restoreById: async (id) => (String(id) === '9' ? restoredRow : null),
      },
      auditLogger: { log: (entry) => { auditRecorded = entry; } },
    });

    const trash = await studentService.getDeletedStudents();
    assert.equal(trash.length, 1);
    assert.equal(trash[0].student_code, 'HS009');

    const restored = await studentService.restoreStudent(9, { username: 'bgh.admin', role: 'BGH' });
    assert.equal(restored.deleted_at, null);
    assert.equal(restored.status, 'ACTIVE');
    assert.equal(auditRecorded.action, 'RESTORE_STUDENT');
  });

  it('PBI-113: UserService.resetPasswordByAdmin băm mật khẩu mới và thu hồi token cũ', async () => {
    let savedHash = null;
    let revokedUserId = null;
    const userService = new UserService({
      userRepo: {
        findById: async (id) => ({ id, username: 'hs.anh', name: 'Nguyễn Thị Ánh', role: 'HS', is_active: true }),
        updatePasswordAndRevokeSessions: async (id, hash) => {
          revokedUserId = id;
          savedHash = hash;
          return { id, username: 'hs.anh', name: 'Nguyễn Thị Ánh', role: 'HS', is_active: true, token_version: 2 };
        },
      },
      classRepo: {},
    });

    await assert.rejects(() => userService.resetPasswordByAdmin(5, '123'), /ít nhất 6 ký tự/);

    const dto = await userService.resetPasswordByAdmin(5, 'NewPass2026');
    assert.equal(revokedUserId, 5);
    assert.ok(savedHash && savedHash.startsWith('$2'));
    assert.equal(dto.username, 'hs.anh');
    assert.equal(dto.passwordHash, undefined);
  });

  it('PBI-103: AiAssistantService gợi ý lời phê học bạ theo ngữ cảnh điểm TT22', async () => {
    const aiService = new AiAssistantService();
    const res = await aiService.askAssistant({
      prompt: 'Gợi ý lời phê học bạ môn Toán cho học sinh Nguyễn Thị Ánh',
      studentContext: { gpa: 8.6, rank: 'Tốt', subject: 'Toán' },
    });
    assert.ok(res.reply && res.reply.length > 10);
    assert.ok(['groq', 'gemini', 'tt22-rule-engine'].includes(res.provider));
  });
});

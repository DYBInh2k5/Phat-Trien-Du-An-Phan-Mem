/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/communication-rbac.test.js
 * Vai trò: Kiểm Thử Phân Quyền RBAC & Sổ Liên Lạc Qua Constructor DI (Communication RBAC Tests)
 * Kiến trúc: Clean Architecture - Tầng Kiểm Thử Đơn Vị (Isolated Use Case Testing với Mock DI)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Khởi tạo CommunicationService qua Constructor DI với Mock Repos)
 * ==============================================================================
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CommunicationService } from '../services/CommunicationService.js';

describe('Communication Service RBAC & Chat Authorization Tests (Constructor DI)', () => {
  // Dữ liệu người dùng giả lập cho 3 vai trò PH, GVCN, BGH
  const parentUser = { id: 10, username: 'ph.hs0001', role: 'PH', full_name: 'Nguyễn Thị Hương' };
  const otherParentUser = { id: 20, username: 'ph.hs0005', role: 'PH', full_name: 'Đặng Văn Nam' };
  const gvcnUser = { id: 2, username: 'gvcn.10a1', role: 'GVCN', full_name: 'Lê Minh Châu' };
  const bghUser = { id: 1, username: 'bgh.admin', role: 'BGH', full_name: 'Hiệu trưởng Trần Quốc Bảo' };

  const mockChildren = [
    {
      studentCode: 'HS001',
      studentName: 'Nguyễn Thị Ánh',
      className: '10A1',
      gvcnName: 'Lê Minh Châu',
      homeroomTeacherId: 2,
      relationship: 'Mẹ',
    },
  ];

  const mockStudents = [
    { student_code: 'HS001', studentCode: 'HS001', full_name: 'Nguyễn Thị Ánh', class_name: '10A1' },
    { student_code: 'HS005', studentCode: 'HS005', full_name: 'Đặng Thị Giang', class_name: '10A2' },
  ];

  // Khởi tạo các Mock Repositories thuần túy tiêm trực tiếp qua Constructor DI (không cần DB thật)
  const parentStudentRepo = {
    findStudentsByParentUserId: async (userId) => (userId === parentUser.id ? mockChildren : []),
    isParentOfStudent: async (userId, studentCode) => {
      if (userId === parentUser.id && studentCode === 'HS001') return true;
      if (userId === otherParentUser.id && studentCode === 'HS005') return true;
      return false;
    },
  };

  const studentRepo = {
    findByStudentCode: async (code) => mockStudents.find((s) => s.student_code === code) || null,
    findByClassName: async (cn) => mockStudents.filter((s) => s.class_name === cn),
  };

  const classRepo = {
    findByHomeroomTeacherId: async (userId) =>
      userId === gvcnUser.id ? { id: 1, class_name: '10A1', gvcn_name: 'Lê Minh Châu' } : null,
    findAll: async () => [{ class_name: '10A1' }, { class_name: '10A2' }],
  };

  const userRepo = {
    findAll: async () => [bghUser, gvcnUser, parentUser],
  };

  const communicationRepo = {
    getUnreadCountsForParent: async () => ({ bgh: 0, gvcn: {} }),
    getUnreadCountsByClass: async () => ({}),
    markAsRead: async () => 1,
    findMessagesByStudent: async () => [
      { id: 1, student_id: 'HS001', from_role: 'gv', message: 'Chào phụ huynh', sent_at: new Date() },
    ],
    createMessage: async (msg) => ({
      id: 99,
      student_id: msg.studentId,
      class_name: msg.className,
      from_role: msg.fromRole,
      message: msg.message,
      conversation_type: msg.conversationType,
      sent_at: new Date(),
    }),
  };

  const communicationService = new CommunicationService({
    communicationRepo,
    studentRepo,
    classRepo,
    parentStudentRepo,
    userRepo,
  });

  it('Phụ huynh chỉ nhận được danh bạ gồm Ban Giám Hiệu và GVCN của các lớp con mình học', async () => {
    const contacts = await communicationService.getContacts(parentUser);
    assert.equal(contacts.role, 'PH');
    assert.equal(contacts.bgh.length, 1);
    assert.equal(contacts.bgh[0].name, 'Hiệu trưởng Trần Quốc Bảo');
    assert.equal(contacts.bgh[0].conversationType, 'BGH');

    assert.equal(contacts.gvcn.length, 1);
    assert.equal(contacts.gvcn[0].studentId, 'HS001');
    assert.equal(contacts.gvcn[0].className, '10A1');
    assert.equal(contacts.gvcn[0].name, 'Lê Minh Châu');
    assert.equal(contacts.gvcn[0].conversationType, 'GVCN');
  });

  it('Phụ huynh gọi getStudentsByClass phải nhận lỗi 403 Forbidden', async () => {
    await assert.rejects(
      async () => {
        await communicationService.getStudentsByClass('10A1', parentUser);
      },
      (err) => {
        assert.equal(err.status, 403);
        assert.match(err.message, /không có quyền truy cập danh sách/);
        return true;
      }
    );
  });

  it('Phụ huynh xem cuộc trò chuyện của con mình (HS001) thành công', async () => {
    const messages = await communicationService.getThread('HS001', 'GVCN', parentUser);
    assert.ok(Array.isArray(messages));
    assert.equal(messages.length, 1);
    assert.equal(messages[0].text, 'Chào phụ huynh');
  });

  it('Phụ huynh gọi API xem cuộc trò chuyện của học sinh khác (HS005) phải nhận lỗi 403 Forbidden', async () => {
    await assert.rejects(
      async () => {
        await communicationService.getThread('HS005', 'GVCN', parentUser);
      },
      (err) => {
        assert.equal(err.status, 403);
        assert.match(err.message, /Bạn không có quyền truy cập cuộc trò chuyện/);
        return true;
      }
    );
  });

  it('Phụ huynh gửi tin nhắn cho học sinh khác (HS005) phải nhận lỗi 403 Forbidden', async () => {
    await assert.rejects(
      async () => {
        await communicationService.sendMessage({
          studentId: 'HS005',
          className: '10A2',
          message: 'Tin nhắn gửi trộm',
          user: parentUser,
        });
      },
      (err) => {
        assert.equal(err.status, 403);
        assert.match(err.message, /Bạn không có quyền gửi tin nhắn/);
        return true;
      }
    );
  });

  it('GVCN xem cuộc trò chuyện của học sinh lớp mình (HS001 - 10A1) thành công', async () => {
    const messages = await communicationService.getThread('HS001', 'GVCN', gvcnUser);
    assert.ok(Array.isArray(messages));
    assert.equal(messages[0].studentId, 'HS001');
  });

  it('GVCN xem cuộc trò chuyện của học sinh lớp khác (HS005 - 10A2) phải nhận lỗi 403 Forbidden', async () => {
    await assert.rejects(
      async () => {
        await communicationService.getThread('HS005', 'GVCN', gvcnUser);
      },
      (err) => {
        assert.equal(err.status, 403);
        assert.match(err.message, /chỉ có quyền xem cuộc trò chuyện của học sinh thuộc lớp bạn chủ nhiệm/);
        return true;
      }
    );
  });

  it('GVCN cố tình truy cập kênh trao đổi riêng BGH phải nhận lỗi 403 Forbidden', async () => {
    await assert.rejects(
      async () => {
        await communicationService.getThread('HS001', 'BGH', gvcnUser);
      },
      (err) => {
        assert.equal(err.status, 403);
        assert.match(err.message, /không có quyền xem kênh trao đổi riêng của Ban Giám Hiệu/);
        return true;
      }
    );
  });

  it('Ban Giám Hiệu xem cuộc trò chuyện thành công', async () => {
    const messages = await communicationService.getThread('HS001', 'BGH', bghUser);
    assert.ok(Array.isArray(messages));
  });
});

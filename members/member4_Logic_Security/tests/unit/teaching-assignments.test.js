/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member4_Logic_Security/tests/unit/teaching-assignments.test.js
 * Vai trò: Unit Test cho dịch vụ Phân công Giảng dạy CRUD (PBI-56)
 * Kiến trúc: Clean Architecture - Unit Testing Layer (không cần PostgreSQL)
 * Tác giả: Trần Quang Vinh (Member 4 - Logic & Security)
 * Ngày tạo: 07/12/2026
 * ==============================================================================
 */
import { describe, expect, it, vi } from 'vitest';
import {
  createTeachingAssignmentsService,
  teachingAssignmentsModule,
} from '../../src/modules/teaching-assignments/teaching-assignments.module.js';

/** Tạo pool giả lập transaction cho unit test không phụ thuộc DB thật. */
function createMockPool() {
  const client = {
    query: vi.fn().mockResolvedValue({ rows: [], rowCount: 1 }),
    release: vi.fn(),
  };
  return {
    connect: vi.fn().mockResolvedValue(client),
    query: client.query,
  };
}

describe('teachingAssignmentsService.update (PBI-56 CRUD)', () => {
  const actor = { id: '01950000-0000-7000-8000-000000000001', roles: ['BGH'] };
  const assignmentId = '01950000-0000-7000-8000-000000000010';
  const beforeRecord = {
    id: assignmentId,
    teacher: { id: '01950000-0000-7000-8000-000000000020', fullName: 'GV A' },
    class: { id: '01950000-0000-7000-8000-000000000030', name: '10A1' },
    subject: { id: '01950000-0000-7000-8000-000000000040', code: 'MATH', name: 'Toán' },
    semester: { id: '01950000-0000-7000-8000-000000000050', code: 'HK1' },
  };
  const afterRecord = {
    ...beforeRecord,
    teacher: { id: '01950000-0000-7000-8000-000000000021', fullName: 'GV B' },
  };

  it('cập nhật phân công thành công và ghi Audit Log before/after', async () => {
    const repo = {
      findById: vi.fn().mockResolvedValueOnce(beforeRecord).mockResolvedValueOnce(afterRecord),
      update: vi.fn().mockResolvedValue(true),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const svc = createTeachingAssignmentsService({ pool: createMockPool(), repo, audit });

    const res = await svc.update(actor, assignmentId, { teacherId: afterRecord.teacher.id });

    expect(res).toEqual(afterRecord);
    expect(repo.update).toHaveBeenCalledWith(
      assignmentId,
      { teacherId: afterRecord.teacher.id },
      expect.anything(),
    );
    expect(audit.record).toHaveBeenCalledWith(
      actor,
      'TEACHING_ASSIGNMENT_UPDATE',
      expect.objectContaining({
        entity: 'teaching_assignments',
        entityId: assignmentId,
        before: expect.objectContaining({ teacherId: beforeRecord.teacher.id }),
        after: expect.objectContaining({ teacherId: afterRecord.teacher.id }),
      }),
      expect.anything(),
    );
  });

  it('ném lỗi 404 khi phân công giảng dạy không tồn tại', async () => {
    const repo = {
      findById: vi.fn().mockResolvedValue(null),
      update: vi.fn(),
    };
    const audit = { record: vi.fn() };
    const svc = createTeachingAssignmentsService({ pool: createMockPool(), repo, audit });

    await expect(
      svc.update(actor, assignmentId, { teacherId: afterRecord.teacher.id }),
    ).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('ném lỗi 404 khi lớp đích không tồn tại lúc cập nhật', async () => {
    const repo = {
      findById: vi.fn().mockResolvedValueOnce(beforeRecord),
      update: vi.fn().mockResolvedValue(false),
    };
    const audit = { record: vi.fn() };
    const svc = createTeachingAssignmentsService({ pool: createMockPool(), repo, audit });

    await expect(
      svc.update(actor, assignmentId, { classId: '01950000-0000-7000-8000-000000000099' }),
    ).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('khai báo route PATCH /:id yêu cầu quyền teaching:manage và chặn body rỗng', () => {
    const mod = teachingAssignmentsModule({ teachingAssignmentsService: {} });
    const patchRoute = mod.routes.find((r) => r.method === 'patch' && r.path === '/:id');

    expect(patchRoute).toBeDefined();
    expect(patchRoute.permission).toBe('teaching:manage');
    expect(patchRoute.schemas.body.safeParse({}).success).toBe(false);
    expect(patchRoute.schemas.body.safeParse({ teacherId: afterRecord.teacher.id }).success).toBe(
      true,
    );
  });
});

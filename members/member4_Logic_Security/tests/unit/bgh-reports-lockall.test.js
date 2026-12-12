/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member4_Logic_Security/tests/unit/bgh-reports-lockall.test.js
 * Vai trò: Unit Test cho GET /reports/bgh (PBI-40) và POST /gradebooks/lock-all (PBI-45)
 * Kiến trúc: Clean Architecture - Unit Testing Layer (không cần PostgreSQL)
 * Tác giả: Trần Quang Vinh (Member 4 - Logic & Security)
 * Ngày tạo: 07/12/2026
 * ==============================================================================
 */
import { describe, expect, it, vi } from 'vitest';
import { hasPermission, ROLES } from '../../src/common/auth/permissions.js';
import {
  createDashboardRepository,
  createDashboardService,
  dashboardModule,
} from '../../src/modules/dashboard/dashboard.module.js';
import { gradebooksModule } from '../../src/modules/gradebooks/gradebooks.routes.js';
import { createGradebooksService } from '../../src/modules/gradebooks/gradebooks.service.js';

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

describe('PBI-40: GET /reports/bgh RBAC & tổng hợp dữ liệu', () => {
  it('chỉ ADMIN và BGH có quyền report:bgh; GV/HS/PH bị chặn', () => {
    expect(hasPermission([ROLES.ADMIN], 'report:bgh')).toBe(true);
    expect(hasPermission([ROLES.BGH], 'report:bgh')).toBe(true);
    expect(hasPermission([ROLES.GV], 'report:bgh')).toBe(false);
    expect(hasPermission([ROLES.HS], 'report:bgh')).toBe(false);
    expect(hasPermission([ROLES.PH], 'report:bgh')).toBe(false);
  });

  it('khai báo route GET /reports/bgh với permission report:bgh', () => {
    const mod = dashboardModule({ dashboardService: {} });
    const route = mod.routes.find((r) => r.method === 'get' && r.path === '/reports/bgh');
    expect(route).toBeDefined();
    expect(route.permission).toBe('report:bgh');
    expect(route.schemas.query.safeParse({}).success).toBe(true);
    expect(route.schemas.query.safeParse({ semesterId: 'khong-phai-uuid' }).success).toBe(false);
  });

  it('tính toán đúng tỷ lệ nộp/khóa sổ và map dữ liệu lớp/môn từ SQL', async () => {
    const semId = '01950000-0000-7000-8000-000000000050';
    const pool = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            { status: 'DRAFT', total: 1 },
            { status: 'SUBMITTED', total: 1 },
            { status: 'APPROVED', total: 1 },
            { status: 'LOCKED', total: 2 },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              class_id: '01950000-0000-7000-8000-000000000030',
              class_name: '10A1',
              grade_level: 10,
              total: 5,
              draft: 1,
              submitted: 1,
              approved: 1,
              locked: 2,
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              subject_id: '01950000-0000-7000-8000-000000000040',
              subject_code: 'MATH',
              subject_name: 'Toán',
              gradebook_count: 2,
              avg_score: '8.25',
            },
          ],
        }),
    };
    const svc = createDashboardService({ dashboardRepository: createDashboardRepository(pool) });
    const report = await svc.bghReport({ semesterId: semId });

    expect(report.semesterId).toBe(semId);
    expect(report.gradebooksByStatus).toEqual({ DRAFT: 1, SUBMITTED: 1, APPROVED: 1, LOCKED: 2 });
    expect(report.submissionRate).toEqual({
      total: 5,
      submittedOrBeyond: 4,
      locked: 2,
      percentSubmitted: 80,
      percentLocked: 40,
    });
    expect(report.byClass[0]).toMatchObject({ className: '10A1', locked: 2 });
    expect(report.bySubject[0]).toMatchObject({ subjectCode: 'MATH', avgScore: 8.25 });
  });
});

describe('PBI-45: POST /gradebooks/lock-all RBAC & khóa hàng loạt', () => {
  const actor = { id: '01950000-0000-7000-8000-000000000001', roles: ['BGH'] };
  const semesterId = '01950000-0000-7000-8000-000000000050';

  it('chỉ ADMIN và BGH có quyền gradebook:lock-all; GV/HS/PH bị chặn', () => {
    expect(hasPermission([ROLES.ADMIN], 'gradebook:lock-all')).toBe(true);
    expect(hasPermission([ROLES.BGH], 'gradebook:lock-all')).toBe(true);
    expect(hasPermission([ROLES.GV], 'gradebook:lock-all')).toBe(false);
    expect(hasPermission([ROLES.HS], 'gradebook:lock-all')).toBe(false);
    expect(hasPermission([ROLES.PH], 'gradebook:lock-all')).toBe(false);
  });

  it('khai báo route POST /lock-all đứng trước route :id và yêu cầu semesterId UUID', () => {
    const mod = gradebooksModule({ gradebooksService: {} });
    const lockAllIdx = mod.routes.findIndex((r) => r.method === 'post' && r.path === '/lock-all');
    const getByIdIdx = mod.routes.findIndex((r) => r.method === 'get' && r.path === '/:id');
    expect(lockAllIdx).toBeGreaterThan(-1);
    expect(lockAllIdx).toBeLessThan(getByIdIdx);
    const route = mod.routes[lockAllIdx];
    expect(route.permission).toBe('gradebook:lock-all');
    expect(route.schemas.body.safeParse({ semesterId }).success).toBe(true);
    expect(route.schemas.body.safeParse({}).success).toBe(false);
  });

  it('khóa hàng loạt toàn bộ sổ APPROVED trong học kỳ và ghi Audit Log', async () => {
    const lockedIds = [
      '01950000-0000-7000-8000-000000000101',
      '01950000-0000-7000-8000-000000000102',
    ];
    const repo = { lockAllApprovedBySemester: vi.fn().mockResolvedValue(lockedIds) };
    const catalogRepository = { findSemester: vi.fn().mockResolvedValue({ id: semesterId }) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const svc = createGradebooksService({
      pool: createMockPool(),
      gradebooksRepository: repo,
      catalogRepository,
      audit,
    });

    const res = await svc.lockAll(actor, { semesterId });

    expect(res).toEqual({ semesterId, lockedCount: 2, gradebookIds: lockedIds });
    expect(repo.lockAllApprovedBySemester).toHaveBeenCalledWith(semesterId, expect.anything());
    expect(audit.record).toHaveBeenCalledWith(
      actor,
      'GRADEBOOK_LOCK_ALL',
      expect.objectContaining({
        entity: 'semesters',
        entityId: semesterId,
        after: { lockedCount: 2, gradebookIds: lockedIds },
      }),
      expect.anything(),
    );
  });

  it('ném lỗi 404 khi học kỳ không tồn tại', async () => {
    const repo = { lockAllApprovedBySemester: vi.fn() };
    const catalogRepository = { findSemester: vi.fn().mockResolvedValue(null) };
    const audit = { record: vi.fn() };
    const svc = createGradebooksService({
      pool: createMockPool(),
      gradebooksRepository: repo,
      catalogRepository,
      audit,
    });

    await expect(svc.lockAll(actor, { semesterId })).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    expect(repo.lockAllApprovedBySemester).not.toHaveBeenCalled();
  });
});

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/pbi36-soft-delete-locking.test.js
 * Vai trò: Kiểm Thử Tự Động PBI-36 (Soft Delete & Optimistic Locking)
 * Kiến trúc: Clean Architecture - Unit Test Suite
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 04/12/2026
 * Cập nhật: Nhóm HTQLLH / Codex, 13/12/2026, cô lập dữ liệu cho các ca unit test.
 * ==============================================================================
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import { pool } from '../config/db.js';
import { StudentRepository, normalizeStudentStatus } from '../repositories/StudentRepository.js';
import { StudentService } from '../services/StudentService.js';
import { StudentController } from '../controllers/StudentController.js';

/**
 * Chọn kho nhớ dự phòng vốn có của repository cho ca unit test hiện tại.
 * @param {import('node:test').TestContext} context - Phiên kiểm thử tự khôi phục truy vấn khi kết thúc ca.
 * @returns {void}
 */
function useInMemoryStudents(context) {
  // Thay điểm vào PostgreSQL trong ca này để thao tác xóa/sửa chỉ dùng dữ liệu mẫu trong bộ nhớ.
  context.mock.method(pool, 'query', async () => null);
}

describe('PBI-36: Soft Delete & Optimistic Locking Tests', () => {
  test('Soft Delete ẩn học sinh khỏi findAll/findById nhưng vẫn khôi phục được qua restoreById', async (context) => {
    useInMemoryStudents(context);
    const repo = new StudentRepository();
    const before = await repo.findById('HS005');
    assert.ok(before, 'HS005 phải tồn tại trước khi xóa mềm');

    // Thực hiện xóa mềm
    const softDeleted = await repo.deleteById('HS005');
    assert.ok(softDeleted.deleted_at, 'deleted_at phải được gán timestamp');
    assert.strictEqual(softDeleted.status, 'INACTIVE');

    // Học sinh đã xóa mềm không còn xuất hiện trong truy vấn hoạt động
    const afterFind = await repo.findById('HS005');
    assert.strictEqual(afterFind, null);

    // Khôi phục học sinh
    const restored = await repo.restoreById('HS005');
    assert.strictEqual(restored.deleted_at, null);
    assert.strictEqual(restored.status, 'ACTIVE');

    const afterRestore = await repo.findById('HS005');
    assert.ok(afterRestore, 'HS005 phải tìm thấy lại sau khi khôi phục');
  });

  test('Optimistic Locking cho phép update khi đúng version và chặn 409 khi version cũ', async (context) => {
    useInMemoryStudents(context);
    const repo = new StudentRepository();
    const current = await repo.findById('HS004');
    const v1 = current.version || 1;

    // Lần 1: Đúng version -> thành công và tăng version
    const updated = await repo.update('HS004', {
      ...current,
      parentPhone: '0999888777',
      version: v1,
    });
    assert.strictEqual(updated.version, v1 + 1);

    // Lần 2: Gửi lại version cũ (v1) -> phải ném OPTIMISTIC_LOCK_CONFLICT (409)
    await assert.rejects(
      async () => {
        await repo.update('HS004', {
          ...current,
          parentPhone: '0911222333',
          version: v1,
        });
      },
      (err) => err.code === 'OPTIMISTIC_LOCK_CONFLICT' && err.statusCode === 409
    );
  });

  test('StudentController.updateStudent trả về HTTP 409 khi gặp xung đột Optimistic Locking', async () => {
    const conflictErr = new Error('Xung đột phiên bản');
    conflictErr.code = 'OPTIMISTIC_LOCK_CONFLICT';
    conflictErr.statusCode = 409;

    const controller = new StudentController({
      studentService: {
        updateStudent: async () => {
          throw conflictErr;
        },
      },
    });

    let statusCode = null;
    let jsonBody = null;
    const req = { params: { id: 'HS004' }, body: { version: 1 }, gvcnClassName: null };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        jsonBody = body;
        return this;
      },
    };

    await controller.updateStudent(req, res);
    assert.strictEqual(statusCode, 409);
    assert.strictEqual(jsonBody.code, 'OPTIMISTIC_LOCK_CONFLICT');
  });

  test('StudentController.createStudent và updateStudent trả về cấu trúc chuẩn { success: true, data } đồng nhất với Frontend', async () => {
    // Tạo mock StudentService trả về bản ghi học sinh đã tạo/cập nhật
    const mockStudent = { id: 'HS006', fullName: 'Trần Minh Khôi', className: '10A2', status: 'INACTIVE', version: 2 };
    const controller = new StudentController({
      studentService: {
        createStudent: async () => mockStudent,
        updateStudent: async () => mockStudent,
      },
    });

    let statusCode = 200;
    let jsonBody = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        jsonBody = body;
        return this;
      },
    };

    // 1. Kiểm tra createStudent trả về HTTP 201 kèm { success: true, data }
    await controller.createStudent({ body: { id: 'HS006', fullName: 'Trần Minh Khôi' }, user: { role: 'BGH' } }, res);
    assert.strictEqual(statusCode, 201);
    assert.strictEqual(jsonBody.success, true);
    assert.deepStrictEqual(jsonBody.data, mockStudent);

    // 2. Kiểm tra updateStudent trả về HTTP 200 kèm { success: true, data } (khắc phục lỗi thành công nhưng báo thất bại)
    statusCode = 200;
    jsonBody = null;
    await controller.updateStudent({ params: { id: 'HS006' }, body: { status: 'inactive' }, user: { role: 'BGH' } }, res);
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(jsonBody.success, true);
    assert.deepStrictEqual(jsonBody.data, mockStudent);
  });

  test('StudentRepository chuẩn hóa status chữ thường ("inactive"/"active") thành IN HOA ("INACTIVE"/"ACTIVE") và lọc chính xác', async (context) => {
    useInMemoryStudents(context);
    assert.strictEqual(normalizeStudentStatus('inactive'), 'INACTIVE');
    assert.strictEqual(normalizeStudentStatus('NghiHoc'), 'INACTIVE');
    assert.strictEqual(normalizeStudentStatus('active'), 'ACTIVE');

    const repo = new StudentRepository();
    const service = new StudentService({ studentRepo: repo });
    const before = await repo.findById('HS002');
    assert.ok(before, 'HS002 phải tồn tại trong kho dữ liệu mẫu');

    // Cập nhật trạng thái từ chữ thường 'inactive' của Frontend (không gửi version)
    const updated = await service.updateStudent('HS002', { status: 'inactive' }, { userId: 'U_BGH', role: 'BGH' });
    assert.strictEqual(updated.status, 'INACTIVE');

    // Lọc danh sách theo trạng thái INACTIVE phải tìm thấy HS002
    const inactiveList = await repo.findPaginated({ page: 1, limit: 20, status: 'INACTIVE' });
    assert.ok(
      inactiveList.data.some((s) => (s.student_code || s.studentCode) === 'HS002'),
      'HS002 sau khi đổi sang nghỉ học phải xuất hiện trong bộ lọc status=INACTIVE'
    );

    // Khôi phục lại trạng thái ACTIVE để giữ nguyên dữ liệu mẫu cho các test khác
    const reverted = await service.updateStudent('HS002', { status: 'active' }, { userId: 'U_BGH', role: 'BGH' });
    assert.strictEqual(reverted.status, 'ACTIVE');
  });
});

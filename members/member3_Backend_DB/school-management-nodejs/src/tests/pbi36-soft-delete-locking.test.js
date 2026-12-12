/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/pbi36-soft-delete-locking.test.js
 * Vai trò: Kiểm Thử Tự Động PBI-36 (Soft Delete & Optimistic Locking)
 * Kiến trúc: Clean Architecture - Unit Test Suite
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 04/12/2026
 * ==============================================================================
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import { StudentRepository } from '../repositories/StudentRepository.js';
import { StudentController } from '../controllers/StudentController.js';

describe('PBI-36: Soft Delete & Optimistic Locking Tests', () => {
  test('Soft Delete ẩn học sinh khỏi findAll/findById nhưng vẫn khôi phục được qua restoreById', async () => {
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

  test('Optimistic Locking cho phép update khi đúng version và chặn 409 khi version cũ', async () => {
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
});

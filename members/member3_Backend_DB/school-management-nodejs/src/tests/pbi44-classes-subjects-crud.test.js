/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/pbi44-classes-subjects-crud.test.js
 * Vai trò: Kiểm Thử Tự Động PBI-44 (CRUD Lớp học & Môn học qua Constructor DI)
 * Kiến trúc: Clean Architecture - Unit Test Suite
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 04/12/2026
 * ==============================================================================
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import { ClassService } from '../services/ClassService.js';
import { SubjectService } from '../services/SubjectService.js';

describe('PBI-44: CRUD Lớp học & Môn học (Constructor DI)', () => {
  test('ClassService hỗ trợ tạo, cập nhật, xóa lớp học và ném 404 khi không tìm thấy', async () => {
    const store = [{ id: 1, class_name: '10A1', grade_level: 10 }];
    const classService = new ClassService({
      userRepo: {},
      classRepo: {
        findAll: async () => store,
        create: async (d) => {
          const item = { id: 2, class_name: d.className, grade_level: d.gradeLevel };
          store.push(item);
          return item;
        },
        update: async (id, d) => {
          const item = store.find((c) => c.id === Number(id));
          if (!item) return null;
          item.class_name = d.className || item.class_name;
          return item;
        },
        deleteById: async (id) => {
          const idx = store.findIndex((c) => c.id === Number(id));
          if (idx === -1) return null;
          return store.splice(idx, 1)[0];
        },
      },
    });

    const created = await classService.createClass({ className: '10A4', gradeLevel: 10 });
    assert.strictEqual(created.class_name, '10A4');

    const updated = await classService.updateClass(2, { className: '10A5' });
    assert.strictEqual(updated.class_name, '10A5');

    const deleted = await classService.deleteClass(2);
    assert.strictEqual(deleted.class_name, '10A5');

    await assert.rejects(() => classService.deleteClass(999), (err) => err.status === 404);
  });

  test('SubjectService hỗ trợ tạo, cập nhật, xóa môn học và ném 404 khi không tìm thấy', async () => {
    const store = [{ id: 1, code: 'TOAN', name: 'Toán', credits: 4 }];
    const subjectService = new SubjectService({
      subjectRepo: {
        findAll: async () => store,
        create: async (d) => {
          const item = { id: 2, ...d };
          store.push(item);
          return item;
        },
        update: async (id, d) => {
          const item = store.find((s) => s.id === Number(id));
          if (!item) return null;
          Object.assign(item, d);
          return item;
        },
        deleteById: async (id) => {
          const idx = store.findIndex((s) => s.id === Number(id));
          if (idx === -1) return null;
          return store.splice(idx, 1)[0];
        },
      },
    });

    const created = await subjectService.createSubject({ code: 'TIN', name: 'Tin học', credits: 2 });
    assert.strictEqual(created.code, 'TIN');

    const updated = await subjectService.updateSubject(2, { name: 'Tin học ứng dụng', credits: 3 });
    assert.strictEqual(updated.name, 'Tin học ứng dụng');

    const deleted = await subjectService.deleteSubject(2);
    assert.strictEqual(deleted.code, 'TIN');

    await assert.rejects(() => subjectService.updateSubject(999, { name: 'X' }), (err) => err.status === 404);
  });
});

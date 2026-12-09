/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/pbi48-58-71-74.test.js
 * Vai trò: Kiểm Thử Tự Động cho PBI-48, PBI-58, PBI-72, PBI-73, PBI-74
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 09/12/2026
 * ==============================================================================
 */

import { test, describe } from 'node:test';
import assert from 'node:assert';
import { GradeBookService } from '../services/GradeBookService.js';
import { StudentService } from '../services/StudentService.js';
import { uploadToBlobStorage } from '../utils/blobStorage.js';
import { AiAssistantService } from '../services/AiAssistantService.js';
import { RedisCacheAdapter } from '../utils/redisCache.js';

describe('PBI-48: Tổng kết Cả Năm (HK1 + 2*HK2)/3 & Xếp loại Thông tư 22', () => {
  test('Tính đúng ĐTB môn cả năm theo công thức (HK1 + 2*HK2)/3', () => {
    assert.strictEqual(GradeBookService.calculateAnnualSubjectScore(7.0, 8.5), 8.0);
    assert.strictEqual(GradeBookService.calculateAnnualSubjectScore(6.2, 7.1), 6.8);
    assert.strictEqual(GradeBookService.calculateAnnualSubjectScore(null, null), null);
  });

  test('evaluateTT22AcademicRank xét đúng cả điểm số lẫn môn nhận xét Đ/CĐ', () => {
    assert.strictEqual(
      GradeBookService.evaluateTT22AcademicRank({
        scoreSubjects: [8.5, 8.2, 8.0, 8.4, 9.0, 8.1, 7.0],
        commentSubjects: ['Đ', 'Đ'],
      }),
      'Tốt'
    );
    // Nếu có 1 môn nhận xét CĐ thì không thể đạt Tốt/Khá -> Đạt
    assert.strictEqual(
      GradeBookService.evaluateTT22AcademicRank({
        scoreSubjects: [8.5, 8.2, 8.0, 8.4, 9.0, 8.1, 7.0],
        commentSubjects: ['Đ', 'CĐ'],
      }),
      'Đạt'
    );
    // Nếu có 2 môn nhận xét CĐ -> Chưa đạt
    assert.strictEqual(
      GradeBookService.evaluateTT22AcademicRank({
        scoreSubjects: [8.5, 8.2, 8.0, 8.4, 9.0, 8.1, 7.0],
        commentSubjects: ['CĐ', 'CĐ'],
      }),
      'Chưa đạt'
    );
  });

  test('getAnnualSummary tổng hợp HK1 + HK2 qua Constructor DI', async () => {
    const svc = new GradeBookService({
      gradeBookRepo: {
        findByClassNameAndSemester: async (_cls, sem) =>
          sem === 'HK1'
            ? [
                { student_code: 'HS001', student_name: 'An', class_name: '10A1', subject_name: 'Toán', average_score: 7.0 },
                { student_code: 'HS001', student_name: 'An', class_name: '10A1', subject_name: 'GDTC', evaluation_mode: 'COMMENT', grade_letter: 'Đ' },
              ]
            : [
                { student_code: 'HS001', student_name: 'An', class_name: '10A1', subject_name: 'Toán', average_score: 8.5 },
                { student_code: 'HS001', student_name: 'An', class_name: '10A1', subject_name: 'GDTC', evaluation_mode: 'COMMENT', grade_letter: 'Đ' },
              ],
      },
    });
    const res = await svc.getAnnualSummary('10A1', '2024-2025');
    assert.strictEqual(res.length, 1);
    assert.strictEqual(res[0].annualGpa, 8.0);
    assert.strictEqual(res[0].tt22Rank, 'Tốt');
  });
});

describe('PBI-58: Kết chuyển Lên lớp & Chuyển lớp hàng loạt', () => {
  test('promoteStudents cập nhật lớp mới cho danh sách học sinh và ghi Audit Log', async () => {
    const db = new Map([
      ['HS001', { student_code: 'HS001', full_name: 'An', class_name: '10A1', version: 1 }],
      ['HS002', { student_code: 'HS002', full_name: 'Bình', class_name: '10A1', version: 1 }],
    ]);
    const logs = [];
    const svc = new StudentService({
      studentRepo: {
        findById: async (code) => db.get(code) || null,
        update: async (code, data) => {
          const updated = { ...db.get(code), class_name: data.className, version: 2 };
          db.set(code, updated);
          return updated;
        },
      },
      auditLogger: { log: (entry) => logs.push(entry) },
    });

    const result = await svc.promoteStudents({
      studentCodes: ['HS001', 'HS002'],
      targetClassName: '11A1',
      actor: { username: 'bgh', role: 'BGH' },
    });

    assert.strictEqual(result.updatedCount, 2);
    assert.strictEqual(db.get('HS001').class_name, '11A1');
    assert.strictEqual(logs.length, 2);
  });
});

describe('PBI-72 / 73 / 74: Blob Storage, Gemini AI TT22 & Redis Cache Adapters', () => {
  test('uploadToBlobStorage trả metadata hợp lệ ở chế độ local-fallback', async () => {
    const res = await uploadToBlobStorage({ filename: 'avatars/hs001.png', content: 'demo' });
    assert.strictEqual(res.provider, 'local-fallback');
    assert.strictEqual(res.pathname, 'avatars/hs001.png');
    assert.strictEqual(res.size, 4);
  });

  test('AiAssistantService trả lời quy chế TT22 và gợi ý nhận xét', async () => {
    const ai = new AiAssistantService();
    const res = await ai.askAssistant({
      prompt: 'Gợi ý nhận xét học bạ',
      studentContext: { gpa: 8.6, conductRank: 'Tốt' },
    });
    assert.ok(res.reply.includes('8.6'));
    assert.strictEqual(res.provider, 'tt22-rule-engine');
  });

  test('RedisCacheAdapter lưu, đọc và xóa cache với TTL fallback', async () => {
    const cache = new RedisCacheAdapter();
    await cache.set('test:key', { ok: 1 }, 30);
    assert.deepStrictEqual(await cache.get('test:key'), { ok: 1 });
    await cache.del('test:key');
    assert.strictEqual(await cache.get('test:key'), null);
  });
});

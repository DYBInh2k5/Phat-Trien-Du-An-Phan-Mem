/**
 * Kiểm thử luồng lịch thi và rèn luyện qua Controller → Service → Repository.
 * Kiến trúc: kiểm thử tích hợp tầng giao tiếp và ứng dụng, dùng kho giả.
 * Tác giả: nhóm Backend HTQLLH. Ngày tạo: 03/12/2026. Jira: KAN-192 (PBI-75).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConductRecordController } from '../controllers/ConductRecordController.js';
import { ExamController } from '../controllers/ExamController.js';
import { ConductRecordService } from '../services/ConductRecordService.js';
import { ExamService } from '../services/ExamService.js';
import { StudentService } from '../services/StudentService.js';

test('Lịch thi dùng lớp của tài khoản đã xác thực thay cho bộ lọc phía khách', async () => {
  const studentService = new StudentService({
    studentRepo: {
      async findByAccountFullName(id) {
        assert.equal(id, 9);
        return { student_code: 'HS009', class_name: '10A1' };
      },
    },
  });
  const exams = [{ id: 1, class_name: '10A1' }];
  const examService = new ExamService({
    examRepo: {
      async findAll(filters) {
        assert.equal(filters.className, '10A1');
        return exams;
      },
    },
  });
  const controller = new ExamController({ studentService, examService });
  const req = { user: { id: 9, role: 'HS' }, query: { className: '10A2' } };
  const res = {
    status(code) {
      assert.equal(code, 200);
      return this;
    },
    json(body) {
      return body;
    },
  };

  const body = await controller.getExams(req, res);
  assert.deepEqual(body.data, exams);
});

test('Nhật ký rèn luyện giữ tra cứu dự phòng theo username của học sinh', async () => {
  const studentRepo = {
    async findByAccountFullName() {
      return null;
    },
    async findByStudentCode(code) {
      assert.equal(code, 'HS009');
      return { student_code: code };
    },
  };
  const records = [{ id: 1, student_code: 'HS009' }];
  const conductRecordService = new ConductRecordService({
    studentRepo,
    conductRecordRepo: {
      async findByStudentCode(code) {
        assert.equal(code, 'HS009');
        return records;
      },
      async getSummaryByStudent() {
        return {};
      },
    },
  });
  const controller = new ConductRecordController({
    studentService: new StudentService({ studentRepo }),
    conductRecordService,
  });
  const req = { user: { id: 9, username: 'hs009', role: 'HS' }, query: { studentCode: 'HS010' } };
  const res = {
    status(code) {
      assert.equal(code, 200);
      return this;
    },
    json(body) {
      return body;
    },
  };

  const body = await controller.getRecords(req, res);
  assert.deepEqual(body.data, records);
});

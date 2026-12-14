/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/pbi95-teaching-assignments.test.js
 * Vai trò: Kiểm thử đơn vị phân quyền liên thông Teaching Assignments (PBI-95)
 * Kiến trúc: Node.js Built-in Test Runner (node:test + node:assert/strict)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * ==============================================================================
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { TeachingAssignmentService } from '../services/TeachingAssignmentService.js';
import { GradeBookController } from '../controllers/GradeBookController.js';
import { AttendanceController } from '../controllers/AttendanceController.js';
import { ScheduleService } from '../services/ScheduleService.js';

/** Tạo mock Response kiểu Express */
function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

/** Tạo mock Repository cho teaching_assignments */
function createMockRepo(initial = []) {
  const rows = [...initial];
  return {
    async findAll(filters = {}) {
      return rows.filter((r) => {
        if (filters.teacherId != null && Number(r.teacher_id) !== Number(filters.teacherId)) return false;
        if (filters.className && r.class_name !== filters.className) return false;
        if (filters.subjectName && r.subject_name !== filters.subjectName) return false;
        return true;
      });
    },
    async findByTeacher(teacherId) {
      return rows.filter((r) => Number(r.teacher_id) === Number(teacherId));
    },
    async upsert(data) {
      const idx = rows.findIndex(
        (r) => r.class_name === data.className && r.subject_name === data.subjectName
      );
      const row = {
        id: idx >= 0 ? rows[idx].id : rows.length + 1,
        teacher_id: Number(data.teacherId),
        teacher_name: data.teacherName,
        class_name: data.className,
        subject_name: data.subjectName,
        semester: data.semester || 'HK1',
        school_year: data.schoolYear || '2024-2025',
      };
      if (idx >= 0) rows[idx] = row;
      else rows.push(row);
      return row;
    },
    async deleteById(id) {
      const idx = rows.findIndex((r) => Number(r.id) === Number(id));
      if (idx >= 0) {
        rows.splice(idx, 1);
        return 1;
      }
      return 0;
    },
  };
}

test('PBI-95: TeachingAssignmentService nhóm đúng lớp/môn và kiểm tra isTeacherAssigned', async () => {
  const repo = createMockRepo([
    { id: 1, teacher_id: 10, teacher_name: 'Nguyễn Văn An', class_name: '10A1', subject_name: 'Toán', semester: 'HK1', school_year: '2024-2025' },
    { id: 2, teacher_id: 10, teacher_name: 'Nguyễn Văn An', class_name: '10A2', subject_name: 'Toán', semester: 'HK1', school_year: '2024-2025' },
  ]);
  const service = new TeachingAssignmentService({ teachingAssignmentRepo: repo });

  const scope = await service.getTeacherScope(10);
  assert.deepEqual(scope.classNames, ['10A1', '10A2']);
  assert.deepEqual(scope.subjectsByClass['10A1'], ['Toán']);
  assert.equal(await service.isTeacherAssigned(10, '10A1', 'Toán'), true);
  assert.equal(await service.isTeacherAssigned(10, '10A1', 'Ngữ văn'), false);
  assert.equal(await service.isTeacherAssigned(10, '12A1', 'Toán'), false);
});

test('PBI-95: GradeBookController chặn GVBM xem/nhập lớp hoặc môn ngoài phân công', async () => {
  const repo = createMockRepo([
    { id: 1, teacher_id: 10, teacher_name: 'Nguyễn Văn An', class_name: '10A1', subject_name: 'Toán', semester: 'HK1', school_year: '2024-2025' },
  ]);
  const taService = new TeachingAssignmentService({ teachingAssignmentRepo: repo });
  const gradeBookService = {
    async getGradebookPageData() {
      return {
        subjects: [{ id: 'TOAN', name: 'Toán' }, { id: 'VAN', name: 'Ngữ văn' }],
        grades: [
          { class_name: '10A1', subject_name: 'Toán' },
          { class_name: '10A1', subject_name: 'Ngữ văn' },
        ],
      };
    },
    async saveGrade() {
      return { ok: true };
    },
  };

  const controller = new GradeBookController({ gradeBookService, teachingAssignmentService: taService });

  // Lớp không được phân công → 403
  const resDenied = createMockRes();
  await controller.getPageData({ user: { id: 10, role: 'GV' }, query: { className: '12A1' } }, resDenied);
  assert.equal(resDenied.statusCode, 403);
  assert.equal(resDenied.body.code, 'GV_SCOPE_VIOLATION');

  // Lớp được phân công → chỉ trả môn Toán
  const resOk = createMockRes();
  await controller.getPageData({ user: { id: 10, role: 'GV' }, query: { className: '10A1', semester: 'HK1', schoolYear: '2024-2025' } }, resOk);
  assert.equal(resOk.statusCode, 200);
  assert.deepEqual(resOk.body.subjects.map((s) => s.name), ['Toán']);
  assert.deepEqual(resOk.body.grades.map((g) => g.subject_name), ['Toán']);

  // Lưu điểm môn Ngữ văn → 403
  const resSaveDenied = createMockRes();
  await controller.saveGrades(
    { user: { id: 10, role: 'GV', username: 'gv.an' }, body: { className: '10A1', subjectName: 'Ngữ văn' } },
    resSaveDenied
  );
  assert.equal(resSaveDenied.statusCode, 403);
});

test('PBI-95: AttendanceController chặn GVBM điểm danh lớp/môn ngoài phân công', async () => {
  const repo = createMockRepo([
    { id: 1, teacher_id: 10, teacher_name: 'Nguyễn Văn An', class_name: '10A1', subject_name: 'Toán', semester: 'HK1', school_year: '2024-2025' },
  ]);
  const taService = new TeachingAssignmentService({ teachingAssignmentRepo: repo });
  const attendanceService = {
    async saveAllAttendance(records) {
      return records;
    },
    async getAttendance() {
      return [];
    },
  };
  const controller = new AttendanceController({ attendanceService, teachingAssignmentService: taService });

  const resDenied = createMockRes();
  await controller.saveAttendance(
    {
      user: { id: 10, role: 'GV', username: 'gv.an' },
      body: { className: '10A1', attDate: '2026-12-14', period: 1, subjectName: 'Vật lý', entries: [{ studentCode: 'HS001', status: 'PRESENT' }] },
    },
    resDenied
  );
  assert.equal(resDenied.statusCode, 403);
  assert.equal(resDenied.body.code, 'GV_SCOPE_VIOLATION');
});

test('PBI-95: ScheduleService lọc lịch GVBM khớp chặt với teaching_assignments', async () => {
  const repo = createMockRepo([
    { id: 1, teacher_id: 10, teacher_name: 'Nguyễn Văn An', class_name: '10A1', subject_name: 'Toán', semester: 'HK1', school_year: '2024-2025' },
  ]);
  const taService = new TeachingAssignmentService({ teachingAssignmentRepo: repo });
  const scheduleRepo = {
    async findByTeacherAndWeek() {
      return [
        { id: 1, class_id: '10A1', week_start: '2026-12-14', day_of_week: 1, period: 1, subject_name: 'Toán', teacher_name: 'Nguyễn Văn An', room: 'P101' },
        { id: 2, class_id: '11B1', week_start: '2026-12-14', day_of_week: 1, period: 2, subject_name: 'Toán', teacher_name: 'Nguyễn Văn An', room: 'P201' },
      ];
    },
    async findTemplatesByTeacher() {
      return [
        { id: 1, class_id: '10A1', day_of_week: 1, period: 1, subject_name: 'Toán', teacher_name: 'Nguyễn Văn An', room: 'P101' },
        { id: 2, class_id: '11B1', day_of_week: 1, period: 2, subject_name: 'Toán', teacher_name: 'Nguyễn Văn An', room: 'P201' },
      ];
    },
  };
  const service = new ScheduleService({ scheduleRepo, classRepo: {}, subjectRepo: {}, teachingAssignmentService: taService });

  const pageData = await service.getTeacherSchedulePageData('Nguyễn Văn An (GV Toán)', '2026-12-14', 10);
  assert.equal(pageData.slots.length, 1);
  assert.equal(pageData.slots[0].classId, '10A1');

  const templates = await service.getTemplatesByTeacher('Nguyễn Văn An (GV Toán)', 10);
  assert.equal(templates.length, 1);
  assert.equal(templates[0].class_id, '10A1');
});

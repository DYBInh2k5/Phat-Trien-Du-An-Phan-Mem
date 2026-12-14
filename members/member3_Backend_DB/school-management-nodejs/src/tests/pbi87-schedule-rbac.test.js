/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/pbi87-schedule-rbac.test.js
 * Vai trò: Kiểm thử phân quyền phạm vi Thời khóa biểu theo vai trò (GVBM, GVCN, HS/PH, BGH)
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 12/12/2026
 * Cập nhật 13/12/2026, Nhóm HTQLLH / Codex: phạm vi lịch tuần và giao dạy môn khác.
 * ==============================================================================
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ScheduleService } from '../services/ScheduleService.js';
import { ScheduleController } from '../controllers/ScheduleController.js';

/**
 * Tạo mock Response Express để bắt status và JSON payload trả về.
 */
function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('PBI-87: Phân quyền phạm vi Thời khóa biểu (GVBM / GVCN / HS / BGH)', () => {
  const mockScheduleRepo = {
    async findTemplatesByTeacher(teacherUserId) {
      assert.equal(teacherUserId, 42);
      return [
        { id: 1, class_id: '10A1', day_of_week: 1, period: 1, subject_name: 'Toán', teacher_name: 'Nguyễn Văn An', room: 'P.101' },
      ];
    },
    async findTemplatesByClass(classId) {
      return [
        { id: 1, class_id: classId, day_of_week: 1, period: 1, subject_name: 'Toán', teacher_name: 'Nguyễn Văn An', room: 'P.101' },
        { id: 2, class_id: classId, day_of_week: 1, period: 3, subject_name: 'Ngữ văn', teacher_name: 'Trần Thị Mai', room: 'P.101' },
      ];
    },
    async findByTeacherAndWeek(teacherUserId, weekStart) {
      assert.equal(teacherUserId, 42);
      assert.equal(weekStart, '2026-12-07');
      return [
        { id: 1, class_id: '10A1', week_start: '2026-12-07', day_of_week: 1, period: 1, subject_name: 'Toán', teacher_name: 'Nguyễn Văn An', room: 'P.101' },
        { id: 3, class_id: '10A2', week_start: '2026-12-07', day_of_week: 3, period: 5, subject_name: 'Tiếng Anh', teacher_name: 'Nguyễn Văn An', room: 'P.102' },
      ];
    },
    async findByClassAndWeek(classId) {
      return [
        { id: 1, class_id: classId, week_start: '2026-12-07', day_of_week: 1, period: 1, subject_name: 'Toán', teacher_name: 'Nguyễn Văn An', room: 'P.101' },
      ];
    },
    async findByWeek() {
      return [
        { id: 1, class_id: '10A1', week_start: '2026-12-07', day_of_week: 1, period: 1, subject_name: 'Toán', teacher_name: 'Nguyễn Văn An', room: 'P.101' },
        { id: 2, class_id: '10A2', week_start: '2026-12-07', day_of_week: 1, period: 2, subject_name: 'Ngữ văn', teacher_name: 'Trần Thị Mai', room: 'P.102' },
      ];
    },
    async findTeachers() {
      return [{ id: 42, full_name: 'Nguyễn Văn An', username: 'gv-an' }];
    },
  };

  const service = new ScheduleService({
    scheduleRepo: mockScheduleRepo,
    classRepo: { async findAll() { return [{ class_name: '10A1' }, { class_name: '10A2' }]; } },
    subjectRepo: { async findAll() { return [{ code: 'TOAN', name: 'Toán' }]; } },
  });
  const controller = new ScheduleController({ scheduleService: service });

  it('GVBM (GV) chỉ xem được lịch giảng dạy của chính mình, không xem được GV khác', async () => {
    const req = {
      user: { id: 42, role: 'GV', fullName: 'Nguyễn Văn An (GV Toán)' },
      query: { classId: '10A2' },
    };
    const res = createMockRes();
    await controller.getTemplates(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.scope, 'TEACHER');
    assert.equal(res.body.templates.length, 1);
    assert.equal(res.body.templates[0].teacher_name, 'Nguyễn Văn An');
  });

  it('GVBM gọi GET /api/schedules không bị lộ allWeekSlots của giáo viên khác', async () => {
    const req = {
      user: { id: 42, role: 'GV', fullName: 'Nguyễn Văn An (GV Toán)' },
      query: { weekStart: '2026-12-07', classId: '10A2' },
    };
    const res = createMockRes();
    await controller.getSchedulePageData(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.slots.length, 2);
    assert.equal(res.body.allWeekSlots.length, 2);
    assert.equal(res.body.slots[0].teacherName, 'Nguyễn Văn An');
    assert.equal(res.body.slots[1].subjectName, 'Tiếng Anh');
  });

  it('HS, PH và GVCN xem lịch tuần đúng lớp và bị chặn khi yêu cầu lớp khác', async () => {
    const weekStart = '2026-12-07';
    for (const scopedRequest of [
      { user: { role: 'HS' }, ownStudent: { class_name: '10A1' } },
      { user: { role: 'PH' }, parentStudent: { className: '10A1' } },
      { user: { role: 'GVCN' }, gvcnClassName: '10A1' },
    ]) {
      const allowed = createMockRes();
      await controller.getSchedulePageData({ ...scopedRequest, query: { weekStart } }, allowed);
      assert.equal(allowed.statusCode, 200);
      assert.equal(allowed.body.classId, '10A1');
      assert.ok(allowed.body.allWeekSlots.every((slot) => slot.classId === '10A1'));

      const rejected = createMockRes();
      await controller.getSchedulePageData({ ...scopedRequest, query: { weekStart, classId: '10A2' } }, rejected);
      assert.equal(rejected.statusCode, 403);
    }
  });

  it('GVCN bị chặn 403 khi cố xem TKB của lớp khác lớp chủ nhiệm', async () => {
    const req = {
      user: { role: 'GVCN', fullName: 'Lê Minh Châu' },
      gvcnClassName: '10A1',
      query: { classId: '12A1' },
    };
    const res = createMockRes();
    await controller.getTemplates(req, res);

    assert.equal(res.statusCode, 403);
    assert.equal(res.body.success, false);
  });

  it('HS bị chặn 403 khi xem TKB lớp khác, nhưng được xem đúng lớp mình', async () => {
    const reqOther = { user: { role: 'HS', className: '10A1' }, query: { classId: '12A1' } };
    const resOther = createMockRes();
    await controller.getTemplates(reqOther, resOther);
    assert.equal(resOther.statusCode, 403);

    const reqOwn = { user: { role: 'HS', className: '10A1' }, query: { classId: '10A1' } };
    const resOwn = createMockRes();
    await controller.getTemplates(reqOwn, resOwn);
    assert.equal(resOwn.statusCode, 200);
    assert.equal(resOwn.body.scope, 'STUDENT');
  });

  it('BGH được xem toàn bộ TKB các lớp và giáo viên', async () => {
    const req = { user: { role: 'BGH' }, query: { classId: '10A1' } };
    const res = createMockRes();
    await controller.getTemplates(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.scope, 'ALL');
    assert.equal(res.body.templates.length, 2);
  });
});

/** Kiểm thử dịch vụ sổ điểm và cách chọn năm học khi gửi phúc khảo.
 * Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/tests/gradebook.test.js
 * Vai trò: Kịch Bản Kiểm Thử Đơn Vị Phân Hệ Sổ Điểm (GradeBook Unit & Integration Tests)
 * Kiến trúc: Clean Architecture - Tầng Kiểm Thử Chất Lượng (Quality Assurance Layer)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Võ Duy Bình - Lead BA & Dev Team)
 * Ngày cập nhật: 13/11/2026 (Bổ sung kiểm thử UnitOfWork giao dịch và AuditLogger)
 * Mô tả:
 *   - Kiểm tra tính toán điểm trung bình môn (TBM) theo Thông tư 22/2021/TT-BGDĐT.
 *   - Kiểm tra kiểm soát phạm vi truy cập dữ liệu của GVCN (Scope Isolation).
 *   - Kiểm tra ghi vết kiểm toán học vụ qua AuditLogger.
 *   - Kiểm tra tính nguyên tử của giao dịch Unit of Work (ACID Transaction).
 * ==============================================================================
 */
import { pool } from '../config/db.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AuditLogger } from '../utils/AuditLogger.js';
import { UnitOfWork } from '../utils/UnitOfWork.js';
import { GradeBookService } from '../services/GradeBookService.js';
import { Subject } from '../entities/Subject.js';
import { GradeBook } from '../entities/GradeBook.js';

// ============================================================
// Inline resolveEffectiveClassName logic
// (mirrors GradeBookController GVCN scope override)
// ============================================================
const GVCN_NOT_ASSIGNED_SENTINEL = '__NO_CLASS__';

function resolveEffectiveClassName(requestedClassName, gvcnClassName) {
  if (gvcnClassName === GVCN_NOT_ASSIGNED_SENTINEL) {
    const err = new Error('GVCN chưa được phân công lớp chủ nhiệm.');
    err.code = 'GVCN_NOT_ASSIGNED';
    err.status = 403;
    throw err;
  }
  // GVCN with an assigned class always uses their own class (ignore requestedClassName)
  if (gvcnClassName !== null && gvcnClassName !== undefined) {
    return gvcnClassName;
  }
  // BGH (gvcnClassName = null): use requestedClassName as-is
  return requestedClassName;
}

// ============================================================
// Inline saveGrades GVCN scope check
// (mirrors GradeBookController.saveGrades scope check)
// ============================================================
function checkGvcnGradeScope(items, gvcnClassName) {
  if (gvcnClassName === null || gvcnClassName === undefined) return; // BGH
  if (gvcnClassName === GVCN_NOT_ASSIGNED_SENTINEL) {
    const err = new Error('GVCN chưa được phân công lớp chủ nhiệm.');
    err.code = 'GVCN_NOT_ASSIGNED';
    throw err;
  }
  for (const item of items) {
    const itemClass = item.className || item.class_name;
    if (itemClass && itemClass !== gvcnClassName) {
      const err = new Error('GVCN chỉ được nhập điểm lớp chủ nhiệm của mình.');
      err.code = 'GVCN_SCOPE_VIOLATION';
      throw err;
    }
  }
}

// ============================================================
// Inline calculateTBM logic
// (copied directly from GradeBookService.calculateTBM)
// ============================================================
function calculateTBM(gb) {
  const oral = parseFloat(gb.scoreOral || gb.score_oral || 0);
  const m15  = parseFloat(gb.score15m  || gb.score_15m  || 0);
  const h1   = parseFloat(gb.score1Hour|| gb.score_1hour|| 0);
  const mid  = parseFloat(gb.scoreMidTerm  || gb.score_mid_term  || 0);
  const fin  = parseFloat(gb.scoreFinalTerm|| gb.score_final_term|| 0);

  if (oral > 0 && m15 > 0 && h1 > 0 && mid > 0 && fin > 0) {
    const total = oral + m15 + (h1 * 2) + (mid * 2) + (fin * 3);
    const avg   = Math.round((total / 9.0) * 10) / 10;
    gb.averageScore  = avg;
    gb.average_score = avg;

    if      (avg >= 9.0) gb.gradeLetter = 'Xuất sắc';
    else if (avg >= 8.0) gb.gradeLetter = 'Giỏi';
    else if (avg >= 6.5) gb.gradeLetter = 'Khá';
    else if (avg >= 5.0) gb.gradeLetter = 'Trung bình';
    else                 gb.gradeLetter = 'Yếu';
    gb.grade_letter = gb.gradeLetter;
  }
  return gb;
}

// ============================================================
// TESTS – A. resolveEffectiveClassName (GVCN scope override)
// ============================================================
describe('A. resolveEffectiveClassName – GVCN scope override', () => {
  it('GVCN assigned to 10A1: any requestedClassName is overridden to 10A1', () => {
    assert.equal(resolveEffectiveClassName('10A2', '10A1'), '10A1');
    assert.equal(resolveEffectiveClassName('10A3', '10A1'), '10A1');
    assert.equal(resolveEffectiveClassName(null,   '10A1'), '10A1');
  });

  it('BGH (gvcnClassName=null): requestedClassName returned unchanged', () => {
    assert.equal(resolveEffectiveClassName('10A2', null), '10A2');
    assert.equal(resolveEffectiveClassName('10A1', null), '10A1');
    assert.equal(resolveEffectiveClassName(null,   null), null);
  });

  it("gvcnClassName='__NO_CLASS__' → throws 403", () => {
    assert.throws(
      () => resolveEffectiveClassName('10A1', '__NO_CLASS__'),
      (err) => {
        assert.equal(err.code, 'GVCN_NOT_ASSIGNED');
        assert.equal(err.status, 403);
        return true;
      }
    );
  });
});

// ============================================================
// TESTS – B. saveGrades GVCN scope check
// ============================================================
describe('B. saveGrades GVCN scope check', () => {
  it("items=[{className:'10A1'}], gvcnClassName='10A1' → PASS", () => {
    assert.doesNotThrow(() => checkGvcnGradeScope([{ className: '10A1' }], '10A1'));
  });

  it("items=[{className:'10A2'}], gvcnClassName='10A1' → FAIL with GVCN_SCOPE_VIOLATION", () => {
    assert.throws(
      () => checkGvcnGradeScope([{ className: '10A2' }], '10A1'),
      (err) => {
        assert.equal(err.code, 'GVCN_SCOPE_VIOLATION');
        return true;
      }
    );
  });

  it("items=[{className:'10A2'}], gvcnClassName=null (BGH) → PASS", () => {
    assert.doesNotThrow(() => checkGvcnGradeScope([{ className: '10A2' }], null));
  });

  it("items=[{className:'10A1'}], gvcnClassName=undefined (BGH) → PASS", () => {
    assert.doesNotThrow(() => checkGvcnGradeScope([{ className: '10A1' }], undefined));
  });
});

// ============================================================
// TESTS – C. calculateTBM
// ============================================================
describe('C. calculateTBM', () => {
  it('standard scores → correct weighted average', () => {
    // oral=8, 15m=7, 1hour=6, midTerm=6, finalTerm=5
    // total = 8 + 7 + 6*2 + 6*2 + 5*3 = 8+7+12+12+15 = 54
    // avg = Math.round(54/9 * 10)/10 = Math.round(60)/10 = 6.0
    const gb = {
      scoreOral: 8, score15m: 7, score1Hour: 6, scoreMidTerm: 6, scoreFinalTerm: 5,
    };
    const result = calculateTBM(gb);
    const expected = Math.round((8 + 7 + 6 * 2 + 6 * 2 + 5 * 3) / 9 * 10) / 10;
    assert.equal(result.averageScore, expected);
  });

  it('all scores = 0 → averageScore not set (condition oral>0 fails)', () => {
    const gb = {
      scoreOral: 0, score15m: 0, score1Hour: 0, scoreMidTerm: 0, scoreFinalTerm: 0,
    };
    const result = calculateTBM(gb);
    assert.equal(result.averageScore, undefined);
  });

  it('all scores = 10 → averageScore=10.0, gradeLetter=Xuất sắc', () => {
    const gb = {
      scoreOral: 10, score15m: 10, score1Hour: 10, scoreMidTerm: 10, scoreFinalTerm: 10,
    };
    const result = calculateTBM(gb);
    // total = 10+10+20+20+30=90, avg=90/9=10.0
    assert.equal(result.averageScore, 10.0);
    assert.equal(result.gradeLetter, 'Xuất sắc');
  });

  it('all scores = 4 → gradeLetter=Yếu', () => {
    const gb = {
      scoreOral: 4, score15m: 4, score1Hour: 4, scoreMidTerm: 4, scoreFinalTerm: 4,
    };
    const result = calculateTBM(gb);
    // total = 4+4+8+8+12=36, avg=36/9=4.0
    assert.equal(result.gradeLetter, 'Yếu');
  });

  it('scores that result in avg ≥ 8.0 but < 9.0 → gradeLetter=Giỏi', () => {
    // oral=9, 15m=9, 1hour=8, mid=8, fin=8
    // total=9+9+16+16+24=74, avg=74/9≈8.2
    const gb = {
      scoreOral: 9, score15m: 9, score1Hour: 8, scoreMidTerm: 8, scoreFinalTerm: 8,
    };
    const result = calculateTBM(gb);
    assert.ok(result.averageScore >= 8.0 && result.averageScore < 9.0);
    assert.equal(result.gradeLetter, 'Giỏi');
  });

  it('scores that result in avg ≥ 6.5 but < 8.0 → gradeLetter=Khá', () => {
    // oral=7, 15m=7, 1hour=7, mid=7, fin=7
    // total=7+7+14+14+21=63, avg=63/9=7.0
    const gb = {
      scoreOral: 7, score15m: 7, score1Hour: 7, scoreMidTerm: 7, scoreFinalTerm: 7,
    };
    const result = calculateTBM(gb);
    assert.ok(result.averageScore >= 6.5 && result.averageScore < 8.0);
    assert.equal(result.gradeLetter, 'Khá');
  });

  it('scores that result in avg ≥ 5.0 but < 6.5 → gradeLetter=Trung bình', () => {
    // oral=5, 15m=5, 1hour=6, mid=6, fin=5
    // total=5+5+12+12+15=49, avg≈5.4
    const gb = {
      scoreOral: 5, score15m: 5, score1Hour: 6, scoreMidTerm: 6, scoreFinalTerm: 5,
    };
    const result = calculateTBM(gb);
    assert.ok(result.averageScore >= 5.0 && result.averageScore < 6.5);
    assert.equal(result.gradeLetter, 'Trung bình');
  });
});

// ============================================================
// TESTS – D. UnitOfWork transaction & AuditLogger recording (SD-02)
// ============================================================
describe('D. UnitOfWork transaction & AuditLogger recording (SD-02)', () => {
  it('AuditLogger.log ghi nhận chính xác hành động sửa điểm GRADE_BATCH_UPDATE', () => {
    const entry = AuditLogger.log({
      action: 'GRADE_BATCH_UPDATE',
      user: 'gv_toan',
      role: 'GV',
      entity: 'grade_books',
      entityId: '10A1_Toán',
      newValue: { count: 45 },
      ipAddress: '192.168.1.100',
    });

    assert.equal(entry.action, 'GRADE_BATCH_UPDATE');
    assert.equal(entry.user, 'gv_toan');
    assert.equal(entry.role, 'GV');
    assert.equal(entry.entity, 'grade_books');
    assert.ok(entry.timestamp);

    const logs = AuditLogger.getAuditLogs({ entity: 'grade_books', user: 'gv_toan' });
    assert.ok(logs.length > 0);
  });

  it('AuditLogger.log ghi nhận hành động khóa sổ điểm LOCK_GRADEBOOK', () => {
    const entry = AuditLogger.log({
      action: 'LOCK_GRADEBOOK',
      user: 'gvcn01',
      role: 'GVCN',
      entity: 'grade_books',
      entityId: '10A1_Toán',
      newValue: { status: 'LOCKED' },
    });

    assert.equal(entry.action, 'LOCK_GRADEBOOK');
    assert.equal(entry.newValue.status, 'LOCKED');
  });

  it('UnitOfWork khởi tạo an toàn và quản lý trạng thái inTransaction', async () => {
    const uow = new UnitOfWork();
    assert.equal(uow.inTransaction, false);
    await uow.beginTransaction();
    assert.equal(uow.inTransaction, true);
    await uow.commit();
    assert.equal(uow.inTransaction, false);
  });

  it('UnitOfWork rollback khôi phục trạng thái an toàn khi gặp lỗi', async () => {
    const uow = new UnitOfWork();
    await uow.beginTransaction();
    assert.equal(uow.inTransaction, true);
    await uow.rollback();
    assert.equal(uow.inTransaction, false);
  });
});

// ============================================================
// TESTS – F. GradeBookService.calculateTBM (PBI-32 Score Range Validation)
// ============================================================
describe('F. GradeBookService.calculateTBM – PBI-32 Kiểm tra biên điểm [0.0, 10.0]', () => {
  // Kiểm thử trực tiếp hàm sản xuất để phát hiện hồi quy khi lưu điểm còn thiếu.
  it('tính điểm theo hệ số thực tế và phân biệt điểm 0 với ô trống', () => {
    assert.strictEqual(GradeBookService.calculateTBM({}).averageScore, null);
    assert.strictEqual(GradeBookService.calculateTBM({ scoreOral2: 5 }).averageScore, 5);
    assert.strictEqual(GradeBookService.calculateTBM({ scoreOral2: 0 }).averageScore, 0);
    assert.strictEqual(GradeBookService.calculateTBM({
      scoreOral: 10, scoreOral2: 10, score15m: 10, score15m2: 10,
      score1Hour: 10, scoreMidTerm: 10, scoreFinalTerm: 10,
    }).averageScore, 10);
  });

  it('Điểm hợp lệ trong biên [0.0, 10.0] và giá trị null đều tính ĐTBmhk thành công', () => {
    const result = GradeBookService.calculateTBM({
      scoreOral: 0,
      scoreOral2: null,
      score15m: 10,
      score15m2: '',
      score1Hour: 8.5,
      scoreMidTerm: 7.5,
      scoreFinalTerm: 9,
    });
    assert.equal(result.averageScore, 7.7);
    assert.equal(result.gradeLetter, 'Khá');
  });

  it('Chặn điểm âm (< 0.0) bằng lỗi rõ ràng', () => {
    assert.throws(
      () => GradeBookService.calculateTBM({ scoreOral: -0.5, score15m: 8 }),
      /không hợp lệ/
    );
  });

  it('Chặn điểm vượt quá 10.0 bằng lỗi rõ ràng', () => {
    assert.throws(
      () => GradeBookService.calculateTBM({ scoreFinalTerm: 10.5 }),
      /không hợp lệ/
    );
  });

  it('Chặn giá trị không phải số (NaN) bằng lỗi rõ ràng', () => {
    assert.throws(
      () => GradeBookService.calculateTBM({ scoreMidTerm: 'abc' }),
      /không hợp lệ/
    );
  });
});

// ============================================================
// TESTS – G. GradeBookService Constructor DI & Khóa sổ Entity (PBI-75)
// ============================================================
describe('G. GradeBookService Constructor DI & Kiểm tra khóa sổ qua Entity GradeBook', () => {
  it('saveGrade qua Constructor DI từ chối chỉnh sửa khi bản ghi điểm đang ở trạng thái LOCKED', async () => {
    const service = new GradeBookService({
      gradeBookRepo: {
        findById: async () => ({ id: 77, student_code: 'HS001', status: 'LOCKED' }),
        save: async (gb) => gb,
      },
    });

    await assert.rejects(
      () => service.saveGrade({ id: 77, studentCode: 'HS001', scoreOral: 9 }),
      /đã bị Ban Giám Hiệu khóa/
    );
  });

  it('saveAllGrades qua Constructor DI chạy giao dịch UnitOfWork và ghi AuditLogger khi thành công', async () => {
    let committed = false;
    let loggedAction = null;
    const service = new GradeBookService({
      gradeBookRepo: {
        findById: async () => ({ id: 1, status: 'APPROVED' }),
        save: async (gb) => ({ id: 1, ...gb }),
      },
      unitOfWorkFactory: () => ({
        beginTransaction: async () => {},
        commit: async () => { committed = true; },
        rollback: async () => {},
      }),
      auditLogger: {
        log: (entry) => { loggedAction = entry.action; },
      },
    });

    const res = await service.saveAllGrades(
      [{ id: 1, studentCode: 'HS001', scoreOral: 9, score15m: 8, score1Hour: 8, scoreMidTerm: 8, scoreFinalTerm: 9 }],
      { username: 'gv01', role: 'GV' }
    );

    assert.equal(res.length, 1);
    assert.equal(committed, true);
    assert.equal(loggedAction, 'GRADE_BATCH_UPDATE');
  });
});

// ============================================================
// TESTS – H. Môn học Đánh giá bằng Nhận xét (Đ/CĐ) – KAN-150 / PBI-33
// ============================================================
describe('H. Môn học Đánh giá bằng Nhận xét (Đ/CĐ) – KAN-150', () => {
  it('Entity Subject nhận diện chính xác evaluationMode SCORE và COMMENT', () => {
    const gdtc = new Subject({ code: 'GDTC', name: 'Giáo dục thể chất', evaluation_mode: 'COMMENT' });
    const toan = new Subject({ code: 'TOAN', name: 'Toán' });
    assert.equal(gdtc.isCommentEvaluated(), true);
    assert.equal(toan.isCommentEvaluated(), false);
  });

  it('Entity GradeBook với evaluationMode COMMENT không tính ĐTBmhk (trả về null)', () => {
    const gb = new GradeBook({
      studentCode: 'HS001',
      subjectName: 'Giáo dục thể chất',
      evaluationMode: 'COMMENT',
      gradeLetter: 'Đ',
    });
    const avg = gb.calculateAverage();
    assert.equal(avg, null);
    assert.equal(gb.averageScore, null);
  });

  it('GradeBookService.calculateTBM chuẩn hóa Đạt/Chưa đạt thành Đ/CĐ và đặt averageScore = null', () => {
    const passed = GradeBookService.calculateTBM({ gradeLetter: 'Đạt' }, 'COMMENT');
    assert.equal(passed.averageScore, null);
    assert.equal(passed.gradeLetter, 'Đ');

    const failed = GradeBookService.calculateTBM({ gradeLetter: 'Chưa đạt' }, 'COMMENT');
    assert.equal(failed.averageScore, null);
    assert.equal(failed.gradeLetter, 'CĐ');
  });

  it('GradeBookService.calculateTBM từ chối giá trị nhận xét không hợp lệ', () => {
    assert.throws(
      () => GradeBookService.calculateTBM({ gradeLetter: 'Xuất sắc' }, 'COMMENT'),
      /Chỉ chấp nhận "Đ"/
    );
  });

  it('saveGrade tự động tra cứu SubjectRepository để xử lý môn COMMENT không cần truyền cờ', async () => {
    let savedPayload = null;
    const service = new GradeBookService({
      gradeBookRepo: {
        save: async (gb) => { savedPayload = gb; return gb; },
      },
      subjectRepo: {
        findByCodeOrName: async (name) => (name === 'GDTC' ? { code: 'GDTC', name: 'Giáo dục thể chất', evaluation_mode: 'COMMENT' } : null),
      },
    });

    const saved = await service.saveGrade({
      studentCode: 'HS001',
      subjectName: 'GDTC',
      gradeLetter: 'Đ',
      scoreOral: 9,
    });

    assert.equal(saved.averageScore, null);
    assert.equal(saved.scoreOral, null);
    assert.equal(saved.gradeLetter, 'Đ');
    assert.equal(savedPayload.evaluationMode, 'COMMENT');
  });
});

// ============================================================
// TESTS – I. Đơn phúc khảo điểm PostgreSQL & Duyệt đơn (KAN-163 / PBI-46)
// ============================================================
describe('I. Đơn phúc khảo điểm (grade_review_requests) – KAN-163', () => {
  it('submitReviewRequest lưu đơn qua GradeReviewRequestRepository và trả về trạng thái PENDING', async (context) => {
    // Cô lập PostgreSQL trong kiểm thử đơn vị, dùng HK2 để phát hiện mặc định HK1.
    context.mock.method(pool, 'query', async (sql) => {
      assert.match(sql, /FROM academic_terms WHERE is_current/);
      return { rows: [{ semester: 'HK2', school_year: '2030-2031' }] };
    });
    let createdPayload = null;
    const service = new GradeBookService({
      gradeBookRepo: {},
      gradeReviewRequestRepo: {
        create: async (data) => {
          createdPayload = data;
          return { id: 101, ...data, status: 'PENDING' };
        },
      },
    });

    const res = await service.submitReviewRequest({
      studentCode: 'HS001',
      subjectName: 'Toán',
      semester: 'HK1',
      reason: 'Nhờ thầy kiểm tra lại bài cuối kỳ',
      currentScore: 7.5,
    });

    assert.equal(res.id, 101);
    assert.equal(res.status, 'PENDING');
    assert.equal(createdPayload.studentCode, 'HS001');
    assert.equal(createdPayload.semester, 'HK1');
    assert.equal(createdPayload.schoolYear, '2030-2031');
  });

  it('reviewGradeRequest duyệt / từ chối đơn hợp lệ và ghi AuditLogger', async () => {
    let loggedAction = null;
    const service = new GradeBookService({
      gradeBookRepo: {},
      gradeReviewRequestRepo: {
        findById: async (id) => (id === 101 ? { id: 101, studentCode: 'HS001', status: 'PENDING' } : null),
        updateReviewStatus: async (id, { status, reviewerNote, reviewedBy }) => ({
          id,
          status,
          reviewerNote,
          reviewedBy,
        }),
      },
      auditLogger: {
        log: (entry) => { loggedAction = entry.action; },
      },
    });

    const approved = await service.reviewGradeRequest(
      101,
      { status: 'APPROVED', reviewerNote: 'Đã chấm lại và cộng 0.5đ' },
      { username: 'gv.an', role: 'GV' }
    );

    assert.equal(approved.status, 'APPROVED');
    assert.equal(approved.reviewedBy, 'gv.an');
    assert.equal(loggedAction, 'APPROVE_GRADE_REVIEW');

    await assert.rejects(
      () => service.reviewGradeRequest(999, { status: 'REJECTED' }),
      /Không tìm thấy đơn phúc khảo/
    );

    await assert.rejects(
      () => service.reviewGradeRequest(101, { status: 'INVALID' }),
      /Trạng thái xử lý đơn phúc khảo không hợp lệ/
    );
  });
});

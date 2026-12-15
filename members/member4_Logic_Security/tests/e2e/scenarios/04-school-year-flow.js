import { describe, expect, it } from 'vitest';
import { call, DEMO_PASSWORD, fail, login, ok, session, uid } from '../lib/client.js';
import { ACCOUNTS } from './02-auth.js';

const REASON = 'Phúc khảo: chấm sót câu 3 bài cuối kỳ, cộng thêm điểm';

/**
 * Hành trình nghiệp vụ trọn vẹn, dựng từ con số 0 hoàn toàn bằng API:
 * năm học -> học kỳ -> môn -> GV -> lớp -> GVCN -> học sinh -> xếp lớp -> phân công
 * -> sổ điểm (nhập, nộp, trả, duyệt, sửa sau duyệt, khóa, mở khóa) -> bảng điểm HS/PH
 * -> điểm danh -> đơn nghỉ -> gợi ý hạnh kiểm -> cảnh báo -> dashboard -> audit.
 */
export default () =>
  describe('04. Hành trình một năm học (từ con số 0)', () => {
    const tag = uid();
    const s = {}; // trạng thái dùng chung giữa các bước
    const BGH = ACCOUNTS.BGH;
    const ADMIN = ACCOUNTS.ADMIN;
    const gvName = `gv.e2e.${tag.toLowerCase()}`;
    const gv2Name = `gv.khac.${tag.toLowerCase()}`;

    it('BGH tạo năm học + 2 học kỳ; trùng mã => 409; ngày sai => lỗi 4xx (không 500)', async () => {
      const year = ok(
        await call('post', '/school-years', {
          as: BGH,
          body: {
            code: '2030-2031',
            startDate: '2030-09-05',
            endDate: '2031-05-31',
            status: 'PLANNING',
          },
        }),
        201,
      );
      expect(year).toMatchObject({ code: '2030-2031', status: 'PLANNING' });
      s.newYear = year.id;
      fail(
        await call('post', '/school-years', {
          as: BGH,
          body: { code: '2030-2031', startDate: '2030-09-05', endDate: '2031-05-31' },
        }),
        409,
      );
      const bad = await call('post', '/school-years', {
        as: BGH,
        body: { code: '2032-2033', startDate: '2033-05-31', endDate: '2032-09-05' },
      });
      expect([400, 422]).toContain(bad.status);
      fail(
        await call('post', '/school-years', {
          as: BGH,
          body: { code: '2030', startDate: 'x', endDate: 'y' },
        }),
        422,
      );

      s.newHk1 = ok(
        await call('post', '/semesters', {
          as: BGH,
          body: {
            schoolYearId: s.newYear,
            termNo: 1,
            startDate: '2030-09-05',
            endDate: '2031-01-15',
          },
        }),
        201,
      ).id;
      s.newHk2 = ok(
        await call('post', '/semesters', {
          as: BGH,
          body: {
            schoolYearId: s.newYear,
            termNo: 2,
            startDate: '2031-01-16',
            endDate: '2031-05-31',
          },
        }),
        201,
      ).id;
      fail(
        await call('post', '/semesters', { as: BGH, body: { schoolYearId: s.newYear, termNo: 1 } }),
        409,
      );
      fail(
        await call('post', '/semesters', { as: BGH, body: { schoolYearId: s.newYear, termNo: 3 } }),
        422,
      );
      const list = ok(
        await call('get', '/semesters', { as: 'HS001', query: { schoolYearId: s.newYear } }),
      );
      expect(list.map((x) => x.termNo)).toEqual([1, 2]);
      // Luồng nghiệp vụ chính chạy trong năm học ĐANG HOẠT ĐỘNG (API chưa có endpoint chuyển năm)
      const years = ok(await call('get', '/school-years', { as: BGH }));
      expect(years.filter((y) => y.status === 'ACTIVE')).toHaveLength(1);
      s.year = years.find((y) => y.status === 'ACTIVE').id;
      const terms = ok(
        await call('get', '/semesters', { as: BGH, query: { schoolYearId: s.year } }),
      );
      s.hk1 = terms.find((t) => t.termNo === 1).id;
      s.hk2 = terms.find((t) => t.termNo === 2).id;
    });

    it('tạo môn tính điểm và môn đánh giá nhận xét; trùng mã => 409', async () => {
      const score = ok(
        await call('post', '/subjects', {
          as: BGH,
          body: {
            code: `TIN${tag}`.slice(0, 20),
            name: 'Tin học E2E',
            gradeLevels: [{ gradeLevel: 11, periodsPerYear: 70 }],
          },
        }),
        201,
      );
      expect(score).toMatchObject({ evaluationMode: 'SCORE' });
      expect(score.gradeLevels).toEqual([
        expect.objectContaining({ gradeLevel: 11, periodsPerYear: 70 }),
      ]);
      s.subject = score.id;
      s.commentSubject = ok(
        await call('post', '/subjects', {
          as: BGH,
          body: {
            code: `TD${tag}`.slice(0, 20),
            name: 'Thể dục E2E',
            evaluationMode: 'COMMENT',
            gradeLevels: [{ gradeLevel: 11, periodsPerYear: 70 }],
          },
        }),
        201,
      ).id;
      fail(
        await call('post', '/subjects', {
          as: BGH,
          body: { code: `TIN${tag}`.slice(0, 20), name: 'Trùng' },
        }),
        409,
      );
      fail(
        await call('post', '/subjects', { as: BGH, body: { code: 'tin-thuong', name: 'x' } }),
        422,
      );
    });

    it('ADMIN cấp tài khoản 2 GV (kèm hồ sơ giáo viên); GV xuất hiện trong /teachers', async () => {
      for (const [username, staffCode] of [
        [gvName, `E${tag}`],
        [gv2Name, `K${tag}`],
      ]) {
        const user = ok(
          await call('post', '/users', {
            as: ADMIN,
            body: {
              username,
              password: DEMO_PASSWORD,
              fullName: `Giáo viên ${staffCode}`,
              roles: ['GV'],
              staffCode,
              specializationSubjectId: s.subject,
            },
          }),
          201,
        );
        expect(user.roles).toEqual(['GV']);
      }
      const teachers = ok(await call('get', '/teachers', { as: BGH }));
      s.teacher = teachers.find((t) => t.staffCode === `E${tag}`)?.id;
      s.teacher2 = teachers.find((t) => t.staffCode === `K${tag}`)?.id;
      expect(s.teacher && s.teacher2).toBeTruthy();
      await login(gvName);
      await login(gv2Name);
    });

    it('tạo lớp, phân GVCN, lớp hiện GVCN; trùng tên lớp trong năm => 409', async () => {
      const klass = ok(
        await call('post', '/classes', {
          as: BGH,
          body: {
            schoolYearId: s.year,
            gradeLevel: 11,
            name: `11E${tag}`.slice(0, 30),
            room: 'P301',
          },
        }),
        201,
      );
      s.class = klass.id;
      fail(
        await call('post', '/classes', {
          as: BGH,
          body: { schoolYearId: s.year, gradeLevel: 11, name: `11E${tag}`.slice(0, 30) },
        }),
        409,
      );
      fail(
        await call('post', '/classes', {
          as: BGH,
          body: { schoolYearId: s.year, gradeLevel: 13, name: 'X' },
        }),
        422,
      );
      ok(
        await call('put', `/classes/${s.class}/homeroom`, {
          as: BGH,
          body: { teacherId: s.teacher },
        }),
      );
      const detail = ok(await call('get', `/classes/${s.class}`, { as: BGH }));
      expect(detail.homeroomTeacher.teacherId).toBe(s.teacher);
      // Đổi GVCN sang người khác rồi đổi lại: chỉ 1 GVCN hiện hành
      ok(
        await call('put', `/classes/${s.class}/homeroom`, {
          as: BGH,
          body: { teacherId: s.teacher2 },
        }),
      );
      ok(
        await call('put', `/classes/${s.class}/homeroom`, {
          as: BGH,
          body: { teacherId: s.teacher },
        }),
      );
      const again = ok(await call('get', `/classes/${s.class}`, { as: BGH }));
      expect(again.homeroomTeacher.teacherId).toBe(s.teacher);
    });

    it('tạo 3 học sinh + xếp lớp; mã trùng => 409; xếp trùng => 409; dữ liệu xấu => 422', async () => {
      s.students = [];
      const names = ['Đỗ Thị Hằng', 'Lý Văn Đức', 'Võ Ngọc Ánh'];
      for (const [i, fullName] of names.entries()) {
        const st = ok(
          await call('post', '/students', {
            as: BGH,
            body: {
              studentCode: `E${tag}${i}`,
              fullName,
              gender: i === 1 ? 'NAM' : 'NU',
              dateOfBirth: `2014-0${i + 1}-1${i}`,
              nationalId: `00120400${tag.replace(/\D/g, '0').padEnd(4, '0').slice(0, 3)}${i}`,
            },
          }),
          201,
        );
        s.students.push(st);
        ok(
          await call('post', `/classes/${s.class}/enrollments`, {
            as: BGH,
            body: { studentId: st.id },
          }),
          201,
        );
      }
      fail(
        await call('post', '/students', {
          as: BGH,
          body: { studentCode: `E${tag}0`, fullName: 'X' },
        }),
        409,
      );
      fail(
        await call('post', `/classes/${s.class}/enrollments`, {
          as: BGH,
          body: { studentId: s.students[0].id },
        }),
        409,
      );
      for (const body of [
        { studentCode: 'HS 001', fullName: 'X' },
        { studentCode: `Z${tag}`, fullName: '' },
        { studentCode: `Z${tag}`, fullName: 'X', nationalId: '123' },
        { studentCode: `Z${tag}`, fullName: 'X', photoUrl: 'http://khong-https.vn/a.png' },
        { studentCode: `Z${tag}`, fullName: 'X', dateOfBirth: '2014-13-45' },
        { studentCode: `Z${tag}`, fullName: 'X', gender: 'KHAC' },
      ]) {
        fail(await call('post', '/students', { as: BGH, body }), 422);
      }
      const roster = ok(await call('get', `/classes/${s.class}/students`, { as: BGH }));
      expect(roster.map((r) => r.studentCode).sort()).toEqual(
        s.students.map((x) => x.studentCode).sort(),
      );
      s.enrollment = Object.fromEntries(roster.map((r) => [r.studentCode, r.enrollmentId]));
      expect(Object.values(s.enrollment).every(Boolean)).toBe(true);
    });

    it('cập nhật hồ sơ học sinh; lọc danh sách theo lớp/trạng thái/từ khóa; sort', async () => {
      const [a] = s.students;
      const updated = ok(
        await call('patch', `/students/${a.id}`, {
          as: BGH,
          body: { address: '12 Lê Lợi, Huế', status: 'ACTIVE' },
        }),
      );
      expect(updated.address).toBe('12 Lê Lợi, Huế');
      const inClass = await call('get', '/students', {
        as: BGH,
        query: { classId: s.class, sort: '-fullName' },
      });
      expect(ok(inClass).map((x) => x.fullName)).toEqual([
        'Võ Ngọc Ánh',
        'Lý Văn Đức',
        'Đỗ Thị Hằng',
      ]);
      expect(inClass.body.meta.total).toBe(3);
      const search = ok(await call('get', '/students', { as: BGH, query: { q: 'ĐỨC' } }));
      expect(search.map((x) => x.studentCode)).toEqual([`E${tag}1`]);
      fail(await call('get', '/students', { as: BGH, query: { sort: 'password_hash' } }), 422);
    });

    it('phân công GV dạy môn; trùng => 409; GV thấy lớp trong ?mine=true', async () => {
      const body = {
        teacherId: s.teacher,
        classId: s.class,
        subjectId: s.subject,
        semesterId: s.hk1,
      };
      s.assignment = ok(await call('post', '/teaching-assignments', { as: BGH, body }), 201).id;
      fail(await call('post', '/teaching-assignments', { as: BGH, body }), 409);
      ok(
        await call('post', '/teaching-assignments', {
          as: BGH,
          body: { ...body, subjectId: s.commentSubject },
        }),
        201,
      );
      const mine = ok(await call('get', '/classes', { as: gvName, query: { mine: true } }));
      expect(mine.map((c) => c.id)).toEqual([s.class]);
      const own = ok(await call('get', '/teaching-assignments', { as: gvName }));
      expect(own).toHaveLength(2);
      const other = ok(await call('get', '/teaching-assignments', { as: gv2Name }));
      expect(other).toEqual([]);
    });

    it('GV mở sổ điểm; mở trùng => 409; GV không được phân công => 403', async () => {
      const body = { classId: s.class, subjectId: s.subject, semesterId: s.hk1 };
      const book = ok(await call('post', '/gradebooks', { as: gvName, body }), 201);
      expect(book).toMatchObject({ status: 'DRAFT' });
      s.book = book.id;
      fail(await call('post', '/gradebooks', { as: gvName, body }), 409);
      fail(
        await call('post', '/gradebooks', { as: gv2Name, body: { ...body, semesterId: s.hk2 } }),
        403,
      );
      fail(await call('get', `/gradebooks/${s.book}`, { as: gv2Name }), 403);
    });

    it('nhập điểm theo TT22, tính ĐTBmhk đúng; dữ liệu điểm sai => 422', async () => {
      const [a, b] = s.students.map((x) => s.enrollment[x.studentCode]);
      const entries = [
        { enrollmentId: a, componentCode: 'TX', sequenceNo: 1, score: 8 },
        { enrollmentId: a, componentCode: 'TX', sequenceNo: 2, score: 7 },
        { enrollmentId: a, componentCode: 'TX', sequenceNo: 3, score: 9 },
        { enrollmentId: a, componentCode: 'GK', score: 7 },
        { enrollmentId: a, componentCode: 'CK', score: 8 },
        { enrollmentId: b, componentCode: 'TX', sequenceNo: 1, score: 5.5 },
        { enrollmentId: b, componentCode: 'TX', sequenceNo: 2, score: 9.5 },
      ];
      ok(await call('put', `/gradebooks/${s.book}/scores`, { as: gvName, body: { entries } }));
      const detail = ok(await call('get', `/gradebooks/${s.book}`, { as: gvName }));
      const byCode = Object.fromEntries(detail.students.map((x) => [x.studentCode, x]));
      // (8+7+9 + 2*7 + 3*8) / (3+2+3) = 62/8 = 7.75 => 7.8
      expect(byCode[`E${tag}0`].result.averageScore).toBe(7.8);
      expect(byCode[`E${tag}1`].result.averageScore).toBeNull(); // thiếu GK/CK
      expect(byCode[`E${tag}0`].entries).toHaveLength(5);

      const bad = [
        { enrollmentId: a, componentCode: 'TX', sequenceNo: 1, score: 10.5 },
        { enrollmentId: a, componentCode: 'TX', sequenceNo: 1, score: -1 },
        { enrollmentId: a, componentCode: 'TX', sequenceNo: 10, score: 5 },
        { enrollmentId: a, componentCode: 'XX', score: 5 },
        { enrollmentId: a, componentCode: 'TX', score: '8' },
        { enrollmentId: a, componentCode: 'TX', sequenceNo: 1, score: 9.25 }, // tối đa 1 chữ số thập phân
      ];
      for (const entry of bad) {
        fail(
          await call('put', `/gradebooks/${s.book}/scores`, {
            as: gvName,
            body: { entries: [entry] },
          }),
          422,
        );
      }
      // Môn tính điểm không nhận kết quả nhận xét
      const mixed = await call('put', `/gradebooks/${s.book}/scores`, {
        as: gvName,
        body: {
          entries: [{ enrollmentId: a, componentCode: 'TX', sequenceNo: 4, commentResult: 'DAT' }],
        },
      });
      expect([400, 422]).toContain(mixed.status);
      // Học sinh lớp khác
      const foreign = await call('put', `/gradebooks/${s.book}/scores`, {
        as: gvName,
        body: {
          entries: [
            {
              enrollmentId: s.foreignEnrollment ?? b.replace(/.$/, (c) => (c === '0' ? '1' : '0')),
              componentCode: 'TX',
              score: 5,
            },
          ],
        },
      });
      expect([404, 422]).toContain(foreign.status);
      // Xóa 1 đầu điểm
      ok(
        await call('put', `/gradebooks/${s.book}/scores`, {
          as: gvName,
          body: {
            entries: [{ enrollmentId: b, componentCode: 'TX', sequenceNo: 2, remove: true }],
          },
        }),
      );
      const after = ok(await call('get', `/gradebooks/${s.book}`, { as: gvName }));
      expect(after.students.find((x) => x.studentCode === `E${tag}1`).entries).toHaveLength(1);
    });

    it('vòng duyệt: nộp -> khóa ghi -> BGH trả về (GV nhận cảnh báo) -> nộp lại -> duyệt', async () => {
      const submitted = ok(await call('post', `/gradebooks/${s.book}/submit`, { as: gvName }));
      expect(submitted.status).toBe('SUBMITTED');
      fail(await call('post', `/gradebooks/${s.book}/submit`, { as: gvName }), 409);
      const [a] = s.students.map((x) => s.enrollment[x.studentCode]);
      fail(
        await call('put', `/gradebooks/${s.book}/scores`, {
          as: gvName,
          body: { entries: [{ enrollmentId: a, componentCode: 'TX', sequenceNo: 1, score: 1 }] },
        }),
        409,
      );
      fail(await call('post', `/gradebooks/${s.book}/approve`, { as: gvName }), 403);
      fail(
        await call('post', `/gradebooks/${s.book}/reject`, { as: BGH, body: { reason: '' } }),
        400,
        'REASON_REQUIRED',
      );
      const rejected = ok(
        await call('post', `/gradebooks/${s.book}/reject`, {
          as: BGH,
          body: { reason: 'Thiếu điểm GK, CK của học sinh Lý Văn Đức' },
        }),
      );
      expect(rejected.status).toBe('DRAFT');
      const alerts = ok(await call('get', '/alerts', { as: gvName, query: { status: 'OPEN' } }));
      expect(alerts.some((x) => /Thiếu điểm GK/.test(x.message))).toBe(true);
      const b = s.enrollment[`E${tag}1`];
      ok(
        await call('put', `/gradebooks/${s.book}/scores`, {
          as: gvName,
          body: {
            entries: [
              { enrollmentId: b, componentCode: 'GK', score: 6 },
              { enrollmentId: b, componentCode: 'CK', score: 7 },
            ],
          },
        }),
      );
      ok(await call('post', `/gradebooks/${s.book}/submit`, { as: gvName }));
      const approved = ok(await call('post', `/gradebooks/${s.book}/approve`, { as: BGH }));
      expect(approved).toMatchObject({ status: 'APPROVED', approvedBy: session(BGH).user.id });
      fail(await call('post', `/gradebooks/${s.book}/approve`, { as: BGH }), 409);
    });

    it('sửa điểm sau duyệt bắt buộc lý do >= 20 ký tự; lịch sử ghi lại đủ', async () => {
      const a = s.enrollment[`E${tag}0`];
      const entries = [{ enrollmentId: a, componentCode: 'CK', score: 9 }];
      fail(
        await call('put', `/gradebooks/${s.book}/scores`, { as: gvName, body: { entries } }),
        400,
        'REASON_REQUIRED',
      );
      fail(
        await call('put', `/gradebooks/${s.book}/scores`, {
          as: gvName,
          body: { entries, reason: 'ngắn quá' },
        }),
        400,
        'REASON_REQUIRED',
      );
      ok(
        await call('put', `/gradebooks/${s.book}/scores`, {
          as: gvName,
          body: { entries, reason: REASON },
        }),
      );
      const detail = ok(await call('get', `/gradebooks/${s.book}`, { as: BGH }));
      // (8+7+9 + 14 + 27) / 8 = 65/8 = 8.125 => 8.1
      expect(detail.students.find((x) => x.studentCode === `E${tag}0`).result.averageScore).toBe(
        8.1,
      );
      const history = ok(await call('get', `/gradebooks/${s.book}/history`, { as: gvName }));
      expect(history.length).toBeGreaterThanOrEqual(5);
      expect(JSON.stringify(history)).toContain(REASON);
    });

    it('khóa sổ bởi GVCN; khóa rồi không sửa được; GV không mở khóa; BGH mở khóa cần lý do', async () => {
      const locked = ok(await call('post', `/gradebooks/${s.book}/lock`, { as: gvName }));
      expect(locked.status).toBe('LOCKED');
      const a = s.enrollment[`E${tag}0`];
      fail(
        await call('put', `/gradebooks/${s.book}/scores`, {
          as: gvName,
          body: { entries: [{ enrollmentId: a, componentCode: 'CK', score: 10 }], reason: REASON },
        }),
        409,
      );
      fail(
        await call('post', `/gradebooks/${s.book}/unlock`, {
          as: gvName,
          body: { reason: REASON },
        }),
        403,
      );
      fail(
        await call('post', `/gradebooks/${s.book}/unlock`, { as: BGH, body: { reason: 'x' } }),
        400,
      );
      const unlocked = ok(
        await call('post', `/gradebooks/${s.book}/unlock`, { as: BGH, body: { reason: REASON } }),
      );
      expect(unlocked.status).toBe('APPROVED');
      ok(await call('post', `/gradebooks/${s.book}/lock`, { as: BGH }));
      const list = ok(
        await call('get', '/gradebooks', {
          as: BGH,
          query: { classId: s.class, status: 'LOCKED' },
        }),
      );
      expect(list.map((g) => g.id)).toEqual([s.book]);
    });

    it('sổ môn nhận xét: chỉ nhận DAT/CHUA_DAT, không nhận điểm số', async () => {
      const book = ok(
        await call('post', '/gradebooks', {
          as: gvName,
          body: { classId: s.class, subjectId: s.commentSubject, semesterId: s.hk1 },
        }),
        201,
      );
      const a = s.enrollment[`E${tag}0`];
      ok(
        await call('put', `/gradebooks/${book.id}/scores`, {
          as: gvName,
          body: { entries: [{ enrollmentId: a, componentCode: 'CK', commentResult: 'DAT' }] },
        }),
      );
      const numeric = await call('put', `/gradebooks/${book.id}/scores`, {
        as: gvName,
        body: { entries: [{ enrollmentId: a, componentCode: 'GK', score: 8 }] },
      });
      expect([400, 422]).toContain(numeric.status);
    });

    it('HS/PH: cấp tài khoản HS, thêm PH rồi PH tự đăng ký; mỗi người chỉ xem được bảng điểm của mình', async () => {
      const [a, b] = s.students;
      const hsUser = `hs.${tag.toLowerCase()}`;
      ok(
        await call('post', '/users', {
          as: ADMIN,
          body: {
            username: hsUser,
            password: DEMO_PASSWORD,
            fullName: a.fullName,
            roles: ['HS'],
            studentCode: a.studentCode,
          },
        }),
        201,
      );
      await login(hsUser);
      const phone = `09${String(Date.now()).slice(-8)}`;
      const guardian = ok(
        await call('post', `/students/${a.id}/guardians`, {
          as: BGH,
          body: { fullName: 'Đỗ Văn Ba', phone, relationship: 'CHA', isPrimaryContact: true },
        }),
        201,
      );
      expect(guardian).toBeTruthy();
      fail(
        await call('post', '/auth/register', {
          body: {
            role: 'PH',
            studentCode: a.studentCode,
            phone: '0999999999',
            password: DEMO_PASSWORD,
          },
        }),
        400,
      );
      ok(
        await call('post', '/auth/register', {
          body: { role: 'PH', studentCode: a.studentCode, phone, password: DEMO_PASSWORD },
        }),
        201,
      );
      await login(phone);
      s.hsUser = hsUser;
      s.phUser = phone;

      for (const who of [hsUser, phone]) {
        const grades = ok(
          await call('get', `/students/${a.id}/grades`, { as: who, query: { semesterId: s.hk1 } }),
        );
        const subject = grades.subjects.find((x) => x.subject.id === s.subject);
        expect(subject).toMatchObject({
          gradebookStatus: 'LOCKED',
          published: true,
          averageScore: 8.1,
        });
        // Sổ môn nhận xét còn DRAFT (đã có "DAT"): HS/PH chưa được thấy kết quả
        const draft = grades.subjects.find((x) => x.subject.id === s.commentSubject);
        expect(draft).toMatchObject({
          gradebookStatus: 'DRAFT',
          published: false,
          entries: [],
          commentResult: null,
        });
        expect(grades.academicResult).toBeNull();
        fail(
          await call('get', `/students/${b.id}/grades`, { as: who, query: { semesterId: s.hk1 } }),
          404,
        );
        fail(await call('get', `/students/${b.id}`, { as: who }), 404);
      }
      fail(await call('get', `/students/${a.id}/grades`, { as: hsUser }), 422); // thiếu semesterId
      // Học sinh khác trường (seed) không thấy học sinh mới
      fail(await call('get', `/students/${a.id}`, { as: 'HS001' }), 404);
    });

    it('điểm danh: ghi buổi, ghi lại thì cập nhật; GV khác lớp => 403; HS xem của mình', async () => {
      const [a, b, c] = s.students.map((x) => s.enrollment[x.studentCode]);
      const body = {
        classId: s.class,
        date: '2025-11-10',
        session: 'SANG',
        records: [
          { enrollmentId: a, status: 'PRESENT' },
          { enrollmentId: b, status: 'ABSENT_UNEXCUSED' },
          { enrollmentId: c, status: 'LATE', note: 'Trễ 5 phút' },
        ],
      };
      expect(ok(await call('post', '/attendance', { as: gvName, body }))).toEqual({ saved: 3 });
      expect(
        ok(
          await call('post', '/attendance', {
            as: gvName,
            body: { ...body, records: [{ enrollmentId: c, status: 'PRESENT' }] },
          }),
        ),
      ).toEqual({ saved: 1 });
      fail(await call('post', '/attendance', { as: gv2Name, body }), 403);
      fail(
        await call('post', '/attendance', { as: gvName, body: { ...body, date: '10/09/2030' } }),
        422,
      );
      fail(await call('post', '/attendance', { as: gvName, body: { ...body, records: [] } }), 422);
      const rows = ok(
        await call('get', '/attendance', {
          as: BGH,
          query: { classId: s.class, from: '2025-11-01', to: '2025-11-30' },
        }),
      );
      expect(rows).toHaveLength(3);
      expect(rows.find((r) => r.enrollmentId === c || r.studentCode === `E${tag}2`).status).toBe(
        'PRESENT',
      );
      const own = ok(await call('get', '/attendance', { as: s.hsUser }));
      expect(own.every((r) => r.studentCode === `E${tag}0`)).toBe(true);
    });

    it('đơn nghỉ: PH gửi, GVCN duyệt, điểm danh có phép gắn đơn; HS hủy đơn đang chờ; duyệt 2 lần => 409', async () => {
      const [a] = s.students;
      fail(
        await call('post', '/leave-requests', {
          as: s.phUser,
          body: {
            studentId: a.id,
            fromDate: '2025-11-18',
            toDate: '2025-11-17',
            reason: 'Ngày ngược',
          },
        }),
        422,
      );
      fail(
        await call('post', '/leave-requests', {
          as: s.phUser,
          body: {
            studentId: s.students[1].id,
            fromDate: '2025-11-17',
            toDate: '2025-11-17',
            reason: 'Không phải con tôi',
          },
        }),
        404,
      );
      const leave = ok(
        await call('post', '/leave-requests', {
          as: s.phUser,
          body: {
            studentId: a.id,
            fromDate: '2025-11-17',
            toDate: '2025-11-18',
            reason: 'Cháu bị sốt xuất huyết',
            attachmentUrl: 'https://drive.example.com/giay-kham.pdf',
          },
        }),
        201,
      );
      expect(leave).toMatchObject({ status: 'PENDING', studentCode: a.studentCode });
      fail(
        await call('post', `/leave-requests/${leave.id}/review`, {
          as: gv2Name,
          body: { decision: 'APPROVED' },
        }),
        404, // GV không phụ trách HS => không thấy đơn
      );
      const approved = ok(
        await call('post', `/leave-requests/${leave.id}/review`, {
          as: gvName,
          body: { decision: 'APPROVED', note: 'Đã nhận giấy khám' },
        }),
      );
      expect(approved.status).toBe('APPROVED');
      fail(
        await call('post', `/leave-requests/${leave.id}/review`, {
          as: gvName,
          body: { decision: 'REJECTED' },
        }),
        409,
      );
      fail(await call('post', `/leave-requests/${leave.id}/cancel`, { as: s.phUser }), 409);
      ok(
        await call('post', '/attendance', {
          as: gvName,
          body: {
            classId: s.class,
            date: '2025-11-17',
            records: [
              {
                enrollmentId: s.enrollment[a.studentCode],
                status: 'ABSENT_EXCUSED',
                leaveRequestId: leave.id,
              },
            ],
          },
        }),
      );
      const pending = ok(
        await call('post', '/leave-requests', {
          as: s.hsUser,
          body: {
            studentId: a.id,
            fromDate: '2025-11-24',
            toDate: '2025-11-24',
            reason: 'Việc gia đình',
          },
        }),
        201,
      );
      // HS khác không thấy đơn này => 404 (không lộ là đơn tồn tại)
      fail(await call('post', `/leave-requests/${pending.id}/cancel`, { as: 'HS001' }), 404);
      const cancelled = ok(
        await call('post', `/leave-requests/${pending.id}/cancel`, { as: s.hsUser }),
      );
      expect(cancelled.status).toBe('CANCELLED');
      const mine = ok(await call('get', '/leave-requests', { as: s.phUser }));
      expect(mine.map((x) => x.status).sort()).toEqual(['APPROVED', 'CANCELLED']);
    });

    it('gợi ý hạnh kiểm từ chuyên cần', async () => {
      const [, b] = s.students;
      const suggestion = ok(
        await call('get', `/students/${b.id}/conduct-suggestion`, {
          as: gvName,
          query: { from: '2025-11-01', to: '2025-12-31' },
        }),
      );
      expect(suggestion.attendance).toMatchObject({ unexcused: 1 });
      expect(['TOT', 'KHA', 'DAT', 'CHUA_DAT']).toContain(suggestion.suggestedConduct);
      fail(await call('get', `/students/${b.id}/conduct-suggestion`, { as: gv2Name }), 404);
    });

    it('KAN-208: nhật ký rèn luyện — chỉ GVCN/BGH ghi; HS/PH chỉ xem của mình', async () => {
      const [a, b] = s.students;
      const body = {
        studentId: a.id,
        semesterId: s.hk1,
        recordDate: '2025-11-20',
        kind: 'KHEN_THUONG',
        title: 'Nhặt được của rơi trả lại',
      };
      fail(await call('post', '/conduct-records', { as: gv2Name, body }), 404);
      fail(await call('post', '/conduct-records', { as: s.hsUser, body }), 403);
      fail(
        await call('post', '/conduct-records', {
          as: gvName,
          body: { ...body, recordDate: '2026-03-01' },
        }),
        422,
      );
      const rec = ok(await call('post', '/conduct-records', { as: gvName, body }), 201);
      ok(
        await call('post', '/conduct-records', {
          as: BGH,
          body: { ...body, studentId: b.id, kind: 'VI_PHAM', title: 'Không mặc đồng phục' },
        }),
        201,
      );
      const own = ok(await call('get', '/conduct-records', { as: s.phUser }));
      expect(own.map((r) => r.id)).toEqual([rec.id]);
      fail(await call('get', `/conduct-records/${rec.id}`, { as: gv2Name }), 404);
      const patched = ok(
        await call('patch', `/conduct-records/${rec.id}`, {
          as: gvName,
          body: { description: 'Trả ví cho bạn lớp bên' },
        }),
      );
      expect(patched.description).toBe('Trả ví cho bạn lớp bên');
      ok(await call('delete', `/conduct-records/${rec.id}`, { as: BGH }));
      expect(ok(await call('get', '/conduct-records', { as: s.hsUser }))).toEqual([]);
    });

    it('KAN-219: phúc khảo — PH gửi; sổ khóa thì không sửa điểm; BGH mở khóa, GV chấp nhận', async () => {
      const [a, b] = s.students;
      const body = {
        studentId: a.id,
        gradebookId: s.book,
        componentCode: 'CK',
        reason: 'Con tôi nghĩ bài cuối kỳ bị chấm sót câu 3',
      };
      fail(
        await call('post', '/grade-review-requests', {
          as: s.phUser,
          body: { ...body, studentId: b.id },
        }),
        404,
      );
      const review = ok(await call('post', '/grade-review-requests', { as: s.phUser, body }), 201);
      expect(review).toMatchObject({ status: 'PENDING', originalScore: 9 });
      fail(await call('post', '/grade-review-requests', { as: s.hsUser, body }), 409);
      fail(await call('get', `/grade-review-requests/${review.id}`, { as: gv2Name }), 404);
      const approve = { decision: 'APPROVED', newScore: 9.5, note: 'Chấm lại câu 3' };
      fail(
        await call('post', `/grade-review-requests/${review.id}/review`, {
          as: gvName,
          body: approve,
        }),
        409,
      );
      ok(await call('post', `/gradebooks/${s.book}/unlock`, { as: BGH, body: { reason: REASON } }));
      const done = ok(
        await call('post', `/grade-review-requests/${review.id}/review`, {
          as: gvName,
          body: approve,
        }),
      );
      expect(done).toMatchObject({ status: 'APPROVED', newScore: 9.5, currentScore: 9.5 });
      ok(await call('post', `/gradebooks/${s.book}/lock`, { as: gvName }));
    });

    it('cảnh báo: gửi theo role + user; tiếp nhận / bỏ qua; người ngoài không đụng được', async () => {
      const alert = ok(
        await call('post', '/alerts', {
          as: BGH,
          body: {
            alertType: 'E2E_NOTICE',
            severity: 'CRITICAL',
            title: 'Họp hội đồng',
            message: 'Toàn bộ GV họp lúc 14h',
            recipientRoles: ['GV'],
            recipientUserIds: [session(ADMIN).user.id],
          },
        }),
        201,
      );
      const inbox = ok(
        await call('get', '/alerts', { as: gvName, query: { severity: 'CRITICAL' } }),
      );
      const mine = inbox.find((x) => x.title === 'Họp hội đồng');
      expect(mine).toBeTruthy();
      const id = mine.id ?? alert.id;
      const acked = ok(await call('post', `/alerts/${id}/acknowledge`, { as: gvName }));
      expect(acked.status ?? acked.recipientStatus).toBe('ACKNOWLEDGED');
      fail(await call('post', `/alerts/${id}/acknowledge`, { as: gvName }), 409);
      ok(await call('post', `/alerts/${id}/dismiss`, { as: gvName }));
      fail(await call('post', `/alerts/${id}/acknowledge`, { as: BGH }), 403); // không phải người nhận (PBI-53)
      const dismissed = ok(await call('post', '/alerts/dismiss-all', { as: gv2Name }));
      expect(dismissed.dismissed).toBeGreaterThanOrEqual(1);
      fail(
        await call('post', '/alerts', {
          as: BGH,
          body: { alertType: 'X', title: 't', message: 'm' },
        }),
        422,
      );
    });

    it('dashboard GVCN + BGH phản ánh dữ liệu vừa tạo', async () => {
      const gvcn = ok(await call('get', '/dashboard/gvcn', { as: gvName }));
      expect(gvcn.homeroomClasses).toEqual([expect.objectContaining({ students: 3 })]);
      const bgh = ok(await call('get', '/dashboard/bgh', { as: BGH }));
      for (const key of ['activeStudents', 'currentClasses', 'teachers', 'pendingLeaveRequests']) {
        expect(Number.isInteger(bgh[key]), key).toBe(true);
      }
      expect(bgh.recentActivity.length).toBeGreaterThan(0);
    });

    it('audit log ghi đủ vòng đời sổ điểm, lọc được; append-only (không API sửa/xóa)', async () => {
      const logs = ok(
        await call('get', '/audit-logs', { as: BGH, query: { entityId: s.book, limit: 100 } }),
      );
      const actions = new Set(logs.map((l) => l.action));
      for (const action of [
        'GRADEBOOK_SUBMIT',
        'GRADEBOOK_REJECT',
        'GRADEBOOK_APPROVE',
        'GRADEBOOK_LOCK',
        'GRADEBOOK_UNLOCK',
      ]) {
        expect(actions.has(action), action).toBe(true);
      }
      const only = ok(
        await call('get', '/audit-logs', {
          as: ADMIN,
          query: { action: 'GRADEBOOK_UNLOCK', entityId: s.book },
        }),
      );
      expect(only.every((l) => l.action === 'GRADEBOOK_UNLOCK')).toBe(true);
      fail(await call('get', '/audit-logs', { as: gvName }), 403);
      fail(await call('delete', `/audit-logs/${logs[0].id}`, { as: ADMIN }), 404);
      fail(await call('patch', `/audit-logs/${logs[0].id}`, { as: ADMIN, body: {} }), 404);
    });

    it('hủy phân công => GV mất quyền ghi ngay; xóa mềm HS => biến mất khỏi lớp, GET => 404', async () => {
      ok(await call('delete', `/teaching-assignments/${s.assignment}`, { as: BGH }));
      fail(await call('delete', `/teaching-assignments/${s.assignment}`, { as: BGH }), 404);
      fail(
        await call('post', '/gradebooks', {
          as: gvName,
          body: { classId: s.class, subjectId: s.subject, semesterId: s.hk2 },
        }),
        403,
      );
      const [, , c] = s.students;
      ok(await call('delete', `/students/${c.id}`, { as: BGH }));
      fail(await call('get', `/students/${c.id}`, { as: BGH }), 404);
      const roster = ok(await call('get', `/classes/${s.class}/students`, { as: BGH }));
      expect(roster.map((r) => r.studentCode)).not.toContain(c.studentCode);
    });
  });

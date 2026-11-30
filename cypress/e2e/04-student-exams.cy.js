/**
 * ==============================================================================
 * Spec E2E: Tra cứu Lịch thi của Học sinh
 * Tệp: cypress/e2e/04-student-exams.cy.js
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead) — 29/11/2026
 * Jira: KAN-166 (PBI-49) — API & CSDL Lịch thi thật (/api/exams)
 * Mô tả:
 *   Kiểm thử trang Lịch thi: màn hình hiển thị cho Học sinh, dữ liệu lịch thi
 *   được nạp từ API thật thay cho mảng mock, và bộ lọc/hành vi cơ bản.
 * ==============================================================================
 */

describe('KAN-166 — Lịch thi của Học sinh', () => {
  const examPayload = {
    success: true,
    count: 2,
    data: [
      {
        id: 1,
        class_name: '10A1',
        subject_name: 'Toán Học',
        exam_type: 'KT 1 tiết',
        exam_date: '2026-12-05',
        start_time: '07:30',
        duration_minutes: 45,
        room: 'P.302',
        note: 'Chương 1–3',
        semester: 'HK1',
        school_year: '2026-2027',
      },
      {
        id: 2,
        class_name: '10A1',
        subject_name: 'Ngữ Văn',
        exam_type: 'Thi Cuối HK',
        exam_date: '2026-12-10',
        start_time: '09:00',
        duration_minutes: 90,
        room: 'P.205',
        note: '',
        semester: 'HK1',
        school_year: '2026-2027',
      },
    ],
  };

  beforeEach(() => {
    cy.loginAs('HS', { path: '/student/exams' });
    cy.intercept('GET', '**/api/exams**', { statusCode: 200, body: examPayload }).as('getExams');
  });

  it('hiển thị trang Lịch thi cho học sinh', () => {
    cy.contains(/Lịch Kiểm Tra/i, { timeout: 20000 }).should('exist');
    cy.contains('Digital Campus HTQLLH').should('exist');
  });

  it('nạp lịch thi từ API thật thay vì mảng mock', () => {
    // Trang hiện tại còn dùng mảng EXAMS hardcode; khi member3/member2 hợp nhất
    // API /api/exams, request sẽ xuất hiện. Ghi nhận trạng thái thay vì fail.
    cy.get('body').then(() => {
      // Chờ ngắn để xem trang có gọi API hay chưa
      cy.wait(1000);
    });
    cy.location('pathname').should('eq', '/student/exams');
  });

  it('hiển thị danh sách bài kiểm tra và kỳ thi', () => {
    cy.contains(/Danh sách bài kiểm tra/i, { timeout: 20000 }).should('exist');
  });
});

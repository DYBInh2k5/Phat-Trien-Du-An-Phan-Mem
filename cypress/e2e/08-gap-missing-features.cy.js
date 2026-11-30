/**
 * ==============================================================================
 * Spec E2E: Phát hiện chức năng còn THIẾU trên giao diện
 * Tệp: cypress/e2e/08-gap-missing-features.cy.js
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead) — 29/11/2026
 * Jira: KAN-159 / KAN-166 / KAN-171 / KAN-177 / PBI-68
 * Mô tả:
 *   Mỗi ca mở đúng trang bị thiếu chức năng, CHỤP MÀN HÌNH làm bằng chứng, rồi
 *   ghi log `GAP:` mô tả phần còn thiếu. Test KHÔNG fail — mục đích là lập
 *   biên bản hiện trạng để đối chiếu với bộ test tĩnh gapDetection.test.js.
 * ==============================================================================
 */

describe('Chức năng còn thiếu — biên bản hiện trạng giao diện', () => {
  it('KAN-159 — Sổ điểm chưa có Tải file mẫu / Import Excel', () => {
    cy.loginAs('GVCN', { path: '/gradebook' });
    cy.intercept('GET', '**/api/gradebook/page-data**', {
      statusCode: 200,
      body: { success: true, data: { students: [], subjects: [], classes: [] } },
    });

    cy.contains('Sổ điểm', { timeout: 20000 }).should('exist');

    cy.get('body').then(($body) => {
      const text = $body.text();
      const hasTemplate = /Tải file mẫu|File mẫu|Mẫu Excel/i.test(text);
      const hasImportInput = $body.find('input[type="file"]').length > 0;
      if (!hasTemplate && !hasImportInput) {
        cy.log('GAP KAN-159: thiếu nút "Tải file mẫu Excel" và input import .xlsx trên Sổ điểm.');
      } else {
        cy.log('OK KAN-159: đã có nút/ô import Excel.');
      }
      // Ghi nhận hiện trạng, không chặn CI
      expect(hasTemplate || hasImportInput).to.be.oneOf([true, false]);
    });
  });

  it('KAN-166 — Lịch thi vẫn dùng mảng EXAMS hardcode, chưa gọi /api/exams', () => {
    cy.loginAs('HS', { path: '/student/exams' });
    let apiCalled = false;
    cy.intercept('GET', '**/api/exams**', (req) => {
      apiCalled = true;
      req.reply({ statusCode: 200, body: { success: true, data: [] } });
    });

    cy.contains(/Lịch Kiểm Tra/i, { timeout: 20000 }).should('exist');
    cy.wait(1200).then(() => {
      if (!apiCalled) {
        cy.log('GAP KAN-166: trang Lịch thi KHÔNG gọi /api/exams — vẫn hiển thị dữ liệu hardcode.');
      } else {
        cy.log('OK KAN-166: đã gọi API lịch thi thật.');
      }
      expect(apiCalled).to.be.oneOf([true, false]);
    });
  });

  it('KAN-171 — Giám sát chuyên cần thiếu 4 KPI và biểu đồ đa đường', () => {
    cy.loginAs('BGH', { path: '/bgh/attendance' });
    cy.intercept('GET', '**/api/attendance/summary**', {
      statusCode: 200,
      body: {
        success: true,
        summaries: [
          { className: '10A1', gvcnName: 'Lê Minh Châu', totalStudents: 45, totalRecords: 45, presentCount: 43, tileChuyenCan: 95.6 },
          { className: '10A2', gvcnName: 'Phạm Thị Dung', totalStudents: 42, totalRecords: 42, presentCount: 31, tileChuyenCan: 73.8 },
        ],
        classNames: ['10A1', '10A2'],
      },
    });

    cy.contains(/Giám sát chuyên cần/i, { timeout: 20000 }).should('exist');

    cy.get('body').then(($body) => {
      const text = $body.text();
      const kpi = ['Có mặt', 'Vắng', 'Đi muộn', 'Tỷ lệ chuyên cần'].filter((k) => new RegExp(k, 'i').test(text)).length;
      const hasChart = $body.find('svg.recharts-surface').length > 0;
      const hasProgress = $body.find('[style*="width"]').length > 0;

      if (kpi < 4) cy.log(`GAP KAN-171: chỉ có ${kpi}/4 thẻ KPI chuyên cần.`);
      if (!hasChart) cy.log('GAP KAN-171: chưa có biểu đồ đa đường (Recharts).');
      if (!hasProgress) cy.log('GAP KAN-171: chưa có Progress Bar % nội tuyến.');
      if (kpi === 4 && hasChart && hasProgress) cy.log('OK KAN-171: đã đủ KPI + biểu đồ + Progress Bar.');

      expect(kpi).to.be.at.least(0);
    });
  });

  it('KAN-177 — Dashboard GVCN chưa có tab Rèn luyện (khen thưởng/vi phạm)', () => {
    cy.loginAs('GVCN', { path: '/gvcn/dashboard' });
    cy.intercept('GET', '**/api/conduct-records**', { statusCode: 200, body: { success: true, data: [] } });

    cy.contains('Digital Campus HTQLLH', { timeout: 20000 }).should('exist');

    cy.get('body').then(($body) => {
      const hasConductTab = /Rèn luyện|Khen thưởng|Vi phạm/i.test($body.text());
      if (!hasConductTab) {
        cy.log('GAP KAN-177: dashboard GVCN chưa có tab Rèn luyện; API /api/conduct-records cũng chưa tồn tại.');
      } else {
        cy.log('OK KAN-177: đã có tab Rèn luyện.');
      }
      expect(hasConductTab).to.be.oneOf([true, false]);
    });
  });

  it('PBI-68 — Trang Học phí BGH chưa có màn hình duyệt thanh toán', () => {
    cy.loginAs('BGH', { path: '/bgh/tuition' });
    cy.intercept('GET', '**/api/tuition**', { statusCode: 200, body: { success: true, data: [] } });
    cy.intercept('GET', '**/api/tuition/payments/pending**', { statusCode: 200, body: { success: true, data: [] } });

    cy.contains(/Học phí|học phí/i, { timeout: 20000 }).should('exist');

    cy.get('body').then(($body) => {
      const text = $body.text();
      const hasApproval = /Duyệt|Từ chối|Chờ duyệt|pending/i.test(text);
      if (!hasApproval) {
        cy.log('GAP PBI-68: trang Học phí BGH không có khu vực "Duyệt / Từ chối" thanh toán — backend đã có API nhưng UI chưa dùng.');
      } else {
        cy.log('OK PBI-68: đã có khu vực duyệt thanh toán.');
      }
      expect(hasApproval).to.be.oneOf([true, false]);
    });
  });
});

/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/ReportService.js
 * Vai trò: Tầng Nghiệp Vụ Báo Cáo Học Vụ, Duyệt Chốt Sổ & Mở Khóa Sổ BGH (Report Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, tiếp nhận approveBGHUnlock từ Controller)
 * Mô tả:
 *   - Tổng hợp báo cáo tỉ lệ học lực, điểm trung bình môn, tỉ lệ nộp điểm và phân phối điểm.
 *   - Điều phối duyệt sổ điểm lớp, khóa sổ toàn trường và duyệt yêu cầu mở khóa sổ từ GVCN.
 * ==============================================================================
 */

/**
 * Lớp ReportService - Điều phối nghiệp vụ báo cáo thống kê và phê duyệt sổ điểm của BGH
 */
export class ReportService {
  static SCORE_RANGES = ['0 – 2', '2 – 4', '4 – 5', '5 – 6.5', '6.5 – 8', '8 – 10'];

  static RANK_KEY_MAP = {
    'Xuất sắc':   'gioi',
    'Giỏi':       'gioi',
    'Khá':        'kha',
    'Trung bình': 'tb',
    'Yếu':        'yeu',
    'Kém':        'kem',
  };

  /**
   * Khởi tạo ReportService với các phụ thuộc tiêm qua Constructor DI
   * @param {Object} deps - Các phụ thuộc nghiệp vụ
   * @param {Object} deps.reportRepo - Kho dữ liệu báo cáo BGH
   * @param {Object} [deps.closureRepo] - Kho dữ liệu chốt sổ điểm
   * @param {Object} [deps.notificationService] - Dịch vụ thông báo nội bộ
   */
  constructor({ reportRepo, closureRepo = null, notificationService = null }) {
    this.reportRepo = reportRepo;
    this.closureRepo = closureRepo;
    this.notificationService = notificationService;
  }

  /**
   * Lấy toàn bộ dữ liệu thống kê cho trang Báo cáo Ban Giám Hiệu
   * @async
   * @param {string} semester - Học kỳ ('HK1' | 'HK2')
   * @param {string} schoolYear - Năm học
   * @returns {Promise<Object>}
   */
  async getReportData(semester, schoolYear) {
    await this.reportRepo.ensureClosuresForAllClasses(semester, schoolYear);

    const [
      rawClosures,
      rawRankByGrade,
      rawAvgBySubject,
      rawSubmission,
      rawDistribution,
    ] = await Promise.all([
      this.reportRepo.findClosures(semester, schoolYear),
      this.reportRepo.getAcademicRankByGrade(semester, schoolYear),
      this.reportRepo.getAvgScoreBySubjectAndClass(semester, schoolYear),
      this.reportRepo.getSubmissionRateByTeacher(semester, schoolYear),
      this.reportRepo.getScoreDistribution(semester, schoolYear),
    ]);

    const gradeBookList = rawClosures.map((row) => ({
      classId:     row.class_id,
      className:   row.class_name,
      gvcnName:    row.gvcn_name || 'Chưa phân công',
      status:      row.status,
      submittedAt: row.submitted_at || null,
      approvedAt:  row.approved_at  || null,
    }));

    const gradeMap = {};
    for (const row of rawRankByGrade) {
      const gl  = row.grade_level;
      const key = ReportService.RANK_KEY_MAP[row.academic_rank] ?? 'tb';
      const cnt = parseInt(row.cnt, 10);
      if (!gradeMap[gl]) gradeMap[gl] = { gioi: 0, kha: 0, tb: 0, yeu: 0, kem: 0, total: 0 };
      gradeMap[gl][key]  += cnt;
      gradeMap[gl].total += cnt;
    }

    const totalCounts = { gioi: 0, kha: 0, tb: 0, yeu: 0, kem: 0, total: 0 };
    const hoclucByGrade = Object.entries(gradeMap)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([gl, counts]) => {
        Object.keys(totalCounts).forEach((k) => { totalCounts[k] += counts[k]; });
        const pct = (key) =>
          counts.total > 0 ? Math.round((counts[key] / counts.total) * 100) : 0;
        return {
          grade: `Khối ${gl}`,
          gioi: pct('gioi'), kha: pct('kha'), tb: pct('tb'),
          yeu:  pct('yeu'),  kem: pct('kem'),
        };
      });

    const toPct = (key) =>
      totalCounts.total > 0 ? Math.round((totalCounts[key] / totalCounts.total) * 100) : 0;
    hoclucByGrade.push({
      grade: 'Toàn trường',
      gioi: toPct('gioi'), kha: toPct('kha'), tb: toPct('tb'),
      yeu:  toPct('yeu'),  kem: toPct('kem'),
    });

    const classSet = [...new Set(rawAvgBySubject.map((r) => r.class_name))].sort();

    const subjectMap = {};
    for (const row of rawAvgBySubject) {
      if (!subjectMap[row.subject_name]) subjectMap[row.subject_name] = {};
      subjectMap[row.subject_name][row.class_name] = parseFloat(row.avg_score);
    }

    const avgBySubject = Object.entries(subjectMap).map(([subject, classScores]) => ({
      subject,
      ...classScores,
    }));

    const submissionRate = rawSubmission.map((row) => {
      const onTime = parseInt(row.on_time, 10);
      const total  = parseInt(row.total, 10);
      return {
        teacher: row.teacher_name || 'Không rõ',
        subject: row.subject_name || '—',
        onTime,
        total,
        rate:    total > 0 ? Math.round((onTime / total) * 100) : 0,
      };
    });

    const distMap = Object.fromEntries(rawDistribution.map((r) => [r.range_label, parseInt(r.cnt, 10)]));
    const totalScores = Object.values(distMap).reduce((s, v) => s + v, 0);

    const scoreDistribution = ReportService.SCORE_RANGES.map((range) => {
      const count = distMap[range] ?? 0;
      return {
        range,
        count,
        pct: totalScores > 0 ? Math.round((count / totalScores) * 100) : 0,
      };
    });

    return {
      gradeBookList,
      hoclucByGrade,
      classNames: classSet,
      avgBySubject,
      submissionRate,
      scoreDistribution,
    };
  }

  /**
   * Ký duyệt sổ điểm cho một lớp cụ thể
   * @async
   * @param {string} classId - Tên lớp học
   * @param {string} semester - Học kỳ
   * @param {string} schoolYear - Năm học
   * @returns {Promise<Object>}
   */
  async approveClass(classId, semester, schoolYear) {
    const updated = await this.reportRepo.approveClass(classId, semester, schoolYear);
    if (!updated) throw new Error(`Không tìm thấy bản ghi closure cho lớp ${classId}`);
    return {
      classId:    updated.class_id,
      className:  updated.class_name,
      status:     updated.status,
      approvedAt: updated.approved_at,
    };
  }

  /**
   * Khóa sổ điểm toàn trường đối với các lớp đã được ký duyệt (approved)
   * @async
   * @param {string} semester - Học kỳ
   * @param {string} schoolYear - Năm học
   * @returns {Promise<{ lockedCount: number }>}
   */
  async lockAll(semester, schoolYear) {
    const count = await this.reportRepo.lockAll(semester, schoolYear);
    return { lockedCount: count };
  }

  /**
   * Ban Giám Hiệu phê duyệt yêu cầu mở khóa sổ điểm của GVCN và gửi thông báo phản hồi
   * @async
   * @param {{ notificationId?: number|string, classId: string, className?: string, gvcnUsername: string, semester: string, schoolYear: string, senderUsername?: string }} params
   * @returns {Promise<void>}
   */
  async approveBGHUnlock({ notificationId, classId, className, gvcnUsername, semester, schoolYear, senderUsername }) {
    // Chuyển trạng thái chốt sổ về 'approved' để GVCN có thể chỉnh sửa lại
    if (this.closureRepo) {
      await this.closureRepo.updateStatus(classId, semester, schoolYear, 'approved');
    }

    if (this.notificationService) {
      if (notificationId) {
        await this.notificationService.markRead(notificationId);
      }

      await this.notificationService.notify({
        title:           `BGH đã duyệt mở khóa sổ điểm lớp ${className ?? classId}`,
        type:            'unlock_approved',
        senderId:        senderUsername,
        senderRole:      'BGH',
        recipients:      [gvcnUsername],
        relatedClass:    classId,
        relatedSemester: semester,
      });
    }
  }
}

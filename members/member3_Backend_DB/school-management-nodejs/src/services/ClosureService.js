/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/ClosureService.js
 * Vai trò: Tầng Nghiệp Vụ Chốt Sổ Điểm & Yêu Cầu Mở Khóa Sổ (Closure Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, gỡ import cứng ClosureRepository)
 * Mô tả:
 *   - Điều phối quy trình GVCN nộp/chốt sổ điểm học kỳ và xin mở khóa sổ điểm gửi tới BGH.
 * ==============================================================================
 */

/**
 * Lớp ClosureService - Điều phối nghiệp vụ chốt sổ điểm lớp chủ nhiệm
 */
export class ClosureService {
  /**
   * Khởi tạo ClosureService với các phụ thuộc tiêm qua Constructor DI
   * @param {Object} deps - Các phụ thuộc nghiệp vụ
   * @param {Object} deps.closureRepo - Kho dữ liệu chốt sổ điểm
   * @param {Object} deps.notificationService - Dịch vụ gửi thông báo tới Ban Giám Hiệu
   */
  constructor({ closureRepo, notificationService }) {
    this.closureRepo = closureRepo;
    this.notificationService = notificationService;
  }

  /**
   * Giáo viên chủ nhiệm nộp chốt sổ điểm lớp học kỳ và thông báo tới Ban Giám Hiệu
   * @async
   * @param {{ classId: string, className: string, gvcnName: string, gvcnUsername: string, semester: string, schoolYear: string }} params
   * @returns {Promise<Object>}
   */
  async submitClosure({ classId, className, gvcnName, gvcnUsername, semester, schoolYear }) {
    const closure = await this.closureRepo.upsert({ classId, className, gvcnName, semester, schoolYear });

    if (this.notificationService) {
      await this.notificationService.notify({
        title:           `GVCN ${gvcnName} đã nộp sổ điểm lớp ${className}`,
        type:            'closure_submitted',
        senderId:        gvcnUsername,
        senderRole:      'GVCN',
        recipients:      ['BGH'],
        relatedClass:    classId,
        relatedSemester: semester,
      });
    }

    return {
      id:          closure.id,
      classId:     closure.class_id,
      className:   closure.class_name,
      gvcnName:    closure.gvcn_name,
      semester:    closure.semester,
      schoolYear:  closure.school_year,
      status:      closure.status,
      submittedAt: closure.submitted_at,
    };
  }

  /**
   * Giáo viên chủ nhiệm gửi yêu cầu xin mở khóa sổ điểm kèm lý do tới Ban Giám Hiệu
   * @async
   * @param {{ classId: string, className: string, gvcnName?: string, gvcnUsername: string, semester: string, schoolYear?: string, reason: string }} params
   * @returns {Promise<{ success: boolean }>}
   */
  async requestUnlock({ classId, className, gvcnUsername, semester, reason }) {
    if (this.notificationService) {
      await this.notificationService.notify({
        title:           `Xin mở khóa sổ điểm lớp ${className}`,
        content:         reason,
        type:            'unlock_request',
        senderId:        gvcnUsername,
        senderRole:      'GVCN',
        recipients:      ['BGH'],
        relatedClass:    classId,
        relatedSemester: semester,
      });
    }

    return { success: true };
  }

  /**
   * Tra cứu trạng thái chốt sổ hiện tại của một lớp theo học kỳ và năm học
   * @async
   * @param {{ classId: string, semester: string, schoolYear: string }} params
   * @returns {Promise<Object|null>}
   */
  async getStatus({ classId, semester, schoolYear }) {
    const closure = await this.closureRepo.findByKey(classId, semester, schoolYear);
    if (!closure) return null;
    return {
      id:          closure.id,
      classId:     closure.class_id,
      className:   closure.class_name,
      gvcnName:    closure.gvcn_name,
      semester:    closure.semester,
      schoolYear:  closure.school_year,
      status:      closure.status,
      submittedAt: closure.submitted_at,
      approvedAt:  closure.approved_at,
    };
  }
}

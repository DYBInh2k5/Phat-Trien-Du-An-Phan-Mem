/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/SubjectService.js
 * Vai trò: Tầng Nghiệp Vụ Quản Lý Danh Mục Môn Học (Subject Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày tạo: 02/12/2026 (PBI-75: Tách nghiệp vụ khỏi SubjectController & áp dụng Constructor DI)
 * Mô tả:
 *   - Quản lý truy xuất danh sách môn học và tạo mới môn học thông qua SubjectRepository được tiêm vào.
 * ==============================================================================
 */

/**
 * Lớp SubjectService - Điều phối nghiệp vụ danh mục môn học
 */
export class SubjectService {
  /**
   * Khởi tạo SubjectService với SubjectRepository tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.subjectRepo - Kho dữ liệu môn học
   */
  constructor({ subjectRepo }) {
    this.subjectRepo = subjectRepo;
  }

  /**
   * Lấy toàn bộ danh sách các môn học
   * @async
   * @returns {Promise<Array<Object>>}
   */
  async getSubjects() {
    return this.subjectRepo.findAll();
  }

  /**
   * Tạo mới một môn học
   * @async
   * @param {{ code: string, name: string, credits?: number }} data - Dữ liệu môn học mới
   * @returns {Promise<Object>}
   */
  async createSubject(data) {
    if (!data?.code || !data?.name) {
      throw new Error('Thiếu mã môn học (code) hoặc tên môn học (name).');
    }
    return this.subjectRepo.create(data);
  }
}

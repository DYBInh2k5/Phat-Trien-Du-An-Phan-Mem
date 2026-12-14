/** Tầng nghiệp vụ ứng dụng. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/UserService.js
 * Vai trò: Tầng Nghiệp Vụ Quản Trị Tài Khoản Người Dùng (User Management Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, xóa import cứng Repository)
 * Mô tả:
 *   - Quản lý tạo, sửa, vô hiệu hóa và xóa tài khoản người dùng.
 *   - Tự động dọn dẹp phân công chủ nhiệm (removeHomeroom) khi GVCN bị đổi vai trò hoặc vô hiệu hóa.
 * ==============================================================================
 */

import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;

/**
 * Lớp UserService - Điều phối nghiệp vụ quản trị tài khoản người dùng
 */
export class UserService {
  /**
   * Khởi tạo UserService với các Repository tiêm qua Constructor DI
   * @param {Object} deps - Các phụ thuộc nghiệp vụ
   * @param {Object} deps.userRepo - Kho dữ liệu người dùng
   * @param {Object} deps.classRepo - Kho dữ liệu lớp học
   */
  constructor({ userRepo, classRepo }) {
    this.userRepo = userRepo;
    this.classRepo = classRepo;
  }

  /**
   * Chuẩn hóa bản ghi CSDL người dùng sang DTO trả về cho Frontend (ẩn mật khẩu)
   * @param {Object} row - Bản ghi từ bảng users
   * @returns {Object}
   */
  static toDto(row) {
    return {
      id:        row.id,
      name:      row.full_name,
      username:  row.username,
      email:     row.email || '',
      role:      row.role,
      isActive:  row.is_active ?? true,
      createdAt: row.created_at,
    };
  }

  /**
   * Lấy toàn bộ danh sách người dùng dưới dạng DTO
   * @async
   * @returns {Promise<Array<Object>>}
   */
  async getAllUsers() {
    const rows = await this.userRepo.findAll();
    return rows.map(UserService.toDto);
  }

  /**
   * Tạo tài khoản người dùng mới kèm băm mật khẩu bcrypt
   * @async
   * @param {{ username: string, password: string, fullName: string, email?: string, role: string, isActive?: boolean, className?: string, studentCode?: string }} data
   * @returns {Promise<Object>}
   */
  async createUser(data) {
    const { username, password, fullName, email, role, isActive } = data;
    if (!username || !password || !fullName || !role) {
      throw new Error('Thiếu thông tin bắt buộc: username, password, fullName, role');
    }
    const className = typeof data.className === 'string' ? data.className.trim() : '';
    const studentCode = typeof data.studentCode === 'string' ? data.studentCode.trim().toUpperCase() : '';
    if (['HS', 'GVCN'].includes(role) && !className) throw new Error('Vui lòng chọn lớp học.');
    if (role === 'PH' && !studentCode) throw new Error('Vui lòng chọn học sinh để liên kết.');
    const existing = await this.userRepo.findByUsername(username);
    if (existing) throw new Error(`Tên đăng nhập "${username}" đã tồn tại`);

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const account = {
      username,
      password: passwordHash,
      fullName,
      email:    email || null,
      role,
      isActive: isActive !== false,
    };
    // Tạo liên kết nghiệp vụ trong cùng giao dịch với tài khoản.
    const created = ['HS', 'PH', 'GVCN'].includes(role)
      ? await this.userRepo.createWithAssignment(account, { className, studentCode })
      : await this.userRepo.create(account);
    return UserService.toDto(created);
  }

  /**
   * Cập nhật thông tin tài khoản và tự động gỡ phân công chủ nhiệm nếu đổi khỏi vai trò GVCN
   * @async
   * @param {number} id - ID tài khoản
   * @param {{ fullName?: string, email?: string, role?: string, isActive?: boolean, password?: string }} data
   * @returns {Promise<Object>}
   */
  async updateUser(id, data) {
    const existing = await this.userRepo.findById(id);
    if (!existing) throw new Error(`Không tìm thấy tài khoản id=${id}`);

    const updatePayload = {
      fullName: data.fullName,
      email:    data.email,
      role:     data.role,
      isActive: data.isActive,
    };

    if (data.password && data.password.trim() !== '') {
      updatePayload.password = await bcrypt.hash(data.password, SALT_ROUNDS);
    }

    const updated = await this.userRepo.update(id, updatePayload);

    if (existing.role === 'GVCN' && data.role && data.role !== 'GVCN') {
      await this.classRepo.removeHomeroom(id);
    }

    return UserService.toDto(updated);
  }

  /**
   * Vô hiệu hóa tài khoản (is_active = false) và gỡ phân công chủ nhiệm nếu là GVCN
   * @async
   * @param {number} id - ID tài khoản
   * @returns {Promise<Object>}
   */
  async deactivateUser(id) {
    const existing = await this.userRepo.findById(id);
    if (!existing) throw new Error(`Không tìm thấy tài khoản id=${id}`);

    if (existing.role === 'GVCN') {
      await this.classRepo.removeHomeroom(id);
    }

    const updated = await this.userRepo.deactivate(id);
    return UserService.toDto(updated);
  }

  /**
   * Xóa vĩnh viễn tài khoản (chỉ cho phép khi tài khoản đã bị vô hiệu hóa trước đó)
   * @async
   * @param {number} id - ID tài khoản
   * @returns {Promise<{ id: number }>}
   */
  async deleteUser(id) {
    const existing = await this.userRepo.findById(id);
    if (!existing) throw new Error(`Không tìm thấy tài khoản id=${id}`);
    if (existing.is_active) throw new Error('Chỉ có thể xóa tài khoản đã bị vô hiệu hóa');
    const deleted = await this.userRepo.deleteById(id);
    if (!deleted) throw new Error('Xóa tài khoản thất bại');
    return { id };
  }

  /**
   * BGH đặt lại mật khẩu cho người dùng và thu hồi toàn bộ phiên đăng nhập cũ (PBI-113)
   * @async
   * @param {number} id - ID tài khoản cần đặt lại mật khẩu
   * @param {string} newPassword - Mật khẩu mới (tối thiểu 6 ký tự)
   * @returns {Promise<Object>} DTO tài khoản sau khi cập nhật
   * @throws {Error} Khi không tìm thấy tài khoản hoặc mật khẩu không hợp lệ
   */
  async resetPasswordByAdmin(id, newPassword) {
    const cleanPass = String(newPassword || '');
    if (cleanPass.length < 6) {
      throw new Error('Mật khẩu mới phải có ít nhất 6 ký tự');
    }
    const existing = await this.userRepo.findById(id);
    if (!existing) throw new Error(`Không tìm thấy tài khoản id=${id}`);

    const passwordHash = await bcrypt.hash(cleanPass, SALT_ROUNDS);
    const updated = await this.userRepo.updatePasswordAndRevokeSessions(id, passwordHash);
    return UserService.toDto(updated || existing);
  }
}

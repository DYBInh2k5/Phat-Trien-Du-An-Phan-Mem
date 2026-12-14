/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/UserController.js
 * Vai trò: Bộ Điều Khiển HTTP Quản Trị Người Dùng (User Controller)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class + Constructor DI)
 * ==============================================================================
 */

/**
 * Lớp UserController - Xử lý các điểm cuối HTTP quản trị tài khoản hệ thống
 */
export class UserController {
  /**
   * Khởi tạo UserController với UserService tiêm qua Constructor DI
   * @param {Object} deps - Phụ thuộc được tiêm vào
   * @param {Object} deps.userService - Dịch vụ quản lý người dùng
   */
  constructor({ userService }) {
    this.userService = userService;
  }

  /**
   * GET /api/users - Lấy danh sách toàn bộ tài khoản người dùng
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async getUsers(req, res) {
    try {
      const users = await this.userService.getAllUsers();
      return res.json({ success: true, data: users });
    } catch (err) {
      console.error('[UserController] getUsers error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/users - Tạo mới tài khoản người dùng
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async createUser(req, res) {
    try {
      const created = await this.userService.createUser(req.body ?? {});
      return res.status(201).json({ success: true, data: created });
    } catch (err) {
      console.error('[UserController] createUser error:', err);
      const status = err.message.includes('đã tồn tại') ? 409 : 400;
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * PUT /api/users/:id - Cập nhật thông tin tài khoản người dùng
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async updateUser(req, res) {
    try {
      const updated = await this.userService.updateUser(Number(req.params.id), req.body ?? {});
      return res.json({ success: true, data: updated });
    } catch (err) {
      console.error('[UserController] updateUser error:', err);
      const status = err.message.includes('Không tìm thấy') ? 404 : 400;
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * PATCH /api/users/:id/deactivate - Vô hiệu hóa tài khoản
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async deactivateUser(req, res) {
    try {
      const updated = await this.userService.deactivateUser(Number(req.params.id));
      return res.json({ success: true, data: updated });
    } catch (err) {
      console.error('[UserController] deactivateUser error:', err);
      const status = err.message.includes('Không tìm thấy') ? 404 : 400;
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * DELETE /api/users/:id - Xóa vĩnh viễn tài khoản đã bị vô hiệu hóa
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async deleteUser(req, res) {
    try {
      const result = await this.userService.deleteUser(Number(req.params.id));
      return res.json({ success: true, data: result });
    } catch (err) {
      console.error('[UserController] deleteUser error:', err);
      const status = err.message.includes('Không tìm thấy') ? 404 : 400;
      return res.status(status).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/users/:id/reset-password - BGH đặt lại mật khẩu tài khoản (PBI-113)
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  async resetUserPassword(req, res) {
    try {
      const { newPassword } = req.body ?? {};
      const updated = await this.userService.resetPasswordByAdmin(Number(req.params.id), newPassword);
      return res.json({
        success: true,
        message: 'Đã đặt lại mật khẩu và thu hồi phiên đăng nhập cũ thành công.',
        data: updated,
      });
    } catch (err) {
      console.error('[UserController] resetUserPassword error:', err);
      const status = err.message.includes('Không tìm thấy') ? 404 : 400;
      return res.status(status).json({ success: false, message: err.message });
    }
  }
}

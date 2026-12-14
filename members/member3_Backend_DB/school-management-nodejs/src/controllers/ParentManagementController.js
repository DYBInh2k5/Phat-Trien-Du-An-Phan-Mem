/** Tầng HTTP và lắp ráp Express. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * API quản lý phụ huynh tại tầng HTTP. Tác giả: Nhóm HTQLLH / Codex, 12/12/2026.
 */
import { Router } from 'express';
import { parentError } from '../repositories/ParentManagementRepository.js';

/**
 * Nối kho tài khoản và quyền xác thực theo từng endpoint.
 * @param {Object} deps - Kho quản lý, kho quyền và middleware xác thực.
 * @returns {import('express').Router} Router cho các tuyến /api.
 */
export function createParentManagementRouter({ management, parentStudentRepo, authenticateToken, resolveGvcnClass }) {
  const router = Router();

  /**
   * Kiểm tra vai trò và chuẩn hóa lỗi PostgreSQL.
   * @param {Array<string>} roles - Vai trò được phép.
   * @param {Function} work - Hàm nghiệp vụ.
   * @param {number} [status=200] - Mã thành công.
   * @returns {import('express').RequestHandler} Handler đã kiểm tra quyền.
   */
  const handle = (roles, work, status = 200) => async (req, res) => {
    try {
      if (!roles.includes(req.user.role)) parentError(403, 'Bạn không có quyền truy cập.');
      const id = req.params.id ? Number(req.params.id) : null;
      if (id !== null && (!Number.isInteger(id) || id < 1 || id > 2147483647)) parentError(400, 'ID không hợp lệ.');
      const actor = { ...req.user, ip: req.ip };
      const data = await work(req, id, actor);
      res.status(status).json({ success: true, data });
    } catch (error) {
      const conflict = error.code === '23505';
      res.status(error.statusCode || (conflict ? 409 : 503)).json({
        success: false,
        message: error.statusCode ? error.message
          : conflict ? 'Tài khoản, email hoặc quan hệ đã tồn tại.' : 'Không thể xử lý dữ liệu phụ huynh lúc này.',
        ...(error.errors && { errors: error.errors }),
      });
    }
  };
  const admin = ['BGH'];
  // Cổng phụ huynh dùng chung truy vấn danh sách con theo tài khoản phiên.
  router.get(['/parents/me/students', '/parent/children'], authenticateToken,
    handle(['PH'], (req) => parentStudentRepo.findStudentsByParentUserId(req.user.id)));
  router.get('/parents/statistics', authenticateToken, handle(admin, () => management.statistics()));
  for (const [path, preview] of [['preview', true], ['confirm', false]]) {
    router.post('/parents/import/' + path, authenticateToken,
      handle(admin, (req, _id, actor) => management.importLinks(req.body?.rows, actor, preview)));
  }
  router.get('/parents', authenticateToken, handle(admin, (req) => management.list(req.query)));
  router.post('/parents', authenticateToken, handle(admin, (req, _id, actor) => management.create(req.body ?? {}, actor), 201));
  router.get('/parents/:id', authenticateToken, handle(admin, (_req, id) => management.account(id)));
  router.patch('/parents/:id', authenticateToken,
    handle(admin, (req, id, actor) => management.update(id, { fullName: req.body?.fullName,
      ...(Object.hasOwn(req.body ?? {}, 'email') ? { email: req.body.email } : {}) }, actor)));
  router.patch('/parents/:id/status', authenticateToken, handle(admin, (req, id, actor) => {
    if (typeof req.body?.isActive !== 'boolean') parentError(400, 'Chọn trạng thái hợp lệ.');
    return management.update(id, { isActive: req.body.isActive }, actor);
  }));
  router.get(['/parents/:id/students', '/parent-students/:id'], authenticateToken, handle(admin, (_req, id) => management.links(id)));
  router.post(['/parents/:id/students', '/parent-students/:id'], authenticateToken, handle(admin, (req, id, actor) =>
    management.transaction((db) => management.linkBatch(db, id, req.body?.links, actor)), 201));
  for (const [method, suffix, mode] of [['patch', '', 'edit'], ['delete', '', 'unlink'], ['post', '/restore', 'restore']]) {
    router[method](['/parents/:id/students/:code' + suffix, '/parent-students/:id/:code' + suffix], authenticateToken,
      handle(admin, (req, id, actor) => management.transaction((db) =>
        management.changeLink(db, id, req.params.code, req.body ?? {}, mode, actor))));
  }
  router.get('/students/:code/parents', authenticateToken, resolveGvcnClass,
    handle(['BGH', 'GVCN'], (req) => {
      if (req.user.role === 'GVCN' && (!req.gvcnClassName || req.gvcnClassName === '__NO_CLASS__')) {
        parentError(403, 'Giáo viên chưa được phân công chủ nhiệm.');
      }
      return management.parentsOf(req.params.code, req.user.role === 'GVCN' ? req.gvcnClassName : null);
    }));
  /**
   * Kiểm tra ID phụ huynh ở hai tuyến tương thích không có tham số đường dẫn.
   * @param {unknown} raw - ID nhập từ truy vấn hoặc thân yêu cầu.
   * @returns {number} ID hợp lệ để dùng tại repository.
   * @throws {Error} Khi ID sai định dạng.
   */
  function parentId(raw) {
    const id = Number(raw);
    if (!['number', 'string'].includes(typeof raw) || !Number.isInteger(id) || id < 1 || id > 2147483647)
      parentError(400, 'ID phụ huynh không hợp lệ.');
    return id;
  }
  router.get('/parent-students', authenticateToken, handle(admin, (req) =>
    management.links(parentId(req.query.parentUserId))));
  router.post('/parent-students', authenticateToken, handle(admin, (req, _id, actor) =>
    management.transaction((db) => management.linkBatch(db, parentId(req.body?.parentUserId),
      req.body?.links ?? [req.body ?? {}], actor)), 201));
  return router;
}

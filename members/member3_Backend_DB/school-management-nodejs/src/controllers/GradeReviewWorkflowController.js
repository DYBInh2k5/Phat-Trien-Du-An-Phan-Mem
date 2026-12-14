/** Tầng HTTP và lắp ráp Express. Cập nhật các luồng KAN liên quan, Nhóm HTQLLH / Codex, 13/12/2026. */
/**
 * Định tuyến và kiểm tra quyền phúc khảo, tầng HTTP của Clean Architecture.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 12/12/2026.
 */
import { Router } from 'express';
import { rejectReview } from '../repositories/GradeReviewWorkflowRepository.js';

/**
 * Tạo router xử lý đợt, đơn, phân công và kết quả chấm lại.
 * @param {Object} deps - Middleware JWT và các dịch vụ sổ điểm.
 * @returns {import('express').Router} Router đã đăng ký quyền theo vai trò.
 */
export function createGradeReviewRouter({ authenticateToken, gradeBookService, repository, requestsOnly = false }) {
  const router = Router();
  router.use(authenticateToken);

  /**
   * Bọc endpoint với kiểm tra vai trò, ID và chuẩn hóa lỗi.
   * @param {Array<string>} roles - Các vai trò được phép.
   * @param {Function} run - Hàm xử lý nghiệp vụ.
   * @param {number} [status=200] - Mã HTTP khi thành công.
   * @returns {import('express').RequestHandler} Handler HTTP.
   */
  const handle = (roles, run, status = 200) => async (req, res) => {
    try {
      if (!roles.includes(req.user.role)) rejectReview(403, 'Bạn không có quyền thực hiện thao tác này.');
      const id = req.params.id == null ? null : Number(req.params.id);
      if (id !== null && (!Number.isInteger(id) || id <= 0 || id > 2147483647)) {
        rejectReview(400, 'Mã không hợp lệ.');
      }
      const studentCode = req.user.role === 'HS' ? await gradeBookService.resolveStudentCodeForUser(req.user) : null;
      if (req.user.role === 'HS' && !studentCode) rejectReview(403, 'Tài khoản chưa được liên kết với hồ sơ học sinh.');
      res.status(status).json({ success: true, data: await run(req, id, studentCode) });
    } catch (error) {
      if (error.code === '23505') {
        return res.status(409).json({ success: false, message: 'Mã giao dịch đã được sử dụng.' });
      }
      if (!error.statusCode) console.error('[GradeReview]', error.code || error.name);
      res.status(error.statusCode || 503).json({
        success: false, message: error.statusCode ? error.message : 'Chưa thể lưu hoặc đọc dữ liệu phúc khảo. Vui lòng thử lại.',
      });
    }
  };

  if (!requestsOnly) {
    router.get('/campaigns', handle(['BGH', 'HS'], (req) => repository.campaigns(req.user.role === 'BGH')));
    router.post('/campaigns', handle(['BGH'], (req) => repository.createCampaign(req.body ?? {}), 201));
    router.patch('/campaigns/:id/close', handle(['BGH'], (_req, id) => repository.closeCampaign(id)));
    router.get('/graders', handle(['BGH'], () => repository.graders()));
    router.get('/subjects', handle(['BGH'], () => repository.subjects()));
  }
  // Các đường dẫn tương thích đi qua cùng một vòng đời và cùng kiểm tra quyền.
  const requestsPath = requestsOnly ? '/' : '/requests';
  router.get(requestsPath, handle(['BGH', 'HS', 'GV', 'GVCN'], (req, _id, code) => repository.list(req.user, code)));
  router.post(requestsPath, handle(['HS'], (req, _id, code) => {
    const data = req.body ?? {};
    for (const id of [data.campaignId, data.gradeId]) {
      if (!Number.isInteger(id) || id <= 0 || id > 2147483647) rejectReview(400, 'Hãy chọn đợt và đầu điểm hợp lệ.');
    }
    return repository.submit(req.user, code, data);
  }, 201));
  router.patch(requestsOnly ? '/:id' : '/requests/:id', handle(['BGH', 'GV', 'GVCN'],
    (req, id) => repository.advance(id, req.user, req.body ?? {})));
  return router;
}

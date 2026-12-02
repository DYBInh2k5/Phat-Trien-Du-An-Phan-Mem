/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/middleware/dataAccessMiddleware.js
 * Vai trò: Middleware Phân Quyền Phạm Vi Dữ Liệu Lớp Chủ Nhiệm GVCN (Data Scope Middleware)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters / HTTP Middleware)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Factory DI createResolveGvcnClass({ classRepo }))
 * Mô tả:
 *   - Đối với vai trò GVCN: tự động ánh xạ req.user.id sang lớp chủ nhiệm thông qua classRepo được tiêm vào.
 *   - Nếu GVCN chưa được gán lớp: gắn cờ sentinel '__NO_CLASS__' để chặn rò rỉ dữ liệu toàn trường.
 * ==============================================================================
 */

export const GVCN_NOT_ASSIGNED_SENTINEL = '__NO_CLASS__';

/**
 * Nhà máy khởi tạo Middleware tra cứu lớp chủ nhiệm của GVCN với classRepo tiêm qua DI
 * @param {Object} deps - Phụ thuộc được tiêm từ Composition Root
 * @param {Object} deps.classRepo - Kho dữ liệu lớp học (có phương thức findByHomeroomTeacherId)
 * @returns {import('express').RequestHandler} Middleware Express phân giải req.gvcnClassName
 */
export function createResolveGvcnClass({ classRepo }) {
  return async function resolveGvcnClass(req, res, next) {
    try {
      if (req.user?.role !== 'GVCN') {
        req.gvcnClassName = null;
        return next();
      }

      const userId = req.user.id;
      const homeroomClass = await classRepo.findByHomeroomTeacherId(userId);

      if (!homeroomClass) {
        req.gvcnClassName = GVCN_NOT_ASSIGNED_SENTINEL;
      } else {
        req.gvcnClassName = homeroomClass.class_name;
      }

      return next();
    } catch (err) {
      console.error('[dataAccessMiddleware] resolveGvcnClass error:', err.message);
      req.gvcnClassName = GVCN_NOT_ASSIGNED_SENTINEL;
      return next();
    }
  };
}

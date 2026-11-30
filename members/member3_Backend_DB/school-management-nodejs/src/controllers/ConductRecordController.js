/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/controllers/ConductRecordController.js
 * Vai trò: Bộ Điều Khiển Nhật Ký Rèn Luyện (Conduct Record Interface Adapter)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Ngoại Vi (Interface Adapters)
 * Jira: KAN-177 (PBI-60) - Khen thưởng / vi phạm làm căn cứ xếp loại hạnh kiểm TT22/2021
 * Tác giả: Nguyễn Minh Quốc Bảo
 * Ngày tạo: 29/11/2026
 * Mô tả:
 *   - Cung cấp 4 điểm cuối RESTful: GET /api/conduct-records,
 *     GET /api/conduct-records/student/:studentCode, POST /api/conduct-records,
 *     DELETE /api/conduct-records/:id.
 *   - BẢO MẬT BOLA (Broken Object Level Authorization) là trọng tâm:
 *       + HS: bỏ qua hoàn toàn studentCode/className client gửi, chỉ xem của chính mình.
 *       + PH: chỉ xem dữ liệu của các con đã liên kết; gửi mã ngoài danh sách → 403.
 *       + GVCN: chưa phân công lớp (sentinel '__NO_CLASS__') → 403; khác lớp chủ nhiệm → 403.
 *   - `recorded_by` LUÔN lấy từ `req.user.username` (JWT đã xác thực), KHÔNG lấy từ body
 *     → chống giả mạo người ghi nhận.
 * ==============================================================================
 */

import { ConductRecordService } from '../services/ConductRecordService.js';
import { StudentRepository } from '../repositories/StudentRepository.js';
import { ParentStudentRepository } from '../repositories/ParentStudentRepository.js';
import { querySafe } from '../config/db.js';

/** Sentinel của middleware resolveGvcnClass khi GVCN chưa được phân công lớp chủ nhiệm. */
const SENTINEL_NO_CLASS = '__NO_CLASS__';

/**
 * Chuẩn hóa giá trị về chuỗi mã học sinh (trim + viết hoa), rỗng → null.
 * @param {string|null|undefined} value - Giá trị thô
 * @returns {string|null} Mã đã chuẩn hóa hoặc null
 */
function normalizeCode(value) {
  if (value === null || value === undefined) return null;
  const code = String(value).trim().toUpperCase();
  return code || null;
}

/**
 * Lớp ConductRecordController - Xử lý HTTP cho nhật ký rèn luyện (KAN-177)
 */
export class ConductRecordController {
  /**
   * Resolve mã học sinh của tài khoản role 'HS' đang đăng nhập.
   *
   * JWT chỉ chứa id/username/role nên phải tra CSDL:
   *   1. `users.full_name` → `students.full_name`.
   *   2. `req.user.username` ↔ `students.student_code`.
   * Không dùng bất kỳ giá trị nào từ query/body của client.
   *
   * @async
   * @param {import('express').Request} req - Yêu cầu HTTP đã qua authenticateToken
   * @returns {Promise<string|null>} Mã học sinh hoặc null nếu không xác định được
   */
  static async resolveCurrentStudentCode(req) {
    const userId = req.user?.id;

    if (userId) {
      const userRes = await querySafe('SELECT full_name FROM users WHERE id = $1 LIMIT 1', [userId]);
      const fullName = userRes?.rows?.[0]?.full_name ?? null;
      if (fullName) {
        const byNameRes = await querySafe(
          'SELECT student_code FROM students WHERE LOWER(full_name) = LOWER($1) LIMIT 1',
          [fullName]
        );
        const code = normalizeCode(byNameRes?.rows?.[0]?.student_code);
        if (code) return code;
      }
    }

    const codeFromUsername = normalizeCode(req.user?.username);
    if (codeFromUsername) {
      const student = await StudentRepository.findByStudentCode(codeFromUsername);
      if (student) {
        return normalizeCode(student.student_code || student.studentCode);
      }
    }

    return null;
  }

  /**
   * Lấy danh sách mã học sinh là con của phụ huynh đang đăng nhập.
   *
   * Dùng ParentStudentRepository.findStudentsByParentUserId — method CÓ THẬT của repo
   * (tự có fallback suy ra mã HS từ username dạng 'ph.hs0001' và ghi bổ sung liên kết).
   *
   * @async
   * @param {import('express').Request} req - Yêu cầu HTTP đã qua authenticateToken
   * @returns {Promise<Array<string>>} Danh sách mã học sinh (rỗng nếu chưa liên kết)
   */
  static async resolveParentStudentCodes(req) {
    const parentUserId = req.user?.id;
    if (!parentUserId) return [];

    const children = await ParentStudentRepository.findStudentsByParentUserId(parentUserId);
    // Khử trùng lặp + bỏ giá trị rỗng trước khi dùng để kiểm tra quyền
    return [...new Set(
      (children || []).map((child) => normalizeCode(child.studentCode)).filter(Boolean)
    )];
  }

  /**
   * Kiểm tra học sinh có thuộc lớp chủ nhiệm đang xét hay không.
   *
   * @async
   * @param {string} studentCode - Mã học sinh cần kiểm tra
   * @param {string} gvcnClassName - Lớp chủ nhiệm của GVCN (từ middleware)
   * @returns {Promise<boolean>} true nếu học sinh thuộc lớp
   */
  static async isStudentInClass(studentCode, gvcnClassName) {
    const student = await StudentRepository.findByStudentCode(studentCode);
    if (!student) return false;
    const studentClass = student.class_name || student.className || null;
    return studentClass === gvcnClassName;
  }

  /**
   * API GET /api/conduct-records?className=&recordType=&fromDate=&toDate=
   * Lấy danh sách nhật ký rèn luyện theo phạm vi quyền của người dùng.
   *
   * Ma trận phân quyền (BOLA-safe):
   *   - HS   : ép `studentCode` = mã của chính mình, bỏ qua mọi lọc lớp client gửi.
   *   - PH   : chỉ các con đã liên kết; nếu client gửi `studentCode` không thuộc danh sách → 403.
   *   - GVCN : bắt buộc có lớp chủ nhiệm, ép `className`; gửi lớp khác → 403.
   *   - BGH/GV: dùng bộ lọc client gửi.
   *
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   *
   * Response 200: { success: true, count, data }
   * Response 400: bộ lọc không hợp lệ
   * Response 403: vi phạm phạm vi dữ liệu (BOLA)
   * Response 500: lỗi hệ thống
   */
  static async getRecords(req, res) {
    try {
      const role = req.user?.role;
      const { recordType, fromDate, toDate } = req.query;

      // ── Nhánh HS: chỉ xem của chính mình ───────────────────────────────────
      if (role === 'HS') {
        const ownCode = await ConductRecordController.resolveCurrentStudentCode(req);
        if (!ownCode) {
          return res.status(403).json({
            success: false,
            message: 'Không xác định được hồ sơ học sinh của tài khoản này.',
            code: 'STUDENT_NOT_RESOLVED',
          });
        }
        // Bỏ qua className/client studentCode gửi lên — chỉ dùng mã tra từ CSDL
        const { records } = await ConductRecordService.getByStudent(ownCode, { recordType, fromDate, toDate });
        return res.json({ success: true, count: records.length, data: records });
      }

      // ── Nhánh PH: giới hạn trong danh sách con đã liên kết ─────────────────
      if (role === 'PH') {
        const childCodes = await ConductRecordController.resolveParentStudentCodes(req);
        if (childCodes.length === 0) {
          // Không có liên kết nào → trả mảng rỗng thay vì toàn bộ dữ liệu toàn trường
          return res.json({ success: true, count: 0, data: [] });
        }

        const requested = normalizeCode(req.query.studentCode || req.query.student_code);

        // BOLA: PH gửi mã học sinh KHÔNG phải con mình → từ chối thẳng bằng 403
        if (requested && !childCodes.includes(requested)) {
          return res.status(403).json({
            success: false,
            message: 'Bạn chỉ được xem nhật ký rèn luyện của con em mình.',
            code: 'BOLA_FORBIDDEN',
          });
        }

        const targetCodes = requested ? [requested] : childCodes;

        // Gộp kết quả của từng con (số con của một phụ huynh rất nhỏ)
        const grouped = await Promise.all(
          targetCodes.map((code) =>
            ConductRecordService.getByStudent(code, { recordType, fromDate, toDate })
          )
        );
        const data = grouped.flatMap((item) => item.records);
        // Sắp xếp lại sau khi gộp để thứ tự "mới nhất trước" vẫn đúng trên toàn bộ
        data.sort((a, b) => String(b.record_date || '').localeCompare(String(a.record_date || ''))
          || Number(b.id) - Number(a.id));

        return res.json({ success: true, count: data.length, data });
      }

      // ── Nhánh GVCN: bắt buộc có lớp chủ nhiệm, ép phạm vi theo lớp ─────────
      if (role === 'GVCN') {
        if (req.gvcnClassName === SENTINEL_NO_CLASS) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chưa được phân công lớp chủ nhiệm.',
            code: 'GVCN_NOT_ASSIGNED',
          });
        }

        const requestedClass = req.query.className || req.query.class_name;
        if (requestedClass && String(requestedClass).trim() !== req.gvcnClassName) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chỉ được xem nhật ký rèn luyện của lớp chủ nhiệm.',
            code: 'GVCN_SCOPE_VIOLATION',
          });
        }

        const requestedStudent = normalizeCode(req.query.studentCode || req.query.student_code);
        if (requestedStudent) {
          // HS được chỉ định phải thuộc lớp chủ nhiệm, nếu không → 403
          const inClass = await ConductRecordController.isStudentInClass(requestedStudent, req.gvcnClassName);
          if (!inClass) {
            return res.status(403).json({
              success: false,
              message: 'Học sinh này không thuộc lớp chủ nhiệm của bạn.',
              code: 'GVCN_SCOPE_VIOLATION',
            });
          }
        }

        const data = await ConductRecordService.getAll({
          className: req.gvcnClassName,
          studentCode: requestedStudent || undefined,
          recordType,
          fromDate,
          toDate,
        });
        return res.json({ success: true, count: data.length, data });
      }

      // ── Nhánh BGH / GV: dùng bộ lọc client gửi ─────────────────────────────
      const data = await ConductRecordService.getAll({
        className: req.query.className || req.query.class_name,
        studentCode: req.query.studentCode || req.query.student_code,
        recordType,
        fromDate,
        toDate,
      });
      return res.json({ success: true, count: data.length, data });
    } catch (err) {
      return ConductRecordController.handleError(res, err, '[ConductRecordController.getRecords]');
    }
  }

  /**
   * API GET /api/conduct-records/student/:studentCode
   * Lấy nhật ký rèn luyện của một học sinh kèm thống kê tổng hợp.
   *
   * Kiểm tra phạm vi ở cấp đối tượng (BOLA) trước khi trả dữ liệu:
   *   - HS   : mã trên URL phải là của chính mình, nếu không → 403.
   *   - PH   : mã phải nằm trong danh sách con đã liên kết, nếu không → 403.
   *   - GVCN : học sinh phải thuộc lớp chủ nhiệm, nếu không → 403.
   *
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   *
   * Response 200: { success: true, count, data, summary }
   * Response 400: mã học sinh không hợp lệ
   * Response 403: ngoài phạm vi dữ liệu được phép
   * Response 404: không tìm thấy học sinh (khi BGH/GV tra cứu)
   * Response 500: lỗi hệ thống
   */
  static async getStudentRecords(req, res) {
    try {
      const role = req.user?.role;
      const studentCode = normalizeCode(req.params.studentCode);

      if (!studentCode) {
        return res.status(400).json({
          success: false,
          message: 'Mã học sinh không hợp lệ.',
          code: 'VALIDATION_ERROR',
        });
      }

      const { recordType, fromDate, toDate } = req.query;

      // ── HS: chỉ được xem chính mình ────────────────────────────────────────
      if (role === 'HS') {
        const ownCode = await ConductRecordController.resolveCurrentStudentCode(req);
        if (!ownCode || ownCode !== studentCode) {
          return res.status(403).json({
            success: false,
            message: 'Bạn chỉ được xem nhật ký rèn luyện của chính mình.',
            code: 'BOLA_FORBIDDEN',
          });
        }
      }

      // ── PH: chỉ được xem con đã liên kết ──────────────────────────────────
      if (role === 'PH') {
        const childCodes = await ConductRecordController.resolveParentStudentCodes(req);
        if (!childCodes.includes(studentCode)) {
          return res.status(403).json({
            success: false,
            message: 'Bạn chỉ được xem nhật ký rèn luyện của con em mình.',
            code: 'BOLA_FORBIDDEN',
          });
        }
      }

      // ── GVCN: chỉ được xem học sinh lớp chủ nhiệm ─────────────────────────
      if (role === 'GVCN') {
        if (req.gvcnClassName === SENTINEL_NO_CLASS) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chưa được phân công lớp chủ nhiệm.',
            code: 'GVCN_NOT_ASSIGNED',
          });
        }
        const inClass = await ConductRecordController.isStudentInClass(studentCode, req.gvcnClassName);
        if (!inClass) {
          return res.status(403).json({
            success: false,
            message: 'Học sinh này không thuộc lớp chủ nhiệm của bạn.',
            code: 'GVCN_SCOPE_VIOLATION',
          });
        }
      }

      const { records, summary } = await ConductRecordService.getByStudent(studentCode, {
        recordType,
        fromDate,
        toDate,
      });

      return res.json({
        success: true,
        count: records.length,
        data: records,
        summary,
      });
    } catch (err) {
      return ConductRecordController.handleError(res, err, '[ConductRecordController.getStudentRecords]');
    }
  }

  /**
   * API POST /api/conduct-records
   * Ghi nhận một bản ghi khen thưởng / vi phạm.
   *
   * Lưu ý bảo mật:
   *   - `recorded_by` LUÔN lấy từ `req.user.username` (JWT) — giá trị `recordedBy`
   *     do client gửi trong body bị BỎ QUA HOÀN TOÀN để chống giả mạo người ghi nhận.
   *   - GVCN chỉ ghi nhận cho học sinh thuộc lớp chủ nhiệm.
   *   - HS/PH bị chặn ở tầng route (authorizeRoles) nhưng vẫn kiểm tra lại phòng thủ.
   *
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   *
   * Response 201: { success: true, message: 'Đã ghi nhận thành công!', data }
   * Response 400: dữ liệu không hợp lệ
   * Response 403: không có quyền ghi nhận / ngoài lớp chủ nhiệm
   * Response 404: không tìm thấy học sinh
   * Response 500: lỗi hệ thống
   */
  static async createRecord(req, res) {
    try {
      const role = req.user?.role;
      const body = { ...(req.body ?? {}) };

      // ── Phòng thủ: HS/PH không có quyền ghi nhận rèn luyện ────────────────
      if (role === 'HS' || role === 'PH') {
        return res.status(403).json({
          success: false,
          message: 'Chỉ giáo viên hoặc Ban Giám Hiệu mới được ghi nhận rèn luyện.',
          code: 'FORBIDDEN',
        });
      }

      // ── GVCN: bắt buộc có lớp và học sinh phải thuộc lớp chủ nhiệm ────────
      if (role === 'GVCN') {
        if (req.gvcnClassName === SENTINEL_NO_CLASS) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chưa được phân công lớp chủ nhiệm.',
            code: 'GVCN_NOT_ASSIGNED',
          });
        }

        const targetStudent = normalizeCode(body.studentCode ?? body.student_code);
        if (!targetStudent) {
          return res.status(400).json({
            success: false,
            message: 'Vui lòng nhập mã học sinh (studentCode).',
            code: 'VALIDATION_ERROR',
          });
        }

        const inClass = await ConductRecordController.isStudentInClass(targetStudent, req.gvcnClassName);
        if (!inClass) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chỉ được ghi nhận rèn luyện cho học sinh lớp chủ nhiệm.',
            code: 'GVCN_SCOPE_VIOLATION',
          });
        }

        // Ép lớp theo đúng lớp chủ nhiệm (không tin className client gửi)
        body.className = req.gvcnClassName;
      }

      // username người ghi nhận lấy từ JWT (trusted) — TUYỆT ĐỐI không lấy từ body
      const recordedBy = req.user?.username ?? null;

      const created = await ConductRecordService.createRecord(body, recordedBy);
      return res.status(201).json({
        success: true,
        message: 'Đã ghi nhận thành công!',
        data: created,
      });
    } catch (err) {
      return ConductRecordController.handleError(res, err, '[ConductRecordController.createRecord]');
    }
  }

  /**
   * API DELETE /api/conduct-records/:id
   * Xóa một bản ghi rèn luyện.
   *
   * Phân quyền: CHỈ BGH hoặc GVCN đúng lớp chủ nhiệm của bản ghi.
   * GV (giáo viên bộ môn) tuy được route cho phép đi qua nhưng bị từ chối tại đây
   * để bảo đảm nguyên tắc "chỉ người có trách nhiệm hạnh kiểm mới được xóa".
   *
   * @async
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @returns {Promise<void>}
   *
   * Response 200: { success: true, message: 'Đã xóa bản ghi thành công!' }
   * Response 400: id không hợp lệ
   * Response 403: không có quyền xóa / ngoài lớp chủ nhiệm
   * Response 404: không tìm thấy bản ghi
   * Response 500: lỗi hệ thống
   */
  static async deleteRecord(req, res) {
    try {
      const role = req.user?.role;

      // ── Chỉ BGH hoặc GVCN được xóa ────────────────────────────────────────
      if (role !== 'BGH' && role !== 'GVCN') {
        return res.status(403).json({
          success: false,
          message: 'Chỉ Ban Giám Hiệu hoặc Giáo viên chủ nhiệm mới được xóa bản ghi rèn luyện.',
          code: 'FORBIDDEN',
        });
      }

      // ── GVCN: chỉ xóa bản ghi thuộc lớp chủ nhiệm ──────────────────────────
      if (role === 'GVCN') {
        if (req.gvcnClassName === SENTINEL_NO_CLASS) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chưa được phân công lớp chủ nhiệm.',
            code: 'GVCN_NOT_ASSIGNED',
          });
        }

        // Đọc bản ghi trước để so sánh lớp (null nếu không tồn tại → 404 bên dưới)
        const record = await ConductRecordService.findRecordById(req.params.id);
        if (!record) {
          return res.status(404).json({
            success: false,
            message: `Không tìm thấy bản ghi rèn luyện có mã ${req.params.id}.`,
            code: 'NOT_FOUND',
          });
        }

        if (record.class_name !== req.gvcnClassName) {
          return res.status(403).json({
            success: false,
            message: 'GVCN chỉ được xóa bản ghi rèn luyện của lớp chủ nhiệm.',
            code: 'GVCN_SCOPE_VIOLATION',
          });
        }
      }

      await ConductRecordService.deleteRecord(req.params.id);
      return res.json({
        success: true,
        message: 'Đã xóa bản ghi thành công!',
      });
    } catch (err) {
      return ConductRecordController.handleError(res, err, '[ConductRecordController.deleteRecord]');
    }
  }

  /**
   * Ánh xạ lỗi nghiệp vụ sang mã HTTP chuẩn và ghi log lỗi bất ngờ.
   *
   * @param {import('express').Response} res - Đối tượng phản hồi
   * @param {Error} err - Lỗi bắt được trong khối try/catch
   * @param {string} context - Nhãn log (tên method) để truy vết
   * @returns {import('express').Response} Phản hồi JSON đã gửi
   */
  static handleError(res, err, context = '[ConductRecordController]') {
    // Lỗi nghiệp vụ có mã do Service ném ra
    if (err?.code === 'NOT_FOUND') {
      return res.status(404).json({ success: false, message: err.message, code: err.code });
    }
    if (err?.code === 'FORBIDDEN') {
      return res.status(403).json({ success: false, message: err.message, code: err.code });
    }
    if (err?.code === 'VALIDATION_ERROR') {
      return res.status(400).json({ success: false, message: err.message, code: err.code });
    }
    // Còn lại: ràng buộc CHECK của PostgreSQL hoặc lỗi hệ thống ngoài tầm kiểm soát
    console.error(`${context}`, err);
    return res.status(500).json({
      success: false,
      message: err?.message || 'Lỗi hệ thống khi xử lý nhật ký rèn luyện.',
    });
  }
}

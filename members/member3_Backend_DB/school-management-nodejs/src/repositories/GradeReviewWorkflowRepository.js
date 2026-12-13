/**
 * Quy trình phúc khảo và giao dịch PostgreSQL, tầng Data Access.
 * Tác giả: Nhóm HTQLLH / Codex. Cập nhật 13/12/2026.
 */
import { pool } from '../config/db.js';
import { normalizeGradeSemester, normalizeSubjectKey } from '../domain/gradeIdentity.js';
import { GradeBookService } from '../services/GradeBookService.js';

export const SCORE_FIELDS = [
  'score_oral', 'score_oral_2', 'score_15m', 'score_15m_2',
  'score_1hour', 'score_mid_term', 'score_final_term',
];

/**
 * Ngắt thao tác với mã HTTP nghiệp vụ.
 * @param {number} statusCode - Mã HTTP.
 * @param {string} message - Thông báo cho giao diện.
 * @throws {Error} Lỗi nghiệp vụ.
 */
export function rejectReview(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

/**
 * Chuẩn hóa điểm, giữ nguyên điểm 0 và hỗ trợ trường tùy chọn.
 * @param {unknown} input - Giá trị điểm ở giao diện.
 * @param {boolean} optional - Cho phép bỏ trống.
 * @returns {number|null} Điểm một chữ số thập phân.
 * @throws {Error} Khi điểm nằm ngoài khoảng hợp lệ.
 */
function score(input, optional = false) {
  if (input == null || (typeof input === 'string' && !input.trim())) {
    if (optional) return null;
    rejectReview(400, 'Vui lòng nhập điểm.');
  }
  const value = Number(input);
  if (!['string', 'number'].includes(typeof input) || !Number.isFinite(value) || value < 0 || value > 10) {
    rejectReview(400, 'Điểm phải nằm trong khoảng từ 0 đến 10.');
  }
  return Math.round(value * 10) / 10;
}

/** Kho dữ liệu phúc khảo. Lỗi PostgreSQL được trả về để người dùng có thể thử lại. */
export class GradeReviewWorkflowRepository {
  /**
   * Thực thi ghi nguyên tử và giải phóng kết nối kể cả khi rollback.
   * @param {Function} work - Thao tác nhận client giao dịch.
   * @returns {Promise<Object>} Kết quả ghi.
   * @throws {Error} Khi thao tác hoặc PostgreSQL thất bại.
   */
  async transaction(work) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Trả danh sách đợt với quyền xem đầy đủ dành cho BGH.
   * @param {boolean} all - BGH có thể xem cả đợt đóng.
   * @returns {Promise<Array<Object>>} Danh sách đợt.
   */
  async campaigns(all) {
    const { rows } = await pool.query(
      `SELECT id,title,semester,school_year,opens_at,closes_at,subject_names,closed_at
       FROM grade_review_campaigns WHERE $1::boolean OR
       (closed_at IS NULL AND NOW() BETWEEN opens_at AND closes_at) ORDER BY id DESC`, [all],
    );
    return rows;
  }

  /**
   * Lấy danh mục môn tính điểm dùng để mở đợt phúc khảo.
   * @returns {Promise<Array<string>>} Tên môn duy nhất, ưu tiên bản ghi cũ hơn trong danh mục.
   */
  async subjects() {
    const { rows } = await pool.query("SELECT name FROM subjects WHERE evaluation_mode = 'SCORE' ORDER BY id");
    const unique = new Map();
    for (const { name } of rows) {
      const key = normalizeSubjectKey(name);
      if (key && !unique.has(key)) unique.set(key, name);
    }
    return [...unique.values()].sort((a, b) => a.localeCompare(b, 'vi'));
  }

  /**
   * Cấu hình một đợt với khoảng thời gian, môn được đăng ký cho luồng phúc khảo miễn phí.
   * @param {Object} data - Cấu hình do BGH nhập.
   * @returns {Promise<Object>} Đợt vừa tạo.
   * @throws {Error} Khi cấu hình không hợp lệ.
   */
  async createCampaign(data) {
    const title = String(data.title ?? '').trim();
    const subjects = Array.isArray(data.subjectNames)
      ? [...new Set(data.subjectNames.map((name) => String(name).trim()).filter(Boolean))] : [];
    const start = new Date(data.opensAt ?? '');
    const end = new Date(data.closesAt ?? '');
    if (!title || title.length > 120 || !['HK1', 'HK2'].includes(data.semester) ||
        !/^\d{4}-\d{4}$/.test(data.schoolYear ?? '') || !(end > start) || end <= new Date() ||
        !subjects.length || subjects.length > 50 || subjects.some((name) => name.length > 50)) {
      rejectReview(400, 'Kiểm tra tên đợt, học kỳ, thời hạn và danh sách môn.');
    }
    const catalog = new Map((await this.subjects()).map((name) => [normalizeSubjectKey(name), name]));
    const selected = [...new Set(subjects.map((name) => catalog.get(normalizeSubjectKey(name))))];
    if (selected.includes(undefined)) rejectReview(400, 'Có môn phúc khảo không thuộc danh mục môn tính điểm.');
    const { rows: [campaign] } = await pool.query(
      `INSERT INTO grade_review_campaigns (title, semester, school_year, opens_at, closes_at, subject_names)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id,title,semester,school_year,opens_at,closes_at,subject_names,closed_at`,
      [title, data.semester, data.schoolYear, start, end, selected],
    );
    return campaign;
  }

  /**
   * Đóng nhận đơn, giữ nguyên tiến độ xử lý các đơn đã gửi.
   * @param {number} id - ID đợt.
   * @returns {Promise<Object>} Đợt đã đóng.
   */
  async closeCampaign(id) {
    const { rows: [row] } = await pool.query(
      'UPDATE grade_review_campaigns SET closed_at = COALESCE(closed_at, NOW()) WHERE id = $1 RETURNING id,title,semester,school_year,opens_at,closes_at,subject_names,closed_at', [id],
    );
    if (!row) rejectReview(404, 'Không tìm thấy đợt phúc khảo.');
    return row;
  }

  /**
   * Liệt kê tài khoản có thể được giao chấm.
   * @returns {Promise<Array<Object>>} Danh sách giáo viên đang hoạt động.
   */
  async graders() {
    const { rows } = await pool.query(
      "SELECT id, full_name, username FROM users WHERE role IN ('GV','GVCN') AND is_active = TRUE ORDER BY full_name",
    );
    return rows;
  }

  /**
   * Tạo đơn cho một đầu điểm chính thức thuộc học sinh xác thực.
   * @param {Object} user - Tài khoản học sinh.
   * @param {string} studentCode - Mã học sinh đã xác minh.
   * @param {Object} data - ID đợt, dòng điểm, cột điểm và lý do.
   * @returns {Promise<Object>} Đơn mới ở trạng thái chờ tiếp nhận.
   * @throws {Error} Khi ngoài thời hạn, trùng đơn hoặc không đủ điều kiện.
   */
  async submit(user, studentCode, data) {
    const reason = String(data.reason ?? '').trim();
    if (!reason || reason.length > 2000 || !SCORE_FIELDS.includes(data.scoreField)) {
      rejectReview(400, 'Hãy chọn đầu điểm và nhập lý do tối đa 2.000 ký tự.');
    }
    const expected = score(data.expectedScore, true);
    return this.transaction(async (db) => {
      // Khóa đợt trong thời gian ghi để thao tác đóng và tiếp nhận có thứ tự nhất quán.
      const { rows: [campaign] } = await db.query(
        `SELECT * FROM grade_review_campaigns WHERE id = $1 AND closed_at IS NULL
         AND clock_timestamp() BETWEEN opens_at AND closes_at FOR SHARE`, [data.campaignId],
      );
      if (!campaign) rejectReview(409, 'Đợt phúc khảo đã đóng hoặc chưa đến thời gian nhận đơn.');
      const { rows: [grade] } = await db.query(
        `SELECT gb.*, s.name AS catalog_name, s.evaluation_mode, origin.grader_user_id AS original_grader_id
         FROM grade_books gb
         LEFT JOIN LATERAL (
           SELECT name, evaluation_mode FROM subjects WHERE code = gb.subject_name OR name = gb.subject_name
           ORDER BY (code = gb.subject_name) DESC, id LIMIT 1
         ) s ON TRUE
         LEFT JOIN grade_score_origins origin ON origin.grade_id = gb.id AND origin.score_field = $3
         WHERE gb.id = $1 AND gb.student_code = $2 AND gb.deleted_at IS NULL`, [data.gradeId, studentCode, data.scoreField],
      );
      const subjectKey = normalizeSubjectKey(grade?.catalog_name || grade?.subject_name);
      const subjectName = campaign.subject_names.find((name) => normalizeSubjectKey(name) === subjectKey);
      const semester = normalizeGradeSemester(grade?.semester);
      if (!grade || !['APPROVED', 'LOCKED'].includes(grade.status) || grade.evaluation_mode === 'COMMENT' ||
          grade[data.scoreField] == null || semester !== campaign.semester ||
          grade.school_year !== campaign.school_year || !subjectName) {
        rejectReview(400, 'Đầu điểm chưa công bố hoặc không thuộc phạm vi đợt phúc khảo.');
      }
      // Khóa duy nhất chặn gửi lặp cùng đầu điểm, kể cả hai yêu cầu đồng thời.
      const { rows: [request] } = await db.query(
        `INSERT INTO grade_review_requests
          (campaign_id, grade_id, score_field, student_user_id, student_code, subject_name,
           semester, school_year, reason, current_score, expected_score, original_grader_id, workflow_state)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'PENDING')
         ON CONFLICT (grade_id, score_field) WHERE campaign_id IS NOT NULL DO NOTHING RETURNING id, workflow_state`,
        [campaign.id, grade.id, data.scoreField, user.id, studentCode, subjectName,
          semester, grade.school_year, reason, grade[data.scoreField], expected, grade.original_grader_id],
      );
      if (!request) rejectReview(409, 'Đầu điểm này đã được gửi phúc khảo.');
      return request;
    });
  }

  /**
   * Lấy danh sách đơn theo vai trò. Giáo viên chỉ nhận dữ liệu đã ẩn danh.
   * @param {Object} user - Tài khoản xác thực.
   * @param {string|null} studentCode - Mã học sinh dùng để đọc cả đơn cũ của chính mình.
   * @returns {Promise<Array<Object>>} Danh sách được phép xem.
   */
  async list(user, studentCode) {
    if (['GV', 'GVCN'].includes(user.role)) {
      const { rows } = await pool.query(
        `SELECT id, subject_name, semester, school_year, score_field, anonymized_work,
                workflow_state, proposed_score, grading_note, created_at,
                grader_id = $1 AS "canGrade",
                reviewer_user_id = $1 AND grader_id <> $1 AND original_grader_id <> $1 AS "canDecide"
         FROM grade_review_requests WHERE grader_id = $1 OR reviewer_user_id = $1 ORDER BY id DESC`, [user.id],
      );
      return rows;
    }
    const { rows } = await pool.query(
      `SELECT r.id,r.campaign_id,r.student_code,r.subject_name,r.semester,r.school_year,r.score_field,
              r.reason,r.current_score,r.expected_score,r.proposed_score,r.final_score,r.grading_note,
              r.reviewer_note,r.reviewed_by,r.anonymized_work,r.workflow_state,
              origin.grader_user_id AS original_grader_id, origin.grader_name AS original_grader_name,
              origin.grader_username AS original_grader_username,
              COALESCE(r.workflow_state,r.status) AS display_state,c.title AS campaign_title
       FROM grade_review_requests r LEFT JOIN grade_review_campaigns c ON c.id = r.campaign_id
       LEFT JOIN grade_score_origins origin ON $1::boolean AND origin.grade_id = r.grade_id AND origin.score_field = r.score_field
       WHERE $1::boolean OR r.student_user_id = $2 OR (r.student_user_id IS NULL AND r.student_code = $3)
       ORDER BY r.id DESC`, [user.role === 'BGH', user.id, studentCode],
    );
    if (user.role === 'BGH') return rows;
    return rows.map(({ student_code, anonymized_work, proposed_score, grading_note,
      original_grader_id, original_grader_name, original_grader_username, ...row }) => ({
      ...row,
      ...(row.display_state === 'COMPLETED' ? { proposed_score, grading_note } : {}),
    }));
  }

  /**
   * Điều phối thay đổi trạng thái theo vai trò, khóa đơn và ghi audit trong cùng giao dịch.
   * @param {number} id - ID đơn.
   * @param {Object} user - Tài khoản thực hiện.
   * @param {Object} data - Hành động và dữ liệu của bước xử lý.
   * @returns {Promise<Object>} ID và trạng thái mới.
   * @throws {Error} Khi sai quyền, trạng thái hoặc dữ liệu nghiệp vụ.
   */
  async advance(id, user, data) {
    return this.transaction(async (db) => {
      const { rows: [row] } = await db.query(
        `SELECT r.*, origin.grader_user_id AS verified_original_grader_id FROM grade_review_requests r
         JOIN grade_review_campaigns c ON c.id = r.campaign_id
         LEFT JOIN grade_score_origins origin ON origin.grade_id = r.grade_id AND origin.score_field = r.score_field
         WHERE r.id = $1 FOR UPDATE OF r`, [id],
      );
      if (!row) rejectReview(404, 'Không tìm thấy đơn thuộc đợt phúc khảo.');
      const isTeacher = ['GV', 'GVCN'].includes(user.role);
      const isGrader = isTeacher && Number(row.grader_id) === Number(user.id);
      // Giáo viên quyết định phải được giao đúng đơn và độc lập với cả hai người chấm.
      const independentReviewer = isTeacher && Number(row.reviewer_user_id) === Number(user.id)
        && !isGrader && Number(row.original_grader_id) !== Number(user.id);
      const allowed = data.action === 'grade' ? isGrader
        : user.role === 'BGH' || (independentReviewer && ['publish', 'reject'].includes(data.action));
      if (!allowed) {
        rejectReview(403, 'Bạn không được xử lý đơn phúc khảo này.');
      }
      const transitions = {
        assign: ['PENDING'], grade: ['ASSIGNED'], publish: ['GRADED'],
        reject: user.role === 'BGH' ? ['PENDING', 'GRADED'] : ['GRADED'],
      };
      if (!Object.hasOwn(transitions, data.action) || !transitions[data.action].includes(row.workflow_state)) {
        rejectReview(409, 'Đơn không ở bước xử lý phù hợp.');
      }

      let next = row.workflow_state;
      let finalScore = null;
      let auditGrade = null;
      const note = typeof data.note === 'string' ? data.note.trim().slice(0, 2000) : '';
      if (data.action === 'assign') {
        const grader = Number(data.graderId);
        // Chỉ nguồn gốc của đúng ô điểm được dùng để xác minh người chấm ban đầu.
        const original = row.verified_original_grader_id;
        if (original == null) rejectReview(409, 'Đầu điểm này chưa có thông tin xác thực về người chấm ban đầu.');
        if (Object.hasOwn(data, 'originalGraderId') && Number(data.originalGraderId) !== original) {
          rejectReview(400, 'Không thể thay đổi người chấm ban đầu đã ghi nhận.');
        }
        const reviewer = data.reviewerId === '' || data.reviewerId == null ? null : Number(data.reviewerId);
        const work = String(data.anonymizedWork ?? '').trim();
        if (!Number.isInteger(grader) || grader === original ||
            !work || work.length > 500 || !/^https:\/\/[^\s]+$/i.test(work)) {
          rejectReview(400, 'Chọn người chấm lại khác người chấm ban đầu và cung cấp liên kết HTTPS đến bài đã ẩn danh.');
        }
        if (reviewer !== null && (!Number.isInteger(reviewer) || reviewer === grader || reviewer === original)) {
          rejectReview(400, 'Người duyệt phải khác người chấm ban đầu và người chấm lại.');
        }
        const staff = [grader];
        if (reviewer !== null) staff.push(reviewer);
        if (staff.some((accountId) => accountId < 1 || accountId > 2147483647)) {
          rejectReview(400, 'Mã tài khoản chấm hoặc duyệt không hợp lệ.');
        }
        const { rows } = await db.query(
          "SELECT id FROM users WHERE id = ANY($1::int[]) AND role IN ('GV','GVCN') AND is_active = TRUE",
          [staff],
        );
        if (rows.length !== staff.length) rejectReview(400, 'Tài khoản chấm hoặc duyệt không hợp lệ.');
        await db.query(
          'UPDATE grade_review_requests SET grader_id=$2, original_grader_id=$3, anonymized_work=$4, reviewer_user_id=$5 WHERE id=$1',
          [id, grader, original, work, reviewer],
        );
        next = 'ASSIGNED';
      } else if (data.action === 'grade') {
        const proposed = score(data.proposedScore);
        if (!note) rejectReview(400, 'Hãy ghi nhận nhận xét chấm lại.');
        await db.query('UPDATE grade_review_requests SET proposed_score=$2, grading_note=$3 WHERE id=$1',
          [id, proposed, note]);
        next = 'GRADED';
      } else {
        next = data.action === 'reject' ? 'REJECTED' : 'COMPLETED';
        // Mọi quyết định đều cần lý do trước khi ghi điểm và nhật ký, kể cả của BGH.
        if (!note) {
          rejectReview(400, 'Hãy nhập lý do hoặc ghi chú cho quyết định phúc khảo.');
        }
        if (next === 'COMPLETED') {
          finalScore = score(row.proposed_score);
          auditGrade = await this.applyResult(db, row, finalScore);
        }
        await db.query(
          `UPDATE grade_review_requests SET final_score=$2, reviewer_note=$3, reviewed_by=$4,
           reviewed_at=NOW(), status=$5 WHERE id=$1`,
          [id, finalScore, note, user.username, next === 'REJECTED' ? 'REJECTED' : 'APPROVED'],
        );
        // Thông báo theo đúng tài khoản học sinh, được commit cùng kết quả và sổ điểm.
        await db.query(
          `INSERT INTO notifications (title, content, type, sender_id, sender_role, recipients, related_semester)
           SELECT $1,$2,'GRADE_REVIEW_RESULT',$3,$4,ARRAY[username]::text[],$5 FROM users WHERE id=$6`,
          [`Kết quả phúc khảo: ${row.subject_name}`,
            next === 'REJECTED' ? `Đơn PK${id} bị từ chối. ${note}`
              : `Đơn PK${id} đã hoàn tất. Điểm kết quả: ${finalScore}. ${note}`,
            user.username, user.role, row.semester, row.student_user_id],
        );
      }
      await db.query('UPDATE grade_review_requests SET workflow_state=$2 WHERE id=$1', [id, next]);
      await db.query(
        `INSERT INTO audit_logs (action, username, role, entity, entity_id, previous_value, new_value)
         VALUES ($1,$2,$3,'grade_review_requests',$4,$5,$6)`,
        [`GRADE_REVIEW_${data.action.toUpperCase()}`, user.username, user.role, String(id),
          JSON.stringify({ state: row.workflow_state, score: row.current_score }),
          JSON.stringify({ state: next, finalScore, gradeChange: auditGrade, note: note || null })],
      );
      return { id, workflow_state: next };
    });
  }

  /**
   * Công bố điểm dưới khóa dòng; giữ trạng thái khóa sổ và từ chối dữ liệu đã thay đổi.
   * @param {Object} db - Kết nối đang trong giao dịch.
   * @param {Object} row - Đơn đã chấm.
   * @param {number} finalScore - Điểm được người có quyền duyệt công bố.
   * @returns {Promise<Object|null>} Thay đổi ghi audit hoặc null khi giữ nguyên.
   * @throws {Error} Nếu điểm gốc không còn khớp hoặc hồ sơ đã xóa.
   */
  async applyResult(db, row, finalScore) {
    if (!SCORE_FIELDS.includes(row.score_field)) rejectReview(409, 'Đầu điểm không hợp lệ.');
    // Lấy khóa bảng trước khóa dòng như luồng lưu sổ điểm để tránh khóa chéo.
    await db.query('LOCK TABLE grade_books IN ROW EXCLUSIVE MODE');
    const { rows: [grade] } = await db.query(
      'SELECT * FROM grade_books WHERE id=$1 AND student_code=$2 AND deleted_at IS NULL FOR UPDATE',
      [row.grade_id, row.student_code],
    );
    if (!grade || grade[row.score_field] == null || Number(grade[row.score_field]) !== Number(row.current_score)) {
      rejectReview(409, 'Điểm gốc đã thay đổi. Cần đối soát trước khi công bố.');
    }
    if (finalScore === Number(row.current_score)) return null;
    const revised = GradeBookService.calculateTBM({ ...grade, [row.score_field]: finalScore }, 'SCORE');
    // Tên cột nội suy chỉ lấy từ danh sách cố định, giá trị nghiệp vụ dùng tham số SQL.
    await db.query(
      `UPDATE grade_books SET ${row.score_field}=$2, average_score=$3,
       grade_letter=$4, version=version+1 WHERE id=$1`,
      [row.grade_id, finalScore, revised.averageScore, revised.gradeLetter],
    );
    return { gradeId: row.grade_id, field: row.score_field, before: row.current_score, after: finalScore,
      averageBefore: grade.average_score, averageAfter: revised.averageScore };
  }
}

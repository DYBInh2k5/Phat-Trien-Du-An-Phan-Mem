/**
 * Quản lý tài khoản PH, liên kết và nhật ký giao dịch PostgreSQL public.
 * Tầng truy cập dữ liệu. Tác giả: Nhóm HTQLLH / Codex, cập nhật 13/12/2026.
 */
import bcrypt from 'bcryptjs';
import { pool, query } from '../config/db.js';

const accountFields = 'id, username, full_name, email, is_active, created_at';
const relationships = new Set(['Cha', 'Mẹ', 'Người giám hộ', 'Ông', 'Bà', 'Anh/Chị', 'Khác', 'Phụ huynh']);

/**
 * Kiểm tra email phụ huynh theo định dạng và độ dài quy định của API.
 * @param {string} email - Email đã được chuẩn hóa từ biểu mẫu.
 * @returns {boolean} Email có một dấu @ và miền có dấu chấm phân cách.
 */
function isValidParentEmail(email) {
  if (email.length > 255 || /\s/.test(email)) return false;
  const at = email.indexOf('@');
  if (at < 1 || email.indexOf('@', at + 1) !== -1) return false;

  // Tìm dấu chấm sau ít nhất một ký tự ở miền để tránh quay lui trên đầu vào.
  const domainDot = email.indexOf('.', at + 2);
  return domainDot !== -1 && domainDot < email.length - 1;
}

/**
 * Dừng thao tác quản lý phụ huynh bằng lỗi có mã HTTP.
 * @param {number} statusCode - Mã phản hồi HTTP.
 * @param {string} message - Lý do từ chối.
 * @returns {never} Luôn kết thúc bằng ngoại lệ.
 * @throws {Error} Lỗi nghiệp vụ có statusCode để tầng HTTP trả đúng mã.
 */
export function parentError(statusCode, message) {
  throw Object.assign(new Error(message), { statusCode });
}

/**
 * Ghi audit trong cùng giao dịch với thao tác nghiệp vụ.
 * @param {Object} db - Client PostgreSQL.
 * @param {Object} actor - Tài khoản và IP đã xác thực.
 * @param {string} action - Sự kiện.
 * @param {string} target - Khóa đối tượng.
 * @param {Object|null} before - Dữ liệu cũ.
 * @param {Object|null} after - Dữ liệu mới không chứa mật khẩu.
 * @returns {Promise<void>}
 */
async function audit(db, actor, action, target, before, after) {
  await db.query(
    `INSERT INTO audit_logs (action, username, role, entity, entity_id, previous_value, new_value, ip_address)
     VALUES ($1,$2,$3,'parent_students',$4,$5,$6,$7)`,
    [action, actor.username, actor.role, String(target), JSON.stringify(before), JSON.stringify(after), actor.ip?.slice(0, 45) || null],
  );
}

/** Kho quản lý dùng PostgreSQL nghiêm ngặt và không lưu dự phòng trong bộ nhớ. */
export class ParentManagementRepository {
  /**
   * Bọc thao tác nguyên tử hoặc preview rollback.
   * @param {Function} work - Thao tác nhận client.
   * @param {boolean} [preview=false] - Chỉ kiểm tra rồi rollback.
   * @returns {Promise<unknown>} Kết quả thao tác.
   */
  async transaction(work, preview = false) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      const data = await work(db);
      await db.query(preview ? 'ROLLBACK' : 'COMMIT');
      return data;
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
  }

  /**
   * Tìm, lọc và phân trang tài khoản phụ huynh.
   * @param {Object} options - Tìm kiếm, lớp, trạng thái và thứ tự.
   * @returns {Promise<Object>} Trang dữ liệu và tổng số dòng.
   */
  async list(options) {
    const page = Math.max(1, Math.min(100000, Number.parseInt(options.page, 10) || 1));
    const limit = Math.max(1, Math.min(100, Number.parseInt(options.limit, 10) || 20));
    const sort = options.sort === 'username' ? 'username' : 'full_name';
    const direction = options.direction === 'desc' ? 'DESC' : 'ASC';
    const params = [String(options.search ?? '').trim(), options.status === 'active' ? true : options.status === 'locked' ? false : null,
      ['linked', 'unlinked'].includes(options.linked) ? options.linked : null, String(options.className ?? '').trim()];
    const from = `FROM users u
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object('studentCode', s.student_code, 'studentName', s.full_name, 'className', s.class_name)
               ORDER BY s.full_name) AS children
        FROM parent_students ps JOIN students s ON s.student_code = ps.student_code AND s.deleted_at IS NULL
        WHERE ps.parent_user_id = u.id AND ps.deleted_at IS NULL
      ) rel ON TRUE
      WHERE u.role = 'PH' AND ($1 = '' OR concat_ws(' ',u.full_name,u.username,u.email) ILIKE '%' || $1 || '%')
        AND ($2::boolean IS NULL OR u.is_active = $2)
        AND ($3::text IS NULL OR (rel.children IS NOT NULL) = ($3 = 'linked'))
        AND ($4 = '' OR EXISTS (SELECT 1 FROM jsonb_array_elements(rel.children) child WHERE child->>'className' = $4))`;
    const [count, result] = await Promise.all([
      query(`SELECT count(*)::int AS total ${from}`, params),
      query(`SELECT u.id,u.username,u.full_name,u.email,u.is_active,COALESCE(rel.children,'[]'::jsonb) AS students
       ${from} ORDER BY u.${sort} ${direction}, u.id LIMIT $5 OFFSET $6`, [...params, limit, (page - 1) * limit]),
    ]);
    return { rows: result.rows, page, limit, total: count.rows[0].total };
  }

  /**
   * Thống kê tài khoản theo hồ sơ và liên kết đang hoạt động.
   * @returns {Promise<Object>} Tổng, đã liên kết, chưa liên kết và đã khóa.
   */
  async statistics() {
    const { rows: [result] } = await query(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE NOT u.is_active)::int AS locked,
      count(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM parent_students ps JOIN students s ON s.student_code=ps.student_code AND s.deleted_at IS NULL
        WHERE ps.parent_user_id=u.id AND ps.deleted_at IS NULL
      ))::int AS linked FROM users u WHERE u.role='PH'`);
    return { ...result, unlinked: result.total - result.linked };
  }

  /**
   * Đọc tài khoản theo ID và khóa khi gọi trong transaction ghi.
   * @param {number} id - ID tài khoản.
   * @param {Object} [db] - Client giao dịch.
   * @returns {Promise<Object>} Tài khoản hoặc lỗi 404.
   */
  async account(id, db) {
    const { rows: [row] } = await (db ? db.query.bind(db) : query)(
      `SELECT ${accountFields} FROM users WHERE id=$1 AND role='PH'${db ? ' FOR UPDATE' : ''}`, [id],
    );
    if (!row) parentError(404, 'Không tìm thấy tài khoản phụ huynh.');
    return row;
  }

  /**
   * Xem lịch sử liên kết của phụ huynh.
   * @param {number} id - ID tài khoản.
   * @returns {Promise<Array<Object>>} Các quan hệ hiện tại và đã hủy.
   */
  async links(id) {
    await this.account(id);
    const { rows } = await query(`SELECT ps.*, s.full_name AS student_name,s.class_name,s.deleted_at AS student_deleted_at
      FROM parent_students ps JOIN students s ON s.student_code=ps.student_code
      WHERE parent_user_id=$1 ORDER BY ps.deleted_at NULLS FIRST,s.full_name`, [id]);
    return rows;
  }

  /**
   * Đọc phụ huynh của một học sinh, có thể giới hạn theo lớp chủ nhiệm.
   * @param {string} code - Mã học sinh.
   * @param {string|null} className - Lớp bắt buộc cho GVCN.
   * @returns {Promise<Array<Object>>} Hồ sơ liên hệ trong phạm vi.
   */
  async parentsOf(code, className) {
    const { rows: [student] } = await query('SELECT class_name FROM students WHERE student_code=$1 AND deleted_at IS NULL', [code]);
    if (!student || (className && className !== student.class_name)) parentError(404, 'Không tìm thấy học sinh trong phạm vi.');
    const { rows } = await query(`SELECT ps.*,u.full_name,u.username,u.email,u.is_active
       FROM parent_students ps JOIN users u ON u.id=ps.parent_user_id AND u.role='PH'
       JOIN students s ON s.student_code=ps.student_code AND s.deleted_at IS NULL
       WHERE ps.student_code=$1 AND ($2::text IS NULL OR (s.class_name=$2 AND ps.deleted_at IS NULL))
       ORDER BY ps.is_primary_contact DESC,u.full_name`, [code, className]);
    return rows;
  }

  /**
   * Tạo PH với mật khẩu do BGH cấp riêng, có thể ghi cùng liên kết trong transaction.
   * @param {Object} input - Thông tin tài khoản và danh sách liên kết.
   * @param {Object} actor - Tài khoản thực hiện.
   * @returns {Promise<Object>} Tài khoản mới, không trả mật khẩu.
   */
  async create(input, actor, client = null) {
    const username = String(input.username ?? '').trim().toLowerCase();
    const name = String(input.fullName ?? '').trim();
    const email = String(input.email ?? '').trim().toLowerCase();
    const password = input.password;
    if (!/^[a-z0-9_.-]{3,50}$/.test(username) || !name || name.length > 100 ||
        !isValidParentEmail(email) ||
        typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72) {
      parentError(400, 'Tên, tài khoản, email hoặc mật khẩu riêng (tối thiểu 12 ký tự) không hợp lệ.');
    }
    const passwordHash = await bcrypt.hash(password, 12);
    /**
     * Tạo tài khoản và các liên kết ban đầu trong cùng một giao dịch.
     * @param {import("pg").PoolClient} db - Kết nối của giao dịch quản lý phụ huynh.
     * @returns {Promise<Object>} Tài khoản vừa được tạo.
     * @throws {Error} Khi ghi tài khoản hoặc liên kết thất bại.
     */
    const persist = async (db) => {
      const { rows: [row] } = await db.query(
        `INSERT INTO users (username,password,full_name,email,role,is_active) VALUES ($1,$2,$3,$4,'PH',$5)
         RETURNING ${accountFields}`, [username, passwordHash, name, email, input.isActive !== false],
      );
      await audit(db, actor, 'PARENT_CREATED', row.id, null, { is_active: row.is_active });
      if (input.links !== undefined) await this.linkBatch(db, row.id, input.links, actor);
      return row;
    };
    return client ? persist(client) : this.transaction(persist);
  }

  /**
   * Tạo hồ sơ học sinh và phụ huynh/liên kết trong cùng giao dịch.
   * @param {Object} studentRepo - Kho hồ sơ học sinh.
   * @param {Object} student - Dữ liệu học sinh.
   * @param {Object} association - Tài khoản mới hoặc ID tài khoản hiện có.
   * @param {Object} actor - Người quản lý thực hiện.
   * @returns {Promise<Object>} Hồ sơ đã được lưu cùng liên kết.
   */
  async createStudent(studentRepo, student, association, actor) {
    const code = String(student.studentCode ?? '').trim().toUpperCase();
    const name = String(student.fullName ?? '').trim();
    if (!code || code.length > 30 || !name || !student.className) parentError(400, 'Thiếu mã, họ tên hoặc lớp học sinh.');
    const parents = association.parentIds ?? [];
    if (!Array.isArray(parents) || parents.length > 10 ||
        parents.some((id) => !Number.isInteger(id) || id < 1 || id > 2147483647) ||
        (!parents.length && !association.newParent)) parentError(400, 'Chọn tài khoản phụ huynh hợp lệ.');
    return this.transaction(async (db) => {
      const created = await studentRepo.create({ ...student, studentCode: code, fullName: name }, db);
      const link = { studentCode: code, relationship: association.relationship || 'Phụ huynh',
        canViewRecords: association.canViewRecords ?? true, isPrimaryContact: association.isPrimaryContact ?? false };
      for (const id of [...parents].sort((a, b) => a - b)) await this.changeLink(db, id, code, link, 'link', actor);
      if (association.newParent) await this.create({ ...association.newParent, links: [link] }, actor, db);
      await audit(db, actor, 'CREATE_STUDENT', code, null, { class_name: created.class_name });
      return created;
    });
  }

  /**
   * Sửa thông tin hoặc khóa/mở khóa tài khoản, thu hồi token khi trạng thái đổi.
   * @param {number} id - Tài khoản phụ huynh.
   * @param {Object} input - Tên, email hoặc trạng thái.
   * @param {Object} actor - Người thực hiện.
   * @returns {Promise<Object>} Tài khoản đã cập nhật.
   */
  async update(id, input, actor) {
    return this.transaction(async (db) => {
      const old = await this.account(id, db);
      const name = String(input.fullName ?? old.full_name).trim();
      const email = 'email' in input ? String(input.email).trim().toLowerCase() : old.email;
      const active = input.isActive ?? old.is_active;
      if (!name || name.length > 100 || typeof active !== 'boolean' ||
          ('email' in input && !isValidParentEmail(email))) {
        parentError(400, 'Thông tin phụ huynh không hợp lệ.');
      }
      const { rows: [row] } = await db.query(
        `UPDATE users SET full_name=$2,email=$3,is_active=$4,
         token_version=token_version+CASE WHEN is_active IS DISTINCT FROM $4 THEN 1 ELSE 0 END
         WHERE id=$1 RETURNING ${accountFields}`, [id, name, email, active],
      );
      await audit(db, actor, active !== old.is_active ? active ? 'PARENT_ACCOUNT_UNLOCKED' : 'PARENT_ACCOUNT_LOCKED'
        : 'PARENT_UPDATED', id, { is_active: old.is_active }, { is_active: row.is_active });
      return row;
    });
  }

  /**
   * Xử lý nhóm liên kết theo thứ tự mã học sinh để giữ thứ tự lấy khóa.
   * @param {Object} db - Client giao dịch.
   * @param {number} id - Phụ huynh.
   * @param {Array<Object>} links - Quan hệ.
   * @param {Object} actor - Người thực hiện.
   * @returns {Promise<Array<Object>>} Các liên kết.
   */
  async linkBatch(db, id, links, actor) {
    if (!Array.isArray(links) || links.length > 100) parentError(400, 'Chọn tối đa 100 học sinh.');
    const ordered = [...links].sort((a, b) => String(a?.studentCode).localeCompare(String(b?.studentCode)));
    const rows = [];
    for (const link of ordered) rows.push(await this.changeLink(db, id, link?.studentCode, link, 'link', actor));
    return rows;
  }

  /**
   * Cập nhật quan hệ dưới khóa tài khoản và học sinh, ghi audit nguyên tử.
   * @param {Object} db - Client giao dịch.
   * @param {number} id - Phụ huynh.
   * @param {string} code - Mã học sinh.
   * @param {Object} input - Quan hệ, quyền và xác nhận thay thế liên hệ chính.
   * @param {string} mode - link, edit, unlink hoặc restore.
   * @param {Object} actor - Người thực hiện.
   * @returns {Promise<Object>} Bản ghi sau thao tác.
   */
  async changeLink(db, id, code, input, mode, actor) {
    if (typeof code !== 'string' || !code.trim() || code.length > 30) parentError(400, 'Mã học sinh không hợp lệ.');
    code = code.trim();
    const parent = await this.account(id, db);
    if (!parent.is_active && ['link', 'restore'].includes(mode)) parentError(409, 'Tài khoản phụ huynh đang bị khóa.');
    // Ưu tiên khóa thật của hồ sơ cũ, kể cả mã có chữ thường.
    const { rows: [student] } = await db.query(
      'SELECT student_code FROM students WHERE student_code IN ($1::text,upper($1::text)) AND deleted_at IS NULL ORDER BY (student_code=$1::text) DESC LIMIT 1 FOR UPDATE', [code]);
    if (!student) parentError(404, 'Học sinh không còn khả dụng.');
    code = student.student_code;
    const { rows: [old] } = await db.query(
      'SELECT * FROM parent_students WHERE parent_user_id=$1 AND student_code=$2', [id, code],
    );
    if (mode === 'link' ? old : (!old || (mode === 'restore') !== Boolean(old.deleted_at))) {
      parentError(409, mode === 'link' ? 'Quan hệ đã tồn tại. Hãy dùng khôi phục nếu đã hủy.' : 'Quan hệ không ở trạng thái phù hợp.');
    }
    const relation = input.relationship ?? old?.relationship ?? 'Phụ huynh';
    const primary = input.isPrimaryContact ?? (mode === 'restore' ? false : old?.is_primary_contact ?? false);
    const allowed = input.canViewRecords ?? old?.can_view_records ?? true;
    if ((!relationships.has(relation) && relation !== old?.relationship) ||
        typeof primary !== 'boolean' || typeof allowed !== 'boolean') parentError(400, 'Loại quan hệ hoặc quyền không hợp lệ.');

    if (primary && mode !== 'unlink') {
      const { rows: [existing] } = await db.query(
        `SELECT id,parent_user_id FROM parent_students WHERE student_code=$1 AND deleted_at IS NULL
         AND is_primary_contact AND parent_user_id<>$2`, [code, id],
      );
      if (existing) {
        if (input.replacePrimary !== true) parentError(409, 'Học sinh đã có người liên hệ chính. Cần xác nhận thay thế.');
        await db.query('UPDATE parent_students SET is_primary_contact=FALSE, updated_by=$2, updated_at=NOW() WHERE id=$1', [existing.id, actor.id]);
        await audit(db, actor, 'PRIMARY_CONTACT_CHANGED', existing.id, { is_primary_contact: true }, { is_primary_contact: false });
      }
    }

    const { rows: [row] } = mode === 'link'
      ? await db.query(
        `INSERT INTO parent_students (parent_user_id,student_code,relationship,is_primary_contact,can_view_records,created_by,updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$6) RETURNING *`, [id, code, relation, primary, allowed, actor.id],
      )
      : await db.query(
        `UPDATE parent_students SET relationship=$2, is_primary_contact=$3,can_view_records=$4,
         updated_by=$5::integer,updated_at=NOW(),deleted_at=CASE WHEN $6::boolean THEN NOW() ELSE NULL END,
         deleted_by=CASE WHEN $6 THEN $5::integer ELSE NULL END WHERE id=$1 RETURNING *`,
        [old.id, relation, mode === 'unlink' ? false : primary, allowed, actor.id, mode === 'unlink'],
      );
    const event = { link: 'PARENT_STUDENT_LINKED', edit: 'PARENT_STUDENT_RELATIONSHIP_UPDATED',
      unlink: 'PARENT_STUDENT_UNLINKED', restore: 'PARENT_STUDENT_RESTORED' }[mode];
    await audit(db, actor, event, row.id, old ?? null, row);
    if (old && old.can_view_records !== row.can_view_records) {
      await audit(db, actor, allowed ? 'PARENT_ACCESS_GRANTED' : 'PARENT_ACCESS_REVOKED', row.id,
        { can_view_records: old.can_view_records }, { can_view_records: allowed });
    }
    if (old && old.is_primary_contact !== row.is_primary_contact) {
      await audit(db, actor, 'PRIMARY_CONTACT_CHANGED', row.id,
        { is_primary_contact: old.is_primary_contact }, { is_primary_contact: row.is_primary_contact });
    }
    return row;
  }

  /**
   * Kiểm tra hoặc nhập nguyên tử nhiều liên kết từ Excel đã phân tích.
   * @param {Array<Object>} rows - Từng dòng gồm username và mã học sinh.
   * @param {Object} actor - BGH thực hiện.
   * @param {boolean} preview - Chạy cùng validation rồi rollback.
   * @returns {Promise<Object>} Số dòng hay lỗi kèm chỉ số.
   */
  async importLinks(rows, actor, preview) {
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 100) parentError(400, 'Tệp phải có từ 1 đến 100 dòng liên kết.');
    return this.transaction(async (db) => {
      const errors = [];
      const ordered = rows.map((row, i) => ({ row, line: i + 2 })).sort((a, b) =>
        String(a.row?.studentCode).localeCompare(String(b.row?.studentCode)));
      for (const { row, line } of ordered) {
        await db.query('SAVEPOINT parent_import_line');
        try {
          if (!row || !relationships.has(row.relationship)) parentError(400, 'Thiếu hoặc sai loại quan hệ.');
          const { rows: [parent] } = await db.query("SELECT id FROM users WHERE lower(username)=$1 AND role='PH'",
            [String(row.parentUsername ?? '').trim().toLowerCase()]);
          if (!parent) parentError(404, 'Không tìm thấy tài khoản PH.');
          await this.changeLink(db, parent.id, row.studentCode, row, 'link', actor);
        } catch (error) {
          await db.query('ROLLBACK TO SAVEPOINT parent_import_line');
          errors.push({ line, message: error.statusCode ? error.message : 'Dòng không thể lưu do xung đột dữ liệu.' });
        }
        await db.query('RELEASE SAVEPOINT parent_import_line');
      }
      if (errors.length && !preview) throw Object.assign(new Error('Lô chưa được nhập do có dòng lỗi.'), { statusCode: 409, errors });
      if (!preview) await audit(db, actor, 'PARENT_STUDENT_IMPORTED', 'batch', null, { count: rows.length });
      return { count: rows.length - errors.length, errors: errors.sort((a, b) => a.line - b.line) };
    }, preview);
  }
}

import { parseSort } from '../../common/http/pagination.js';

const toStudent = (r) =>
  r && {
    id: r.id,
    studentCode: r.student_code,
    fullName: r.full_name,
    gender: r.gender,
    dateOfBirth: r.date_of_birth,
    photoUrl: r.photo_url,
    address: r.address,
    admissionDate: r.admission_date,
    status: r.status,
    hasAccount: r.user_id !== null,
    currentClass: r.class_id
      ? { classId: r.class_id, className: r.class_name, schoolYear: r.school_year_code }
      : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };

const SELECT = `
  SELECT s.id, s.student_code, s.full_name, s.gender, s.date_of_birth, s.photo_url, s.address,
         s.admission_date, s.status, s.user_id, s.created_at, s.updated_at,
         cc.class_id, cc.class_name, cc.school_year_code
  FROM students s
  LEFT JOIN v_student_current_class cc ON cc.student_id = s.id
  WHERE s.deleted_at IS NULL`;

const SORT = {
  studentCode: 's.student_code',
  fullName: 's.full_name COLLATE "vi-x-icu"',
  createdAt: 's.created_at',
};
const escapeLike = (value) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

const COLUMNS = {
  fullName: 'full_name',
  gender: 'gender',
  dateOfBirth: 'date_of_birth',
  photoUrl: 'photo_url',
  address: 'address',
  admissionDate: 'admission_date',
  status: 'status',
  nationalId: 'national_id',
};

export function createStudentsRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    async list({ ids, classId, q, status, sort, limit, offset }, client) {
      const { column, direction } = parseSort(sort, SORT);
      const params = [
        ids,
        classId ?? null,
        q ? `%${escapeLike(q)}%` : null,
        status ?? null,
        limit,
        offset,
      ];
      const where = `
           AND ($1::uuid[] IS NULL OR s.id = ANY($1))
           AND ($2::uuid IS NULL OR cc.class_id = $2)
           AND ($3::text IS NULL OR s.student_code ILIKE $3 ESCAPE '\\' OR s.full_name COLLATE "und-x-icu" ILIKE $3 ESCAPE '\\')
           AND ($4::text IS NULL OR s.status = $4)`;
      const { rows } = await exec(client).query(
        `${SELECT} ${where} ORDER BY ${column} ${direction}, s.id LIMIT $5 OFFSET $6`,
        params,
      );
      const { rows: count } = await exec(client).query(
        `SELECT count(*)::int AS total FROM students s
         LEFT JOIN v_student_current_class cc ON cc.student_id = s.id
         WHERE s.deleted_at IS NULL ${where}`,
        params.slice(0, 4),
      );
      return { items: rows.map(toStudent), total: count[0].total };
    },

    async findById(id, client) {
      const { rows } = await exec(client).query(`${SELECT} AND s.id = $1`, [id]);
      return toStudent(rows[0]);
    },

    async create(input, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO students (student_code, full_name, gender, date_of_birth, photo_url, address,
                               admission_date, national_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          input.studentCode,
          input.fullName,
          input.gender ?? null,
          input.dateOfBirth ?? null,
          input.photoUrl ?? null,
          input.address ?? null,
          input.admissionDate ?? null,
          input.nationalId ?? null,
        ],
      );
      return rows[0].id;
    },

    async update(id, patch, client) {
      const sets = [];
      const values = [id];
      for (const [key, column] of Object.entries(COLUMNS)) {
        if (patch[key] !== undefined) {
          values.push(patch[key]);
          sets.push(`${column} = $${values.length}`);
        }
      }
      await exec(client).query(`UPDATE students SET ${sets.join(', ')} WHERE id = $1`, values);
    },

    async softDelete(id, client) {
      await exec(client).query(
        `UPDATE students SET deleted_at = now(), status = 'INACTIVE' WHERE id = $1 AND deleted_at IS NULL`,
        [id],
      );
    },

    async listGuardians(studentId, client) {
      const { rows } = await exec(client).query(
        `SELECT g.id, g.full_name, g.phone, g.email, g.occupation, g.user_id,
                sg.relationship, sg.is_primary_contact, sg.can_view_records
         FROM student_guardians sg JOIN guardians g ON g.id = sg.guardian_id
         WHERE sg.student_id = $1 AND sg.deleted_at IS NULL AND g.deleted_at IS NULL
         ORDER BY sg.is_primary_contact DESC, g.full_name COLLATE "vi-x-icu"`,
        [studentId],
      );
      return rows.map((r) => ({
        id: r.id,
        fullName: r.full_name,
        phone: r.phone,
        email: r.email,
        occupation: r.occupation,
        hasAccount: r.user_id !== null,
        relationship: r.relationship,
        isPrimaryContact: r.is_primary_contact,
        canViewRecords: r.can_view_records,
      }));
    },

    /** Tìm PH theo SĐT để 1 PH nhiều con dùng chung một hồ sơ; chưa có thì tạo mới. */
    async upsertGuardian({ fullName, phone, email, occupation }, client) {
      if (phone) {
        // Khóa theo SĐT tới hết transaction: 2 request thêm cùng SĐT không cùng lúc "không thấy"
        // rồi cùng tạo hồ sơ PH trùng (đã gặp: 8 request song song => 5 hồ sơ trùng).
        await exec(client).query(
          "SELECT pg_advisory_xact_lock(hashtext('guardian-phone:' || $1))",
          [phone],
        );
        const { rows } = await exec(client).query(
          'SELECT id FROM guardians WHERE phone = $1 AND deleted_at IS NULL ORDER BY created_at LIMIT 1',
          [phone],
        );
        if (rows[0]) {
          return rows[0].id;
        }
      }
      const { rows } = await exec(client).query(
        `INSERT INTO guardians (full_name, phone, email, occupation) VALUES ($1, $2, $3, $4) RETURNING id`,
        [fullName, phone ?? null, email ?? null, occupation ?? null],
      );
      return rows[0].id;
    },

    async findGuardian(id, client) {
      const { rows } = await exec(client).query(
        'SELECT id, full_name, phone, email, occupation, user_id FROM guardians WHERE id = $1 AND deleted_at IS NULL',
        [id],
      );
      const r = rows[0];
      return r
        ? {
            id: r.id,
            fullName: r.full_name,
            phone: r.phone,
            email: r.email,
            occupation: r.occupation,
            hasAccount: r.user_id !== null,
          }
        : null;
    },

    /** undefined = giữ nguyên; null = xóa giá trị (trừ fullName). */
    async updateGuardian(id, patch, client) {
      const keep = (key) => patch[key] === undefined;
      await exec(client).query(
        `UPDATE guardians SET
           full_name  = coalesce($2, full_name),
           phone      = CASE WHEN $3 THEN phone ELSE $4 END,
           email      = CASE WHEN $5 THEN email ELSE $6 END,
           occupation = CASE WHEN $7 THEN occupation ELSE $8 END
         WHERE id = $1 AND deleted_at IS NULL`,
        [
          id,
          patch.fullName ?? null,
          keep('phone'),
          patch.phone ?? null,
          keep('email'),
          patch.email ?? null,
          keep('occupation'),
          patch.occupation ?? null,
        ],
      );
    },

    async findGuardianLink(studentId, guardianId, client) {
      const { rows } = await exec(client).query(
        `SELECT sg.id, sg.relationship, sg.is_primary_contact, sg.can_view_records
         FROM student_guardians sg JOIN guardians g ON g.id = sg.guardian_id AND g.deleted_at IS NULL
         WHERE sg.student_id = $1 AND sg.guardian_id = $2 AND sg.deleted_at IS NULL`,
        [studentId, guardianId],
      );
      const r = rows[0];
      return r
        ? {
            id: r.id,
            relationship: r.relationship,
            isPrimaryContact: r.is_primary_contact,
            canViewRecords: r.can_view_records,
          }
        : null;
    },

    async updateGuardianLink(
      link,
      { studentId, relationship, isPrimaryContact, canViewRecords },
      client,
    ) {
      if (isPrimaryContact) {
        await exec(client).query(
          `UPDATE student_guardians SET is_primary_contact = false
           WHERE student_id = $1 AND is_primary_contact AND deleted_at IS NULL AND id <> $2`,
          [studentId, link.id],
        );
      }
      await exec(client).query(
        `UPDATE student_guardians SET relationship = coalesce($2, relationship),
           is_primary_contact = coalesce($3, is_primary_contact),
           can_view_records = coalesce($4, can_view_records)
         WHERE id = $1`,
        [link.id, relationship ?? null, isPrimaryContact ?? null, canViewRecords ?? null],
      );
    },

    async unlinkGuardian(linkId, client) {
      await exec(client).query(
        'UPDATE student_guardians SET deleted_at = now(), is_primary_contact = false WHERE id = $1',
        [linkId],
      );
    },

    async linkGuardian({ studentId, guardianId, relationship, isPrimaryContact }, client) {
      if (isPrimaryContact) {
        await exec(client).query(
          `UPDATE student_guardians SET is_primary_contact = false
           WHERE student_id = $1 AND is_primary_contact AND deleted_at IS NULL`,
          [studentId],
        );
      }
      await exec(client).query(
        `INSERT INTO student_guardians (student_id, guardian_id, relationship, is_primary_contact)
         VALUES ($1, $2, $3, $4)`,
        [studentId, guardianId, relationship, isPrimaryContact],
      );
    },
  };
}

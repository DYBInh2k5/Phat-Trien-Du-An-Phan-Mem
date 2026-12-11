// Seed tài khoản ADMIN (chạy lại an toàn) và tuỳ chọn dữ liệu demo:  npm run seed  |  npm run seed:demo
// Chạy SAU npm run db:init. Dữ liệu demo chỉ dùng cho môi trường dev/test.
import pg from 'pg';
import { z } from 'zod';
import { createPasswordHasher } from '../src/common/auth/password-hasher.js';
import { passwordSchema } from '../src/common/http/schemas.js';

const DEFAULT_ADMIN_PASSWORD = 'ChangeMe@12345';

const env = z
  .object({
    NODE_ENV: z.string().default('development'),
    DATABASE_URL: z.string().min(1),
    DIRECT_DATABASE_URL: z.string().optional(),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
    ADMIN_USERNAME: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9._-]{3,50}$/)
      .default('admin'),
    ADMIN_PASSWORD: passwordSchema.default(DEFAULT_ADMIN_PASSWORD),
    ADMIN_FULL_NAME: z.string().trim().min(1).max(100).default('Quản trị viên'),
    DEMO_PASSWORD: passwordSchema.default('Demo@12345'),
  })
  .parse(process.env);

const withDemo = process.argv.includes('--demo');
if (env.NODE_ENV === 'production' && (withDemo || env.ADMIN_PASSWORD === DEFAULT_ADMIN_PASSWORD)) {
  console.error('Production: không seed demo và không dùng mật khẩu admin mặc định.');
  process.exit(1);
}

const client = new pg.Client({ connectionString: env.DIRECT_DATABASE_URL || env.DATABASE_URL });
const hasher = createPasswordHasher(env.BCRYPT_ROUNDS);
const one = async (sql, params) => (await client.query(sql, params)).rows[0];

async function ensureUser({ username, password, fullName, roles, phone }) {
  const found = await one(
    'SELECT id FROM users WHERE lower(username) = lower($1) AND deleted_at IS NULL',
    [username],
  );
  if (found) {
    console.log(`= ${username} đã tồn tại`);
    return found.id;
  }
  const { id } = await one(
    'INSERT INTO users (username, password_hash, full_name, phone) VALUES ($1, $2, $3, $4) RETURNING id',
    [username, await hasher.hash(password), fullName, phone ?? null],
  );
  for (const role of roles) {
    await client.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2)', [id, role]);
  }
  console.log(`+ ${username} (${roles.join(', ')})`);
  return id;
}

async function ensure(table, where, insertSql, params) {
  const keys = Object.keys(where);
  const found = await one(
    `SELECT id FROM ${table} WHERE ${keys.map((k, i) => `${k} = $${i + 1}`).join(' AND ')} AND deleted_at IS NULL`,
    Object.values(where),
  );
  return found ? found.id : (await one(insertSql, params)).id;
}

async function seedDemo(adminId) {
  const year = await one(
    "SELECT id FROM school_years WHERE status = 'ACTIVE' AND deleted_at IS NULL",
  );
  const hk1 = await one('SELECT id FROM semesters WHERE school_year_id = $1 AND term_no = 1', [
    year.id,
  ]);
  const subject = async (code) => (await one('SELECT id FROM subjects WHERE code = $1', [code])).id;
  for (const code of ['MATH', 'LIT', 'ENG', 'PHYS', 'CHEM']) {
    await client.query(
      `INSERT INTO grade_subjects (grade_level, subject_id, periods_per_year) VALUES (10, $1, 105)
       ON CONFLICT (grade_level, subject_id) WHERE deleted_at IS NULL DO NOTHING`,
      [await subject(code)],
    );
  }

  const pw = env.DEMO_PASSWORD;
  const bghUser = await ensureUser({
    username: 'bgh.lan',
    password: pw,
    fullName: 'Trần Thị Lan',
    roles: ['BGH'],
  });
  const anUser = await ensureUser({
    username: 'gv.an',
    password: pw,
    fullName: 'Nguyễn Văn An',
    roles: ['GV'],
  });
  const binhUser = await ensureUser({
    username: 'gv.binh',
    password: pw,
    fullName: 'Lê Văn Bình',
    roles: ['GV'],
  });
  await ensure(
    'teachers',
    { user_id: bghUser },
    'INSERT INTO teachers (user_id, staff_code) VALUES ($1, $2) RETURNING id',
    [bghUser, 'BGH01'],
  );
  const an = await ensure(
    'teachers',
    { user_id: anUser },
    'INSERT INTO teachers (user_id, staff_code, specialization_subject_id) VALUES ($1, $2, $3) RETURNING id',
    [anUser, 'GV001', await subject('MATH')],
  );
  const binh = await ensure(
    'teachers',
    { user_id: binhUser },
    'INSERT INTO teachers (user_id, staff_code, specialization_subject_id) VALUES ($1, $2, $3) RETURNING id',
    [binhUser, 'GV002', await subject('LIT')],
  );

  const klass = await ensure(
    'classes',
    { school_year_id: year.id, name: '10A1' },
    'INSERT INTO classes (school_year_id, grade_level, name, room) VALUES ($1, 10, $2, $3) RETURNING id',
    [year.id, '10A1', 'P101'],
  );
  await ensure(
    'homeroom_assignments',
    { class_id: klass },
    'INSERT INTO homeroom_assignments (class_id, school_year_id, teacher_id) VALUES ($1, $2, $3) RETURNING id',
    [klass, year.id, an],
  );
  await ensure(
    'teaching_assignments',
    { class_id: klass, teacher_id: an },
    'INSERT INTO teaching_assignments (teacher_id, class_id, subject_id, school_year_id, semester_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [an, klass, await subject('MATH'), year.id, hk1.id],
  );
  await ensure(
    'teaching_assignments',
    { class_id: klass, teacher_id: binh },
    'INSERT INTO teaching_assignments (teacher_id, class_id, subject_id, school_year_id, semester_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [binh, klass, await subject('LIT'), year.id, hk1.id],
  );

  const students = [
    ['HS001', 'Nguyễn Thị Ánh', 'NU', '2010-03-15'],
    ['HS002', 'Phạm Minh Khoa', 'NAM', '2010-07-02'],
  ];
  for (const [code, name, gender, dob] of students) {
    const studentId = await ensure(
      'students',
      { student_code: code },
      'INSERT INTO students (student_code, full_name, gender, date_of_birth) VALUES ($1, $2, $3, $4) RETURNING id',
      [code, name, gender, dob],
    );
    await ensure(
      'enrollments',
      { student_id: studentId, school_year_id: year.id },
      'INSERT INTO enrollments (student_id, class_id, school_year_id) VALUES ($1, $2, $3) RETURNING id',
      [studentId, klass, year.id],
    );
  }
  const hs001 = (await one("SELECT id FROM students WHERE student_code = 'HS001'")).id;
  const hsUser = await ensureUser({
    username: 'HS001',
    password: pw,
    fullName: 'Nguyễn Thị Ánh',
    roles: ['HS'],
  });
  await client.query('UPDATE students SET user_id = $2 WHERE id = $1 AND user_id IS NULL', [
    hs001,
    hsUser,
  ]);
  const phUser = await ensureUser({
    username: '0901234567',
    password: pw,
    fullName: 'Nguyễn Thị Hương',
    roles: ['PH'],
    phone: '0901234567',
  });
  const guardian = await ensure(
    'guardians',
    { phone: '0901234567' },
    'INSERT INTO guardians (full_name, phone, user_id) VALUES ($1, $2, $3) RETURNING id',
    ['Nguyễn Thị Hương', '0901234567', phUser],
  );
  await ensure(
    'student_guardians',
    { student_id: hs001, guardian_id: guardian },
    "INSERT INTO student_guardians (student_id, guardian_id, relationship, is_primary_contact) VALUES ($1, $2, 'ME', true) RETURNING id",
    [hs001, guardian],
  );

  // Lớp 10A2 (GVCN gv.binh) có HS003 TRÙNG TÊN với HS001 — minh họa PBI-45 (lọc theo student_code).
  const klass2 = await ensure(
    'classes',
    { school_year_id: year.id, name: '10A2' },
    'INSERT INTO classes (school_year_id, grade_level, name, room) VALUES ($1, 10, $2, $3) RETURNING id',
    [year.id, '10A2', 'P102'],
  );
  await ensure(
    'homeroom_assignments',
    { class_id: klass2 },
    'INSERT INTO homeroom_assignments (class_id, school_year_id, teacher_id) VALUES ($1, $2, $3) RETURNING id',
    [klass2, year.id, binh],
  );
  const hs003 = await ensure(
    'students',
    { student_code: 'HS003' },
    "INSERT INTO students (student_code, full_name, gender, date_of_birth) VALUES ('HS003', 'Nguyễn Thị Ánh', 'NU', '2010-11-20') RETURNING id",
    [],
  );
  await ensure(
    'enrollments',
    { student_id: hs003, school_year_id: year.id },
    'INSERT INTO enrollments (student_id, class_id, school_year_id) VALUES ($1, $2, $3) RETURNING id',
    [hs003, klass2, year.id],
  );
  const hs3User = await ensureUser({
    username: 'HS003',
    password: pw,
    fullName: 'Nguyễn Thị Ánh',
    roles: ['HS'],
  });
  await client.query('UPDATE students SET user_id = $2 WHERE id = $1 AND user_id IS NULL', [
    hs003,
    hs3User,
  ]);

  await seedActivity({ year, hk1, klass, an, anUser, bghUser, phUser, hs001, subject });
  console.log(`Demo: mật khẩu DEMO_PASSWORD (mặc định Demo@12345). Admin id ${adminId}.`);
}

/** Dữ liệu nghiệp vụ mẫu: sổ điểm Toán HK1 có điểm, điểm danh, đơn xin nghỉ, cảnh báo. Chỉ tạo 1 lần. */
async function seedActivity({ year, hk1, klass, an, anUser, bghUser, phUser, hs001, subject }) {
  const math = await subject('MATH');
  const existing = await one(
    'SELECT id FROM gradebooks WHERE class_id = $1 AND subject_id = $2 AND semester_id = $3 AND deleted_at IS NULL',
    [klass, math, hk1.id],
  );
  if (existing) {
    console.log('= sổ điểm / điểm danh / đơn nghỉ mẫu đã có');
    return;
  }
  await client.query("SELECT set_config('app.actor_user_id', $1, true)", [anUser]);
  const { id: gradebook } = await one(
    'INSERT INTO gradebooks (class_id, subject_id, school_year_id, semester_id) VALUES ($1, $2, $3, $4) RETURNING id',
    [klass, math, year.id, hk1.id],
  );
  const enrollment = async (code) =>
    (
      await one(
        'SELECT e.id FROM enrollments e JOIN students s ON s.id = e.student_id WHERE s.student_code = $1 AND e.class_id = $2',
        [code, klass],
      )
    ).id;
  const scores = {
    HS001: [
      ['TX', 1, 8],
      ['TX', 2, 7],
      ['GK', 1, 6.5],
      ['CK', 1, 9],
    ],
    HS002: [
      ['TX', 1, 6],
      ['TX', 2, 7.5],
      ['GK', 1, 7],
    ],
  };
  for (const [code, items] of Object.entries(scores)) {
    const enrollmentId = await enrollment(code);
    for (const [component, sequence, score] of items) {
      await client.query(
        `INSERT INTO score_entries (gradebook_id, enrollment_id, class_id, component_code, sequence_no, score, entered_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [gradebook, enrollmentId, klass, component, sequence, score, anUser],
      );
    }
  }
  const hs002Enrollment = await enrollment('HS002');
  for (const date of ['2025-10-06', '2025-10-07']) {
    await client.query(
      `INSERT INTO attendance_records (enrollment_id, class_id, attendance_date, session, status, recorded_by)
       VALUES ($1, $2, $3, 'SANG', 'ABSENT_UNEXCUSED', $4)`,
      [hs002Enrollment, klass, date, anUser],
    );
  }
  await client.query(
    `INSERT INTO leave_requests (student_id, submitted_by, from_date, to_date, reason)
     VALUES ($1, $2, '2025-10-20', '2025-10-21', 'Cháu bị sốt, xin nghỉ 2 ngày')`,
    [hs001, phUser],
  );
  const { id: alert } = await one(
    `INSERT INTO system_alerts (alert_type, severity, title, message, created_by)
     VALUES ('ATTENDANCE_RISK', 'WARNING', 'HS002 vắng không phép 2 buổi', 'Lớp 10A1 — cần GVCN liên hệ phụ huynh', $1)
     RETURNING id`,
    [bghUser],
  );
  await client.query('INSERT INTO alert_recipients (alert_id, user_id) VALUES ($1, $2), ($1, $3)', [
    alert,
    bghUser,
    anUser,
  ]);
  console.log(`+ sổ điểm Toán HK1 lớp 10A1 (GV ${an.slice(0, 8)}…), điểm danh, đơn nghỉ, cảnh báo`);
}

await client.connect();
try {
  await client.query('BEGIN');
  const adminId = await ensureUser({
    username: env.ADMIN_USERNAME,
    password: env.ADMIN_PASSWORD,
    fullName: env.ADMIN_FULL_NAME,
    roles: ['ADMIN'],
  });
  if (withDemo) {
    await seedDemo(adminId);
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}

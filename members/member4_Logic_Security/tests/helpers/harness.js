import { randomBytes } from 'node:crypto';
import pg from 'pg';
import pino from 'pino';
import request from 'supertest';
import { expect } from 'vitest';
import { createApp } from '../../src/app.js';
import { createPasswordHasher } from '../../src/common/auth/password-hasher.js';
import { loadConfig } from '../../src/config/env.js';
import { createPool } from '../../src/db/pool.js';
import { databaseUrl, TEMPLATE_DB } from './global-setup.js';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
export const hasDatabase = Boolean(TEST_DATABASE_URL);
export const API = '/api/v1';
export const PASSWORD = 'Test@12345';

export const BASE_ENV = Object.freeze({
  NODE_ENV: 'test',
  JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef0123456789',
  JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef012345678',
  RATE_LIMIT_ENABLED: 'false',
  LOG_LEVEL: 'silent',
  BCRYPT_ROUNDS: '4',
});

const hasher = createPasswordHasher(4);

/**
 * Mỗi file integration test: database riêng (clone từ template) + dữ liệu mẫu cố định.
 *   const h = createHarness(); beforeAll(h.start); afterAll(h.stop);
 */
export function createHarness(envOverrides = {}, { pusher, redis, google } = {}) {
  const name = `htqllh_t_${randomBytes(4).toString('hex')}`;
  const h = { ids: {}, tokens: {} };

  h.start = async () => {
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DB}`);
    await admin.end();
    h.url = databaseUrl(TEST_DATABASE_URL, name);
    h.pool = createPool({ databaseUrl: h.url, max: 5 });
    h.config = loadConfig({ ...BASE_ENV, DATABASE_URL: h.url, DEMO_MODE: 'true', ...envOverrides });
    h.app = createApp({
      config: h.config,
      pool: h.pool,
      logger: pino({ level: 'silent' }),
      pusher,
      redis,
      google,
    });
    await seedFixtures(h);
  };

  h.stop = async () => {
    await h.app?.locals.dispatcher?.stop();
    await h.pool?.end();
    const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.end();
  };

  h.query = (sql, params) => h.pool.query(sql, params);
  h.one = async (sql, params) => (await h.pool.query(sql, params)).rows[0];

  /** Gọi API; tự gắn token theo username đã login. */
  h.api = (method, path, { as, token, body, query } = {}) => {
    let req = request(h.app)[method](`${API}${path}`);
    const bearer = token ?? (as ? h.tokens[as] : undefined);
    if (bearer) {
      req = req.set('Authorization', `Bearer ${bearer}`);
    }
    if (query) {
      req = req.query(query);
    }
    return body === undefined ? req : req.send(body);
  };

  h.login = async (username, password = PASSWORD) => {
    const res = await h.api('post', '/auth/login', { body: { username, password } });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    h.tokens[username] = res.body.data.accessToken;
    return res.body.data;
  };

  h.expectError = (res, status, code) => {
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    expect(res.body.success).toBe(false);
    if (code) {
      expect(res.body.error.code).toBe(code);
    }
    expect(res.body.requestId).toBeTruthy();
  };

  h.expectOk = (res, status = 200) => {
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    expect(res.body.success).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/password_?hash/i);
    return res.body.data;
  };

  return h;
}

async function createUser(h, username, fullName, roles, extra = {}) {
  const { id } = await h.one(
    'INSERT INTO users (username, password_hash, full_name, phone) VALUES ($1, $2, $3, $4) RETURNING id',
    [username, await hasher.hash(PASSWORD), fullName, extra.phone ?? null],
  );
  for (const role of roles) {
    await h.query('INSERT INTO user_roles (user_id, role) VALUES ($1, $2)', [id, role]);
  }
  h.ids[`user:${username}`] = id;
  return id;
}

/**
 * Dữ liệu mẫu:
 *  - Năm 2025-2026 (ACTIVE) có HK1/HK2 (schema seed sẵn) + môn MATH, LIT... + môn nhận xét GDTC
 *  - 10A1: GVCN gv.an; gv.an dạy MATH HK1, gv.binh dạy LIT HK1; HS001, HS002 (trùng tên với HS003)
 *  - 10A2: GVCN gv.binh; HS003
 *  - gv.chi: GV không phụ trách lớp nào; ph.huong: PH của HS001; HS001/HS003 có tài khoản
 */
async function seedFixtures(h) {
  const { ids } = h;
  const year = await h.one("SELECT id FROM school_years WHERE code = '2025-2026'");
  ids.year = year.id;
  ids.hk1 = (
    await h.one('SELECT id FROM semesters WHERE school_year_id = $1 AND term_no = 1', [year.id])
  ).id;
  ids.hk2 = (
    await h.one('SELECT id FROM semesters WHERE school_year_id = $1 AND term_no = 2', [year.id])
  ).id;
  for (const code of ['MATH', 'LIT']) {
    ids[code] = (await h.one('SELECT id FROM subjects WHERE code = $1', [code])).id;
  }
  ids.GDTC = (
    await h.one(
      "INSERT INTO subjects (code, name, evaluation_mode) VALUES ('GDTC', 'Giáo dục thể chất', 'COMMENT') RETURNING id",
    )
  ).id;
  await h.query(
    `INSERT INTO grade_subjects (grade_level, subject_id, periods_per_year)
     VALUES (10, $1, 105), (10, $2, 105), (10, $3, 70)`,
    [ids.MATH, ids.LIT, ids.GDTC],
  );

  await createUser(h, 'admin', 'Quản trị viên', ['ADMIN']);
  await createUser(h, 'bgh.lan', 'Trần Thị Lan', ['BGH']);
  for (const [username, fullName, code] of [
    ['gv.an', 'Nguyễn Văn An', 'GV001'],
    ['gv.binh', 'Lê Văn Bình', 'GV002'],
    ['gv.chi', 'Đỗ Thị Chi', 'GV003'],
  ]) {
    const userId = await createUser(h, username, fullName, ['GV']);
    ids[`teacher:${username}`] = (
      await h.one('INSERT INTO teachers (user_id, staff_code) VALUES ($1, $2) RETURNING id', [
        userId,
        code,
      ])
    ).id;
  }

  for (const [name, teacher] of [
    ['10A1', 'gv.an'],
    ['10A2', 'gv.binh'],
  ]) {
    const { id } = await h.one(
      'INSERT INTO classes (school_year_id, grade_level, name) VALUES ($1, 10, $2) RETURNING id',
      [year.id, name],
    );
    ids[name] = id;
    await h.query(
      'INSERT INTO homeroom_assignments (class_id, school_year_id, teacher_id) VALUES ($1, $2, $3)',
      [id, year.id, ids[`teacher:${teacher}`]],
    );
  }
  for (const [teacher, subject] of [
    ['gv.an', 'MATH'],
    ['gv.binh', 'LIT'],
    ['gv.an', 'GDTC'],
  ]) {
    await h.query(
      `INSERT INTO teaching_assignments (teacher_id, class_id, subject_id, school_year_id, semester_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [ids[`teacher:${teacher}`], ids['10A1'], ids[subject], year.id, ids.hk1],
    );
  }

  for (const [code, fullName, klass, dob] of [
    ['HS001', 'Nguyễn Thị Ánh', '10A1', '2010-03-15'],
    ['HS002', 'Phạm Minh Khoa', '10A1', '2010-07-02'],
    ['HS003', 'Nguyễn Thị Ánh', '10A2', '2010-11-20'],
  ]) {
    const { id } = await h.one(
      'INSERT INTO students (student_code, full_name, date_of_birth) VALUES ($1, $2, $3) RETURNING id',
      [code, fullName, dob],
    );
    ids[code] = id;
    ids[`enrollment:${code}`] = (
      await h.one(
        'INSERT INTO enrollments (student_id, class_id, school_year_id) VALUES ($1, $2, $3) RETURNING id',
        [id, ids[klass], year.id],
      )
    ).id;
  }
  for (const code of ['HS001', 'HS003']) {
    const userId = await createUser(h, code, 'Nguyễn Thị Ánh', ['HS']);
    await h.query('UPDATE students SET user_id = $2 WHERE id = $1', [ids[code], userId]);
  }
  const phId = await createUser(h, 'ph.huong', 'Nguyễn Thị Hương', ['PH'], { phone: '0901234567' });
  const guardian = await h.one(
    'INSERT INTO guardians (full_name, phone, user_id) VALUES ($1, $2, $3) RETURNING id',
    ['Nguyễn Thị Hương', '0901234567', phId],
  );
  ids.guardianHuong = guardian.id;
  await h.query(
    "INSERT INTO student_guardians (student_id, guardian_id, relationship, is_primary_contact) VALUES ($1, $2, 'ME', true)",
    [ids.HS001, guardian.id],
  );
  // Phụ huynh của HS002 chưa có tài khoản (dùng cho tự đăng ký)
  const g2 = await h.one(
    "INSERT INTO guardians (full_name, phone) VALUES ('Phạm Văn Tú', '0912345678') RETURNING id",
  );
  ids.guardianTu = g2.id;
  await h.query(
    "INSERT INTO student_guardians (student_id, guardian_id, relationship) VALUES ($1, $2, 'CHA')",
    [ids.HS002, g2.id],
  );
}

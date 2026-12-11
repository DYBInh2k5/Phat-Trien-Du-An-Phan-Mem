// Sinh Postman collection (v2.1) + environment từ CHÍNH khai báo route => luôn khớp Swagger.
//   npm run postman            -> postman/HTQLLH.postman_collection.json + HTQLLH-Local.postman_environment.json
//   npm run postman:run        -> chạy collection bằng newman (cần server + seed:demo)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import pino from 'pino';
import { API_PREFIX } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { buildContainer } from '../src/container.js';
import { buildOpenApi } from '../src/docs/openapi.js';

const config = loadConfig({
  DATABASE_URL: 'postgres://offline/offline',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  JWT_REFRESH_SECRET: 'y'.repeat(32),
});
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const container = buildContainer({ config, pool: {}, logger: pino({ level: 'silent' }) });
const spec = buildOpenApi(container.modules, { apiPrefix: API_PREFIX, version });

/** Tham số path `id` -> biến collection theo tài nguyên. */
const ID_VARIABLE = {
  users: 'userId',
  students: 'studentId',
  classes: 'classId',
  gradebooks: 'gradebookId',
  alerts: 'alertId',
  'leave-requests': 'leaveRequestId',
  'teaching-assignments': 'teachingAssignmentId',
};

/**
 * Biến lưu lại sau khi tạo mới (201). Học sinh / người dùng tạo mới lưu vào biến RIÊNG
 * để request DELETE chỉ xóa bản ghi vừa tạo, không đụng dữ liệu demo (HS001, gv.an...).
 */
const CREATED_VARIABLE = {
  ...ID_VARIABLE,
  students: 'createdStudentId',
  users: 'createdUserId',
  'school-years': 'schoolYearId',
  semesters: 'semesterId',
};
const DELETE_VARIABLE = { students: 'createdStudentId', users: 'createdUserId' };

/** Giá trị cần duy nhất khi tạo mới: dùng biến động của Postman. */
const UNIQUE = {
  '/students': { studentCode: 'HS{{$randomInt}}' },
  '/users': { username: 'user{{$randomInt}}', staffCode: 'GV{{$randomInt}}' },
  '/subjects': { code: 'S{{$randomInt}}' },
  '/classes': { name: '12C{{$randomInt}}' },
  '/alerts': { recipientRoles: ['BGH'] },
};

const SAMPLE_STRINGS = {
  username: 'gv.moi',
  password: 'Demo@12345',
  newPassword: 'Demo@67890',
  currentPassword: 'Demo@12345',
  fullName: 'Nguyễn Văn Mới',
  studentCode: 'HS001',
  staffCode: 'GV010',
  phone: '0901234567',
  email: 'demo@example.edu.vn',
  reason: 'Phúc khảo bài kiểm tra cuối kỳ, chấm sót câu 3',
  note: 'Ghi chú',
  title: 'Cảnh báo chuyên cần',
  message: 'Học sinh vắng nhiều buổi',
  alertType: 'ATTENDANCE_RISK',
  code: 'ROBOT',
  name: '10A3',
  q: 'Nguyễn',
};

function sample(schema, key = '') {
  if (!schema || typeof schema !== 'object') {
    return null;
  }
  if (schema.default !== undefined) {
    return schema.default;
  }
  const variants = schema.anyOf ?? schema.oneOf;
  if (variants) {
    return sample(variants.find((item) => item.type !== 'null') ?? variants[0], key);
  }
  if (schema.const !== undefined) {
    return schema.const;
  }
  if (schema.enum) {
    return schema.enum[0];
  }
  switch (schema.type) {
    case 'object': {
      const result = {};
      const required = new Set(schema.required ?? []);
      const entries = Object.entries(schema.properties ?? {});
      for (const [name, property] of entries) {
        if (required.has(name) || ['note', 'reason', 'score'].includes(name)) {
          result[name] = sample(property, name);
        }
      }
      // PATCH toàn field tùy chọn: gửi ít nhất 1 field
      if (Object.keys(result).length === 0 && entries.length > 0) {
        const [name, property] = entries.find(([key]) => key !== 'status') ?? entries[0];
        result[name] = sample(property, name);
      }
      return result;
    }
    case 'array':
      return [sample(schema.items, key)];
    case 'integer':
    case 'number':
      return key === 'score' ? 8.5 : key === 'termNo' ? 1 : (schema.minimum ?? 1);
    case 'boolean':
      return false;
    default:
      if (schema.format === 'uuid' || /Id$/.test(key)) {
        return `{{${key}}}`;
      }
      if (schema.pattern?.includes('\\d{4}-\\d{2}-\\d{2}') || /date|Date$/.test(key)) {
        return key === 'toDate' ? '2025-10-07' : '2025-10-06';
      }
      if (schema.format === 'uri') {
        return 'https://cdn.example.com/file.jpg';
      }
      return SAMPLE_STRINGS[key] ?? key;
  }
}

// Bọc trong block: sandbox newman giữ biến const giữa các script => tránh 'already declared'.
const testScript = (lines) => ({
  listen: 'test',
  script: { type: 'text/javascript', exec: ['{', ...lines.map((line) => `  ${line}`), '}'] },
});

function requestItem(path, method, op) {
  const segments = path.slice(API_PREFIX.length).split('/').filter(Boolean);
  const resource = segments[0];
  const urlPath = ['api', 'v1', ...segments.map((part) => part.replace(/^\{(.+)\}$/, ':$1'))];
  const variable = segments
    .filter((part) => /^\{.+\}$/.test(part))
    .map((part) => {
      const name = part.slice(1, -1);
      const idVariable =
        (method === 'delete' && DELETE_VARIABLE[resource]) || ID_VARIABLE[resource] || 'id';
      const value = name === 'id' ? `{{${idVariable}}}` : name === 'role' ? 'BGH' : `{{${name}}}`;
      return { key: name, value };
    });
  const query = (op.parameters ?? [])
    .filter((param) => param.in === 'query')
    .map((param) => ({
      key: param.name,
      value: String(sample(param.schema, param.name) ?? ''),
      disabled: !param.required,
      description: param.schema.description,
    }));

  const status = Number(Object.keys(op.responses)[0]);
  // Smoke test: không lỗi 5xx + đúng envelope. Mã thành công kỳ vọng ghi trong tên test để tham khảo
  // (luồng nghiệp vụ như submit/approve/reject phụ thuộc thứ tự gọi nên có thể trả 4xx hợp lệ).
  const tests = [
    `pm.test('Không lỗi 5xx (thành công: ${status})', () => pm.expect(pm.response.code).to.be.below(500));`,
    "pm.test('Envelope { success }', () => pm.expect(pm.response.json()).to.have.property('success'));",
  ];
  const created = CREATED_VARIABLE[resource];
  if (status === 201 && created) {
    tests.push(
      'const data = pm.response.json().data;',
      `if (data && data.id) { pm.collectionVariables.set('${created}', data.id); }`,
    );
  }

  const item = {
    name: op.summary,
    request: {
      method: method.toUpperCase(),
      header: [],
      url: {
        raw: `{{baseUrl}}/${urlPath.join('/')}`,
        host: ['{{baseUrl}}'],
        path: urlPath,
        variable,
        query,
      },
      description: op.description,
    },
    event: [testScript(tests)],
  };
  if (op.security?.length === 0) {
    item.request.auth = { type: 'noauth' };
  }
  const body = op.requestBody?.content['application/json'].schema;
  if (body) {
    item.request.header.push({ key: 'Content-Type', value: 'application/json' });
    const example = sample(body);
    const route = path.slice(API_PREFIX.length);
    if (method === 'post' && UNIQUE[route]) {
      for (const [key, value] of Object.entries(UNIQUE[route])) {
        if (key in example || route === '/alerts') {
          example[key] = value;
        }
      }
    }
    item.request.body = { mode: 'raw', raw: JSON.stringify(example, null, 2) };
  }
  return item;
}

/** Đăng nhập nhanh theo vai trò (tài khoản của npm run seed:demo) => lưu accessToken. */
const LOGINS = [
  ['ADMIN', '{{adminUsername}}', '{{adminPassword}}'],
  ['BGH', 'bgh.lan', '{{demoPassword}}'],
  ['GV (GVCN 10A1, dạy Toán)', 'gv.an', '{{demoPassword}}'],
  ['GV (dạy Văn)', 'gv.binh', '{{demoPassword}}'],
  ['HS', 'HS001', '{{demoPassword}}'],
  ['PH', '0901234567', '{{demoPassword}}'],
];

const loginFolder = {
  name: '0. Đăng nhập theo vai trò',
  description:
    'Chạy 1 request để đổi vai trò. Token được lưu vào biến {{accessToken}} dùng cho mọi request.',
  item: LOGINS.map(([label, username, password]) => ({
    name: `Login ${label}`,
    request: {
      auth: { type: 'noauth' },
      method: 'POST',
      header: [{ key: 'Content-Type', value: 'application/json' }],
      url: {
        raw: '{{baseUrl}}/api/v1/auth/login',
        host: ['{{baseUrl}}'],
        path: ['api', 'v1', 'auth', 'login'],
      },
      body: { mode: 'raw', raw: JSON.stringify({ username, password }, null, 2) },
    },
    event: [
      testScript([
        "pm.test('HTTP 200', () => pm.response.to.have.status(200));",
        'const data = pm.response.json().data;',
        "pm.collectionVariables.set('accessToken', data.accessToken);",
        "pm.collectionVariables.set('refreshToken', data.refreshToken);",
        "pm.collectionVariables.set('userId', data.user.id);",
      ]),
    ],
  })),
};

/** Lấy id mẫu từ dữ liệu demo để các request phía sau chạy được ngay. */
const pick = (name, path, variable, expr, field = 'id') => ({
  name,
  request: {
    method: 'GET',
    header: [],
    url: {
      raw: `{{baseUrl}}/api/v1/${path}`,
      host: ['{{baseUrl}}'],
      path: ['api', 'v1', ...path.split('/')],
    },
  },
  event: [
    testScript([
      "pm.test('HTTP 200', () => pm.response.to.have.status(200));",
      'const list = pm.response.json().data;',
      `const found = ${expr};`,
      `if (found) { pm.collectionVariables.set('${variable}', found.${field}); }`,
    ]),
  ],
});

const prepareFolder = {
  name: '1. Lấy id mẫu (tự đăng nhập BGH)',
  item: [
    loginFolder.item[1],
    pick(
      'Năm học hiện tại',
      'school-years',
      'schoolYearId',
      "list.find((y) => y.status === 'ACTIVE') || list[0]",
    ),
    pick('Học kỳ 1', 'semesters', 'semesterId', 'list.find((s) => s.termNo === 1) || list[0]'),
    pick('Môn Toán', 'subjects', 'subjectId', "list.find((s) => s.code === 'MATH')"),
    pick('Lớp 10A1', 'classes', 'classId', "list.find((c) => c.name === '10A1')"),
    pick('Giáo viên', 'teachers', 'teacherId', 'list[0]'),
    pick('Học sinh HS001', 'students', 'studentId', "list.find((s) => s.studentCode === 'HS001')"),
    pick(
      'Enrollment HS001 (lớp 10A1)',
      'classes/{{classId}}/students',
      'enrollmentId',
      "list.find((s) => s.studentCode === 'HS001')",
      'enrollmentId',
    ),
  ],
};

const folders = new Map();
for (const [path, methods] of Object.entries(spec.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    const tag = op.tags[0];
    if (!folders.has(tag)) {
      folders.set(tag, []);
    }
    folders.get(tag).push(requestItem(path, method, op));
  }
}

const variables = [
  'createdStudentId',
  'createdUserId',
  'accessToken',
  'refreshToken',
  'userId',
  'schoolYearId',
  'semesterId',
  'subjectId',
  'classId',
  'teacherId',
  'studentId',
  'enrollmentId',
  'gradebookId',
  'alertId',
  'leaveRequestId',
  'teachingAssignmentId',
  'guardianId',
  'targetUserId',
  'specializationSubjectId',
  'leaveRequestId',
  'actorUserId',
  'entityId',
];

const collection = {
  info: {
    name: 'HTQLLH School API',
    description: `Sinh tự động từ khai báo route (v${version}). KHÔNG sửa tay — chạy \`npm run postman\`.\n\n1. Chọn environment **HTQLLH Local**.\n2. Chạy *Login BGH* rồi thư mục *Lấy id mẫu*.\n3. Gọi các API khác; đổi vai trò bằng các request Login.`,
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{accessToken}}', type: 'string' }] },
  variable: [...new Set(variables)].map((key) => ({ key, value: '' })),
  item: [loginFolder, prepareFolder, ...[...folders].map(([name, item]) => ({ name, item }))],
};

const environment = {
  name: 'HTQLLH Local',
  values: [
    { key: 'baseUrl', value: 'http://localhost:3000', type: 'default', enabled: true },
    { key: 'adminUsername', value: 'admin', type: 'default', enabled: true },
    { key: 'adminPassword', value: '', type: 'secret', enabled: true },
    { key: 'demoPassword', value: 'Demo@12345', type: 'secret', enabled: true },
  ],
  _postman_variable_scope: 'environment',
};

const out = new URL('../postman/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(
  new URL('HTQLLH.postman_collection.json', out),
  `${JSON.stringify(collection, null, 2)}\n`,
);
writeFileSync(
  new URL('HTQLLH-Local.postman_environment.json', out),
  `${JSON.stringify(environment, null, 2)}\n`,
);
const count = [...folders.values()].reduce((total, items) => total + items.length, 0);
console.log(
  `Đã ghi postman/ (${count} request API + ${LOGINS.length} login, ${folders.size} thư mục)`,
);

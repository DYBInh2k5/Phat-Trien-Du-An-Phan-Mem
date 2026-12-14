/** Role lưu trong user_roles. GVCN KHÔNG là role: suy ra từ homeroom_assignments. */
export const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  BGH: 'BGH',
  GV: 'GV',
  HS: 'HS',
  PH: 'PH',
});

export const ALL_ROLES = Object.freeze(Object.values(ROLES));
const { ADMIN, BGH, GV, HS, PH } = ROLES;
const STAFF = Object.freeze([ADMIN, BGH, GV]);
const MANAGERS = Object.freeze([ADMIN, BGH]);

/**
 * Tầng 1 của RBAC: role nào được gọi chức năng nào.
 * Tầng 2 (ownership / BOLA: lớp nào, học sinh nào) nằm ở common/auth/scope.js và service.
 */
export const PERMISSIONS = Object.freeze({
  'user:manage': Object.freeze([ADMIN]),
  'catalog:read': ALL_ROLES,
  'student:read': ALL_ROLES,
  'student:write': MANAGERS,
  'teaching:read': STAFF,
  'teaching:manage': MANAGERS,
  'gradebook:read': STAFF,
  'gradebook:write': STAFF,
  'gradebook:approve': MANAGERS,
  'gradebook:lock': STAFF,
  'gradebook:unlock': MANAGERS,
  'grade:read': ALL_ROLES,
  'attendance:read': ALL_ROLES,
  'attendance:write': STAFF,
  'leave:read': ALL_ROLES,
  'leave:create': Object.freeze([HS, PH]),
  'leave:review': STAFF,
  'alert:read': STAFF,
  'alert:act': STAFF,
  'alert:create': MANAGERS,
  'audit:read': MANAGERS,
  'dashboard:bgh': MANAGERS,
  'dashboard:gvcn': STAFF,
  'conduct:read': ALL_ROLES,
  // Tầng 2: chỉ GVCN của lớp (và ADMIN/BGH) — GV bộ môn bị chặn ở service.
  'conduct:write': STAFF,
  'grade-review:read': ALL_ROLES,
  'grade-review:create': Object.freeze([HS, PH]),
  // Tầng 2: GV bộ môn được phân công đúng lớp + môn + học kỳ (hoặc ADMIN/BGH).
  'grade-review:review': STAFF,
  'notification:read': ALL_ROLES,
});

export function assertPermission(permission) {
  if (!PERMISSIONS[permission]) {
    throw new Error(`Permission không tồn tại: ${permission}`);
  }
}

/** @param {string[]} roles @param {string} permission */
export function hasPermission(roles, permission) {
  assertPermission(permission);
  return roles.some((role) => PERMISSIONS[permission].includes(role));
}

export const hasRole = (actor, ...roles) => actor.roles.some((role) => roles.includes(role));

/** ADMIN/BGH: xem và quản lý toàn trường. */
export const isManager = (actor) => hasRole(actor, ADMIN, BGH);

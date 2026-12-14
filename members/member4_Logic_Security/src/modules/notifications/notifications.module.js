import { z } from 'zod';
import { Errors } from '../../common/errors/app-error.js';
import { buildMeta, pagedQuery, paginationShape, toOffset } from '../../common/http/pagination.js';
import { booleanQuery, idParamSchema } from '../../common/http/schemas.js';
import { userChannel } from '../../common/realtime/pusher.js';

/** Tên event realtime trên kênh private-user-<id>. */
export const EVENTS = Object.freeze({
  CREATED: 'notification.created',
  READ: 'notifications.read',
});

const toNotification = (r) => ({
  id: r.id,
  type: r.type,
  title: r.title,
  body: r.body,
  link: r.link,
  entity: r.entity_table ? { table: r.entity_table, id: r.entity_id } : null,
  data: r.data,
  readAt: r.read_at,
  createdAt: r.created_at,
});

// ---------------------------------------------------------------- Repository

export function createNotificationsRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    /**
     * Ghi thông báo cho nhiều người nhận (chỉ tài khoản ACTIVE). dedupeKey + dedupe:
     *   'ignore'  : đã có => bỏ qua (vd vắng buổi này đã báo rồi)
     *   'replace' : đã có => cập nhật nội dung, đánh dấu chưa đọc, gửi lại (vd tin gộp "N sổ chờ duyệt")
     * @returns {Promise<number>} số dòng ghi / cập nhật
     */
    async insert(userIds, n, { deliver }, client) {
      if (userIds.length === 0) {
        return 0;
      }
      const onConflict =
        n.dedupe === 'replace'
          ? `DO UPDATE SET title = EXCLUDED.title, body = EXCLUDED.body, link = EXCLUDED.link,
               data = EXCLUDED.data, read_at = NULL, delivery_status = EXCLUDED.delivery_status,
               delivery_attempts = 0, next_attempt_at = now(), delivered_at = NULL, last_error = NULL`
          : 'DO NOTHING';
      const { rowCount } = await exec(client).query(
        `INSERT INTO notifications (user_id, type, title, body, link, entity_table, entity_id, data,
                                    dedupe_key, delivery_status)
         SELECT u.id, $2, $3, $4, $5, $6, $7, $8, $9, $10
         FROM users u
         WHERE u.id = ANY($1::uuid[]) AND u.deleted_at IS NULL AND u.status = 'ACTIVE'
         ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL ${onConflict}`,
        [
          [...new Set(userIds)],
          n.type,
          n.title,
          n.body,
          n.link ?? null,
          n.entity?.table ?? null,
          n.entity?.id ?? null,
          n.data ?? {},
          n.dedupeKey ?? null,
          deliver ? 'PENDING' : 'SKIPPED',
        ],
      );
      return rowCount;
    },

    /** HS (chính mình) + PH được quyền xem (can_view_records) của một học sinh. */
    async studentAccountIds(studentId, client) {
      const { rows } = await exec(client).query(
        'SELECT DISTINCT user_id FROM v_user_accessible_students WHERE student_id = $1',
        [studentId],
      );
      return rows.map((r) => r.user_id);
    },
    /** Tài khoản HS/PH của mọi học sinh đang học một lớp. */
    async classAccountIds(classId, client) {
      const { rows } = await exec(client).query(
        `SELECT DISTINCT ua.user_id FROM enrollments e
         JOIN v_user_accessible_students ua ON ua.student_id = e.student_id
         WHERE e.class_id = $1 AND e.status = 'ACTIVE' AND e.deleted_at IS NULL`,
        [classId],
      );
      return rows.map((r) => r.user_id);
    },
    /** GVCN hiện tại của lớp mà học sinh đang học (năm ACTIVE). */
    async homeroomTeacherIdsOfStudent(studentId, client) {
      const { rows } = await exec(client).query(
        `SELECT h.teacher_user_id AS user_id FROM v_student_current_class sc
         JOIN v_current_homerooms h ON h.class_id = sc.class_id
         WHERE sc.student_id = $1`,
        [studentId],
      );
      return rows.map((r) => r.user_id);
    },
    async managerIds(client) {
      const { rows } = await exec(client).query(
        "SELECT DISTINCT user_id FROM v_user_active_roles WHERE role IN ('ADMIN', 'BGH')",
      );
      return rows.map((r) => r.user_id);
    },
    async countSubmittedGradebooks(client) {
      const { rows } = await exec(client).query(
        "SELECT count(*)::int AS n FROM gradebooks WHERE status = 'SUBMITTED' AND deleted_at IS NULL",
      );
      return rows[0].n;
    },
    async enrollmentStudents(enrollmentIds, client) {
      const { rows } = await exec(client).query(
        `SELECT e.id AS enrollment_id, s.id AS student_id, s.full_name
         FROM enrollments e JOIN students s ON s.id = e.student_id WHERE e.id = ANY($1::uuid[])`,
        [enrollmentIds],
      );
      return rows;
    },

    async list(userId, { unread, limit, offset }, client) {
      const { rows, total } = await pagedQuery(exec(client), {
        sql: `SELECT n.* FROM notifications n
              WHERE n.user_id = $1 AND ($2::boolean IS NOT TRUE OR n.read_at IS NULL)`,
        params: [userId, unread ?? null],
        orderBy: 'n.created_at DESC, n.id DESC',
        limit,
        offset,
      });
      return { items: rows.map(toNotification), total };
    },
    async unreadCount(userId, client) {
      const { rows } = await exec(client).query(
        'SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL',
        [userId],
      );
      return rows[0].n;
    },
    /** @returns {Promise<boolean>} false = không có hoặc không phải của mình */
    async markRead(userId, id, client) {
      const { rowCount } = await exec(client).query(
        'UPDATE notifications SET read_at = coalesce(read_at, now()) WHERE id = $1 AND user_id = $2',
        [id, userId],
      );
      return rowCount === 1;
    },
    async markAllRead(userId, client) {
      const { rowCount } = await exec(client).query(
        'UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL',
        [userId],
      );
      return rowCount;
    },
  };
}

// ---------------------------------------------------------------- Notifier (các nơi phát tin)

/** Dùng khi không truyền notifier (unit test, module không phát tin). */
export const NO_NOTIFIER = Object.freeze({
  leaveCreated: async () => {},
  leaveReviewed: async () => {},
  attendanceAbsent: async () => {},
  gradebookApproved: async () => {},
  gradebookUnlocked: async () => {},
  gradebookPending: async () => {},
  alertCreated: async () => {},
  gradeReviewCreated: async () => {},
  gradeReviewReviewed: async () => {},
  security: async () => {},
});

const SESSION_LABEL = { SANG: 'sáng', CHIEU: 'chiều' };
/** '2025-11-17' -> '17/11/2025' */
const viDate = (iso) => iso.split('-').reverse().join('/');
const without = (ids, excludeId) => ids.filter((id) => id !== excludeId);

/**
 * Mọi hàm nhận `client` của transaction nghiệp vụ: thông báo chỉ tồn tại nếu nghiệp vụ commit.
 * Nội dung KHÔNG chứa điểm số, lý do nghỉ, ghi chú: người dùng mở app để xem chi tiết (có phân quyền).
 */
export function createNotifier({ notificationsRepository: repo, deliver }) {
  const send = (userIds, n, client) => repo.insert(userIds, n, { deliver }, client);

  return {
    /** Đơn nghỉ mới => GVCN của học sinh. */
    async leaveCreated(actor, leave, client) {
      const teachers = await repo.homeroomTeacherIdsOfStudent(leave.studentId, client);
      const range =
        leave.fromDate === leave.toDate
          ? `ngày ${viDate(leave.fromDate)}`
          : `từ ${viDate(leave.fromDate)} đến ${viDate(leave.toDate)}`;
      await send(
        without(teachers, actor.id),
        {
          type: 'LEAVE_SUBMITTED',
          title: 'Có đơn xin nghỉ mới',
          body: `${leave.studentName} (${leave.studentCode}) xin nghỉ ${range}.`,
          link: `/leave-requests/${leave.id}`,
          entity: { table: 'leave_requests', id: leave.id },
        },
        client,
      );
    },

    /** Đơn được duyệt / từ chối => HS và PH của học sinh (trừ người duyệt). */
    async leaveReviewed(actor, leave, client) {
      const accounts = await repo.studentAccountIds(leave.studentId, client);
      const approved = leave.status === 'APPROVED';
      await send(
        without(accounts, actor.id),
        {
          type: 'LEAVE_REVIEWED',
          title: approved ? 'Đơn xin nghỉ đã được duyệt' : 'Đơn xin nghỉ bị từ chối',
          body: `Đơn xin nghỉ của ${leave.studentName} ngày ${viDate(leave.fromDate)} ${approved ? 'đã được duyệt' : 'bị từ chối, xem lý do trong app'}.`,
          link: `/leave-requests/${leave.id}`,
          entity: { table: 'leave_requests', id: leave.id },
          data: { status: leave.status },
        },
        client,
      );
    },

    /** Vắng KHÔNG phép => HS + PH, mỗi buổi chỉ báo 1 lần (GV lưu lại nhiều lần cũng không gửi trùng). */
    async attendanceAbsent(_actor, { classId, date, session, enrollmentIds }, client) {
      if (enrollmentIds.length === 0) {
        return;
      }
      for (const row of await repo.enrollmentStudents(enrollmentIds, client)) {
        await send(
          await repo.studentAccountIds(row.student_id, client),
          {
            type: 'ATTENDANCE_ABSENT',
            title: 'Vắng không phép',
            body: `${row.full_name} vắng không phép buổi ${SESSION_LABEL[session]} ngày ${viDate(date)}. Nếu có nhầm lẫn, vui lòng liên hệ GVCN.`,
            link: `/attendance?studentId=${row.student_id}`,
            entity: { table: 'classes', id: classId },
            data: { date, session, studentId: row.student_id },
            dedupeKey: `ABSENT:${row.enrollment_id}:${date}:${session}`,
            dedupe: 'ignore',
          },
          client,
        );
      }
    },

    /** Điểm chính thức (sổ được duyệt) => HS + PH cả lớp. Không gửi điểm, chỉ báo có điểm. */
    async gradebookApproved(_actor, gradebook, client) {
      await send(
        await repo.classAccountIds(gradebook.class.id, client),
        {
          type: 'GRADES_PUBLISHED',
          title: `Đã có điểm môn ${gradebook.subject.name}`,
          body: `Điểm môn ${gradebook.subject.name} ${gradebook.semester.code} lớp ${gradebook.class.name} đã được duyệt.`,
          link: '/grades',
          entity: { table: 'gradebooks', id: gradebook.id },
          dedupeKey: `GRADES_PUBLISHED:${gradebook.id}`,
          dedupe: 'ignore',
        },
        client,
      );
    },

    /** Sổ được mở khóa để sửa => GV được phân công. */
    async gradebookUnlocked(actor, gradebook, teacherUserIds, client) {
      await send(
        without(teacherUserIds, actor.id),
        {
          type: 'GRADEBOOK_UNLOCKED',
          title: 'Sổ điểm được mở khóa',
          body: `Sổ điểm ${gradebook.subject.name} lớp ${gradebook.class.name} ${gradebook.semester.code} đã được mở khóa để chỉnh sửa.`,
          link: `/gradebooks/${gradebook.id}`,
          entity: { table: 'gradebooks', id: gradebook.id },
        },
        client,
      );
    },

    /** Sổ chờ duyệt => ADMIN/BGH, GỘP 1 tin mỗi ngày với số lượng mới nhất (không spam từng sổ). */
    async gradebookPending(actor, client) {
      const count = await repo.countSubmittedGradebooks(client);
      const day = new Date().toISOString().slice(0, 10);
      await send(
        without(await repo.managerIds(client), actor.id),
        {
          type: 'GRADEBOOKS_PENDING',
          title: 'Sổ điểm chờ duyệt',
          body: `Hiện có ${count} sổ điểm đang chờ duyệt.`,
          link: '/gradebooks?status=SUBMITTED',
          data: { count },
          dedupeKey: `GRADEBOOKS_PENDING:${day}`,
          dedupe: 'replace',
        },
        client,
      );
    },

    /** Mỗi cảnh báo (system_alerts) cũng là một thông báo cho người nhận. */
    async alertCreated(alertId, alert, client) {
      await send(
        alert.recipientIds,
        {
          type: alert.alertType,
          title: alert.title,
          body:
            alert.severity === 'CRITICAL'
              ? `[Khẩn] ${alert.title}`
              : 'Bạn có cảnh báo mới cần xem.',
          link: `/alerts/${alertId}`,
          entity: { table: 'system_alerts', id: alertId },
          data: { severity: alert.severity },
        },
        client,
      );
    },

    /** Đơn phúc khảo mới => GV bộ môn được phân công (không gửi điểm, chỉ báo có đơn). */
    async gradeReviewCreated(actor, review, teacherUserIds, client) {
      await send(
        without(teacherUserIds, actor.id),
        {
          type: 'GRADE_REVIEW_SUBMITTED',
          title: 'Có đơn phúc khảo điểm',
          body: `${review.student.fullName} (${review.student.studentCode}) xin phúc khảo điểm ${review.componentCode} môn ${review.subject.name} lớp ${review.class.name}.`,
          link: `/grade-review-requests/${review.id}`,
          entity: { table: 'grade_review_requests', id: review.id },
        },
        client,
      );
    },

    /** Kết quả phúc khảo => HS, PH của học sinh và người gửi (trừ người duyệt). */
    async gradeReviewReviewed(actor, review, client) {
      const recipients = new Set(await repo.studentAccountIds(review.student.id, client));
      recipients.add(review.submittedBy);
      const approved = review.status === 'APPROVED';
      await send(
        without([...recipients], actor.id),
        {
          type: 'GRADE_REVIEW_REVIEWED',
          title: approved ? 'Phúc khảo được chấp nhận' : 'Phúc khảo không được chấp nhận',
          body: `Đơn phúc khảo điểm ${review.componentCode} môn ${review.subject.name} của ${review.student.fullName} ${approved ? 'đã được chấp nhận, điểm đã được cập nhật' : 'không được chấp nhận, xem lý do trong app'}.`,
          link: `/grade-review-requests/${review.id}`,
          entity: { table: 'grade_review_requests', id: review.id },
          data: { status: review.status },
        },
        client,
      );
    },

    /** Sự kiện bảo mật của chính tài khoản. */
    async security(userId, { type, title, body }, client) {
      await send([userId], { type, title, body, link: '/account/security' }, client);
    },
  };
}

// ---------------------------------------------------------------- Service + routes

export function createNotificationsService({ notificationsRepository: repo, pusher, logger }) {
  /** Đồng bộ badge giữa các thiết bị; best-effort (lỗi chỉ ghi log). */
  function publishRead(userId, payload) {
    if (!pusher) {
      return;
    }
    pusher
      .triggerBatch([{ channel: userChannel(userId), name: EVENTS.READ, data: payload }])
      .catch((err) => logger?.warn({ err }, 'pusher: gửi notifications.read lỗi'));
  }

  return {
    async list(actor, query) {
      const { items, total } = await repo.list(actor.id, { ...query, offset: toOffset(query) });
      return { items, meta: buildMeta(query, total) };
    },
    async unreadCount(actor) {
      return { unreadCount: await repo.unreadCount(actor.id) };
    },
    async markRead(actor, id) {
      if (!(await repo.markRead(actor.id, id))) {
        throw Errors.notFound('Thông báo');
      }
      const unreadCount = await repo.unreadCount(actor.id);
      publishRead(actor.id, { ids: [id], unreadCount });
      return { id, unreadCount };
    },
    async markAllRead(actor) {
      const updated = await repo.markAllRead(actor.id);
      publishRead(actor.id, { all: true, unreadCount: 0 });
      return { updated, unreadCount: 0 };
    },
    realtimeConfig(actor) {
      return pusher
        ? {
            enabled: true,
            provider: 'pusher',
            key: pusher.key,
            cluster: pusher.cluster,
            channel: userChannel(actor.id),
            authEndpoint: '/api/v1/notifications/realtime/auth',
            events: Object.values(EVENTS),
          }
        : { enabled: false };
    },
    realtimeAuth(actor, { socket_id: socketId, channel_name: channel }) {
      if (!pusher) {
        throw Errors.serviceUnavailable('Chưa cấu hình realtime (thiếu PUSHER_*)');
      }
      return pusher.authorizeChannel(actor, socketId, channel);
    },
  };
}

/** @returns {{ prefix: string, tag: string, routes: import('../../common/http/route.js').RouteDef[] }} */
export function notificationsModule({ notificationsService: svc }) {
  return {
    prefix: '/notifications',
    tag: 'Notifications',
    routes: [
      {
        method: 'get',
        path: '/',
        summary: 'Thông báo của tôi (mới nhất trước; unread=true: chỉ chưa đọc)',
        permission: 'notification:read',
        list: true,
        schemas: { query: z.strictObject({ ...paginationShape, unread: booleanQuery }) },
        handler: (req) => svc.list(req.user, req.valid.query),
      },
      {
        method: 'get',
        path: '/unread-count',
        summary: 'Số thông báo chưa đọc (badge)',
        permission: 'notification:read',
        handler: (req) => svc.unreadCount(req.user),
      },
      {
        method: 'post',
        path: '/read-all',
        summary: 'Đánh dấu đã đọc tất cả',
        permission: 'notification:read',
        handler: (req) => svc.markAllRead(req.user),
      },
      {
        method: 'post',
        path: '/:id/read',
        summary: 'Đánh dấu đã đọc một thông báo (không phải của mình => 404)',
        permission: 'notification:read',
        schemas: { params: idParamSchema },
        handler: (req) => svc.markRead(req.user, req.valid.params.id),
      },
      {
        method: 'get',
        path: '/realtime/config',
        summary: 'Cấu hình Pusher Channels cho client (key, cluster, kênh riêng, auth endpoint)',
        description:
          '`enabled: false` nếu server chưa cấu hình Pusher. Event trên kênh: `notification.created` (thông báo mới + `unreadCount`), `notifications.read` (đồng bộ badge giữa các thiết bị).',
        permission: 'notification:read',
        handler: (req) => svc.realtimeConfig(req.user),
      },
      {
        method: 'post',
        path: '/realtime/auth',
        // pusher-js xin chữ ký mỗi lần kết nối lại
        rateLimit: { limit: 60, windowMs: 60_000 },
        summary: 'Pusher channel authorization (dùng làm authEndpoint của pusher-js)',
        description:
          'Nhận `socket_id`, `channel_name` (JSON hoặc form-urlencoded như pusher-js gửi mặc định). Chỉ cấp chữ ký cho đúng kênh `private-user-<id của tôi>` (kênh khác => 403). Trả **nguyên** `{ "auth": "..." }` (không bọc envelope) theo định dạng Pusher yêu cầu.',
        permission: 'notification:read',
        form: true,
        raw: true,
        errors: [503],
        schemas: {
          body: z.object({
            socket_id: z.string().max(50),
            channel_name: z.string().max(200),
          }),
        },
        handler: (req) => svc.realtimeAuth(req.user, req.valid.body),
      },
    ],
  };
}

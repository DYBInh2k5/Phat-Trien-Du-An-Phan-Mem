import { z } from 'zod';
import { ALL_ROLES } from '../../common/auth/permissions.js';
import { Errors } from '../../common/errors/app-error.js';
import { buildMeta, paginationShape, toOffset } from '../../common/http/pagination.js';
import { idParamSchema, uuidSchema } from '../../common/http/schemas.js';
import { actorContext, withTransaction } from '../../db/transaction.js';

const toAlert = (r) => ({
  id: r.id,
  alertType: r.alert_type,
  severity: r.severity,
  title: r.title,
  message: r.message,
  studentId: r.student_id,
  relatedEntity: r.related_entity_table
    ? { table: r.related_entity_table, id: r.related_entity_id }
    : null,
  details: r.details,
  status: r.status,
  acknowledgedAt: r.acknowledged_at,
  dismissedAt: r.dismissed_at,
  createdAt: r.created_at,
});

export function createAlertsRepository(pool) {
  const exec = (client) => client ?? pool;
  return {
    /** Tạo cảnh báo + người nhận (trạng thái theo từng người nhận). */
    async create(alert, client) {
      const { rows } = await exec(client).query(
        `INSERT INTO system_alerts (alert_type, severity, title, message, student_id,
                                    related_entity_table, related_entity_id, details, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [
          alert.alertType,
          alert.severity,
          alert.title,
          alert.message,
          alert.studentId ?? null,
          alert.relatedEntityTable ?? null,
          alert.relatedEntityId ?? null,
          alert.details ?? {},
          alert.createdBy ?? null,
        ],
      );
      const alertId = rows[0].id;
      if (alert.recipientIds.length > 0) {
        await exec(client).query(
          `INSERT INTO alert_recipients (alert_id, user_id)
           SELECT $1, unnest($2::uuid[]) ON CONFLICT ON CONSTRAINT uq_alert_recipients_alert_user DO NOTHING`,
          [alertId, alert.recipientIds],
        );
      }
      return alertId;
    },

    async userIdsByRoles(roles, client) {
      const { rows } = await exec(client).query(
        'SELECT DISTINCT user_id FROM v_user_active_roles WHERE role = ANY($1::text[])',
        [roles],
      );
      return rows.map((r) => r.user_id);
    },

    async listForUser(userId, { status, severity, limit, offset }, client) {
      const params = [userId, status ?? null, severity ?? null];
      const where = `
        FROM alert_recipients ar JOIN system_alerts a ON a.id = ar.alert_id
        WHERE ar.user_id = $1 AND a.deleted_at IS NULL
          AND ($2::text IS NULL OR ar.status = $2)
          AND ($3::text IS NULL OR a.severity = $3)`;
      const { rows } = await exec(client).query(
        `SELECT a.*, ar.status, ar.acknowledged_at, ar.dismissed_at ${where}
         ORDER BY a.created_at DESC, a.id DESC LIMIT $4 OFFSET $5`,
        [...params, limit, offset],
      );
      const { rows: count } = await exec(client).query(
        `SELECT count(*)::int AS total ${where}`,
        params,
      );
      return { items: rows.map(toAlert), total: count[0].total };
    },

    async findForUser(alertId, userId, client) {
      const { rows } = await exec(client).query(
        `SELECT a.*, ar.status, ar.acknowledged_at, ar.dismissed_at
         FROM alert_recipients ar JOIN system_alerts a ON a.id = ar.alert_id
         WHERE ar.alert_id = $1 AND ar.user_id = $2 AND a.deleted_at IS NULL`,
        [alertId, userId],
      );
      return rows[0] ? toAlert(rows[0]) : null;
    },

    async exists(alertId, client) {
      const { rows } = await exec(client).query(
        'SELECT 1 FROM system_alerts WHERE id = $1 AND deleted_at IS NULL',
        [alertId],
      );
      return rows.length > 0;
    },

    /** Trigger DB chặn chuyển trạng thái sai (DISMISSED là trạng thái cuối). */
    /**
     * Chuyển trạng thái CÓ ĐIỀU KIỆN (chỉ từ allowedFrom): 2 request song song thì Postgres khóa dòng
     * và xét lại điều kiện, nên chỉ 1 request đổi được. Trả về true nếu đổi thành công.
     */
    async setStatus(alertId, userId, status, allowedFrom, client) {
      const { rowCount } = await exec(client).query(
        'UPDATE alert_recipients SET status = $3 WHERE alert_id = $1 AND user_id = $2 AND status = ANY($4)',
        [alertId, userId, status, allowedFrom],
      );
      return rowCount === 1;
    },

    async dismissAll(userId, client) {
      const { rows } = await exec(client).query(
        `UPDATE alert_recipients ar SET status = 'DISMISSED'
         FROM system_alerts a
         WHERE a.id = ar.alert_id AND a.deleted_at IS NULL
           AND ar.user_id = $1 AND ar.status <> 'DISMISSED'
         RETURNING ar.alert_id`,
        [userId],
      );
      return rows.map((r) => r.alert_id);
    },
  };
}

export function createAlertsService({ pool, alertsRepository: repo, audit }) {
  /** Chỉ người nhận mới tác động được cảnh báo; người khác nhận 403 (PBI-53). */
  async function requireRecipient(actor, alertId, client) {
    const alert = await repo.findForUser(alertId, actor.id, client);
    if (alert) {
      return alert;
    }
    if (await repo.exists(alertId, client)) {
      throw Errors.forbidden('Bạn không có quyền xử lý cảnh báo này');
    }
    throw Errors.notFound('Cảnh báo');
  }

  function changeStatus(actor, alertId, status, allowedFrom, action) {
    return withTransaction(
      pool,
      async (client) => {
        const alert = await requireRecipient(actor, alertId, client);
        if (!allowedFrom.includes(alert.status)) {
          throw Errors.invalidState(`Cảnh báo đang ở trạng thái ${alert.status}`);
        }
        if (!(await repo.setStatus(alertId, actor.id, status, allowedFrom, client))) {
          throw Errors.invalidState('Cảnh báo vừa được xử lý bởi một thao tác khác');
        }
        await audit.record(
          actor,
          action,
          {
            entity: 'system_alerts',
            entityId: alertId,
            before: { status: alert.status },
            after: { status },
          },
          client,
        );
        return repo.findForUser(alertId, actor.id, client);
      },
      actorContext(actor),
    );
  }

  return {
    async list(actor, query) {
      const { items, total } = await repo.listForUser(actor.id, {
        ...query,
        offset: toOffset(query),
      });
      return { items, meta: buildMeta(query, total) };
    },

    create: (actor, input) =>
      withTransaction(
        pool,
        async (client) => {
          const recipients = new Set(input.recipientUserIds ?? []);
          for (const userId of await repo.userIdsByRoles(input.recipientRoles ?? [], client)) {
            recipients.add(userId);
          }
          if (recipients.size === 0) {
            throw Errors.badRequest('Cảnh báo cần ít nhất một người nhận');
          }
          const id = await repo.create(
            { ...input, createdBy: actor.id, recipientIds: [...recipients] },
            client,
          );
          await audit.record(
            actor,
            'ALERT_CREATE',
            { entity: 'system_alerts', entityId: id, after: { recipients: recipients.size } },
            client,
          );
          return { id, recipients: recipients.size };
        },
        actorContext(actor),
      ),

    acknowledge: (actor, id) =>
      changeStatus(actor, id, 'ACKNOWLEDGED', ['OPEN'], 'ALERT_ACKNOWLEDGE'),

    dismiss: (actor, id) =>
      changeStatus(actor, id, 'DISMISSED', ['OPEN', 'ACKNOWLEDGED'], 'ALERT_DISMISS'),

    dismissAll: (actor) =>
      withTransaction(
        pool,
        async (client) => {
          const ids = await repo.dismissAll(actor.id, client);
          if (ids.length > 0) {
            await audit.record(
              actor,
              'ALERT_DISMISS_ALL',
              { entity: 'system_alerts', after: { count: ids.length } },
              client,
            );
          }
          return { dismissed: ids.length };
        },
        actorContext(actor),
      ),
  };
}

const STATUS = ['OPEN', 'ACKNOWLEDGED', 'DISMISSED'];
const SEVERITY = ['INFO', 'WARNING', 'CRITICAL'];

const createBody = z
  .strictObject({
    alertType: z.string().regex(/^[A-Z][A-Z0-9_]{2,49}$/, 'alertType dạng UPPER_SNAKE_CASE'),
    severity: z.enum(SEVERITY).default('WARNING'),
    title: z.string().trim().min(1).max(200),
    message: z.string().trim().min(1).max(4000),
    studentId: uuidSchema.optional(),
    details: z.record(z.string(), z.unknown()).default({}),
    recipientUserIds: z.array(uuidSchema).max(500).optional(),
    recipientRoles: z.array(z.enum(ALL_ROLES)).max(5).optional(),
  })
  .refine((b) => (b.recipientUserIds?.length ?? 0) + (b.recipientRoles?.length ?? 0) > 0, {
    message: 'Cần recipientUserIds hoặc recipientRoles',
  });

/** PBI-53: Trung tâm cảnh báo — Acknowledge / Dismiss / Dismiss all. */
export function alertsModule({ alertsService: svc }) {
  return {
    prefix: '/alerts',
    tag: 'Alerts',
    routes: [
      {
        method: 'get',
        path: '/',
        summary: 'Cảnh báo của tôi (lọc theo trạng thái / mức độ)',
        permission: 'alert:read',
        list: true,
        schemas: {
          query: z.strictObject({
            ...paginationShape,
            status: z.enum(STATUS).optional(),
            severity: z.enum(SEVERITY).optional(),
          }),
        },
        handler: (req) => svc.list(req.user, req.valid.query),
      },
      {
        method: 'post',
        path: '/',
        summary: 'Tạo cảnh báo gửi theo người dùng hoặc role',
        // mỗi cảnh báo kéo theo thông báo realtime tới nhiều người
        rateLimit: { limit: 60, windowMs: 3_600_000 },
        permission: 'alert:create',
        status: 201,
        schemas: { body: createBody },
        handler: (req) => svc.create(req.user, req.valid.body),
      },
      {
        method: 'post',
        path: '/dismiss-all',
        summary: 'Bỏ qua mọi cảnh báo chưa xử lý của tôi',
        permission: 'alert:act',
        handler: (req) => svc.dismissAll(req.user),
      },
      {
        method: 'post',
        path: '/:id/acknowledge',
        summary: 'Đánh dấu đã tiếp nhận (OPEN → ACKNOWLEDGED)',
        permission: 'alert:act',
        schemas: { params: idParamSchema },
        handler: (req) => svc.acknowledge(req.user, req.valid.params.id),
      },
      {
        method: 'post',
        path: '/:id/dismiss',
        summary: 'Bỏ qua cảnh báo (→ DISMISSED)',
        permission: 'alert:act',
        schemas: { params: idParamSchema },
        handler: (req) => svc.dismiss(req.user, req.valid.params.id),
      },
    ],
  };
}

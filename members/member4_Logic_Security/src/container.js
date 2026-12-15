import { createAuditLogger } from './common/auth/audit-logger.js';
import { createGoogleVerifier } from './common/auth/google.js';
import { createLoginGuard, NO_LOGIN_GUARD } from './common/auth/login-guard.js';
import { createPasswordHasher } from './common/auth/password-hasher.js';
import { createScope } from './common/auth/scope.js';
import { createPgSessionStore } from './common/auth/session-store.js';
import { createTokenService } from './common/auth/token-service.js';
import { createUpstashClient } from './common/cache/upstash.js';
import { createMediaService } from './common/media/cloudinary.js';
import { createAuthenticate } from './common/middleware/authenticate.js';
import {
  createIpLimiter,
  createLoginLimiter,
  createUserLimiter,
} from './common/middleware/rate-limit.js';
import { createPusherClient } from './common/realtime/pusher.js';
import {
  alertsModule,
  createAlertsRepository,
  createAlertsService,
} from './modules/alerts/alerts.module.js';
import {
  attendanceModule,
  createAttendanceRepository,
  createAttendanceService,
  createLeaveRequestsRepository,
  createLeaveRequestsService,
  leaveRequestsModule,
} from './modules/attendance/attendance.module.js';
import { authModule } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createIdentitiesRepository } from './modules/auth/identities.repository.js';
import { createCatalogRepository } from './modules/catalog/catalog.repository.js';
import { catalogModule } from './modules/catalog/catalog.routes.js';
import { createCatalogService } from './modules/catalog/catalog.service.js';
import {
  conductModule,
  createConductRepository,
  createConductService,
} from './modules/conduct/conduct.module.js';
import {
  createDashboardRepository,
  createDashboardService,
  dashboardModule,
} from './modules/dashboard/dashboard.module.js';
import {
  createGradeReviewsRepository,
  createGradeReviewsService,
  gradeReviewsModule,
} from './modules/grade-reviews/grade-reviews.module.js';
import { createGradebooksRepository } from './modules/gradebooks/gradebooks.repository.js';
import { gradebooksModule, studentGradesModule } from './modules/gradebooks/gradebooks.routes.js';
import { createGradebooksService } from './modules/gradebooks/gradebooks.service.js';
import { createNotificationDispatcher } from './modules/notifications/dispatcher.js';
import {
  createNotificationsRepository,
  createNotificationsService,
  createNotifier,
  notificationsModule,
} from './modules/notifications/notifications.module.js';
import { createStudentsRepository } from './modules/students/students.repository.js';
import { guardiansModule, studentsModule } from './modules/students/students.routes.js';
import { createStudentsService } from './modules/students/students.service.js';
import {
  createTeachingAssignmentsRepository,
  createTeachingAssignmentsService,
  teachingAssignmentsModule,
} from './modules/teaching-assignments/teaching-assignments.module.js';
import { uploadsModule } from './modules/uploads/uploads.module.js';
import { createUsersRepository } from './modules/users/users.repository.js';
import { usersModule } from './modules/users/users.routes.js';
import { createUsersService } from './modules/users/users.service.js';

/**
 * Composition root: nơi DUY NHẤT nối các tầng (dependency injection thủ công).
 * Route -> Service -> Repository; domain học thuật là hàm thuần nên không cần inject.
 */
/**
 * @param {{ config: any, pool: any, logger: any, pusher?: any }} deps
 *   pusher: ghi đè client Pusher (test dùng bản giả); mặc định tạo từ config.pusher (null = tắt realtime).
 */
export function buildContainer({
  config,
  pool,
  logger,
  pusher: pusherOverride,
  redis: redisOverride,
  google: googleOverride,
}) {
  const audit = createAuditLogger({ pool, logger });
  const passwordHasher = createPasswordHasher(config.bcryptRounds);
  const sessionStore = createPgSessionStore(pool);
  const tokenService = createTokenService(config.jwt);
  const scope = createScope(pool);
  const mediaService = createMediaService({
    cloudinary: config.cloudinary,
    folder: config.cloudinaryFolder,
  });

  const redis = redisOverride ?? (config.redis ? createUpstashClient(config.redis) : null);
  const limiterDeps = { redis, logger };
  const pusher = pusherOverride ?? (config.pusher ? createPusherClient(config.pusher) : null);
  const notificationsRepository = createNotificationsRepository(pool);
  const notifier = createNotifier({ notificationsRepository, deliver: Boolean(pusher) });
  const notificationsService = createNotificationsService({
    notificationsRepository,
    pusher,
    logger,
  });
  const dispatcher = pusher ? createNotificationDispatcher({ pool, pusher, logger }) : null;

  const usersRepository = createUsersRepository(pool);
  const catalogRepository = createCatalogRepository(pool);
  const studentsRepository = createStudentsRepository(pool);
  const baseAlertsRepository = createAlertsRepository(pool);
  // Mỗi cảnh báo tạo ra cũng thành thông báo (realtime) cho người nhận, trong cùng transaction.
  const alertsRepository = {
    ...baseAlertsRepository,
    async create(alert, client) {
      const alertId = await baseAlertsRepository.create(alert, client);
      await notifier.alertCreated(alertId, alert, client);
      return alertId;
    },
  };

  const authenticate = createAuthenticate({ tokenService, sessionStore, usersRepository });
  const shared = { pool, scope, audit, media: mediaService, notifier };

  const usersService = createUsersService({
    ...shared,
    usersRepository,
    passwordHasher,
    sessionStore,
  });
  const authService = createAuthService({
    config,
    pool,
    usersRepository,
    scope,
    passwordHasher,
    tokenService,
    sessionStore,
    audit,
    notifier,
    google: googleOverride ?? (config.google ? createGoogleVerifier(config.google) : null),
    identitiesRepository: createIdentitiesRepository(pool),
    loginGuard: config.rateLimitEnabled ? createLoginGuard({ redis, logger }) : NO_LOGIN_GUARD,
  });
  const catalogService = createCatalogService({ ...shared, catalogRepository });
  const studentsService = createStudentsService({ ...shared, studentsRepository });
  const teachingAssignmentsService = createTeachingAssignmentsService({
    ...shared,
    repo: createTeachingAssignmentsRepository(pool),
  });
  const gradebooksService = createGradebooksService({
    ...shared,
    gradebooksRepository: createGradebooksRepository(pool),
    alertsRepository,
    catalogRepository,
    studentsService,
  });
  const alertsService = createAlertsService({ ...shared, alertsRepository });
  const attendanceService = createAttendanceService({
    ...shared,
    attendanceRepository: createAttendanceRepository(pool),
    studentsService,
  });
  const leaveRequestsService = createLeaveRequestsService({
    ...shared,
    leaveRequestsRepository: createLeaveRequestsRepository(pool),
    studentsService,
  });
  const conductService = createConductService({
    ...shared,
    conductRepository: createConductRepository(pool),
  });
  const gradeReviewsService = createGradeReviewsService({
    ...shared,
    gradeReviewsRepository: createGradeReviewsRepository(pool),
  });
  const dashboardService = createDashboardService({
    dashboardRepository: createDashboardRepository(pool),
  });

  return {
    authenticate,
    dispatcher,
    redis,
    routeLimiter: (name, opts) =>
      createUserLimiter(config.rateLimitEnabled, { ...opts, ...limiterDeps, name }),
    modules: [
      authModule({
        authService,
        usersService,
        loginLimiter: createLoginLimiter(config.rateLimitEnabled, limiterDeps),
        // Mỗi route một bộ đếm riêng. Refresh nới rộng vì cả trường thường dùng chung 1 IP (NAT)
        // và refresh token là JWT đã ký nên không dò được.
        registerLimiter: createIpLimiter(config.rateLimitEnabled, 10, {
          ...limiterDeps,
          name: 'register',
        }),
        googleLimiter: createIpLimiter(config.rateLimitEnabled, 20, {
          ...limiterDeps,
          name: 'google',
        }),
        refreshLimiter: createIpLimiter(config.rateLimitEnabled, 300, {
          ...limiterDeps,
          name: 'refresh',
        }),
      }),
      usersModule({ usersService }),
      catalogModule({ catalogService }),
      studentsModule({ studentsService }),
      guardiansModule({ studentsService }),
      studentGradesModule({ gradebooksService }),
      teachingAssignmentsModule({ teachingAssignmentsService }),
      gradebooksModule({ gradebooksService }),
      attendanceModule({ attendanceService }),
      leaveRequestsModule({ leaveRequestsService }),
      conductModule({ conductService }),
      gradeReviewsModule({ gradeReviewsService }),
      alertsModule({ alertsService }),
      dashboardModule({ dashboardService }),
      uploadsModule({ mediaService }),
      notificationsModule({ notificationsService }),
    ],
  };
}

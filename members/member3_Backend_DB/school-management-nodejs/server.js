/** server.js — Composition Root hệ thống, nhóm HTQLLH / Codex, cập nhật 13/12/2026 khi hợp nhất phân quyền tuyến API. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/server.js
 * Vai trò: Điểm Khởi Động & Gốc Cấu Thành Hệ Thống (Composition Root)
 * Kiến trúc: Clean Architecture - Tầng Ngoại Vi (Frameworks & Drivers / Composition Root)
 * Cổng lắng nghe mặc định: 8081
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA, Võ Duy Bình - Lead BA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Lắp ráp Dependency Injection toàn hệ thống tại Composition Root)
 * Mô tả:
 *   - Là nơi duy nhất trong toàn bộ ứng dụng khởi tạo và lắp ghép từ ngoài vào trong:
 *     Repositories -> Infrastructure Gateways -> Services (Use Cases) -> Middlewares -> Controllers.
 *   - Tất cả Express routes sử dụng arrow wrapper `(req, res) => ctrl.method(req, res)` để bảo toàn `this`.
 *   - Giữ tương thích 100% cho môi trường Vercel Serverless (`export default app`) và QA Suite của Member 5.
 * ==============================================================================
 */

import express from 'express';
import { createAcademicTermRouter } from './src/controllers/AcademicTermController.js';
import cors from 'cors';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import { initDatabaseSchema, query } from './src/config/db.js';
import { seedDemoData } from './src/seeders/dataInitializer.js';

// ── 1. Nạp Tầng Hạ Tầng & Kho Dữ Liệu (Infrastructure & Repositories) ────────
import { UnitOfWork } from './src/utils/UnitOfWork.js';
import { AuditLogger } from './src/utils/AuditLogger.js';
import { sendViaNodemailer } from './src/utils/nodemailerGateway.js';
import { buildVietQrData } from './src/utils/vietQrHelper.js';
import { uploadToBlobStorage } from './src/utils/blobStorage.js';
import { redisCache } from './src/utils/redisCache.js';
import { AiAssistantService } from './src/services/AiAssistantService.js';

import { AttendanceRepository } from './src/repositories/AttendanceRepository.js';
import { ClassRepository } from './src/repositories/ClassRepository.js';
import { ClosureRepository } from './src/repositories/ClosureRepository.js';
import { CommunicationRepository } from './src/repositories/CommunicationRepository.js';
import { DashboardRepository } from './src/repositories/DashboardRepository.js';
import { GradeBookRepository } from './src/repositories/GradeBookRepository.js';
import { GradeReviewRequestRepository } from './src/repositories/GradeReviewRequestRepository.js';
import { LeaveRequestRepository } from './src/repositories/LeaveRequestRepository.js';
import { NotificationRepository } from './src/repositories/NotificationRepository.js';
import { ParentStudentRepository } from './src/repositories/ParentStudentRepository.js';
import { PasswordResetTokenRepository } from './src/repositories/PasswordResetTokenRepository.js';
import { PaymentRepository } from './src/repositories/PaymentRepository.js';
import { ReportRepository } from './src/repositories/ReportRepository.js';
import { ScheduleRepository } from './src/repositories/ScheduleRepository.js';
import { SettingsRepository } from './src/repositories/SettingsRepository.js';
import { StudentRepository } from './src/repositories/StudentRepository.js';
import { SubjectRepository } from './src/repositories/SubjectRepository.js';
import { TeachingAssignmentRepository } from './src/repositories/TeachingAssignmentRepository.js';
import { TuitionRepository } from './src/repositories/TuitionRepository.js';
import { UserRepository } from './src/repositories/UserRepository.js';

// ── 2. Nạp Tầng Nghiệp Vụ Ứng Dụng (Application Services / Use Cases) ────────
import { AttendanceService } from './src/services/AttendanceService.js';
import { AuditLogService } from './src/services/AuditLogService.js';
import { AuthService } from './src/services/AuthService.js';
import { ClassService } from './src/services/ClassService.js';
import { ClosureService } from './src/services/ClosureService.js';
import { CommunicationService } from './src/services/CommunicationService.js';
import { DashboardService } from './src/services/DashboardService.js';
import { EmailService } from './src/services/EmailService.js';
import { GradeBookService } from './src/services/GradeBookService.js';
import { LeaveRequestService } from './src/services/LeaveRequestService.js';
import { NotificationService } from './src/services/NotificationService.js';
import { PasswordResetService } from './src/services/PasswordResetService.js';
import { ReportService } from './src/services/ReportService.js';
import { ScheduleService } from './src/services/ScheduleService.js';
import { SettingsService } from './src/services/SettingsService.js';
import { StudentService } from './src/services/StudentService.js';
import { SubjectService } from './src/services/SubjectService.js';
import { TeachingAssignmentService } from './src/services/TeachingAssignmentService.js';
// Cập nhật 12/12/2026 (Codex): nối nhắc hạn học phí với cron hằng ngày.
import { TuitionReminderService } from './src/services/TuitionReminderService.js';
import { TuitionService } from './src/services/TuitionService.js';
import { UserService } from './src/services/UserService.js';

// ── 3. Nạp Tầng Giao Tiếp Ngoại Vi (Controllers & Middlewares) ───────────────
import { AttendanceController } from './src/controllers/AttendanceController.js';
import { AuditLogController } from './src/controllers/AuditLogController.js';
import { AuthController } from './src/controllers/AuthController.js';
import { ClassController } from './src/controllers/ClassController.js';
import { ClosureController } from './src/controllers/ClosureController.js';
import { CommunicationController } from './src/controllers/CommunicationController.js';
import { DashboardController } from './src/controllers/DashboardController.js';
// Cập nhật 12/12/2026 (Codex): kết nối API phúc khảo theo đợt và phân công.
import { createGradeReviewRouter } from './src/controllers/GradeReviewWorkflowController.js';
import { GradeReviewWorkflowRepository } from './src/repositories/GradeReviewWorkflowRepository.js';
import { GradeBookController } from './src/controllers/GradeBookController.js';
import { LeaveRequestController } from './src/controllers/LeaveRequestController.js';
import { NotificationController } from './src/controllers/NotificationController.js';
import { ReportController } from './src/controllers/ReportController.js';
import { ScheduleController } from './src/controllers/ScheduleController.js';
import { SettingsController } from './src/controllers/SettingsController.js';
import { StudentController } from './src/controllers/StudentController.js';
import { SubjectController } from './src/controllers/SubjectController.js';
import { TeachingAssignmentController } from './src/controllers/TeachingAssignmentController.js';
import { TuitionController } from './src/controllers/TuitionController.js';
import { UserController } from './src/controllers/UserController.js';

// C?c ph?n h? l?ch thi v? r?n luy?n ???c b?n giao t? upstream.
import { ExamRepository } from './src/repositories/ExamRepository.js';
import { ConductRecordRepository } from './src/repositories/ConductRecordRepository.js';
import { ExamService } from './src/services/ExamService.js';
import { ExamController } from './src/controllers/ExamController.js';
import { ConductRecordController } from './src/controllers/ConductRecordController.js';
import { ConductRecordService } from './src/services/ConductRecordService.js';
// Cập nhật 12/12/2026 (Codex): quản trị liên kết và giới hạn phạm vi dữ liệu PH.
import { createParentScope } from './src/middleware/parentScope.js';
import { ParentManagementRepository } from './src/repositories/ParentManagementRepository.js';
import { createParentManagementRouter } from './src/controllers/ParentManagementController.js';
import { createAuthenticateToken } from './src/middleware/authMiddleware.js';
import { createResolveGvcnClass } from './src/middleware/dataAccessMiddleware.js';
import { forgotPasswordLimiter, resetPasswordLimiter } from './src/middleware/rateLimiters.js';

dotenv.config();

// ==============================================================================
// COMPOSITION ROOT: LẮP RÁP PHỤ THUỘC THEO DEPENDENCY INJECTION (OUTSIDE -> IN)
// ==============================================================================

// Bước A: Khởi tạo các Kho Dữ Liệu (Repositories) & Tiện Ích Hạ Tầng
const attendanceRepo = new AttendanceRepository();
const classRepo = new ClassRepository();
const closureRepo = new ClosureRepository();
const communicationRepo = new CommunicationRepository();
const gradeBookRepo = new GradeBookRepository();
const gradeReviewRequestRepo = new GradeReviewRequestRepository();
const leaveRequestRepo = new LeaveRequestRepository();
const notificationRepo = new NotificationRepository();
const parentStudentRepo = new ParentStudentRepository();
const tokenRepo = new PasswordResetTokenRepository();
const paymentRepo = new PaymentRepository();
const reportRepo = new ReportRepository();
const scheduleRepo = new ScheduleRepository();
const settingsRepo = new SettingsRepository();
const studentRepo = new StudentRepository();
// Cập nhật 12/12/2026 (Codex): dùng chung kho hồ sơ lớp cho dashboard GVCN và sổ điểm.
const dashboardRepo = new DashboardRepository({ studentRepo });
const subjectRepo = new SubjectRepository();
const teachingAssignmentRepo = new TeachingAssignmentRepository();
const tuitionRepo = new TuitionRepository();
const userRepo = new UserRepository();

const unitOfWorkFactory = () => new UnitOfWork();
const emailGateway = new EmailService({ mailSender: sendViaNodemailer });

// Bước B: Khởi tạo các Dịch Vụ Nghiệp Vụ (Services / Use Cases) và tiêm phụ thuộc
const notificationService = new NotificationService({ notificationRepo });
const passwordResetService = new PasswordResetService({
  userRepo,
  tokenRepo,
  unitOfWorkFactory,
  emailGateway,
});
const authService = new AuthService({ userRepo, classRepo });
const classService = new ClassService({ classRepo, userRepo });
const subjectService = new SubjectService({ subjectRepo });
const teachingAssignmentService = new TeachingAssignmentService({ teachingAssignmentRepo, userRepo });
const studentService = new StudentService({
  studentRepo,
  parentStudentRepo,
  gradeBookRepo,
  auditLogger: AuditLogger,
});
const gradeBookService = new GradeBookService({
  gradeBookRepo,
  studentRepo,
  subjectRepo,
  classRepo,
  userRepo,
  parentStudentRepo,
  unitOfWorkFactory,
  auditLogger: AuditLogger,
  emailGateway,
  notificationService,
  gradeReviewRequestRepo,
});
const closureService = new ClosureService({ closureRepo, notificationService });
const attendanceService = new AttendanceService({ attendanceRepo });
const leaveRequestService = new LeaveRequestService({
  leaveRequestRepo,
  studentRepo,
  parentStudentRepo,
});
const tuitionService = new TuitionService({
  tuitionRepo,
  paymentRepo,
  userRepo,
  studentRepo,
  parentStudentRepo,
  unitOfWorkFactory,
  auditLogger: AuditLogger,
  emailGateway,
  qrBuilder: buildVietQrData,
});
const tuitionReminderService = new TuitionReminderService({ tuitionRepo, emailGateway });
const dashboardService = new DashboardService({ dashboardRepo });
const scheduleService = new ScheduleService({ scheduleRepo, classRepo, subjectRepo, teachingAssignmentService, studentRepo, parentStudentRepo });
const reportService = new ReportService({ reportRepo, closureRepo, notificationService });
const userService = new UserService({ userRepo, classRepo });
const settingsService = new SettingsService({ settingsRepo });
const communicationService = new CommunicationService({
  communicationRepo,
  studentRepo,
  classRepo,
  parentStudentRepo,
  userRepo,
});
const auditLogService = new AuditLogService({ auditLogger: AuditLogger });
const aiAssistantService = new AiAssistantService();

// Bước C: Khởi tạo các Middleware & Bộ Điều Khiển HTTP (Controllers)
const authenticateToken = createAuthenticateToken({ userRepo,
  parentScope: createParentScope({ parentStudentRepo, paymentRepo, tuitionRepo }),
});
const resolveGvcnClass = createResolveGvcnClass({ classRepo });

// D?ng chung repository d?ng instance cho c?c route ???c gh?p t? upstream.
const examService = new ExamService({ examRepo: ExamRepository });
const conductRecordService = new ConductRecordService({ conductRecordRepo: ConductRecordRepository, studentRepo });
const examController = new ExamController({ studentService, examService });
const conductRecordController = new ConductRecordController({ studentService, conductRecordService });
const authController = new AuthController({ authService, passwordResetService });
const parentManagement = new ParentManagementRepository();
const studentController = new StudentController({ studentService, studentRepo, parentManagement });
const closureController = new ClosureController({ closureService });
const gradeBookController = new GradeBookController({ gradeBookService, teachingAssignmentService });
const attendanceController = new AttendanceController({ attendanceService, studentRepo, teachingAssignmentService });
const leaveRequestController = new LeaveRequestController({ leaveRequestService });
const tuitionController = new TuitionController({ tuitionService });
const classController = new ClassController({ classService });
const subjectController = new SubjectController({ subjectService });
const teachingAssignmentController = new TeachingAssignmentController({ teachingAssignmentService });
const dashboardController = new DashboardController({ dashboardService, leaveRequestService });
const scheduleController = new ScheduleController({ scheduleService });
const reportController = new ReportController({ reportService });
const notificationController = new NotificationController({ notificationService });
const userController = new UserController({ userService });
const settingsController = new SettingsController({ settingsService });
const auditLogController = new AuditLogController({ auditLogService });
const communicationController = new CommunicationController({ communicationService });

/**
 * Middleware phân quyền động RBAC (Role-Based Access Control)
 * Hỗ trợ 5 nhóm vai trò người dùng: BGH, GVCN, GV, HS, PH
 * @param {...string} allowedRoles - Danh sách các vai trò được phép truy cập
 * @returns {import('express').RequestHandler} Express Middleware kiểm soát quyền truy cập
 */
export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        success: false,
        message: 'Lỗi truy cập: Chưa đăng nhập hệ thống.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Lỗi phân quyền: Vai trò ${req.user.role} không có quyền thực hiện chức năng này (403 Forbidden).`,
      });
    }

    return next();
  };
}

// Middleware kiểm tra quyền Ban Giám Hiệu cho các điểm cuối quản trị hệ thống
const requireBGH = (req, res, next) => {
  if (req.user?.role !== 'BGH') {
    return res.status(403).json({ success: false, message: 'Chỉ Ban Giám Hiệu mới có quyền thực hiện thao tác này.' });
  }
  return next();
};

const app = express();
const PORT = process.env.PORT || 8081;

// Thiết lập HTTP Security Headers theo chuẩn OWASP Top 10 (A05: Security Misconfiguration)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.removeHeader('X-Powered-By');
  next();
});

// Cấu hình CORS cho các cổng phát triển local và môi trường Production Vercel
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:4173',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:8080',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:4173',
  'https://htqllh-frontend.vercel.app',
];

if (process.env.FRONTEND_URL) {
  allowedOrigins.push(process.env.FRONTEND_URL);
}

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.includes(origin) ||
      origin.startsWith('http://localhost:') ||
      origin.startsWith('http://127.0.0.1:') ||
      origin.endsWith('.vercel.app')
    ) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} không nằm trong danh sách CORS cho phép`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Student-Code'],
}));

// Chỉ nâng giới hạn JSON cho ảnh minh chứng của đơn nghỉ; Base64 dài hơn ảnh gốc.
app.use('/api/leave-requests', express.json({ limit: '1400kb' }));
app.use(express.json({
  verify: (req, res, buf) => {
    // Lưu rawBody phục vụ xác thực chữ ký số HMAC-SHA256 trên webhook thanh toán
    if (req.originalUrl && req.originalUrl.startsWith('/api/tuition/webhook')) {
      req.rawBody = buf;
    }
  },
}));

app.use((req, res, next) => {
  console.log(`[HTTP API] ${req.method} ${req.url}`);
  next();
});

// Bộ giới hạn tần suất toàn cục (Global API Rate Limiter) bảo vệ toàn bộ tuyến đường khỏi tấn công DoS / Brute-force
// Đáp ứng tiêu chuẩn bảo mật tĩnh GitHub CodeQL (js/missing-rate-limiting) đồng thời đảm bảo đủ ngưỡng cho Polling VietQR 3s và bộ kiểm thử E2E
const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // Cửa sổ thời gian 15 phút
  max: 1500, // Tối đa 1500 yêu cầu / IP / 15 phút (~100 req/phút)
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Hệ thống nhận quá nhiều yêu cầu từ địa chỉ IP này. Vui lòng thử lại sau ít phút.',
    code: 'RATE_LIMITED',
  },
});

// Cập nhật 10/12/2026 (Codex): dùng ngưỡng đăng nhập của upstream/main và giữ mã lỗi API hiện có.
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 30, // Tối đa 30 lần thử đăng nhập mỗi IP trong một cửa sổ
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Quá nhiều lần thử đăng nhập. Vui lòng thử lại sau 15 phút.',
    code: 'LOGIN_RATE_LIMITED',
  },
});

// Áp dụng Rate Limiting toàn cục trước toàn bộ các tuyến đường xác thực và truy xuất dữ liệu
app.use(apiRateLimiter);

// ==============================================================================
// ĐĂNG KÝ TUYẾN ĐƯỜNG RESTFUL API (DÙNG ARROW WRAPPER BẢO TOÀN `this` BINDING)
// ==============================================================================

app.get('/api/health', (req, res) => {
  res.json({
    status: 'UP',
    service: 'HTQLLH Node.js Express Backend',
    timestamp: new Date().toISOString(),
  });
});

// 1. Auth Routes
app.post('/api/auth/logout', authenticateToken, async (req, res, next) => {
  try {
    await userRepo.revokeSessions(req.user.id, req.user.tv ?? 0);
    return res.sendStatus(204);
  } catch (error) { return next(error); }
});
app.post('/api/auth/login', loginRateLimiter, (req, res) => authController.login(req, res));
app.post('/api/auth/forgot-password', forgotPasswordLimiter, (req, res) => authController.forgotPassword(req, res));
app.post('/api/auth/reset-password', resetPasswordLimiter, (req, res) => authController.resetPassword(req, res));
app.get('/api/auth/me', authenticateToken, (req, res) => authController.me(req, res));
app.put('/api/auth/profile', authenticateToken, (req, res) => authController.updateProfile(req, res));

// KAN-166: đổi mật khẩu khi đã đăng nhập (xác thực mật khẩu cũ, tăng token_version)
app.post('/api/auth/change-password', authenticateToken, (req, res) => authController.changePassword(req, res));

// ─── KAN-166 / PBI-49: Lịch thi thật (thay mảng EXAMS hardcode ở StudentExamsPage) ───
// Thứ tự: route cụ thể (:id) đặt sau route gốc để Express không nhầm tham số.
app.get('/api/exams', authenticateToken, (req, res) => examController.getExams(req, res));
app.get('/api/exams/:id', authenticateToken, (req, res) => examController.getExamById(req, res));
app.post('/api/exams', authenticateToken, authorizeRoles('BGH', 'GVCN', 'GV'), (req, res) => examController.createExam(req, res));
app.put('/api/exams/:id', authenticateToken, authorizeRoles('BGH', 'GVCN', 'GV'), (req, res) => examController.updateExam(req, res));
app.delete('/api/exams/:id', authenticateToken, authorizeRoles('BGH'), (req, res) => examController.deleteExam(req, res));

// ─── KAN-177 / PBI-60: Nhật ký khen thưởng / vi phạm (căn cứ hạnh kiểm TT22) ───
// resolveGvcnClass để controller biết lớp chủ nhiệm mà giới hạn phạm vi (BOLA safe).
// Route /student/:studentCode PHẢI đứng trước /:id tương ứng về mặt đọc hiểu.
app.get('/api/conduct-records', authenticateToken, resolveGvcnClass, (req, res) => conductRecordController.getRecords(req, res));
app.get('/api/conduct-records/student/:studentCode', authenticateToken, resolveGvcnClass, (req, res) => conductRecordController.getStudentRecords(req, res));
app.post('/api/conduct-records', authenticateToken, resolveGvcnClass, authorizeRoles('BGH', 'GVCN', 'GV'), (req, res) => conductRecordController.createRecord(req, res));
app.delete('/api/conduct-records/:id', authenticateToken, resolveGvcnClass, authorizeRoles('BGH', 'GVCN', 'GV'), (req, res) => conductRecordController.deleteRecord(req, res));

// Bộ giới hạn tần suất (Rate limiter) cho các thao tác ghi dữ liệu nhạy cảm
const sensitiveWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 100, // giới hạn tối đa 100 request mỗi IP trong 15 phút
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api', createParentManagementRouter({
  management: parentManagement, parentStudentRepo, authenticateToken, resolveGvcnClass,
}));

// 2. Students Routes
/**
 * Giới hạn truy vấn của GVBM theo phân công cố định hoặc lịch của tuần hiện tại.
 * @param {import('express').Request} req - Yêu cầu đã xác thực.
 * @param {import('express').Response} res - Phản hồi HTTP.
 * @param {import('express').NextFunction} next - Chuyển quyền điều khiển hoặc lỗi truy vấn.
 * @returns {Promise<void>} Luồng tiếp tục sau khi xác định phạm vi lớp.
 */
async function resolveTeachingClasses(req, res, next) {
  if (req.user.role !== 'GV') return next();
  try {
    const { rows } = await query(`SELECT class_id FROM schedule_templates WHERE teacher_user_id=$1
      UNION SELECT class_id FROM schedules WHERE teacher_user_id=$1
      AND week_start=to_char(date_trunc('week',now() AT TIME ZONE 'Asia/Ho_Chi_Minh'),'YYYY-MM-DD')`, [req.user.id]);
    req.teachingClasses = rows.map(row => row.class_id);
    return next();
  } catch (error) { return next(error); }
}
const staffRead = authorizeRoles('BGH','GVCN','GV');
const homeroomWrite = authorizeRoles('BGH','GVCN');
app.get('/api/students', authenticateToken, staffRead, resolveTeachingClasses, resolveGvcnClass, (req, res) => studentController.getStudentsPaginated(req, res));
app.get('/api/students/trash', authenticateToken, requireBGH, (req, res) => studentController.getDeletedStudents(req, res));
app.post('/api/students/promote', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => studentController.promoteStudents(req, res));
app.post('/api/students/:id/restore', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => studentController.restoreStudent(req, res));
app.get('/api/students/:id', authenticateToken, staffRead, resolveTeachingClasses, resolveGvcnClass, (req, res) => studentController.getStudentById(req, res));
app.post('/api/students/import', authenticateToken, requireBGH, (req, res) => studentController.importStudents(req, res));
app.post('/api/students', authenticateToken, homeroomWrite, resolveGvcnClass, (req, res) => studentController.createStudent(req, res));
app.put('/api/students/:id', authenticateToken, homeroomWrite, resolveGvcnClass, (req, res) => studentController.updateStudent(req, res));
app.put('/api/students/:id/conduct', authenticateToken, homeroomWrite, resolveGvcnClass, (req, res) => studentController.updateConduct(req, res));
app.post('/api/students/:id/calculate-gpa', authenticateToken, staffRead, resolveTeachingClasses, resolveGvcnClass, (req, res) => studentController.calculateGPA(req, res));
app.delete('/api/students/:id', authenticateToken, requireBGH, (req, res) => studentController.deleteStudent(req, res));

// 3. GradeBook Closure & Review Request Routes (đặt trước /api/gradebook tổng quát)
app.get('/api/gradebook/closure', authenticateToken, (req, res) => closureController.getStatus(req, res));
app.post('/api/gradebook/closure/submit', authenticateToken, (req, res) => closureController.submitClosure(req, res));
app.post('/api/gradebook/closure/request-unlock', authenticateToken, (req, res) => closureController.requestUnlock(req, res));

app.use('/api/gradebook/reviews', createGradeReviewRouter({
  authenticateToken, gradeBookService, repository: new GradeReviewWorkflowRepository(),
}));
// Tương thích đường dẫn phúc khảo trong backlog, giữ cùng quyền xử lý.
app.use('/api/gradebook/review-requests', createGradeReviewRouter({
  authenticateToken, gradeBookService, repository: new GradeReviewWorkflowRepository(), requestsOnly: true,
}));

// 4. GradeBook Routes
app.get('/api/gradebook', authenticateToken, resolveGvcnClass, (req, res) => gradeBookController.getGradeBookPaginated(req, res));
app.get('/api/gradebook/page-data', authenticateToken, authorizeRoles('BGH', 'GVCN', 'GV'), resolveGvcnClass, (req, res) => gradeBookController.getPageData(req, res));
app.get('/api/gradebooks/annual-summary', authenticateToken, (req, res) => gradeBookController.getAnnualSummary(req, res));
app.post('/api/gradebook/save', authenticateToken, authorizeRoles('BGH', 'GVCN', 'GV'), resolveGvcnClass, (req, res) => gradeBookController.saveGrades(req, res));
app.post('/api/gradebook/save-spreadsheet', authenticateToken, authorizeRoles('BGH', 'GVCN', 'GV'), resolveGvcnClass, (req, res) => gradeBookController.saveSpreadsheet(req, res));
// Hai API cũ thao tác trên cả lớp/môn qua mọi kỳ; GVBM dùng quy trình gửi yêu cầu mở khóa.
app.post('/api/gradebook/lock', authenticateToken, authorizeRoles('BGH', 'GVCN'), (req, res) => gradeBookController.lockGradeSheet(req, res));
app.post('/api/gradebook/unlock', authenticateToken, authorizeRoles('BGH', 'GVCN'), (req, res) => gradeBookController.unlockGradeSheet(req, res));
app.post('/api/gradebook/send-report-email', authenticateToken, authorizeRoles('BGH', 'GVCN'), (req, res) => gradeBookController.sendReportEmail(req, res));

// 5. Attendance Routes
/**
 * Tra hồ sơ học sinh từ mã liên kết với tài khoản đã xác thực.
 * @param {import('express').Request} req - Yêu cầu đã xác thực.
 * @param {import('express').Response} res - Phản hồi HTTP khi thiếu hồ sơ.
 * @param {import('express').NextFunction} next - Chuyển quyền điều khiển hoặc lỗi truy vấn.
 * @returns {Promise<void>} Hồ sơ được gắn vào yêu cầu trước khi tiếp tục.
 */
async function resolveOwnStudent(req, res, next) {
  if (req.user.role !== 'HS') return next();
  try {
    const { rows } = await query(`SELECT s.id, s.student_code, s.full_name, s.class_name FROM users u
      JOIN students s ON s.student_code=COALESCE(u.student_profile_code,upper(u.username))
      WHERE u.id=$1 AND s.deleted_at IS NULL`, [req.user.id]);
    if (!rows.length) return res.status(403).json({ message: 'Tài khoản chưa được liên kết với hồ sơ học sinh.' });
    req.ownStudent = rows[0];
    return next();
  } catch (error) { return next(error); }
}
app.get('/api/attendance/me', authenticateToken, authorizeRoles('HS','PH'), resolveOwnStudent, async (req,res,next) => {
  try {
    return res.json(await attendanceService.getAttendance({ studentCode: req.ownStudent?.student_code ?? req.parentStudent.studentCode }));
  } catch (error) { return next(error); }
});
app.get('/api/attendance', authenticateToken, staffRead, resolveTeachingClasses, resolveGvcnClass, (req, res) => attendanceController.getAttendance(req, res));
app.get('/api/attendance/summary', authenticateToken, homeroomWrite, resolveGvcnClass, (req, res) => attendanceController.getAttendanceSummary(req, res));
// Cảnh báo BR-06 dùng mã học sinh của phiên hoặc phạm vi lớp đã phân công.
app.get('/api/attendance/warnings', authenticateToken, authorizeRoles('BGH','GVCN','HS','PH'),
  resolveOwnStudent, resolveGvcnClass, async (req, res, next) => {
    try {
      const schoolYear = req.query.schoolYear;
      if (schoolYear != null && (typeof schoolYear !== 'string' || !/^\d{4}-\d{4}$/.test(schoolYear)))
        return res.status(400).json({ message: 'Năm học không hợp lệ.' });
      const className = req.user.role === 'GVCN' ? req.gvcnClassName : undefined;
      const studentCode = req.ownStudent?.student_code ?? req.parentStudent?.studentCode;
      return res.json(await attendanceRepo.findAnnualWarnings({ schoolYear, className, studentCode }));
    } catch (error) { return next(error); }
  });
app.post('/api/attendance/save', authenticateToken, staffRead, resolveTeachingClasses, resolveGvcnClass, (req, res) => attendanceController.saveAttendance(req, res));

// 6. Leave Requests Routes
app.get('/api/leave-requests', authenticateToken, authorizeRoles('BGH','GVCN','HS','PH'), resolveOwnStudent, resolveGvcnClass, (req, res) => leaveRequestController.getLeaveRequests(req, res));
app.post('/api/leave-requests', authenticateToken, authorizeRoles('HS','PH'), resolveOwnStudent, (req, res) => leaveRequestController.submitLeaveRequest(req, res));
/**
 * Đối chiếu lớp ghi trên đơn nghỉ với lớp đã phân công cho GVCN.
 * @param {import("express").Request} req - Yêu cầu có mã đơn và phạm vi lớp từ middleware.
 * @param {import("express").Response} res - Phản hồi HTTP khi đơn ngoài phạm vi.
 * @param {import("express").NextFunction} next - Chuyển tiếp khi được phép hoặc gặp lỗi truy vấn.
 * @returns {Promise<import("express").Response|void>} Phản hồi từ chối hoặc chuyển tiếp yêu cầu.
 */
async function checkLeaveClass(req, res, next) {
  if (req.user.role !== 'GVCN') return next();
  try {
    const row = await leaveRequestRepo.findById(req.params.id);
    if (!row || !req.gvcnClassName || row.class_name !== req.gvcnClassName)
      return res.status(403).json({ message: 'Đơn nghỉ ngoài phạm vi chủ nhiệm.' });
    return next();
  } catch (error) { return next(error); }
}
app.put('/api/leave-requests/:id/approve', authenticateToken, homeroomWrite, resolveGvcnClass, checkLeaveClass, (req, res) => leaveRequestController.approveLeaveRequest(req, res));

// 7. Tuition & VietQR Payment Routes (SD-04 & PBI-43 CRUD/Import)
app.get('/api/tuition', authenticateToken, authorizeRoles('BGH', 'PH', 'HS'), (req, res) => tuitionController.getTuitions(req, res));
// Chỉ BGH được tra thông tin tối thiểu của học sinh để lập khoản thu.
app.get('/api/tuition/student/:code', authenticateToken, requireBGH, async (req, res, next) => {
  try {
    res.json({ data: await tuitionService.lookupTuitionStudent(req.params.code) });
  } catch (error) {
    if (error.statusCode === 404) return res.status(404).json({ message: error.message });
    next(error);
  }
});
app.post('/api/tuition', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => tuitionController.createTuition(req, res));
app.post('/api/tuition/import', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => tuitionController.importTuitions(req, res));
app.put('/api/tuition/:id', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => tuitionController.updateTuition(req, res));
app.delete('/api/tuition/:id', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => tuitionController.deleteTuition(req, res));
app.post('/api/tuition/:id/checkout', authenticateToken, authorizeRoles('BGH', 'PH'), (req, res) => tuitionController.checkout(req, res));
app.post('/api/tuition/payments/claim', authenticateToken, authorizeRoles('BGH', 'PH'), (req, res) => tuitionController.claimPayment(req, res));
app.get('/api/tuition/payments/pending', authenticateToken, authorizeRoles('BGH'), (req, res) => tuitionController.getPendingPayments(req, res));
app.get('/api/tuition/payments/:orderCode/status', authenticateToken, authorizeRoles('BGH', 'PH', 'HS'), (req, res) => tuitionController.getPaymentStatus(req, res));
app.post('/api/tuition/payments/:id/approve', authenticateToken, authorizeRoles('BGH'), (req, res) => tuitionController.approvePayment(req, res));
app.post('/api/tuition/payments/:id/reject', authenticateToken, authorizeRoles('BGH'), (req, res) => tuitionController.rejectPayment(req, res));
app.post('/api/tuition/payments/simulate-success', authenticateToken, requireBGH, (req, res) => tuitionController.simulateSuccess(req, res));
app.get('/api/tuition/receipt/:paymentId', authenticateToken, authorizeRoles('BGH', 'PH', 'HS'), (req, res) => tuitionController.getReceipt(req, res));
app.post('/api/tuition/webhook', (req, res) => tuitionController.handleWebhook(req, res));
app.get('/api/tuition/sandbox-scan', authenticateToken, requireBGH, (req, res) => tuitionController.handleSandboxScan(req, res));

// 8. Classes & Subjects Routes
// Bộ lọc điểm danh bộ môn chỉ hiển thị lớp đã phân công.
app.get('/api/classes/teaching', authenticateToken, authorizeRoles('GV'), resolveTeachingClasses, (req, res) =>
  res.json(req.teachingClasses.map(class_name => ({ class_name }))));
app.get('/api/classes', (req, res) => classController.getClasses(req, res));
app.post('/api/classes', authenticateToken, requireBGH, (req, res) => classController.createClass(req, res));
app.put('/api/classes/:id', authenticateToken, requireBGH, (req, res) => classController.updateClass(req, res));
app.delete('/api/classes/:id', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => classController.deleteClass(req, res));
app.put('/api/classes/:className/homeroom', authenticateToken, requireBGH, (req, res) => classController.assignHomeroom(req, res));
app.delete('/api/classes/:className/homeroom', authenticateToken, requireBGH, (req, res) => classController.removeHomeroom(req, res));
app.get('/api/subjects', (req, res) => subjectController.getSubjects(req, res));
app.post('/api/subjects', authenticateToken, requireBGH, (req, res) => subjectController.createSubject(req, res));
app.put('/api/subjects/:id', authenticateToken, requireBGH, (req, res) => subjectController.updateSubject(req, res));
app.delete('/api/subjects/:id', authenticateToken, requireBGH, (req, res) => subjectController.deleteSubject(req, res));

// 8b. Teaching Assignments Routes (PBI-95: liên thông Sổ điểm, Điểm danh & TKB GVBM)
app.get('/api/teaching-assignments/me', authenticateToken, authorizeRoles('BGH', 'GVCN', 'GV'), (req, res) => teachingAssignmentController.getMyScope(req, res));
app.get('/api/teaching-assignments', authenticateToken, authorizeRoles('BGH', 'GVCN', 'GV'), (req, res) => teachingAssignmentController.listAssignments(req, res));
app.post('/api/teaching-assignments', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => teachingAssignmentController.createAssignment(req, res));
app.delete('/api/teaching-assignments/:id', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => teachingAssignmentController.deleteAssignment(req, res));

// 9. Dashboard Routes
/**
 * Lấy thống kê khi vai trò, phạm vi lớp và kỳ học đã được chuẩn hóa.
 * @param {import('express').Request} req - Yêu cầu đã xác thực.
 * @param {import('express').Response} res - Phản hồi JSON.
 * @param {import('express').NextFunction} next - Chuyển lỗi truy vấn cho middleware.
 * @returns {Promise<void>} Kết quả cho biểu đồ dashboard.
 */
async function getDashboardAnalytics(req, res, next) {
  try {
    const { role, username, id: userId } = req.user;
    const { schoolYear, semester } = req.query;
    if (schoolYear != null && (typeof schoolYear !== 'string' || !/^\d{4}-\d{4}$/.test(schoolYear)) ||
        semester != null && !['HK1','HK2'].includes(semester)) return res.status(400).json({ message: 'Kỳ học không hợp lệ.' });
    const classes = role === 'BGH' ? null :
      role === 'GVCN' ? [req.gvcnClassName].filter(name => name && name !== '__NO_CLASS__') : req.teachingClasses ?? [];
    return res.json({ data: await dashboardService.getAnalytics({ role, username, userId, classes, schoolYear, semester }) });
  } catch (error) { return next(error); }
}
app.get(['/api/dashboard/analytics', '/api/dashboard/gv'], authenticateToken, staffRead,
  resolveTeachingClasses, resolveGvcnClass, getDashboardAnalytics);
// Giữ quyền đọc dashboard từ upstream và phạm vi duyệt đơn của GVCN.
app.get('/api/dashboard/bgh', authenticateToken, requireBGH, (req, res) => dashboardController.getBGHDashboard(req, res));
app.get('/api/dashboard/gvcn', authenticateToken, authorizeRoles('BGH', 'GVCN'), resolveGvcnClass, (req, res) => dashboardController.getGVCNDashboard(req, res));
app.patch('/api/dashboard/gvcn/leave-requests/:id', authenticateToken, homeroomWrite, resolveGvcnClass, checkLeaveClass, (req, res) => dashboardController.processLeaveRequest(req, res));

// 10. Schedule Routes
app.get('/api/schedules/templates', authenticateToken, resolveGvcnClass, (req, res) => scheduleController.getTemplates(req, res));
// HS lấy lớp từ hồ sơ đã xác thực, PH lấy lớp từ liên kết do middleware quyền kiểm tra.
app.get('/api/schedules', authenticateToken, resolveOwnStudent, resolveGvcnClass, (req, res) => scheduleController.getSchedulePageData(req, res));
app.post('/api/schedules', authenticateToken, requireBGH, (req, res) => scheduleController.saveSlot(req, res));
app.delete('/api/schedules', authenticateToken, requireBGH, (req, res) => scheduleController.deleteSlot(req, res));

// 11. Report Routes (BGH / GVCN / GV - chặn HS/PH truy cập báo cáo quản trị)
app.get('/api/reports/bgh', authenticateToken, staffRead, (req, res) => reportController.getReportData(req, res));
app.post('/api/reports/bgh/approve', authenticateToken, requireBGH, (req, res) => reportController.approveClass(req, res));
app.post('/api/reports/bgh/lock-all', authenticateToken, requireBGH, (req, res) => reportController.lockAll(req, res));
app.post('/api/reports/bgh/approve-unlock', authenticateToken, requireBGH, (req, res) => reportController.approveBGHUnlock(req, res));

// 12. Notification Routes
app.get('/api/notifications/unread-count', authenticateToken, (req, res) => notificationController.getUnreadCount(req, res));
app.get('/api/notifications', authenticateToken, (req, res) => notificationController.getNotifications(req, res));
app.patch('/api/notifications/read-all', authenticateToken, (req, res) => notificationController.markAllRead(req, res));
app.post('/api/notifications/broadcast', authenticateToken, requireBGH, (req, res) => notificationController.broadcast(req, res));
app.patch('/api/notifications/:id/read', authenticateToken, (req, res) => notificationController.markRead(req, res));

// 13. User Management & Settings Routes
app.get('/api/users', authenticateToken, requireBGH, (req, res) => userController.getUsers(req, res));
app.post('/api/users', authenticateToken, requireBGH, (req, res) => userController.createUser(req, res));
app.put('/api/users/:id', authenticateToken, requireBGH, (req, res) => userController.updateUser(req, res));
app.patch('/api/users/:id/deactivate', authenticateToken, requireBGH, (req, res) => userController.deactivateUser(req, res));
app.delete('/api/users/:id', authenticateToken, requireBGH, (req, res) => userController.deleteUser(req, res));
app.post('/api/users/:id/reset-password', sensitiveWriteLimiter, authenticateToken, requireBGH, (req, res) => userController.resetUserPassword(req, res));

// Dùng chung kỳ học cho các cổng và chỉ cho BGH thay đổi.
app.use('/api', createAcademicTermRouter({ authenticateToken, requireBGH }));
app.get('/api/settings/permissions', authenticateToken, (req, res) => settingsController.getPermissions(req, res));
app.put('/api/settings/permissions', authenticateToken, requireBGH, (req, res) => settingsController.savePermissions(req, res));

// 14. Audit Trail Route (đã tách ra AuditLogController & AuditLogService)
app.get('/api/audit-logs', authenticateToken, requireBGH, (req, res) => auditLogController.getAuditLogs(req, res));

// 15. Communication Routes (Sổ liên lạc)
app.get('/api/communication/contacts', authenticateToken, authorizeRoles('BGH','GVCN','PH'), (req, res) => communicationController.getContacts(req, res));
app.get('/api/communication/page-data', authenticateToken, authorizeRoles('BGH','GVCN','PH'), (req, res) => communicationController.getPageData(req, res));
app.get('/api/communication/students', authenticateToken, authorizeRoles('BGH','GVCN','PH'), (req, res) => communicationController.getStudents(req, res));
app.get('/api/communication/messages', authenticateToken, authorizeRoles('BGH','GVCN','PH'), (req, res) => communicationController.getThread(req, res));
app.post('/api/communication/notifications', authenticateToken, staffRead, (req, res) => communicationController.sendNotification(req, res));
app.post('/api/communication/messages', authenticateToken, authorizeRoles('BGH','GVCN','PH'), (req, res) => communicationController.sendMessage(req, res));

// 16. Vercel Platform Integrations (PBI-71 Cron, PBI-72 Blob, PBI-73 Gemini AI, PBI-74 Redis Cache)
// Bảo vệ Cron endpoint: dùng CRON_SECRET khi chạy trên Vercel Cron, hoặc bắt buộc JWT BGH nếu gọi thủ công
const verifyCronOrBGH = (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return next();
  }
  return authenticateToken(req, res, () => requireBGH(req, res, next));
};

app.get('/api/cron/daily-alerts', verifyCronOrBGH, async (req, res) => {
  try {
    const [attendanceRes, tuitionRes, tuitionReminders] = await Promise.all([
      attendanceService.getAttendanceSummaryForBGH({}),
      // Truy vấn toàn bộ khoản thu học phí từ TuitionService để tổng hợp số khoản chưa thanh toán
      tuitionService.getTuitions({}),
      tuitionReminderService.run(),
    ]);
    const lowAttendance = (attendanceRes?.summaries || []).filter((s) => s.tileChuyenCan < 80);
    const unpaidTuitions = (Array.isArray(tuitionRes) ? tuitionRes : []).filter((t) => t.status !== 'PAID');
    return res.json({
      success: true,
      executedAt: new Date().toISOString(),
      lowAttendanceCount: lowAttendance.length,
      unpaidTuitionCount: unpaidTuitions.length,
      tuitionReminders,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/storage/upload', sensitiveWriteLimiter, authenticateToken, async (req, res) => {
  try {
    const { filename, content, contentType } = req.body ?? {};
    if (!filename) return res.status(400).json({ success: false, message: 'Thiếu tên tệp (filename).' });
    const uploaded = await uploadToBlobStorage({ filename, content, contentType });
    return res.json({ success: true, data: uploaded });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/gradebooks/suggest-comment', sensitiveWriteLimiter, authenticateToken, staffWrite, async (req, res) => {
  try {
    const { studentName, subjectName, averageScore, gradeLetter } = req.body ?? {};
    const result = await aiAssistantService.askAssistant({
      prompt: `Gợi ý 1 câu nhận xét học bạ ngắn gọn, mang tính khích lệ theo Thông tư 22 cho học sinh ${studentName || ''} môn ${subjectName || ''}.`,
      studentContext: { gpa: averageScore, rank: gradeLetter, subject: subjectName },
    });
    return res.json({ success: true, comment: result.reply, provider: result.provider });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

app.post('/api/ai/assistant', sensitiveWriteLimiter, authenticateToken, async (req, res) => {
  try {
    const { prompt, studentContext } = req.body ?? {};
    const result = await aiAssistantService.askAssistant({ prompt, studentContext });
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

app.get('/api/cache/health', authenticateToken, async (_req, res) => {
  const key = 'htqllh:health:ping';
  await redisCache.set(key, { ok: true, ts: Date.now() }, 30);
  const cached = await redisCache.get(key);
  return res.json({ success: true, cached, provider: process.env.UPSTASH_REDIS_REST_URL ? 'upstash-redis' : 'memory-ttl' });
});

// Global 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Đường dẫn ${req.method} ${req.url} không tồn tại trên hệ thống.`,
  });
});

// Global 500 Error Handler
app.use((err, req, res, _next) => {
  console.error('[SERVER ERROR]', err);
  res.status(500).json({
    success: false,
    message: err.message || 'Lỗi xử lý nội bộ trên máy chủ',
  });
});

// ==============================================================================
// KHỞI CHẠY MÁY CHỦ VÀ KHỞI TẠO CƠ SỞ DỮ LIỆU TỰ ĐỘNG
// ==============================================================================
if (!process.env.VERCEL && !process.env.NODE_TEST_CONTEXT) {
  app.listen(PORT, async () => {
    console.log('====================================================');
    console.log('  HTQLLH Node.js Express Backend Server Running!');
    console.log(`  URL: http://localhost:${PORT}/api/health`);
    console.log('====================================================');

    try {
      await initDatabaseSchema();
      // Cho phép khởi động lại trên CSDL đang sử dụng mà chỉ chạy nâng cấp lược đồ.
      if (process.env.SEED_DEMO_DATA !== 'false') await seedDemoData();
      console.log('[SERVER] PostgreSQL connected and schema initialized successfully.');
    } catch (err) {
      console.error('[SERVER ERROR] Không thể kết nối PostgreSQL:', err.message);
      console.error('[SERVER ERROR] Kiểm tra cấu hình DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD hoặc DATABASE_URL trong .env');
      console.error('[SERVER ERROR] Server tiếp tục chạy ở chế độ In-Memory Fallback.');
    }
  });
}

export default app;

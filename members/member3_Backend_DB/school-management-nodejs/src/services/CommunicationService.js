/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/services/CommunicationService.js
 * Vai trò: Tầng Nghiệp Vụ Sổ Liên Lạc Phụ Huynh & Phân Quyền Trò Chuyện (Communication Use Cases)
 * Kiến trúc: Clean Architecture - Tầng Ứng Dụng (Application Business Rules)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Áp dụng Constructor DI, gỡ import cứng 5 Repositories)
 * Mô tả:
 *   - Quản lý danh bạ liên hệ, tin nhắn hai chiều và thông báo lớp học.
 *   - Thực thi kiểm soát truy cập RBAC đa vai trò (PH chỉ xem con mình, GVCN chỉ xem lớp chủ nhiệm, BGH xem toàn trường).
 * ==============================================================================
 */

/**
 * Ngoại lệ từ chối quyền truy cập (HTTP 403 Forbidden) trong phạm vi sổ liên lạc
 */
export class ForbiddenError extends Error {
  /**
   * Khởi tạo ngoại lệ ForbiddenError
   * @param {string} [message='Bạn không có quyền thực hiện thao tác này.']
   */
  constructor(message = 'Bạn không có quyền thực hiện thao tác này.') {
    super(message);
    this.name = 'ForbiddenError';
    this.status = 403;
  }
}

/**
 * Lớp CommunicationService - Điều phối nghiệp vụ sổ liên lạc điện tử
 */
export class CommunicationService {
  /**
   * Khởi tạo CommunicationService với các Repository được tiêm qua Constructor DI
   * @param {Object} deps - Tập các phụ thuộc nghiệp vụ
   * @param {Object} deps.communicationRepo - Kho dữ liệu tin nhắn & thông báo sổ liên lạc
   * @param {Object} deps.studentRepo - Kho dữ liệu học sinh
   * @param {Object} deps.classRepo - Kho dữ liệu lớp học
   * @param {Object} deps.parentStudentRepo - Kho dữ liệu quan hệ Phụ huynh - Học sinh
   * @param {Object} deps.userRepo - Kho dữ liệu người dùng
   */
  constructor({ communicationRepo, studentRepo, classRepo, parentStudentRepo, userRepo }) {
    this.communicationRepo = communicationRepo;
    this.studentRepo = studentRepo;
    this.classRepo = classRepo;
    this.parentStudentRepo = parentStudentRepo;
    this.userRepo = userRepo;
  }

  /**
   * Chuẩn hóa dòng dữ liệu thông báo CSDL sang DTO
   * @param {Object} row - Bản ghi thông báo
   * @returns {Object}
   */
  static notifToDto(row) {
    return {
      id:         row.id,
      title:      row.title,
      content:    row.content,
      type:       row.type,
      senderId:   row.sender_id,
      recipients: row.recipients || [],
      sentAt:     row.sent_at,
      status:     row.status,
    };
  }

  /**
   * Chuẩn hóa dòng dữ liệu tin nhắn CSDL sang DTO
   * @param {Object} row - Bản ghi tin nhắn
   * @returns {Object}
   */
  static msgToDto(row) {
    return {
      id:               row.id,
      studentId:        row.student_id,
      className:        row.class_name,
      from:             row.from_role,
      text:             row.message,
      conversationType: row.conversation_type || 'GVCN',
      senderId:         row.sender_id,
      sentAt:           row.sent_at,
    };
  }

  /**
   * Lấy danh bạ liên hệ tương ứng với vai trò của người dùng (PH / GVCN / BGH)
   * @async
   * @param {Object} user - Người dùng hiện tại ({ id, username, role })
   * @returns {Promise<Object>}
   * @throws {ForbiddenError} Khi chưa đăng nhập
   */
  async getContacts(user) {
    if (!user) throw new ForbiddenError('Yêu cầu đăng nhập.');

    if (user.role === 'PH') {
      const children = await this.parentStudentRepo.findStudentsByParentUserId(user.id);

      const allUsers = await this.userRepo.findAll();
      const bghUser = allUsers.find((u) => u.role === 'BGH');
      const studentCodes = children.map((c) => c.studentCode).filter(Boolean);
      const unreadData = await this.communicationRepo.getUnreadCountsForParent(studentCodes);

      const bghContact = {
        id:               'bgh',
        name:             bghUser?.full_name || 'Ban Giám Hiệu',
        title:            'Ban Giám Hiệu THPT HSU',
        role:             'BGH',
        conversationType: 'BGH',
        studentId:        children[0]?.studentCode || null,
        studentName:      children[0]?.studentName || null,
        className:        children[0]?.className || null,
        unreadCount:      unreadData.bgh || 0,
        hasUnread:        (unreadData.bgh || 0) > 0,
      };

      const gvcnContacts = children.map((c) => {
        const unreadCount = unreadData.gvcn[c.studentCode] || 0;
        return {
          id:               `gvcn-${c.studentCode}`,
          name:             c.gvcnName ? `${c.gvcnName}` : 'Giáo viên chủ nhiệm',
          title:            `GVCN Lớp ${c.className}`,
          role:             'GVCN',
          conversationType: 'GVCN',
          studentId:        c.studentCode,
          studentName:      c.studentName,
          className:        c.className,
          unreadCount,
          hasUnread:        unreadCount > 0,
        };
      });

      return {
        role: 'PH',
        bgh: [bghContact],
        gvcn: gvcnContacts,
        children,
      };
    }

    if (user.role === 'GVCN') {
      const homeroomClass = await this.classRepo.findByHomeroomTeacherId(user.id);
      if (!homeroomClass) {
        return { role: 'GVCN', className: null, students: [] };
      }
      const students = await this.getStudentsByClass(homeroomClass.class_name, user);
      return {
        role: 'GVCN',
        className: homeroomClass.class_name,
        students,
      };
    }

    const classes = await this.classRepo.findAll();
    return {
      role: 'BGH',
      classes: classes.map((c) => ({ id: c.class_name, name: c.class_name })),
    };
  }

  /**
   * Lấy dữ liệu khởi tạo trang sổ liên lạc (danh sách lớp và thông báo được phép xem)
   * @async
   * @param {string|null} [className=null] - Tên lớp lọc tùy chọn
   * @param {Object|null} [user=null] - Người dùng hiện tại
   * @returns {Promise<{ classes: Array, notifications: Array }>}
   */
  async getPageData(className = null, user = null) {
    if (user?.role === 'GVCN') {
      const homeroomClass = await this.classRepo.findByHomeroomTeacherId(user.id);
      const targetClass = homeroomClass?.class_name ?? null;

      const rawNotifs = await this.communicationRepo.findAllNotifications(targetClass);
      return {
        classes: targetClass ? [{ id: targetClass, name: targetClass }] : [],
        notifications: rawNotifs.map(CommunicationService.notifToDto),
      };
    }

    if (user?.role === 'PH') {
      const children = await this.parentStudentRepo.findStudentsByParentUserId(user.id);
      const childClasses = [...new Set(children.map((c) => c.className).filter(Boolean))];

      const rawNotifs = await this.communicationRepo.findAllNotifications(null);
      const filtered = rawNotifs.filter((n) => {
        if (!n.recipients || n.recipients.length === 0) return true;
        return n.recipients.some((r) => childClasses.includes(r) || r === 'all');
      });

      return {
        classes: childClasses.map((c) => ({ id: c, name: c })),
        notifications: filtered.map(CommunicationService.notifToDto),
      };
    }

    const [rawClasses, rawNotifs] = await Promise.all([
      this.classRepo.findAll(),
      this.communicationRepo.findAllNotifications(className),
    ]);

    const classes = rawClasses.map((c) => ({
      id:   c.class_name,
      name: c.class_name,
    }));

    const notifications = rawNotifs.map(CommunicationService.notifToDto);
    return { classes, notifications };
  }

  /**
   * Lấy danh sách học sinh kèm thông tin phụ huynh theo lớp học (chặn PH và chặn GVCN lớp khác)
   * @async
   * @param {string} className - Tên lớp học
   * @param {Object|null} [user=null] - Người dùng hiện tại
   * @returns {Promise<Array<Object>>}
   * @throws {ForbiddenError} Khi PH gọi hoặc GVCN xem lớp không chủ nhiệm
   */
  async getStudentsByClass(className, user = null) {
    if (user?.role === 'PH') {
      const children = await this.parentStudentRepo.findStudentsByParentUserId(user.id);
      return children.filter(s => s.className === className).map(s => ({ id: s.studentCode, name: s.studentName, className }));
    }

    if (user?.role === 'GVCN') {
      const homeroomClass = await this.classRepo.findByHomeroomTeacherId(user.id);
      if (!homeroomClass || homeroomClass.class_name !== className) {
        throw new ForbiddenError('Bạn chỉ có quyền xem danh sách phụ huynh của lớp bạn chủ nhiệm.');
      }
    }

    const channel = user?.role === 'BGH' ? 'BGH' : 'GVCN';
    const [rows, unreadMap] = await Promise.all([
      this.studentRepo.findByClassName(className),
      this.communicationRepo.getUnreadCountsByClass(className, channel),
    ]);

    return rows.map((s) => {
      const code = s.student_code || s.studentCode;
      const unreadCount = unreadMap[code] || 0;
      return {
        id:          code,
        name:        s.full_name    || s.fullName,
        className:   s.class_name   || s.className,
        parentName:  s.parent_name  || s.parentName  || '',
        parentPhone: s.parent_phone || s.parentPhone || '',
        unreadCount,
        hasUnread:   unreadCount > 0,
      };
    });
  }

  /**
   * Tạo và gửi thông báo lớp học mới (cấm vai trò Phụ huynh)
   * @async
   * @param {{ title: string, content: string, type?: string, senderId?: string, recipients: Array<string>, user?: Object }} params
   * @returns {Promise<Object>}
   */
  async sendNotification({ title, content, type, senderId, recipients, user = null }) {
    if (!['BGH','GV','GVCN'].includes(user?.role)) {
      throw new ForbiddenError('Bạn không có quyền tạo hoặc gửi thông báo.');
    }

    if (!title?.trim())      throw new Error('Thiếu tiêu đề thông báo');
    if (!content?.trim())    throw new Error('Thiếu nội dung thông báo');
    if (!recipients?.length) throw new Error('Chưa chọn lớp nhận thông báo');

    const created = await this.communicationRepo.createNotification({
      title:      title.trim(),
      content:    content.trim(),
      type:       type || 'general',
      senderId:   user?.username || senderId || null,
      recipients,
      status:     'sent',
    });
    if (!created) throw new Error('Không thể lưu thông báo');
    return CommunicationService.notifToDto(created);
  }

  /**
   * Lấy luồng tin nhắn trao đổi của một học sinh theo kênh ('GVCN' hoặc 'BGH') kèm kiểm tra RBAC
   * @async
   * @param {string} studentId - Mã học sinh (student_code)
   * @param {string} [conversationType='GVCN'] - Kênh hội thoại
   * @param {Object|null} [user=null] - Người dùng hiện tại
   * @returns {Promise<Array<Object>>}
   */
  async getThread(studentId, conversationType = 'GVCN', user = null) {
    if (!studentId) throw new Error('Thiếu tham số studentId');

    if (user?.role === 'PH') {
      const isParent = await this.parentStudentRepo.isParentOfStudent(user.id, studentId);
      if (!isParent) {
        throw new ForbiddenError('Bạn không có quyền truy cập cuộc trò chuyện của học sinh này.');
      }
    } else if (user?.role === 'GVCN') {
      if (conversationType === 'BGH') {
        throw new ForbiddenError('Giáo viên chủ nhiệm không có quyền xem kênh trao đổi riêng của Ban Giám Hiệu.');
      }

      const student = await this.studentRepo.findByStudentCode(studentId);
      const homeroomClass = await this.classRepo.findByHomeroomTeacherId(user.id);
      if (!student || !homeroomClass || student.class_name !== homeroomClass.class_name) {
        throw new ForbiddenError('Bạn chỉ có quyền xem cuộc trò chuyện của học sinh thuộc lớp bạn chủ nhiệm.');
      }
    }

    await this.communicationRepo.markAsRead(studentId, conversationType, user?.role);

    const rows = await this.communicationRepo.findMessagesByStudent(studentId, conversationType);
    return rows.map(CommunicationService.msgToDto);
  }

  /**
   * Gửi tin nhắn mới vào luồng trao đổi kèm kiểm tra quyền sở hữu con em / lớp chủ nhiệm
   * @async
   * @param {{ studentId: string, className?: string, fromRole?: string, message: string, conversationType?: string, user?: Object }} params
   * @returns {Promise<Object>}
   */
  async sendMessage({ studentId, className, fromRole, message, conversationType = 'GVCN', user = null }) {
    if (!studentId) throw new Error('Thiếu studentId');
    if (!message?.trim()) throw new Error('Tin nhắn không được để trống');

    let actualFromRole = fromRole || 'gv';
    let targetConversationType = conversationType;

    if (user?.role === 'PH') {
      const isParent = await this.parentStudentRepo.isParentOfStudent(user.id, studentId);
      if (!isParent) {
        throw new ForbiddenError('Bạn không có quyền gửi tin nhắn cho học sinh này.');
      }
      actualFromRole = 'ph';
    } else if (user?.role === 'GVCN') {
      const student = await this.studentRepo.findByStudentCode(studentId);
      const homeroomClass = await this.classRepo.findByHomeroomTeacherId(user.id);
      if (!student || !homeroomClass || student.class_name !== homeroomClass.class_name) {
        throw new ForbiddenError('Bạn chỉ có quyền gửi tin nhắn cho học sinh thuộc lớp bạn chủ nhiệm.');
      }
      actualFromRole = 'gv';
      targetConversationType = 'GVCN';
    } else if (user?.role === 'BGH') {
      actualFromRole = 'bgh';
      if (!targetConversationType) {
        targetConversationType = 'BGH';
      }
    }

    const created = await this.communicationRepo.createMessage({
      studentId,
      className:        className || null,
      fromRole:         actualFromRole,
      message:          message.trim(),
      conversationType: targetConversationType || 'GVCN',
      senderId:         user?.id || null,
    });

    if (!created) throw new Error('Không thể lưu tin nhắn');
    return CommunicationService.msgToDto(created);
  }
}

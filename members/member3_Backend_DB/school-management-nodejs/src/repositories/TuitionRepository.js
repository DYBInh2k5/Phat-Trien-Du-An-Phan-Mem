/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/repositories/TuitionRepository.js
 * Vai trò: Kho Dữ Liệu Khoản Thu Học Phí (Tuition Data Access Repository)
 * Kiến trúc: Clean Architecture - Tầng Giao Tiếp Dữ Liệu (Interface Adapters / Data Access)
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (Huỳnh Trung Tính - Backend & DBA)
 * Ngày cập nhật: 02/12/2026 (PBI-75: Chuyển sang Instance Class & ánh xạ Domain Entity Tuition)
 * Mô tả:
 *   - Quản lý truy vấn SQL tham số hóa ($1, $2) trên bảng tuitions.
 *   - Ánh xạ dữ liệu bản ghi thành thực thể miền Tuition phục vụ nghiệp vụ cốt lõi.
 *   - Tích hợp kho dữ liệu In-Memory Fallback khi mất kết nối PostgreSQL.
 * ==============================================================================
 */

import { querySafe as query } from '../config/db.js';
import { Tuition } from '../entities/Tuition.js';

// Dữ liệu học phí mẫu dự phòng (In-Memory Fallback khi CSDL chưa khởi tạo học phí)
const inMemoryTuitions = [
  {
    id: 1,
    student_code: 'HS001',
    studentCode: 'HS001',
    student_name: 'Nguyễn Thị Ánh',
    studentName: 'Nguyễn Thị Ánh',
    class_name: '10A1',
    className: '10A1',
    semester: 'HK1',
    school_year: '2024-2025',
    amount_due: 1500000,
    amountDue: 1500000,
    amount_paid: 0,
    amountPaid: 0,
    status: 'UNPAID',
    receipt_no: null
  },
  {
    id: 2,
    student_code: 'HS001',
    studentCode: 'HS001',
    student_name: 'Nguyễn Thị Ánh',
    studentName: 'Nguyễn Thị Ánh',
    class_name: '10A1',
    className: '10A1',
    semester: 'HK1',
    school_year: '2024-2025',
    amount_due: 800000,
    amountDue: 800000,
    amount_paid: 0,
    amountPaid: 0,
    status: 'UNPAID',
    receipt_no: null
  },
  {
    id: 3,
    student_code: 'HS002',
    studentCode: 'HS002',
    student_name: 'Trần Văn Bảo',
    studentName: 'Trần Văn Bảo',
    class_name: '10A1',
    className: '10A1',
    semester: 'HK1',
    school_year: '2024-2025',
    amount_due: 1500000,
    amountDue: 1500000,
    amount_paid: 0,
    amountPaid: 0,
    status: 'UNPAID',
    receipt_no: null
  }
];

/**
 * Lớp TuitionRepository - Quản lý lưu trữ và truy xuất các khoản thu học phí
 */
export class TuitionRepository {
  /**
   * Lấy toàn bộ danh sách các khoản thu học phí trong hệ thống
   * @async
   * @returns {Promise<Array<Tuition>>}
   */
  async findAll() {
    const res = await query('SELECT * FROM tuitions ORDER BY id ASC');
    if (res && res.rows && res.rows.length > 0) {
      return res.rows.map((r) => new Tuition(r));
    }
    return inMemoryTuitions.map((r) => new Tuition(r));
  }

  /**
   * Tìm khoản thu học phí theo khóa chính ID và trả về thực thể miền Tuition
   * @async
   * @param {number|string} id - ID khoản thu học phí
   * @returns {Promise<Tuition|null>}
   */
  async findById(id) {
    const res = await query('SELECT * FROM tuitions WHERE id = $1', [id]);
    if (res && res.rows && res.rows[0]) {
      return new Tuition(res.rows[0]);
    }
    const found = inMemoryTuitions.find((t) => String(t.id) === String(id));
    return found ? new Tuition(found) : null;
  }

  /**
   * Lấy danh sách khoản thu học phí theo mã học sinh
   * @async
   * @param {string} studentCode - Mã định danh học sinh (ví dụ: 'HS001')
   * @returns {Promise<Array<Tuition>>}
   */
  async findByStudentCode(studentCode) {
    const res = await query('SELECT * FROM tuitions WHERE student_code = $1 ORDER BY id ASC', [studentCode]);
    if (res && res.rows && res.rows.length > 0) {
      return res.rows.map((r) => new Tuition(r));
    }
    return inMemoryTuitions
      .filter((t) => (t.student_code || t.studentCode) === studentCode)
      .map((r) => new Tuition(r));
  }

  /**
   * Lấy danh sách khoản thu học phí theo tên lớp học
   * @async
   * @param {string} className - Tên lớp (ví dụ: '10A1')
   * @returns {Promise<Array<Tuition>>}
   */
  async findByClassName(className) {
    const res = await query('SELECT * FROM tuitions WHERE class_name = $1 ORDER BY id ASC', [className]);
    if (res && res.rows && res.rows.length > 0) {
      return res.rows.map((r) => new Tuition(r));
    }
    return inMemoryTuitions
      .filter((t) => (t.class_name || t.className) === className)
      .map((r) => new Tuition(r));
  }

  /**
   * Lưu hoặc cập nhật khoản thu học phí (hỗ trợ client của giao dịch UnitOfWork)
   * @async
   * @param {Tuition|Object} t - Thực thể hoặc dữ liệu khoản thu học phí
   * @param {Object|null} [client=null] - Kết nối giao dịch PostgreSQL từ UnitOfWork
   * @returns {Promise<Tuition>}
   */
  async save(t, client = null) {
    if (t.id) {
      const sql = `UPDATE tuitions SET amount_paid = $1, status = $2, receipt_no = $3 WHERE id = $4 RETURNING *`;
      const params = [t.amountPaid, t.status, t.receiptNo, t.id];
      if (client) {
        const res = await client.query(sql, params);
        if (res && res.rows && res.rows[0]) return new Tuition(res.rows[0]);
      } else {
        const res = await query(sql, params);
        if (res && res.rows && res.rows[0]) return new Tuition(res.rows[0]);
      }

      // Cập nhật In-Memory Fallback khi DB offline
      const found = inMemoryTuitions.find((item) => String(item.id) === String(t.id));
      if (found) {
        found.amount_paid = t.amountPaid;
        found.amountPaid = t.amountPaid;
        found.status = t.status;
        found.receipt_no = t.receiptNo;
        found.receiptNo = t.receiptNo;
        return new Tuition(found);
      }
      return t instanceof Tuition ? t : new Tuition(t);
    } else {
      const sql = `INSERT INTO tuitions (student_code, student_name, class_name, semester, school_year, item_name, amount_due, amount_paid, status, receipt_no)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`;
      const params = [
        t.studentCode,
        t.studentName,
        t.className,
        t.semester,
        t.schoolYear,
        t.itemName || t.item_name || null,
        t.amountDue,
        t.amountPaid || 0,
        t.status || 'UNPAID',
        t.receiptNo
      ];
      if (client) {
        const res = await client.query(sql, params);
        if (res && res.rows && res.rows[0]) return new Tuition(res.rows[0]);
      } else {
        const res = await query(sql, params);
        if (res && res.rows && res.rows[0]) return new Tuition(res.rows[0]);
      }

      const newId = inMemoryTuitions.length + 1;
      const newRec = { id: newId, ...t };
      inMemoryTuitions.push(newRec);
      return new Tuition(newRec);
    }
  }
}

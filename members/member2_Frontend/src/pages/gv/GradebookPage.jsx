/** GradebookPage.jsx — Cập nhật sổ điểm học kỳ, nhóm HTQLLH / Codex, 10/12/2026. */
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/src/pages/gv/GradebookPage.jsx
 * Vị trí kiến trúc: tầng Presentation (React Layout) — page nghiệp vụ cấp GV/BGH,
 *   toàn bộ dữ liệu đi qua lớp API `src/api/stubs.js`, không tự gọi fetch trực tiếp.
 *
 * GradebookPage — Sổ điểm dạng spreadsheet cho GV (nhập điểm) và BGH (xem read-only)
 *
 * Columns: Miệng (hệ số 1), KT 15' (hệ số 1), KT 1 tiết (hệ số 2), HK (hệ số 3), Điểm TB
 * Grade color-coding: < 5.0 → đỏ, >= 8.0 → xanh, trung bình → neutral
 * Inline cell editing cho GV; toàn bộ read-only cho BGH.
 *
 * Dữ liệu: GET /api/gradebook/page-data — không dùng mockData.
 * Requirements: sổ điểm GV / BGH
 *
 * ------------------------------------------------------------------------------
 * CẬP NHẬT KAN-159 / PBI-42 (29/11/2026):
 *   1. Nút "Tải file mẫu Excel": sinh và tải `Mau_Import_BangDiem.xlsx` ngay phía
 *      client bằng thư viện `xlsx` (sheet dữ liệu "BangDiem" gồm 8 cột theo hợp đồng
 *      cố định + 2 dòng minh hoạ, kèm sheet "HuongDan" hướng dẫn tiếng Việt).
 *   2. Nút "Import Excel" + <input type="file" accept=".xlsx,.xls"> ẩn: đọc file, lấy
 *      sheet đầu tiên, validate từng dòng trước khi đổ vào lưới (mã HS bắt buộc và
 *      phải khớp danh sách học sinh của lớp, mỗi đầu điểm là số trong biên 0.0–10.0,
 *      chấp nhận dấu phẩy thập phân kiểu Việt Nam "7,5", ô trống = chưa có điểm).
 *      File chỉ được đổ vào lưới khi hợp lệ 100%; nếu sai thì hiển thị báo cáo lỗi
 *      theo dòng/cột/lý do trong modal tiếng Việt.
 *   3. Sau khi import: cập nhật state `gradeMap` hiện có, tô sáng các ô vừa thay đổi
 *      và yêu cầu người dùng bấm nút "Lưu điểm" như bình thường — KHÔNG tự gọi API lưu.
 *   4. Giữ nguyên toàn bộ chức năng cũ: lọc lớp/môn/học kỳ, sửa điểm inline, xuất
 *      Excel/PDF, chốt sổ, xin mở khóa/phúc khảo.
 *
 * Tác giả: Nguyễn Minh Quốc Bảo
 * Ngày cập nhật: 29/11/2026
 * Jira: KAN-159 (PBI-42)
 * ==============================================================================
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSemester } from '../../context/SemesterContext.jsx';
// Cập nhật 12/12/2026 (Codex): quy trình phân công và công bố phúc khảo.
import GradeReviewWorkflow from '../../components/GradeReviewWorkflow.jsx';
import Modal from '../../components/shared/Modal.jsx';
import {
  fetchGradebookPageData,
  saveGradebookSpreadsheet,
  fetchClosureStatus,
  fetchMyTeachingAssignments,
  submitClosure,
  requestUnlock,
  sendGradebookReportEmail,
  recalculateStudentGPA,
  fetchAnnualGradebookSummary,
  fetchGradeReviewRequests,
  suggestGradebookComment,
} from '../../api/stubs.js';
import { exportToExcel, exportToPDF } from '../../utils/exportEngine.js';
import { ROLES } from '../../constants/roles.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function gradeColorClass(value) {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  if (isNaN(n)) return '';
  if (n < 5) return 'bg-[#fef2f2] text-[#dc2626] font-bold';
  if (n >= 8) return 'bg-[#f0fdf4] text-[#16a34a]';
  return 'bg-[#f8fafc] text-[#334155]';
}

function fmtScore(value) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return isNaN(n) ? '—' : n % 1 === 0 ? n.toFixed(1) : String(n);
}

/**
 * Kiểm tra môn học có đánh giá bằng nhận xét (Đ/CĐ) theo Thông tư 22 (KAN-150 / PBI-33)
 * @param {Object} sub - Thông tin môn học
 * @returns {boolean} true nếu evaluationMode === 'COMMENT'
 */
function isCommentSubject(sub) {
  if (!sub) return false;
  if (String(sub.evaluationMode || sub.evaluation_mode || '').toUpperCase() === 'COMMENT') {
    return true;
  }
  const norm = String(sub.id || sub.name || '').trim().toLowerCase();
  return ['gdtc', 'nghethuat', 'giáo dục thể chất', 'nghệ thuật', 'hoạt động trải nghiệm'].includes(norm);
}

function computeAverage(entry) {
  if (!entry) return null;
  const { oral = [], test15min = [], test45min = [], semester } = entry;
  let sum = 0, weight = 0;
  for (const v of oral)      { if (v != null && v !== '') { sum += Number(v) * 1; weight += 1; } }
  for (const v of test15min) { if (v != null && v !== '') { sum += Number(v) * 1; weight += 1; } }
  for (const v of test45min) { if (v != null && v !== '') { sum += Number(v) * 2; weight += 2; } }
  if (semester != null && semester !== '') { sum += Number(semester) * 3; weight += 3; }
  if (weight === 0) return null;
  return Math.round((sum / weight) * 10) / 10;
}

// ─── DB row → gradeMap entry ─────────────────────────────────────────────────

/**
 * Converts a flat DB gradeRow into the internal gradeMap entry shape.
 *
 * DB columns → frontend arrays:
 *   oral[0]      ← scoreOral    (Miệng lần 1)
 *   oral[1]      ← scoreOral2   (Miệng lần 2)
 *   test15min[0] ← score15m     (KT 15' lần 1)
 *   test15min[1] ← score15m2    (KT 15' lần 2)
 *   test45min[0] ← score1Hour   (KT 1 tiết lần 1)
 *   test45min[1] ← scoreMidTerm (KT 1 tiết lần 2 / Giữa HK)
 *   semester     ← scoreFinalTerm (Cuối HK hệ số 3)
 */
function dbRowToEntry(row) {
  return {
    status:      row.status,
    oral:        [row.scoreOral  ?? null, row.scoreOral2 ?? null],
    test15min:   [row.score15m   ?? null, row.score15m2  ?? null],
    test45min:   [row.score1Hour ?? null, row.scoreMidTerm ?? null],
    semester:    row.scoreFinalTerm ?? null,
    average:        row.averageScore   ?? null,
    gradeLetter:    row.gradeLetter    ?? row.grade_letter ?? '',
    teacherComment: row.teacherComment ?? row.teacher_comment ?? '',
    _id:            row.id ?? null,
  };
}

/**
 * Build gradeMap from API gradeRows:
 * { [studentCode]: { [subjectName]: entry } }
 */
function buildGradeMapFromRows(gradeRows) {
  const map = {};
  for (const row of gradeRows) {
    const sid   = row.studentCode;
    const subId = row.subjectId; // subjectName used as key
    if (!map[sid]) map[sid] = {};
    map[sid][subId] = dbRowToEntry(row);
  }
  return map;
}

/** Deep-copy gradeMap */
function deepCopyMap(map) {
  const next = {};
  for (const [sid, subjMap] of Object.entries(map)) {
    next[sid] = {};
    for (const [subj, entry] of Object.entries(subjMap)) {
      next[sid][subj] = {
        status:    entry.status,
        oral:      [...(entry.oral      ?? [])],
        test15min: [...(entry.test15min ?? [])],
        test45min: [...(entry.test45min ?? [])],
        semester:    entry.semester,
        average:     entry.average,
        gradeLetter: entry.gradeLetter ?? '',
        _id:         entry._id ?? null,
      };
    }
  }
  return next;
}

function getCellValueFromEntry(entry, groupKey, idx) {
  if (!entry) return '';
  if (groupKey === 'semester') return entry.semester ?? '';
  const arr = entry[groupKey];
  if (!Array.isArray(arr)) return '';
  const v = arr[idx];
  return v !== undefined && v !== null ? v : '';
}

// ─── Column definitions ───────────────────────────────────────────────────────

const COL_GROUPS = [
  { key: 'oral',      label: 'Miệng',     subLabel: 'Hệ số 1', color: 'bg-[#eff6ff]', textColor: 'text-[#1d4ed8]' },
  { key: 'test15min', label: "KT 15'",    subLabel: 'Hệ số 1', color: 'bg-[#fef9c3]', textColor: 'text-[#854d0e]' },
  { key: 'test45min', label: 'KT 1 tiết', subLabel: 'Hệ số 2', color: 'bg-[#fff7ed]', textColor: 'text-[#c2410c]' },
  { key: 'semester',  label: 'Cuối HK',   subLabel: 'Hệ số 3', color: 'bg-[#f5f3ff]', textColor: 'text-[#7c3aed]' },
];

const MAX_COLS = { oral: 2, test15min: 2, test45min: 2, semester: 1 };

// ─── KAN-159 / PBI-42: Tải file mẫu & Import bảng điểm từ Excel ───────────────
// Toàn bộ logic đọc/ghi Excel của trang Sổ điểm nằm trong khối này để KHÔNG phải
// sửa `src/utils/exportEngine.js` (file do thành viên khác sở hữu).

/** Tên file Excel mẫu được sinh & tải xuống phía client. */
const IMPORT_TEMPLATE_FILENAME = 'Mau_Import_BangDiem.xlsx';
/** Tên sheet dữ liệu điểm trong file mẫu (đặt ĐẦU TIÊN để "lấy sheet đầu tiên" luôn đúng). */
const IMPORT_DATA_SHEET_NAME = 'BangDiem';
/** Tên sheet hướng dẫn tiếng Việt trong file mẫu. */
const IMPORT_GUIDE_SHEET_NAME = 'HuongDan';
/** Biên điểm hợp lệ theo thang điểm 10 (Thông tư 22). */
const IMPORT_MIN_SCORE = 0;
const IMPORT_MAX_SCORE = 10;
/** Độ dài tối đa của mã học sinh khi import (theo hợp đồng PBI-42). */
const IMPORT_STUDENT_CODE_MAX_LEN = 30;

/**
 * Hợp đồng cột CỐ ĐỊNH của file Excel import (đúng thứ tự, không đổi tên cột).
 * Người dùng không được thêm/bớt/đổi thứ tự 8 cột này.
 */
const IMPORT_TEMPLATE_COLUMNS = [
  'STT',
  'Mã Học Sinh',
  'Họ và Tên',
  'Điểm Miệng',
  'Điểm 15 Phút',
  'Điểm 1 Tiết',
  'Điểm Giữa Kỳ',
  'Điểm Cuối Kỳ',
];

/** Độ rộng cột (tính theo số ký tự) cho sheet dữ liệu của file mẫu. */
const IMPORT_TEMPLATE_COL_WIDTHS = [6, 16, 26, 13, 15, 13, 14, 14];

/** 2 dòng minh hoạ mặc định (dùng khi chưa tải được danh sách học sinh của lớp). */
const IMPORT_TEMPLATE_SAMPLE_ROWS = [
  [1, 'HS001', 'Nguyễn Văn An', 8.5, 7.5, 8.0, 7.0, 8.5],
  [2, 'HS002', 'Trần Thị Bích', 9.0, '', 7.5, 8.5, 9.0],
];

/** Nội dung sheet "HuongDan" — 6 dòng hướng dẫn tiếng Việt cho giáo viên. */
const IMPORT_TEMPLATE_GUIDE_LINES = [
  'HƯỚNG DẪN IMPORT BẢNG ĐIỂM TỪ EXCEL (KAN-159 / PBI-42)',
  '',
  '1. Không đổi tên cột và không đổi thứ tự 8 cột: STT, Mã Học Sinh, Họ và Tên, Điểm Miệng, Điểm 15 Phút, Điểm 1 Tiết, Điểm Giữa Kỳ, Điểm Cuối Kỳ.',
  '2. Mã Học Sinh là bắt buộc, tối đa 30 ký tự và phải khớp đúng mã học sinh đang có trong lớp trên hệ thống.',
  '3. Mỗi đầu điểm phải là số trong khoảng 0.0 – 10.0; chấp nhận dấu phẩy thập phân kiểu Việt Nam (ví dụ 7,5 = 7.5) và hệ thống tự làm tròn 1 chữ số thập phân.',
  '4. Ô điểm để trống nghĩa là "chưa có điểm" (KHÔNG phải điểm 0); dòng không có đầu điểm nào sẽ bị báo lỗi.',
  '5. Xoá 2 dòng minh hoạ ở sheet "BangDiem" trước khi nhập dữ liệu thật; mỗi file chỉ nhập cho đúng 1 môn đang chọn trên trang Sổ điểm.',
  '6. Sau khi import, các ô vừa thay đổi được tô viền vàng — bấm nút "Lưu điểm" để ghi vào hệ thống.',
];

/**
 * Ánh xạ cột Excel → field điểm nội bộ của lưới.
 * `field` dùng đúng định dạng cột của lưới: 'oral.0', 'test15min.0', 'test45min.1', 'semester'...
 * `aliases` là các biến thể tên cột (đã chuẩn hoá bỏ dấu/space/hoa-thường) để so khớp mềm.
 */
const IMPORT_COLUMN_DEFS = [
  { field: 'stt', label: 'STT', aliases: ['stt', 'sothutu', 'sott', 'tt', 'no'] },
  { field: 'studentCode', label: 'Mã Học Sinh', aliases: ['mahocsinh', 'mahs', 'masohocsinh', 'mahoc', 'studentcode', 'ma'] },
  { field: 'studentName', label: 'Họ và Tên', aliases: ['hovaten', 'hoten', 'hocsinh', 'tenhocsinh', 'fullname', 'name'] },
  { field: 'oral.0', label: 'Điểm Miệng', aliases: ['diemmieng', 'mieng', 'diemmieng1', 'diemmienglan1', 'scoreoral'], isScore: true },
  { field: 'test15min.0', label: 'Điểm 15 Phút', aliases: ['diem15phut', 'kt15phut', 'kt15p', 'diemkt15phut', 'diem15m', 'score15m'], isScore: true },
  { field: 'test45min.0', label: 'Điểm 1 Tiết', aliases: ['diem1tiet', 'kt1tiet', '1tiet', 'diem45phut', 'diemkt1tiet', 'score1hour'], isScore: true },
  { field: 'test45min.1', label: 'Điểm Giữa Kỳ', aliases: ['diemgiuaky', 'giuaky', 'diemgiuahocky', 'diemgiuahk', 'scoremidterm'], isScore: true },
  { field: 'semester', label: 'Điểm Cuối Kỳ', aliases: ['diemcuoiky', 'cuoiky', 'diemcuoihocky', 'diemcuoihk', 'semester', 'scorefinalterm'], isScore: true },
];

/** Danh sách các cột điểm (bỏ STT / mã HS / họ tên). */
const IMPORT_SCORE_COLUMN_DEFS = IMPORT_COLUMN_DEFS.filter((def) => def.isScore === true);

/**
 * Chuẩn hoá tên cột Excel để so khớp mềm: bỏ dấu tiếng Việt, bỏ khoảng trắng,
 * ký tự đặc biệt, BOM; không phân biệt hoa/thường.
 * Ví dụ: "Mã Học Sinh" → "mahocsinh"; "Điểm 15 Phút" → "diem15phut".
 *
 * @param {*} raw - Giá trị ô tiêu đề bất kỳ
 * @returns {string} Khoá chuẩn hoá (chuỗi rỗng nếu ô trống)
 */
function normalizeImportHeader(raw) {
  return String(raw ?? '')
    .normalize('NFD')                        // tách ký tự gốc + dấu tổ hợp
    .replace(/[\u0300-\u036f]/g, '')         // bỏ toàn bộ dấu tổ hợp (sắc, huyền, hỏi, ngã, nặng)
    .replace(/đ/gi, 'd')                     // đ/Đ → d (Đ không tách được bằng NFD)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');              // bỏ space, gạch ngang/dưới, %, BOM, ký tự ẩn
}

/**
 * Kiểm tra biên điểm & làm tròn 1 chữ số thập phân.
 *
 * @param {number} num - Giá trị số đã parse được
 * @returns {{ status: 'ok'|'error', value: number|null, reason?: string }} Kết quả kiểm tra
 */
function checkImportScoreRange(num) {
  // Validate biên: chỉ chấp nhận 0.0 ≤ điểm ≤ 10.0 (thang điểm Thông tư 22)
  if (!Number.isFinite(num) || num < IMPORT_MIN_SCORE || num > IMPORT_MAX_SCORE) {
    return {
      status: 'error',
      value: null,
      reason: `điểm ${num} nằm ngoài khoảng ${IMPORT_MIN_SCORE.toFixed(1)} – ${IMPORT_MAX_SCORE.toFixed(1)}`,
    };
  }
  return { status: 'ok', value: Math.round(num * 10) / 10 }; // làm tròn 1 chữ số thập phân
}

/**
 * Chuẩn hoá & kiểm tra MỘT ô điểm đọc từ Excel.
 * Quy tắc:
 *   - Ô trống → 'empty' (bỏ qua, hiểu là "chưa có điểm", KHÔNG phải điểm 0).
 *   - Chuỗi số kiểu Việt Nam "7,5" → 7.5 (thay dấu phẩy bằng dấu chấm).
 *   - Số phải nằm trong biên [0.0, 10.0] và được làm tròn 1 chữ số thập phân.
 *
 * @param {*} raw - Giá trị ô (number | string | null)
 * @returns {{ status: 'empty'|'ok'|'error', value: number|null, reason?: string }}
 */
function parseImportScore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', value: null };

  // Trường hợp Excel lưu ô ở dạng số (kiểu Number)
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { status: 'error', value: null, reason: 'giá trị không phải là số hữu hạn' };
    }
    return checkImportScoreRange(raw);
  }

  const text = String(raw).trim();
  if (text === '') return { status: 'empty', value: null };

  // Parse dấu phẩy thập phân kiểu Việt Nam: bỏ khoảng trắng, "7,5" → "7.5"
  const normalized = text.replace(/\s/g, '').replace(/,/g, '.');
  // Chỉ chấp nhận dạng số thập phân thuần (không cho "7a", "1/2", "7.5.2"...)
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(normalized)) {
    return { status: 'error', value: null, reason: `"${text}" không phải là số hợp lệ` };
  }
  return checkImportScoreRange(Number(normalized));
}

/**
 * Tìm dòng tiêu đề (header) trong mảng 2 chiều đọc từ sheet.
 * Quét tối đa 10 dòng đầu; dòng nào có ô khớp alias của "Mã Học Sinh" được coi là header.
 *
 * @param {Array<Array<*>>} aoa - Mảng 2 chiều của sheet
 * @returns {number} Chỉ số (0-based) của dòng header, -1 nếu không tìm thấy
 */
function detectImportHeaderRowIndex(aoa) {
  const codeAliases = IMPORT_COLUMN_DEFS.find((def) => def.field === 'studentCode').aliases;
  const scanLimit = Math.min(aoa.length, 10);
  for (let i = 0; i < scanLimit; i += 1) {
    const row = Array.isArray(aoa[i]) ? aoa[i] : [];
    const hasCodeColumn = row.some((cell) => codeAliases.includes(normalizeImportHeader(cell)));
    if (hasCodeColumn) return i;
  }
  return -1;
}

/**
 * Đọc & validate toàn bộ sheet dữ liệu import bảng điểm TRƯỚC khi đổ vào lưới.
 *
 * Quy tắc validate (bắt buộc theo PBI-42):
 *   1. Phải tìm thấy dòng tiêu đề và cột "Mã Học Sinh" + ít nhất 1 cột điểm.
 *   2. Mã học sinh: bắt buộc, không rỗng, ≤ 30 ký tự, không trùng trong file,
 *      phải khớp danh sách học sinh đang có trên trang.
 *   3. Mỗi ô điểm: số trong [0.0, 10.0]; chấp nhận "7,5"; ô trống = bỏ qua.
 *   4. Dòng có mã HS nhưng không có đầu điểm nào → lỗi.
 *
 * @param {Array<Array<*>>} aoa - Mảng 2 chiều của sheet dữ liệu
 * @param {Set<string>} validStudentCodes - Tập mã học sinh hợp lệ của lớp đang chọn
 * @returns {{ fatal: string|null, errors: Array<{row:number, column:string, message:string}>, rows: Array<{excelRow:number, studentId:string, scores:Object}> }}
 */
function validateGradebookImportAoa(aoa, validStudentCodes) {
  const errors = [];
  const rows = [];

  // Bước 1: xác định dòng tiêu đề
  const headerRowIdx = detectImportHeaderRowIndex(aoa);
  if (headerRowIdx === -1) {
    return {
      fatal: `Không tìm thấy dòng tiêu đề hợp lệ. File phải có dòng tiêu đề chứa các cột: ${IMPORT_TEMPLATE_COLUMNS.join(', ')}.`,
      errors: [],
      rows: [],
    };
  }

  // Bước 2: ánh xạ tên cột trong file → field nội bộ (dùng alias để so khớp mềm)
  const headerRow = Array.isArray(aoa[headerRowIdx]) ? aoa[headerRowIdx] : [];
  const columnIndexByField = {};
  headerRow.forEach((cell, idx) => {
    const headerKey = normalizeImportHeader(cell);
    if (!headerKey) return;
    for (const def of IMPORT_COLUMN_DEFS) {
      if (columnIndexByField[def.field] !== undefined) continue; // cột đã được map
      if (def.aliases.includes(headerKey)) {
        columnIndexByField[def.field] = idx;
        return;
      }
    }
  });

  // Bước 3: kiểm tra các cột bắt buộc
  if (columnIndexByField.studentCode === undefined) {
    return {
      fatal: 'Thiếu cột bắt buộc "Mã Học Sinh". Vui lòng tải lại file mẫu để có đúng cấu trúc cột.',
      errors: [],
      rows: [],
    };
  }
  const mappedScoreDefs = IMPORT_SCORE_COLUMN_DEFS.filter((def) => columnIndexByField[def.field] !== undefined);
  if (mappedScoreDefs.length === 0) {
    return {
      fatal: 'File không có cột điểm nào (Điểm Miệng, Điểm 15 Phút, Điểm 1 Tiết, Điểm Giữa Kỳ, Điểm Cuối Kỳ). Vui lòng tải lại file mẫu.',
      errors: [],
      rows: [],
    };
  }
  if (validStudentCodes.size === 0) {
    return {
      fatal: 'Trang chưa tải được danh sách học sinh của lớp nên không thể đối chiếu mã học sinh. Vui lòng chọn lại lớp rồi thử lại.',
      errors: [],
      rows: [],
    };
  }

  // Bước 4: duyệt từng dòng dữ liệu (bắt đầu sau dòng tiêu đề)
  const seenCodes = new Set();
  for (let i = headerRowIdx + 1; i < aoa.length; i += 1) {
    const rawRow = Array.isArray(aoa[i]) ? aoa[i] : [];
    const excelRow = i + 1; // số dòng thực tế trong Excel (1-based) để báo lỗi cho người dùng

    // Bỏ qua dòng trống hoàn toàn (người dùng thường để trống vài dòng cuối file)
    const isBlankRow = rawRow.every((cell) => cell === null || cell === undefined || String(cell).trim() === '');
    if (isBlankRow) continue;

    /** Lấy giá trị ô theo field nội bộ (trả '' nếu file không có cột đó). */
    const cellAt = (field) => (columnIndexByField[field] === undefined ? '' : rawRow[columnIndexByField[field]]);
    const errorsBeforeRow = errors.length;
    const codeText = String(cellAt('studentCode') ?? '').trim();

    // Validate mã học sinh
    if (codeText === '') {
      errors.push({ row: excelRow, column: 'Mã Học Sinh', message: 'Mã học sinh bắt buộc, không được để trống.' });
    } else if (codeText.length > IMPORT_STUDENT_CODE_MAX_LEN) {
      errors.push({
        row: excelRow,
        column: 'Mã Học Sinh',
        message: `Mã học sinh vượt quá ${IMPORT_STUDENT_CODE_MAX_LEN} ký tự (hiện tại ${codeText.length} ký tự).`,
      });
    } else if (seenCodes.has(codeText)) {
      errors.push({ row: excelRow, column: 'Mã Học Sinh', message: `Mã học sinh "${codeText}" bị lặp lại trong file.` });
    } else if (!validStudentCodes.has(codeText)) {
      errors.push({
        row: excelRow,
        column: 'Mã Học Sinh',
        message: `Mã học sinh "${codeText}" không khớp với danh sách học sinh của lớp đang chọn.`,
      });
    } else {
      seenCodes.add(codeText);
    }

    // Validate từng ô điểm
    const scores = {};
    let filledScoreCount = 0; // số ô có nhập giá trị (kể cả giá trị sai định dạng)
    for (const def of IMPORT_SCORE_COLUMN_DEFS) {
      const parsed = parseImportScore(cellAt(def.field));
      if (parsed.status === 'error') {
        errors.push({ row: excelRow, column: def.label, message: parsed.reason });
        scores[def.field] = null;
        filledScoreCount += 1;
      } else if (parsed.status === 'ok') {
        scores[def.field] = parsed.value;
        filledScoreCount += 1;
      } else {
        scores[def.field] = null; // ô trống = chưa có điểm (KHÔNG phải điểm 0)
      }
    }

    // Dòng không nhập đầu điểm nào → lỗi riêng.
    // Nếu người dùng CÓ nhập nhưng toàn giá trị sai định dạng thì đã có lỗi chi tiết
    // theo từng ô ở trên, không báo thêm lỗi "không có đầu điểm" gây nhiễu.
    if (filledScoreCount === 0) {
      errors.push({ row: excelRow, column: 'Điểm số', message: 'Dòng không có đầu điểm nào — cần nhập ít nhất 1 đầu điểm.' });
    }

    // Chỉ nhận dòng sạch 100%
    if (errors.length === errorsBeforeRow) {
      rows.push({ excelRow, studentId: codeText, scores });
    }
  }

  if (errors.length === 0 && rows.length === 0) {
    return { fatal: 'File không có dòng dữ liệu nào để import (ngoài dòng tiêu đề).', errors: [], rows: [] };
  }
  return { fatal: null, errors, rows };
}

/**
 * Đọc file Excel người dùng chọn thành mảng 2 chiều rồi validate.
 * Dùng `XLSX.read(arrayBuffer, { type: 'array' })`, lấy sheet ĐẦU TIÊN của workbook.
 *
 * @param {File} file - File .xlsx/.xls người dùng chọn từ thẻ input
 * @param {Set<string>} validStudentCodes - Tập mã học sinh hợp lệ của lớp đang chọn
 * @returns {Promise<{ fatal: string|null, errors: Array<Object>, rows: Array<Object>, sheetName: string }>}
 * @throws {Error} khi không đọc được file hoặc workbook không có sheet nào
 */
function readGradebookImportFile(file, validStudentCodes) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc file Excel. Vui lòng thử lại.'));

    reader.onload = (event) => {
      try {
        const workbook = XLSX.read(event.target.result, { type: 'array' });
        const sheetName = workbook.SheetNames?.[0]; // yêu cầu PBI-42: luôn lấy sheet đầu tiên
        const worksheet = sheetName ? workbook.Sheets[sheetName] : null;
        if (!worksheet) throw new Error('File Excel không có sheet dữ liệu nào.');

        // header: 1 → mảng 2 chiều (giữ nguyên số dòng để báo lỗi đúng dòng Excel)
        const aoa = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
        const result = validateGradebookImportAoa(aoa, validStudentCodes);
        resolve({ ...result, sheetName });
      } catch (err) {
        reject(new Error(err?.message || 'Không thể đọc file Excel.'));
      }
    };

    reader.readAsArrayBuffer(file);
  });
}

/**
 * Sinh 2 dòng minh hoạ cho file mẫu.
 * Ưu tiên lấy 2 học sinh thật của lớp để giáo viên thấy đúng mã chuẩn;
 * nếu chưa tải được danh sách thì dùng 2 dòng mặc định HS001/HS002.
 * Bộ điểm dùng chung `IMPORT_TEMPLATE_SAMPLE_ROWS` — trong đó dòng 2 cố ý để trống
 * một ô để minh hoạ quy tắc "ô trống = chưa có điểm" (KHÔNG phải điểm 0).
 *
 * @param {Array<{id:string,name:string}>} students - Danh sách học sinh của lớp đang chọn
 * @returns {Array<Array<*>>} 2 dòng dữ liệu mẫu (điểm trong biên 0.0 – 10.0)
 */
function buildImportTemplateSampleRows(students = []) {
  return IMPORT_TEMPLATE_SAMPLE_ROWS.map((sampleRow, idx) => {
    const student = students[idx];
    // Giữ nguyên bộ điểm mẫu, chỉ thay STT / mã HS / họ tên bằng dữ liệu thật nếu có
    if (!student) return [...sampleRow];
    return [idx + 1, String(student.id ?? ''), student.name ?? '', ...sampleRow.slice(3)];
  });
}

/**
 * Sinh & tải xuống file Excel mẫu `Mau_Import_BangDiem.xlsx` NGAY PHÍA CLIENT.
 * File gồm 2 sheet:
 *   - "BangDiem" (sheet đầu tiên): dòng tiêu đề 8 cột cố định + 2 dòng minh hoạ
 *   - "HuongDan": 6 dòng hướng dẫn tiếng Việt
 *
 * @param {Array<{id:string,name:string}>} [students=[]] - Học sinh dùng cho 2 dòng minh hoạ
 * @returns {boolean} true nếu tải file thành công; false nếu có lỗi (đã log ra console)
 */
function downloadGradebookImportTemplate(students = []) {
  try {
    // Sheet dữ liệu: dòng 1 là tiêu đề (giữ đúng thứ tự cột), sau đó là 2 dòng minh hoạ
    const dataSheet = XLSX.utils.aoa_to_sheet([
      [...IMPORT_TEMPLATE_COLUMNS],
      ...buildImportTemplateSampleRows(students),
    ]);
    dataSheet['!cols'] = IMPORT_TEMPLATE_COL_WIDTHS.map((wch) => ({ wch }));

    // Sheet hướng dẫn: mỗi phần tử là 1 dòng văn bản
    const guideSheet = XLSX.utils.aoa_to_sheet(IMPORT_TEMPLATE_GUIDE_LINES.map((line) => [line]));
    guideSheet['!cols'] = [{ wch: 120 }];

    const workbook = XLSX.utils.book_new();
    // Đặt sheet dữ liệu ĐẦU TIÊN để khi import "lấy sheet đầu tiên" luôn đúng
    XLSX.utils.book_append_sheet(workbook, dataSheet, IMPORT_DATA_SHEET_NAME);
    XLSX.utils.book_append_sheet(workbook, guideSheet, IMPORT_GUIDE_SHEET_NAME);

    XLSX.writeFile(workbook, IMPORT_TEMPLATE_FILENAME);
    return true;
  } catch (err) {
    console.error('Lỗi khi tạo file mẫu import bảng điểm:', err);
    return false;
  }
}

/**
 * Lấy giá trị hiện tại của một ô trong entry theo field nội bộ (vd 'oral.1', 'semester').
 *
 * @param {Object|null} entry - Entry điểm của 1 học sinh × 1 môn
 * @param {string} field - Field nội bộ ('oral.0', 'test15min.1', 'semester'...)
 * @returns {number|null} Giá trị điểm hiện có hoặc null nếu chưa có
 */
function getEntryValueByField(entry, field) {
  if (!entry) return null;
  if (field === 'semester') return entry.semester ?? null;
  const [groupKey, idxStr] = field.split('.');
  const arr = entry[groupKey];
  const value = Array.isArray(arr) ? arr[Number(idxStr)] : undefined;
  return value === undefined ? null : value;
}

/**
 * Trộn các dòng đã validate vào gradeMap hiện có (không gọi API lưu).
 * Chỉ đánh dấu những ô THỰC SỰ đổi giá trị để tô viền vàng nhắc người dùng bấm "Lưu điểm".
 *
 * @param {Object} currentMap - gradeMap hiện tại
 * @param {Array<{studentId:string, scores:Object}>} rows - Dòng import đã validate
 * @param {string} subjectId - Môn áp dụng cho toàn bộ file import
 * @returns {{ next: Object, changedKeys: string[], changedCount: number }}
 */
function buildImportedGradeMap(currentMap, rows, subjectId) {
  const next = deepCopyMap(currentMap);
  const changedKeys = [];

  for (const row of rows) {
    if (!next[row.studentId]) next[row.studentId] = {};
    if (!next[row.studentId][subjectId]) {
      next[row.studentId][subjectId] = { oral: [], test15min: [], test45min: [], semester: null, average: null, _id: null };
    }
    const entry = next[row.studentId][subjectId];

    for (const [field, value] of Object.entries(row.scores)) {
      const before = getEntryValueByField(entry, field);
      const beforeNum = before === null || before === undefined || before === '' ? null : Number(before);

      if (field === 'semester') {
        entry.semester = value;
      } else {
        const [groupKey, idxStr] = field.split('.');
        const idx = Number(idxStr);
        if (!Array.isArray(entry[groupKey])) entry[groupKey] = [];
        while (entry[groupKey].length <= idx) entry[groupKey].push(null);
        entry[groupKey][idx] = value;
      }

      // Ô trống (null) chỉ tính là thay đổi khi trước đó ĐÃ có điểm (tức là xoá điểm)
      const changed = value === null ? beforeNum !== null : beforeNum !== value;
      if (changed) changedKeys.push(`${row.studentId}__${subjectId}__${field}`);
    }

    entry.average = computeAverage(entry); // tính lại điểm trung bình sau khi import
  }

  return { next, changedKeys, changedCount: changedKeys.length };
}

// ─── GradeCell ────────────────────────────────────────────────────────────────

function GradeCell({ value, rowKey, col, isEditing, isReadOnly, onStartEdit, onValueChange, onBlur }) {
  const displayVal = fmtScore(value);
  const colorCls   = gradeColorClass(value);

  if (isReadOnly) {
    return (
      <div className={`w-full h-full flex items-center justify-center px-2 py-1.5 rounded text-body-sm pointer-events-none select-none ${colorCls}`}
        style={{ fontVariantNumeric: 'tabular-nums' }}>
        {displayVal}
      </div>
    );
  }

  if (isEditing) {
    return (
      <input type="number" min={0} max={10} step={0.5}
        value={value ?? ''} autoFocus
        onChange={(e) => onValueChange(e.target.value)}
        onBlur={() => onBlur(rowKey, col)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') onBlur(rowKey, col, true); }}
        className="w-full h-full border border-[#004ac6] rounded bg-white px-2 py-1 text-body-sm text-[#0b1c30] focus:outline-none focus:ring-2 focus:ring-[#004ac6]/30 text-center"
        style={{ fontVariantNumeric: 'tabular-nums', minWidth: '3.5rem' }}
        aria-label="Nhập điểm"
      />
    );
  }

  return (
    <button type="button" onClick={() => onStartEdit(rowKey, col)} title="Nhấn để chỉnh sửa"
      className={`w-full h-full flex items-center justify-center px-2 py-1.5 rounded text-body-sm transition-all hover:ring-2 hover:ring-[#004ac6]/40 focus:outline-none focus:ring-2 focus:ring-[#004ac6]/40 cursor-text ${colorCls || 'bg-[#f8fafc] text-[#64748b]'}`}
      style={{ fontVariantNumeric: 'tabular-nums' }}>
      {displayVal}
    </button>
  );
}

// ─── Skeleton row ─────────────────────────────────────────────────────────────

function SkeletonRow({ cols }) {
  return (
    <tr>
      {[...Array(cols)].map((_, i) => (
        <td key={i} className="px-2 py-2">
          <div className="animate-pulse h-8 bg-[#e2e8f0] rounded" />
        </td>
      ))}
    </tr>
  );
}

// ─── KAN-159: Modal báo cáo kết quả Import bảng điểm ─────────────────────────

/**
 * Modal báo cáo kết quả đọc & validate file Excel import bảng điểm.
 * Đây là component CHỈ HIỂN THỊ (presentational): toàn bộ việc chọn/đọc/validate file
 * do trang GradebookPage đảm nhiệm, modal nhận kết quả qua props.
 *
 * Luồng nghiệp vụ:
 *   - Đọc file lỗi ở mức file (fatalError) → chỉ hiển thị cảnh báo, không cho đổ dữ liệu.
 *   - Có lỗi theo dòng (rowErrors) → bảng "Dòng | Cột | Lý do", KHÔNG cho đổ dữ liệu.
 *   - Hợp lệ 100% (isAllValid) → bật nút "Đổ vào lưới điểm".
 *
 * @component
 * @param {Object} props - Thuộc tính truyền vào
 * @param {boolean} props.isOpen - Trạng thái mở/đóng modal
 * @param {Function} props.onClose - Hàm đóng modal (bị chặn khi đang đọc file)
 * @param {Function} props.onPickFile - Hàm mở hộp chọn file hệ điều hành (kích hoạt input ẩn)
 * @param {Function} props.onDownloadTemplate - Hàm tải file Excel mẫu
 * @param {Function} props.onApply - Hàm nhận kết quả: (rows, sheetName) => void
 * @param {boolean} props.parsing - Đang đọc/validate file
 * @param {string} props.fileName - Tên file người dùng đã chọn
 * @param {string} props.sheetName - Tên sheet dữ liệu đã đọc (sheet đầu tiên)
 * @param {string|null} props.fatalError - Lỗi mức file (không có header, thiếu cột...)
 * @param {Array<{row:number, column:string, message:string}>} props.rowErrors - Lỗi theo dòng
 * @param {Array<Object>} props.parsedRows - Dòng dữ liệu sạch (chỉ có khi hợp lệ 100%)
 * @param {string} props.subjectName - Tên môn đang chọn
 * @param {boolean} props.isSubjectAll - true khi đang chọn "Tất cả môn"
 * @param {string} props.className - Lớp đang chọn
 * @returns {JSX.Element}
 */
function ImportGradebookReportModal({
  isOpen,
  onClose,
  onPickFile,
  onDownloadTemplate,
  onApply,
  parsing,
  fileName,
  sheetName,
  fatalError,
  rowErrors,
  parsedRows,
  subjectName,
  isSubjectAll,
  className,
}) {
  // Chỉ cho đổ dữ liệu khi: không lỗi mức file, không lỗi dòng nào, có ít nhất 1 dòng sạch
  const isAllValid = !fatalError && rowErrors.length === 0 && parsedRows.length > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={parsing ? () => {} : onClose}
      title="Import bảng điểm từ Excel"
      size="lg"
    >
      <div className="space-y-4">
        {/* Cảnh báo phạm vi môn học: mỗi file chỉ chứa đầu điểm của MỘT môn */}
        {isSubjectAll ? (
          <div className="flex items-start gap-3 p-4 rounded-lg bg-[#fef9c3] border border-[#fde68a]" role="alert">
            <span className="material-symbols-outlined text-[22px] text-[#854d0e] mt-0.5" aria-hidden="true">warning</span>
            <div className="flex-1 text-body-sm text-[#854d0e]">
              <p className="font-semibold">Vui lòng chọn một môn học cụ thể trước khi import.</p>
              <p className="mt-0.5 text-label-sm">Mỗi file Excel chỉ chứa đầu điểm của MỘT môn, nên không thể import khi đang chọn &ldquo;Tất cả môn&rdquo;.</p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 p-4 rounded-lg bg-[#eff4ff] border border-[#bfdbfe]">
            <span className="material-symbols-outlined text-[22px] text-[#004ac6] mt-0.5" aria-hidden="true">info</span>
            <div className="flex-1 text-body-sm text-[#1d4ed8]">
              <p className="font-semibold">Đang import cho lớp {className || '—'} · Môn {subjectName || '—'}</p>
              <p className="mt-0.5 text-label-sm">
                File cần đúng 8 cột: {IMPORT_TEMPLATE_COLUMNS.join(', ')}. Mã học sinh phải khớp hệ thống,
                điểm trong khoảng 0.0 – 10.0, ô trống = chưa có điểm.
              </p>
              <button type="button" onClick={onDownloadTemplate}
                className="mt-2 inline-flex items-center gap-1.5 text-label-sm font-semibold text-[#004ac6] hover:text-[#003ea8] underline underline-offset-2">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
                Tải file mẫu ({IMPORT_TEMPLATE_FILENAME})
              </button>
            </div>
          </div>
        )}

        {/* Nút chọn file — kích hoạt <input type="file"> ẩn do trang sở hữu */}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={onPickFile} disabled={parsing || isSubjectAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] border border-[#cbd5e1] text-body-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">folder_open</span>
            {fileName ? 'Chọn file khác' : 'Chọn file Excel (.xlsx, .xls)'}
          </button>
          {fileName && (
            <p className="text-label-sm text-[#64748b]">
              File: <span className="font-medium text-[#0f172a]">{fileName}</span>
              {sheetName && <> · Sheet: <span className="font-medium text-[#0f172a]">{sheetName}</span></>}
            </p>
          )}
        </div>

        {/* Trạng thái đang đọc file */}
        {parsing && (
          <div className="flex items-center gap-2 text-body-sm text-[#64748b]" role="status">
            <span className="material-symbols-outlined text-[18px] animate-spin" aria-hidden="true">progress_activity</span>
            Đang đọc và kiểm tra dữ liệu file Excel...
          </div>
        )}

        {/* Lỗi mức file (không có dòng tiêu đề, thiếu cột bắt buộc, file trống) */}
        {fatalError && (
          <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-body-sm" role="alert">
            <p className="font-semibold flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">error</span>
              Không thể import file này
            </p>
            <p className="mt-1 text-label-sm">{fatalError}</p>
          </div>
        )}

        {/* Báo cáo lỗi theo dòng: Dòng – Cột – Lý do (tiếng Việt) */}
        {!fatalError && rowErrors.length > 0 && (
          <div className="rounded-lg border border-[#fecaca] bg-[#fef2f2] overflow-hidden" role="alert">
            <div className="px-4 py-3 border-b border-[#fecaca] text-[#b91c1c]">
              <p className="text-body-sm font-semibold flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">report</span>
                File có {rowErrors.length} lỗi — chưa thể import
              </p>
              <p className="text-label-sm mt-0.5">Vui lòng sửa hết các lỗi dưới đây rồi chọn lại file. Dữ liệu chưa được đổ vào lưới điểm.</p>
            </div>
            <div className="max-h-60 overflow-y-auto bg-white">
              <table className="min-w-full text-label-sm">
                <thead className="bg-[#f8fafc] sticky top-0">
                  <tr className="text-left text-[#475569]">
                    <th scope="col" className="px-4 py-2 font-semibold w-20">Dòng</th>
                    <th scope="col" className="px-4 py-2 font-semibold w-36">Cột</th>
                    <th scope="col" className="px-4 py-2 font-semibold">Lý do</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9]">
                  {rowErrors.map((err, idx) => (
                    <tr key={`${err.row}_${err.column}_${idx}`} className="text-[#7f1d1d]">
                      <td className="px-4 py-2 font-semibold tabular-nums">{err.row}</td>
                      <td className="px-4 py-2">{err.column}</td>
                      <td className="px-4 py-2">{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Kết quả hợp lệ 100% */}
        {isAllValid && (
          <div className="p-3 rounded-lg bg-[#f0fdf4] border border-[#bbf7d0] text-[#15803d]" role="status">
            <p className="text-body-sm font-semibold flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
              File hợp lệ 100%
            </p>
            <p className="text-label-sm mt-1">
              Đọc được <strong>{parsedRows.length}</strong> dòng cho môn <strong>{subjectName}</strong>.
              Bấm &ldquo;Đổ vào lưới điểm&rdquo; để ghi vào bảng — sau đó cần bấm <strong>Lưu điểm</strong> để hoàn tất.
            </p>
          </div>
        )}

        {/* Nút hành động */}
        <div className="flex justify-end gap-2 pt-3 border-t border-[#e2e8f0]">
          <button type="button" onClick={onClose} disabled={parsing}
            className="px-4 py-2 rounded-lg border border-[#e2e8f0] text-[#475569] text-body-sm font-medium hover:bg-[#f8fafc] disabled:opacity-60 transition-colors">
            Hủy
          </button>
          <button type="button" onClick={() => onApply(parsedRows, sheetName)} disabled={!isAllValid || parsing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-body-sm font-semibold shadow-elevation-1 disabled:opacity-50 disabled:cursor-not-allowed transition-all">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">table_view</span>
            Đổ vào lưới điểm {parsedRows.length > 0 ? `(${parsedRows.length})` : ''}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function GradebookPage() {
  const { role, user } = useAuth();
  const isGVCN     = role === ROLES.GVCN;
  const isGV       = role === ROLES.GV;

  // ── Filter state ─────────────────────────────────────────────────────────
  const [selectedClass,    setSelectedClass]    = useState('');
  const [selectedSubject,  setSelectedSubject]  = useState('ALL');
  const { semester: selectedSemester, schoolYear, selectSemester } = useSemester();

  // ── Data from API ─────────────────────────────────────────────────────────
  const [classes,   setClasses]   = useState([]);
  const [subjects,  setSubjects]  = useState([]);
  // Phạm vi lớp & môn được phân công cho GVBM (PBI-95)
  const [gvAssignedClasses, setGvAssignedClasses] = useState(null);
  const [students,  setStudents]  = useState([]);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState(null);
  const [loadedTeacherTerm, setLoadedTeacherTerm] = useState('');
  const [loadedTeacherGrid, setLoadedTeacherGrid] = useState('');
  const teacherTerm = `${user?.id ?? ''}/${schoolYear}/${selectedSemester}`;

  // ── Grade state ───────────────────────────────────────────────────────────
  const [gradeMap,   setGradeMap]  = useState({});
  const savedGradeMap = useRef({}); // Ảnh chụp điểm đã tải hoặc đã lưu thành công.
  const [reloadKey, setReloadKey] = useState(0);
  const teacherGrid = `${teacherTerm}/${selectedClass}/${reloadKey}`;
  const teacherScopeReady = !isGV || (loadedTeacherTerm === teacherTerm && loadedTeacherGrid === teacherGrid);

  // ── Edit state ────────────────────────────────────────────────────────────
  const [editingCell,  setEditingCell]  = useState(null);
  const [pendingValue, setPendingValue] = useState('');

  // ── Save state ────────────────────────────────────────────────────────────
  const [isSaving,    setIsSaving]    = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);

  // ── KAN-159: Import Excel state ───────────────────────────────────────────
  // Tham chiếu tới <input type="file"> ẨN — nút "Import Excel" sẽ bấm hộ input này
  const importFileInputRef = useRef(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  // Kết quả đọc & validate file (do trang sở hữu, modal chỉ hiển thị lại)
  const [importParsing,    setImportParsing]    = useState(false); // đang đọc/validate file
  const [importFileName,   setImportFileName]   = useState('');    // tên file người dùng chọn
  const [importSheetName,  setImportSheetName]  = useState('');    // sheet dữ liệu đã đọc
  const [importFatalError, setImportFatalError] = useState(null);  // lỗi mức file
  const [importRowErrors,  setImportRowErrors]  = useState([]);    // lỗi theo dòng
  const [importParsedRows, setImportParsedRows] = useState([]);    // dòng sạch (khi hợp lệ 100%)
  // Tập key ô vừa được import: `${studentId}__${subjectId}__${field}` → tô viền vàng nhắc bấm Lưu
  const [importedCellKeys,  setImportedCellKeys]  = useState([]);
  // Thông báo kết quả import (số dòng, số ô thay đổi) hiển thị trên banner
  const [importBanner,      setImportBanner]      = useState(null);

  // ── Closure state ─────────────────────────────────────────────────────────
  const [closureStatus,       setClosureStatus]       = useState(null);
  const [isClosureSubmitting, setIsClosureSubmitting] = useState(false);

  // ── KAN-163: State Duyệt Đơn Phúc Khảo Điểm (PostgreSQL) ──────────────────
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isClosureModalOpen,  setIsClosureModalOpen]  = useState(false);
  const [isCommentModalOpen,  setIsCommentModalOpen]  = useState(false);
  const [aiCommentLoadingId,  setAiCommentLoadingId]  = useState(null);

  /** Gọi Groq AI / TT22 Rule Engine để gợi ý lời phê cho 1 học sinh (PBI-103) */
  async function handleSuggestComment(student, subject) {
    const key = `${student.id}:${subject.id}`;
    setAiCommentLoadingId(key);
    try {
      const entry = gradeMap[student.id]?.[subject.id];
      const { comment } = await suggestGradebookComment({
        studentName: student.name,
        subjectName: subject.name || subject.id,
        averageScore: entry?.average ?? null,
        gradeLetter: entry?.gradeLetter || '',
      });
      setGradeMap((prev) => {
        const next = { ...prev };
        next[student.id] = { ...(next[student.id] || {}) };
        next[student.id][subject.id] = {
          ...(next[student.id][subject.id] || {
            oral: [null, null], test15min: [null, null], test45min: [null, null], semester: null, average: null, gradeLetter: '',
          }),
          teacherComment: comment,
        };
        return next;
      });
    } catch (err) {
      setSaveMessage({ type: 'error', text: err.message || 'Không thể gợi ý lời phê AI.' });
    } finally {
      setAiCommentLoadingId(null);
    }
  }

  // ── G16: Gửi phiếu điểm qua email (PBI-52 / KAN-169) ─────────────────────
  const [isSendingEmail,  setIsSendingEmail]  = useState(false);
  const [emailResult,     setEmailResult]     = useState(null); // { type:'success'|'error', text }

  // ── G17: Tính lại GPA học sinh (PBI-48 / KAN-165) ─────────────────────────
  // Map { studentId → 'loading'|'done'|'error' } để hiển thị spinner per-row
  const [gpaCalcState, setGpaCalcState] = useState({});

  // ── Tab chế độ xem: Bảng điểm HK | Tổng kết cả năm TT22 | Đơn phúc khảo ──
  const [activeTab, setActiveTab] = useState('semester');
  const [annualSummary, setAnnualSummary] = useState([]);
  const [annualLoading, setAnnualLoading] = useState(false);
  const [annualError, setAnnualError] = useState(null);
  const [reviewRequests, setReviewRequests] = useState([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState(null);

  // ── Modal unlock ─────────────────────────────────────────────────────────
  const [isUnlockModalOpen,  setIsUnlockModalOpen]  = useState(false);
  const [unlockReason,       setUnlockReason]       = useState('');
  const [submittingUnlock,   setSubmittingUnlock]   = useState(false);
  const [unlockSentBanner,   setUnlockSentBanner]   = useState(false); // banner sau khi gửi đơn

  // GV và GVCN chỉ được sửa khi đã tải thành công trạng thái của kỳ đang chọn.
  const isReadOnly = role === ROLES.BGH || loading || Boolean(error) || !teacherScopeReady
    || (isGV && !subjects.length)
    || closureStatus?.status === 'submitted'
    || closureStatus?.status === 'locked';

  // ── Fetch meta (classes list) on mount ────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    /**
     * Tải danh sách lớp, dùng đúng kỳ và năm đang chọn khi xác định phạm vi GVBM.
     * @returns {Promise<void>} Cập nhật lựa chọn lớp sau khi tải.
     */
    async function loadMeta() {
      try {
        // Load with empty className to get classes + subjects; grades will be empty
        const data = await fetchGradebookPageData({ className: '__meta__', semester: selectedSemester, schoolYear });
        if (cancelled) return;
        if (isGV) {
          let assigned = data.classes ?? [];
          if (assigned.length === 0 && typeof fetchMyTeachingAssignments === 'function') {
            const scope = await fetchMyTeachingAssignments({ semester: selectedSemester, schoolYear }).catch(() => ({ classNames: [] }));
            assigned = (scope.classNames ?? []).map((cn) => ({ id: cn, name: cn }));
            setGvAssignedClasses(scope.classNames ?? []);
          } else {
            setGvAssignedClasses(assigned.map((c) => c.id || c.name));
          }
          setClasses(assigned);
          setSelectedClass((previous) => assigned.some((cls) => cls.id === previous) ? previous : assigned[0]?.id ?? '');
          setSubjects([]);
          setStudents([]);
          setGradeMap({});
          setLoadedTeacherTerm(teacherTerm);
          setError(assigned.length ? null : 'Bạn chưa được phân công lớp và môn trong học kỳ này.');
          return;
        }
        if (data.classes?.length > 0) {
          // GVCN chỉ thấy lớp của mình, BGH xem được danh mục toàn trường.
          const filteredClasses = isGVCN && user?.className
            ? data.classes.filter((c) => c.id === user.className || c.name === user.className)
            : data.classes;
          setClasses(filteredClasses);
          setSubjects(data.subjects ?? []);
          // GVCN: set cố định lớp chủ nhiệm; BGH: set lớp đầu tiên
          if (isGVCN && user?.className) {
            setSelectedClass(user.className);
          } else {
            setSelectedClass((previous) => filteredClasses.some((cls) => cls.id === previous)
              ? previous : filteredClasses[0]?.id ?? '');
          }
        }
      } catch (err) {
        if (isGV && !cancelled) {
          setLoadedTeacherTerm('');
          setError(err.message || 'Không thể tải phân công giảng dạy.');
        }
      }
    }
    loadMeta();
    return () => { cancelled = true; };
  }, [isGV, isGVCN, user?.className, selectedSemester, schoolYear, teacherTerm]);

  // Fix race condition: nếu session restore (/auth/me) hoàn thành SAU mount,
  // user.className mới có giá trị → cập nhật selectedClass cho GVCN
  useEffect(() => {
    if (!isGVCN || !user?.className) return;
    setSelectedClass(user.className);
  }, [isGVCN, user?.className]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Fetch grades when class / semester changes ────────────────────────────
  useEffect(() => {
    if (!selectedClass || selectedClass === '__meta__' || (isGV && loadedTeacherTerm !== teacherTerm)) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      setEditingCell(null);
      setSaveMessage(null);
      // Đổi lớp/học kỳ → xoá dấu ô import cũ (dữ liệu lưới đã được tải lại từ server)
      setImportedCellKeys([]);
      setImportBanner(null);
      try {
        const data = await fetchGradebookPageData({
          className:  selectedClass,
          semester:   selectedSemester,
          schoolYear,
        });
        if (!cancelled) {
          // Giữ chặt danh sách lớp đã lọc cho GVBM để không bị ghi đè bằng toàn trường
          if (role === ROLES.GV && Array.isArray(gvAssignedClasses)) {
            setClasses(gvAssignedClasses.map((cn) => ({ id: cn, name: cn })));
          } else {
            setClasses(data.classes ?? []);
          }
          setSubjects(data.subjects ?? []);
          if (isGV) {
            const allowed = data.subjects ?? [];
            setSelectedSubject((previous) => allowed.some((subject) => subject.id === previous)
              ? previous : allowed[0]?.id ?? 'ALL');
          }
          setStudents(data.students ?? []);
          savedGradeMap.current = buildGradeMapFromRows(data.gradeRows ?? []);
          setGradeMap(savedGradeMap.current);
        }
        // Trạng thái chốt áp dụng cho cả giáo viên bộ môn và giáo viên chủ nhiệm.
        if (!cancelled) {
          const closure = await fetchClosureStatus({
            classId: selectedClass,
            semester: selectedSemester,
            schoolYear,
          });
          if (!cancelled) setClosureStatus(closure);
          if (isGV && !cancelled) setLoadedTeacherGrid(teacherGrid);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Không thể tải sổ điểm.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [selectedClass, selectedSemester, schoolYear, reloadKey, isGV, loadedTeacherTerm, teacherTerm, teacherGrid]);

  // ── Auto-poll closure status khi GVCN đã gửi đơn xin mở khóa (chờ BGH duyệt) ──
  useEffect(() => {
    // Chỉ poll khi GVCN đang ở trạng thái submitted/locked và đã gửi đơn
    if (!isGVCN || !selectedClass || !unlockSentBanner) return;
    const interval = setInterval(async () => {
      try {
        const closure = await fetchClosureStatus({
          classId:    selectedClass,
          semester:   selectedSemester,
          schoolYear,
        });
        setClosureStatus(closure);
        // Nếu đã được BGH duyệt mở khóa (status = approved) → dừng poll
        if (closure?.status === 'approved' || closure == null) {
          setUnlockSentBanner(false);
          setSaveMessage({ type: 'success', text: 'BGH đã duyệt mở khóa sổ điểm! Bạn có thể chỉnh sửa điểm trở lại.' });
          clearInterval(interval);
        }
      } catch {
        // Ignore poll errors
      }
    }, 5000); // poll mỗi 5 giây
    return () => clearInterval(interval);
  }, [isGVCN, selectedClass, selectedSemester, schoolYear, unlockSentBanner]); // eslint-disable-line react-hooks/exhaustive-deps
  // Không hiện điểm của lớp hoặc kỳ trước trong lúc máy chủ xác định phân công mới.
  const classStudents = teacherScopeReady ? students : [];

  const displaySubjects = useMemo(() => {
    if (!teacherScopeReady) return [];
    if (selectedSubject !== 'ALL') return subjects.filter((s) => s.id === selectedSubject);
    return subjects;
  }, [subjects, selectedSubject, teacherScopeReady]);

  // ── Cell edit handlers ────────────────────────────────────────────────────

  function getCellValue(studentId, subjectId, col) {
    const entry = gradeMap[studentId]?.[subjectId];
    if (!entry) return '';
    if (col === 'semester') return entry.semester ?? '';
    const [field, idxStr] = col.split('.');
    const arr = entry[field];
    if (!Array.isArray(arr)) return '';
    return arr[Number(idxStr)] ?? '';
  }

  function handleStartEdit(rowKey, col) {
    if (isReadOnly) return;
    const [studentId, subjectId] = rowKey.split('__');
    const current = getCellValue(studentId, subjectId, col);
    setEditingCell({ rowKey, col });
    setPendingValue(current !== '' && current != null ? String(current) : '');
    setSaveMessage(null);
  }

  function handleCellBlur(rowKey, col, forceRevert = false) {
    if (!editingCell) return;
    if (forceRevert) { setEditingCell(null); setPendingValue(''); return; }

    const raw = pendingValue.trim();
    if (raw !== '') {
      const num = Number(raw);
      if (isNaN(num) || num < 0 || num > 10) { setEditingCell(null); setPendingValue(''); return; }
    }
    const newVal = raw === '' ? null : Number(raw);
    const [studentId, subjectId] = rowKey.split('__');

    setGradeMap((prev) => {
      const next = deepCopyMap(prev);
      if (!next[studentId]) next[studentId] = {};
      if (!next[studentId][subjectId]) {
        next[studentId][subjectId] = { oral: [], test15min: [], test45min: [], semester: null, average: null, _id: null };
      }
      const entry = next[studentId][subjectId];
      if (col === 'semester') {
        entry.semester = newVal;
      } else {
        const [field, idxStr] = col.split('.');
        const idx = Number(idxStr);
        if (!Array.isArray(entry[field])) entry[field] = [];
        while (entry[field].length <= idx) entry[field].push(null);
        entry[field][idx] = newVal;
      }
      entry.average = computeAverage(entry);
      return next;
    });

    setEditingCell(null);
    setPendingValue('');
  }

  // ── Save handler ──────────────────────────────────────────────────────────

  /**
   * Gửi các dòng đã sửa, kể cả khi người dùng xóa điểm cuối cùng của dòng.
   * @returns {Promise<void>}
   */
  async function handleSave() {
    if (isReadOnly || isSaving) return;
    const baseline = savedGradeMap.current;
    setIsSaving(true);
    setSaveMessage(null);

    // So sánh giá trị ô với dữ liệu đã lưu để bỏ qua các dòng nguyên trạng.
    const items = [];
    for (const student of classStudents) {
      for (const subject of subjects) {
        const entry = gradeMap[student.id]?.[subject.id] ?? null;
        const previous = baseline[student.id]?.[subject.id];
        const values = (row) => [
          row?.oral?.[0], row?.oral?.[1], row?.test15min?.[0], row?.test15min?.[1],
          row?.test45min?.[0], row?.test45min?.[1], row?.semester, row?.gradeLetter || null,
          row?.teacherComment || null,
        ];
        const previousValues = values(previous);
        if (!entry || values(entry).every((value, i) => (value ?? null) === (previousValues[i] ?? null))) continue;
        items.push({
          studentCode:    student.id,
          studentName:    student.name,
          className:      selectedClass,
          subjectId:      subject.id,
          semester:       selectedSemester,
          schoolYear,
          scoreOral:      entry?.oral?.[0]      ?? null,
          scoreOral2:     entry?.oral?.[1]      ?? null,
          score15m:       entry?.test15min?.[0] ?? null,
          score15m2:      entry?.test15min?.[1] ?? null,
          score1Hour:     entry?.test45min?.[0] ?? null,
          scoreMidTerm:   entry?.test45min?.[1] ?? null,
          scoreFinalTerm: entry?.semester        ?? null,
          gradeLetter:    entry?.gradeLetter     ?? null,
          teacherComment: entry?.teacherComment  ?? null,
          evaluationMode: isCommentSubject(subject) ? 'COMMENT' : 'SCORE',
        });
      }
    }

    if (items.length === 0) {
      setSaveMessage({ type: 'error', text: 'Không có điểm nào để lưu.' });
      setIsSaving(false);
      return;
    }

    try {
      await saveGradebookSpreadsheet({ className: selectedClass, semester: selectedSemester, schoolYear, items });
      if (savedGradeMap.current === baseline) savedGradeMap.current = gradeMap;
      setSaveMessage({ type: 'success', text: 'Điểm đã được lưu thành công!' });
      setImportedCellKeys([]);
      setImportBanner(null);
    } catch (err) {
      setSaveMessage({ type: 'error', text: err.message || 'Lỗi khi lưu điểm. Vui lòng thử lại.' });
    } finally {
      setIsSaving(false);
    }
  }

  // ── G16: Gửi phiếu điểm qua Gmail SMTP (PBI-52 / KAN-169) ────────────────
  /**
   * Gọi POST /api/gradebook/send-report-email để gửi phiếu điểm cả lớp
   * tới email phụ huynh đăng ký trong hệ thống.
   * Chỉ BGH và GVCN được phép (server kiểm tra authorizeRoles).
   */
  async function handleSendReportEmail() {
    if (!selectedClass) return;
    setIsSendingEmail(true);
    setEmailResult(null);
    try {
      const res = await sendGradebookReportEmail({
        className:  selectedClass,
        semester:   selectedSemester,
        schoolYear: '2024-2025',
      });
      const count = res?.sentCount ?? res?.data?.sentCount ?? '—';
      setEmailResult({
        type: 'success',
        text: `Đã gửi phiếu điểm thành công tới ${count} phụ huynh!`,
      });
    } catch (err) {
      setEmailResult({
        type: 'error',
        text: err.message || 'Gửi phiếu điểm thất bại. Vui lòng thử lại.',
      });
    } finally {
      setIsSendingEmail(false);
      // Tự ẩn thông báo sau 5 giây
      setTimeout(() => setEmailResult(null), 5000);
    }
  }

  /**
   * Tải bảng tổng kết cả năm Thông tư 22 ((HK1 + 2×HK2)/3) cho lớp đang chọn.
   * Gọi GET /api/gradebooks/annual-summary?className=...&schoolYear=2024-2025.
   */
  async function loadAnnualSummary() {
    if (!selectedClass) return;
    setAnnualLoading(true);
    setAnnualError(null);
    try {
      const data = await fetchAnnualGradebookSummary({
        className: selectedClass,
        schoolYear: '2024-2025',
      });
      setAnnualSummary(Array.isArray(data) ? data : []);
    } catch (err) {
      setAnnualError(err.message || 'Không thể tải bảng tổng kết cả năm.');
    } finally {
      setAnnualLoading(false);
    }
  }

  /**
   * Tải danh sách đơn phúc khảo điểm đang chờ xử lý (PENDING).
   * Gọi GET /api/gradebook/review-requests.
   */
  async function loadReviewRequests() {
    setReviewLoading(true);
    setReviewError(null);
    try {
      const subjectFilter = selectedSubject && selectedSubject !== 'ALL'
        ? (subjects.find(s => s.id === selectedSubject)?.name ?? selectedSubject)
        : '';
      const data = await fetchGradeReviewRequests(subjectFilter);
      setReviewRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      setReviewError(err.message || 'Không thể tải danh sách đơn phúc khảo.');
    } finally {
      setReviewLoading(false);
    }
  }

  // Tự động tải dữ liệu tương ứng khi người dùng chuyển tab hoặc đổi lớp/môn
  useEffect(() => {
    if (activeTab === 'annual') {
      loadAnnualSummary();
    } else if (activeTab === 'reviews') {
      loadReviewRequests();
    }
  }, [activeTab, selectedClass, selectedSubject]);

  // ── G17: Tính lại GPA học sinh (PBI-48 / KAN-165) ────────────────────────
  /**
   * Gọi POST /api/students/:id/calculate-gpa cho một học sinh.
   * Cập nhật GPA mới vào gradeMap ngay sau khi nhận phản hồi (optimistic display).
   *
   * @param {string} studentId - student_code của học sinh
   */
  async function handleRecalcGPA(studentId) {
    setGpaCalcState(prev => ({ ...prev, [studentId]: 'loading' }));
    try {
      const res = await recalculateStudentGPA(studentId);
      const newGpa = res?.gpa ?? res?.data?.gpa;
      if (newGpa != null) {
        // Cập nhật hiển thị GPA trực tiếp trong classStudents
        setStudents(prev => prev.map(s =>
          s.id === studentId ? { ...s, gpa: newGpa } : s
        ));
      }
      setGpaCalcState(prev => ({ ...prev, [studentId]: 'done' }));
      // Reset icon done sau 2 giây
      setTimeout(() => setGpaCalcState(prev => {
        const n = { ...prev }; delete n[studentId]; return n;
      }), 2000);
    } catch (err) {
      setGpaCalcState(prev => ({ ...prev, [studentId]: 'error' }));
      setTimeout(() => setGpaCalcState(prev => {
        const n = { ...prev }; delete n[studentId]; return n;
      }), 3000);
    }
  }

  // ── KAN-159: Import bảng điểm từ Excel ────────────────────────────────────

  // Môn đang áp dụng cho lưới điểm: file import chỉ áp dụng cho ĐÚNG 1 môn,
  // nên khi đang chọn "Tất cả môn" thì chặn import (báo cảnh báo trong modal).
  const importSubjectId = selectedSubject === 'ALL' ? '' : selectedSubject;
  const importSubjectName = importSubjectId
    ? (subjects.find((s) => s.id === importSubjectId)?.name ?? importSubjectId)
    : '';

  // Tập mã học sinh hợp lệ của lớp đang chọn — dùng để đối chiếu cột "Mã Học Sinh".
  // Ghi chú: `students` đã được API lọc theo lớp nên chỉ cần lấy id.
  const validStudentCodeSet = useMemo(
    () => new Set((students ?? []).map((st) => String(st.id ?? '').trim()).filter(Boolean)),
    [students],
  );

  /**
   * Tải file Excel mẫu `Mau_Import_BangDiem.xlsx` (sinh phía client bằng thư viện xlsx).
   * File mẫu dùng 2 học sinh thật của lớp (nếu đã tải được) để giáo viên thấy mã chuẩn.
   *
   * @returns {void}
   */
  function handleDownloadImportTemplate() {
    const ok = downloadGradebookImportTemplate(students);
    if (!ok) {
      setSaveMessage({ type: 'error', text: 'Không thể tạo file mẫu Excel. Vui lòng thử lại.' });
    }
  }

  /**
   * Nút "Import Excel": mở modal báo cáo + kích hoạt <input type="file"> ẨN để người dùng
   * chọn file ngay từ hộp thoại hệ điều hành (không lộ ô input thô ra giao diện).
   *
   * @returns {void}
   */
  function handleOpenImportModal() {
    if (isReadOnly) return;
    setImportBanner(null);
    // Reset kết quả lần import trước
    setImportFileName('');
    setImportSheetName('');
    setImportFatalError(null);
    setImportRowErrors([]);
    setImportParsedRows([]);
    setIsImportModalOpen(true);
    // Mở hộp chọn file của hệ điều hành (input bị ẩn bằng class 'hidden')
    importFileInputRef.current?.click();
  }

  /**
   * Kích hoạt lại hộp chọn file khi người dùng bấm "Chọn file khác" trong modal.
   *
   * @returns {void}
   */
  function handlePickImportFile() {
    if (importParsing) return;
    importFileInputRef.current?.click();
  }

  /**
   * Xử lý sự kiện chọn file: đọc → validate → lưu kết quả để modal hiển thị.
   * KHÔNG đổ dữ liệu vào lưới ở bước này — người dùng phải bấm "Đổ vào lưới điểm".
   *
   * @param {React.ChangeEvent<HTMLInputElement>} event - Sự kiện change của input file ẩn
   * @returns {Promise<void>}
   */
  async function handleImportFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setImportParsing(true);
    setImportFileName(file.name);
    setImportSheetName('');
    setImportFatalError(null);
    setImportRowErrors([]);
    setImportParsedRows([]);

    try {
      const result = await readGradebookImportFile(file, validStudentCodeSet);
      setImportSheetName(result.sheetName ?? '');
      if (result.fatal) {
        setImportFatalError(result.fatal);
      } else {
        setImportRowErrors(result.errors ?? []);
        // Chỉ nhận dòng khi TOÀN BỘ file hợp lệ 100% (validate trước khi đổ vào lưới)
        setImportParsedRows((result.errors ?? []).length === 0 ? (result.rows ?? []) : []);
      }
    } catch (err) {
      setImportFatalError(err?.message || 'Không thể đọc file Excel. Vui lòng kiểm tra lại file.');
    } finally {
      setImportParsing(false);
      // Reset value để có thể chọn lại ĐÚNG file vừa chọn (nếu không, onChange sẽ không bắn)
      if (importFileInputRef.current) importFileInputRef.current.value = '';
    }
  }

  /**
   * Đổ các dòng đã validate 100% vào `gradeMap` hiện có (KHÔNG gọi API lưu).
   * Sau khi đổ: tô sáng các ô đã thay đổi và yêu cầu người dùng bấm "Lưu điểm".
   *
   * @param {Array<{studentId:string, scores:Object}>} rows - Dòng import sạch từ modal
   * @param {string} sheetName - Tên sheet nguồn (chỉ để hiển thị lại trong thông báo)
   * @returns {void}
   */
  function handleApplyImportedRows(rows, sheetName) {
    if (!Array.isArray(rows) || rows.length === 0 || !importSubjectId) {
      setIsImportModalOpen(false);
      return;
    }

    const { next, changedKeys } = buildImportedGradeMap(gradeMap, rows, importSubjectId);
    setGradeMap(next);
    setImportedCellKeys(changedKeys);
    setEditingCell(null);
    setPendingValue('');
    setIsImportModalOpen(false);

    // Banner cảnh báo: dữ liệu mới chỉ nằm ở lưới, PHẢI bấm "Lưu điểm" mới ghi vào hệ thống
    setImportBanner({
      rows: rows.length,
      changed: changedKeys.length,
      subjectName: importSubjectName,
      sheetName: sheetName || IMPORT_DATA_SHEET_NAME,
    });
    setSaveMessage(null);
  }

  // ── Export ────────────────────────────────────────────────────────────────

  /**
   * Chuẩn hóa dữ liệu bảng điểm hiện tại của lớp thành các dòng dùng chung cho Excel/PDF.
   * @returns {Array<Array<string|number>>} Danh sách dòng gồm [STT, Mã HS, Họ tên, Môn, TBM, Xếp loại]
   */
  function buildGradeExportRows() {
    // Một dòng cho mỗi cặp học sinh và môn đang hiển thị để PDF vẫn vừa trang.
    return classStudents.flatMap((st, idx) => displaySubjects.map((subject) => {
      const entry = gradeMap[st.id]?.[subject.id];
      const avg = entry?.average ?? '—';
      const rank = isCommentSubject(subject)
        ? entry?.gradeLetter || '—'
        : typeof avg === 'number'
          ? (avg >= 9 ? 'Xuất sắc' : avg >= 8 ? 'Giỏi' : avg >= 6.5 ? 'Khá' : avg >= 5 ? 'Trung bình' : 'Yếu')
          : '—';
      return [idx + 1, st.id, st.name, subject.name, avg, rank];
    }));
  }

  /**
   * Xuất bảng điểm lớp hiện tại ra tệp Excel (.xlsx).
   */
  function handleExportExcel() {
    const className = selectedClass;
    const headers = ['STT', 'Mã HS', 'Họ tên', 'Môn', 'TBM Môn', 'Học lực'];
    const rows = buildGradeExportRows();
    exportToExcel(`BangDiem_${className}_${selectedSemester}`, `Lớp ${className}`, headers, rows);
  }

  /**
   * Mở cửa sổ xem trước và xuất bảng điểm lớp hiện tại ra PDF khổ A4.
   */
  function handleExportPDF() {
    const className = selectedClass;
    const subjectName = selectedSubject === 'ALL' ? 'Tất cả các môn' : subjects.find((s) => s.id === selectedSubject)?.name || '';
    const headers = ['STT', 'Mã Học Sinh', 'Họ và Tên', 'Môn', 'Điểm Trung Bình', 'Xếp Loại'];
    const rows = buildGradeExportRows();
    exportToPDF(
      `BẢNG ĐIỂM TỔNG HỢP LỚP ${className}`,
      `Môn: ${subjectName} | ${selectedSemester} - Năm học ${schoolYear}`,
      headers, rows
    );
  }

  function handleRequestUnlockSubmit(e) {
    e.preventDefault();
    if (!unlockReason.trim()) return;
    setSubmittingUnlock(true);
    requestUnlock({
      classId:    selectedClass,
      className:  selectedClass,
      gvcnName:   user?.fullName || user?.full_name || '',
      semester:   selectedSemester,
      schoolYear,
      reason:     unlockReason,
    })
      .then(() => {
        setSubmittingUnlock(false);
        setIsUnlockModalOpen(false);
        setUnlockReason('');
        setUnlockSentBanner(true);
        setSaveMessage({ type: 'success', text: 'Đã gửi đơn xin mở khóa sổ điểm tới Ban Giám Hiệu phê duyệt thành công! Vui lòng chờ BGH xử lý.' });
      })
      .catch((err) => {
        setSubmittingUnlock(false);
        setSaveMessage({ type: 'error', text: err.message || 'Gửi đơn thất bại. Vui lòng thử lại.' });
      });
  }

  async function handleSubmitClosure() {
    setIsClosureSubmitting(true);
    try {
      const result = await submitClosure({
        classId:    selectedClass,
        className:  selectedClass,
        gvcnName:   user?.fullName || user?.full_name || '',
        semester:   selectedSemester,
        schoolYear,
      });
      setClosureStatus(result);
      setIsClosureModalOpen(false);
      setSaveMessage({ type: 'success', text: 'Chốt sổ điểm thành công! Sổ điểm đã được gửi cho Ban Giám Hiệu ký duyệt.' });
    } catch (err) {
      setSaveMessage({ type: 'error', text: err.message || 'Chốt sổ điểm thất bại. Vui lòng thử lại.' });
    } finally {
      setIsClosureSubmitting(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const totalCols = 2 + displaySubjects.length * (COL_GROUPS.reduce((s, g) => s + MAX_COLS[g.key], 0) + 1);

  return (
    <div className="space-y-6">

      {/* ── Page header ── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-headline-md font-semibold text-[#0b1c30]">Sổ điểm</h1>
          <p className="text-body-sm text-[#64748b] mt-0.5">
            {isReadOnly ? 'Xem bảng điểm học sinh theo lớp và môn học' : 'Nhập và quản lý điểm số học sinh theo buổi học'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isReadOnly && role === ROLES.BGH && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#fff7ed] text-[#c2410c] border border-[#fdba74] text-label-sm font-medium">
              <span className="material-symbols-outlined text-[16px]">visibility</span>
              Chế độ xem (BGH)
            </span>
          )}
          {isGVCN && !closureStatus && (
            <button type="button" onClick={() => setIsClosureModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-body-sm font-medium transition-all">
              <span className="material-symbols-outlined text-[18px]">lock</span>
              Chốt sổ điểm
            </button>
          )}
          {!isReadOnly && (
            <button type="button" onClick={() => setIsUnlockModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#fff7ed] hover:bg-[#ffedd5] text-[#c2410c] border border-[#fdba74] text-body-sm font-medium transition-all">
              <span className="material-symbols-outlined text-[18px]">lock_open</span>
              Xin mở khóa / Phúc khảo
            </button>
          )}
          {isGVCN && isReadOnly && closureStatus && (
            <button type="button" onClick={() => setIsUnlockModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#fff7ed] hover:bg-[#ffedd5] text-[#c2410c] border border-[#fdba74] text-body-sm font-medium transition-all">
              <span className="material-symbols-outlined text-[18px]">lock_open</span>
              Xin mở khóa
            </button>
          )}
          {/* KAN-163: Nút mở Modal Duyệt Đơn Phúc Khảo Điểm (BGH / GVCN / GV) */}
          <button
            type="button"
            onClick={() => setIsReviewModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#fefce8] hover:bg-[#fef9c3] text-[#a16207] border border-[#fde047] text-body-sm font-medium transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">rate_review</span>
            Duyệt phúc khảo
          </button>
          {/* KAN-159: Tải file mẫu + Import Excel (chỉ hiện với người được sửa điểm) */}
          {!isReadOnly && (
            <>
              <button type="button" onClick={handleDownloadImportTemplate} disabled={loading}
                title="Tải file Excel mẫu để nhập điểm"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#f5f3ff] hover:bg-[#ede9fe] text-[#7c3aed] border border-[#ddd6fe] text-body-sm font-medium transition-all disabled:opacity-50">
                <span className="material-symbols-outlined text-[18px]">download</span>
                Tải file mẫu Excel
              </button>
              <button type="button" onClick={handleOpenImportModal} disabled={loading}
                title="Nhập bảng điểm từ file Excel (.xlsx, .xls)"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#eff6ff] hover:bg-[#dbeafe] text-[#0369a1] border border-[#bae6fd] text-body-sm font-medium transition-all disabled:opacity-50">
                <span className="material-symbols-outlined text-[18px]">upload</span>
                Import Excel
              </button>
            </>
          )}
          <button type="button" onClick={handleExportExcel} disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#f0fdf4] hover:bg-[#dcfce7] text-[#15803d] border border-[#86efac] text-body-sm font-medium transition-all disabled:opacity-50">
            <span className="material-symbols-outlined text-[18px]">table_chart</span>
            Xuất Excel
          </button>
          <button type="button" onClick={handleExportPDF} disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#eff4ff] hover:bg-[#dbeafe] text-[#1d4ed8] border border-[#bfdbfe] text-body-sm font-medium transition-all disabled:opacity-50">
            <span className="material-symbols-outlined text-[18px]">picture_as_pdf</span>
            Xuất PDF
          </button>
        </div>
      </div>

      {/* ── Thanh Tab: Bảng điểm HK | Tổng kết cả năm TT22 | Đơn phúc khảo ── */}
      <div className="flex border-b border-[#e2e8f0] bg-white rounded-t-xl px-4 pt-1 gap-1 overflow-x-auto">
        {[
          { key: 'semester', icon: 'grid_on', label: 'Bảng điểm học kỳ' },
          { key: 'annual', icon: 'analytics', label: 'Tổng kết cả năm (TT22)' },
          { key: 'reviews', icon: 'rate_review', label: `Đơn phúc khảo${reviewRequests.length > 0 ? ` (${reviewRequests.length})` : ''}` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-3 text-[13px] font-semibold border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === tab.key
                ? 'border-[#004ac6] text-[#004ac6]'
                : 'border-transparent text-[#64748b] hover:text-[#0f172a]'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab Tổng kết cả năm Thông tư 22 ── */}
      {activeTab === 'annual' && (
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-body-md font-semibold text-[#0f172a]">
                Tổng kết cả năm lớp {selectedClass || '—'} (2024-2025)
              </h2>
              <p className="text-label-sm text-[#64748b]">
                Công thức Thông tư 22: ĐTB cả năm = (HK1 + 2 × HK2) / 3
              </p>
            </div>
            <button
              type="button"
              onClick={loadAnnualSummary}
              disabled={annualLoading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium text-[#475569] bg-[#f1f5f9] border border-[#e2e8f0] hover:bg-[#e2e8f0] transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              Làm mới
            </button>
          </div>
          {annualError && (
            <div className="m-4 p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-body-sm" role="alert">
              {annualError}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-body-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                  <th className="px-4 py-2.5 text-left text-label-sm font-semibold text-[#475569]">Mã HS</th>
                  <th className="px-4 py-2.5 text-left text-label-sm font-semibold text-[#475569]">Họ tên</th>
                  <th className="px-4 py-2.5 text-center text-label-sm font-semibold text-[#475569]">ĐTB cả năm</th>
                  <th className="px-4 py-2.5 text-center text-label-sm font-semibold text-[#475569]">Xếp loại TT22</th>
                  <th className="px-4 py-2.5 text-left text-label-sm font-semibold text-[#475569]">Chi tiết môn</th>
                </tr>
              </thead>
              <tbody>
                {annualLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-[#64748b]">Đang tải bảng tổng kết cả năm...</td>
                  </tr>
                ) : annualSummary.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-[#94a3b8]">Chưa có dữ liệu tổng kết cả năm cho lớp này.</td>
                  </tr>
                ) : annualSummary.map((st) => (
                  <tr key={st.studentCode} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc]">
                    <td className="px-4 py-2.5 font-mono text-[#004ac6] font-semibold whitespace-nowrap">{st.studentCode}</td>
                    <td className="px-4 py-2.5 text-[#0f172a] font-medium whitespace-nowrap">{st.studentName}</td>
                    <td className="px-4 py-2.5 text-center font-bold text-[#0f172a]">
                      {st.annualGpa != null ? Number(st.annualGpa).toFixed(1) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-center whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm font-medium bg-[#eff4ff] text-[#1d4ed8] border border-[#bfdbfe]">
                        {st.tt22Rank || 'Chưa xếp loại'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-[#475569]">
                      {(st.subjects || []).map((s) => (
                        <span key={s.subjectName} className="inline-block mr-3 whitespace-nowrap">
                          <strong>{s.subjectName}:</strong>{' '}
                          {s.evaluationMode === 'COMMENT'
                            ? (s.annualResult || '—')
                            : (s.annualScore != null ? Number(s.annualScore).toFixed(1) : '—')}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Tab Danh sách đơn phúc khảo điểm (PENDING) ── */}
      {activeTab === 'reviews' && (
        <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-body-md font-semibold text-[#0f172a]">Danh sách đơn phúc khảo điểm</h2>
              <p className="text-label-sm text-[#64748b]">Các đơn đang chờ giáo viên / BGH xem xét (PENDING)</p>
            </div>
            <button
              type="button"
              onClick={loadReviewRequests}
              disabled={reviewLoading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium text-[#475569] bg-[#f1f5f9] border border-[#e2e8f0] hover:bg-[#e2e8f0] transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              Làm mới
            </button>
          </div>
          {reviewError && (
            <div className="m-4 p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-body-sm" role="alert">
              {reviewError}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-body-sm">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                  <th className="px-4 py-2.5 text-left text-label-sm font-semibold text-[#475569]">Mã HS</th>
                  <th className="px-4 py-2.5 text-left text-label-sm font-semibold text-[#475569]">Môn học</th>
                  <th className="px-4 py-2.5 text-center text-label-sm font-semibold text-[#475569]">Học kỳ</th>
                  <th className="px-4 py-2.5 text-center text-label-sm font-semibold text-[#475569]">Điểm hiện tại</th>
                  <th className="px-4 py-2.5 text-left text-label-sm font-semibold text-[#475569]">Lý do phúc khảo</th>
                  <th className="px-4 py-2.5 text-center text-label-sm font-semibold text-[#475569]">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {reviewLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#64748b]">Đang tải danh sách đơn phúc khảo...</td>
                  </tr>
                ) : reviewRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#94a3b8]">Không có đơn phúc khảo nào đang chờ duyệt.</td>
                  </tr>
                ) : reviewRequests.map((req, idx) => (
                  <tr key={req.id ?? `${req.studentCode}-${idx}`} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc]">
                    <td className="px-4 py-2.5 font-mono text-[#004ac6] font-semibold whitespace-nowrap">{req.studentCode || req.student_code || '—'}</td>
                    <td className="px-4 py-2.5 text-[#0f172a] font-medium whitespace-nowrap">{req.subjectName || req.subject_name || '—'}</td>
                    <td className="px-4 py-2.5 text-center whitespace-nowrap">{req.semester || '—'}</td>
                    <td className="px-4 py-2.5 text-center font-semibold">{req.currentScore ?? req.current_score ?? '—'}</td>
                    <td className="px-4 py-2.5 text-[#475569]">{req.reason || '—'}</td>
                    <td className="px-4 py-2.5 text-center whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm font-medium bg-[#fff7ed] text-[#c2410c] border border-[#fdba74]">
                        {req.status || 'PENDING'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Error Banner ── */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="alert">
          <span className="material-symbols-outlined text-[20px]">error</span>
          <p className="text-body-sm font-medium flex-1">{error}</p>
          <button className="text-label-sm underline" onClick={() => setReloadKey((key) => key + 1)}>
            Thử lại
          </button>
        </div>
      )}

      {/* ── Closure Banner ── */}
      {closureStatus?.status === 'submitted' && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef9c3] border border-[#fde68a] text-[#854d0e]" role="status">
          <span className="material-symbols-outlined text-[20px]">lock</span>
          <p className="text-body-sm font-medium flex-1">
            Sổ điểm đã chốt – chỉ xem.{' '}
            <span className="font-normal">Chờ BGH ký duyệt.</span>
          </p>
        </div>
      )}
      {closureStatus?.status === 'locked' && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c]" role="status">
          <span className="material-symbols-outlined text-[20px]">lock</span>
          <p className="text-body-sm font-medium flex-1">Sổ điểm đã chốt – chỉ xem.</p>
        </div>
      )}
      {/* Banner chờ BGH duyệt mở khóa */}
      {isGVCN && unlockSentBanner && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-[#eff4ff] border border-[#bfdbfe] text-[#1d4ed8]" role="status">
          <span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span>
          <p className="text-body-sm font-medium flex-1">
            Đã gửi đơn xin mở khóa – đang chờ BGH phê duyệt.
            <span className="font-normal"> Trang sẽ tự động cập nhật khi được duyệt.</span>
          </p>
        </div>
      )}
      {/* ── KAN-159: Banner kết quả import — nhắc người dùng bấm "Lưu điểm" ── */}
      {importBanner && !isReadOnly && (
        <div className="flex items-start gap-3 p-4 rounded-lg bg-[#fffbeb] border border-[#fcd34d] text-[#92400e]" role="status">
          <span className="material-symbols-outlined text-[20px] mt-0.5">upload_file</span>
          <div className="flex-1 text-body-sm">
            <p className="font-semibold">
              Đã đổ {importBanner.rows} dòng từ file “{importBanner.sheetName}” vào lưới điểm môn {importBanner.subjectName}.
            </p>
            <p className="mt-0.5 text-label-sm">
              {importBanner.changed > 0
                ? <>Có <strong>{importBanner.changed} ô</strong> thay đổi (đang được tô viền vàng). </>
                : <>Không có ô nào thay đổi so với dữ liệu hiện tại. </>}
              Dữ liệu <strong>chưa được ghi vào hệ thống</strong> — bấm nút <strong>Lưu điểm</strong> bên dưới để hoàn tất.
            </p>
          </div>
          <button type="button" onClick={() => setImportBanner(null)}
            className="p-1 rounded-md text-[#92400e] hover:bg-[#fef3c7] transition-colors"
            aria-label="Đóng thông báo import">
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      {/* ── Filter toolbar ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 p-4">
        <div className="flex flex-wrap gap-4 items-end">
          {/* Class selector */}
          <div className="flex flex-col gap-1.5 min-w-[150px]">
            <label className="text-label-sm font-medium text-[#434655]">
              <span className="material-symbols-outlined text-[14px] align-middle mr-1">groups</span>Lớp học
            </label>
            {isGVCN ? (
              // GVCN: chip read-only, không có dropdown
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#eff4ff] text-[#004ac6] border border-[#c3c6d7] text-body-sm font-semibold">
                <span className="material-symbols-outlined text-[16px]">lock</span>
                {selectedClass || user?.className || 'Chưa phân công'}
              </span>
            ) : (
              // BGH và các role khác: dropdown như cũ
              <select value={isGV && loadedTeacherTerm !== teacherTerm ? '' : selectedClass} aria-label="Lớp học"
                disabled={isGV && loadedTeacherTerm !== teacherTerm}
                onChange={(e) => { setSelectedClass(e.target.value); setSelectedSubject('ALL'); }}
                className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all">
                {(classes.length === 0 || (isGV && loadedTeacherTerm !== teacherTerm)) &&
                  <option value="">{error && isGV ? 'Chưa có lớp được giao' : 'Đang tải...'}</option>}
                {(!isGV || loadedTeacherTerm === teacherTerm) && classes.map((cls) => <option key={cls.id} value={cls.id}>{cls.name}</option>)}
              </select>
            )}
          </div>

          {/* Subject selector */}
          <div className="flex flex-col gap-1.5 min-w-[170px]">
            <label className="text-label-sm font-medium text-[#434655]">
              <span className="material-symbols-outlined text-[14px] align-middle mr-1">menu_book</span>Môn học
            </label>
            <select value={isGV && !teacherScopeReady ? 'ALL' : selectedSubject} aria-label="Môn học"
              disabled={isGV && (!teacherScopeReady || !subjects.length)}
              onChange={(e) => {
                setSelectedSubject(e.target.value);
                setEditingCell(null);
                setSaveMessage(null);
                // Đổi môn → dấu "ô vừa import" không còn ý nghĩa (dữ liệu vẫn giữ trong gradeMap)
                setImportedCellKeys([]);
                setImportBanner(null);
              }}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all">
              {isGV ? (!teacherScopeReady || !subjects.length) && <option value="ALL">Chưa có môn khả dụng</option>
                : <option value="ALL">Tất cả môn</option>}
              {(!isGV || teacherScopeReady) && subjects.filter((sub, idx, arr) => {
                const norm = String(sub.name || '').trim().toLowerCase().replace(/^toán học$/, 'toán');
                return arr.findIndex((x) => String(x.name || '').trim().toLowerCase().replace(/^toán học$/, 'toán') === norm) === idx;
              }).map((sub) => <option key={sub.id} value={sub.id}>{sub.name}</option>)}
            </select>
          </div>

          {/* Semester selector */}
          <div className="flex flex-col gap-1.5 min-w-[140px]">
            <label className="text-label-sm font-medium text-[#434655]">
              <span className="material-symbols-outlined text-[14px] align-middle mr-1">date_range</span>Học kỳ
            </label>
            <select value={selectedSemester} aria-label="Học kỳ"
              onChange={(e) => {
                selectSemester({ semester: e.target.value, schoolYear });
                setEditingCell(null);
                setSaveMessage(null);
                // Đổi học kỳ → lưới sẽ tải lại từ server, dấu "ô vừa import" không còn hiệu lực
                setImportedCellKeys([]);
                setImportBanner(null);
              }}
              className="border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-md text-[#0b1c30] bg-white focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 transition-all">
              <option value="HK1">Học kỳ 1</option>
              <option value="HK2">Học kỳ 2</option>
            </select>
          </div>

          {/* Info chip */}
          <div className="flex items-end pb-0.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#eff4ff] text-[#004ac6] border border-[#c3c6d7] text-body-sm font-medium">
              <span className="material-symbols-outlined text-[16px]">info</span>
              {loading ? 'Đang tải...' : `${classStudents.length} học sinh · Năm học ${schoolYear}`}
            </span>
          </div>
        </div>
      </div>

      {/* ── Spreadsheet table ── */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-elevation-1 overflow-hidden">
        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-[#f1f5f9] bg-[#f8f9ff]">
          <span className="text-label-sm text-[#64748b] font-medium">Chú thích:</span>
          <span className="inline-flex items-center gap-1.5 text-label-sm">
            <span className="w-3 h-3 rounded bg-[#fef2f2] border border-[#fca5a5] inline-block" />
            <span className="text-[#dc2626] font-medium">Dưới 5.0</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-label-sm">
            <span className="w-3 h-3 rounded bg-[#f0fdf4] border border-[#86efac] inline-block" />
            <span className="text-[#16a34a]">Từ 8.0 trở lên</span>
          </span>
          {!isReadOnly && importedCellKeys.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-label-sm">
              <span className="w-3 h-3 rounded bg-white border-2 border-[#f59e0b] inline-block" />
              <span className="text-[#92400e]">Vừa import – cần Lưu</span>
            </span>
          )}
          {!isReadOnly && (
            <span className="ml-auto inline-flex items-center gap-1 text-label-sm text-[#64748b]">
              <span className="material-symbols-outlined text-[14px]">edit</span>
              Nhấn vào ô điểm để chỉnh sửa
            </span>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {displaySubjects.length === 0 && !loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-[#94a3b8]">
              <span className="material-symbols-outlined text-[48px] mb-3">grade</span>
              <p className="text-body-md font-medium">Không có dữ liệu điểm</p>
              <p className="text-body-sm mt-1">Chưa có điểm nào được nhập cho lớp và học kỳ đã chọn.</p>
            </div>
          ) : (
            <table className="min-w-full border-collapse text-body-sm">
              <thead>
                {/* Row 1: Group headers */}
                <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                  <th rowSpan={2} scope="col"
                    className="sticky left-0 z-20 bg-[#f8fafc] border-r border-[#e2e8f0] w-12 min-w-[3rem] px-3 py-3 text-center text-label-sm font-semibold text-[#475569] uppercase tracking-wide align-middle">
                    STT
                  </th>
                  <th rowSpan={2} scope="col"
                    className="sticky left-12 z-20 bg-[#f8fafc] border-r border-[#e2e8f0] min-w-[160px] px-4 py-3 text-left text-label-sm font-semibold text-[#475569] uppercase tracking-wide align-middle">
                    Học sinh
                  </th>
                  {displaySubjects.map((sub) => (
                    <React.Fragment key={sub.id}>
                      {COL_GROUPS.map((group) => (
                        <th key={`${sub.id}_${group.key}_head`} colSpan={MAX_COLS[group.key]} scope="colgroup"
                          className={`px-2 py-2 text-center text-label-sm font-semibold uppercase tracking-wide border-l border-[#e2e8f0] ${group.color} ${group.textColor}`}>
                          {group.label}
                          <span className="block text-[10px] font-normal opacity-70 normal-case tracking-normal">{group.subLabel}</span>
                        </th>
                      ))}
                      <th key={`${sub.id}_avg_head`} scope="col"
                        className="px-3 py-2 text-center text-label-sm font-semibold text-[#475569] uppercase tracking-wide bg-[#f1f5f9] border-l border-[#e2e8f0]"
                        style={{ minWidth: '5.5rem' }}>
                        Tổng
                      </th>
                    </React.Fragment>
                  ))}
                  {/* G17 header — cột nút Tính GPA */}
                  {(role === ROLES.BGH || role === ROLES.GVCN) && (
                    <th rowSpan={2} scope="col"
                      className="sticky right-0 z-20 bg-[#f8fafc] border-l border-[#e2e8f0] px-2 py-2 text-center text-[11px] font-semibold text-[#2563eb] uppercase tracking-wide align-middle"
                      title="Tính lại GPA theo Thông tư 22 (PBI-48)"
                      style={{ minWidth: '3rem' }}>
                      GPA
                    </th>
                  )}
                </tr>
                {/* Row 2: Sub-column headers */}
                <tr className="bg-[#f8fafc] border-b border-[#e2e8f0]">
                  {displaySubjects.map((sub) => (
                    <React.Fragment key={sub.id}>
                      {COL_GROUPS.map((group) =>
                        Array.from({ length: MAX_COLS[group.key] }, (_, i) => (
                          <th key={`${sub.id}_${group.key}_${i}`} scope="col"
                            className={`px-2 py-1.5 text-center text-[11px] font-medium text-[#64748b] border-l border-[#e2e8f0] min-w-[3.5rem] ${group.color}`}>
                            <span className="block font-semibold text-[10px] text-[#94a3b8] uppercase">{sub.name}</span>
                            Lần {i + 1}
                          </th>
                        ))
                      )}
                      <th key={`${sub.id}_avg_sub`} scope="col"
                        className="px-3 py-1.5 text-center text-[11px] font-semibold text-[#475569] bg-[#f1f5f9] border-l border-[#e2e8f0]"
                        style={{ minWidth: '5.5rem' }}>
                        <span className="block text-[10px] text-[#94a3b8] font-medium uppercase">{sub.name}</span>
                        {selectedSemester}
                      </th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-[#f1f5f9]">
                {loading ? (
                  [...Array(4)].map((_, i) => <SkeletonRow key={i} cols={totalCols} />)
                ) : classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={totalCols} className="px-5 py-10 text-center text-body-md text-[#64748b]">
                      Không có học sinh trong lớp này.
                    </td>
                  </tr>
                ) : (
                  classStudents.map((student, rowIdx) => (
                    <tr key={student.id} className="hover:bg-[#f8fafc] transition-colors group">
                      {/* STT sticky */}
                      <td className="sticky left-0 z-10 bg-white group-hover:bg-[#f8fafc] border-r border-[#e2e8f0] w-12 px-3 py-2.5 text-center text-body-sm text-[#94a3b8] transition-colors">
                        {rowIdx + 1}
                      </td>
                      {/* Name sticky */}
                      <td className="sticky left-12 z-10 bg-white group-hover:bg-[#f8fafc] border-r border-[#e2e8f0] min-w-[160px] px-4 py-2.5 transition-colors">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex-none w-7 h-7 rounded-full bg-gradient-to-br from-[#c3c6d7] to-[#dce9ff] flex items-center justify-center text-[#565e74] text-label-sm font-semibold select-none">
                            {rowIdx + 1}
                          </div>
                          <div className="min-w-0">
                            <p className="text-body-sm font-medium text-[#0b1c30] truncate">{student.name}</p>
                            <p className="text-[11px] text-[#94a3b8]">{student.id}</p>
                          </div>
                        </div>
                      </td>

                      {/* Grade cells */}
                      {displaySubjects.map((sub) => {
                        const rowKey = `${student.id}__${sub.id}`;
                        const entry  = gradeMap[student.id]?.[sub.id];
                        const isComment = isCommentSubject(sub);
                        const totalScoreCols = COL_GROUPS.reduce((acc, g) => acc + MAX_COLS[g.key], 0);

                        if (isComment) {
                          const commentVal = ['Đ', 'CĐ'].includes(entry?.gradeLetter) ? entry.gradeLetter : '';
                          return (
                            <React.Fragment key={`${sub.id}_comment_row`}>
                              <td
                                colSpan={totalScoreCols}
                                className="px-3 py-1.5 text-center border-l border-[#f1f5f9] bg-[#f8fafc] text-xs text-[#64748b] italic"
                              >
                                Môn đánh giá bằng nhận xét (Thông tư 22 — không tính ĐTBmhk)
                              </td>
                              <td
                                key={`${sub.id}_avg_cell`}
                                className="px-2 py-1.5 text-center bg-[#f8fafc] border-l border-[#e2e8f0]"
                                style={{ minWidth: '5.5rem' }}
                              >
                                {(isReadOnly || entry?.status === 'LOCKED') ? (
                                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                    commentVal === 'Đ'
                                      ? 'bg-[#f0fdf4] text-[#15803d] border border-[#86efac]'
                                      : commentVal === 'CĐ'
                                        ? 'bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]'
                                        : 'bg-[#f1f5f9] text-[#64748b]'
                                  }`}>
                                    {commentVal || '—'}
                                  </span>
                                ) : (
                                  <select
                                    value={commentVal}
                                    onChange={(e) => {
                                      const nextVal = e.target.value;
                                      setGradeMap((prev) => {
                                        const next = deepCopyMap(prev);
                                        if (!next[student.id]) next[student.id] = {};
                                        if (!next[student.id][sub.id]) {
                                          next[student.id][sub.id] = { oral: [null, null], test15min: [null, null], test45min: [null, null], semester: null, average: null, gradeLetter: '' };
                                        }
                                        next[student.id][sub.id].gradeLetter = nextVal;
                                        next[student.id][sub.id].average = null;
                                        return next;
                                      });
                                    }}
                                    className="border border-[#cbd5e1] rounded-md px-2 py-1 text-xs font-semibold bg-white text-[#0f172a] focus:outline-none focus:border-[#004ac6]"
                                  >
                                    <option value="">— Chọn —</option>
                                    <option value="Đ">Đ (Đạt)</option>
                                    <option value="CĐ">CĐ (Chưa đạt)</option>
                                  </select>
                                )}
                              </td>
                            </React.Fragment>
                          );
                        }

                        return (
                          <React.Fragment key={sub.id}>
                            {COL_GROUPS.map((group) =>
                              Array.from({ length: MAX_COLS[group.key] }, (_, i) => {
                                const col = group.key === 'semester' ? 'semester' : `${group.key}.${i}`;
                                const rawVal = getCellValueFromEntry(entry, group.key, i);
                                const isThisCellEditing = editingCell?.rowKey === rowKey && editingCell?.col === col;
                                const displayValue = isThisCellEditing ? pendingValue : rawVal;
                                // KAN-159: ô vừa được import → tô viền vàng để người dùng biết cần bấm Lưu
                                const isImportedCell = importedCellKeys.includes(`${rowKey}__${col}`);
                                return (
                                  <td key={`${sub.id}_${group.key}_${i}_cell`}
                                    className={`px-1 py-1.5 text-center border-l border-[#f1f5f9] ${group.color.replace('bg-', 'bg-opacity-30 bg-')} ${isImportedCell ? 'ring-2 ring-inset ring-[#f59e0b]' : ''}`}
                                    style={{ minWidth: '3.5rem' }}>
                                    <GradeCell
                                      value={displayValue}
                                      rowKey={rowKey}
                                      col={col}
                                      isEditing={isThisCellEditing}
                                      isReadOnly={isReadOnly || entry?.status === 'LOCKED'}
                                      onStartEdit={handleStartEdit}
                                      onValueChange={setPendingValue}
                                      onBlur={handleCellBlur}
                                    />
                                  </td>
                                );
                              })
                            )}
                            {/* Average column */}
                            <td key={`${sub.id}_avg_cell`}
                              className="px-2 py-1.5 text-center bg-[#f8fafc] border-l border-[#e2e8f0]"
                              style={{ minWidth: '5.5rem' }}>
                              <div className={`w-full flex items-center justify-center px-2 py-1.5 rounded text-body-sm font-semibold ${gradeColorClass(entry?.average ?? null)}`}
                                style={{ fontVariantNumeric: 'tabular-nums' }}>
                                {fmtScore(entry?.average ?? null)}
                              </div>
                            </td>
                          </React.Fragment>
                        );
                      })}
                      {/* G17 — Nút Tính lại GPA (PBI-48 / KAN-165) — hiện ở cuối mỗi dòng */}
                      {(role === ROLES.BGH || role === ROLES.GVCN) && (
                        <td className="px-2 py-1.5 text-center border-l border-[#f1f5f9] sticky right-0 bg-white z-10" style={{ minWidth: '3rem' }}>
                          {gpaCalcState[student.id] === 'loading' ? (
                            <span className="material-symbols-outlined text-[18px] text-[#2563eb] animate-spin" aria-label="Đang tính GPA">progress_activity</span>
                          ) : gpaCalcState[student.id] === 'done' ? (
                            <span className="material-symbols-outlined text-[18px] text-[#15803d]" aria-label="Tính GPA thành công">check_circle</span>
                          ) : gpaCalcState[student.id] === 'error' ? (
                            <span className="material-symbols-outlined text-[18px] text-[#dc2626]" aria-label="Lỗi tính GPA">error</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRecalcGPA(student.id)}
                              title={`Tính lại GPA cho ${student.name} (PBI-48)`}
                              className="p-1 rounded hover:bg-[#eff4ff] text-[#64748b] hover:text-[#2563eb] transition-colors"
                              aria-label={`Tính lại GPA cho ${student.name}`}
                            >
                              <span className="material-symbols-outlined text-[18px]">calculate</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── Footer: save button + G16 Gửi phiếu điểm + G17 banner ── */}
      {!isReadOnly && (
        <div className="flex flex-col gap-3 pb-4">
          {/* Toast kết quả gửi email (G16) */}
          {emailResult && (
            <div className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border text-[13px] font-medium ${
              emailResult.type === 'success'
                ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]'
                : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
            }`} role="status">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {emailResult.type === 'success' ? 'mark_email_read' : 'error'}
              </span>
              {emailResult.text}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            {/* Toast lưu điểm */}
            <div className="min-h-[28px]">
              {saveMessage && (
                <p role="status"
                  className={`flex items-center gap-1.5 text-body-sm font-medium ${saveMessage.type === 'success' ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>
                  <span className="material-symbols-outlined text-[18px]">
                    {saveMessage.type === 'success' ? 'check_circle' : 'error'}
                  </span>
                  {saveMessage.text}
                </p>
              )}
            </div>

            {/* Nhóm nút hành động */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* G16 — Gửi phiếu điểm qua email (chỉ BGH và GVCN) */}
              {(role === ROLES.BGH || role === ROLES.GVCN) && selectedClass && (
                <button
                  type="button"
                  onClick={handleSendReportEmail}
                  disabled={isSendingEmail || loading || classStudents.length === 0}
                  title="Gửi phiếu điểm cho toàn bộ phụ huynh trong lớp qua Gmail (PBI-52)"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#f0fdf4] border border-[#bbf7d0] hover:bg-[#dcfce7] disabled:opacity-60 disabled:cursor-not-allowed text-[#15803d] font-semibold text-body-md transition-all"
                >
                  {isSendingEmail ? (
                    <><span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span>Đang gửi...</>
                  ) : (
                    <><span className="material-symbols-outlined text-[20px]">forward_to_inbox</span>Gửi phiếu điểm</>
                  )}
                </button>
              )}

              {/* PBI-103 — Gợi ý lời phê học bạ bằng Groq AI */}
              {!isReadOnly && classStudents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsCommentModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#eff6ff] border border-[#bfdbfe] hover:bg-[#dbeafe] text-[#1d4ed8] font-semibold text-body-md transition-all"
                >
                  <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
                  Lời phê AI
                </button>
              )}

              {/* Nút Lưu điểm */}
              <button type="button" onClick={handleSave}
                disabled={isSaving || loading || classStudents.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#004ac6] hover:bg-[#003ea8] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-body-md shadow-elevation-2 transition-all">
                {isSaving ? (
                  <><span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span>Đang lưu...</>
                ) : (
                  <><span className="material-symbols-outlined text-[20px]">save</span>Lưu điểm</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Lời phê Học bạ Groq AI (PBI-103) ── */}
      <Modal
        isOpen={isCommentModalOpen}
        onClose={() => setIsCommentModalOpen(false)}
        title={`Nhận xét & Gợi ý Lời phê AI — Lớp ${selectedClass}`}
        size="lg"
      >
        <div className="space-y-3">
          <p className="text-body-sm text-[#64748b]">
            Nhấn <strong>Gợi ý AI</strong> để tạo nhanh nhận xét theo Thông tư 22, sau đó bấm <strong>Lưu điểm</strong> để lưu cột <code>teacher_comment</code> xuống CSDL.
          </p>
          <div className="max-h-96 overflow-y-auto divide-y divide-[#e2e8f0] border border-[#e2e8f0] rounded-lg">
            {classStudents.map((st) => {
              const targetSub = subjects[0];
              if (!targetSub) return null;
              const entry = gradeMap[st.id]?.[targetSub.id] || {};
              const key = `${st.id}:${targetSub.id}`;
              return (
                <div key={st.id} className="p-3 bg-white space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-body-sm font-semibold text-[#0f172a]">
                      {st.name} ({st.id}) · {targetSub.name || targetSub.id} {entry.average != null ? `— ĐTB: ${entry.average}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSuggestComment(st, targetSub)}
                      disabled={aiCommentLoadingId === key}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eff6ff] border border-[#bfdbfe] text-[#1d4ed8] text-label-sm font-semibold hover:bg-[#dbeafe] disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
                      {aiCommentLoadingId === key ? 'Đang tạo...' : 'Gợi ý AI'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={entry.teacherComment || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setGradeMap((prev) => {
                        const next = { ...prev };
                        next[st.id] = { ...(next[st.id] || {}) };
                        next[st.id][targetSub.id] = {
                          ...(next[st.id][targetSub.id] || {
                            oral: [null, null], test15min: [null, null], test45min: [null, null], semester: null, average: null, gradeLetter: '',
                          }),
                          teacherComment: val,
                        };
                        return next;
                      });
                    }}
                    placeholder="Nhập hoặc bấm Gợi ý AI để điền lời phê..."
                    className="w-full border border-[#cbd5e1] rounded-lg px-3 py-1.5 text-body-sm text-[#0f172a] focus:outline-none focus:border-[#2563eb]"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* ── Modal xác nhận chốt sổ điểm ── */}
      <Modal
        isOpen={isClosureModalOpen}
        onClose={() => !isClosureSubmitting && setIsClosureModalOpen(false)}
        title="Xác nhận chốt sổ điểm"
        size="sm"
      >
        <div className="flex flex-col items-center text-center gap-4 py-2">
          <div className="w-14 h-14 rounded-full bg-[#fff7ed] flex items-center justify-center">
            <span className="material-symbols-outlined text-[32px] text-[#f59e0b]" aria-hidden="true">lock</span>
          </div>
          <div className="space-y-2">
            <p className="text-body-md font-semibold text-[#0f172a]">Chốt sổ điểm lớp {selectedClass}</p>
            <p className="text-body-sm text-[#64748b] leading-relaxed">
              Sau khi chốt sổ, <strong className="text-[#0b1c30]">điểm sẽ không thể chỉnh sửa</strong> trừ khi BGH duyệt đơn mở khóa.
              Hành động này sẽ gửi sổ điểm tới Ban Giám Hiệu để ký duyệt.
            </p>
          </div>
          <div className="flex gap-3 w-full pt-2 border-t border-[#f1f5f9]">
            <button type="button" onClick={() => setIsClosureModalOpen(false)} disabled={isClosureSubmitting}
              className="flex-1 px-4 py-2.5 rounded-lg border border-[#e2e8f0] text-[#475569] text-body-sm font-medium hover:bg-[#f8fafc] disabled:opacity-60 transition-colors">
              Hủy
            </button>
            <button type="button" onClick={handleSubmitClosure} disabled={isClosureSubmitting}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] disabled:opacity-60 disabled:cursor-not-allowed text-white text-body-sm font-semibold transition-all">
              {isClosureSubmitting ? (
                <><span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>Đang chốt...</>
              ) : (
                <><span className="material-symbols-outlined text-[18px]">lock</span>Chốt sổ</>
              )}
            </button>
          </div>
        </div>
      </Modal>

      {/* ── KAN-159: <input type="file"> ẨN — được kích hoạt bằng nút "Import Excel" ── */}
      <input
        ref={importFileInputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handleImportFileChange}
      />

      {/* ── KAN-159: Modal báo cáo kết quả Import bảng điểm từ Excel ── */}
      <ImportGradebookReportModal
        isOpen={isImportModalOpen}
        onClose={() => !importParsing && setIsImportModalOpen(false)}
        onPickFile={handlePickImportFile}
        onDownloadTemplate={handleDownloadImportTemplate}
        onApply={handleApplyImportedRows}
        parsing={importParsing}
        fileName={importFileName}
        sheetName={importSheetName}
        fatalError={importFatalError}
        rowErrors={importRowErrors}
        parsedRows={importParsedRows}
        subjectName={importSubjectName}
        isSubjectAll={selectedSubject === 'ALL'}
        className={selectedClass}
      />

      {/* ── Modal mở khóa / phúc khảo ── */}
      <Modal
        isOpen={isUnlockModalOpen}
        onClose={() => !submittingUnlock && setIsUnlockModalOpen(false)}
        title="Nộp Đơn Xin Mở Khóa Sổ Điểm / Phúc Khảo"
        size="md"
      >
        <form onSubmit={handleRequestUnlockSubmit} className="space-y-4 py-1">
          <div className="p-3 bg-[#eff4ff] border border-[#bfdbfe] rounded-lg text-body-sm text-[#1d4ed8]">
            <p className="font-semibold">Quy định BR-03 (Phân quyền 2 cấp):</p>
            <p className="mt-0.5 text-label-sm">
              Đơn xin mở khóa sẽ được gửi tới Ban Giám Hiệu. Khi được duyệt, hệ thống sẽ mở khóa sổ điểm 24h và tự động ghi vết Audit Log.
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="text-label-sm font-medium text-[#334155]">Lớp &amp; Môn học áp dụng</label>
            <input type="text" readOnly
              value={`Lớp: ${selectedClass} — Môn: ${selectedSubject === 'ALL' ? 'Tất cả môn' : subjects.find((s) => s.id === selectedSubject)?.name ?? selectedSubject}`}
              className="w-full bg-[#f8fafc] border border-[#e2e8f0] rounded-lg px-3 py-2 text-body-sm font-medium text-[#475569]" />
          </div>
          <div className="space-y-1.5">
            <label className="text-label-sm font-medium text-[#334155]">Lý do đề nghị điều chỉnh điểm / Phúc khảo (*)</label>
            <textarea required rows={3} value={unlockReason} onChange={(e) => setUnlockReason(e.target.value)}
              placeholder="Nhập lý do chi tiết..."
              className="w-full border border-[#e2e8f0] rounded-lg p-3 text-body-sm text-[#0f172a] focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15" />
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#f1f5f9]">
            <button type="button" onClick={() => setIsUnlockModalOpen(false)} disabled={submittingUnlock}
              className="px-4 py-2 rounded-lg border border-[#e2e8f0] text-[#475569] text-body-sm font-medium hover:bg-[#f8fafc]">
              Hủy bỏ
            </button>
            <button type="submit" disabled={submittingUnlock || !unlockReason.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] text-white text-body-sm font-medium shadow-elevation-1 disabled:opacity-50">
              {submittingUnlock
                ? <><span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>Đang gửi đơn...</>
                : <><span className="material-symbols-outlined text-[18px]">send</span>Gửi đơn xin duyệt</>
              }
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isReviewModalOpen} onClose={() => setIsReviewModalOpen(false)} title="Phúc khảo điểm">
        {isReviewModalOpen && <GradeReviewWorkflow role={role} semester={selectedSemester} schoolYear={schoolYear} />}
      </Modal>
    </div>
  );
}

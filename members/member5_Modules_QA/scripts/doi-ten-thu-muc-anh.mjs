#!/usr/bin/env node
/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member5_Modules_QA/scripts/doi-ten-thu-muc-anh.mjs
 * Vai trò: Chuẩn hóa tên thư mục ảnh kiểm thử sang tiếng Việt
 * Kiến trúc: Tầng QA Automation — hậu xử lý sau khi Cypress chạy
 * Tác giả: Nguyễn Minh Quốc Bảo (Member 5 - QA/QC Testing Lead)
 * Ngày tạo: 29/11/2026
 * Jira: KAN-156 (PBI-39)
 * Mô tả:
 *   Cypress tự sinh thư mục ảnh theo TÊN TỆP SPEC (tiếng Anh), ví dụ
 *   `testing-screenshots/01-auth-login.cy.js/`. Script này đổi chúng sang tên
 *   tiếng Việt để bằng chứng nghiệm thu dễ đọc với hội đồng/giảng viên.
 *   Script IDEMPOTENT: chạy nhiều lần không gây lỗi, đã đổi rồi thì bỏ qua.
 *
 * Cách dùng:
 *   node members/member5_Modules_QA/scripts/doi-ten-thu-muc-anh.mjs
 *   # hoặc npm run test:e2e:vi
 * ==============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_SHOTS = path.resolve(__dirname, '..', 'testing-screenshots');

/**
 * Ánh xạ tên thư mục do Cypress sinh ra → tên tiếng Việt tương ứng.
 * Khóa là tên tệp spec (không kèm đuôi .cy.js sẽ được ghép tự động).
 * @type {Object<string,string>}
 */
const FOLDER_MAP = {
  '01-auth-login.cy.js': '01-đăng-nhập-và-xác-thực',
  '02-rbac-guard.cy.js': '02-phân-quyền-truy-cập',
  '03-gradebook-import.cy.js': '03-sổ-điểm-và-import-excel',
  '04-student-exams.cy.js': '04-lịch-thi-học-sinh',
  '05-bgh-attendance.cy.js': '05-giám-sát-chuyên-cần',
  '06-conduct-record.cy.js': '06-nhật-ký-rèn-luyện',
  '07-smoke-all-roles.cy.js': '07-kiểm-thử-nhanh-5-vai-trò',
  '08-gap-missing-features.cy.js': '08-chức-năng-còn-thiếu',
};

/**
 * Đếm số tệp .png trong một thư mục.
 * @param {string} dir Đường dẫn thư mục.
 * @returns {number} Số tệp PNG.
 */
function countPng(dir) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.png')).length;
}

function main() {
  if (!fs.existsSync(ROOT_SHOTS)) {
    console.log(`[ẢNH] Không thấy thư mục ${ROOT_SHOTS} — bỏ qua.`);
    return;
  }

  let renamed = 0;
  let skipped = 0;
  let missing = 0;

  for (const [englishName, vietnameseName] of Object.entries(FOLDER_MAP)) {
    const src = path.join(ROOT_SHOTS, englishName);
    const dst = path.join(ROOT_SHOTS, vietnameseName);

    if (fs.existsSync(src) && !fs.existsSync(dst)) {
      fs.renameSync(src, dst);
      console.log(`[ẢNH] ✔ ${englishName} → ${vietnameseName} (${countPng(dst)} ảnh)`);
      renamed += 1;
    } else if (fs.existsSync(dst)) {
      // Đã ở tên tiếng Việt (hoặc Cypress vừa tạo lại thư mục tiếng Anh rỗng)
      if (fs.existsSync(src) && countPng(src) === 0) {
        fs.rmdirSync(src);
        console.log(`[ẢNH] • Xóa thư mục rỗng ${englishName}`);
      }
      skipped += 1;
    } else {
      console.log(`[ẢNH] ✗ Chưa có ảnh cho ${englishName}`);
      missing += 1;
    }
  }

  console.log(
    `[ẢNH] Hoàn tất: đổi ${renamed} · bỏ qua ${skipped} · thiếu ${missing} · tổng PNG = ${countPng(ROOT_SHOTS) === 0 ? Object.values(FOLDER_MAP).reduce((s, v) => s + countPng(path.join(ROOT_SHOTS, v)), 0) : Object.values(FOLDER_MAP).reduce((s, v) => s + countPng(path.join(ROOT_SHOTS, v)), 0)}`,
  );
}

main();

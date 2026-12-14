/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member2_Frontend/eslint.config.js
 * Vai trò: Cấu hình ESLint 9 (Flat Config) cho Frontend React 18 + Vite 6 (PBI-79)
 * Kiến trúc: Frontend Tooling & Code Quality Layer
 * Tác giả: Nhóm Đồ Án PTDA Phần Mềm (HTQLLH)
 * Ngày tạo: 13/12/2026
 * Mô tả:
 *   - Áp dụng bộ quy tắc chuẩn @eslint/js cho JavaScript ES Modules & JSX.
 *   - Tích hợp eslint-plugin-react-hooks kiểm tra đúng quy tắc React Hooks.
 *   - Tích hợp eslint-plugin-react-refresh cảnh báo khi file export sai chuẩn HMR Vite.
 *   - Bổ sung globals tương ứng cho trình duyệt, Vitest và tệp cấu hình Node.js.
 * ==============================================================================
 */

import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

export default [
  // Bỏ qua các thư mục sinh tự động và thư viện ngoài
  {
    ignores: ['dist', 'node_modules', 'coverage'],
  },

  // Cấu hình chính cho toàn bộ mã nguồn React/JSX trong Frontend
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
      },
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      // Bộ quy tắc khuyến nghị cơ bản của ESLint
      ...js.configs.recommended.rules,
      // Kiểm tra quy tắc gọi Hooks trong React (Rules of Hooks)
      'react-hooks/rules-of-hooks': 'error',
      // Cảnh báo thiếu dependency trong useEffect / useMemo / useCallback
      'react-hooks/exhaustive-deps': 'warn',
      // Cảnh báo khi file component export không tương thích Fast Refresh của Vite
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      // Cảnh báo biến không dùng để không chặn CI trên mã nguồn hiện hữu
      'no-unused-vars': [
        'warn',
        {
          varsIgnorePattern: '^[A-Z_]',
          argsIgnorePattern: '^_',
        },
      ],
      // Cho phép khối catch rỗng khi xử lý fallback an toàn (ví dụ: JSON/localStorage)
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },

  // Cấu hình globals cho các tệp kiểm thử tự động Vitest
  {
    files: ['src/tests/**/*.{js,jsx}'],
    languageOptions: {
      globals: {
        ...globals.node,
        describe: 'readonly',
        it: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        vi: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
      },
    },
  },

  // Cấu hình globals Node.js cho các tệp config ở thư mục gốc Frontend
  {
    files: ['*.config.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
];

import { Errors } from '../errors/app-error.js';

const PARTS = ['params', 'query', 'body'];

export const MAX_INPUT_DEPTH = 32;

/**
 * Quét input KHÔNG đệ quy (JSON lồng sâu không làm tràn stack):
 *  - Postgres không lưu được ký tự NUL (\u0000) trong text => chặn tại cửa (422) thay vì để DB ném lỗi 500.
 *  - Lồng quá MAX_INPUT_DEPTH tầng => 422 (không API nào cần sâu vậy; chặn DoS bằng JSON lồng).
 * @returns {{ field: string, message: string } | null}
 */
export function inspectInput(root) {
  const stack = [[root, '', 0]];
  while (stack.length > 0) {
    const [value, path, depth] = stack.pop();
    if (typeof value === 'string') {
      if (value.includes('\u0000')) {
        return { field: path, message: 'Chứa ký tự không hợp lệ (NUL)' };
      }
      continue;
    }
    if (!value || typeof value !== 'object') {
      continue;
    }
    if (depth >= MAX_INPUT_DEPTH) {
      return { field: path, message: `Dữ liệu lồng quá ${MAX_INPUT_DEPTH} tầng` };
    }
    for (const [key, item] of Object.entries(value)) {
      const here = path ? `${path}.${key}` : key;
      if (key.includes('\u0000')) {
        return { field: here, message: 'Chứa ký tự không hợp lệ (NUL)' };
      }
      stack.push([item, here, depth + 1]);
    }
  }
  return null;
}

/**
 * Validate bằng zod, gán kết quả ĐÃ ÉP KIỂU vào req.valid.{params,query,body}.
 * Controller chỉ đọc req.valid, không bao giờ đọc req.body/req.query thô.
 * Dùng z.strictObject() trong schema để chặn field lạ (mass-assignment).
 * @param {{ params?: import('zod').ZodType, query?: import('zod').ZodType, body?: import('zod').ZodType }} schemas
 */
export function validate(schemas) {
  return (req, _res, next) => {
    const valid = {};
    const details = [];
    for (const part of PARTS) {
      const schema = schemas[part];
      if (!schema) {
        continue;
      }
      const bad = inspectInput(req[part]);
      if (bad) {
        details.push({ in: part, ...bad });
        continue;
      }
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        valid[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({ in: part, field: issue.path.join('.'), message: issue.message });
        }
      }
    }
    if (details.length > 0) {
      return next(Errors.validation(details));
    }
    req.valid = valid;
    return next();
  };
}

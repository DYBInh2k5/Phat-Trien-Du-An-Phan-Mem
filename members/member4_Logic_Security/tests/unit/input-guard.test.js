import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { inspectInput, MAX_INPUT_DEPTH, validate } from '../../src/common/middleware/validate.js';

const nest = (depth, leaf = 1) => {
  let value = leaf;
  for (let i = 0; i < depth; i++) {
    value = { a: value };
  }
  return value;
};

describe('inspectInput: chặn ký tự NUL và JSON lồng sâu (bug tìm thấy bởi E2E)', () => {
  it('input sạch => null', () => {
    expect(inspectInput({ a: 'x', b: [1, 'y', { c: null, d: true }] })).toBeNull();
    expect(inspectInput(undefined)).toBeNull();
    expect(inspectInput('chuỗi bình thường 😀')).toBeNull();
  });

  it('NUL trong value / trong key / trong mảng lồng => chỉ đúng field', () => {
    expect(inspectInput({ q: 'a\u0000b' })).toEqual({
      field: 'q',
      message: 'Chứa ký tự không hợp lệ (NUL)',
    });
    expect(inspectInput({ details: { 'k\u0000': 1 } })).toMatchObject({ field: 'details.k\u0000' });
    expect(inspectInput({ entries: [{ note: 'ok' }, { note: '\u0000' }] })).toMatchObject({
      field: 'entries.1.note',
    });
  });

  it('lồng đúng giới hạn thì qua, vượt giới hạn thì chặn', () => {
    expect(inspectInput(nest(MAX_INPUT_DEPTH - 1))).toBeNull();
    expect(inspectInput(nest(MAX_INPUT_DEPTH + 1))?.message).toMatch(/lồng quá/);
  });

  it('JSON lồng 200.000 tầng không làm tràn stack', () => {
    expect(() => inspectInput(nest(200_000))).not.toThrow();
    expect(inspectInput(nest(200_000))).not.toBeNull();
  });

  it('validate() trả 422 với details trỏ đúng vị trí, không gọi tới schema', () => {
    const middleware = validate({ query: z.strictObject({ q: z.string() }) });
    let error;
    middleware({ query: { q: 'x\u0000' } }, {}, (err) => {
      error = err;
    });
    expect(error.status).toBe(422);
    expect(error.details).toEqual([
      { in: 'query', field: 'q', message: 'Chứa ký tự không hợp lệ (NUL)' },
    ]);
  });
});

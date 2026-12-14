import { describe, expect, it } from 'vitest';
import {
  CONDUCT_RULES,
  calcSemesterAverage,
  calcYearAverage,
  classifyAcademicResult,
  RESULT_LABELS,
  RESULT_LEVELS,
  requiredTxCount,
  round1,
  suggestConduct,
  summarizeAttendance,
} from '../../src/modules/academic/domain/index.js';
import { seeded } from '../helpers/seeded.js';

/** Điểm ngẫu nhiên 0.0..10.0, đúng 1 chữ số thập phân. */
const score = (rand) => Math.round(rand() * 100) / 10;

describe('round1: làm tròn half-up 1 chữ số', () => {
  it.each([
    [8.45, 8.5],
    [8.44, 8.4],
    [8.449999, 8.4],
    [0.05, 0.1],
    [0.04, 0],
    [9.95, 10],
    [7.25, 7.3],
    [1.15, 1.2], // 1.15 nhị phân là 1.1499999...: vẫn phải ra 1.2
    [2.675, 2.7],
    [6, 6],
    [0, 0],
    [10, 10],
    [65 / 8, 8.1], // 8.125
    [61 / 6, 10.2], // 10.1666... (round1 không giới hạn 10, giới hạn nằm ở assertScore)
  ])('round1(%s) = %s', (input, expected) => {
    expect(round1(input)).toBe(expected);
  });
});

describe('ĐTBmhk = (ΣTX + 2·GK + 3·CK) / (nTX + 5)', () => {
  it.each([
    // tx, gk, ck, kết quả
    [[8], 8, 8, 8],
    [[10, 10, 10, 10], 10, 10, 10],
    [[0], 0, 0, 0],
    [[8, 7, 9], 7, 9, 8.1], // 65/8 = 8.125
    [[5], 5, 6, 5.5], // 33/6 = 5.5
    [[6, 6], 5, 7, 6.1], // 43/7 = 6.142
    [[9, 8], 6.5, 7.5, 7.5], // 17 + 13 + 22.5 = 52.5 / 7
    [[4.5, 5.5, 6.5], 5, 5, 5.2], // 16.5 + 10 + 15 = 41.5 / 8 = 5.1875
    [[10], 0, 0, 1.7], // 10/6 = 1.666
    [[0], 10, 10, 8.3], // 50/6 = 8.333
  ])('TX=%j GK=%s CK=%s', (tx, gk, ck, expected) => {
    const sum = tx.reduce((a, b) => a + b, 0) + 2 * gk + 3 * ck;
    expect(calcSemesterAverage({ tx, gk, ck })).toBe(round1(sum / (tx.length + 5)));
    expect(calcSemesterAverage({ tx, gk, ck })).toBe(expected);
  });

  it.each([
    [{ tx: [], gk: 8, ck: 8 }],
    [{ tx: [8], gk: null, ck: 8 }],
    [{ tx: [8], gk: 8, ck: null }],
    [{ tx: [8], gk: undefined, ck: 8 }],
    [{ tx: [8], gk: 8, ck: undefined }],
  ])('thiếu thành phần => null: %j', (input) => {
    expect(calcSemesterAverage(input)).toBeNull();
  });

  it.each([
    [{ tx: [11], gk: 8, ck: 8 }],
    [{ tx: [8], gk: -0.1, ck: 8 }],
    [{ tx: [8], gk: 8, ck: 10.1 }],
    [{ tx: [Number.NaN], gk: 8, ck: 8 }],
    [{ tx: [Number.POSITIVE_INFINITY], gk: 8, ck: 8 }],
    [{ tx: ['8'], gk: 8, ck: 8 }],
    [{ tx: [8], gk: '8', ck: 8 }],
  ])('điểm không hợp lệ => RangeError: %j', (input) => {
    expect(() => calcSemesterAverage(input)).toThrow(RangeError);
  });

  describe('Thuộc tính (500 bộ điểm ngẫu nhiên, seed cố định)', () => {
    const rand = seeded(20261213);
    const cases = Array.from({ length: 500 }, () => ({
      tx: Array.from({ length: 1 + Math.floor(rand() * 4) }, () => score(rand)),
      gk: score(rand),
      ck: score(rand),
    }));

    it('luôn nằm trong [min, max] của các đầu điểm', () => {
      for (const c of cases) {
        const all = [...c.tx, c.gk, c.ck];
        const avg = calcSemesterAverage(c);
        expect(avg).toBeGreaterThanOrEqual(round1(Math.min(...all)));
        expect(avg).toBeLessThanOrEqual(round1(Math.max(...all)));
      }
    });

    it('không phụ thuộc thứ tự các đầu điểm TX', () => {
      for (const c of cases) {
        expect(calcSemesterAverage({ ...c, tx: [...c.tx].reverse() })).toBe(calcSemesterAverage(c));
      }
    });

    it('đơn điệu: tăng bất kỳ đầu điểm nào không làm ĐTB giảm', () => {
      for (const c of cases) {
        const base = calcSemesterAverage(c);
        const up = (v) => Math.min(10, round1(v + 0.5));
        expect(calcSemesterAverage({ ...c, ck: up(c.ck) })).toBeGreaterThanOrEqual(base);
        expect(calcSemesterAverage({ ...c, gk: up(c.gk) })).toBeGreaterThanOrEqual(base);
        expect(
          calcSemesterAverage({ ...c, tx: [up(c.tx[0]), ...c.tx.slice(1)] }),
        ).toBeGreaterThanOrEqual(base);
      }
    });

    it('CK nặng hơn GK, GK nặng hơn một đầu TX (cùng mức tăng)', () => {
      const c = { tx: [5, 5], gk: 5, ck: 5 };
      const ck = calcSemesterAverage({ ...c, ck: 8 });
      const gk = calcSemesterAverage({ ...c, gk: 8 });
      const tx = calcSemesterAverage({ ...c, tx: [8, 5] });
      expect(ck).toBeGreaterThan(gk);
      expect(gk).toBeGreaterThan(tx);
    });

    it('kết quả luôn có tối đa 1 chữ số thập phân', () => {
      for (const c of cases) {
        const avg = calcSemesterAverage(c);
        expect(Math.abs(avg * 10 - Math.round(avg * 10))).toBeLessThan(1e-9);
      }
    });
  });
});

describe('ĐTBmcn = (HK1 + 2·HK2) / 3', () => {
  it.each([
    [8, 8, 8],
    [6, 9, 8],
    [9, 6, 7],
    [5, 6.5, 6],
    [6.4, 6.5, 6.5], // 19.4/3 = 6.466
    [7.1, 7.2, 7.2], // 21.5/3 = 7.166
    [0, 10, 6.7],
    [10, 0, 3.3],
    [0, 0, 0],
    [10, 10, 10],
  ])('HK1=%s HK2=%s => %s', (hk1, hk2, expected) => {
    expect(calcYearAverage(hk1, hk2)).toBe(expected);
  });

  it('HK2 có trọng số gấp đôi', () => {
    expect(calcYearAverage(5, 8)).toBeGreaterThan(calcYearAverage(8, 5));
  });

  it.each([
    [null, 8],
    [8, null],
    [undefined, 8],
    [8, undefined],
  ])('thiếu học kỳ => null (%s, %s)', (hk1, hk2) => {
    expect(calcYearAverage(hk1, hk2)).toBeNull();
  });

  it.each([
    [11, 8],
    [8, -1],
  ])('ngoài 0..10 => RangeError (%s, %s)', (hk1, hk2) => {
    expect(() => calcYearAverage(hk1, hk2)).toThrow(RangeError);
  });
});

describe('Số đầu điểm TX tối thiểu theo số tiết/năm (biên 35 / 70)', () => {
  it.each([
    [1, 2],
    [35, 2],
    [36, 3],
    [70, 3],
    [71, 4],
    [105, 4],
    [140, 4],
  ])('%s tiết/năm => %s đầu điểm', (periods, expected) => {
    expect(requiredTxCount(periods)).toBe(expected);
  });
});

describe('Xếp loại học tập TT22: biên từng mức', () => {
  const six = (v) => Array(6).fill(v);
  const classify = (scoreAverages, commentResults = []) =>
    classifyAcademicResult({ scoreAverages, commentResults });

  it.each([
    // --- TỐT: mọi môn >= 6.5, >= 6 môn >= 8.0, không môn nhận xét CHUA_DAT
    ['đúng biên Tốt', [...six(8), 6.5], [], 'TOT'],
    ['một môn 6.4 => tụt Khá', [...six(8), 6.4], [], 'KHA'],
    ['chỉ 5 môn >= 8 => Khá', [...Array(5).fill(8), 7.9, 7.9], [], 'KHA'],
    ['Tốt nhưng 1 môn nhận xét CĐ => không Tốt/Khá', six(9), ['CHUA_DAT'], 'DAT'],
    ['Tốt với môn nhận xét Đạt', six(9), ['DAT', 'DAT'], 'TOT'],
    // --- KHÁ: mọi môn >= 5.0, >= 6 môn >= 6.5
    ['đúng biên Khá', [...six(6.5), 5], [], 'KHA'],
    ['một môn 4.9 => tụt Đạt', [...six(6.5), 4.9], [], 'DAT'],
    ['chỉ 5 môn >= 6.5 => Đạt', [...Array(5).fill(6.5), 6.4, 6.4], [], 'DAT'],
    // --- ĐẠT: mọi môn >= 3.5, >= 6 môn >= 5.0, tối đa 1 môn nhận xét CĐ
    ['đúng biên Đạt', [...six(5), 3.5], [], 'DAT'],
    ['một môn 3.4 => Chưa đạt', [...six(5), 3.4], [], 'CHUA_DAT'],
    ['chỉ 5 môn >= 5 => Chưa đạt', [...Array(5).fill(5), 4.9, 4.9], [], 'CHUA_DAT'],
    ['1 môn nhận xét CĐ vẫn Đạt', six(5), ['CHUA_DAT'], 'DAT'],
    ['2 môn nhận xét CĐ => Chưa đạt', six(10), ['CHUA_DAT', 'CHUA_DAT'], 'CHUA_DAT'],
    // --- Trường ít môn (< 6): yêu cầu là TẤT CẢ số môn
    ['1 môn 8.0 => Tốt', [8], [], 'TOT'],
    ['1 môn 7.9 => Khá', [7.9], [], 'KHA'],
    ['3 môn, 1 môn 7.9 => Khá', [8, 8, 7.9], [], 'KHA'],
    ['2 môn 5.0 => Đạt', [5, 5], [], 'DAT'],
    ['2 môn, 1 môn 4.9 => Chưa đạt', [5, 4.9], [], 'CHUA_DAT'],
    // --- Cực trị
    ['toàn 10', six(10), ['DAT'], 'TOT'],
    ['toàn 0', six(0), [], 'CHUA_DAT'],
    ['12 môn đều 8', Array(12).fill(8), [], 'TOT'],
  ])('%s', (_name, scores, comments, expected) => {
    expect(classify(scores, comments)).toBe(expected);
  });

  it('thứ tự môn không ảnh hưởng kết quả (200 bộ ngẫu nhiên)', () => {
    const rand = seeded(42);
    for (let i = 0; i < 200; i += 1) {
      const scores = Array.from({ length: 1 + Math.floor(rand() * 12) }, () => score(rand));
      const comments = Array.from({ length: Math.floor(rand() * 3) }, () =>
        rand() < 0.2 ? 'CHUA_DAT' : 'DAT',
      );
      expect(classify([...scores].reverse(), [...comments].reverse())).toBe(
        classify(scores, comments),
      );
    }
  });

  it('đơn điệu: tăng điểm một môn không làm xếp loại tụt (300 bộ ngẫu nhiên)', () => {
    const order = ['CHUA_DAT', 'DAT', 'KHA', 'TOT'];
    const rand = seeded(7);
    for (let i = 0; i < 300; i += 1) {
      const scores = Array.from({ length: 1 + Math.floor(rand() * 10) }, () => score(rand));
      const before = order.indexOf(classify(scores));
      const k = Math.floor(rand() * scores.length);
      const raised = scores.map((v, j) => (j === k ? Math.min(10, round1(v + 1)) : v));
      expect(order.indexOf(classify(raised))).toBeGreaterThanOrEqual(before);
    }
  });

  it('mức trả về luôn thuộc RESULT_LEVELS và có nhãn tiếng Việt', () => {
    for (const level of Object.values(RESULT_LEVELS)) {
      expect(RESULT_LABELS[level]).toBeTruthy();
    }
    expect(Object.isFrozen(RESULT_LEVELS)).toBe(true);
  });
});

describe('Gợi ý rèn luyện: biên từng ngưỡng', () => {
  it.each([
    [{ unexcused: 2, late: 3 }, 'TOT'],
    [{ unexcused: 3, late: 3 }, 'KHA'],
    [{ unexcused: 2, late: 4 }, 'KHA'],
    [{ unexcused: 5, late: 8 }, 'KHA'],
    [{ unexcused: 6, late: 0 }, 'DAT'],
    [{ unexcused: 0, late: 9 }, 'DAT'],
    [{ unexcused: 10, late: 15 }, 'DAT'],
    [{ unexcused: 10, late: 16 }, 'CHUA_DAT'],
    [{ unexcused: 11, late: 0 }, 'CHUA_DAT'],
    [{ unexcused: 0, late: 0 }, 'TOT'],
  ])('%j => %s', (input, expected) => {
    expect(suggestConduct(input)).toBe(expected);
  });

  it('ngưỡng tùy biến được (truyền rules)', () => {
    const strict = [{ level: 'TOT', maxUnexcused: 0, maxLate: 0 }];
    expect(suggestConduct({ unexcused: 0, late: 0 }, strict)).toBe('TOT');
    expect(suggestConduct({ unexcused: 0, late: 1 }, strict)).toBe('CHUA_DAT');
  });

  it('các ngưỡng sắp từ chặt tới lỏng (rule sau luôn rộng hơn rule trước)', () => {
    for (let i = 1; i < CONDUCT_RULES.length; i += 1) {
      expect(CONDUCT_RULES[i].maxUnexcused).toBeGreaterThan(CONDUCT_RULES[i - 1].maxUnexcused);
      expect(CONDUCT_RULES[i].maxLate).toBeGreaterThan(CONDUCT_RULES[i - 1].maxLate);
    }
  });

  it('gom chuyên cần: dữ liệu rỗng, trùng trạng thái được cộng dồn', () => {
    expect(summarizeAttendance([])).toEqual({ present: 0, excused: 0, unexcused: 0, late: 0 });
    expect(
      summarizeAttendance([
        { status: 'LATE', total: 2 },
        { status: 'LATE', total: 3 },
        { status: 'ABSENT_UNEXCUSED', total: 1 },
      ]),
    ).toEqual({ present: 0, excused: 0, unexcused: 1, late: 5 });
  });
});

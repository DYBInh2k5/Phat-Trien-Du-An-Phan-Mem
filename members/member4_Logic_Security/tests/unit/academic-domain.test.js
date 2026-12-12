import { describe, expect, it } from 'vitest';
import {
  CONDUCT_RULES,
  calcSemesterAverage,
  calcYearAverage,
  classifyAcademicResult,
  requiredTxCount,
  round1,
  suggestConduct,
  summarizeAttendance,
} from '../../src/modules/academic/domain/index.js';

describe('TT22 — điểm trung bình', () => {
  it('ĐTBmhk = (ΣTX + 2GK + 3CK) / (nTX + 5)', () => {
    expect(calcSemesterAverage({ tx: [8, 7], gk: 6.5, ck: 9 })).toBe(7.9);
    expect(calcSemesterAverage({ tx: [10, 10, 10, 10], gk: 10, ck: 10 })).toBe(10);
    expect(calcSemesterAverage({ tx: [0], gk: 0, ck: 0 })).toBe(0);
  });

  it('thiếu GK / CK / TX => null (không đoán)', () => {
    expect(calcSemesterAverage({ tx: [], gk: 7, ck: 8 })).toBeNull();
    expect(calcSemesterAverage({ tx: [7], gk: null, ck: 8 })).toBeNull();
    expect(calcSemesterAverage({ tx: [7], gk: 7, ck: undefined })).toBeNull();
  });

  it('điểm ngoài 0..10 => RangeError', () => {
    expect(() => calcSemesterAverage({ tx: [11], gk: 7, ck: 8 })).toThrow(RangeError);
    expect(() => calcSemesterAverage({ tx: [Number.NaN], gk: 7, ck: 8 })).toThrow(RangeError);
    expect(() => calcYearAverage(-1, 5)).toThrow(RangeError);
  });

  it('ĐTBmcn = (HK1 + 2·HK2) / 3; thiếu học kỳ => null', () => {
    expect(calcYearAverage(6, 9)).toBe(8);
    expect(calcYearAverage(7.5, 8.2)).toBe(8);
    expect(calcYearAverage(null, 9)).toBeNull();
    expect(calcYearAverage(8, undefined)).toBeNull();
  });

  it('round1 làm tròn half-up không lỗi nhị phân', () => {
    expect(round1(8.45)).toBe(8.5);
    expect(round1(8.449)).toBe(8.4);
    expect(round1(1.05)).toBe(1.1);
  });

  it('số đầu điểm TX tối thiểu theo số tiết/năm', () => {
    expect(requiredTxCount(35)).toBe(2);
    expect(requiredTxCount(70)).toBe(3);
    expect(requiredTxCount(105)).toBe(4);
  });
});

describe('TT22 — xếp loại học tập', () => {
  const six = (v) => Array(6).fill(v);

  it('Tốt / Khá / Đạt / Chưa đạt', () => {
    expect(classifyAcademicResult({ scoreAverages: six(8), commentResults: ['DAT'] })).toBe('TOT');
    expect(classifyAcademicResult({ scoreAverages: [...six(8), 6.4], commentResults: [] })).toBe(
      'KHA',
    );
    expect(classifyAcademicResult({ scoreAverages: six(6.5), commentResults: [] })).toBe('KHA');
    expect(classifyAcademicResult({ scoreAverages: six(5), commentResults: ['CHUA_DAT'] })).toBe(
      'DAT',
    );
    expect(classifyAcademicResult({ scoreAverages: [...six(5), 3.4], commentResults: [] })).toBe(
      'CHUA_DAT',
    );
    expect(
      classifyAcademicResult({ scoreAverages: six(9), commentResults: ['CHUA_DAT', 'CHUA_DAT'] }),
    ).toBe('CHUA_DAT');
  });

  it('ít hơn 6 môn: lấy toàn bộ số môn', () => {
    expect(classifyAcademicResult({ scoreAverages: [8, 8, 8], commentResults: [] })).toBe('TOT');
    expect(classifyAcademicResult({ scoreAverages: [8, 7.9], commentResults: [] })).toBe('KHA');
  });

  it('thiếu điểm / chưa có môn nào => null', () => {
    expect(classifyAcademicResult({ scoreAverages: [], commentResults: [] })).toBeNull();
    expect(classifyAcademicResult({ scoreAverages: [8, null], commentResults: [] })).toBeNull();
    expect(classifyAcademicResult({ scoreAverages: [8], commentResults: [null] })).toBeNull();
  });
});

describe('Gợi ý rèn luyện từ chuyên cần', () => {
  it('gom số buổi theo trạng thái, bỏ qua trạng thái lạ', () => {
    expect(
      summarizeAttendance([
        { status: 'PRESENT', total: 40 },
        { status: 'ABSENT_EXCUSED', total: 2 },
        { status: 'ABSENT_UNEXCUSED', total: 3 },
        { status: 'LATE', total: 1 },
        { status: 'UNKNOWN', total: 9 },
      ]),
    ).toEqual({ present: 40, excused: 2, unexcused: 3, late: 1 });
  });

  it('ngưỡng TOT / KHA / DAT / CHUA_DAT', () => {
    expect(suggestConduct({ unexcused: 0, late: 0 })).toBe('TOT');
    expect(suggestConduct({ unexcused: 3, late: 0 })).toBe('KHA');
    expect(suggestConduct({ unexcused: 2, late: 9 })).toBe('DAT');
    expect(suggestConduct({ unexcused: 11, late: 0 })).toBe('CHUA_DAT');
    expect(suggestConduct({ unexcused: 1, late: 1 }, [])).toBe('CHUA_DAT');
    expect(Object.isFrozen(CONDUCT_RULES)).toBe(true);
  });
});

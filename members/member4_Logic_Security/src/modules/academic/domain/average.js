/**
 * Điểm trung bình theo Thông tư 22/2021/TT-BGDĐT. HÀM THUẦN: không import DB / HTTP.
 * DB tính cùng công thức trong view v_subject_semester_averages; hàm này dùng để test và preview.
 */
export const COMPONENT_WEIGHTS = Object.freeze({ TX: 1, GK: 2, CK: 3 });

/** Làm tròn half-up 1 chữ số thập phân, tránh lỗi nhị phân (8.45 -> 8.5). */
export function round1(value) {
  return Math.round(Number((value * 10).toFixed(6))) / 10;
}

function assertScore(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 10) {
    throw new RangeError(`Điểm phải là số từ 0 đến 10, nhận được: ${String(value)}`);
  }
}

/**
 * ĐTBmhk = (ΣĐĐGtx + 2·ĐĐGgk + 3·ĐĐGck) / (số ĐĐGtx + 5).
 * Chưa đủ (thiếu GK, CK hoặc chưa có TX nào) => null (không đoán).
 * @param {{ tx: number[], gk: number | null, ck: number | null }} scores
 */
export function calcSemesterAverage({ tx, gk, ck }) {
  if (gk === null || gk === undefined || ck === null || ck === undefined || tx.length === 0) {
    return null;
  }
  for (const value of [...tx, gk, ck]) {
    assertScore(value);
  }
  const sum = tx.reduce((acc, value) => acc + value, 0) + 2 * gk + 3 * ck;
  return round1(sum / (tx.length + 5));
}

/** ĐTBmcn = (ĐTBmhkI + 2·ĐTBmhkII) / 3. Thiếu một học kỳ => null. */
export function calcYearAverage(hk1, hk2) {
  if (hk1 === null || hk1 === undefined || hk2 === null || hk2 === undefined) {
    return null;
  }
  assertScore(hk1);
  assertScore(hk2);
  return round1((hk1 + 2 * hk2) / 3);
}

/** Số ĐĐGtx tối thiểu mỗi học kỳ theo số tiết/năm của môn. */
export function requiredTxCount(periodsPerYear) {
  if (periodsPerYear <= 35) {
    return 2;
  }
  return periodsPerYear <= 70 ? 3 : 4;
}

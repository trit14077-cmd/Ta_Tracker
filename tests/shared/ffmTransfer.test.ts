import { describe, expect, it } from 'vitest';
import { applyTransfers, applyTransfersMonthly, applyTransfersToSummary, availableToMove, unmatchedTransfers, type FfmPosKey, type FfmTransfer } from '../../shared/ffmTransfer.ts';
import { recalcPatch } from '../../shared/ffmEdit.ts';
import { parseRpv2Table, totalsForWeek, type FfmPosition } from '../../shared/ffm.ts';

const pos = (site: string, weeks: FfmPosition['weeks'], ap = 10): FfmPosition =>
  ({ dept: 'Inbound', region: 'Miền Nam', site, position: 'Picker', pic: '', rank: '', ap, weeks });
const key = (site: string): FfmPosKey => ({ dept: 'Inbound', region: 'Miền Nam', site, position: 'Picker' });
const move = (week: number, from: string | null, to: string | null, qty = 1): FfmTransfer => ({
  id: week, year: 2026, week, effective_date: '2026-01-01', qty, note: '',
  from: from ? key(from) : null, to: to ? key(to) : null,
});

const A = pos('A', { '10': { request: 10, actual_begin: 10, actual_end: 10, gap: 0 }, '11': { request: 10, actual_begin: 10, actual_end: 10 } });
const B = pos('B', { '10': { request: 5, actual_begin: 4, actual_end: 4, gap: 1 }, '11': { request: 5, actual_begin: 4, actual_end: 4, gap_needs: 2 } });

describe('applyTransfers', () => {
  it('tuần chuyển: bên đi giảm, bên đến tăng, tổng không đổi', () => {
    const [a, b] = applyTransfers([A, B], [move(10, 'A', 'B')]);
    expect(a.weeks['10']).toMatchObject({ actual_begin: 10, actual_end: 9, gap: 1, ffm_rq: 0.9, ffm_ap: 0.9, transfer_out: 1 });
    expect(b.weeks['10']).toMatchObject({ actual_begin: 4, actual_end: 5, gap: 0, ffm_rq: 1, transfer_in: 1 });
    expect(totalsForWeek([a, b], '10').actual).toBe(totalsForWeek([A, B], '10').actual);
  });

  it('tuần sau: cả Actual Begin và End mang theo, không ghi lại cột chuyển', () => {
    const [a, b] = applyTransfers([A, B], [move(10, 'A', 'B')]);
    expect(a.weeks['11']).toMatchObject({ actual_begin: 9, actual_end: 9, transfer_adj_begin: -1 });
    expect(a.weeks['11'].transfer_out).toBeUndefined();
    expect(b.weeks['11']).toMatchObject({ actual_begin: 5, actual_end: 5, gap_needs: 2 });
  });

  it('nhiều dòng trùng vị trí (tách theo Rank): ca chuyển chỉ tính một lần', () => {
    const out = applyTransfers([A, B, { ...B, line: 1, rank: '5A' }], [move(10, 'A', 'B')]);
    expect(out.map((p) => p.weeks['10'].actual_end)).toEqual([9, 5, 4]);
  });

  it('GAP/Needs = Needs − OB theo sheet 2027: chuyển đến không làm đổi', () => {
    const [, b] = applyTransfers([A, B], [move(11, 'A', 'B')]);
    expect(b.weeks['11'].gap_needs).toBe(2);
    expect(b.weeks['10']).toEqual(B.weeks['10']);
  });

  it('đầu ngoài bảng FFM; không sửa dữ liệu gốc', () => {
    const [a] = applyTransfers([A], [move(11, null, 'A', 2)]);
    expect(a.weeks['11'].actual_end).toBe(12);
    expect(A.weeks['11'].actual_end).toBe(10);
  });

  it('báo ca chuyển không còn khớp vị trí', () => {
    expect(unmatchedTransfers([A, B], [move(10, 'A', 'B'), move(11, 'C', 'B')]).map((t) => t.id)).toEqual([11]);
  });
});

describe('recalcPatch', () => {
  it('sửa OB: tính lại Actual End, GAP, tỷ lệ và dịch các tuần sau', () => {
    const patch = recalcPatch(A, { weeks: { '10': { ob: 2 } } });
    expect(patch.weeks!['10']).toMatchObject({ ob: 2, actual_end: 12, gap: -2, ffm_rq: 1.2, ffm_ap: 1.2 });
    expect(patch.weeks!['11']).toMatchObject({ actual_begin: 12, actual_end: 12, gap: -2 });
  });

  it('sửa Request: chỉ tính lại GAP và FFM của tuần đó', () => {
    const patch = recalcPatch(A, { weeks: { '10': { request: 20 } } });
    expect(patch.weeks).toEqual({ '10': { request: 20, gap: 10, ffm_rq: 0.5, ffm_ap: 1 } });
  });

  it('công thức sheet 2027: Request, AP trống thì FFM 100%, GAP = 0 − Actual End; GAP/Needs = Needs − OB', () => {
    const p = pos('C', { '1': { actual_begin: 2, actual_end: 2, needs: 3 }, '2': { actual_begin: 2, actual_end: 2 } }, 0);
    const patch = recalcPatch(p, { weeks: { '1': { ob: 2 } } });
    expect(patch.weeks!['1']).toEqual({ ob: 2, gap_needs: 1, actual_end: 4, gap: -4, ffm_rq: 1, ffm_ap: 1 });
    expect(patch.weeks!['2']).toEqual({ actual_begin: 4, actual_end: 4, gap: -4, ffm_rq: 1, ffm_ap: 1 });
  });

  it('Actual Begin trống tính là 0; số cũ có Actual End mà thiếu Begin thì giữ Actual End', () => {
    expect(recalcPatch(pos('C', { '1': { actual_end: 0 } }), { weeks: { '1': { ob: 1 } } }).weeks!['1'].actual_end).toBe(1);
    expect(recalcPatch(pos('C', { '1': { actual_end: 7 } }), { weeks: { '1': { ob: 1 } } }).weeks!['1'].actual_end).toBeUndefined();
  });

  it('sửa AP: tính lại FFM/AP mọi tuần; sửa chữ thì giữ nguyên patch', () => {
    expect(recalcPatch(A, { ap: 20 }).weeks).toEqual({ '10': { ffm_ap: 0.5 }, '11': { ffm_ap: 0.5 } });
    const text = { weeks: { '10': { status: 'Urgent' } } };
    expect(recalcPatch(A, text)).toEqual(text);
  });
});

describe('applyTransfersMonthly', () => {
  const row = (month: number, region: string, actual: number | null) => ({ month, dept: 'Head Office', region, ap: 10, request: 10, actual, ffm_rq: null });
  const ho = (region: string): FfmPosKey => ({ dept: 'Finance', region, site: 'Head Office', position: 'Staff' });
  const t: FfmTransfer = { id: 1, year: 2026, week: 10, effective_date: '2026-03-05', qty: 2, note: '', from: ho('Miền Bắc'), to: ho('Miền Nam') };

  it('từ tháng hiệu lực trở đi, phòng ban Head Office gom vào khối Head Office', () => {
    const list = [row(2, 'North', 8), row(3, 'North', 8), row(4, 'North', null), row(2, 'South', 5), row(3, 'South', 5)];
    const out = applyTransfersMonthly(list, [t]);
    expect(out.map((m) => m.actual)).toEqual([8, 6, null, 5, 7]);
    expect(out[1].ffm_rq).toBe(0.6);
  });

  it('bảng theo DC khớp đúng kho; tháng sau nhận số cộng dồn', () => {
    const list = [{ ...row(4, 'South', 5), dc: 'Head Office' }, { ...row(4, 'South', 5), dc: 'Kho khác' }];
    expect(applyTransfersMonthly(list, [t]).map((m) => m.actual)).toEqual([7, 5]);
  });
});

describe('applyTransfersToSummary', () => {
  it('số dán Cool Chain/Head Office cũng cộng trừ theo kho', () => {
    const dc: FfmPosition = { dept: 'Coolchain', region: 'Miền Nam', site: 'Cool Chain HCM', position: '', pic: '', rank: '', ap: 5, weeks: { '10': { request: 5, actual_end: 5 } } };
    const to: FfmPosKey = { dept: 'Coolchain', region: 'Miền Nam', site: 'Cool Chain HCM', position: 'Picker' };
    const [out] = applyTransfersToSummary([dc], [{ id: 1, year: 2026, week: 10, effective_date: '2026-03-05', qty: 2, note: '', from: null, to }]);
    expect(out.weeks['10'].actual_end).toBe(7);
  });
});

describe('availableToMove', () => {
  it('lấy mức thấp nhất từ tuần chuyển trở đi, tính cả ca đã ghi', () => {
    expect(availableToMove([A, B], [], key('A'), 10)).toBe(10);
    expect(availableToMove([A, B], [move(11, 'A', 'B', 7)], key('A'), 10)).toBe(3);
    // Tuần chưa có số thực tế: dùng tuần gần nhất, vẫn trừ các ca sau đó.
    expect(availableToMove([A, B], [move(12, 'A', 'B', 4)], key('A'), 13)).toBe(6);
  });

  it('chưa có số thực tế thì không kiểm', () => {
    expect(availableToMove([pos('C', {})], [], key('C'), 10)).toBeNull();
  });
});

describe('parseRpv2Table', () => {
  it('không đọc lẫn các khối theo DC ở nửa dưới', () => {
    const rows = [
      [], ['', '', '', '', 'End Jan\'26', '', ''], [],
      ['', 'Ambient FMCG', 'Total North', '10', '10', '8', '80%'],
      ['', 'AMBIENT FMCG', '', '', 'End Jan\'26'],
      ['', 'Region', 'DC', 'AP2026'],
      ['', 'North', 'TTPP Hải Dương', '5', '5', '4', '80%'],
    ];
    expect(parseRpv2Table(rows).map((m) => m.dept)).toEqual(['Ambient FMCG']);
  });
});


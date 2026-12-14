import { describe, expect, it } from 'vitest';
import { applyTransfers, unmatchedTransfers, type FfmPosKey, type FfmTransfer } from '../../shared/ffmTransfer.ts';
import { recalcPatch } from '../../shared/ffmEdit.ts';
import { totalsForWeek, type FfmPosition } from '../../shared/ffm.ts';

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

  it('GAP/Needs trừ người chuyển đến trong tuần, giống OB', () => {
    const [, b] = applyTransfers([A, B], [move(11, 'A', 'B')]);
    expect(b.weeks['11'].gap_needs).toBe(1);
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

  it('sửa AP: tính lại FFM/AP mọi tuần; sửa chữ thì giữ nguyên patch', () => {
    expect(recalcPatch(A, { ap: 20 }).weeks).toEqual({ '10': { ffm_ap: 0.5 }, '11': { ffm_ap: 0.5 } });
    const text = { weeks: { '10': { status: 'Urgent' } } };
    expect(recalcPatch(A, text)).toEqual(text);
  });
});

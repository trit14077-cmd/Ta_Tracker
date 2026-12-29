import { describe, expect, it } from 'vitest';
import type { FfmPosition } from '../../shared/ffm.ts';
import { bandOf, buildBoard, diffPct, drift, isLow, isStuck, monthOfWeek, openGaps, padWeeks, siteReview, watchList, weekReview, weekSpan, weekWindow } from '../../shared/ffmReview.ts';
import { buildMonthBoard } from '../../shared/ffmMonthBoard.ts';
import { erByLine } from '../../shared/ffmAuto.ts';

let id = 0;
/** nums: mỗi tuần [Request, Actual]. */
const pos = (site: string, position: string, nums: [number, number][], more: Partial<FfmPosition> = {}, status = ''): FfmPosition => ({
  id: ++id, dept: 'Ambient FMCG', region: 'Miền Nam', site, position, pic: '', rank: '', ap: 10,
  weeks: Object.fromEntries(nums.map(([request, actual], i) => [String(i + 1), { request, actual_end: actual, ob: 1, attrition: 0, status }])), ...more,
} as FfmPosition);
const W = ['1', '2', '3', '4'];

describe('ngưỡng, nhãn tuần', () => {
  it('đúng 95% là Cần chú ý, trên 95% mới Đúng tiến độ', () => {
    expect([null, 0.89, 0.9, 0.95, 0.951].map(bandOf)).toEqual(['none', 'bad', 'warn', 'warn', 'good']);
    expect([diffPct(0.93, 0.9), diffPct(null, 0.9)]).toEqual([3, null]);
  });
  it('ngày trong tuần và tháng theo thứ Năm', () => {
    expect([weekSpan(2026, '42'), weekSpan(2026, '40'), weekSpan(2027, '0')]).toEqual(['12-18/10', '28/9-4/10', '28/12-3/1']);
    expect([monthOfWeek(2027, '0'), monthOfWeek(2027, '1')]).toEqual([{ year: 2026, month: 12 }, { year: 2027, month: 1 }]);
  });
});

describe('nhận xét', () => {
  const list = [
    pos('Kho A', 'Thủ kho', [[10, 10], [10, 9], [10, 8], [10, 8]]),
    pos('Kho B', 'Lái xe', [[10, 8], [10, 8], [10, 8], [10, 7]], {}, 'Critical'),
    pos('Kho B', 'Phụ xe', [[4, 4], [4, 4], [4, 4], [4, 5]], {}, 'Closed'),
    pos('Kho C', 'Thủ kho', [[10, 8], [10, 9], [10, 10], [10, 10]], { region: 'Miền Bắc', dept: 'Coolchain' }),
  ];
  const board = buildBoard(list, W);
  it('một tuần: đổi nhóm, GAP, Critical', () => {
    const v = weekReview(board, '2', '1');
    expect(v.versus).toMatchObject({ below: 3, belowBefore: 2, fell: ['Kho A'], rose: [] });
    expect(weekReview(board, '3', '2').versus?.rose).toEqual(['Kho C']);
    expect(v.depts.map((d) => [d.row.dept, d.count, d.urgent])).toEqual([['Ambient FMCG', 2, 1], ['Coolchain', 1, 0]]);
    expect(v.topGaps[0]).toEqual({ name: 'Kho B', value: 2 });
    expect(weekReview(board, '1', null).versus).toBeNull();
  });
  it('kho: vị trí thiếu, dưới 90%, vượt Request', () => {
    const b = list.filter((p) => p.site === 'Kho B');
    expect(openGaps(b, '4')).toEqual([{ position: 'Lái xe', gap: 3 }]);
    const v = siteReview(b, '4');
    expect([v.low.length, v.urgent.length, v.over.map((x) => x.p.position), v.clear]).toEqual([1, 1, ['Phụ xe'], false]);
  });
  it('nhiều tuần: cụm tuần, đứng yên, dưới 90% suốt, dự kiến', () => {
    const win = weekWindow(W, '3', '3');
    expect(win).toEqual({ weeks: W, past: ['1', '2', '3'], next: '4' });
    const [a, b] = board.sections[0].rows;
    expect([drift(a, win, 'ffmRq'), drift(a, win, 'actual'), isStuck(b, win), isLow(b, win)]).toEqual([-20, -2, true, true]);
    const v = watchList(board, win);
    expect([v.down.map((r) => r.label), v.up.map((r) => r.label)]).toEqual([['Kho A'], ['Kho C']]);
    expect(v.next).toMatchObject({ week: '4', actual: 0, drop: null });
    // Cụm nằm hẳn sau tuần hiện tại: so trong cụm, không có dòng dự kiến.
    expect(weekWindow(W, '4', '0')).toEqual({ weeks: W, past: W, next: null });
  });
  it('cụm luôn đủ 4 tuần ở đầu năm, cuối năm và khi tuần sau chưa có số', () => {
    const year = Array.from({ length: 53 }, (_, i) => String(i));
    expect(weekWindow(year, '0', '0')).toEqual({ weeks: ['0', '1', '2', '3'], past: ['0'], next: '1' });
    expect(weekWindow(year, '1', '1').weeks).toEqual(['0', '1', '2', '3']);
    expect(weekWindow(year, '10', '10').weeks).toEqual(['8', '9', '10', '11']);
    expect(weekWindow(year, '52', '52').weeks).toEqual(['49', '50', '51', '52']);
    expect(padWeeks(['0', '1'])).toEqual(['0', '1', '2', '3']);
    expect([padWeeks([]), padWeeks(year)]).toEqual([[], year]);
    const padded = buildBoard(list, padWeeks(['3', '4']));
    expect(padded.nation!.byWeek['6']).toMatchObject({ request: 0, actual: 0, ffmRq: null });
  });
});

describe('theo tháng', () => {
  const now = [pos('Kho A', 'Thủ kho', [[10, 9]]), pos('Kho Mới', 'Thủ kho', [[10, 5]])];
  const m = (month: number, ffm_rq: number) => ({ month, dept: 'Ambient FMCG', region: 'Miền Nam', ap: 20, request: 10, actual: ffm_rq * 10, ffm_rq });
  const churn = [{ month: 2, dept: 'Ambient FMCG', region: 'Miền Nam', dc: 'Kho A', ord: 1, actual_begin: 0, actual_end: 0, ob: 3, churn: 1 }];
  it('chênh so tháng trước, OB/Churn từ bảng Attrition, cột Hiện tại từ tuần', () => {
    const b = buildMonthBoard({ monthly: [m(1, 0.8), m(2, 0.9)], monthlyDc: [{ ...m(1, 0.8), dc: 'Kho A' }], churn, churnNow: churn, positions: now, week: '1', nowMonth: 3 });
    expect(b.months).toEqual([1, 2]);
    const r = b.region.find((x) => x.kind === 'region')!;
    expect([r.byMonth[1].diff, r.byMonth[2].diff, r.byMonth[1].flow, r.byMonth[2].flow]).toEqual([null, 10, null, { ob: 3, churn: 1 }]);
    expect(r.now).toMatchObject({ request: 20, actual: 14, ffmRq: 0.7, diff: -20 });
    expect(b.dc.filter((x) => x.kind === 'site').map((x) => [x.dc, x.now?.actual])).toEqual([['Kho A', 9], ['Kho Mới', 5]]);
  });
  it('chưa có tháng nào thì chỉ có cột Hiện tại', () => {
    const b = buildMonthBoard({ monthly: [], monthlyDc: [], churn: [], churnNow: churn, positions: now, week: '1', nowMonth: 2 });
    expect([b.months, b.region.length, b.region[0].ap, b.region[0].now?.flow, b.region[0].now?.diff]).toEqual([[], 3, 20, { ob: 3, churn: 1 }, null]);
  });
});

it('ER gắn vào đúng dòng theo kho, vị trí', () => {
  const a = pos('Kho A', 'Thủ kho', [[1, 1]]);
  const er = erByLine([a], [{ region: 'Miền Nam', site: 'Kho A', position: 'Thủ kho', rank: '', week: 0, er: 2 }, { region: 'Miền Nam', site: 'Kho lạ', position: 'Thủ kho', rank: '', week: 0, er: 9 }]);
  expect([...er]).toEqual([[a.id, { 0: 2 }]]);
});

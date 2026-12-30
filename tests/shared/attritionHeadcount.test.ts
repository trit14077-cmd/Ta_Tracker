import { describe, expect, it } from 'vitest';
import { headcountFromFfm } from '../../shared/attritionHeadcount.ts';
import type { FfmMonthlyDc, FfmPosition, FfmWeeklyDc } from '../../shared/ffm.ts';
import type { ReportGroup } from '../../shared/ffmReport.ts';

const dc = (month: number, dept: string, region: string, name: string, actual: number | null): FfmMonthlyDc => ({ month, dept, region, dc: name, ap: 0, request: 0, actual, ffm_rq: null });
const pos = (dept: string, site: string, weeks: FfmPosition['weeks']): FfmPosition => ({ dept, region: 'Miền Bắc', site, position: 'x', pic: '', rank: '', ap: 0, weeks });
const off = (month: number, site: string, leavers: number) => ({ month, site, leavers, voluntary: leavers, interns: 0, no_title: 0 });
const base = { year: 2026, positions: [] as FfmPosition[], weeklyDc: [] as FfmWeeklyDc[], counts: null, report: null, today: new Date(2026, 11, 30) };

describe('headcountFromFfm', () => {
  const monthlyDc = [dc(1, 'Ambient Retail', 'North', 'DC Hưng Yên', 100), dc(2, 'Ambient Retail', 'North', 'DC Hưng Yên', 110), dc(3, 'Ambient Retail', 'North', 'DC Hưng Yên', null)];
  const report: ReportGroup[] = [{ region: 'Miền Bắc', site: 'Retail Hưng Yên', position: 'x', rank: '', c: [['m', 1, 9, 9, 9, 9, 9, 5, 0, 0, 0, 0], ['w', 2, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0]] }];

  it('đầu kỳ là cuối kỳ tháng trước; tháng đầu tính ngược từ người nghỉ và OB', () => {
    const r = headcountFromFfm({ ...base, monthlyDc, counts: [off(1, 'Retail Hưng Yên', 8)], report });
    expect(r).toEqual([
      { month: 1, dept: 'Ambient Retail', region: 'Miền Bắc', dc: 'Retail Hưng Yên', ord: 1, actual_begin: 103, actual_end: 100, ob: 5, churn: 8 },
      { month: 2, dept: 'Ambient Retail', region: 'Miền Bắc', dc: 'Retail Hưng Yên', ord: 1, actual_begin: 100, actual_end: 110, ob: 0, churn: 0 },
    ]);
  });

  it('tháng chưa chốt lấy tuần cuối đã tới, bỏ tuần 53 và tuần tương lai; kho giữ Dept của bảng tháng', () => {
    const positions = [pos('Ambient Retail', 'Retail Hưng Yên', { 9: { actual_end: 111 }, 10: { actual_end: 120 }, 14: { actual_end: 125 }, 53: { actual_end: 999 } }), pos('Ambient Retail', 'Retail Hưng Yên', { 14: { actual_end: 2 } })];
    const r = headcountFromFfm({ ...base, monthlyDc, positions });
    expect(r.map((x) => [x.month, x.actual_begin, x.actual_end])).toEqual([[1, 100, 100], [2, 100, 110], [3, 110, 127]]);
    const early = headcountFromFfm({ ...base, monthlyDc, positions, today: new Date(2026, 2, 12) });
    expect(early.find((x) => x.month === 3)?.actual_end).toBe(120);
  });

  it('khối đã có số từ FFM_summary không cộng thêm dòng của tab FFM', () => {
    const weeklyDc: FfmWeeklyDc[] = [{ week: 50, dept: 'Head Office', region: 'Miền Bắc', dc: 'Head Office - HN', ord: 1, ap: 0, request: 0, actual: 29, ob: 0, churn: 0 }];
    const r = headcountFromFfm({ ...base, monthlyDc: [], weeklyDc, positions: [pos('HRBP', 'Head Office - HN', { 50: { actual_end: 5 } })] });
    expect(r.map((x) => [x.month, x.dept, x.actual_end])).toEqual([[12, 'Head Office', 29]]);
  });

  it('năm chưa có số thì trả rỗng', () => expect(headcountFromFfm({ ...base, monthlyDc: [] })).toEqual([]));
});

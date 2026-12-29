import { describe, expect, it } from 'vitest';
import { buildMonthly, byDeptRegion, groupedSheetOrder, headOfficeLast, isoWeekRange, regionEn } from '../../shared/ffmSummary.ts';
import type { FfmMonthly } from '../../shared/ffm.ts';

describe('isoWeekRange', () => {
  it('khớp ô From/To trên Sheet 2026', () => {
    expect(isoWeekRange(2026, 15)).toEqual({ from: '06/04', to: '12/04' });
    expect(isoWeekRange(2026, 17)).toEqual({ from: '20/04', to: '26/04' });
  });
  it('tuần 1 có thể bắt đầu từ năm trước', () => expect(isoWeekRange(2026, 1)).toEqual({ from: '29/12', to: '04/01' }));
});

describe('thứ tự bảng 2027', () => {
  const row = (dept: string, region: string, site: string) => ({ dept, region, site });
  const excel = [
    row('Ambient Retail', 'Miền Bắc', 'Retail Hưng Yên'), row('IT', 'Miền Bắc', 'Retail Hưng Yên'),
    row('Ambient Retail', 'Miền Bắc', 'Retail Bắc Ninh'), row('HR', 'Miền Nam', 'HO-HCM'),
    row('Ambient Retail', 'Miền Nam', 'HO-HCM'), row('Ambient Retail', 'Miền Nam', 'Retail Cần Thơ'),
  ];
  const at = (list: typeof excel) => list.map((p) => excel.indexOf(p));
  it('theo Excel, HO cuối cùng', () => expect(at(headOfficeLast(excel))).toEqual([0, 1, 2, 5, 3, 4]));
  it('gom khối, vùng theo thứ tự Excel, HO cuối cùng', () => expect(at(groupedSheetOrder(excel))).toEqual([0, 2, 5, 1, 3, 4]));
});

describe('thứ tự và vùng như Sheet', () => {
  it('Dept rồi Bắc, Nam, Trung', () => {
    const list = [
      { dept: 'Ambient Retail', region: 'Miền Bắc' },
      { dept: 'Ambient FMCG', region: 'Miền Trung' },
      { dept: 'Ambient FMCG', region: 'Miền Nam' },
      { dept: 'Ambient FMCG', region: 'Miền Bắc' },
    ].sort(byDeptRegion);
    expect(list.map((x) => `${x.dept}/${regionEn(x.region)}`))
      .toEqual(['Ambient FMCG/North', 'Ambient FMCG/South', 'Ambient FMCG/Central', 'Ambient Retail/North']);
  });
  it('lọc "Miền Bắc" vẫn ra số theo tháng ghi "North"', () => {
    const m: FfmMonthly = { month: 1, dept: 'Ambient FMCG', region: 'North', ap: 10, request: 8, actual: 6, ffm_rq: 0.75 };
    expect(buildMonthly([m], { region: ['Miền Bắc'] }).rows).toHaveLength(3);
    expect(buildMonthly([m], { region: ['Miền Nam'] }).rows).toHaveLength(0);
  });
});

import { describe, expect, it } from 'vitest';
import { buildMonthly, byDeptRegion, bySiteGroup, clusterOrder, groupedSheetOrder, isoWeekRange, regionEn } from '../../shared/ffmSummary.ts';
import type { FfmMonthly } from '../../shared/ffm.ts';

describe('isoWeekRange', () => {
  it('khớp ô From/To trên Sheet 2026', () => {
    expect(isoWeekRange(2026, 15)).toEqual({ from: '06/04', to: '12/04' });
    expect(isoWeekRange(2026, 17)).toEqual({ from: '20/04', to: '26/04' });
  });
  it('tuần 1 có thể bắt đầu từ năm trước', () => expect(isoWeekRange(2026, 1)).toEqual({ from: '29/12', to: '04/01' }));
});

describe('thứ tự bảng 2027', () => {
  const row = (dept: string, region: string, site: string, rank = '', sub_dept = dept) => ({ dept, region, site, sub_dept, rank });
  const excel = [
    row('Ambient Retail', 'Miền Bắc', 'Retail Hưng Yên'), row('IT', 'Miền Bắc', 'Retail Hưng Yên'),
    row('Ambient Retail', 'Miền Bắc', 'Retail Bắc Ninh'), row('HR', 'Miền Nam', 'HO-HCM'),
    row('Ambient Retail', 'Miền Nam', 'HO-HCM'), row('Ambient Retail', 'Miền Nam', 'Retail Cần Thơ'),
  ];
  const at = (list: typeof excel) => list.map((p) => excel.indexOf(p));
  it('theo Excel, HO cuối cùng', () => expect(at(clusterOrder(excel))).toEqual([0, 1, 2, 5, 3, 4]));
  it('gom từng kho rồi HO; trong đó theo Unit, Dept, rank cao xuống thấp', () => {
    const ho = (dept: string, sub: string, rank: string) => row(dept, 'Miền Nam', 'HO-HCM', rank, sub);
    const list = [
      row('Ambient Retail', 'Miền Bắc', 'Retail Hưng Yên', '5A'), ho('Finance', 'Finance', '5A'), ho('Finance', 'Finance', '4C/4B'),
      ho('Finance', 'Finance-FMCG', '5A/5B/5C'), ho('HR', 'HR', ''), ho('Finance', 'Finance', '4A/3C'), ho('Finance', 'Finance-FMCG', '4B/4C'),
      row('Security', 'Miền Bắc', 'Retail Hưng Yên', '3A'), ho('Finance', 'Finance', '4B'), ho('HR', 'HR', '2'), ho('Finance', 'Finance', '3B'),
    ];
    expect(clusterOrder(list).map((p) => list.indexOf(p))).toEqual([0, 7, 10, 5, 8, 2, 1, 6, 3, 9, 4]);
  });
  it('dòng mới thêm (cuối danh sách) tự vào đúng kho, đúng Dept, đúng rank', () => {
    const list = [
      row('FMCG', 'Miền Bắc', 'FMCG A', '4A'), row('FMCG', 'Miền Bắc', 'FMCG A', '6A'), row('Security', 'Miền Bắc', 'FMCG A', '5B'),
      row('FMCG', 'Miền Bắc', 'FMCG B', '4A'), row('FMCG', 'Miền Bắc', 'FMCG A', '5A'),
    ];
    expect(clusterOrder(list).map((p) => list.indexOf(p))).toEqual([0, 4, 1, 2, 3]);
  });
  it('gom khối, vùng theo thứ tự Excel, HO cuối cùng', () => expect(at(groupedSheetOrder(excel))).toEqual([0, 2, 5, 1, 3, 4]));
});

describe('FFM Week, FFM Month 2027 xếp theo kho', () => {
  const p = (dept: string, region: string, site: string) => ({ dept, region, site });
  const list = [
    p('Ambient Retail', 'Miền Bắc', 'HO-HN'), p('Security', 'Miền Bắc', 'Retail Hưng Yên'), p('Coolchain', 'Miền Nam', 'Coolchain HCM'), p('IT', 'Miền Nam', 'HO-HCM'),
    p('Ambient Retail', 'Miền Trung', 'Retail Đà Nẵng'), p('Ambient Retail', 'Miền Bắc', 'Retail Hưng Yên'), p('Security', 'Miền Nam', 'FMCG Tân Bình'), p('Transportation', 'Miền Nam', 'Kho khác'),
  ];
  it('FMCG, Retail, Coolchain, HO; Unit khác tính vào khối của kho', () => {
    expect(bySiteGroup(list).map((x) => `${x.dept}/${x.site}`)).toEqual([
      'Ambient FMCG/FMCG Tân Bình', 'Ambient Retail/Retail Hưng Yên', 'Ambient Retail/Retail Hưng Yên', 'Ambient Retail/Retail Đà Nẵng',
      'Coolchain/Coolchain HCM', 'Head Office/HO-HN', 'Head Office/HO-HCM', 'Transportation/Kho khác',
    ]);
  });
  it('không sửa dữ liệu gốc', () => { bySiteGroup(list); expect(list[0].dept).toBe('Ambient Retail'); });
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

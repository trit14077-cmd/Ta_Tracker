import { describe, expect, it } from 'vitest';
import { buildMonthlyDc, buildSummary } from '../../shared/ffmSummary.ts';
import type { FfmPosition } from '../../shared/ffm.ts';

const pos = (dept: string, region: string, site: string, ap: number, w: Record<string, unknown>): FfmPosition =>
  ({ dept, region, site, position: 'x', pic: '', rank: '', ap, weeks: { '15': w } }) as unknown as FfmPosition;

const data = [
  pos('Retail', 'Bắc', 'DC A', 10, { request: 10, actual_end: 8, ob: 1, attrition: 2 }),
  pos('Retail', 'Bắc', 'DC B', 5, { request: 5, actual_end: 5, ob: 0, attrition: 0 }),
  pos('Retail', 'Nam', 'DC C', 20, { request: 18, actual_end: 15, ob: 3, attrition: 1 }),
  pos('FMCG', 'Bắc', 'DC D', 7, { request: 7, actual_end: 7, ob: 0, attrition: 0 }),
];

describe('buildSummary', () => {
  it('theo vùng: dòng vùng, tổng dept, tổng toàn quốc', () => {
    const r = buildSummary(data, ['15'], 'region');
    expect(r.map((x) => x.kind)).toEqual(['region', 'region', 'dept', 'region', 'dept', 'grand']);
    const retail = r.find((x) => x.kind === 'dept' && x.dept === 'Retail')!;
    expect(retail.byWeek['15'].request).toBe(33);
    expect(retail.byWeek['15'].actual).toBe(28);
    expect(retail.byWeek['15'].gap).toBe(5);
    expect(retail.byWeek['15'].ob).toBe(4);
    expect(retail.byWeek['15'].attrition).toBe(3);
    expect(r[r.length - 1].byWeek['15'].request).toBe(40);
  });
  it('theo DC: có dòng site và tổng vùng', () => {
    const r = buildSummary(data, ['15'], 'site');
    expect(r.filter((x) => x.kind === 'site').map((x) => x.label)).toEqual(['DC A', 'DC B', 'DC C', 'DC D']);
    expect(r[2].kind).toBe('region');
    expect(r[2].byWeek['15'].request).toBe(15);
  });
  it('không có dữ liệu thì không có dòng', () => expect(buildSummary([], ['15'], 'region')).toEqual([]));
});

import { buildMonthly } from '../../shared/ffmSummary.ts';
import type { FfmMonthly } from '../../shared/ffm.ts';

describe('buildMonthly (RPV2)', () => {
  const m = (month: number, dept: string, region: string, ap: number, request: number | null, actual: number | null, ffm_rq: number | null): FfmMonthly =>
    ({ month, dept, region, ap, request, actual, ffm_rq });
  const data = [
    m(1, 'Retail', 'North', 100, 80, 72, 0.9), m(2, 'Retail', 'North', 100, 80, 80, 1),
    m(1, 'Retail', 'South', 50, 40, 30, 0.75), m(2, 'Retail', 'South', 50, 40, 40, 1),
    m(1, 'FMCG', 'North', 20, 20, 20, 1), m(2, 'FMCG', 'North', 20, null, null, null),
  ];
  it('có dòng tổng Dept và toàn quốc, AP không cộng lặp theo tháng', () => {
    const { months, rows } = buildMonthly(data);
    expect(months).toEqual([1, 2]);
    expect(rows.map((r) => r.kind)).toEqual(['row', 'row', 'dept', 'row', 'dept', 'grand']);
    const retail = rows.find((r) => r.kind === 'dept' && r.dept === 'Retail')!;
    expect(retail.ap).toBe(150);
    expect(retail.byMonth[1]).toMatchObject({ request: 120, actual: 102 });
    expect(retail.byMonth[1].ffmRq).toBeCloseTo(0.85);
    const grand = rows[rows.length - 1];
    expect(grand.ap).toBe(170);
    expect(grand.byMonth[1].request).toBe(140);
  });
  it('tháng không có số thì để trống, không thành 0', () => {
    const fm = buildMonthly(data).rows.find((r) => r.kind === 'dept' && r.dept === 'FMCG')!;
    expect(fm.byMonth[2]).toEqual({ request: null, actual: null, ffmRq: null });
  });
  it('lọc theo dept', () => expect(buildMonthly(data, { dept: ['FMCG'] }).rows.map((r) => r.kind)).toEqual(['row', 'dept', 'grand']));
});

describe('buildMonthlyDc', () => {
  const r = (month: number, region: string, dc: string, ap: number, request: number, actual: number) =>
    ({ month, dept: 'Ambient FMCG', region, dc, ap, request, actual, ffm_rq: null });
  it('có dòng tổng vùng, tổng Dept và toàn quốc; AP tính một lần mỗi DC', () => {
    const { months, rows } = buildMonthlyDc([
      r(1, 'North', 'A', 44, 33, 29), r(2, 'North', 'A', 44, 33, 30), r(1, 'North', 'B', 17, 12, 9), r(1, 'South', 'C', 45, 35, 35),
    ]);
    expect(months).toEqual([1, 2]);
    expect(rows.map((x) => x.kind)).toEqual(['dc', 'dc', 'region', 'dc', 'region', 'dept', 'grand']);
    const north = rows[2];
    expect(north.ap).toBe(61);
    expect(north.byMonth[1]).toMatchObject({ request: 45, actual: 38 });
    expect(rows[6].ap).toBe(106);
  });
});

import { describe, expect, it } from 'vitest';
import { buildSummary } from '../../shared/ffmSummary.ts';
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

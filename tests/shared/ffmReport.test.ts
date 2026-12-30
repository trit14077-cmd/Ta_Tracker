import { describe, expect, it } from 'vitest';
import type { FfmPosition } from '../../shared/ffm.ts';
import { convOf, erRate, noCounts, planOf, reportByLine, yearCounts, type ReportGroup } from '../../shared/ffmReport.ts';

const pos = (id: number, site: string, position: string, rank: string) => ({ id, region: 'Miền Bắc', site, position, rank, weeks: {} }) as unknown as FfmPosition;
const group = (site: string, position: string, rank: string, c: ReportGroup['c']): ReportGroup => ({ region: 'Miền Bắc', site, position, rank, c });

describe('Report Week / Report Month', () => {
  it('Plan khớp dòng Tổng tuần 15 của file report-ver2 (Needs 84)', () => {
    expect(planOf(84).map((x) => Number(x.toFixed(2)))).toEqual([660.59, 449.2, 265.03, 156.37, 106.33, 84]);
    expect(planOf(0)).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it('tỉ lệ khớp dòng Tổng cả năm của file report_bymonth', () => {
    const c = { ...noCounts(), leads: 10081, r1: 5319, lu: 4730, su: 3024, r2: 1741, ob: 1111, er: 551, er30: 684, er60: 621 };
    expect(convOf(c).map((x) => x!.toFixed(3))).toEqual(['0.528', '0.889', '0.639', '0.576', '0.638']);
    expect([erRate(c), erRate(c, 'er30'), erRate(c, 'er60')].map((x) => x!.toFixed(2))).toEqual(['0.50', '0.62', '0.56']);
    expect(convOf(noCounts())).toEqual([null, null, null, null, null]);
    expect(erRate(noCounts())).toBeNull();
  });
  it('ghép theo kho, vị trí; trùng thì theo Rank; không có dòng thì vào missed', () => {
    const a = pos(1, 'Kho A', 'Thủ kho', '5A'), b = pos(2, 'Kho A', 'Thủ kho', '6A');
    const { lines, missed } = reportByLine([a, b], [
      group('Kho A', 'Thủ kho', '6A', [['m', 1, 5, 4, 3, 2, 1, 1, 0, 1, 1, 1], ['m', 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0], ['w', 0, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0]]),
      group('kho  a', 'thủ kho', '6A', [['m', 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]]),
      group('Kho lạ', 'Thủ kho', '6A', [['m', 1, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0]]),
    ]);
    expect(lines.has(a)).toBe(false);
    expect(lines.get(b)!.m['1'].leads).toBe(6);
    expect(lines.get(b)!.w['0'].leads).toBe(7);
    expect(yearCounts(lines.get(b)!.m)).toMatchObject({ leads: 8, r1: 4, ob: 1, er60: 1 });
    expect(missed.m['1'].leads).toBe(9);
  });
});

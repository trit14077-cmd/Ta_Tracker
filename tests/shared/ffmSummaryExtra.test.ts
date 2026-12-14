import { describe, expect, it } from 'vitest';
import { parseFfmSummaryExtra, summaryPositions, totalsForWeek, weeklyDcAsPositions, type FfmPosition } from '../../shared/ffm.ts';

const title = (name: string) => ['', name, '', '', '', 'FULFILLMENT W15', '', '', 'From', '06/04', 'To', '12/04', '', 'FULFILLMENT W16'];
const head = ['', 'Region', 'DC', 'AP2026', '', 'Request', 'Actual', 'OB', 'Churn', 'GAP', 'FFM/AP', 'FFM/RQ', '', 'Request', 'Actual', 'OB', 'Churn', 'GAP'];
const sheet: string[][] = [
  ['', 'Dept', 'Region'],
  ['', 'Cool Chain', 'Total North', '19', '', '19', '18'],
  title('AMBIENT FMCG'),
  head,
  ['', 'North', 'TTPP Hải Dương', '44', '', '33', '32'],
  title('COOLCHAIN'),
  head,
  ['', 'North', 'Cool Chain Hà Nội', '8', '', '8', '8', '-', '-', '-', '100%', '100%', '', '8', '7', '1', '-', '1'],
  ['', '', 'Cool Chain Hà Nam', '11', '', '11', '10', '-', '-', '1', '91%', '91%', '', '11', '10', '-', '2', '1'],
  ['', 'Total North', '', '19', '', '19', '18'],
  [],
  ['', 'Total Cool Chain', '', '19', '', '19', '18'],
  [],
  title('HEAD OFFICE'),
  head.map((h) => (h === 'DC' ? 'Unit' : h)),
  ['', 'South', 'Head Office', '112', '', 'x', '110', '1', '-', '2', '98%', '98%', '', '112', '112', '3', '1', '-'],
];

describe('parseFfmSummaryExtra', () => {
  const rows = parseFfmSummaryExtra(sheet);
  it('chỉ lấy Cool Chain và Head Office, mỗi DC mỗi tuần một dòng, bỏ dòng Total', () => {
    expect(rows).toHaveLength(6);
    expect([...new Set(rows.map((r) => r.dc))]).toEqual(['Cool Chain Hà Nội', 'Cool Chain Hà Nam', 'Head Office']);
  });
  it('đúng tuần, vùng, số; ô chữ hoặc "-" thành null', () => {
    expect(rows.find((r) => r.dc === 'Cool Chain Hà Nam' && r.week === 16))
      .toEqual({ week: 16, dept: 'Cool Chain', region: 'Miền Bắc', dc: 'Cool Chain Hà Nam', ord: 2, ap: 11, request: 11, actual: 10, ob: null, churn: 2 });
    expect(rows.find((r) => r.dc === 'Head Office' && r.week === 15))
      .toMatchObject({ dept: 'Head Office', region: 'Miền Nam', ap: 112, request: null, actual: 110, ob: 1 });
  });
  it('copy từ cột B vẫn đọc được', () => expect(parseFfmSummaryExtra(sheet.map((r) => r.slice(1)))).toEqual(rows));
});

describe('weeklyDcAsPositions', () => {
  const rows = parseFfmSummaryExtra(sheet);
  it('cộng được như số tab FFM', () => {
    const t = totalsForWeek(weeklyDcAsPositions(rows), '16');
    expect(t).toMatchObject({ ap: 131, request: 131, actual: 129, ob: 4, attrition: 3, gap: 2 });
  });
});

describe('summaryPositions', () => {
  const extra = weeklyDcAsPositions(parseFfmSummaryExtra(sheet));
  const own = (dept: string, site: string): FfmPosition => ({ dept, region: 'Miền Nam', site, position: 'X', pic: '', rank: '', ap: 1, weeks: {} });
  const tab = [own('C&B', 'Head Office'), own('Finance', 'Head Office - HN'), own('Coolchain', 'Cool Chain HCM'), own('Ambient FMCG', 'Head Office')];
  it('gom phòng ban văn phòng thành Head Office, kho giữ nguyên', () => {
    expect(summaryPositions(tab, []).map((p) => p.dept)).toEqual(['Head Office', 'Head Office', 'Cool Chain', 'Ambient FMCG']);
  });
  it('đã nhập FFM_summary thì không cộng thêm số tab FFM của khối đó', () => {
    expect(summaryPositions(tab, extra)).toEqual([expect.objectContaining({ dept: 'Ambient FMCG' }), ...extra]);
  });
});

import { describe, expect, it } from 'vitest';
import { churnMonths, churnOf, parseChurnTable } from '../../shared/ffmChurn.ts';

const head = ['', 'Region', 'DC', '', 'Actual Begin', 'Actual End', 'OB ', 'Churn ', '% Churn', '', 'Actual Begin', 'Actual End', 'OB ', 'Churn ', '% Churn'];
const title = (name: string) => ['', name, '', '', "Jan'26", '', '', '', '', '', "Feb'26"];
const sheet: string[][] = [
  ['', 'CHURN 2026 _MoM', '', '', "Jan'26", '', '', '', '', '', "Feb'26"],
  ['', 'Dept', 'Region', '', 'Actual Begin', 'Actual End', 'OB ', 'Churn', '% Churn'],
  ['', 'Ambient FMCG', 'Total North', '', '108', '107', '3', '4', '4%'],
  [],
  title('AMBIENT FMCG'),
  head,
  ['', 'North', 'TTPP Hải Phòng', '', '11', '9', '1', '3', '30%', '', '9', '10', '-', '-', '-'],
  ['', '', 'TTPP Hưng Yên', '', '1,000', '69', '2', '1', '1%', '', '', '', '', '', ''],
  ['', 'Total North', '', '', '1011', '78', '3', '4', '4%'],
];

describe('parseChurnTable', () => {
  const { year, rows } = parseChurnTable(sheet);
  it('đọc số từng DC, bỏ bảng tổng đầu tab và dòng Total; ô trống cả tháng thì bỏ', () => {
    expect(year).toBe(2026);
    expect(rows.map((r) => [r.month, r.dc])).toEqual([[1, 'FMCG Hải Phòng'], [2, 'FMCG Hải Phòng'], [1, 'FMCG Hưng Yên']]);
    expect(rows[1]).toMatchObject({ region: 'Miền Bắc', actual_begin: 9, actual_end: 10, ob: 0, churn: 0 });
    expect(rows[2].actual_begin).toBe(1000);
  });
  it('copy từ cột B vẫn đọc được', () => expect(parseChurnTable(sheet.map((r) => r.slice(1))).rows).toEqual(rows));
});

describe('churnOf', () => {
  const row = (month: number, actual_begin: number, actual_end: number, ob: number, churn: number) =>
    ({ month, dept: 'D', region: 'R', dc: 'A', ord: 1, actual_begin, actual_end, ob, churn });
  // Total Ambient FMCG Q1'26 trên Sheet: 400 → 425, OB 60, Churn 36, 9%.
  const q1 = [row(1, 400, 401, 10, 9), row(2, 401, 409, 6, 11), row(3, 409, 425, 44, 16)];
  it('quý: đầu tháng đầu, cuối tháng gần nhất, chia trung bình', () => {
    const v = churnOf(q1, [1, 2, 3]);
    expect(v).toMatchObject({ begin: 400, end: 425, ob: 60, churn: 36 });
    expect(Math.round((v.pct ?? 0) * 1000) / 10).toBe(8.7);
  });
  it('tháng chưa có số cuối kỳ thì lấy tháng trước đó; kỳ trống thì không có %', () => {
    expect(churnOf([...q1.slice(0, 2), row(3, 0, 0, 0, 0)], [1, 2, 3]).end).toBe(409);
    expect(churnOf(q1, [10, 11, 12]).pct).toBeNull();
    expect(churnMonths([...q1, row(4, 0, 0, 0, 0)])).toEqual([1, 2, 3]);
  });
});

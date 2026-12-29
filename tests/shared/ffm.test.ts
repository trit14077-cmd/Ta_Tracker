import { describe, expect, it } from 'vitest';
import {
  defaultWeek, distinctValues, ffmTone, filterPositions, isoWeek, parseFfmCell, parseFfmTable, parseFfmTsv,
  parseRpv2Table, parseRpv2DcTable, totalsByDept, totalsByDeptRegion, totalsForWeek, weeksWithActuals,
} from '../../shared/ffm.ts';

// Cấu trúc giống sheet thật: 7 cột gốc, mỗi tuần 14 cột (13 trường + 1 cột trống).
const FIELDS = ['Request', 'Actual Begin', 'Actual End', 'FFM/AP', 'FFM/RQ', 'GAP', 'Attrition', 'Status', 'Needs', 'OB', 'Incoming', 'GAP/Needs', 'Remark'];

function weekBlock(w: string, vals: string[]): { labels: string[]; headers: string[]; values: string[] } {
  const labels = [`Week ${w}`, 'From', '01/01', 'To', '07/01', '', '', '', '', '', '', '', '', ''];
  const headers = [...FIELDS.map((f) => `${f} W${w}`), ''];
  return { labels, headers, values: [...vals, ''] };
}

// Mỗi vị trí ở tuần 15: request 10, actual_end 8, attrition 1, ob 1.
const W15 = ['10', '9', '8', '100%', '80%', '2', '1', 'On-hold', '-', '1', '-', '-', 'ghi chú'];
const W16 = ['10', '10', '10', '100%', '100%', '0', '', '', '-', '-', '-', '-', ''];

function sampleSheet(): string[][] {
  const w15 = weekBlock('15', W15);
  const w16 = weekBlock('16', W16);
  const row1 = ['FULFILLMENT UPDATE', '', '', '', '', '', '1222', ...w15.labels, ...w16.labels];
  const row2 = new Array(row1.length).fill('');
  const row3 = ['Dept', 'Region', 'Site', 'Position', 'PIC', 'Rank', 'AP2026', ...w15.headers, ...w16.headers];
  const p1 = ['Ambient FMCG', 'Miền Bắc', 'DC A', 'Thủ kho', 'TA1', '4A', '20', ...w15.values, ...w16.values];
  const p2 = ['Ambient FMCG', 'Miền Bắc', 'DC A', 'Bảo vệ', 'TA1', '3A', '5', ...w15.values, ...w16.values];
  const p3 = ['Ambient Retail', 'Miền Nam', 'DC B', 'Data', 'TA2', '5A', '0', ...w15.values, ...w16.values];
  return [row1, row2, row3, p1, p2, p3];
}

describe('parseFfmCell', () => {
  it('"-" và ô trống thành null; phần trăm thành phân số; số thành số; chữ giữ nguyên', () => {
    expect(parseFfmCell('  -   ')).toBeNull();
    expect(parseFfmCell('')).toBeNull();
    expect(parseFfmCell('89%')).toBeCloseTo(0.89);
    expect(parseFfmCell(' 12 ')).toBe(12);
    expect(parseFfmCell('On-hold')).toBe('On-hold');
  });
});

describe('parseFfmTable', () => {
  it('tách vị trí và các tuần theo tiêu đề', () => {
    const list = parseFfmTable(sampleSheet());
    expect(list).toHaveLength(3);
    expect(list[0]).toMatchObject({ dept: 'Ambient FMCG', region: 'Miền Bắc', site: 'Retail A', position: 'Thủ kho', pic: 'TA1', rank: '4A', ap: 20 });
    expect(Object.keys(list[0].weeks).sort()).toEqual(['15', '16']);
    expect(list[0].weeks['15']).toMatchObject({ request: 10, actual_end: 8, ffm_rq: 0.8, status: 'On-hold', ob: 1, attrition: 1, remark: 'ghi chú' });
    expect(list[0].weeks['15'].needs).toBeNull();
  });

  it('tuần trùng nhãn (W52 lặp lại, thực là Week 53) lấy số tuần từ dòng nhãn', () => {
    const rows = sampleSheet();
    rows[0][7 + 14] = 'Week 53';
    const list = parseFfmTable(rows);
    expect(Object.keys(list[0].weeks).sort()).toEqual(['15', '53']);
  });
});

describe('parseRpv2Table', () => {
  it('đọc mỗi tháng từ nhãn End Mon\'yy và bỏ dòng tổng', () => {
    const rows: string[][] = [
      [],
      ['', 'FULFILLMENT UPDATE_MoM', '', '', '', "End Jan'26", '', '', '', "End Feb'26"],
      ['', 'Dept', 'Region', 'AP2026', '', 'Request', 'Actual', 'FFM/RQ', '', 'Request', 'Actual', 'FFM/RQ'],
      ['', 'Ambient FMCG', 'Total North', '140', '', '120', '107', '89%', '', '129', '108', '84%'],
      ['', 'Total Ambient FMCG', '', '140', '', '120', '107', '89%', '', '129', '108', '84%'],
    ];
    const out = parseRpv2Table(rows);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ month: 1, dept: 'Ambient FMCG', region: 'North', ap: 140, request: 120, actual: 107, ffm_rq: 0.89 });
    expect(out[1]).toMatchObject({ month: 2, request: 129, actual: 108 });
  });
});

describe('tổng và nhóm', () => {
  const list = parseFfmTable(sampleSheet());

  it('tổng một tuần: AP 25, request 30, actual 24, FFM/AP 0.96, FFM/RQ 0.8', () => {
    const t = totalsForWeek(list, '15');
    expect(t.ap).toBe(25);
    expect(t.request).toBe(30);
    expect(t.actual).toBe(24);
    expect(t.gap).toBe(6);
    expect(t.ob).toBe(3);
    expect(t.attrition).toBe(3);
    expect(t.ffmAp).toBeCloseTo(0.96);
    expect(t.ffmRq).toBeCloseTo(0.8);
  });

  it('nhóm theo dept × region và theo dept', () => {
    const byDR = totalsByDeptRegion(list, '15');
    expect(byDR.get('Ambient FMCG|Miền Bắc')).toMatchObject({ ap: 25, request: 20, actual: 16 });
    const byDept = totalsByDept(list, '15');
    expect(byDept.get('Ambient Retail')?.ffmAp).toBeNull();
  });

  it('lọc theo dept và gợi ý PIC', () => {
    expect(filterPositions(list, { dept: ['Ambient FMCG'] })).toHaveLength(2);
    expect(filterPositions(list, { pic: ['TA2'] })).toHaveLength(1);
    expect(distinctValues(list, 'pic')).toEqual(['TA1', 'TA2']);
  });

  it('tuần có số thực tế và tuần mặc định không vượt quá tuần ISO hiện tại', () => {
    expect(weeksWithActuals(list)).toEqual(['15', '16']);
    // 2/12/2026 là tuần ISO 49; tuần có số lớn nhất là 16 nên chọn 16.
    expect(defaultWeek(list, new Date(2026, 11, 2))).toBe('16');
    // Ngày 2/4/2026 là tuần ISO 14, chưa có tuần nào ≤ 14 nên không có mặc định theo lịch
    expect(defaultWeek(list, new Date(2026, 3, 2))).toBeNull();
  });
});

describe('isoWeek', () => {
  it('khớp với tuần của sheet', () => {
    expect(isoWeek(new Date(2026, 3, 6))).toBe(15); // thứ Hai 06/04 = W15
    expect(isoWeek(new Date(2026, 11, 2))).toBe(49);
    expect(isoWeek(new Date(2026, 11, 28))).toBe(53);
  });
});

describe('ffmTone', () => {
  it('ngưỡng 90% và 95% (theo Sheet)', () => {
    expect(ffmTone(null)).toBe('none');
    expect(ffmTone(0.89)).toBe('bad');
    expect(ffmTone(0.9)).toBe('warn');
    expect(ffmTone(0.95)).toBe('good');
  });
});

describe('parseFfmTsv', () => {
  it('tách ô bằng tab, bỏ dòng trống cuối', () => {
    expect(parseFfmTsv('a\tb\n1\t2\n\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseFfmTsv('a\r\nb')).toEqual([['a'], ['b']]);
  });
});

describe('parseRpv2DcTable', () => {
  const row = (...c: string[]) => ['', ...c];
  const rows = [
    [],
    row('FULFILLMENT UPDATE_MoM', '', '', '', "End Jan'26", '', '', '', "End Feb'26"),
    row('Dept', 'Region', 'AP2026', '', 'Request', 'Actual', 'FFM/RQ', '', 'Request', 'Actual', 'FFM/RQ'),
    row('Ambient FMCG', 'Total North', '140', '', '120', '107', '89%', '', '129', '108', '84%'),
    [],
    row('AMBIENT FMCG', '', '', '', "End Jan'26", '', '', '', "End Feb'26"),
    row('Region', 'DC', 'AP2026', '', 'Request', 'Actual', 'FFM/RQ', '', 'Request', 'Actual', 'FFM/RQ'),
    row('North', 'TTPP Hải Dương', '44', '', '33', '29', '88%', '', '33', '29', '88%'),
    row('', 'TTPP Hải Phòng', '17', '', '12', '9', '75%', '', '17', '10', '59%'),
    row('Total North', '', '140', '', '120', '107', '89%', '', '129', '108', '84%'),
    row('South', 'TTPP Hậu Giang', '45', '', '35', '35', '100%', '', '43', '37', '86%'),
    row('Total FMCG', '', '478', '', '428', '401', '94%'),
    [],
    row('COOLCHAIN', '', '', '', "End Jan'26"),
    row('Region', 'DC', 'AP2026', '', 'Request', 'Actual', 'FFM/RQ'),
    row('North', 'Cool Chain Hà Nội', '8', '', '8', '8', '100%'),
  ];
  it('đọc DC theo khối, vùng kế thừa, bỏ dòng tổng', () => {
    const out = parseRpv2DcTable(rows);
    const jan = out.filter((r) => r.month === 1);
    expect(jan.map((r) => `${r.dept}|${r.region}|${r.dc}`)).toEqual([
      'Ambient FMCG|North|FMCG Hải Dương', 'Ambient FMCG|North|FMCG Hải Phòng', 'Ambient FMCG|South|FMCG Hậu Giang', 'Coolchain|North|Coolchain Hà Nội',
    ]);
    expect(jan[1]).toMatchObject({ ap: 17, request: 12, actual: 9 });
    expect(out.filter((r) => r.month === 2 && r.dc === 'FMCG Hải Phòng')[0]).toMatchObject({ request: 17, actual: 10 });
  });
  it('tab không có khối theo DC thì trả về rỗng', () => {
    expect(parseRpv2DcTable(rows.slice(0, 5))).toEqual([]);
  });
});

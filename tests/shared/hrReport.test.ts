import { describe, expect, it } from 'vitest';
import type { FfmChurnRow } from '../../shared/ffmChurn.ts';
import {
  costOf, isBlueCollar, isInvoluntary, parseAttrition, parseCost, parseMonthCell, rankMap, reportPeriod,
  sitesOfDept, splitOf, torMonths, torMtd, torPeriod, unmappedSites,
  churnWithRaw, countLeavers, weekLimit, type LeaverRow,
} from '../../shared/hrReport.ts';

const ch = (month: number, dc: string, begin: number, end: number, churn: number, dept = 'Ambient FMCG'): FfmChurnRow =>
  ({ month, dept, region: 'Miền Bắc', dc, ord: 1, actual_begin: begin, actual_end: end, ob: 0, churn });

describe('%TOR', () => {
  const rows = [ch(1, 'A', 100, 100, 10), ch(2, 'A', 100, 50, 30)];
  it('tháng = số nghỉ ÷ TB đầu kỳ, cuối kỳ', () => {
    const t = torMonths(rows, [1, 2]);
    expect(t[0].pct).toBeCloseTo(0.1);
    expect(t[1].pct).toBeCloseTo(30 / 75);
  });
  it('cộng dồn: số nghỉ cả kỳ ÷ TB(đầu tháng đầu, cuối tháng cuối)', () => {
    expect(torPeriod(rows, [1, 2], 'cum')).toBeCloseTo(40 / 75);
  });
  it('trung bình tháng: trung bình %TOR các tháng', () => {
    expect(torPeriod(rows, [1, 2], 'avg')).toBeCloseTo((0.1 + 0.4) / 2);
    expect(torPeriod(rows, [], 'avg')).toBeNull();
  });
  it('MTD chia cho nhân sự cuối tháng trước', () => {
    expect(torMtd(5, 50)).toBeCloseTo(0.1);
    expect(torMtd(5, 0)).toBeNull();
  });
});

describe('phân loại người nghỉ', () => {
  it('công ty cho nghỉ theo phân loại hoặc lý do', () => {
    expect(isInvoluntary('Công ty cho nghỉ', '')).toBe(true);
    expect(isInvoluntary('Tự nguyện', 'Vi phạm quy định công ty')).toBe(true);
    expect(isInvoluntary('Tự nguyện', 'Lý do gia đình')).toBe(false);
  });
  it('khối theo Rank FFM, không có thì theo tên chức danh', () => {
    const rk = rankMap([{ position: 'Nhân viên kho', rank: '6' }, { position: 'Nhân viên kho', rank: '6A' }, { position: 'Nhân viên kho', rank: '5' },
      { position: 'Nhân viên kế toán', rank: '5' }]);
    expect(isBlueCollar('Nhân viên kho', rk)).toBe(true);
    expect(isBlueCollar('Nhân viên kế toán', rk)).toBe(false);
    expect(isBlueCollar('Công nhân bốc xếp', rk)).toBe(true);
    expect(isBlueCollar('Nhân viên kế hoạch', rk)).toBe(false);
    expect(isBlueCollar('Trưởng kho', rk)).toBe(false);
  });
});

describe('parseMonthCell', () => {
  it.each([
    ["Jan'26", { y: 2026, m: 1 }], ['Feb-2026', { y: 2026, m: 2 }], ['03/2026', { y: 2026, m: 3 }],
    ['2026-04-15', { y: 2026, m: 4 }], ['15/05/2026', { y: 2026, m: 5 }], ['', null], ['abc', null], ['13/2026', null],
  ])('%s', (s, want) => expect(parseMonthCell(s)).toEqual(want));
});

describe('parseAttrition', () => {
  const sheet = [
    ['Danh sách nghỉ việc'],
    ['STT', 'Họ tên', 'Nhóm', 'Chức danh', 'Month', 'Ngày nghỉ việc', 'Phân loại nghỉ việc', 'Lý do nghỉ việc'],
    ['1', 'Người A', 'DC A', 'Nhân viên kho', "Jan'26", '05/01/2026', 'Tự nguyện', 'Gia đình'],
    ['2', 'Người B', 'DC A', 'Nhân viên kho', "Jan'26", '06/01/2026', 'Tự nguyện', 'Gia đình'],
    ['3', 'Người C', 'DC B', 'Trưởng ca', '', '10/02/2026', 'Công ty cho nghỉ', ''],
    ['4', 'Người D', 'DC A', 'Thực tập sinh', "Jan'26", '', '', ''],
    ['5', 'Người E', 'DC A', '', "Jan'26", '', '', ''],
    ['6', 'Người F', 'DC A', 'Nhân viên kho', "Dec'25", '', '', ''],
    ['7', 'Người G', 'DC A', 'Nhân viên kho', '', '', '', ''],
  ];
  const r = parseAttrition(sheet, new Map());
  it('chỉ giữ số đếm theo tháng × kho × loại, không giữ tên', () => {
    expect(r.year).toBe(2026);
    expect(r.total).toBe(3);
    expect(r.counts).toEqual([
      { month: 1, site: 'DC A', invol: false, blue: true, n: 2 },
      { month: 2, site: 'DC B', invol: true, blue: false, n: 1 },
    ]);
    expect(JSON.stringify(r.counts)).not.toContain('Người');
  });
  it('đếm dòng bỏ qua', () => {
    expect(r.skipped).toEqual({ noTitle: 1, intern: 1, noMonth: 1, otherYear: 1 });
  });
  it('thiếu cột chức danh thì không đọc', () => {
    expect(parseAttrition([['a', 'b']], new Map()).counts).toEqual([]);
  });
  it('cộng theo tháng, khối; báo kho không khớp Rpv2(1)', () => {
    const churn = [ch(1, 'DC A', 10, 10, 0), ch(1, 'DC B', 10, 10, 0, 'Cool Chain')];
    expect(splitOf(r.counts, [1, 2])).toEqual({ total: 3, vol: 2, invol: 1, blue: 2, white: 1 });
    expect(splitOf(r.counts, [1, 2], sitesOfDept(churn, 'Cool Chain')).total).toBe(1);
    expect(unmappedSites([...r.counts, { month: 1, site: 'DC X', invol: false, blue: true, n: 4 }], churn)).toEqual([['DC X', 4]]);
  });
});

describe('parseCost', () => {
  const sheet = [
    ['COST 2026'],
    ['Month', 'Channel', 'OB', 'Channel Cost', '', 'Plan month', 'FC Hiring needs', 'Proposed Cost'],
    ["Jan'26", 'FB', '10', '1,000,000', '', "Jan'26", '20', '3,000,000'],
    ["Jan'26", 'TopCV', '5', '500,000', '', "Jan'26", '20', '9'],
    ["Feb'26", 'FB', '-', '200,000', '', "Feb'26", '10', '1,000,000'],
  ];
  it('cộng chi phí, OB theo tháng; ngân sách lấy dòng đầu mỗi tháng', () => {
    const r = parseCost(sheet);
    expect(r.year).toBe(2026);
    expect(r.rows).toEqual([
      { month: 1, cost: 1_500_000, ob: 15, budget: 3_000_000 },
      { month: 2, cost: 200_000, ob: 0, budget: 1_000_000 },
    ]);
    expect(costOf(r.rows, [1, 2])).toEqual({ cost: 1_700_000, ob: 15, budget: 4_000_000, cph: 1_700_000 / 15 });
  });
  it('thiếu cột thì báo lỗi', () => {
    expect(parseCost([['Month', 'x']]).error).toBeTruthy();
  });
});

describe('reportPeriod', () => {
  it('tới tháng đã trọn; tháng đang chạy tính riêng', () => {
    expect(reportPeriod('2026-12-22')).toEqual({ year: 2026, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], cur: 12 });
    expect(reportPeriod('2027-01-05')).toEqual({ year: 2026, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], cur: null });
  });
});

describe('dùng chung nguồn với FFM › Attrition', () => {
  const lv = (o: Partial<LeaverRow>): LeaverRow => ({ site: 'Retail A', job_title: 'Nhân viên kho', leave_date: '2026-03-10', leave_type: 'Tự nguyện', leave_reason: '', ...o });

  it('đếm Data raw: bỏ thực tập, thiếu chức danh, khác năm; tên kho cũ gộp vào tên mới', () => {
    const got = countLeavers([
      lv({}), lv({ site: 'DC A' }), lv({ leave_type: 'Công ty cho nghỉ' }),
      lv({ job_title: 'Thực tập sinh' }), lv({ job_title: '' }), lv({ leave_date: '2025-03-10' }),
    ], 2026, new Map());
    expect(got).toEqual([
      { month: 3, site: 'Retail A', invol: false, blue: true, n: 2 },
      { month: 3, site: 'Retail A', invol: true, blue: true, n: 1 },
    ]);
  });

  const row = (dc: string, dept: string): FfmChurnRow => ({ month: 3, dept, region: 'Miền Bắc', dc, ord: 1, actual_begin: 100, actual_end: 100, ob: 0, churn: 9 });

  it('có Data raw thì số nghỉ thay cột Churn, kho không khớp không tính', () => {
    const c = (site: string, leavers: number) => ({ month: 3, site, leavers, voluntary: leavers, interns: 0, no_title: 0 });
    const got = churnWithRaw([row('Retail A', 'Ambient Retail')], [c('DC A', 4), c('Kho lạ', 5)], 2026, '2026-12-30');
    expect(got.map((r) => [r.dc, r.churn])).toEqual([['Retail A', 4]]);
  });
  it('không có Data raw thì giữ nguyên số đã dán', () => {
    const rows = [row('Retail A', 'Ambient Retail')];
    expect(churnWithRaw(rows, null, 2026, '2026-12-30')).toBe(rows);
    expect(churnWithRaw(rows, [], 2026, '2026-12-30')).toBe(rows);
  });

  it('khối Coolchain nhận cả tên kho cũ "Cool Chain"', () => {
    const sites = sitesOfDept([row('Coolchain HCM', 'Coolchain')], 'Coolchain');
    expect(splitOf([{ month: 3, site: 'Cool Chain HCM', invol: false, blue: true, n: 2 }], [3], sites).total).toBe(2);
  });

  it('tuần cuối: tháng 1 xem trọn năm trước, cuối tháng 12 không tụt về tuần 1', () => {
    expect(weekLimit('2026-12-20', 2026)).toBe(51);
    expect(weekLimit('2027-01-05', 2026)).toBe(53);
    expect(weekLimit('2025-12-30', 2025)).toBe(53);
  });
});

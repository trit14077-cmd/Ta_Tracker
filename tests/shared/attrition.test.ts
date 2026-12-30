import { describe, expect, it } from 'vitest';
import { leaverTable, ATTRITION_FIELDS, parseAttrition, parseDay, planMerge, sumSites, tenureOf, torData, torPeriod, torQuarters, type AttritionCase, type SavedCase } from '../../shared/attrition.ts';
import type { FfmChurnRow } from '../../shared/ffmChurn.ts';

const one = (o: Partial<AttritionCase>): AttritionCase => ({ ...(Object.fromEntries(ATTRITION_FIELDS.map((f) => [f.key, ''])) as AttritionCase), emp_code: 'T001', leave_date: '2026-04-08', ...o });
const saved = (id: number, o: Partial<AttritionCase>): SavedCase => ({ id, ...one(o) });

describe('đọc file Attrition', () => {
  const HEAD = ['Nhóm', 'Mã NV', 'Họ và tên', 'Chức danh', 'Ngày vào công ty', 'Ngày nghỉ việc', 'Week', 'Phân loại nghỉ việc', 'Lý do nghỉ việc', 'Thâm niên'];
  it('dò theo tên cột, đổi ngày Excel và tên kho, bỏ lỗi công thức, báo dòng thiếu khóa', () => {
    const r = parseAttrition([['ghi chú'], HEAD,
      ['DC Hưng Yên', 1234567, 'Test A', 'Nhân viên Kho', 46090, '08/04/2026', 'W15', 'Tự nghỉ', '#N/A', '#NUM!'],
      ['DC Hưng Yên', '', 'Test B', 'x', '', 46100, '', '', '', ''],
      ['DC Hưng Yên', 5, 'Test C', 'x', '', 'sai', '', '', '', ''],
      []]);
    expect(r.cases).toHaveLength(1);
    expect(r.cases[0]).toMatchObject({ emp_code: '1234567', site: 'Retail Hưng Yên', join_date: '2026-03-09', leave_date: '2026-04-08', leave_reason: '' });
    expect(r.skipped).toEqual([{ row: 4, why: 'Thiếu Mã NV' }, { row: 5, why: 'Thiếu hoặc sai Ngày nghỉ việc' }]);
  });
  it('thiếu cột bắt buộc thì báo tên cột', () => {
    expect(parseAttrition([['Mã NV', 'Ngày nghỉ việc', 'Chức danh']]).missing).toEqual(['Nhóm', 'Phân loại nghỉ việc', 'Lý do nghỉ việc']);
    expect(parseAttrition([['a', 'b']]).missing).toEqual(['Mã NV', 'Ngày nghỉ việc']);
  });
  it('ngày không có thật thì trả rỗng', () => { expect([parseDay('31/02/2026'), parseDay('2026-12-30'), parseDay('')]).toEqual(['', '2026-12-30', '']); });
});

describe('lọc khi upload', () => {
  it('ca chưa có thì thêm, ca đủ rồi thì bỏ qua, ô trống thì điền', () => {
    const p = planMerge([saved(1, { full_name: 'A', site: 'S' }), saved(2, { emp_code: 'T002', full_name: 'B', leave_reason: '' })],
      [one({ full_name: 'a ', site: 'S' }), one({ emp_code: 'T002', full_name: 'B', leave_reason: 'Do thu nhập' }), one({ emp_code: 'T003' })]);
    expect(p.unchanged).toBe(1);
    expect(p.fills).toEqual([{ id: 2, set: { leave_reason: 'Do thu nhập' } }]);
    expect(p.inserts.map((c) => c.emp_code)).toEqual(['T003']);
    expect(p.conflicts).toEqual([]);
  });
  it('ô đã có mà file ghi khác: giữ số cũ, báo ra; ô trống trong file không xóa số cũ', () => {
    const p = planMerge([saved(1, { leave_reason: 'Sa thải', site: 'S' })], [one({ leave_reason: 'Do sức khỏe', site: '' })]);
    expect(p.fills).toEqual([]);
    expect(p.conflicts).toEqual([{ id: 1, emp_code: 'T001', full_name: '', field: 'leave_reason', old: 'Sa thải', now: 'Do sức khỏe' }]);
  });
  it('vào làm lại (ngày vào khác) là ca mới; cùng ngày vào mà đổi ngày nghỉ là cùng ca', () => {
    const old = saved(1, { join_date: '2026-03-09' });
    expect(planMerge([old], [one({ join_date: '2026-05-16', leave_date: '2026-06-29' })]).inserts).toHaveLength(1);
    const p = planMerge([old], [one({ join_date: '2026-03-09', leave_date: '2026-04-10' })]);
    expect([p.inserts.length, p.conflicts[0].field]).toEqual([0, 'leave_date']);
  });
  it('một ca lặp hai dòng trong file chỉ thêm một lần, mã có số 0 ở đầu vẫn nhận ra', () => {
    const p = planMerge([], [one({ emp_code: '0123' }), one({ emp_code: '123', full_name: 'A' })]);
    expect(p.inserts).toHaveLength(1);
    expect(p.inserts[0].full_name).toBe('A');
  });
  it('upload lại đúng file cũ thì không đổi gì', () => {
    const file = [one({ full_name: 'A' }), one({ emp_code: 'T002', leave_reason: 'x' })];
    const p = planMerge(planMerge([], file).inserts.map((c, i) => ({ ...c, id: i + 1 })), file);
    expect([p.inserts.length, p.fills.length, p.conflicts.length, p.unchanged]).toEqual([0, 0, 0, 2]);
  });
});

describe('%TOR', () => {
  const row = (month: number, dc: string, b: number, e: number, churn: number): FfmChurnRow => ({ month, dept: 'Ambient Retail', region: 'Miền Bắc', dc, ord: 1, actual_begin: b, actual_end: e, ob: 1, churn });
  const rows = [row(1, 'Retail Hưng Yên', 100, 100, 9), row(2, 'Retail Hưng Yên', 100, 60, 8)];
  const cnt = (month: number, site: string, leavers: number, voluntary: number) => ({ month, site, leavers, voluntary, interns: 0, no_title: 0 });
  const now = new Date(2026, 1, 15);
  it('tháng: người nghỉ chia trung bình đầu và cuối kỳ; quý: trung bình tháng hoặc cộng dồn', () => {
    const d = torData(rows, [cnt(1, 'DC Hưng Yên', 10, 6), cnt(2, 'Retail Hưng Yên', 8, 8), cnt(2, 'Sản Xuất', 1, 1)], 2026, now);
    const m = sumSites(d.sites, d.months.length);
    expect(torPeriod(m, [0], 'avg')).toMatchObject({ tor: 0.1, torVol: 0.06, involuntary: 4 });
    expect(torPeriod(m, [0, 1], 'avg').tor).toBeCloseTo(0.1);
    expect(torPeriod(m, [0, 1], 'cum').tor).toBeCloseTo(18 / 80);
    expect([d.cur, d.unmapped, d.offMonths]).toEqual([1, [{ site: 'Sản Xuất', n: 1 }], [{ month: 1, raw: 10, sheet: 9 }]]);
  });
  it('chưa có Data raw thì lấy số Churn của Rpv2(1); tháng chưa tới không hiện', () => {
    const d = torData([...rows, row(3, 'Retail Hưng Yên', 60, 60, 0)], [], 2026, now);
    expect([d.hasRaw, d.months, d.sites[0].m[0][3]]).toEqual([false, [1, 2], 9]);
  });
  it('quý và YTD theo tháng có số', () => { expect(torQuarters([1, 2, 4])).toEqual([{ key: 'Q1', idx: [0, 1] }, { key: 'Q2', idx: [2] }, { key: 'YTD', idx: [0, 1, 2] }]); });
  it('thâm niên', () => { expect(tenureOf({ join_date: '2026-03-09', leave_date: '2026-04-08' })).toBe('1-3M'); });
  it('chưa có headcount: vẫn đếm người nghỉ theo tháng và kho, gộp tên kho cũ với tên mới', () => {
    const t = leaverTable([cnt(2, 'Sản Xuất', 1, 1), cnt(1, 'DC Hưng Yên', 10, 6), cnt(2, 'Retail Hưng Yên', 8, 8), { ...cnt(5, 'Retail Hưng Yên', 0, 0), no_title: 2 }]);
    expect(t).toEqual({ months: [1, 2], noTitle: 2, sites: [{ name: 'Retail Hưng Yên', m: [[10, 6], [8, 8]] }, { name: 'Sản Xuất', m: [[0, 0], [1, 1]] }] });
    expect(leaverTable([]).months).toEqual([]);
  });
});

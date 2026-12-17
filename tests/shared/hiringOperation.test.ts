// Tab Hiring Operation (0053): đọc dữ liệu dán từ sheet (A:W, có cột trống N, ô gộp), lọc, link, migration.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HO_COLUMNS, filterHo, parseHoPaste, safeHref, withDropListPosition, type HoRow } from '../../shared/hiringOperation.ts';

const SQL = readFileSync(new URL('../../supabase/migrations/0053_hiring_operation.sql', import.meta.url), 'utf8');
const t = (...c: string[]) => c.join('\t');
// A..W: Dept Region Site Địa chỉ Định vị Position LinkJD Ranking Peer Lương LCB Cơm Thu hút [N trống] Thâm niên TGLV BHXH Tăng ca QTPV Yêu cầu Title Referral Sign-on
const row = (dept: string, region: string, site: string, pos: string, over: Record<number, string> = {}) => {
  const c = [dept, region, site, 'Địa chỉ X', 'https://g.co/x', pos, '', '4A', '', '30tr', '', '730,000₫', 'Không áp dụng', '', 'Thưởng 7T', 'Ca xoay', '70-30', 'Có', 'R1\nR2', 'Yêu cầu A\n\nYêu cầu B', 'Title', 'Ref', 'Sign'];
  for (const [i, v] of Object.entries(over)) c[Number(i)] = v;
  // Google Sheets bọc ô nhiều dòng trong dấu nháy kép khi copy
  return t(...c.map((x) => (x.includes('\n') && !x.startsWith('"') ? `"${x}"` : x)));
};

describe('parseHoPaste', () => {
  it('bỏ tiêu đề, bỏ cột trống N, map đúng cột', () => {
    const { rows, skipped } = parseHoPaste([t('Dept', 'Region'), row('Ambient Retail', 'Miền Bắc', 'DC Hưng Yên', 'Trưởng kho')].join('\n'));
    expect(skipped).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      dept: 'Ambient Retail', site: 'DC Hưng Yên', position: 'Trưởng kho', ranking: '4A', salary: '30tr', meal_allowance: '730,000₫',
      attraction_allowance: 'Không áp dụng', seniority_allowance: 'Thưởng 7T', work_time: 'Ca xoay', insurance: '70-30', overtime: 'Có',
      title_sap: 'Title', referral: 'Ref', signon: 'Sign',
    });
    expect(Object.keys(rows[0])).toEqual([...HO_COLUMNS]);
  });

  it('giữ xuống dòng trong ô nhiều dòng (ô có nháy kép)', () => {
    const line = row('A', 'B', 'C', 'Pos', { 18: '"- Round 1: TA\n- Round 2: HM"' });
    expect(parseHoPaste(line).rows[0].interview_process).toBe('- Round 1: TA\n- Round 2: HM');
  });

  it('ô gộp: dòng trống Dept lấy Dept/Vùng/Site/Địa chỉ/Định vị của dòng trước; dòng có Dept thì không', () => {
    const text = [
      row('Ambient Retail', 'Miền Bắc', 'DC Hưng Yên', 'Trưởng kho'),
      row('', '', '', 'Inventory Supervisor', { 3: '', 4: '' }),
      row('Safety & Security', '', '', 'Security Executive'),
    ].join('\n');
    const { rows } = parseHoPaste(text);
    expect(rows[1]).toMatchObject({ dept: 'Ambient Retail', region: 'Miền Bắc', site: 'DC Hưng Yên', address: 'Địa chỉ X', map_link: 'https://g.co/x' });
    expect(rows[2]).toMatchObject({ dept: 'Safety & Security', region: '', site: '' });
  });

  it('bỏ dòng thiếu Vị trí và báo số dòng', () => {
    const { rows, skipped } = parseHoPaste([row('A', 'B', 'C', ''), row('A', 'B', 'C', 'Pos')].join('\n'));
    expect(rows).toHaveLength(1);
    expect(skipped).toEqual([{ line: 1, reason: 'Thiếu Vị trí' }]);
  });
});

describe('filterHo / safeHref', () => {
  const mk = (o: Partial<HoRow>): HoRow => ({ ...(Object.fromEntries(HO_COLUMNS.map((k) => [k, ''])) as Record<string, string>), id: 1, active: true, position: 'P', ...o }) as HoRow;
  const rows = [mk({ id: 1, site: 'DC Hưng Yên', position: 'Trưởng kho', region: 'Miền Bắc' }), mk({ id: 2, site: 'DC Cần Thơ', position: 'Nhân viên Kho', region: 'Miền Nam', requirements: 'Có bằng lái xe nâng' })];
  it('lọc theo vùng/site và tìm không dấu trong cả yêu cầu', () => {
    expect(filterHo(rows, { region: 'Miền Nam', dept: '', site: '', q: '' }).map((r) => r.id)).toEqual([2]);
    expect(filterHo(rows, { region: '', dept: '', site: 'DC Hưng Yên', q: '' }).map((r) => r.id)).toEqual([1]);
    expect(filterHo(rows, { region: '', dept: '', site: '', q: 'BANG LAI XE NANG' }).map((r) => r.id)).toEqual([2]);
  });
  it('chỉ mở link http/https hoặc g.co, tên file thì không', () => {
    expect(safeHref('https://docs.google.com/x')).toBe('https://docs.google.com/x');
    expect(safeHref('g.co/kgs/abc')).toBe('https://g.co/kgs/abc');
    expect(safeHref('JD Trưởng Kho.pdf')).toBeNull();
    expect(safeHref('javascript:alert(1)')).toBeNull();
  });
});

describe('migration 0053', () => {
  it('cột bảng khớp danh sách cột TypeScript, RLS chỉ admin ghi, anon bị thu quyền', () => {
    const body = SQL.slice(SQL.indexOf('create table public.hiring_operation'), SQL.indexOf('create index hiring_operation_lookup'));
    for (const k of HO_COLUMNS) expect(body).toMatch(new RegExp(`^\\s+${k} text`, 'm'));
    expect(SQL).toContain('alter table public.hiring_operation enable row level security');
    expect(SQL).toContain('revoke all on public.hiring_operation from anon, authenticated');
    expect(SQL.match(/app\.is_admin\(\)/g)!.length).toBeGreaterThanOrEqual(3);
  });
  it('hàm nhập chèn đủ các cột', () => {
    const fn = SQL.slice(SQL.indexOf('create or replace function public.hiring_operation_import'));
    for (const k of HO_COLUMNS) expect(fn).toContain(`x->>'${k}'`);
  });
});

describe('withDropListPosition', () => {
  const list = ['Trưởng Kho', 'Giám sát kho', 'Thủ Kho'];
  it.each([
    ['Trưởng kho', 'Trưởng Kho'],
    ['Giám Sát  Kho ', 'Giám sát kho'],
    ['Thủ Kho', 'Thủ Kho'],
    ['Thu kho', 'Thu kho'],
    ['Rank 6', 'Rank 6'],
  ])('%s -> %s', (input, expected) => {
    expect(withDropListPosition({ position: input }, list).position).toBe(expected);
  });
});

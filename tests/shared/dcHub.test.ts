import { describe, expect, it } from 'vitest';
import { isHigherRank, movementsOfHub, parseDcDate, parseStaffPaste, staffOfHub, statusOf, validateHub, type DcStaff } from '../../shared/dcHub.ts';

const row = (o: Partial<DcStaff> & { id: number }): DcStaff => ({
  hub_id: 1, emp_code: 'NV1', full_name: 'A', position: 'Picker', rank: '6A', start_date: '2026-01-05', start_kind: 'hire',
  end_date: null, end_kind: null, end_reason: '', prev_id: null, ...o,
});
// NV1: vào DC 1 → chuyển DC 2 → thăng tiến. NV2: vào DC 1 rồi nghỉ.
const all = [
  row({ id: 1, end_date: '2026-02-01', end_kind: 'transfer' }),
  row({ id: 2, hub_id: 2, start_date: '2026-02-01', start_kind: 'transfer', prev_id: 1, end_date: '2026-03-01', end_kind: 'promotion' }),
  row({ id: 3, hub_id: 2, position: 'Lead', rank: '4C', start_date: '2026-03-01', start_kind: 'promotion', prev_id: 2 }),
  row({ id: 4, emp_code: 'NV2', end_date: '2026-04-01', end_kind: 'resign', end_reason: 'Thu nhập' }),
];

describe('dán danh sách nhân sự', () => {
  it('đọc ngày/tháng/năm, bỏ tiêu đề, báo dòng lỗi', () => {
    const text = 'Mã NV\tHọ tên\tVị trí\tRank\tNgày vào\n'
      + 'nv1\tNguyễn  An\tPicker\t6a\t05/01/2026\n'
      + 'nv1\tTrùng mã\tPicker\t\t05/01/2026\n'
      + 'nv2\tSai ngày\tPicker\t\t31/02/2026\n'
      + 'nv3\tTương lai\tPicker\t\t2027-01-01\n'
      + '\t\t\t\t\n'
      + 'nv4\t\tPicker\t\t05/01/2026';
    const r = parseStaffPaste(text, '2026-12-14');
    expect(r.rows).toEqual([{ code: 'NV1', name: 'Nguyễn An', position: 'Picker', rank: '6A', start: '2026-01-05' }]);
    expect(r.errors.map((e) => e.line)).toEqual([3, 4, 5, 7]);
  });
  it('dòng đầu sai ngày nhưng không phải tiêu đề thì vẫn báo lỗi', () => {
    expect(parseStaffPaste('NV9\tA\tPicker\t\tabc', '2026-12-14').errors).toHaveLength(1);
    expect(parseDcDate('1/2/2026')).toBe('2026-02-01');
  });
});

describe('danh sách và biến động', () => {
  it('mỗi người một dòng ở mỗi DC, trạng thái đúng', () => {
    expect(staffOfHub(all, 1).map((s) => [s.emp_code, statusOf(s)])).toEqual([['NV1', 'transferred'], ['NV2', 'resigned']]);
    expect(staffOfHub(all, 2).map((s) => [s.position, statusOf(s)])).toEqual([['Lead', 'active']]);
  });
  it('chuyển hiện ở cả hai DC; chỉ thao tác mới nhất được hoàn tác', () => {
    expect(movementsOfHub(all, 1).map((m) => [m.kind, m.staff.id, m.canUndo])).toEqual([
      ['resign', 4, true], ['transfer_out', 2, false], ['hire', 4, false], ['hire', 1, false],
    ]);
    expect(movementsOfHub(all, 2).map((m) => [m.kind, m.canUndo])).toEqual([['promotion', true], ['transfer_in', false]]);
  });
});

describe('kiểm tra nhập liệu', () => {
  const hubs = [{ id: 1, code: 'HY', name: 'Hưng Yên', subdomain: 'retailhungyen', ffm_site: '', enabled: false }];
  it('hub', () => {
    expect(validateHub({ code: 'hp', name: 'HP', subdomain: 'retailhaiphong', ffm_site: '', enabled: false }, hubs)).toBe('');
    expect(validateHub({ code: 'HY', name: 'x', subdomain: 'khac', ffm_site: '', enabled: false }, hubs)).toContain('Mã DC này');
    expect(validateHub({ ...hubs[0]! }, hubs)).toBe('');
    expect(validateHub({ code: 'AB', name: 'x', subdomain: 'Có Dấu', ffm_site: '', enabled: false }, hubs)).toContain('Tên miền con chỉ');
  });
  it('rank', () => {
    expect(isHigherRank('6A', '4C')).toBe(true);
    expect(isHigherRank('4C', '6A')).toBe(false);
    expect(isHigherRank('', '6A')).toBe(true);
  });
});

import { weekSeries } from '../../shared/dcHub.ts';
describe('weekSeries', () => {
  it('cộng Request và Actual End theo tuần, ô trống tính 0', () => {
    const p = (weeks: object) => ({ weeks }) as never;
    expect(weekSeries([p({ 10: { request: 5, actual_end: 3 } }), p({ 10: { request: 2, actual_end: null }, 11: { actual_end: 4 } })], ['10', '11']))
      .toEqual([{ week: '10', request: 7, actual: 3 }, { week: '11', request: 0, actual: 4 }]);
  });
});

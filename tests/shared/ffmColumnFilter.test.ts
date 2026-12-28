import { describe, expect, it } from 'vitest';
import type { FfmPosition } from '../../shared/ffm.ts';
import { activeFilters, applyColumnFilters, columnOptions, columnValue } from '../../shared/ffmColumnFilter.ts';

const row = (site: string, rank: string, status: string | null, ffm: number | null) =>
  ({ dept: 'Ambient FMCG', region: 'Miền Bắc', site, position: 'Thủ Kho', pic: 'TA3', rank, ap: 2, weeks: { '53': { status, ffm_ap: ffm } } }) as unknown as FfmPosition;
const rows = [row('A', '6A', 'Closed', 1), row('A', '5C', 'Urgent', 0.624), row('B', '6A', null, null)];

describe('lọc trên tiêu đề bảng FFM', () => {
  it('giá trị đúng như ô đang hiện', () => {
    expect(columnValue(rows[1], '53|ffm_ap')).toBe('62%');
    expect(columnValue(rows[2], '53|status')).toBe('');
    expect(columnValue(rows[0], 'ap')).toBe('2');
    expect(columnValue(rows[0], '52|status')).toBe('');
  });
  it('nhiều cột cùng lọc, và chọn được ô trống', () => {
    expect(applyColumnFilters(rows, [['site', ['A']], ['53|status', ['Urgent']]])).toEqual([rows[1]]);
    expect(applyColumnFilters(rows, [['53|status', ['']]])).toEqual([rows[2]]);
  });
  it('danh sách chọn theo các cột khác, ô trống ở cuối', () => {
    expect(columnOptions(rows, [['site', ['A']]], '53|status')).toEqual(['Closed', 'Urgent']);
    expect(columnOptions(rows, [['53|status', ['Closed']]], '53|status')).toEqual(['Closed', 'Urgent', '']);
  });
  it('tuần không hiện thì bộ lọc của tuần đó không áp', () => {
    expect(activeFilters({ '52|status': ['x'], '53|status': ['Closed'], site: ['A'], pic: undefined }, ['53']).map(([k]) => k)).toEqual(['53|status', 'site']);
  });
});

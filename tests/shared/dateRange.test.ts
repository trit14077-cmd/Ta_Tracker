// Bộ chọn khoảng ngày 2 tháng (giao diện mới, PR2).
import { describe, expect, it } from 'vitest';
import { addMonths, monthGrid, pickDay, presetRange, rangeTone } from '../../shared/dateRange.ts';

describe('dateRange', () => {
  it('lưới tháng bắt đầu thứ Hai, đủ 42 ô', () => {
    const g = monthGrid(2026, 11); // tháng 12/2026, ngày 1 là thứ Ba
    expect(g).toHaveLength(42);
    expect(g[0]).toEqual({ iso: '2026-11-30', day: 30, inMonth: false });
    expect(g[1]).toEqual({ iso: '2026-12-01', day: 1, inMonth: true });
    expect(g.filter((c) => c.inMonth)).toHaveLength(31);
  });

  it('cộng tháng qua năm', () => {
    expect(addMonths(2026, 11, 1)).toEqual({ year: 2027, month0: 0 });
    expect(addMonths(2026, 0, -1)).toEqual({ year: 2025, month0: 11 });
  });

  it('bấm ngày: đầu, cuối, tự đảo, chọn lại', () => {
    let r = pickDay({ from: '', to: '' }, '2026-12-10');
    expect(r).toEqual({ from: '2026-12-10', to: '' });
    r = pickDay(r, '2026-12-04');
    expect(r).toEqual({ from: '2026-12-04', to: '2026-12-10' });
    expect(pickDay(r, '2026-12-20')).toEqual({ from: '2026-12-20', to: '' });
  });

  it('tô khoảng giữa và hai đầu, kể cả khi đang rê chuột', () => {
    expect(rangeTone('2026-12-04', '2026-12-04', '2026-12-10')).toBe('end');
    expect(rangeTone('2026-12-07', '2026-12-04', '2026-12-10')).toBe('in');
    expect(rangeTone('2026-12-11', '2026-12-04', '2026-12-10')).toBe('');
    expect(rangeTone('2026-12-02', '2026-12-04', '', '2026-12-01')).toBe('in');
    expect(rangeTone('2026-12-05', '2026-12-04', '')).toBe('');
  });

  it('khoảng nhanh', () => {
    expect(presetRange('today', '2026-12-04')).toEqual({ from: '2026-12-04', to: '2026-12-04' });
    expect(presetRange('last7', '2026-12-04')).toEqual({ from: '2026-11-28', to: '2026-12-04' });
    expect(presetRange('thisMonth', '2026-12-04')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(presetRange('lastMonth', '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });
});

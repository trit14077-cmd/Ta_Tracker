import { describe, expect, it } from 'vitest';
import { activeFilters, countActive, EMPTY_FILTERS, type FilterValues } from '../../frontend/src/services/savedFiltersLogic.ts';

const FULL: FilterValues = {
  pic: 'TA1', position: 'Nhân viên Kho', site: 'Kho A', source: 'Facebook', r1_status: 'Passed', r2_status: 'Failed', ob_status: 'Joined', emp_status: 'Active', tenor: '<7D',
  date_from_display: '01/10/2026', date_to_display: '31/10/2026',
  r1_from_display: '01/10/2026', r1_to_display: '05/10/2026', r2_from_display: '06/10/2026', r2_to_display: '10/10/2026', ob_from_display: '11/10/2026', ob_to_display: '20/10/2026',
  ob_month: "Nov'26", region: 'Miền Bắc', location: 'Hưng Yên', archived: false, dup: true, stuck: 'treo', loss: 'other', rehire: true,
  wd_process: 'Thuê tuyển', wd_step: 'Chỉ định lịch trình làm việc', pending_at: 'Lan',
};

describe('thẻ bộ lọc đang bật', () => {
  it('không lọc gì thì không có thẻ', () => expect(activeFilters(EMPTY_FILTERS)).toEqual([]));
  it('mỗi ô lọc đều có thẻ; gỡ hết từng thẻ thì về trống', () => {
    let f = FULL;
    const chips = activeFilters(FULL);
    // mỗi khoảng ngày (4 khoảng) là hai ô nhưng một thẻ
    expect(chips).toHaveLength(countActive(FULL) - 4);
    for (const c of chips) f = { ...f, ...c.clear };
    expect(f).toEqual(EMPTY_FILTERS);
  });
  it('gỡ một thẻ không đụng ô lọc khác', () => {
    const site = activeFilters(FULL).find((c) => c.key === 'site')!;
    expect({ ...FULL, ...site.clear }).toEqual({ ...FULL, site: '' });
  });
  it('khoảng ngày thiếu một đầu', () => {
    expect(activeFilters({ date_from_display: '01/10/2026' })[0].value).toBe('≥ 01/10/2026');
    expect(activeFilters({ date_to_display: '31/10/2026' })[0].value).toBe('≤ 31/10/2026');
  });
});

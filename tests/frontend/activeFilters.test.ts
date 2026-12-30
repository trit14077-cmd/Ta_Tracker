import { describe, expect, it } from 'vitest';
import { BUILTIN_FILTERS, cleanFields, EXTRA_FIELDS, layoutOf, parseExtra, setExtra } from '../../frontend/src/services/extraFilters.ts';
import { readFileSync } from 'node:fs';
import { activeFilters, compactFilters, countActive, EMPTY_FILTERS, expandFilters, joinValues, obMonthValues, splitValues, type FilterValues } from '../../frontend/src/services/savedFiltersLogic.ts';

const FULL: FilterValues = {
  pic: 'TA1', position: 'Nhân viên Kho', site: 'Kho A', source: 'Facebook', r1_status: 'Passed', r2_status: 'Failed', ob_status: 'Joined', emp_status: 'Active', tenor: '<7D',
  date_from_display: '01/10/2026', date_to_display: '31/10/2026',
  r1_from_display: '01/10/2026', r1_to_display: '05/10/2026', r2_from_display: '06/10/2026', r2_to_display: '10/10/2026', ob_from_display: '11/10/2026', ob_to_display: '20/10/2026',
  ob_month: "Nov'26", region: 'Miền Bắc', location: 'Hưng Yên', archived: false, dup: true, stuck: 'treo', loss: 'other', rehire: true,
  wd_process: 'Thuê tuyển', wd_step: 'Chỉ định lịch trình làm việc', pending_at: 'Lan', extra: '{"rank":{"in":["6A"]}}',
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

describe('ô lọc nhiều giá trị', () => {
  it('một giá trị giữ nguyên chuỗi, bộ lọc đã lưu trước đây vẫn dùng được', () => {
    expect(joinValues(['Kho A, B'])).toBe('Kho A, B');
    expect(expandFilters({ site: 'Kho A, B' }).site).toBe('Kho A, B');
    expect(joinValues(undefined)).toBe('');
  });
  it('thứ tự tick không làm khác bộ lọc, bỏ trùng', () => {
    expect(joinValues(['b', 'a', 'b'])).toBe(joinValues(['a', 'b']));
    expect(splitValues(joinValues(['b', 'a']))).toEqual(['a', 'b']);
  });
  it('lưu nhiều giá trị dài không bị cắt', () => {
    const many = Array.from({ length: 30 }, (_, i) => `Vị trí tuyển dụng số ${String(i).padStart(2, '0')}`);
    expect(splitValues(compactFilters({ position: joinValues(many) }).position)).toEqual(many);
  });
  it('nhiều giá trị vẫn là một thẻ, gỡ là sạch ô đó', () => {
    const [chip, ...rest] = activeFilters({ ...EMPTY_FILTERS, loss: joinValues(['contact', 'company']) });
    expect(rest).toHaveLength(0);
    expect(chip.value).toBe('Công ty không chọn, Mất liên lạc');
    expect(chip.clear).toEqual({ loss: '' });
  });
  it('Tháng OB gõ nhiều tháng cách nhau bằng dấu phẩy', () => {
    expect(splitValues(obMonthValues(" Nov'26, Dec'26 ,"))).toEqual(["Dec'26", "Nov'26"]);
  });
});

describe('ô lọc tự thêm', () => {
  it('bỏ trường lạ, điều kiện trống và JSON hỏng', () => {
    expect(parseExtra('hỏng')).toEqual({});
    expect(parseExtra('{"password":{"like":"x"},"rank":{"in":[]},"email":{"like":" a "}}')).toEqual({ email: { like: 'a' } });
    expect(setExtra('{"email":{"like":"a"}}', 'email', { like: '' })).toBe('');
  });
  it('mỗi trường một thẻ, gỡ thẻ này không mất thẻ kia', () => {
    const extra = setExtra(setExtra('', 'rank', { in: ['6A', ''] }), 'basic_salary', { from: '8000000' });
    const chips = activeFilters({ ...EMPTY_FILTERS, extra });
    expect(chips.map((c) => c.key)).toEqual(['extra:basic_salary', 'extra:rank']);
    expect(parseExtra(chips[0].clear.extra)).toEqual({ rank: { in: ['', '6A'] } });
  });
  it('ẩn ô có sẵn, thêm ô mới, về mặc định là bố cục trống', () => {
    const all = BUILTIN_FILTERS.map((b) => b.key);
    expect(layoutOf(all)).toEqual([]);
    expect(layoutOf([...all.filter((k) => k !== 'pic'), 'rank'])).toEqual(['-pic', 'rank']);
    expect(cleanFields(['-pic', '-lạ', 'pic', 'rank', 3])).toEqual(['-pic', 'rank']);
  });
  it('mỗi ô một tên riêng, phần xóa đều là ô lọc thật', () => {
    const labels = [...BUILTIN_FILTERS, ...EXTRA_FIELDS].map((o) => o.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(BUILTIN_FILTERS.flatMap((b) => b.clear).filter((k) => !(k in EMPTY_FILTERS))).toEqual([]);
  });
  it('mọi trường cho chọn đều có trong danh sách cột của 0122, 0127', () => {
    const sql = ['0122_list_extra_filters.sql', '0127_sub_site_code.sql'].map((f) => readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), 'utf8')).join('\n');
    expect(EXTRA_FIELDS.filter((f) => !sql.includes(`'${f.key}'`)).map((f) => f.key)).toEqual([]);
  });
});

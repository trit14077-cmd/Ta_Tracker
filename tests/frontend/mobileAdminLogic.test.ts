// Task 37 (phần 5): Số tổng + Chờ duyệt của Admin trên điện thoại (frontend/src/mobile/adminLogic.ts).
import { describe, expect, it } from 'vitest';
import { funnelFromBoard, funnelFromTotals, periodRange, requestTarget, shortDay, stuckByState } from '../../frontend/src/mobile/adminLogic.ts';
import { translateAll } from '../../frontend/src/i18nNew.ts';

describe('phễu Số tổng', () => {
  it('Hiện tại: cùng số với 6 thẻ bảng ứng viên (R2 = đạt + rớt + hủy)', () => {
    const f = funnelFromBoard(
      { lead: { total: 123 }, r1: { total: 4297 }, ob: { total: 1585 } },
      { su: 500, lu: 273, r2_passed: 2000, r2_failed: 600, r2_canceled: 42 },
    );
    expect(f.map((c) => [c.label, c.value])).toEqual([['Lead', 123], ['R1', 4297], ['Đạt R1', 500], ['LU', 273], ['R2', 2642], ['OB', 1585]]);
    expect(funnelFromBoard({}, {}).every((c) => c.value === 0)).toBe(true);
  });
  it('Tháng này / Quý: số phát sinh trong kỳ', () => {
    const f = funnelFromTotals({ leads: 10, r1Total: 8, su: 5, lu: 4, r2: 3, ob: 2 });
    expect(f.map((c) => c.value)).toEqual([10, 8, 5, 4, 3, 2]);
  });
  it('khoảng ngày của kỳ', () => {
    expect(periodRange('month', '2026-12-04')).toEqual(['2026-12-01', '2026-12-31']);
    expect(periodRange('quarter', '2026-12-04')).toEqual(['2026-10-01', '2026-12-31']);
  });
  it('kẹt theo bước: giữ thứ tự bước, bỏ bước 0', () => {
    const labels = { a: 'Bước A', b: 'Bước B', c: 'Bước C' };
    expect(stuckByState({ c: 3, a: 5, b: 0 }, labels)).toEqual([{ state: 'a', label: 'Bước A', n: 5 }, { state: 'c', label: 'Bước C', n: 3 }]);
  });
});

describe('Chờ duyệt', () => {
  it('đề xuất Drop-list thêm vào đâu', () => {
    expect(requestTarget({ list_key: 'sub_source', parent_value: '', mapped_source: 'Social' })).toBe('Thêm vào: Nguồn phụ → Social');
    expect(requestTarget({ list_key: 'site', parent_value: 'Bình Dương', mapped_source: '' })).toBe('Thêm vào danh sách Site, thuộc Bình Dương');
    expect(requestTarget({ list_key: 'position', parent_value: '', mapped_source: '' })).toBe('Thêm vào danh sách Vị trí');
  });
  it('ngày ngắn', () => {
    expect(shortDay(new Date(2026, 11, 3, 9).toISOString())).toBe('03/12');
    expect(shortDay('')).toBe('');
  });
  it('tiếng Anh', () => {
    expect(translateAll('Thêm vào danh sách Vị trí')).toBe('Add to the Position list');
    expect(translateAll('4 mục cần xử lý')).toBe('4 items to handle');
    expect(translateAll('Drop-list · 3')).toBe('Drop-list · 3');
  });
});

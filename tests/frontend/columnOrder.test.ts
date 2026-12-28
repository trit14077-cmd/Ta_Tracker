import { describe, expect, it } from 'vitest';
import { edgeScroll, moveColumn } from '../../frontend/src/services/columnOrder.ts';

describe('moveColumn', () => {
  const o = ['a', 'b', 'c', 'd'];
  it('dời cột cuối lên đầu và cột đầu xuống cuối', () => {
    expect(moveColumn(o, 'd', 'a', false)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveColumn(o, 'a', 'd', true)).toEqual(['b', 'c', 'd', 'a']);
  });
  it('dời vào giữa theo cả hai chiều', () => {
    expect(moveColumn(o, 'a', 'c', false)).toEqual(['b', 'a', 'c', 'd']);
    expect(moveColumn(o, 'd', 'b', true)).toEqual(['a', 'b', 'd', 'c']);
  });
  it('thả tại chỗ hoặc cột lạ thì giữ nguyên', () => {
    expect(moveColumn(o, 'b', 'b', true)).toBe(o);
    expect(moveColumn(o, 'x', 'b', true)).toBe(o);
    expect(moveColumn(o, 'b', 'x', true)).toBe(o);
  });
});

describe('edgeScroll', () => {
  it('đứng yên ở giữa, cuộn ở gần mép, không vượt tốc độ tối đa', () => {
    expect(edgeScroll(300, 100, 600)).toBe(0);
    expect(edgeScroll(110, 100, 600)).toBeLessThan(0);
    expect(edgeScroll(590, 100, 600)).toBeGreaterThan(0);
    expect(edgeScroll(-500, 100, 600)).toBe(-24);
    expect(edgeScroll(2000, 100, 600)).toBe(24);
  });
});

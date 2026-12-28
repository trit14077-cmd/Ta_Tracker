import { describe, expect, it } from 'vitest';
import { compareCells } from '../../frontend/src/lib/tableSort.ts';

const sort = (xs: unknown[], dir: 'asc' | 'desc') => [...xs].sort((a, b) => compareCells(a, b, dir));

describe('compareCells', () => {
  it('số xếp theo giá trị, không theo chữ', () => {
    expect(sort([10, 9, 100], 'asc')).toEqual([9, 10, 100]);
    expect(sort(['Cấp 10', 'Cấp 2'], 'asc')).toEqual(['Cấp 2', 'Cấp 10']);
  });
  it('ô trống luôn nằm cuối ở cả hai chiều', () => {
    expect(sort([null, 2, '', 1], 'asc').slice(0, 2)).toEqual([1, 2]);
    expect(sort([null, 2, '', 1], 'desc').slice(0, 2)).toEqual([2, 1]);
  });
  it('chữ xếp theo bảng chữ cái tiếng Việt', () => {
    expect(sort(['Đạt', 'Dung', 'An'], 'asc')).toEqual(['An', 'Dung', 'Đạt']);
  });
});

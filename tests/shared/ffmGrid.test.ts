import { describe, expect, it } from 'vitest';
import { frozenOffsets, visibleColumns, weekRange, windowRange } from '../../shared/ffmGrid.ts';
import { recalcPatch } from '../../shared/ffmEdit.ts';

const cols = [{ key: 'a', w: 100 }, { key: 'b', w: 200 }, { key: 'c', w: 50 }];
const frozen = new Set(['a', 'b']);

describe('bảng FFM theo sheet 2027', () => {
  it('ẩn cột: cột cố định còn lại dồn sang trái', () => {
    expect(frozenOffsets(cols, frozen, 1000)).toEqual([0, 100, null]);
    expect(frozenOffsets(visibleColumns(cols, ['a'], (c) => c.key), frozen, 1000)).toEqual([0, null]);
  });
  it('màn nhỏ chỉ cố định cột cuối', () => {
    expect(frozenOffsets(cols, frozen, 400)).toEqual([null, 0, null]);
  });
  it('chỉ vẽ dòng đang thấy, tổng chiều cao không đổi', () => {
    for (const [top, count] of [[0, 352], [5000, 352], [99999, 352], [5000, 3], [0, 0]]) {
      const r = windowRange(top, 600, 30, count);
      expect(r.before + Math.max(0, r.to - r.from) * 30 + r.after).toBe(count * 30);
    }
    expect(windowRange(3000, 600, 30, 352)).toMatchObject({ from: 90, to: 130 });
  });
  it('chỉ vẽ tuần đang thấy khi cuộn ngang, luôn có ít nhất một tuần', () => {
    expect(weekRange(700, 1000, 900, 1000, 13)).toEqual({ from: 0, to: 1 });
    expect(weekRange(5000, 1000, 900, 1000, 13)).toEqual({ from: 4, to: 6 });
    expect(weekRange(5000, 1000, 900, 1000, 13, 200)).toEqual({ from: 3, to: 6 });
    expect(weekRange(0, 500, 900, 1000, 13)).toEqual({ from: 0, to: 1 });
    expect(weekRange(99999, 500, 900, 1000, 13)).toEqual({ from: 12, to: 13 });
    expect(weekRange(0, 500, 0, 0, 0)).toEqual({ from: 0, to: 0 });
  });
  it('sửa Needs thì GAP/Needs tính lại, Actual End giữ nguyên', () => {
    const p = { dept: 'HR', region: 'N', site: 'S', position: 'P', pic: '', rank: '', ap: 0, weeks: { '2': { actual_begin: 2, actual_end: 2, ob: 1 } } };
    expect(recalcPatch(p, { weeks: { '2': { needs: 5 } } }).weeks).toEqual({ '2': { needs: 5, gap_needs: 4 } });
  });
});

import { describe, expect, it } from 'vitest';
import { applyEdits, clipHtml, clipText, copyValue, fillArea, parseClip, pasteSize, tile, undoPatch } from '../../shared/ffmClipboard.ts';
import { applyPositionPatch, recalcPatch, type FfmPatch } from '../../shared/ffmEdit.ts';
import type { FfmPosition } from '../../shared/ffm.ts';

const row = (): FfmPosition => ({
  id: 1, dept: 'HR', region: 'Miền Bắc', site: 'HO-HN', position: 'TA', pic: '', rank: '5A', ap: 4,
  weeks: { 1: { request: 2, actual_begin: 3, actual_end: 3 }, 2: { actual_begin: 3, actual_end: 3 }, 3: { actual_begin: 3, actual_end: 3 } },
} as unknown as FfmPosition);

describe('copy, dán bảng FFM', () => {
  it('đọc và ghi clipboard: bỏ dòng trống cuối, giữ ô trống, ô nhiều dòng', () => {
    expect(parseClip('1\t2\r\n3\t\r\n')).toEqual([['1', '2'], ['3', '']]);
    expect(parseClip('"a\nb"\t"nói ""x"""\n5" ống')).toEqual([['a\nb', 'nói "x"'], ['5" ống']]);
    expect(parseClip('')).toEqual([['']]);
    const cells = [['a\nb', 'c"d', ''], ['1', 'x\ty', 'z']];
    expect(parseClip(clipText(cells))).toEqual(cells);
  });
  it('một ô dán đầy vùng chọn; không chia hết thì dán đúng cỡ', () => {
    expect(pasteSize([['1']], 50, 3)).toEqual({ rows: 50, cols: 3 });
    expect(pasteSize([['1', '2']], 1, 1)).toEqual({ rows: 1, cols: 2 });
    expect(pasteSize([['1'], ['2']], 5, 1)).toEqual({ rows: 2, cols: 1 });
  });
  it('kéo điền theo một chiều, lặp đúng nhịp', () => {
    const src = { r0: 2, r1: 3, c0: 1, c1: 1 };
    expect(fillArea(src, { r: 9, c: 2 })).toEqual({ r0: 4, r1: 9, c0: 1, c1: 1 });
    expect(fillArea(src, { r: 0, c: 1 })).toEqual({ r0: 0, r1: 1, c0: 1, c1: 1 });
    expect(fillArea(src, { r: 3, c: 4 })).toEqual({ r0: 2, r1: 3, c0: 2, c1: 4 });
    expect(fillArea(src, { r: 2, c: 1 })).toBeNull();
    expect([4, 5, 6].map((r) => tile(r, 2, 2))).toEqual([2, 3, 2]);
    expect([1, 0].map((r) => tile(r, 2, 2))).toEqual([3, 2]);
  });
  it('sửa nhiều tuần một lúc ra cùng số với sửa từng ô', () => {
    const edits: FfmPatch[] = [{ weeks: { 1: { ob: 2 } } }, { weeks: { 2: { ob: 1 } } }, { weeks: { 2: { attrition: 3 } } }, { ap: 6 }];
    const byHand = edits.reduce<FfmPosition>((p, e) => applyPositionPatch(p, recalcPatch(p, e)), row());
    const { next, patch } = applyEdits(row(), edits);
    expect(next).toEqual(byHand);
    expect(applyPositionPatch(row(), patch)).toEqual(byHand);
    expect([1, 2, 3].map((w) => next.weeks[w].actual_end)).toEqual([5, 3, 3]);
  });
  it('hoàn tác trả về số cũ, ô chưa có số thành trống', () => {
    const { next, patch } = applyEdits(row(), [{ weeks: { 1: { ob: 2 } } }, { rank: '4C' }]);
    const back = applyPositionPatch(next, undoPatch(row(), patch));
    expect(back.rank).toBe('5A');
    expect(back.weeks[1]).toMatchObject({ actual_begin: 3, actual_end: 3, ob: null });
    expect(back.weeks[3]).toMatchObject({ actual_begin: 3, actual_end: 3 });
  });
});

describe('clipHtml', () => {
  const isText = (v: string) => clipHtml([[v]]).includes('mso-number-format');
  it('giữ SĐT, CCCD và chữ giống công thức ở dạng chữ', () => {
    for (const v of ['0901234567', '079123456789', '123456789012', '=1+1', '+84901234567']) expect(isText(v)).toBe(true);
  });
  it('ngày, tiền, số thường để Excel tự nhận', () => {
    for (const v of ['01/05/2026', '12000000', '0', '85%', 'Kho Yên Mỹ - Hưng Yên', '']) expect(isText(v)).toBe(false);
  });
  it('thoát ký tự HTML, đúng số dòng và cột', () => {
    expect(clipHtml([['a<b', 'c&d'], ['x', 'y']])).toContain('<tr><td>a&lt;b</td><td>c&amp;d</td></tr><tr><td>x</td><td>y</td></tr>');
  });
});

describe('copyValue', () => {
  it('số có dấu ngăn hàng nghìn và tiền thành số trơn', () => {
    expect(['1.234', '1,234,567', '12.000.000 ₫', '(1,200)'].map(copyValue)).toEqual(['1234', '1234567', '12000000', '(1200)']);
  });
  it('số lẻ, ngày, SĐT, phần trăm, chữ giữ nguyên', () => {
    for (const v of ['12,5', '85%', '01/05/2026', '0901234567', 'W53.2026', 'Kho Yên Mỹ - Hưng Yên', '50% (3/6)']) expect(copyValue(v)).toBe(v);
  });
  it('dấu gạch của ô trống thành trống, dòng trống thừa bị bỏ', () => {
    expect(['—', '–', '-', ' A \n\n  B '].map(copyValue)).toEqual(['', '', '', 'A\nB']);
  });
});

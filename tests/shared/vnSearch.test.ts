import { describe, expect, it } from 'vitest';
import { vnSearchPattern } from '../../shared/vnSearch.ts';

const hit = (q: string, s: string) => new RegExp(vnSearchPattern(q)).test(s);
describe('vnSearchPattern', () => {
  it('gõ không dấu ra tên có dấu', () => {
    expect(hit('thanh', 'Phạm Đình Thành')).toBe(true);
    expect(hit('pham dinh', 'Phạm Đình Thanh')).toBe(true);
    expect(hit('DUONG', 'Lê Thị Dương')).toBe(true);
  });
  it('gõ có dấu thì khớp đúng dấu', () => {
    expect(hit('thành', 'Phạm Đình Thành')).toBe(true);
    expect(hit('thành', 'Phạm Đình Thanh')).toBe(false);
  });
  it('mã số và ký tự lạ', () => {
    expect(hit('6352646', '6352646')).toBe(true);
    expect(vnSearchPattern('.*"),(')).toBe('');
  });
});

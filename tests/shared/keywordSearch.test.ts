import { describe, expect, it } from 'vitest';
import { matchesKeywords } from '../../shared/keywordSearch.ts';
import { positionSearchText } from '../../shared/positionCatalog.ts';

describe('matchesKeywords', () => {
  it('không phân biệt dấu, hoa thường và thứ tự từ', () => {
    expect(matchesKeywords('Nhân viên Điều phối Kho vận', 'dieu phoi')).toBe(true);
    expect(matchesKeywords('Nhân viên Điều phối Kho vận', '  KHO  điều ')).toBe(true);
    expect(matchesKeywords('Nhân viên Quản lý Kho', 'điều kho')).toBe(false);
  });
  it('ô tìm trống thì giữ tất cả', () => {
    expect(matchesKeywords('SHE', '')).toBe(true);
    expect(matchesKeywords('SHE', '   ')).toBe(true);
  });
  it('tên cũ "dữ liệu" vẫn tìm ra vị trí Kiểm soát Số liệu', () => {
    expect(matchesKeywords(positionSearchText('Nhân viên Kiểm soát Số liệu Kho vận'), 'du lieu')).toBe(true);
  });
});

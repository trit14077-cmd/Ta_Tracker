import { describe, expect, it } from 'vitest';
import { normalizePosition, positionEn } from '../../shared/positionCatalog.ts';
import { lookupPositionInfo, POSITION_ROWS } from '../../shared/positionMap.ts';
import { hoFamily } from '../../shared/hiringOperation.ts';

describe('chức danh "Kiểm soát Dữ liệu" → "Kiểm soát Số liệu" (28/12/2026)', () => {
  it.each([
    ['Nhân viên Kiểm soát Dữ liệu Kho vận', 'Nhân viên Kiểm soát Số liệu Kho vận'],
    ['Chuyên Viên Kiểm Soát Dữ Liệu Kho Vận', 'Chuyên viên Kiểm soát Số liệu Kho vận'],
    ['Giám Sát Kiểm soát Dữ liệu Kho vận', 'Giám Sát Kiểm soát Số liệu Kho vận'],
    ['CV Kiểm Soát Dữ Liệu Kho Vận Cấp Cao', 'CV Kiểm Soát Số Liệu Kho Vận Cấp Cao'],
    ['Giám Sát Phân tích Dữ liệu Nhân sự', 'Giám Sát Phân tích Dữ liệu Nhân sự'],
    ['Giám sát Quản trị Cơ sở Dữ liệu', 'Giám sát Quản trị Cơ sở Dữ liệu'],
  ])('%s', (a, b) => expect(normalizePosition(a)).toBe(b));

  it('tên cũ vẫn tra ra cùng phòng ban, rank, nhóm và tên tiếng Anh', () => {
    const o = 'Nhân viên Kiểm soát Dữ liệu Kho vận', n = 'Nhân viên Kiểm soát Số liệu Kho vận';
    expect(lookupPositionInfo('FMCG Hưng Yên', o)).toEqual({ dept: 'Ambient FMCG', unit: 'Chuỗi Cung ứng', ranks: ['6A'], exact: true });
    expect(lookupPositionInfo('FMCG Hưng Yên', n)).toEqual(lookupPositionInfo('FMCG Hưng Yên', o));
    expect(hoFamily({ position: o, dept: '' }).vi).toBe('Kiểm soát số liệu kho vận');
    expect(positionEn(o)).toBe('Logistics Data Control Staff');
  });

  it('bản đồ vị trí không còn tên cũ và không có cặp kho + vị trí trùng', () => {
    expect(POSITION_ROWS.filter((r) => normalizePosition(r[1]) !== r[1] && /liệu/i.test(r[1]))).toEqual([]);
    const k = POSITION_ROWS.filter((r) => /số liệu/i.test(r[1])).map((r) => `${r[0]}|${r[1]}`);
    expect(new Set(k).size).toBe(k.length);
  });
});

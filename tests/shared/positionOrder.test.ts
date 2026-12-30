import { describe, expect, it } from 'vitest';
import { positionGroupLabel, sortPositions } from '../../shared/positionMap.ts';
import { positionSearchText } from '../../shared/positionCatalog.ts';

describe('danh sách vị trí ở form', () => {
  const NV = 'Nhân viên Kiểm soát Số liệu Kho vận';
  const CV = 'Chuyên viên Kiểm soát Số liệu Kho vận';
  const GS = 'Giám Sát Kiểm soát Số liệu Kho vận';
  const list = ['Chuyên viên Pháp chế', GS, 'Trưởng phòng Tài chính', CV, 'Chuyên viên Tuyển dụng', NV];

  it('không mất vị trí nào, kho trước văn phòng, cấp thấp đến cấp cao', () => {
    const out = sortPositions(list);
    expect([...out].sort()).toEqual([...list].sort());
    expect(out.slice(0, 3)).toEqual([NV, CV, GS]);
    expect(out.map(positionGroupLabel)).toEqual([...Array(3).fill('Chuỗi Cung ứng'), ...Array(3).fill('Khối Văn phòng')]);
  });
  it('thứ tự không phụ thuộc thứ tự đầu vào', () => expect(sortPositions([...list].reverse())).toEqual(sortPositions(list)));
  it('gõ tên cũ "dữ liệu" vẫn tìm ra', () => {
    for (const p of [NV, CV, GS, 'Phó Trưởng BP Kiểm Soát Số Liệu Kho Vận']) expect(positionSearchText(p).toLowerCase()).toContain('kiểm soát dữ liệu');
    expect(positionSearchText('Chuyên viên Tuyển dụng')).toBe('Chuyên viên Tuyển dụng');
  });
});

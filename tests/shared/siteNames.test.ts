import { describe, expect, it } from 'vitest';
import { renameSite } from '../../shared/siteNames.ts';
import { lookupPositionInfo } from '../../shared/positionMap.ts';

describe('đổi tên kho (0104)', () => {
  it('tên cũ thành tên mới, tên khác giữ nguyên', () => {
    const cases: [string, string][] = [
      ['DC Hưng Yên', 'Retail Hưng Yên'], ['TTPP Sóng Thần (New)', 'FMCG Sóng Thần (New)'], ['COOLCHAIN', 'Coldchain'],
      ['Cool Chain Hà Nam', 'Coldchain Hà Nam'], ['Retail Hưng Yên', 'Retail Hưng Yên'], ['DC Hub', 'DC Hub'],
      ['DC', 'DC'], ['DCHP 11.05.2026', 'DCHP 11.05.2026'], ['Head Office', 'Head Office'], ['', ''],
    ];
    for (const [a, b] of cases) expect(renameSite(a), a).toBe(b);
  });
  it('tên cũ và tên mới cho cùng khối / phòng ban, kể cả kho không có trong Hiring Operation', () => {
    for (const s of ['DC Hưng Yên', 'TTPP Quang Hanh', 'Cool Chain HCM', 'DC Kho Mới']) {
      expect(lookupPositionInfo(s, '')).toEqual(lookupPositionInfo(renameSite(s), ''));
    }
    expect(lookupPositionInfo('Retail Kho Mới', '')?.dept).toBe('Ambient Retail');
    expect(lookupPositionInfo('FMCG Kho Mới', '')?.dept).toBe('Ambient FMCG');
    expect(lookupPositionInfo('Coldchain Kho Mới', '')?.dept).toBe('Coldchain');
  });
  it('form chọn kho Coldchain tự điền phòng ban và hạng theo tên mới', () => {
    expect(lookupPositionInfo('Coldchain 3FF', 'Nhân viên Quản lý Kho')).toMatchObject({ dept: 'Coldchain', unit: 'Chuỗi Cung ứng', ranks: ['5C'], exact: true });
  });
});

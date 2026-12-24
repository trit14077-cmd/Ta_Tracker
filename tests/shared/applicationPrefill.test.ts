import { describe, expect, it } from 'vitest';
import { applicationPrefill } from '../../shared/applicationPrefill.ts';

const app = { full_name: 'Ứng Viên Mẫu', phone: '0900000000', email: 'a@example.com', area: 'Phú Thọ', position: 'Nhân viên Kho', note: 'Ca đêm', pic: 'TA1' };
const opts = { positions: ['Giám sát Kho', 'Nhân viên Kho'], regionToLocations: { Nam: ['Bình Dương'], Bắc: ['Phú Thọ'] }, userPic: 'TA2' };

describe('applicationPrefill', () => {
  it('chép đủ những gì ứng viên đã điền, gồm vị trí và khu vực', () => {
    expect(applicationPrefill(app, opts)).toEqual({
      full_name: 'Ứng Viên Mẫu', phone: '0900000000', email: 'a@example.com', experience_summary: 'Ca đêm', pic: 'TA1',
      position: 'Nhân viên Kho', region: 'Bắc', location: 'Phú Thọ',
    });
  });
  it('không khớp danh mục thì để trống; link chung lấy PIC của người đang tạo', () => {
    const v = applicationPrefill({ ...app, position: 'Vị trí đã ngưng', area: 'Nơi khác', pic: '' }, opts);
    expect(v.position).toBeUndefined();
    expect(v.location).toBeUndefined();
    expect(v.pic).toBe('TA2');
  });
});

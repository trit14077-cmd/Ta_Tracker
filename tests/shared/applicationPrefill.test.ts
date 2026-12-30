import { describe, expect, it } from 'vitest';
import { applicationPrefill } from '../../shared/applicationPrefill.ts';

const app = { full_name: 'Ứng Viên Mẫu', phone: '0900000000', email: 'a@example.com', area: 'Phú Thọ', position: 'Nhân viên Kho', note: 'Ca đêm', pic: 'TA1' };
const opts = { positions: ['Giám sát Kho', 'Nhân viên Kho'], regionToLocations: { Nam: ['Bình Dương'], Bắc: ['Phú Thọ'] }, locationToSites: { 'Bình Dương': ['DC Một', 'DC Hai'], 'Phú Thọ': ['DC Phú Thọ'] }, userPic: 'TA2' };

describe('applicationPrefill', () => {
  it('chép đủ những gì ứng viên đã điền, gồm vị trí và khu vực', () => {
    expect(applicationPrefill(app, opts)).toEqual({
      full_name: 'Ứng Viên Mẫu', phone: '0900000000', email: 'a@example.com', experience_summary: 'Ca đêm', pic: 'TA1',
      position: 'Nhân viên Kho', region: 'Bắc', location: 'Phú Thọ',
      site: 'DC Phú Thọ', dept: 'Ambient Retail', unit: 'Chuỗi Cung ứng', rank: '6A',
    });
  });
  it('khu vực có nhiều kho thì để TA chọn kho; Rank vẫn suy từ vị trí', () => {
    const v = applicationPrefill({ ...app, area: 'Bình Dương', position: 'Thủ Kho' }, { ...opts, positions: ['Thủ Kho'] });
    expect(v).toMatchObject({ position: 'Thủ Kho', location: 'Bình Dương', rank: '6A' });
    expect(v.site).toBeUndefined();
    expect(v.dept).toBeUndefined();
  });
  it('vị trí lệch khoảng trắng, hoa/thường, dấu tách rời hoặc tên cũ vẫn khớp', () => {
    for (const p of [' nhân viên  KHO ', 'Nhân viên Kho'.normalize('NFD')]) expect(applicationPrefill({ ...app, position: p }, opts).position).toBe('Nhân viên Kho');
    expect(applicationPrefill({ ...app, position: 'Legal Manager' }, { ...opts, positions: ['Trưởng phòng Pháp chế'] }).position).toBe('Trưởng phòng Pháp chế');
  });
  it('không khớp danh mục thì để trống; link chung lấy PIC của người đang tạo', () => {
    const v = applicationPrefill({ ...app, position: 'Vị trí đã ngưng', area: 'Nơi khác', pic: '' }, opts);
    expect(v.position).toBeUndefined();
    expect(v.location).toBeUndefined();
    expect(v.pic).toBe('TA2');
  });
});

import { describe, expect, it } from 'vitest';
import { parseRoute, plain, routeOf, searchScreens, type NavGroup } from '../../frontend/src/components/shell/navModel.ts';

const icon = () => null;
const groups: NavGroup[] = [
  { title: 'Tuyển dụng', items: [
    { id: 'candidates', label: 'Ứng viên', icon, keywords: 'Ứng viên: danh sách hồ sơ' },
    { id: 'targets', label: 'Chỉ tiêu', icon },
  ] },
  { title: 'Tiền thưởng và CTV', items: [
    { id: 'bonus', label: 'Bonus', icon, children: [{ id: 'referral', label: 'Referral' }, { id: 'ta_credit', label: 'TA Credit' }] },
  ] },
];

describe('navModel', () => {
  it('tìm màn hình không cần gõ dấu', () => {
    expect(plain('Chỉ tiêu Đạt')).toBe('chi tieu dat');
    expect(searchScreens(groups, 'chi tieu').map((h) => h.id)).toEqual(['targets']);
  });
  it('tìm được theo mô tả và mọi từ đều phải khớp', () => {
    expect(searchScreens(groups, 'danh sach').map((h) => h.id)).toEqual(['candidates']);
    expect(searchScreens(groups, 'danh sach xyz')).toEqual([]);
  });
  it('chưa gõ thì chỉ hiện màn chính, gõ thì ra cả tab con kèm tên màn cha', () => {
    expect(searchScreens(groups, '').map((h) => h.id)).toEqual(['candidates', 'targets', 'bonus']);
    expect(searchScreens(groups, 'credit')[0]).toMatchObject({ id: 'bonus', child: 'ta_credit', group: 'Bonus' });
  });
  it('tên bắt đầu bằng chữ đang gõ đứng trước', () => {
    expect(searchScreens(groups, 'bonus').map((h) => h.child ?? h.id)).toEqual(['bonus', 'referral', 'ta_credit']);
  });
  it('địa chỉ màn hình đọc ra và ghi lại như nhau', () => {
    expect(parseRoute('#/bonus/ta_credit')).toEqual({ tab: 'bonus', child: 'ta_credit' });
    expect(parseRoute(routeOf('candidates'))).toEqual({ tab: 'candidates', child: undefined });
  });
  it('hash của liên kết đăng nhập không bị hiểu là màn hình', () => {
    expect(parseRoute('#access_token=abc&type=recovery')).toBeNull();
    expect(parseRoute('')).toBeNull();
  });
});

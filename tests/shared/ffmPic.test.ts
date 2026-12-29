import { describe, expect, it } from 'vitest';
import { picNames } from '../../shared/ffmPic.ts';

const acc = (username: string, pic_code: string | null, active = true, role = 'pic') => ({ username, pic_code, active, role });
describe('PIC của bảng FFM hiện tên đăng nhập', () => {
  const n = picNames([acc('thangnq', 'TA3-Thang'), acc('cu', 'TA3-Thang', false), acc('linh2', 'TA8-T.Linh'), acc('linh1', 'TA8-T.Linh'), acc('nghi', 'TA2-Hien', false), acc('sep', null, true, 'admin')]);
  it('mã ra tên, ưu tiên tài khoản đang mở, chưa có tài khoản thì giữ mã', () => {
    expect(['TA3-Thang', 'TA8-T.Linh', 'TA2-Hien', 'TA7-B.Vinh', ''].map(n.show)).toEqual(['thangnq', 'linh1 / linh2', 'nghi', 'TA7-B.Vinh', '']);
  });
  it('chọn hoặc gõ tên thì lưu lại mã', () => {
    expect(['thangnq', ' ThangNQ ', 'linh1 / linh2', 'linh2', 'TA7-B.Vinh', ''].map(n.code)).toEqual(['TA3-Thang', 'TA3-Thang', 'TA8-T.Linh', 'TA8-T.Linh', 'TA7-B.Vinh', '']);
  });
  it('danh sách chọn chỉ gồm tài khoản đang mở', () => expect(n.codes).toEqual(['TA3-Thang', 'TA8-T.Linh']));
});

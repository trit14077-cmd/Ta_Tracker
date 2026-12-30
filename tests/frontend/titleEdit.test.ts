import { describe, expect, it } from 'vitest';
import { planTitleEdit } from '../../frontend/src/titleEdit.ts';

const VI = 'Trưởng phòng Tài chính Quản trị';
const EN = 'Management Accounting Manager';
const titles = [VI, 'Trưởng phòng Tuyển dụng'];

describe('sửa tên chức danh Việt – Anh', () => {
  it('chỉ sửa tiếng Anh thì không đổi tên trên hồ sơ', () => {
    expect(planTitleEdit(VI, EN, VI, ' Finance  Manager ', titles)).toEqual({ ok: true, error: '', vi: VI, en: 'Finance Manager', rename: false, saveEn: true });
  });
  it('chỉ sửa tiếng Việt thì giữ kèm tên tiếng Anh', () => {
    expect(planTitleEdit(VI, EN, 'Trưởng phòng Kế toán', EN, titles)).toMatchObject({ vi: 'Trưởng phòng Kế toán', rename: true, saveEn: true });
  });
  it('không sửa gì thì không lưu', () => {
    expect(planTitleEdit(VI, EN, VI, EN, titles)).toMatchObject({ rename: false, saveEn: false });
  });
  it('chức danh chưa có tên Anh vẫn đổi được tên Việt', () => {
    expect(planTitleEdit(VI, '', 'Trưởng phòng Kế toán', '', titles)).toMatchObject({ rename: true, saveEn: false });
  });
  it('sửa chữ hoa thường của chính nó thì được', () => {
    expect(planTitleEdit(VI, EN, 'Trưởng Phòng Tài Chính Quản Trị', EN, titles)).toMatchObject({ error: '', rename: true });
  });
  it('chặn tên trống và tên trùng', () => {
    expect(planTitleEdit(VI, EN, ' ', EN, titles).error).toBe('Nhập tên tiếng Việt.');
    expect(planTitleEdit(VI, EN, VI, '', titles).error).toBe('Nhập tên tiếng Anh.');
    expect(planTitleEdit(VI, EN, 'trưởng phòng tuyển dụng', EN, titles).error).toBe('Tên tiếng Việt này đã có trong Drop-list.');
  });
});

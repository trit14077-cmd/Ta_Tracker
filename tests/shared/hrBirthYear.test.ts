import { describe, expect, it } from 'vitest';
import { validateHrInfo } from '../../shared/hrInfoRules.ts';
import { typeDate } from '../../frontend/src/services/typeDate.ts';

const type = (keys: string, yearOk = false) => [...keys].reduce((prev, k) => typeDate(prev + k, prev, yearOk), '');
const err = (key: string, v: string) => validateHrInfo({ [key]: v }, 'draft').errors[key];

describe('ngày sinh nhập đủ ngày hoặc chỉ năm', () => {
  it('nhận cả hai cách, giữ nguyên giá trị đã nhập', () => {
    expect(err('birth_date', '1999')).toBeUndefined();
    expect(err('birth_date', '15/08/1999')).toBeUndefined();
    expect(validateHrInfo({ birth_date: '1999' }, 'draft').clean.birth_date).toBe('1999');
  });
  it('báo lỗi khi năm hoặc ngày sai', () => {
    for (const v of ['1899', '2099', '99', '31/02/1999', '08/1999']) expect(err('birth_date', v), v).toBeTruthy();
  });
  it('ô ngày khác vẫn phải đủ ngày', () => {
    expect(err('id_issue_date', '2021')).toBeTruthy();
  });
  it('gõ tay: 4 số là năm, 8 số là ngày', () => {
    expect(type('1999', true)).toBe('1999');
    expect(type('2001', true)).toBe('2001');
    expect(type('20011999', true)).toBe('20/01/1999');
    expect(type('19121999', true)).toBe('19/12/1999');
    expect(type('15081999', true)).toBe('15/08/1999');
    expect(type('20/01/1999', true)).toBe('20/01/1999');
    expect(type('20102021')).toBe('20/10/2021');
  });
});

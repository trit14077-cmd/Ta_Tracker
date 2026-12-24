import { describe, expect, it } from 'vitest';
import { cleanMoneyInput, groupMoney, moneyInWords } from '../../shared/money.ts';
import { formatVndDisplay } from '../../shared/validation.ts';

describe('ô tiền', () => {
  it('dấu phẩy hàng nghìn, giống nhau ở form, chi tiết và bảng', () => {
    for (const [v, out] of [['0', '0'], ['999', '999'], ['9500000', '9,500,000'], ['', '']]) {
      expect(groupMoney(v)).toBe(out);
      expect(formatVndDisplay(v)).toBe(out);
    }
    expect(groupMoney('9 triệu')).toBe('9 triệu');
  });
  it('bỏ dấu ngăn cách và đơn vị, không đoán khi có ký tự lạ', () => {
    for (const v of ['9,500,000', '9.500.000 đ', '9 500 000 VND', '09500000', '9500000₫']) expect(cleanMoneyInput(v)).toBe('9500000');
    for (const v of ['9.5 triệu', '-5', '9tr']) expect(cleanMoneyInput(v)).toBe(v);
    expect(cleanMoneyInput('')).toBe('');
  });
  it('đọc số tiền bằng tiếng Việt', () => {
    const cases: Record<string, string> = {
      '0': 'Không đồng', '15': 'Mười lăm đồng', '21': 'Hai mươi mốt đồng', '105': 'Một trăm lẻ năm đồng',
      '9500000': 'Chín triệu năm trăm nghìn đồng', '10000000': 'Mười triệu đồng',
      '12050000': 'Mười hai triệu không trăm năm mươi nghìn đồng', '1000005': 'Một triệu không trăm lẻ năm đồng',
      '25155000': 'Hai mươi lăm triệu một trăm năm mươi lăm nghìn đồng', '1200000000': 'Một tỷ hai trăm triệu đồng',
    };
    for (const [v, out] of Object.entries(cases)) expect(moneyInWords(v)).toBe(out);
    for (const v of ['', 'abc', '1000000000000']) expect(moneyInWords(v)).toBe('');
  });
  it('tiếng Anh', () => {
    expect(moneyInWords('9521000', 'en')).toBe('Nine million five hundred twenty-one thousand dong');
  });
});

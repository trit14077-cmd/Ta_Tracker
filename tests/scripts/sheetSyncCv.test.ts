import { describe, expect, it } from 'vitest';
import { collectCv, phoneOf } from '../../scripts/sheet-sync/cv.ts';

const id = (c: string) => c.repeat(25);
const url = (c: string) => `https://drive.google.com/file/d/${id(c)}/view`;
const row = (name: object, phone: string) => ({ values: [name, { formattedValue: phone }] });
const sheet = (title: string, rows: object[]) => ({ properties: { title }, data: [{ rowData: rows }] });

describe('đồng bộ link CV', () => {
  it('chuẩn hóa SĐT', () => {
    expect(phoneOf('0912 345 678')).toBe('912345678');
    expect(phoneOf('+84912345678')).toBe('912345678');
    expect(phoneOf('Ghi chú')).toBeNull();
  });
  it('lấy link từ hyperlink, chip và link trong chữ', () => {
    const { items } = collectCv([sheet('A', [
      row({ formattedValue: 'Một', hyperlink: url('a') }, '912345671'),
      row({ formattedValue: 'Hai', chipRuns: [{ chip: { richLinkProperties: { uri: url('b') } } }] }, '912345672'),
      row({ formattedValue: 'Ba', textFormatRuns: [{ format: { link: { uri: url('c') } } }] }, '912345673'),
      row({ formattedValue: 'Không link' }, '912345674'),
      row({ formattedValue: 'Link lạ', hyperlink: 'https://example.com/x' }, '912345675'),
    ])]);
    expect(items.map((x) => x.phone)).toEqual(['912345671', '912345672', '912345673']);
  });
  it('cùng file ở hai tab thì gộp, hai file khác nhau thì bỏ', () => {
    const { items } = collectCv([
      sheet('Master', [row({ formattedValue: 'An', hyperlink: url('a') }, '912345671'), row({ formattedValue: 'Bình', hyperlink: url('b') }, '912345672')]),
      sheet('TA', [row({ formattedValue: 'HN - An', hyperlink: url('a') + '?usp=sharing' }, '0912345671'), row({ formattedValue: 'Bình', hyperlink: url('c') }, '912345672')]),
    ]);
    expect(items).toEqual([{ phone: '912345671', url: url('a'), names: ['An', 'HN - An'] }]);
  });
});

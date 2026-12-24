import { describe, expect, it } from 'vitest';
import { FIELD_BY_KEY, isFieldApplicable } from '../../shared/fieldCatalog.ts';

const shown = (site: string, fmcg_allowance: unknown = '') => isFieldApplicable(FIELD_BY_KEY.fmcg_allowance, { site, fmcg_allowance });

describe('ô phụ cấp FMCG', () => {
  it('chỉ hiện ở kho FMCG, kể cả tên cũ TTPP', () => {
    for (const s of ['FMCG Hậu Giang', 'TTPP Hưng Yên', 'TTPP Đồng Nai 1 - VinaCafe']) expect(shown(s)).toBe(true);
    for (const s of ['Retail Hưng Yên', 'DC Hưng Yên', 'Cool Chain HCM', 'Coldchain HCM', 'Head Office', '']) expect(shown(s)).toBe(false);
  });
  it('kho khác đã có số tiền thì vẫn hiện để sửa; 0 thì ẩn', () => {
    expect(shown('Retail Hưng Yên', '500000')).toBe(true);
    expect(shown('Retail Hưng Yên', '0')).toBe(false);
  });
  it('các phụ cấp khác không bị ảnh hưởng', () => {
    for (const k of ['basic_salary', 'meal_allowance']) expect(isFieldApplicable(FIELD_BY_KEY[k], { site: 'Retail Hưng Yên' })).toBe(true);
  });
});

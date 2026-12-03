import { describe, expect, it } from 'vitest';
import { validateNewSite } from '../../shared/ffmSites.ts';

const existing = [
  { dept: 'Ambient FMCG', region: 'Miền Nam', name: 'TTPP Đồng Nai 2' },
];

describe('validateNewSite', () => {
  it('nhận site mới hợp lệ', () => {
    expect(validateNewSite({ dept: 'Ambient Retail', region: 'Miền Trung', name: 'DC Quảng Ngãi' }, existing)).toBeNull();
  });

  it('từ chối dept trống và tên trống', () => {
    expect(validateNewSite({ dept: '  ', region: 'Miền Nam', name: 'DC X' }, existing)).toMatch(/Dept/);
    expect(validateNewSite({ dept: 'Ambient Retail', region: 'Miền Nam', name: '   ' }, existing)).toMatch(/tên site/);
  });

  it('từ chối vùng không thuộc ba vùng chuẩn', () => {
    expect(validateNewSite({ dept: 'Ambient Retail', region: 'Bắc', name: 'DC X' }, existing)).toMatch(/vùng/);
    expect(validateNewSite({ dept: 'Ambient Retail', region: '', name: 'DC X' }, existing)).toMatch(/vùng/);
  });

  it('chặn trùng, không phân biệt hoa thường và khoảng trắng thừa', () => {
    expect(validateNewSite({ dept: 'ambient fmcg', region: 'Miền Nam', name: '  TTPP   đồng nai 2 ' }, existing)).toMatch(/đã có/);
  });

  it('cùng tên nhưng khác vùng hoặc dept thì không trùng', () => {
    expect(validateNewSite({ dept: 'Ambient FMCG', region: 'Miền Bắc', name: 'TTPP Đồng Nai 2' }, existing)).toBeNull();
    expect(validateNewSite({ dept: 'Ambient Retail', region: 'Miền Nam', name: 'TTPP Đồng Nai 2' }, existing)).toBeNull();
  });
});

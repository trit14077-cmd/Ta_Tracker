import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIELD_BY_KEY, FIELD_CATALOG, byFormOrder, isFieldApplicable } from '../../shared/fieldCatalog.ts';
import { INITIAL_DROPDOWN_LISTS, INITIAL_LOCATION_TO_SITES } from '../../shared/seedData.ts';
import { keepLinked, linkedOptions, SITE_CODE_ROWS, SITE_CODES, SUB_POSITIONS, SUBS_BY_POSITION } from '../../shared/siteCodes.ts';

describe('Sub và Site (số)', () => {
  it('Sub theo vị trí, mã site theo kho', () => {
    expect(linkedOptions('sub_position', { position: 'Nhân viên Lái xe nâng' }, SUB_POSITIONS)).toEqual(['Forklift', 'Reachtruck']);
    expect(linkedOptions('site_code', { site: 'Retail Bình Dương 1' }, SITE_CODES)).toEqual(['1312', '1379', 'IB', 'OB']);
    expect(linkedOptions('site_code', { site: 'Retail Cần Thơ' }, SITE_CODES)).toEqual(['1352', '1354']);
  });
  it('mã Admin tắt thì ẩn, mã Admin thêm thì vẫn chọn được', () => {
    expect(linkedOptions('site_code', { site: 'Retail Cần Thơ' }, ['1354', '1999'])).toEqual(['1354', '1999']);
  });
  it('đổi vị trí / kho thì xóa giá trị không còn hợp', () => {
    expect(keepLinked('sub_position', { position: 'Nhân viên Kho', sub_position: 'Forklift' })).toBe('');
    expect(keepLinked('site_code', { site: 'Retail Hải Phòng', site_code: '1336' })).toBe('1336');
    expect(keepLinked('site_code', { site: 'Retail Hải Phòng', site_code: '1999' })).toBe('1999');
  });
  it('ô chỉ hiện khi có lựa chọn hoặc đã có giá trị', () => {
    const f = FIELD_BY_KEY.sub_position;
    expect(isFieldApplicable(f, { position: 'Nhân viên Kho' })).toBe(true);
    expect(isFieldApplicable(f, { position: 'Trưởng kho' })).toBe(false);
    expect(isFieldApplicable(f, { position: 'Trưởng kho', sub_position: 'Inbound' })).toBe(true);
    expect(isFieldApplicable(FIELD_BY_KEY.site_code, { site: 'FMCG Hậu Giang' })).toBe(false);
  });
  it('đứng ngay sau Vị trí và Kho trên form', () => {
    const keys = [...FIELD_CATALOG].sort(byFormOrder).map((f) => f.key);
    expect(keys[keys.indexOf('position') + 1]).toBe('sub_position');
    expect(keys[keys.indexOf('site') + 1]).toBe('site_code');
  });
  it('tên vị trí, tên kho trong bảng khớp danh mục', () => {
    const positions = INITIAL_DROPDOWN_LISTS.find((l) => l.listKey === 'position')!.options;
    for (const p of Object.keys(SUBS_BY_POSITION)) expect(positions).toContain(p);
    const sites = Object.values(INITIAL_LOCATION_TO_SITES).flat();
    for (const r of SITE_CODE_ROWS) for (const s of r[2]) expect(sites).toContain(s);
  });
  it('danh mục trong 0127 khớp siteCodes.ts', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0127_sub_site_code.sql', import.meta.url), 'utf8');
    const of = (k: string) => [...sql.matchAll(new RegExp(`\\('${k}', '([^']+)', \\d+\\)`, 'g'))].map((m) => m[1]);
    expect(of('sub_position')).toEqual(SUB_POSITIONS);
    expect(of('site_code')).toEqual(SITE_CODES);
  });
});

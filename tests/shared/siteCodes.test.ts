import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIELD_BY_KEY, FIELD_CATALOG, byFormOrder, isFieldApplicable } from '../../shared/fieldCatalog.ts';
import { INITIAL_DROPDOWN_LISTS, INITIAL_LOCATION_TO_SITES } from '../../shared/seedData.ts';
import { validateAndComputeCandidate } from '../../shared/validation.ts';
import { keepLinked, linkedValues, roleOptions, SITE_CODE_ROWS, SITE_CODES, SUB_POSITIONS, SUBS_BY_POSITION } from '../../shared/siteCodes.ts';

describe('Role và Site (số)', () => {
  it('Role theo vị trí, mã site gợi ý theo kho', () => {
    expect(roleOptions({ position: 'Nhân viên Lái xe nâng' }, SUB_POSITIONS)).toEqual(['Forklift', 'Reachtruck']);
    expect(linkedValues('site_code', { site: 'Retail Bình Dương 1' })).toEqual(['1312', '1379', 'IB', 'OB']);
    expect(linkedValues('site_code', { site: 'Retail Cần Thơ' })).toEqual(['1352', '1354']);
  });
  it('Role Admin tắt thì ẩn, Role Admin thêm thì vẫn chọn được', () => {
    expect(roleOptions({ position: 'Nhân viên Lái xe nâng' }, ['Forklift', 'Stacker'])).toEqual(['Forklift', 'Stacker']);
  });
  it('đổi vị trí / kho thì xóa giá trị không còn hợp', () => {
    expect(keepLinked('sub_position', { position: 'Nhân viên Kho', sub_position: 'Forklift' })).toBe('');
    expect(keepLinked('site_code', { site: 'Retail Hải Phòng', site_code: '1336' })).toBe('1336');
    expect(keepLinked('site_code', { site: 'Retail Hải Phòng', site_code: '1999' })).toBe('1999');
  });
  it('Role chỉ hiện khi có lựa chọn hoặc đã có giá trị; Site (số) luôn hiện', () => {
    const f = FIELD_BY_KEY.sub_position;
    expect(isFieldApplicable(f, { position: 'Nhân viên Kho' })).toBe(true);
    expect(isFieldApplicable(f, { position: 'Trưởng kho' })).toBe(false);
    expect(isFieldApplicable(f, { position: 'Trưởng kho', sub_position: 'Inbound' })).toBe(true);
    expect(isFieldApplicable(FIELD_BY_KEY.site_code, { site: 'FMCG Hậu Giang' })).toBe(true);
  });
  it('Site (số) gõ tay: mã ngoài bảng vẫn lưu được', () => {
    const cfg = { dropdowns: {}, subSourceMapping: {}, regionToLocations: {}, locationToSites: {} } as unknown as Parameters<typeof validateAndComputeCandidate>[1];
    const r = validateAndComputeCandidate({ site_code: '1999' }, cfg, { isPartialPatch: true });
    expect(r.errors.site_code).toBeUndefined();
    expect(r.sanitized.site_code).toBe('1999');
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

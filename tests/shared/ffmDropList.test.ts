import { describe, expect, it } from 'vitest';
import { DROP_LOCATIONS, DROP_SITES, DROP_UNITS, dropOptions } from '../../shared/ffmDropList.ts';
import { FFM_REGIONS } from '../../shared/ffmEdit.ts';
import type { FfmPosition } from '../../shared/ffm.ts';

const row = (dept: string, sub_dept: string, site: string, location: string) => ({ dept, sub_dept, site, location, region: 'Miền Nam', position: 'P', pic: '', rank: '', ap: 0, weeks: {} }) as FfmPosition;
describe('danh sách chọn theo file Dept droplist', () => {
  it('đủ số dòng của file', () => {
    expect([DROP_LOCATIONS.length, Object.keys(DROP_UNITS).length, Object.values(DROP_UNITS).flat().length, DROP_SITES.length]).toEqual([15, 13, 37, 33]);
  });
  it('Dept đi theo Unit, đúng thứ tự file', () => {
    expect(dropOptions('sub_dept', [row('HR', 'HR-TA', 'HO-HCM', 'HCM')], 'Finance')).toEqual(['Finance', 'Finance-Accounting', 'Finance-FMCG', 'Finance-MML', 'Finance-PL,WEC', 'Finance-Retail']);
    expect(dropOptions('sub_dept', [])).toHaveLength(37);
  });
  it('kho đang dùng mà file chưa có thì nằm cuối', () => {
    const list = dropOptions('site', [row('Ambient FMCG', 'FMCG-Ops', 'FMCG Phú Yên', 'Phú Yên')]);
    expect([list[0], list.at(-1), list.length]).toEqual(['Retail Hưng Yên', 'FMCG Phú Yên', 34]);
  });
  it('Region đúng 3 miền mà máy chủ nhận', () => expect(dropOptions('region', []).sort()).toEqual([...FFM_REGIONS].sort()));
});

import { describe, expect, it } from 'vitest';
import { applyPositionPatch, positionPatch } from '../../shared/ffmEdit.ts';
import type { FfmPosition } from '../../shared/ffm.ts';

describe('sửa Region, Location, Unit, Dept', () => {
  it('ra patch đúng trường', () => {
    expect(positionPatch('region', ' Miền Nam ')).toEqual({ region: 'Miền Nam' });
    expect(positionPatch('sub_dept', 'Retail-Ops')).toEqual({ sub_dept: 'Retail-Ops' });
    expect(positionPatch('location', '')).toEqual({ location: '' });
  });
  it('chặn vùng lạ và Unit trống', () => {
    expect(positionPatch('region', 'Bắc')).toMatch(/^Region/);
    expect(positionPatch('dept', ' ')).toMatch(/^Unit/);
  });
  it('áp lên dòng, giữ trường khác', () => {
    const p: FfmPosition = { dept: 'IT', region: 'Miền Bắc', site: 'A', position: 'B', pic: '', rank: '5A', ap: 0, weeks: {} };
    expect(applyPositionPatch(p, { dept: 'Ambient Retail', sub_dept: 'Retail-Ops' })).toEqual({ ...p, dept: 'Ambient Retail', sub_dept: 'Retail-Ops' });
  });
});

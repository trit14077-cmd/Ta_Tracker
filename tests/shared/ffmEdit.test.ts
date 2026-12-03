import { describe, expect, it } from 'vitest';
import { applyPositionPatch, positionPatch, weekPatch, type FfmPatch } from '../../shared/ffmEdit.ts';
import type { FfmPosition } from '../../shared/ffm.ts';

const base: FfmPosition = {
  dept: 'Ambient FMCG', region: 'Miền Bắc', site: 'TTPP Hải Dương', position: 'Thủ Kho', pic: 'TA3-Thang', rank: '6A', ap: 3,
  weeks: { '15': { request: 2, actual_end: 1, status: 'On-hold' }, '16': { request: 3 } },
};

describe('weekPatch', () => {
  it('số thường và phần trăm đổi đúng', () => {
    expect(weekPatch('15', 'request', ' 5 ')).toEqual({ weeks: { '15': { request: 5 } } });
    expect(weekPatch('15', 'ffm_ap', '89%')).toEqual({ weeks: { '15': { ffm_ap: 0.89 } } });
  });
  it('ô trống thành null; "-" cũng thành null', () => {
    expect(weekPatch('15', 'gap', '')).toEqual({ weeks: { '15': { gap: null } } });
    expect(weekPatch('15', 'attrition', '-')).toEqual({ weeks: { '15': { attrition: null } } });
  });
  it('trường chữ nhận nguyên văn', () => {
    expect(weekPatch('15', 'status', ' Critical ')).toEqual({ weeks: { '15': { status: 'Critical' } } });
    expect(weekPatch('15', 'remark', '  ')).toEqual({ weeks: { '15': { remark: null } } });
  });
  it('ô số nhập chữ bị từ chối', () => {
    expect(weekPatch('15', 'request', 'abc')).toMatch(/số hoặc phần trăm/);
  });
});

describe('positionPatch', () => {
  it('AP phải là số nguyên không âm', () => {
    expect(positionPatch('ap', '12')).toEqual({ ap: 12 });
    expect(positionPatch('ap', '-1')).toMatch(/AP/);
    expect(positionPatch('ap', '1.5')).toMatch(/AP/);
    expect(positionPatch('ap', '')).toMatch(/AP/);
  });
  it('vị trí không được rỗng; các trường chữ được cắt khoảng trắng', () => {
    expect(positionPatch('position', '  ')).toMatch(/không được để trống/);
    expect(positionPatch('pic', ' TA5-Hoa ')).toEqual({ pic: 'TA5-Hoa' });
    expect(positionPatch('site', 'DC Mới')).toEqual({ site: 'DC Mới' });
  });
});

describe('applyPositionPatch', () => {
  it('gộp từng trường của tuần, giữ các trường khác', () => {
    const next = applyPositionPatch(base, weekPatch('15', 'request', '4') as FfmPatch);
    expect(next.weeks['15']).toEqual({ request: 4, actual_end: 1, status: 'On-hold' });
    expect(next.weeks['16']).toEqual({ request: 3 });
  });
  it('không đổi bản ghi gốc', () => {
    applyPositionPatch(base, { ap: 9 });
    expect(base.ap).toBe(3);
  });
  it('cập nhật trường cấp vị trí', () => {
    expect(applyPositionPatch(base, { pic: 'TA5-Hoa', ap: 4 })).toMatchObject({ pic: 'TA5-Hoa', ap: 4 });
  });
});

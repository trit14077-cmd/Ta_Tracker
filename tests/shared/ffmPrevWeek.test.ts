import { describe, expect, it } from 'vitest';
import { defaultWeekOfYear, weekLabel, withoutPrevYearWeek, type FfmPosition } from '../../shared/ffm.ts';
import { isoWeekRange } from '../../shared/ffmSummary.ts';
import { recalcPatch } from '../../shared/ffmEdit.ts';
import { applyAutoCounts } from '../../shared/ffmAuto.ts';

const p: FfmPosition = {
  dept: 'Ambient FMCG', region: 'Miền Nam', site: 'FMCG Test', position: 'Thủ kho', pic: '', rank: '', ap: 10,
  weeks: { 0: { request: 8, actual_begin: 5, actual_end: 5, ob: 0 }, 1: { actual_begin: 7, actual_end: 7 } },
};

describe('Tuần 53 năm trước trên bảng 2027 (khóa "0")', () => {
  it('hiện là W53, đúng ngày, đứng trước tuần 1', () => {
    expect(weekLabel(2027, '0')).toBe('53');
    expect(weekLabel(2027, '1')).toBe('1');
    expect(isoWeekRange(2027, 0)).toEqual({ from: '28/12', to: '03/01' });
    expect(defaultWeekOfYear([p], 2027, new Date(2026, 11, 29))).toBe('0');
  });
  it('sửa W53 tính lại chính nó, không đẩy sang tuần 1, không tính FFM/AP', () => {
    const { weeks } = recalcPatch(p, { weeks: { 0: { ob: 2 } } });
    expect(Object.keys(weeks!)).toEqual(['0']);
    expect(weeks!['0']).toMatchObject({ actual_end: 7, gap: 1, ffm_rq: 7 / 8 });
    expect(weeks!['0']).not.toHaveProperty('ffm_ap');
  });
  it('sửa AP không ghi FFM/AP vào W53', () => {
    expect(recalcPatch(p, { ap: 7 }).weeks).toEqual({ 1: { ffm_ap: 1 } });
  });
  it('tự đếm OB không ghi đè W53', () => {
    const out = applyAutoCounts([p], []).positions[0];
    expect(out.weeks['0']).toEqual(p.weeks['0']);
    expect(out.weeks['1'].ob).toBe(0);
  });
  it('các màn khác bỏ W53', () => {
    expect(Object.keys(withoutPrevYearWeek([p])[0].weeks)).toEqual(['1']);
    expect(p.weeks['0']).toBeDefined();
  });
});

import { describe, expect, it } from 'vitest';
import { defaultWeek, defaultWeekOfYear, pastWeeks, totalsForWeek, weekLabel, withoutMovedWeek, type FfmPosition } from '../../shared/ffm.ts';
import { isoWeekRange } from '../../shared/ffmSummary.ts';
import { recalcPatch } from '../../shared/ffmEdit.ts';
import { applyTransfers } from '../../shared/ffmTransfer.ts';
import { applyAutoCounts } from '../../shared/ffmAuto.ts';

const p: FfmPosition = {
  dept: 'Ambient FMCG', region: 'Miền Nam', site: 'FMCG Test', position: 'Thủ kho', pic: '', rank: '', ap: 10,
  weeks: { 0: { request: 8, actual_begin: 5, actual_end: 5, ob: 0 }, 1: { actual_begin: 7, actual_end: 7 } },
};

describe('Tuần 53 năm trước trên bảng 2027 (khóa "0")', () => {
  it('hiện là W53, đúng ngày, đứng trước tuần 1', () => {
    expect(weekLabel('0')).toBe('53');
    expect(weekLabel('1')).toBe('1');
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
  it('trong tuần 53 các màn lấy W53, từ 04/01 lấy tuần 1, không lấy tuần chưa tới', () => {
    expect(defaultWeek([p], new Date(2026, 11, 29))).toBe('0');
    expect(defaultWeek([p], new Date(2027, 0, 3))).toBe('0');
    expect(defaultWeek([p], new Date(2027, 0, 4))).toBe('1');
    expect(pastWeeks([p], new Date(2027, 0, 4))).toEqual(['0', '1']);
    const later = { ...p, weeks: { 1: p.weeks['1'] } };
    expect(pastWeeks([later], new Date(2026, 11, 29), 2027)).toEqual([]);
  });
  it('bảng 2026 dừng ở tuần 52, không đổi số gốc', () => {
    const old = { ...p, weeks: { 52: { needs: 1 }, 53: { needs: 2 } } };
    expect(Object.keys(withoutMovedWeek([old])[0].weeks)).toEqual(['52']);
    expect(old.weeks['53']).toEqual({ needs: 2 });
  });
  it('W53 không tính FFM/AP; thuyên chuyển trong W53 không cộng sang tuần 1', () => {
    expect(totalsForWeek([p], '0').ffmAp).toBeNull();
    const at = { dept: p.dept, region: p.region, site: p.site, position: p.position };
    const [out] = applyTransfers([p], [{ id: 1, year: 2027, week: 0, effective_date: '2026-12-29', from: null, to: at, qty: 1, note: '' }]);
    expect(out.weeks['0'].actual_end).toBe(6);
    expect(out.weeks['1'].actual_end).toBe(7);
  });
});

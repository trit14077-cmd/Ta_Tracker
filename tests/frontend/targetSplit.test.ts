import { describe, expect, it } from 'vitest';
import { previousWeek, splitTargets, totalNeeds } from '../../shared/targetSplit.ts';
import type { FfmPosition } from '../../shared/ffm.ts';

describe('splitTargets 4:1', () => {
  it('chia theo 4:1 và tổng luôn bằng total', () => {
    const pics = ['TA1-Phat', 'TA2-Hien', 'Intern1-V.Khanh', 'Intern2-M.Khanh'];
    const r = splitTargets(25, pics);
    expect(r.reduce((s, x) => s + x.value, 0)).toBe(25);
    expect(r[0].value).toBe(10);
    expect(r[0].value).toBeGreaterThan(r[2].value);
  });
  it('20 vs 5 giữ đúng tỷ lệ', () => {
    const r = splitTargets(25, ['TA1-Phat', 'Intern1-V.Khanh']);
    expect(r.map((x) => x.value)).toEqual([20, 5]);
  });
  it('không có Needs thì ra 0', () => {
    expect(splitTargets(0, ['TA1-Phat'])[0].value).toBe(0);
  });
});

describe('totalNeeds / previousWeek', () => {
  const pos = [
    { weeks: { '15': { needs: 3 } } },
    { weeks: { '15': { needs: '-' } } },
    { weeks: { '15': { needs: 2 }, '16': { needs: 9 } } },
  ] as unknown as FfmPosition[];
  it('cộng cột Needs, bỏ ô trống', () => expect(totalNeeds(pos, 15)).toBe(5));
  it('tuần trước', () => {
    expect(previousWeek('2026-W16')).toEqual({ year: 2026, week: 15 });
    expect(previousWeek('2026-W01')).toEqual({ year: 2025, week: 52 });
    expect(previousWeek('2021-W01')).toEqual({ year: 2020, week: 53 });
  });
});

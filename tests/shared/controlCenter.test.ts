import { describe, expect, it } from 'vitest';
import { DRILL, behind, centerQuery, ffmBlock, ffmPositionLines, funnelSteps, lastChurn, parseCenterQuery, periodKind, reasonCounts, NO_REASON, type DrillMetric, type DrillRow } from '../../shared/controlCenter.ts';
import { totals, trend, type ReportRow } from '../../shared/dashboardCalc.ts';
import { buildFfmSites } from '../../frontend/src/components/overviewCalc.ts';
import type { FfmPosition } from '../../shared/ffm.ts';

describe('bộ lọc trên địa chỉ', () => {
  it('đọc lại đúng những gì đã ghi, kể cả tên có dấu', () => {
    const f = { preset: 'custom' as const, from: '2026-10-01', to: '2026-10-15', site: 'Retail Hưng Yên', dept: 'Ambient & Co', pic: 'TA1-A' };
    expect(parseCenterQuery(centerQuery(f))).toEqual(f);
    expect(centerQuery(parseCenterQuery(''))).toBe('');
  });
  it('địa chỉ hỏng thì về mặc định, không vỡ màn hình', () => {
    expect(parseCenterQuery('ky=custom&from=2026-10-20&to=2026-10-01').preset).toBe('week');
    expect(parseCenterQuery('ky=custom&from=abc&to=2026-99-99').preset).toBe('week');
    expect(parseCenterQuery('ky=toString').preset).toBe('week');
  });
  it('chỉ tuần và tháng trọn vẹn mới có target', () => {
    expect(periodKind('2026-12-21', '2026-12-27')).toBe('week');
    expect(periodKind('2026-12-22', '2026-12-28')).toBeNull();
    expect(periodKind('2026-02-01', '2026-02-28')).toBe('month');
    expect(periodKind('2026-01-01', '2026-12-25')).toBeNull();
  });
});

const pos = (site: string, position: string, request: number, actual: number, region = 'Miền Bắc'): FfmPosition =>
  ({ dept: 'Ambient Retail', region, site, position, pic: 'TA1', rank: '1', ap: request, weeks: { '50': { request, actual_end: actual }, '51': { request, actual_end: actual } } }) as FfmPosition;

describe('FFM', () => {
  const list = [pos('A', 'x', 100, 80), pos('A', 'y', 10, 12), pos('B', 'x', 50, 49), pos('C', 'x', 0, 3), pos('D', 'x', 20, 18, 'Miền Nam')];
  it('số theo kho giống hệt bảng Tổng quan cũ', () => {
    const old = buildFfmSites(list, undefined, '51').sites;
    const now = ffmBlock(list, {}, '51')!;
    expect(now.sites.map((s) => [s.site, s.t.request, s.t.actual, s.t.gap, s.t.ffmRq])).toEqual(old.map((s) => [s.site, s.request, s.actual, s.gap, s.ffmRq]));
    expect(now.ratio).toBe(old.reduce((a, s) => a + s.actual, 0) / old.reduce((a, s) => a + s.request, 0));
  });
  it('các vị trí trong một kho cộng lại đúng bằng số của kho, giữ cả vị trí không có Request', () => {
    const one = [...list.filter((p) => p.site === 'A'), pos('A', 'z', 0, 3)];
    const l = ffmPositionLines(one, '51');
    expect(l.map((x) => x.position).sort()).toEqual(['x', 'y', 'z']);
    expect([l.reduce((a, x) => a + x.t.request, 0), l.reduce((a, x) => a + x.t.actual, 0)]).toEqual([110, 95]);
  });
  it('dưới 95% mới cần chú ý, thiếu nhiều người lên đầu; lọc miền', () => {
    expect(behind(ffmBlock(list, {}, '51')!.sites).map((s) => s.site)).toEqual(['A', 'D']);
    expect(ffmBlock(list, { regions: ['Miền Nam'] }, '51')!.sites.map((s) => s.site)).toEqual(['D']);
  });
});

// số trên màn hình (totals / trend) phải đúng bằng số hồ sơ mở ra khi bấm.
describe('hồ sơ đằng sau con số', () => {
  const status1 = ['Passed', 'Failed', 'Pending', ''], obs = ['Joined', 'Noshow', 'Canceled', '', 'Accepted'], emp = ['Active', 'Resigned', ''];
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const day = () => (rnd(5) === 0 ? '' : new Date(Date.UTC(2026, 6, 1 + rnd(170))).toISOString().slice(0, 10));
  const rows = Array.from({ length: 3000 }, (_, id) => {
    const r1 = day(), created = new Date(Date.UTC(2026, 6, 1 + rnd(170))).toISOString().slice(0, 10), ob = day();
    const at = ob && rnd(3) === 0 ? new Date(Date.parse(ob) + rnd(80) * 86400000).toISOString().slice(0, 10) : '';
    return { id, r1, created, r1s: status1[rnd(4)], r2: day(), r2s: status1[rnd(4)], ob, obs: obs[rnd(5)], emp: emp[rnd(3)], at };
  });
  const old = rows.map((r) => ({ lead: r.r1 || r.created, r1d: r.r1, r1s: r.r1s, r2d: r.r2, r2s: r.r2s, obd: r.ob, obs: r.obs, emp: r.emp, attd: r.at }) as ReportRow);
  const now = rows.map((r) => ({ id: r.id, created_at: r.created, r1_date: r.r1 || null, r1_status: r.r1s, r2_date: r.r2 || null, r2_status: r.r2s, ob_date: r.ob || null, ob_status: r.obs, emp_status: r.emp, attrition_date: r.at || null }) as DrillRow);
  const today = '2026-12-10';
  const n = (m: DrillMetric, from: string, to: string) => {
    const s = DRILL[m];
    return now.filter((r) => {
      const d = s.date === 'lead' ? r.r1_date || r.created_at : r[s.date];
      return Boolean(d) && d! >= from && d! <= to && Object.entries(s.in).every(([c, v]) => v!.includes(r[c as 'r1_status'])) && (!s.keep || s.keep(r, today));
    }).length;
  };
  it.each([['2026-10-01', '2026-10-31'], ['2026-07-01', '2026-12-10'], ['2026-11-16', '2026-11-22']])('%s → %s', (from, to) => {
    const t = totals(old, from, to, today);
    expect({ leads: n('leads', from, to), r1: n('r1', from, to), lu: n('lu', from, to), su: n('su', from, to), r2: n('r2', from, to), ob: n('ob', from, to), er: n('er', from, to), er30n: n('er30', from, to), att: n('att', from, to) })
      .toEqual({ leads: t.leads, r1: t.r1, lu: t.lu, su: t.su, r2: t.r2, ob: t.ob, er: t.er, er30n: t.er30n, att: t.att });
  });
  it('số nghỉ trong tháng', () => {
    for (const p of trend(old, '2026-07-01', '2026-12-31')) expect(n('left', `${p.month}-01`, `${p.month}-31`)).toBe(p.att);
  });
});

describe('phễu, churn, lý do', () => {
  it('mẫu dưới 10 không bị tô đỏ', () => {
    const t = totals([], '2026-01-01', '2026-01-31', '2026-12-10');
    expect(funnelSteps({ ...t, leads: 5, r1: 1 })[1]).toMatchObject({ small: true, low: false, rate: 0.2 });
    expect(funnelSteps({ ...t, leads: 50, r1: 10 })[1]).toMatchObject({ small: false, low: true });
  });
  it('churn lấy tháng đã trọn gần nhất trong kỳ; kỳ chỉ có tháng này thì lấy tháng này', () => {
    const p = (month: string, churn: number | null) => ({ month, ob: 1, att: 1, start: 1, churn });
    const all = [p('2026-10', 0.1), p('2026-11', 0.2), p('2026-12', 0.3)];
    expect(lastChurn(all, '2026-10-01', '2026-12-31', '2026-12-25')).toMatchObject({ cur: { month: '2026-11' }, prev: { month: '2026-10' } });
    expect(lastChurn(all, '2026-12-21', '2026-12-27', '2026-12-25')).toMatchObject({ cur: { month: '2026-12' } });
  });
  it('lý do trống luôn xuống cuối', () => {
    expect(reasonCounts([{ attrition_reason: '' }, { attrition_reason: '' }, { attrition_reason: 'Cá nhân' }])).toEqual([['Cá nhân', 1], [NO_REASON, 2]]);
  });
});

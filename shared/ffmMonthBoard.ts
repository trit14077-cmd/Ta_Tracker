// Số cho tab FFM Month, theo tab Fulfillment (Tháng) của Dashboard Apps Script: mỗi tháng Request, Actual, OB, Churn, FFM/RQ và chênh so tháng trước;
// cột cuối "Hiện tại" lấy Request, Actual, FFM/RQ từ tuần hiện tại của tab FFM Week, OB và Churn của tháng đang chạy.
import { buildMonthly, buildMonthlyDc, regionEn, sameFilter, type MonthCell } from './ffmSummary.ts';
import { totalsForWeek, type FfmFilter, type FfmMonthly, type FfmMonthlyDc, type FfmPosition } from './ffm.ts';
import type { FfmChurnRow } from './ffmChurn.ts';
import { renameSite } from './siteNames.ts';

export interface Flow { ob: number; churn: number }
export interface MonthRow {
  key: string; kind: 'site' | 'region' | 'dept' | 'grand'; dept: string; region: string; dc: string; ap: number;
  byMonth: Record<number, MonthCell & { flow: Flow | null; diff: number | null }>;
  now: (MonthCell & { flow: Flow | null; diff: number | null }) | null;
  /** Các dòng vị trí của tuần hiện tại nằm trong dòng này. */
  list: FfmPosition[];
}
export interface MonthBoard { months: number[]; region: MonthRow[]; dc: MonthRow[] }
type Key = { dept: string; region: string; dc: string };
const EMPTY: MonthCell = { request: null, actual: null, ffmRq: null };

export function buildMonthBoard({ monthly, monthlyDc, churn, positions, week, nowMonth, churnNow, filter = {} }: {
  monthly: FfmMonthly[]; monthlyDc: FfmMonthlyDc[]; churn: FfmChurnRow[];
  /** Số tuần hiện tại (đã lọc, đã sắp); week null thì không có cột Hiện tại. */
  positions: FfmPosition[]; week: string | null;
  /** Tháng của tuần hiện tại, và số OB / Churn của năm chứa tháng đó. */
  nowMonth: number; churnNow: FfmChurnRow[]; filter?: FfmFilter;
}): MonthBoard {
  const live = week === null ? [] : positions;
  const id = (r: Key, dc: boolean) => [r.dept, regionEn(r.region), dc ? renameSite(r.dc) : ''].join('|');
  // Dòng chỉ có ở tuần hiện tại, chưa có số chốt tháng: thêm với tháng 0 để vẫn hiện.
  const missing = (have: Set<string>, dc: boolean): FfmMonthlyDc[] => {
    const add = new Map<string, FfmMonthlyDc>();
    for (const p of live) {
      const k = id({ ...p, dc: p.site }, dc);
      if (have.has(k)) continue;
      const row = add.get(k) ?? { month: 0, dept: p.dept, region: p.region, dc: p.site, ap: 0, request: null, actual: null, ffm_rq: null };
      add.set(k, { ...row, ap: (row.ap ?? 0) + p.ap });
    }
    return [...add.values()];
  };
  const top = buildMonthly([...monthly, ...missing(new Set(monthly.map((m) => id({ ...m, dc: '' }, false))), false)], filter);
  const low = buildMonthlyDc([...monthlyDc, ...missing(new Set(monthlyDc.map((m) => id(m, true))), true)], filter);
  const months = [...new Set([...top.months, ...low.months])].filter((m) => m > 0).sort((a, b) => a - b);

  const inRow = (r: Key & { kind: MonthRow['kind'] }) => (x: Key) =>
    r.kind === 'grand' || (x.dept === r.dept && (r.kind === 'dept' || (regionEn(x.region) === regionEn(r.region) && (r.kind === 'region' || renameSite(x.dc) === renameSite(r.dc)))));
  const kept = churn.filter((c) => sameFilter(c, filter)), keptNow = churnNow.filter((c) => sameFilter(c, filter));
  const flowOf = (list: FfmChurnRow[], month: number, has: (x: Key) => boolean): Flow | null => {
    const l = list.filter((c) => c.month === month && has(c));
    return l.length ? l.reduce((s, c) => ({ ob: s.ob + c.ob, churn: s.churn + c.churn }), { ob: 0, churn: 0 }) : null;
  };
  const diff = (a: MonthCell, b: MonthCell | undefined) => (a.ffmRq === null || !b || b.ffmRq === null ? null : Math.round((a.ffmRq - b.ffmRq) * 100));
  const make = (r: Key & { kind: MonthRow['kind']; ap: number; byMonth: Record<number, MonthCell> }): MonthRow => {
    const has = inRow(r);
    const cell = (m: number) => r.byMonth[m] ?? EMPTY;
    const byMonth = Object.fromEntries(months.map((m, i) => [m, { ...cell(m), flow: flowOf(kept, m, has), diff: i ? diff(cell(m), cell(months[i - 1])) : null }]));
    const list = live.filter((p) => has({ ...p, dc: p.site }));
    let now: MonthRow['now'] = null;
    if (week !== null) {
      const t = totalsForWeek(list, week);
      const c = { request: t.request, actual: t.actual, ffmRq: t.ffmRq };
      const before = months.filter((m) => m < nowMonth).pop();
      now = { ...c, flow: flowOf(keptNow, nowMonth, has), diff: churnNow === churn && before !== undefined ? diff(c, cell(before)) : null };
    }
    return { key: [r.kind, r.dept, r.region, r.dc].join('|'), kind: r.kind, dept: r.dept, region: r.region, dc: r.dc, ap: r.ap, byMonth, now, list };
  };
  return {
    months,
    region: top.rows.map((r) => make({ ...r, dc: '', kind: r.kind === 'row' ? 'region' : r.kind })),
    dc: low.rows.filter((r) => r.kind !== 'grand').map((r) => make({ ...r, kind: r.kind === 'dc' ? 'site' : r.kind })),
  };
}

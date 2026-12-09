// FFM Summary kiểu Sheet "FFM_summary": nhóm Dept → Region (→ Site/DC), có dòng tổng theo Dept và tổng toàn quốc,
// mỗi tuần một cụm cột (Request, Actual, OB, Churn, GAP, FFM/AP, FFM/RQ).
import { totalsForWeek, type FfmFilter, type FfmMonthly, type FfmMonthlyDc, type FfmPosition, type FfmTotals } from './ffm.ts';

export interface SummaryRow {
  kind: 'region' | 'site' | 'dept' | 'grand';
  dept: string;
  region: string;
  site: string;
  /** Tên hiện ở cột đầu của dòng; với dòng tổng để trống (giao diện tự ghi "Tổng ..."). */
  label: string;
  ap: number;
  byWeek: Record<string, FfmTotals>;
}

const sumAp = (list: FfmPosition[]) => list.reduce((s, p) => s + p.ap, 0);

function mk(kind: SummaryRow['kind'], list: FfmPosition[], weeks: string[], dept: string, region: string, site: string, label: string): SummaryRow {
  const byWeek: Record<string, FfmTotals> = {};
  for (const w of weeks) byWeek[w] = totalsForWeek(list, w);
  return { kind, dept, region, site, label, ap: sumAp(list), byWeek };
}

/** Giữ thứ tự xuất hiện đầu tiên của từng giá trị. */
function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const arr = m.get(k);
    if (arr) arr.push(it); else m.set(k, [it]);
  }
  return m;
}

/**
 * level 'region': mỗi Region một dòng, sau đó dòng tổng của Dept.
 * level 'site': mỗi Site một dòng, sau mỗi Region có dòng tổng Region, rồi dòng tổng Dept.
 * Cuối cùng luôn có dòng tổng toàn quốc (nếu có dữ liệu).
 */
export function buildSummary(positions: FfmPosition[], weeks: string[], level: 'region' | 'site'): SummaryRow[] {
  const rows: SummaryRow[] = [];
  for (const [dept, dl] of groupBy(positions, (p) => p.dept)) {
    for (const [region, rl] of groupBy(dl, (p) => p.region)) {
      if (level === 'site') {
        for (const [site, sl] of groupBy(rl, (p) => p.site)) rows.push(mk('site', sl, weeks, dept, region, site, site || '—'));
      }
      rows.push(mk('region', rl, weeks, dept, region, '', level === 'region' ? region || '—' : ''));
    }
    rows.push(mk('dept', dl, weeks, dept, '', '', ''));
  }
  if (positions.length) rows.push(mk('grand', positions, weeks, '', '', '', ''));
  return rows;
}

// ---- RPV2 (so theo tháng) kiểu Sheet "rpv2": mỗi tháng Request, Actual, FFM/RQ; có dòng tổng Dept và tổng toàn quốc ----

export interface MonthCell { request: number | null; actual: number | null; ffmRq: number | null }
export interface MonthlyRow {
  kind: 'row' | 'dept' | 'grand';
  dept: string;
  region: string;
  ap: number;
  byMonth: Record<number, MonthCell>;
}

const cellOf = (list: FfmMonthly[]): MonthCell => {
  let request = 0, actual = 0, has = false;
  for (const m of list) {
    if (m.request !== null || m.actual !== null) has = true;
    request += m.request ?? 0;
    actual += m.actual ?? 0;
  }
  return has ? { request, actual, ffmRq: request > 0 ? actual / request : null } : { request: null, actual: null, ffmRq: null };
};

export function buildMonthly(monthly: FfmMonthly[], filter: FfmFilter = {}): { months: number[]; rows: MonthlyRow[] } {
  const kept = monthly.filter((m) => (!filter.dept || m.dept === filter.dept) && (!filter.region || m.region === filter.region));
  const months = [...new Set(kept.map((m) => m.month))].sort((a, b) => a - b);
  const apOf = (list: FfmMonthly[]) => {
    // AP là số cả năm của dept × region, lặp lại ở mọi tháng: lấy một lần cho mỗi dept × region.
    const seen = new Map<string, number>();
    for (const m of list) if (!seen.has(`${m.dept}|${m.region}`)) seen.set(`${m.dept}|${m.region}`, m.ap ?? 0);
    return [...seen.values()].reduce((s, v) => s + v, 0);
  };
  const byMonthOf = (list: FfmMonthly[]) => Object.fromEntries(months.map((mo) => [mo, cellOf(list.filter((m) => m.month === mo))])) as Record<number, MonthCell>;
  const rows: MonthlyRow[] = [];
  for (const [dept, dl] of groupBy(kept, (m) => m.dept)) {
    for (const [region, rl] of groupBy(dl, (m) => m.region)) {
      const byMonth: Record<number, MonthCell> = {};
      for (const mo of months) {
        const one = rl.find((m) => m.month === mo);
        byMonth[mo] = one
          ? { request: one.request, actual: one.actual, ffmRq: one.ffm_rq ?? (one.request && one.actual !== null ? one.actual / one.request : null) }
          : { request: null, actual: null, ffmRq: null };
      }
      rows.push({ kind: 'row', dept, region, ap: apOf(rl), byMonth });
    }
    rows.push({ kind: 'dept', dept, region: '', ap: apOf(dl), byMonth: byMonthOf(dl) });
  }
  if (kept.length) rows.push({ kind: 'grand', dept: '', region: '', ap: apOf(kept), byMonth: byMonthOf(kept) });
  return { months, rows };
}

// ---- RPV2 theo từng DC: dept → vùng → DC, có dòng tổng vùng, tổng Dept và tổng toàn quốc ----
export interface MonthlyDcRow {
  kind: 'dc' | 'region' | 'dept' | 'grand';
  dept: string;
  region: string;
  dc: string;
  ap: number;
  byMonth: Record<number, MonthCell>;
}

export function buildMonthlyDc(list: FfmMonthlyDc[], filter: FfmFilter = {}): { months: number[]; rows: MonthlyDcRow[] } {
  const kept = list.filter((m) => (!filter.dept || m.dept === filter.dept) && (!filter.region || m.region === filter.region));
  const months = [...new Set(kept.map((m) => m.month))].sort((a, b) => a - b);
  // AP lặp lại ở mọi tháng: lấy một lần cho mỗi DC.
  const apOf = (l: FfmMonthlyDc[]) => {
    const seen = new Map<string, number>();
    for (const m of l) if (!seen.has(`${m.dept}|${m.region}|${m.dc}`)) seen.set(`${m.dept}|${m.region}|${m.dc}`, m.ap ?? 0);
    return [...seen.values()].reduce((s, v) => s + v, 0);
  };
  const byMonthOf = (l: FfmMonthlyDc[]) => Object.fromEntries(months.map((mo) => [mo, cellOf(l.filter((m) => m.month === mo))])) as Record<number, MonthCell>;
  const rows: MonthlyDcRow[] = [];
  for (const [dept, dl] of groupBy(kept, (m) => m.dept)) {
    for (const [region, rl] of groupBy(dl, (m) => m.region)) {
      for (const [dc, cl] of groupBy(rl, (m) => m.dc)) {
        const byMonth: Record<number, MonthCell> = {};
        for (const mo of months) {
          const one = cl.find((m) => m.month === mo);
          byMonth[mo] = one
            ? { request: one.request, actual: one.actual, ffmRq: one.ffm_rq ?? (one.request && one.actual !== null ? one.actual / one.request : null) }
            : { request: null, actual: null, ffmRq: null };
        }
        rows.push({ kind: 'dc', dept, region, dc, ap: apOf(cl), byMonth });
      }
      rows.push({ kind: 'region', dept, region, dc: '', ap: apOf(rl), byMonth: byMonthOf(rl) });
    }
    rows.push({ kind: 'dept', dept, region: '', dc: '', ap: apOf(dl), byMonth: byMonthOf(dl) });
  }
  if (kept.length) rows.push({ kind: 'grand', dept: '', region: '', dc: '', ap: apOf(kept), byMonth: byMonthOf(kept) });
  return { months, rows };
}

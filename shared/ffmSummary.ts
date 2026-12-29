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

// ---- Thứ tự và nhãn giống Sheet ----
const DEPT_ORDER = ['Ambient FMCG', 'Ambient Retail', 'Coolchain', 'Head Office'];
const REGION_ORDER = ['North', 'South', 'Central'];
const REGION_EN: Record<string, string> = { 'Miền Bắc': 'North', 'Miền Nam': 'South', 'Miền Trung': 'Central' };

/** Tab FFM ghi "Miền Bắc", tab rpv2 ghi "North": đưa về một cách viết (như dòng "Total North" trên Sheet). */
export const regionEn = (region: string) => REGION_EN[region] ?? region;

const rank = (list: string[], v: string) => {
  const i = list.indexOf(v);
  return i < 0 ? list.length : i;
};

type DeptRegion = { dept: string; region: string };
const deptRank = (a: DeptRegion, b: DeptRegion) => rank(DEPT_ORDER, a.dept) - rank(DEPT_ORDER, b.dept);
const regionRank = (a: DeptRegion, b: DeptRegion) => rank(REGION_ORDER, regionEn(a.region)) - rank(REGION_ORDER, regionEn(b.region));

/** So theo Dept rồi tới vùng, đúng thứ tự trên Sheet. Giá trị lạ xếp cuối, vẫn gom theo tên. */
export const byDeptRegion = (a: DeptRegion, b: DeptRegion) =>
  deptRank(a, b) || a.dept.localeCompare(b.dept, 'vi') || regionRank(a, b) || a.region.localeCompare(b.region, 'vi');

/** Như trên nhưng giá trị lạ giữ nguyên thứ tự đưa vào (dùng cho bảng đã tự gom nhóm). */
const bySheetRank = (a: DeptRegion, b: DeptRegion) => deptRank(a, b) || regionRank(a, b);

/** Dòng Head Office: sheet 2027 ghi site HO-HCM, HO-HN; FFM Week gom thành khối "Head Office". */
export const isHeadOffice = (p: { dept: string; site: string }): boolean => p.dept === 'Head Office' || /^(head office|HO-)/i.test(p.site);

type SheetLine = Pick<FfmPosition, 'dept' | 'region' | 'site' | 'sub_dept' | 'rank'>;

/** Thứ bậc của rank, cao (2, 3) trước thấp (5, 6), A trước B. Ghi nhiều bậc ("4C/4B") thì so bậc cao nhất, rồi bậc thấp nhất. Không có rank xếp cuối. */
function rankLevels(rank: string): [number, number] {
  const levels = [...rank.toUpperCase().matchAll(/(\d+)\s*([A-Z]?)/g)].map((m) => Number(m[1]) * 100 + (m[2] ? m[2].charCodeAt(0) - 64 : 0));
  return levels.length ? [Math.min(...levels), Math.max(...levels)] : [Infinity, Infinity];
}
export const byRank = (a: { rank: string }, b: { rank: string }): number => {
  const [a1, a2] = rankLevels(a.rank ?? ''), [b1, b2] = rankLevels(b.rank ?? '');
  return a1 !== b1 ? (a1 < b1 ? -1 : 1) : a2 !== b2 ? (a2 < b2 ? -1 : 1) : 0;
};

/**
 * Thứ tự bảng 2027, mỗi nhóm một cụm liền nhau: từng kho theo thứ tự file Excel, Head Office cuối cùng.
 * Trong mỗi kho (và trong Head Office) gom theo Unit rồi Dept, mỗi Dept xếp rank cao xuống thấp. Dòng thêm mới theo đúng công thức này.
 */
export function clusterOrder<T extends SheetLine>(list: readonly T[]): T[] {
  const byDept = (rows: T[]) => [...groupBy(rows, (p) => p.dept).values()]
    .flatMap((unit) => [...groupBy(unit, (p) => p.sub_dept ?? '').values()].flatMap((dept) => [...dept].sort(byRank)));
  return [
    ...[...groupBy(list.filter((p) => !isHeadOffice(p)), (p) => p.site).values()].flatMap(byDept),
    ...byDept(list.filter(isHeadOffice)),
  ];
}

/** Head Office cuối cùng, gom các dòng cùng khối, cùng vùng đứng cạnh nhau (khối và vùng nào có trước trong Excel thì đứng trước). */
export function groupedSheetOrder<T extends { dept: string; region: string; site: string }>(list: readonly T[]): T[] {
  const out: T[] = [];
  for (const part of [list.filter((p) => !isHeadOffice(p)), list.filter(isHeadOffice)]) {
    for (const unit of groupBy(part, (p) => p.dept).values()) {
      for (const rows of groupBy(unit, (p) => p.region).values()) out.push(...rows);
    }
  }
  return out;
}

/** Khối của một dòng tính theo kho: FMCG, Retail, Coolchain hoặc Head Office. Kho không theo cách đặt tên này thì giữ khối đang ghi. */
export const siteGroup = (p: { dept: string; site: string }): string =>
  isHeadOffice(p) ? 'Head Office' : /^FMCG\b/i.test(p.site) ? 'Ambient FMCG' : /^Retail\b/i.test(p.site) ? 'Ambient Retail' : /^Cool ?chain\b/i.test(p.site) ? 'Coolchain' : p.dept;

/**
 * FFM Week, FFM Month của bảng 2027: xếp theo kho, FMCG rồi Retail, Coolchain, Head Office; trong khối là Bắc, Nam, Trung, kho theo thứ tự Excel.
 * Dòng của Security, IT, HR... ở một kho tính vào khối của kho đó.
 */
export const bySiteGroup = <T extends { dept: string; region: string; site: string }>(list: readonly T[]): T[] =>
  list.map((p) => ({ ...p, dept: siteGroup(p) })).sort(bySheetRank);

/** Ngày thứ Hai và Chủ nhật (dd/mm) của tuần ISO, như ô "From ... To ..." trên Sheet. */
export function isoWeekRange(year: number, week: number): { from: string; to: string } {
  const jan4 = Date.UTC(year, 0, 4); // 04/01 luôn thuộc tuần 1
  const monday = jan4 + ((week - 1) * 7 - ((new Date(jan4).getUTCDay() + 6) % 7)) * 86400000;
  const dm = (t: number) => {
    const d = new Date(t);
    return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  };
  return { from: dm(monday), to: dm(monday + 6 * 86400000) };
}

export const sameFilter = (m: { dept: string; region: string }, f: FfmFilter) =>
  (!f.dept?.length || f.dept.includes(m.dept)) && (!f.region?.length || f.region.some((r) => regionEn(m.region) === regionEn(r)));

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
  const kept = monthly.filter((m) => sameFilter(m, filter)).sort(bySheetRank);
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
  const kept = list.filter((m) => sameFilter(m, filter)).sort((a, b) => bySheetRank(a, b) || a.dc.localeCompare(b.dc, 'vi'));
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

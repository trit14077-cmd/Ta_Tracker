// Headcount cho tab Attrition lấy từ chính bảng FFM của năm, khỏi dán Rpv2(1):
//  - Cuối kỳ: Actual từng kho của bảng tháng (rpv2). Tháng chưa có số chốt thì lấy tuần cuối của tháng trên FFM Week.
//  - Đầu kỳ: cuối kỳ tháng trước. Tháng đầu tiên không có tháng trước thì tính ngược: cuối kỳ + nghỉ − OB.
//  - OB: đếm từ hồ sơ ứng viên. Nghỉ: đếm từ Data raw.
import type { LeaverCount } from './attrition.ts';
import { isMovedWeek, PREV_YEAR_WEEK, summaryPositions, weeklyDcAsPositions, withoutMovedWeek, MOVED_WEEK, type FfmMonthlyDc, type FfmPosition, type FfmWeeklyDc } from './ffm.ts';
import type { FfmChurnRow } from './ffmChurn.ts';
import { COUNT_KEYS, type ReportGroup } from './ffmReport.ts';
import { isoWeekRange, regionEn } from './ffmSummary.ts';
import { renameSite } from './siteNames.ts';

const REGION_VI: Record<string, string> = { North: 'Miền Bắc', South: 'Miền Nam', Central: 'Miền Trung' };
const OB_AT = 2 + COUNT_KEYS.indexOf('ob');
const keyOf = (site: string) => renameSite(site.trim().replace(/\s+/g, ' ')).toLowerCase();
const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Tháng của tuần, theo ngày thứ Hai. null: thứ Hai nằm ở năm khác. */
function monthOfWeek(year: number, week: number): number | null {
  if (isMovedWeek(year, week)) return null;
  const m = Number(isoWeekRange(year, week).from.slice(3));
  if (week === 1 && m === 12) return 1;
  return week >= 52 && m === 1 ? null : m;
}

export interface HeadcountSource {
  year: number;
  monthlyDc: readonly FfmMonthlyDc[];
  /** Vị trí của bảng FFM đã cộng trừ thuyên chuyển (liveFfm). */
  positions: FfmPosition[];
  weeklyDc: FfmWeeklyDc[];
  counts: readonly LeaverCount[] | null;
  /** Phễu theo kho (migration 0131); null thì OB để 0. */
  report: readonly ReportGroup[] | null;
  today?: Date;
}

export function headcountFromFfm({ year, monthlyDc, positions, weeklyDc, counts, report, today = new Date() }: HeadcountSource): FfmChurnRow[] {
  const last = year < today.getFullYear() ? 12 : year === today.getFullYear() ? today.getMonth() + 1 : 0;
  interface Site { dept: string; region: string; dc: string; size: number; end: Map<number, number> }
  const sites = new Map<string, Site>();
  const put = (x: { dept: string; region: string; dc: string }, month: number, actual: number, fixed: boolean) => {
    const k = keyOf(x.dc);
    const s = sites.get(k) ?? { dept: x.dept, region: REGION_VI[regionEn(x.region)] ?? x.region, dc: renameSite(x.dc), size: fixed ? Infinity : -1, end: new Map() };
    // Kho chỉ có ở bảng tuần: lấy Dept, vùng của dòng đông người nhất.
    if (!fixed && actual > s.size) Object.assign(s, { dept: x.dept, region: REGION_VI[regionEn(x.region)] ?? x.region, size: actual });
    s.end.set(month, (s.end.get(month) ?? 0) + actual);
    sites.set(k, s);
  };

  const closed = new Set(monthlyDc.filter((r) => n(r.actual) > 0 && r.month <= last).map((r) => r.month));
  for (const r of monthlyDc) if (closed.has(r.month)) put(r, r.month, n(r.actual), true);

  const list = summaryPositions(year === MOVED_WEEK.year ? withoutMovedWeek(positions) : positions, weeklyDcAsPositions(weeklyDc));
  const endOf = (p: FfmPosition, w: string) => n(p.weeks[w]?.actual_end ?? p.weeks[w]?.actual_begin);
  const lastWeek = new Map<number, string>();
  for (const w of [...new Set(list.flatMap((p) => Object.keys(p.weeks)))].filter((x) => x !== PREV_YEAR_WEEK).sort((a, b) => Number(a) - Number(b))) {
    const m = monthOfWeek(year, Number(w));
    if (m === null || m > last || closed.has(m)) continue;
    const [day, month] = isoWeekRange(year, Number(w)).from.split('/').map(Number);
    if (new Date(Number(w) === 1 && month === 12 ? year - 1 : year, month - 1, day) > today) continue;
    if (list.some((p) => endOf(p, w) > 0)) lastWeek.set(m, w);
  }
  for (const [m, w] of lastWeek) for (const p of list) if (p.site) put({ dept: p.dept, region: p.region, dc: p.site }, m, endOf(p, w), false);

  const months = [...closed, ...lastWeek.keys()].sort((a, b) => a - b);
  const sum = new Map<string, number>();
  const add = (kind: string, site: string, month: number, v: number) => sum.set(`${kind}|${month}|${keyOf(site)}`, (sum.get(`${kind}|${month}|${keyOf(site)}`) ?? 0) + v);
  for (const c of counts ?? []) add('off', c.site, c.month, c.leavers);
  for (const g of report ?? []) for (const c of g.c) if (c[0] === 'm') add('ob', g.site, c[1], n(c[OB_AT]));

  return [...sites].flatMap(([k, s], ord) => months.map((month, i): FfmChurnRow => {
    const end = s.end.get(month) ?? 0, ob = sum.get(`ob|${month}|${k}`) ?? 0, churn = sum.get(`off|${month}|${k}`) ?? 0;
    const begin = months[i - 1] === month - 1 ? s.end.get(month - 1) ?? 0 : Math.max(0, end + churn - (report ? ob : 0));
    return { month, dept: s.dept, region: s.region, dc: s.dc, ord: ord + 1, actual_begin: begin, actual_end: end, ob, churn };
  }));
}

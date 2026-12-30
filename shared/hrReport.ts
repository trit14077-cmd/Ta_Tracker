// Báo cáo HR (migration 0101), port từ Dashboard Apps Script (BaoCaoHR.gs, TOR.gs). Hàm thuần, không phụ thuộc React/Supabase.
//
// %TOR (công thức TOR_TSC): %TOR tháng = số nghỉ ÷ trung bình (nhân sự đầu kỳ, cuối kỳ). Số lấy từ ffm_churn (tab Rpv2(1)).
// Cả năm / quý có 2 kiểu như dashboard cũ: "cộng dồn" (số nghỉ cả kỳ ÷ TB đầu kỳ & cuối kỳ, = churnOf) và
// "trung bình tháng" (trung bình %TOR các tháng có số).
// Tách loại (tự nguyện / công ty cho nghỉ, khối) dùng số đã đếm từ tab Attrition: app chỉ giữ số đếm, không giữ tên.
import { churnOf, type FfmChurnRow } from './ffmChurn.ts';
import { torData, type LeaverCount } from './attrition.ts';
import { isoWeek } from './ffm.ts';
import { renameSite } from './siteNames.ts';

/* ───────────────────────── %TOR ───────────────────────── */

export type TorMode = 'cum' | 'avg';
export const TOR_MODE_LABELS: Record<TorMode, string> = { cum: 'Cộng dồn', avg: 'Trung bình tháng' };

export interface TorMonth { month: number; begin: number; end: number; ob: number; churn: number; pct: number | null }

/** %TOR từng tháng của một nhóm dòng (toàn bộ, một khối, một miền…). */
export function torMonths(rows: FfmChurnRow[], months: number[]): TorMonth[] {
  return months.map((m) => ({ month: m, ...churnOf(rows, [m]) }));
}

/** %TOR của một kỳ nhiều tháng theo kiểu đã chọn. */
export function torPeriod(rows: FfmChurnRow[], months: number[], mode: TorMode): number | null {
  if (!months.length) return null;
  if (mode === 'cum') return churnOf(rows, months).pct;
  const ps = torMonths(rows, months).map((m) => m.pct).filter((p): p is number => p !== null);
  return ps.length ? ps.reduce((s, p) => s + p, 0) / ps.length : null;
}

/**
 * %TOR tháng đang chạy (MTD) như dashboard cũ: số nghỉ từ đầu tháng ÷ nhân sự cuối tháng trước
 * (tháng đang chạy chưa có số cuối kỳ nên đầu kỳ = cuối kỳ = cuối tháng trước).
 */
export function torMtd(churnSoFar: number, prevEnd: number): number | null {
  return prevEnd > 0 ? churnSoFar / prevEnd : null;
}

/* ───────────────── Tab Attrition → số đếm ───────────────── */

export interface HrAttritionCount { month: number; site: string; invol: boolean; blue: boolean; n: number }

const norm = (s: string) => (s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const low = (s: string) => norm(s).toLowerCase();
/** Tên kho để so khớp: tên cũ (DC, TTPP, Cool Chain) coi như tên mới. */
const siteKey = (s: string) => low(renameSite(norm(s)));

/** Công ty cho nghỉ (không tự nguyện): giống TOR_isInvol_ của dashboard cũ. */
export function isInvoluntary(kind: string, reason: string): boolean {
  const k = low(kind), r = low(reason);
  return /công ty cho nghỉ|bắt buộc thôi việc/.test(k) || /vi phạm quy định|sa thải|không đạt hđ|xử lý kỷ luật/.test(r);
}

/**
 * Khối lao động trực tiếp: theo Rank phổ biến nhất của chức danh trong FFM (chữ số đầu = 6);
 * chức danh không có trong FFM thì đoán theo tên ("Nhân viên…", "Công nhân…", "Tổ phó…", trừ "kế hoạch").
 */
export function isBlueCollar(title: string, rankOf: Map<string, string>): boolean {
  const t = low(title);
  const r = rankOf.get(t);
  if (r) return r === '6';
  return /^(nhân viên|công nhân|tổ phó)/.test(t) && !t.includes('kế hoạch');
}

/** Rank phổ biến nhất (chữ số đầu) của từng chức danh, từ danh sách vị trí FFM. */
export function rankMap(positions: { position: string; rank: string }[]): Map<string, string> {
  const by = new Map<string, Map<string, number>>();
  for (const p of positions) {
    const d = norm(p.rank).charAt(0);
    if (!p.position || !/\d/.test(d)) continue;
    const k = low(p.position);
    const m = by.get(k) ?? new Map<string, number>();
    m.set(d, (m.get(d) ?? 0) + 1);
    by.set(k, m);
  }
  const out = new Map<string, string>();
  for (const [k, m] of by) out.set(k, [...m].sort((a, b) => b[1] - a[1])[0][0]);
  return out;
}

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * Tháng của một ô: "Jan'26", "Jan-26", "Jan 2026", "01/2026", "2026-01", "2026-01-15", "15/01/2026" (ngày/tháng/năm như Sheets VN).
 * Trả { y, m } hoặc null.
 */
export function parseMonthCell(raw: string): { y: number; m: number } | null {
  const s = norm(raw);
  if (!s) return null;
  let x = /^([A-Za-z]{3})[a-z]*[\s'’-]*(\d{2}|\d{4})$/.exec(s);
  if (x) {
    const m = MON.indexOf(x[1].toLowerCase()) + 1;
    if (!m) return null;
    return { y: x[2].length === 2 ? 2000 + Number(x[2]) : Number(x[2]), m };
  }
  x = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/.exec(s);
  if (x) return valid(Number(x[1]), Number(x[2]));
  x = /^(\d{1,2})[/.-](\d{4})$/.exec(s);
  if (x) return valid(Number(x[2]), Number(x[1]));
  x = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
  if (x) return valid(x[3].length === 2 ? 2000 + Number(x[3]) : Number(x[3]), Number(x[2]));
  return null;
}
const valid = (y: number, m: number) => (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 ? { y, m } : null);

export interface AttritionParse {
  year: number;
  counts: HrAttritionCount[];
  total: number;
  skipped: { noTitle: number; intern: number; noMonth: number; otherYear: number };
}

/**
 * Đọc tab Attrition đã dán (dòng tiêu đề có "Chức danh"). Cột cần: Chức danh; Month hoặc Ngày nghỉ việc.
 * Cột dùng thêm nếu có: Nhóm (kho), Phân loại nghỉ việc, Lý do nghỉ việc. Bỏ dòng không có chức danh và thực tập sinh
 * (như TOR.gs). Năm = năm có nhiều người nghỉ nhất; dòng năm khác bỏ qua.
 */
export function parseAttrition(rows: string[][], rankOf: Map<string, string>): AttritionParse {
  const hi = rows.findIndex((r) => r.some((c) => low(c) === 'chức danh'));
  const skipped = { noTitle: 0, intern: 0, noMonth: 0, otherYear: 0 };
  if (hi < 0) return { year: 0, counts: [], total: 0, skipped };
  const h = rows[hi].map(low);
  const col = (...names: string[]) => h.findIndex((c) => names.includes(c));
  const c = {
    title: col('chức danh'), month: col('month', 'tháng'), date: col('ngày nghỉ việc'),
    site: col('nhóm', 'kho', 'dc', 'site'), kind: col('phân loại nghỉ việc'), reason: col('lý do nghỉ việc'),
  };
  if (c.month < 0 && c.date < 0) return { year: 0, counts: [], total: 0, skipped };
  const cell = (r: string[], i: number) => (i < 0 ? '' : norm(r[i] ?? ''));
  const items: { y: number; m: number; site: string; invol: boolean; blue: boolean }[] = [];
  for (const r of rows.slice(hi + 1)) {
    if (!r.some((v) => norm(v))) continue;
    const title = cell(r, c.title);
    if (!title) { skipped.noTitle += 1; continue; }
    if (/thực tập/i.test(title)) { skipped.intern += 1; continue; }
    const ym = parseMonthCell(cell(r, c.month)) ?? parseMonthCell(cell(r, c.date));
    if (!ym) { skipped.noMonth += 1; continue; }
    items.push({ ...ym, site: cell(r, c.site), invol: isInvoluntary(cell(r, c.kind), cell(r, c.reason)), blue: isBlueCollar(title, rankOf) });
  }
  const byYear = new Map<number, number>();
  for (const it of items) byYear.set(it.y, (byYear.get(it.y) ?? 0) + 1);
  const year = [...byYear].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0;
  const agg = new Map<string, HrAttritionCount>();
  let total = 0;
  for (const it of items) {
    if (it.y !== year) { skipped.otherYear += 1; continue; }
    const k = `${it.m}|${it.site}|${it.invol}|${it.blue}`;
    const o = agg.get(k) ?? { month: it.m, site: it.site, invol: it.invol, blue: it.blue, n: 0 };
    o.n += 1;
    total += 1;
    agg.set(k, o);
  }
  return { year, counts: [...agg.values()].sort((a, b) => a.month - b.month || a.site.localeCompare(b.site)), total, skipped };
}

/** Các cột của Data raw (0130) đủ để đếm, không gồm tên và mã nhân viên. */
export interface LeaverRow { site: string; job_title: string; leave_date: string; leave_type: string; leave_reason: string }

/** Đếm Data raw theo kho × tháng × loại, cùng luật với attrition_month_counts: bỏ thực tập và dòng thiếu chức danh. */
export function countLeavers(rows: readonly LeaverRow[], year: number, rankOf: Map<string, string>): HrAttritionCount[] {
  const agg = new Map<string, HrAttritionCount>();
  for (const r of rows) {
    const title = norm(r.job_title);
    if (!title || low(title).includes('thực tập') || Number(r.leave_date.slice(0, 4)) !== year) continue;
    const c = { month: Number(r.leave_date.slice(5, 7)), site: renameSite(norm(r.site)), invol: isInvoluntary(r.leave_type, r.leave_reason), blue: isBlueCollar(title, rankOf) };
    const k = `${c.month}|${siteKey(c.site)}|${c.invol}|${c.blue}`;
    const o = agg.get(k);
    if (o) o.n += 1; else agg.set(k, { ...c, n: 1 });
  }
  return [...agg.values()];
}

/** Có Data raw thì số nghỉ lấy từ đó thay cột Churn, để %TOR khớp Chart của tab Attrition (torData). */
export function churnWithRaw(rows: FfmChurnRow[], counts: readonly LeaverCount[] | null, year: number, today: string): FfmChurnRow[] {
  const t = torData(rows, counts, year, new Date(`${today}T00:00:00`));
  if (!t.hasRaw) return rows;
  return t.sites.flatMap((s, ord) => s.m.map(([begin, end, ob, leavers], i): FfmChurnRow => (
    { month: t.months[i], dept: s.dept, region: s.region, dc: s.name, ord, actual_begin: begin, actual_end: end, ob, churn: leavers })));
}

export interface AttritionSplit { total: number; vol: number; invol: number; blue: number; white: number }

/** Cộng số đếm của các tháng đã chọn (và các kho đã chọn, nếu có). */
export function splitOf(counts: HrAttritionCount[], months: number[], sites?: Set<string>): AttritionSplit {
  const out: AttritionSplit = { total: 0, vol: 0, invol: 0, blue: 0, white: 0 };
  const ms = new Set(months);
  for (const c of counts) {
    if (!ms.has(c.month) || (sites && !sites.has(siteKey(c.site)))) continue;
    out.total += c.n;
    if (c.invol) out.invol += c.n; else out.vol += c.n;
    if (c.blue) out.blue += c.n; else out.white += c.n;
  }
  return out;
}

/** Tập tên kho (chữ thường) của một khối theo ffm_churn, để lọc số đếm theo khối. */
export function sitesOfDept(churn: FfmChurnRow[], dept?: string): Set<string> {
  return new Set(churn.filter((r) => dept === undefined || r.dept === dept).map((r) => siteKey(r.dc)));
}

/** Kho có trong tab Attrition nhưng không khớp DC nào của Rpv2(1): cần sửa tên cho khớp. */
export function unmappedSites(counts: HrAttritionCount[], churn: FfmChurnRow[]): [string, number][] {
  const known = sitesOfDept(churn);
  const m = new Map<string, number>();
  for (const c of counts) if (!known.has(siteKey(c.site))) m.set(c.site || '(trống)', (m.get(c.site || '(trống)') ?? 0) + c.n);
  return [...m].sort((a, b) => b[1] - a[1]);
}

/* ───────────────────────── Tab Cost ───────────────────────── */

export interface HrCost { month: number; cost: number; ob: number; budget: number | null }

const num = (s: string): number => {
  const t = norm(s).replace(/[₫đ\s]/gi, '').replace(/,/g, '');
  if (t === '' || t === '-') return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Đọc tab Cost như BaoCaoHR.gs: dòng tiêu đề có "Month", "OB", "Channel Cost"; cộng Channel Cost và OB theo tháng.
 * Ngân sách: cột "Proposed Cost", tháng ở cột ngay trước cột "FC Hiring needs" (mỗi tháng lấy dòng đầu tiên).
 * Năm = năm có nhiều dòng nhất.
 */
export function parseCost(rows: string[][]): { year: number; rows: HrCost[]; error?: string } {
  const hi = rows.findIndex((r) => r.some((c) => low(c) === 'channel cost'));
  if (hi < 0) return { year: 0, rows: [], error: 'Không thấy dòng tiêu đề có cột "Channel Cost".' };
  const h = rows[hi].map(low);
  const ci = { m: h.indexOf('month'), ob: h.indexOf('ob'), cost: h.indexOf('channel cost'), fc: h.indexOf('fc hiring needs'), pc: h.indexOf('proposed cost') };
  if (ci.m < 0 || ci.ob < 0) return { year: 0, rows: [], error: 'Tab Cost thiếu cột Month / OB / Channel Cost.' };
  const cost = new Map<string, { cost: number; ob: number }>();
  const plan = new Map<string, number>();
  for (const r of rows.slice(hi + 1)) {
    const ym = parseMonthCell(r[ci.m] ?? '');
    if (ym) {
      const k = `${ym.y}|${ym.m}`;
      const o = cost.get(k) ?? { cost: 0, ob: 0 };
      o.cost += num(r[ci.cost] ?? '');
      o.ob += num(r[ci.ob] ?? '');
      cost.set(k, o);
    }
    if (ci.fc > 0 && ci.pc >= 0) {
      const p = parseMonthCell(r[ci.fc - 1] ?? '');
      if (p && !plan.has(`${p.y}|${p.m}`)) plan.set(`${p.y}|${p.m}`, num(r[ci.pc] ?? ''));
    }
  }
  const byYear = new Map<number, number>();
  for (const k of cost.keys()) { const y = Number(k.split('|')[0]); byYear.set(y, (byYear.get(y) ?? 0) + 1); }
  const year = [...byYear].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0;
  if (!year) return { year: 0, rows: [], error: 'Không đọc được tháng nào ở cột Month.' };
  const out: HrCost[] = [];
  for (let m = 1; m <= 12; m += 1) {
    const c = cost.get(`${year}|${m}`);
    const b = plan.get(`${year}|${m}`);
    if (c || b !== undefined) out.push({ month: m, cost: c?.cost ?? 0, ob: c?.ob ?? 0, budget: b ?? null });
  }
  return { year, rows: out };
}

/** Chi phí cộng dồn các tháng đã chọn; cph = chi phí ÷ số OB của chi phí đó. */
export function costOf(rows: HrCost[], months: number[]): { cost: number; ob: number; budget: number; cph: number | null } {
  const ms = new Set(months);
  let cost = 0, ob = 0, budget = 0;
  for (const r of rows) {
    if (!ms.has(r.month)) continue;
    cost += r.cost;
    ob += r.ob;
    budget += r.budget ?? 0;
  }
  return { cost, ob, budget, cph: ob > 0 ? cost / ob : null };
}

/* ───────────────────────── Ghi chú ───────────────────────── */

export interface HrNote { key: string; root_cause: string; action_plan: string; support: string }
export const noteKey = (year: number, week: number, unit: string) => `${year}-W${week}|${unit}`;

/* ───────────────────────── Kỳ báo cáo ───────────────────────── */

/**
 * Như dashboard cũ: báo cáo năm Y tới tháng đã trọn gần nhất (nM); tháng đang chạy (cur) tính riêng (MTD).
 * Tháng 1 thì xem năm trước cả 12 tháng. today: YYYY-MM-DD.
 */
export function reportPeriod(today: string): { year: number; months: number[]; cur: number | null } {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  if (m === 1) return { year: y - 1, months: Array.from({ length: 12 }, (_, i) => i + 1), cur: null };
  return { year: y, months: Array.from({ length: m - 1 }, (_, i) => i + 1), cur: m };
}

/** Tuần cuối được xem của năm báo cáo. Năm đã qua, hoặc cuối tháng 12 đã sang tuần 1 năm sau: xem hết năm. */
export function weekLimit(today: string, year: number): number {
  const w = isoWeek(new Date(`${today}T00:00:00`));
  return Number(today.slice(0, 4)) > year || (w === 1 && today.slice(5, 7) === '12') ? 53 : w;
}

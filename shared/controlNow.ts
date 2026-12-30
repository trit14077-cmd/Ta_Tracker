// Hai hàng "Tháng này" và "Tuần này" ở đầu màn Điều hành. Hàm thuần.
// Công thức không viết lại: phễu và tỷ lệ từ dashboardCalc.ts, FFM từ controlCenter.ts, target tuần từ taSplit.ts, lý do rớt theo 0063.
import { dayToIso, isoToDay, monthBounds, monthOf, prevRange } from './dashboardCalc.ts';
import { ffmBlock, type DrillRow, type FfmBlock, type FfmScope } from './controlCenter.ts';
import { isMovedWeek, MOVED_WEEK, PREV_YEAR_WEEK, type FfmPosition } from './ffm.ts';
import { isHeadOffice, regionEn } from './ffmSummary.ts';
import { isoWeekKey } from './opsRules.ts';
import { MISSING_REASON, NO_CONTACT_REASON, type ReasonRound } from './reasonRules.ts';
import { needsOfWeek, STAGES, type SplitRow } from './taSplit.ts';
import { groupName } from './taTargetReport.ts';
import { isInternPic, weekNumberOf } from './targetSplit.ts';

/* ---------- kỳ ---------- */
export interface WeekRef { year: number; week: number }
export type Span = [string, string];
const shift = (iso: string, n: number) => dayToIso(isoToDay(iso) + n);
export const weekRef = (iso: string): WeekRef => weekNumberOf(isoWeekKey(iso))!;
export const mondayIso = (iso: string) => shift(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7));

/** Tuần thuộc tháng có ngày thứ Năm của nó, nên mỗi tuần chỉ nằm trong một tháng. Bỏ tuần chưa tới. */
export function weeksOfMonth(ym: string, today: string): WeekRef[] {
  const [a, b] = monthBounds(ym);
  const out: WeekRef[] = [];
  for (let mon = mondayIso(a); mon <= b; mon = shift(mon, 7)) {
    const thu = shift(mon, 3);
    if (thu >= a && thu <= b && mon <= today) out.push(weekRef(mon));
  }
  return out;
}

export interface NowSpans { month: Span; prevMonth: Span; week: Span; prevWeek: Span; er30: Span; er60: Span }
/**
 * er30, er60: người nhận việc có mốc đủ 30 (60) ngày rơi vào tháng này, tính tới hôm nay. Người vừa nhận việc trong tháng thì chưa đủ ngày
 * nên lấy theo tháng nhận việc sẽ gần như luôn trống.
 */
export function nowSpans(today: string): NowSpans {
  const month = monthBounds(monthOf(today)), mon = mondayIso(today);
  const cohort = (n: number): Span => [shift(month[0], -n), shift(today, -n)];
  return { month, prevMonth: prevRange(...month), week: [mon, shift(mon, 6)], prevWeek: [shift(mon, -7), shift(mon, -1)], er30: cohort(30), er60: cohort(60) };
}

/* ---------- FFM đầu kỳ, cuối kỳ ---------- */
/** Bảng FFM theo năm. */
export type FfmTables = ReadonlyMap<number, FfmPosition[]>;
/** Bảng và khóa tuần chứa số của một tuần. Tuần 53/2026 nằm ở bảng 2027; bảng đó chưa có số thì dùng bảng 2026. */
export function tableOf(tables: FfmTables, w: WeekRef): { list: FfmPosition[]; key: string } | null {
  const has = (list: FfmPosition[] | undefined, key: string) => list?.some((p) => Number(p.weeks[key]?.actual_end) > 0);
  if (isMovedWeek(w.year, w.week)) {
    const list = tables.get(MOVED_WEEK.toYear);
    if (list && has(list, PREV_YEAR_WEEK)) return { list, key: PREV_YEAR_WEEK };
  }
  const list = tables.get(w.year), key = String(w.week);
  return list && has(list, key) ? { list, key } : null;
}
/** Các năm phải tải để có số của những tuần này. */
export const yearsOf = (weeks: readonly WeekRef[]): number[] =>
  [...new Set(weeks.flatMap((w) => (isMovedWeek(w.year, w.week) ? [w.year, MOVED_WEEK.toYear] : [w.year])))];

export interface HcPoint { ref: WeekRef; begin: number; block: FfmBlock }
export function hcPoint(tables: FfmTables, ref: WeekRef, scope: FfmScope): HcPoint | null {
  const t = tableOf(tables, ref);
  const block = t && ffmBlock(t.list, scope, t.key);
  if (!t || !block || !block.sites.length) return null;
  // Cùng những kho mà %FFM đang tính (kho có Request), để đầu kỳ và cuối kỳ so được với nhau.
  const sites = new Set(block.sites.map((s) => s.site));
  const begin = t.list.reduce((s, p) => {
    const v = p.weeks[t.key]?.actual_begin;
    const ok = sites.has(p.site) && (!scope.dept || p.dept === scope.dept) && (!scope.pic || p.pic === scope.pic) && (!scope.regions || scope.regions.includes(p.region));
    return s + (ok && typeof v === 'number' ? v : 0);
  }, 0);
  return { ref, begin, block };
}
export interface HcPeriod { ref: WeekRef; ratio: number | null; request: [number, number]; current: [number, number]; block: FfmBlock }
/** Đầu kỳ: Request của tuần liền trước kỳ và Actual Begin của tuần đầu. Cuối kỳ: Request và Actual End của tuần mới nhất có số. */
export function hcPeriod(tables: FfmTables, weeks: readonly WeekRef[], before: WeekRef, scope: FfmScope): HcPeriod | null {
  const pts = weeks.map((w) => hcPoint(tables, w, scope)).filter((p): p is HcPoint => p !== null);
  if (!pts.length) return null;
  const first = pts[0], last = pts[pts.length - 1];
  const open = hcPoint(tables, before, scope)?.block.request ?? first.block.request;
  return { ref: last.ref, ratio: last.block.ratio, request: [open, last.block.request], current: [first.begin, last.block.actual], block: last.block };
}

/* ---------- nguyên nhân rớt ---------- */
export type EventRow = DrillRow & { region: string; dept: string; r1_sub_status: string; r2_sub_status: string; ob_sub_status: string };
export interface Loss { round: ReasonRound; reason: string; date: string; row: EventRow }
export const LOSS_STATUS: Record<ReasonRound, string[]> = {
  r1: ['Failed', NO_CONTACT_REASON], r2: ['Failed', 'Canceled', NO_CONTACT_REASON], ob: ['Canceled', 'Noshow', NO_CONTACT_REASON],
};
/** Như rr_loss_reason (0063): lý do trống thì lấy theo trạng thái. */
const reasonOf = (status: string, sub: string) => sub || (status === NO_CONTACT_REASON ? NO_CONTACT_REASON : status === 'Noshow' ? 'Không đến' : MISSING_REASON);
export const ROUNDS: ReasonRound[] = ['r1', 'r2', 'ob'];

/** Cùng cách đếm với report_loss_reasons: mỗi vòng tính theo ngày của chính vòng đó. */
export function lossesIn(rows: readonly EventRow[], [from, to]: Span): Loss[] {
  const out: Loss[] = [];
  for (const row of rows) {
    for (const round of ROUNDS) {
      const date = row[`${round}_date`], status = row[`${round}_status`];
      if (date && date >= from && date <= to && LOSS_STATUS[round].includes(status)) out.push({ round, reason: reasonOf(status, row[`${round}_sub_status`]), date, row });
    }
  }
  return out;
}
export interface DropRound { round: ReasonRound; n: number; reasons: [string, number][] }
/** Lý do nhiều nhất lên đầu, "(Chưa ghi lý do)" luôn xuống cuối. */
export function dropRounds(losses: readonly Loss[]): DropRound[] {
  return ROUNDS.map((round) => {
    const m = new Map<string, number>();
    for (const l of losses) if (l.round === round) m.set(l.reason, (m.get(l.reason) ?? 0) + 1);
    const reasons = [...m].sort((a, b) => Number(a[0] === MISSING_REASON) - Number(b[0] === MISSING_REASON) || b[1] - a[1] || a[0].localeCompare(b[0], 'vi'));
    return { round, n: reasons.reduce((s, r) => s + r[1], 0), reasons };
  });
}
/** Vòng rớt nhiều nhất và lý do đứng đầu của vòng đó. */
export function mainDrop(rounds: readonly DropRound[]): { round: ReasonRound; n: number; reason: string; count: number } | null {
  const top = [...rounds].sort((a, b) => b.n - a.n)[0];
  return top?.n ? { round: top.round, n: top.n, reason: top.reasons[0][0], count: top.reasons[0][1] } : null;
}

/* ---------- job đang tuyển ---------- */
const norm = (s: string | null | undefined) => (s || '').normalize('NFC').trim();
const jobKey = (site: string, position: string) => `${norm(site)}|${norm(position)}`;
export interface Job { key: string; site: string; position: string; status: string; pics: string[]; target: number; plan: number[]; actual: number[]; drops: DropRound[]; losses: Loss[] }
/** Mỗi kho · vị trí Critical / Urgent trên FFM là một job. Job chậm nhất lên đầu. */
export function activeJobs(rows: readonly (SplitRow & { actual: number[] })[], funnel: readonly number[], losses: readonly Loss[]): Job[] {
  const lost = new Map<string, Loss[]>();
  for (const l of losses) { const k = jobKey(l.row.site, l.row.position); lost.set(k, [...(lost.get(k) ?? []), l]); }
  const by = new Map<string, (SplitRow & { actual: number[] })[]>();
  for (const r of rows) { const k = jobKey(r.site, r.position); by.set(k, [...(by.get(k) ?? []), r]); }
  return [...by].map(([key, list]) => {
    const target = list.reduce((s, r) => s + r.target, 0), mine = lost.get(key) ?? [];
    return {
      key, site: list[0].site, position: list[0].position, status: list[0].status, target,
      pics: [...new Set(list.filter((r) => r.target > 0 || r.actual.some((n) => n > 0)).map((r) => r.pic).filter(Boolean))],
      plan: STAGES.map((_, i) => target * (funnel[i] ?? 0)),
      actual: STAGES.map((_, i) => list.reduce((s, r) => s + (r.actual[i] ?? 0), 0)),
      drops: dropRounds(mine), losses: mine,
    };
  }).filter((j) => j.target > 0 || j.actual.some((n) => n > 0))
    .sort((a, b) => (b.target - b.actual[5]) - (a.target - a.actual[5]) || b.target - a.target || a.key.localeCompare(b.key, 'vi'));
}

/* ---------- % thực đạt ---------- */
export const TEAM_GROUPS = ['Miền Bắc', 'Miền Trung', 'Miền Nam', 'HOBO'] as const;
export type TeamGroup = (typeof TEAM_GROUPS)[number];
const REGION_VI: Record<string, TeamGroup> = { North: 'Miền Bắc', Central: 'Miền Trung', South: 'Miền Nam' };
/** Head Office tách khỏi miền; hồ sơ không ghi miền thì null. */
export const groupOf = (r: { site: string; region: string; dept?: string }): TeamGroup | null =>
  isHeadOffice({ site: norm(r.site), dept: r.dept ?? '' }) ? 'HOBO' : REGION_VI[regionEn(norm(r.region))] ?? null;

export interface Fulfil { ob: number; target: number | null }
export const pctOf = (f: Fulfil): number | null => (f.target ? f.ob / f.target : null);
export interface FulfilRow { name: string; kind: 'team' | 'group' | 'pic'; week: Fulfil; month: Fulfil }
export interface MonthTargets { team: number | null; byPic: ReadonlyMap<string, number> }

/** Mức OB mỗi tuần của một TA, một Intern (user chốt 30/12/2026). Hai người chung target (groupName) cùng gánh một mức. */
export const WEEK_OB = { ta: 5, intern: 2 } as const;
/** Target tuần theo người, khóa là tên nhóm (groupName). */
export const personTargets = (pics: readonly string[]): Map<string, number> => new Map(pics.filter(Boolean).map((p) => [groupName(p), isInternPic(p) ? WEEK_OB.intern : WEEK_OB.ta]));
/** Số tuần của cả tháng, gồm tuần chưa tới. */
export const weekCount = (ym: string): number => weeksOfMonth(ym, monthBounds(ym)[1]).length;

/**
 * Target tháng: số đặt riêng ở tab Chỉ tiêu trước, chưa đặt thì lấy mức tuần (base) nhân số tuần của tháng.
 * Cả team: dòng chung trước, không có thì cộng theo người. Người chung target gộp một dòng.
 */
export function monthTargets(list: readonly { pic: string; position: string; dept: string; value: number }[], dept = '', pic = '', base: ReadonlyMap<string, number> = new Map(), weeks = 0): MonthTargets {
  const rows = list.filter((x) => !x.position && x.dept === dept), only = pic && groupName(pic);
  const byPic = new Map([...base].filter(([k]) => !only || k === only).map(([k, n]) => [k, n * weeks]));
  const typed = new Map<string, number>();
  for (const x of rows) { const k = groupName(x.pic); if (x.pic && (!only || k === only)) typed.set(k, (typed.get(k) ?? 0) + x.value); }
  for (const [k, v] of typed) byPic.set(k, v);
  const common = pic ? undefined : rows.find((x) => !x.pic)?.value;
  const sum = [...byPic.values()].reduce((s, n) => s + n, 0);
  return { team: common || sum || null, byPic };
}

/**
 * Target tháng theo khu vực: Needs của tuần đầu cộng phần Needs phát sinh thêm ở các tuần sau, tính theo từng kho · vị trí.
 * Needs là số còn thiếu nên người chưa tuyển được sẽ nằm lại ở tuần sau: cộng thẳng các tuần sẽ đếm trùng.
 * Needs tuần 53/2026 lấy ở bảng 2026, giống phần chia target. Tuần chưa nhập Needs thì bỏ qua, phần còn thiếu chuyển sang tuần kế.
 */
export function regionTargets(tables: FfmTables, weeks: readonly WeekRef[], filters: { site?: string; dept?: string } = {}): Map<TeamGroup, number> {
  const open = new Map<string, number>(), out = new Map<TeamGroup, number>();
  for (const w of weeks) {
    const key = String(w.week), all = tables.get(w.year) ?? [];
    const list = all.filter((p) => (!filters.site || norm(p.site) === norm(filters.site)) && (!filters.dept || p.dept === filters.dept));
    if (all.some((p) => Number(p.weeks[key]?.needs) > 0)) {
      for (const n of needsOfWeek(list, w.week)) {
        const k = jobKey(n.site, n.position), g = groupOf(n), added = Math.max(0, n.needs - (open.get(k) ?? 0));
        open.set(k, n.needs);
        if (g && added) out.set(g, (out.get(g) ?? 0) + added);
      }
    }
    for (const p of list) {
      const k = jobKey(p.site, p.position), left = open.get(k);
      if (left) open.set(k, Math.max(0, left - (Number(p.weeks[key]?.ob) || 0)));
    }
  }
  return out;
}

/** OB của người chung target mà người xem không mở được hồ sơ: chỉ có số đếm. */
export interface ExtraOb { pic: string; site: string; region: string; week: number; month: number }
/** obs: hồ sơ Joined có ngày OB trong tuần hoặc trong tháng. areas: target tháng theo khu vực (regionTargets); không có thì để trống. base: mức tuần theo người (personTargets); không có thì lấy phần chia theo kho. */
export function fulfilRows(obs: readonly EventRow[], split: readonly SplitRow[], month: MonthTargets, spans: Pick<NowSpans, 'week' | 'month'>, { areas, extra = [], base }: { areas?: ReadonlyMap<TeamGroup, number>; extra?: readonly ExtraOb[]; base?: ReadonlyMap<string, number> } = {}): FulfilRow[] {
  const nameOf = (p: string | null) => groupName(p ?? '');
  const more = (hit: (r: ExtraOb) => boolean, k: 'week' | 'month') => extra.filter(hit).reduce((s, r) => s + r[k], 0);
  const joined = obs.filter((r) => r.ob_status === 'Joined' && r.ob_date);
  const within = (r: EventRow, [a, b]: Span) => r.ob_date! >= a && r.ob_date! <= b;
  const line = (name: string, kind: FulfilRow['kind'], hit: (r: EventRow | ExtraOb) => boolean, mine: (r: SplitRow) => boolean, monthTarget: number | null, weekTarget?: number): FulfilRow => ({
    name, kind,
    week: { ob: joined.filter((r) => hit(r) && within(r, spans.week)).length + more(hit, 'week'), target: (weekTarget ?? split.filter(mine).reduce((s, r) => s + r.target, 0)) || null },
    month: { ob: joined.filter((r) => hit(r) && within(r, spans.month)).length + more(hit, 'month'), target: monthTarget },
  });
  const some = (r: FulfilRow) => r.week.ob > 0 || r.month.ob > 0 || Boolean(r.week.target) || Boolean(r.month.target);
  const pics = [...new Set([...split.map((r) => nameOf(r.pic)), ...joined.map((r) => nameOf(r.pic)), ...month.byPic.keys(), ...(base?.keys() ?? [])].filter(Boolean))];
  return [
    line('Cả team', 'team', () => true, () => true, month.team, base && [...base.values()].reduce((s, n) => s + n, 0)),
    ...TEAM_GROUPS.map((g) => line(g, 'group', (r) => groupOf(r) === g, (r) => groupOf(r) === g, areas?.get(g) ?? null)).filter(some),
    ...pics.map((p) => line(p, 'pic', (r) => nameOf(r.pic) === p, (r) => nameOf(r.pic) === p, month.byPic.get(p) ?? null, base && (base.get(p) ?? 0))).filter(some)
      .sort((a, b) => Number(/^intern/i.test(a.name)) - Number(/^intern/i.test(b.name)) || a.name.localeCompare(b.name, 'vi', { numeric: true })),
  ];
}

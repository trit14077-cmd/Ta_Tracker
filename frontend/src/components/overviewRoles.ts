// Tổng quan theo vai trò (0103): gom số theo người, theo miền, theo kho. Hàm thuần, test ở tests/frontend/overviewRoles.test.ts.
import { STAGES, isHiring, type SplitNeed, type SplitRow } from '../../../shared/taSplit.ts';
import { actionStatus } from '../../../shared/taTargetReport.ts';
import { defaultWeek, type FfmPosition } from '../../../shared/ffm.ts';
import { buildFfmSites } from './overviewCalc.ts';

export type OverviewKind = 'admin' | 'manager' | 'staff';
export type WeekRow = SplitRow & { actual: number[] };
export type Tone = 'good' | 'warn' | 'bad' | 'none';

export function overviewKind(u: { role: string; group_pics?: string[] }): OverviewKind {
  return u.role === 'admin' ? 'admin' : (u.group_pics ?? []).length ? 'manager' : 'staff';
}

/** Miền được xem ở số FFM: Admin mọi miền (null); người chia target thì miền của mình; còn lại là miền của kho mình có target. */
export function myRegions(u: { isAdmin: boolean; username: string; members: readonly string[] }, splitters: readonly { username: string; region: string }[], rows: readonly SplitRow[]): string[] | null {
  if (u.isAdmin) return null;
  const mine = splitters.filter((s) => s.username.trim().toLowerCase() === u.username.toLowerCase()).map((s) => s.region.trim());
  return mine.length ? mine : [...new Set(rows.filter((r) => u.members.includes(r.pic)).map((r) => r.region).filter(Boolean))];
}

/** "TA10-T.Chung" → "T.Chung": tên ngắn cho nút và danh sách. */
export const shortPic = (pic: string) => pic.replace(/^[^-]*-/, '') || pic;

export interface Funnel { target: number; plan: number[]; actual: number[] }
export interface PersonRow extends Funnel {
  pic: string; regions: string[]; rows: (Funnel & { site: string; position: string })[];
}

const zero = () => STAGES.map(() => 0);
const add = (a: number[], b: number[]) => a.map((x, i) => x + (b[i] ?? 0));
const planOf = (target: number, funnel: readonly number[]) => STAGES.map((_, i) => target * (funnel[i] ?? 0));

export function funnelOf(rows: readonly Pick<WeekRow, 'target' | 'actual'>[], funnel: readonly number[]): Funnel {
  const target = rows.reduce((s, r) => s + r.target, 0);
  return { target, plan: planOf(target, funnel), actual: rows.reduce((s, r) => add(s, r.actual), zero()) };
}

/** Một dòng cho mỗi PIC. extra: PIC phải có mặt dù tuần này không có target. Người đạt thấp nhất lên đầu, người không có target xuống cuối. */
export function peopleOf(rows: readonly WeekRow[], funnel: readonly number[], extra: readonly string[] = []): PersonRow[] {
  const by = new Map<string, WeekRow[]>(extra.filter(Boolean).map((p) => [p, []]));
  for (const r of rows) by.set(r.pic, [...(by.get(r.pic) ?? []), r]);
  const ratio = (p: PersonRow) => (p.target > 0 ? p.actual[5] / p.target : Infinity);
  return [...by]
    .map(([pic, list]) => ({
      pic,
      regions: [...new Set(list.map((r) => r.region).filter(Boolean))],
      ...funnelOf(list, funnel),
      rows: list.map((r) => ({ site: r.site, position: r.position, target: r.target, plan: planOf(r.target, funnel), actual: r.actual })),
    }))
    .sort((a, b) => {
      const [x, y] = [ratio(a), ratio(b)];
      return (x === y ? 0 : x < y ? -1 : 1) || b.target - a.target || a.pic.localeCompare(b.pic, 'vi');
    });
}

/** Trạng thái theo đúng cách tính của báo cáo TA_Target, bỏ biểu tượng. */
export function statusOf(line: Funnel): { label: string; tone: Tone } {
  if (Math.round(line.plan[5] ?? 0) === 0 && !line.actual.some((n) => n > 0)) return { label: 'Chưa có target', tone: 'none' };
  const raw = actionStatus(line);
  const label = raw.replace(/^[^\p{L}]+/u, '');
  return { label, tone: /^(✅|🟢)/u.test(raw) ? 'good' : /^🔴/u.test(raw) ? 'bad' : /^➕/u.test(raw) ? 'none' : 'warn' };
}

/** Khâu yếu nhất trước OB: khâu có actual / plan thấp nhất và còn thiếu. */
export function weakest(line: Funnel): { stage: string; missing: number } | null {
  const plan = line.plan.map(Math.round);
  let at = -1;
  for (let i = 0; i < 5; i++) if (plan[i] > 0 && (at < 0 || line.actual[i] / plan[i] < line.actual[at] / plan[at])) at = i;
  if (at < 0 || line.actual[at] >= plan[at]) return null;
  return { stage: STAGES[at], missing: plan[at] - line.actual[at] };
}

export interface RegionCard { region: string; request: number; actual: number; ob: number; target: number; worst: { site: string; ratio: number } | null }

export function regionCards(positions: FfmPosition[], rows: readonly WeekRow[], regions: readonly string[], now: Date = new Date()): RegionCard[] {
  const week = defaultWeek(positions, now); // cả ba miền cùng một tuần
  return regions.map((region) => {
    const { sites } = buildFfmSites(positions.filter((p) => p.region === region), now, week);
    const mine = rows.filter((r) => r.region === region);
    const w = sites[0];
    return {
      region,
      request: sites.reduce((s, x) => s + x.request, 0),
      actual: sites.reduce((s, x) => s + x.actual, 0),
      ob: mine.reduce((s, r) => s + (r.actual[5] ?? 0), 0),
      target: mine.reduce((s, r) => s + r.target, 0),
      worst: w ? { site: w.site, ratio: w.ffmRq ?? 0 } : null,
    };
  });
}

/** Ai đang được chia target ở mỗi kho trong tuần. */
export function ownersBySite(rows: readonly WeekRow[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of rows) {
    if (!r.pic || r.target <= 0) continue;
    const cur = out.get(r.site) ?? [];
    if (!cur.includes(r.pic)) out.set(r.site, [...cur, r.pic]);
  }
  return out;
}

/** Số kho · vị trí đang tuyển mà tổng đã chia còn thấp hơn số cần. */
export function underSplit(needs: readonly SplitNeed[], rows: readonly WeekRow[], regions: readonly string[]): number {
  const got = new Map<string, number>();
  for (const r of rows) if (r.pic) got.set(`${r.site}|${r.position}`, (got.get(`${r.site}|${r.position}`) ?? 0) + r.target);
  return needs.filter((n) => regions.includes(n.region) && isHiring(n.status) && n.needs > (got.get(`${n.site}|${n.position}`) ?? 0)).length;
}

// Báo cáo target tuần theo TA, bố cục như tab TA_Target của Sheet tuyển dụng.
import { STAGES, type SplitRow } from './taSplit.ts';

type Row = SplitRow & { actual: number[] };

/** Số theo ngày OB trong tuần của một PIC tại một kho · vị trí: [INC, ER, ATT]. */
export interface ObExtra { pic: string; site: string; position: string; counts: number[] }

export interface ReportLine {
  target: number; gap: number; plan: number[]; actual: number[]; extra: number[];
}
export interface ReportRow extends ReportLine {
  pic: string; region: string; site: string; position: string; status: string;
}
export interface ReportGroup extends ReportLine {
  name: string; regions: string[]; rows: ReportRow[];
}
export interface TaReport { total: ReportLine & { positions: number }; groups: ReportGroup[] }

// Sheet gộp hai TA này thành một nhóm.
const MERGED: Record<string, string> = { 'TA4-V.Khanh': 'M.Khanh+V.Khanh', 'TA5-M.Khanh': 'M.Khanh+V.Khanh' };
/** Tên nhóm chung target của một PIC; không thuộc nhóm nào thì là chính PIC đó. */
export const groupName = (pic: string): string => MERGED[pic] ?? pic;
/** Các PIC trong nhóm: ngược của groupName. */
export const picsOf = (name: string): string[] => { const l = Object.keys(MERGED).filter((p) => MERGED[p] === name); return l.length ? l : [name]; };
const REGIONS = ['Miền Bắc', 'Miền Trung', 'Miền Nam'];
const rank = (region: string) => (REGIONS.indexOf(region) + 1 || REGIONS.length + 1);
const t = (s: string | null | undefined) => (s || '').normalize('NFC').trim();
const keyOf = (pic: string, site: string, position: string) => `${t(pic)}|${t(site)}|${t(position)}`;

/** Cột W "Trạng thái hành động" của TA_Target. Plan làm tròn như Sheet; khâu yếu nhất là khâu có actual/plan thấp nhất. */
export function actionStatus(line: Pick<ReportLine, 'plan' | 'actual'>): string {
  const plan = line.plan.map(Math.round);
  const { actual } = line;
  const [planOb, ob] = [plan[5] ?? 0, actual[5] ?? 0];
  if (planOb > 0 && ob >= planOb) return '✅ Đạt target';
  if (planOb === 0) return '➕ Hỗ trợ ngoài target';
  if (!actual[0]) return '🔴 Chưa có ứng viên';
  const ratios = plan.slice(0, 5).map((p, i) => (p > 0 ? (actual[i] ?? 0) / p : 9));
  const min = Math.min(...ratios);
  if (min >= 0.8) return '🟢 Đúng tiến độ';
  const weakest = ratios.indexOf(min);
  return weakest === 0 ? '⚠️ Đẩy sourcing' : `🔻 Xem lại ${STAGES[weakest]}`;
}

function sumLines(lines: readonly ReportLine[]): ReportLine {
  const col = (pick: (l: ReportLine) => number[], n: number) => Array.from({ length: n }, (_, i) => lines.reduce((s, l) => s + (pick(l)[i] ?? 0), 0));
  return {
    target: lines.reduce((s, l) => s + l.target, 0),
    gap: lines.reduce((s, l) => s + l.gap, 0),
    plan: col((l) => l.plan, STAGES.length),
    actual: col((l) => l.actual, STAGES.length),
    extra: col((l) => l.extra, 3),
  };
}

export function buildTaReport(rows: readonly Row[], funnel: readonly number[], extras: readonly ObExtra[]): TaReport {
  const byKey = new Map<string, number[]>();
  for (const e of extras) {
    const k = keyOf(e.pic, e.site, e.position);
    const cur = byKey.get(k) ?? [0, 0, 0];
    byKey.set(k, cur.map((x, i) => x + (e.counts[i] ?? 0)));
  }
  const groups = new Map<string, ReportRow[]>();
  for (const r of rows) {
    const name = groupName(r.pic);
    const row: ReportRow = {
      pic: r.pic, region: r.region, site: r.site, position: r.position, status: r.status,
      target: r.target, gap: Math.max(0, r.target - (r.actual[5] ?? 0)),
      plan: STAGES.map((_, i) => r.target * (funnel[i] ?? 0)), actual: r.actual,
      extra: byKey.get(keyOf(r.pic, r.site, r.position)) ?? [0, 0, 0],
    };
    groups.set(name, [...(groups.get(name) ?? []), row]);
  }
  const out: ReportGroup[] = [...groups].map(([name, list]) => {
    list.sort((a, b) => rank(a.region) - rank(b.region) || a.site.localeCompare(b.site, 'vi') || a.position.localeCompare(b.position, 'vi'));
    return { name, rows: list, regions: [...new Set(list.map((x) => x.region).filter(Boolean))], ...sumLines(list) };
  });
  const intern = (name: string) => (/^intern/i.test(name) ? 1 : 0);
  out.sort((a, b) => intern(a.name) - intern(b.name) || rank(a.regions[0] ?? '') - rank(b.regions[0] ?? '') || a.name.localeCompare(b.name, 'vi'));
  const positions = new Set(rows.map((r) => `${t(r.site)}|${t(r.position)}`)).size;
  return { total: { ...sumLines(out), positions }, groups: out };
}

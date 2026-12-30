// Trung tâm điều hành (tab Tổng quan): bộ lọc trên địa chỉ, gom số FFM / target, việc cần chú ý và "hồ sơ đằng sau một con số".
// Hàm thuần. Công thức KHÔNG viết lại ở đây: FFM lấy từ ffm.ts, phễu / tỷ lệ từ dashboardCalc.ts, target tuần từ taSplit.ts.
import { DEN_OF, MIN_SAMPLE, PRESET_LABELS, monthBounds, monthKeys, monthOf, presetRange, rates, THRESH, type Preset, type Rates, type Totals, type TrendPoint } from './dashboardCalc.ts';
import { defaultWeek, totalsForWeek, type FfmPosition, type FfmTotals } from './ffm.ts';

/* ---------- bộ lọc chung, giữ trên địa chỉ ---------- */
export interface CenterFilters { preset: Preset; from: string; to: string; site: string; dept: string; pic: string }
export const DEFAULT_CENTER: CenterFilters = { preset: 'week', from: '', to: '', site: '', dept: '', pic: '' };
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function parseCenterQuery(query: string): CenterFilters {
  const q = new URLSearchParams(query);
  const day = (k: string) => { const v = q.get(k) ?? ''; return ISO.test(v) && !Number.isNaN(Date.parse(v)) ? v : ''; };
  const [from, to] = [day('from'), day('to')];
  const known = PRESET_LABELS.some(([id]) => id === q.get('ky'));
  let preset = known ? (q.get('ky') as Preset) : DEFAULT_CENTER.preset;
  if (preset === 'custom' && !(from && to && from <= to)) preset = DEFAULT_CENTER.preset;
  const custom = preset === 'custom';
  return { preset, from: custom ? from : '', to: custom ? to : '', site: q.get('kho') ?? '', dept: q.get('phong') ?? '', pic: q.get('ta') ?? '' };
}

/** Chỉ ghi phần khác mặc định để địa chỉ ngắn. */
export function centerQuery(f: CenterFilters): string {
  const q = new URLSearchParams();
  if (f.preset !== DEFAULT_CENTER.preset) q.set('ky', f.preset);
  if (f.preset === 'custom') { q.set('from', f.from); q.set('to', f.to); }
  if (f.site) q.set('kho', f.site);
  if (f.dept) q.set('phong', f.dept);
  if (f.pic) q.set('ta', f.pic);
  return q.toString();
}

export const centerRange = (f: CenterFilters, today: string, minDate: string): [string, string] =>
  f.preset === 'custom' ? [f.from, f.to] : presetRange(f.preset, today, minDate);

/** Kỳ trùng đúng một tuần (thứ Hai tới Chủ nhật) hoặc đúng một tháng thì mới có target để so. */
export function periodKind(from: string, to: string): 'week' | 'month' | null {
  if (!from || !to) return null;
  const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  if (days === 7 && new Date(`${from}T00:00:00Z`).getUTCDay() === 1) return 'week';
  const [a, b] = monthBounds(monthOf(from));
  return from === a && to === b ? 'month' : null;
}

/* ---------- FFM ---------- */
export interface FfmScope { site?: string; dept?: string; pic?: string; regions?: readonly string[] | null; sites?: readonly string[] | null }
export const inScope = (p: FfmPosition, s: FfmScope) =>
  (!s.site || p.site === s.site) && (!s.dept || p.dept === s.dept) && (!s.pic || p.pic === s.pic) && (!s.regions || s.regions.includes(p.region)) && (!s.sites || s.sites.includes(p.site));

/** Tuần FFM của một kỳ: tuần có số mới nhất tính tới ngày cuối kỳ (hoặc hôm nay nếu kỳ chưa hết). */
export function ffmWeekAt(positions: FfmPosition[], to: string, today: string): string | null {
  const [y, m, d] = (to < today ? to : today).split('-').map(Number);
  return defaultWeek(positions, new Date(y, m - 1, d));
}

export interface FfmLine { key: string; site: string; position: string; pic: string; t: FfmTotals }
const group = (list: FfmPosition[], key: (p: FfmPosition) => string) => {
  const m = new Map<string, FfmPosition[]>();
  for (const p of list) { const k = key(p); const a = m.get(k); if (a) a.push(p); else m.set(k, [p]); }
  return m;
};
/** Các vị trí sau một ô FFM Week. Giữ cả dòng không có Request để tổng khớp với ô vừa bấm. */
export const ffmPositionLines = (list: FfmPosition[], week: string): FfmLine[] =>
  [...group(list, (p) => `${p.site}|${p.position}`)].map(([k, l]) => ({ key: k, site: l[0].site, position: l[0].position, pic: [...new Set(l.map((p) => p.pic).filter(Boolean))].join(', '), t: totalsForWeek(l, week) }))
    .filter((x) => x.t.request !== 0 || x.t.actual !== 0)
    .sort((a, b) => b.t.gap - a.t.gap);
/** Chỉ giữ dòng có Request, như bảng kho cũ (buildFfmSites). */
function lines(list: FfmPosition[], week: string, key: (p: FfmPosition) => string): FfmLine[] {
  return [...group(list, key)].map(([k, l]) => ({ key: k, site: l[0].site, position: l[0].position, pic: [...new Set(l.map((p) => p.pic).filter(Boolean))].join(', '), t: totalsForWeek(l, week) }))
    .filter((x) => x.t.request > 0)
    .sort((a, b) => (a.t.ffmRq ?? 0) - (b.t.ffmRq ?? 0) || b.t.gap - a.t.gap);
}
export interface FfmBlock { week: string; sites: FfmLine[]; positions: FfmLine[]; request: number; actual: number; ratio: number | null }
export function ffmBlock(all: FfmPosition[], scope: FfmScope, week: string | null): FfmBlock | null {
  if (!week) return null;
  const list = all.filter((p) => inScope(p, scope));
  const sites = lines(list, week, (p) => p.site);
  const request = sites.reduce((s, x) => s + x.t.request, 0), actual = sites.reduce((s, x) => s + x.t.actual, 0);
  return { week, sites, positions: lines(list, week, (p) => `${p.site}|${p.position}`), request, actual, ratio: request > 0 ? actual / request : null };
}
/** Dòng dưới 95%, thiếu nhiều người nhất lên đầu. */
export const behind = (rows: readonly FfmLine[]) =>
  rows.filter((r) => r.t.ffmRq !== null && r.t.ffmRq < 0.95).sort((a, b) => b.t.gap - a.t.gap || (a.t.ffmRq ?? 0) - (b.t.ffmRq ?? 0));

/* ---------- churn của kỳ: chọn tháng như thẻ "Tỷ lệ nghỉ việc" ở Báo cáo; tháng trước lấy từ cả chuỗi để kỳ một tháng vẫn so được ---------- */
export function lastChurn(all: readonly TrendPoint[], from: string, to: string, today: string): { cur: TrendPoint; prev?: TrendPoint } | null {
  const keys = new Set(monthKeys(from, to));
  const pts = all.filter((p) => keys.has(p.month)).slice(-12);
  const before = (p: TrendPoint): TrendPoint | undefined => all[all.indexOf(p) - 1];
  for (let i = pts.length - 1; i >= 0; i--) if (pts[i].churn !== null && monthBounds(pts[i].month)[1] <= today) return { cur: pts[i], prev: before(pts[i]) };
  const last = pts[pts.length - 1];
  return last && last.churn !== null ? { cur: last, prev: before(last) } : null;
}

/* ---------- phễu ---------- */
export type StageKey = 'leads' | 'r1' | 'lu' | 'su' | 'r2' | 'ob';
const STEPS: { key: StageKey; label: string; rate: keyof Rates | null }[] = [
  { key: 'leads', label: 'Leads', rate: null }, { key: 'r1', label: 'R1 đạt', rate: 'r1p' }, { key: 'lu', label: 'Hẹn R2', rate: 'lup' },
  { key: 'su', label: 'Có đến R2', rate: 'sup' }, { key: 'r2', label: 'R2 đạt', rate: 'r2p' }, { key: 'ob', label: 'Nhận việc', rate: 'obp' },
];
export interface FunnelStep { key: StageKey; label: string; n: number; rate: number | null; threshold: number | null; low: boolean; small: boolean }
export function funnelSteps(t: Totals): FunnelStep[] {
  const r = rates(t);
  return STEPS.map((s) => {
    const rate = s.rate ? r[s.rate] : null;
    const threshold = s.rate ? THRESH[s.rate as keyof typeof THRESH] : null;
    const small = s.rate ? t[DEN_OF[s.rate]] < MIN_SAMPLE : false;
    return { key: s.key, label: s.label, n: t[s.key], rate, threshold, small, low: !small && rate !== null && threshold !== null && rate < threshold };
  });
}

/* ---------- hồ sơ đằng sau một con số ---------- */
export type DrillMetric = StageKey | 'er' | 'er30' | 'att' | 'left';
export interface DrillRow {
  id: number; candidate_code: string; full_name: string; pic: string | null; site: string; position: string;
  created_at: string; r1_date: string | null; r1_status: string; r2_date: string | null; r2_status: string;
  ob_date: string | null; ob_status: string; emp_status: string; attrition_date: string | null; attrition_reason: string;
}
export interface DrillSpec {
  /** Ngày dùng để xét kỳ. 'lead' = ngày R1, chưa có thì ngày tạo hồ sơ. */
  date: 'lead' | 'r1_date' | 'r2_date' | 'ob_date' | 'attrition_date';
  in: Partial<Record<'r1_status' | 'r2_status' | 'ob_status' | 'emp_status', string[]>>;
  /** Điều kiện so hai cột, lọc sau khi tải. */
  keep?: (r: DrillRow, today: string) => boolean;
}
const gone = (r: DrillRow) => (r.attrition_date && r.ob_date ? (Date.parse(r.attrition_date) - Date.parse(r.ob_date)) / 86400000 : Infinity);
/** Cùng điều kiện với totals() và trend() trong dashboardCalc.ts (test: tests/shared/controlCenter.test.ts). */
export const DRILL: Record<DrillMetric, DrillSpec> = {
  leads: { date: 'lead', in: {} },
  r1: { date: 'r1_date', in: { r1_status: ['Passed'] } },
  lu: { date: 'r2_date', in: {} },
  su: { date: 'r2_date', in: { r2_status: ['Passed', 'Failed'] } },
  r2: { date: 'r2_date', in: { r2_status: ['Passed'] } },
  ob: { date: 'ob_date', in: { ob_status: ['Joined'] } },
  er: { date: 'ob_date', in: { ob_status: ['Joined'], emp_status: ['Active'] } },
  att: { date: 'ob_date', in: { ob_status: ['Joined'], emp_status: ['Resigned'] } },
  er30: {
    date: 'ob_date', in: { ob_status: ['Joined'] },
    keep: (r, today) => (Date.parse(today) - Date.parse(r.ob_date!)) / 86400000 >= 30 && (r.emp_status !== 'Resigned' || gone(r) > 30),
  },
  left: { date: 'attrition_date', in: { ob_status: ['Joined'] }, keep: (r) => Boolean(r.ob_date) },
};

export const NO_REASON = '(Chưa ghi lý do)';
export function reasonCounts(rows: readonly Pick<DrillRow, 'attrition_reason'>[]): [string, number][] {
  const m = new Map<string, number>();
  for (const r of rows) { const k = r.attrition_reason?.trim() || NO_REASON; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m].sort((a, b) => Number(a[0] === NO_REASON) - Number(b[0] === NO_REASON) || b[1] - a[1] || a[0].localeCompare(b[0], 'vi'));
}

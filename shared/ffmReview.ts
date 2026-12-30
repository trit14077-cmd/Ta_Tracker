// Nhận xét và số cho tab FFM Week / FFM Month, theo tab Fulfillment (Tuần, Tháng) của Dashboard Apps Script.
// Ngưỡng của Dashboard: dưới 90% Báo động, 90–95% (gồm đúng 95%) Cần chú ý, trên 95% Đúng tiến độ.
import { buildSummary, type SummaryRow } from './ffmSummary.ts';
import { PREV_YEAR_WEEK, totalsForWeek, type FfmPosition, type FfmTotals } from './ffm.ts';

export type Band = 'bad' | 'warn' | 'good' | 'none';
export const bandOf = (v: number | null): Band => (v === null ? 'none' : v > 0.95 ? 'good' : v >= 0.9 ? 'warn' : 'bad');
/** Chênh lệch tính bằng điểm phần trăm, làm tròn; thiếu một bên thì null. */
export const diffPct = (a: number | null | undefined, b: number | null | undefined): number | null =>
  (a === null || a === undefined || b === null || b === undefined ? null : Math.round((a - b) * 100));

const DAY = 86400000;
/** Thứ Hai của tuần ISO; tuần "0" của bảng 2027 là tuần 53/2026. */
function monday(year: number, week: string): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  return new Date(jan4.getTime() - ((jan4.getUTCDay() || 7) - 1) * DAY + (Number(week) - 1) * 7 * DAY);
}
/** "12-18/10", khác tháng thì "28/9-4/10". */
export function weekSpan(year: number, week: string): string {
  const a = monday(year, week), b = new Date(a.getTime() + 6 * DAY);
  const [am, bm] = [a.getUTCMonth() + 1, b.getUTCMonth() + 1];
  return `${a.getUTCDate()}${am === bm ? '' : `/${am}`}-${b.getUTCDate()}/${bm}`;
}
/** Tháng của một tuần: tháng chứa ngày thứ Năm. */
export function monthOfWeek(year: number, week: string): { year: number; month: number } {
  const t = new Date(monday(year, week).getTime() + 3 * DAY);
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1 };
}
export const weekNo = (w: string) => (w === PREV_YEAR_WEEK ? '53' : w);

/** Một dòng của bảng, kèm các vị trí tạo ra dòng đó. */
export interface BoardRow extends SummaryRow { key: string; list: FfmPosition[] }
export interface BoardSection { dept: string; rows: BoardRow[]; total: BoardRow }
export interface Board { top: BoardRow[]; nation: BoardRow | null; sections: BoardSection[] }

/** positions đã sắp theo thứ tự muốn hiện. */
export function buildBoard(positions: FfmPosition[], weeks: string[]): Board {
  const withList = (r: SummaryRow): BoardRow => ({
    ...r, key: [r.kind, r.dept, r.region, r.site].join('|'),
    list: r.kind === 'grand' ? positions
      : positions.filter((p) => p.dept === r.dept && (r.kind === 'dept' || (p.region === r.region && (r.kind === 'region' || p.site === r.site)))),
  });
  const top = buildSummary(positions, weeks, 'region').map(withList);
  const rows = buildSummary(positions, weeks, 'site').filter((r) => r.kind !== 'grand').map(withList);
  return {
    top, nation: top.find((r) => r.kind === 'grand') ?? null,
    sections: top.filter((r) => r.kind === 'dept').map((total) => ({ dept: total.dept, total, rows: rows.filter((r) => r.dept === total.dept) })),
  };
}

/* ---------- Vị trí ---------- */
const line = (p: FfmPosition, week: string) => ({ p, t: totalsForWeek([p], week), status: String(p.weeks[week]?.status ?? '') });
export type PositionLine = ReturnType<typeof line>;
/** Các dòng vị trí của một kho; Coolchain / Head Office năm 2026 chỉ có số theo DC nên không có dòng nào. */
export const positionLines = (list: FfmPosition[], week: string): PositionLine[] =>
  list.filter((p) => p.position).map((p) => line(p, week));

/** Vị trí đang thiếu, gộp theo tên vị trí, thiếu nhiều trước. */
export function openGaps(list: FfmPosition[], week: string): { position: string; gap: number }[] {
  const m = new Map<string, number>();
  for (const { p, t } of positionLines(list, week)) if (t.gap > 0) m.set(p.position, (m.get(p.position) ?? 0) + t.gap);
  return [...m].map(([position, gap]) => ({ position, gap })).sort((a, b) => b.gap - a.gap);
}
const critical = (s: string) => (/critical/i.test(s) ? 0 : 1);
const byUrgency = (a: PositionLine, b: PositionLine) => critical(a.status) - critical(b.status) || b.t.gap - a.t.gap;
/** Vị trí có Status Critical / Urgent: Critical trước, rồi thiếu nhiều trước. */
export const urgentLines = (list: FfmPosition[], week: string): PositionLine[] =>
  positionLines(list, week).filter((x) => /urgent|critical/i.test(x.status)).sort(byUrgency);

export interface SiteReview { short: { position: string; gap: number }[]; low: PositionLine[]; urgent: PositionLine[]; over: PositionLine[]; closed: PositionLine[]; clear: boolean }
export function siteReview(list: FfmPosition[], week: string): SiteReview {
  const all = positionLines(list, week);
  const short = openGaps(list, week), urgent = urgentLines(list, week);
  const low = all.filter((x) => x.t.ffmRq !== null && x.t.ffmRq < 0.9).sort((a, b) => a.t.ffmRq! - b.t.ffmRq!);
  return {
    short, low, urgent,
    over: all.filter((x) => x.t.request > 0 && x.t.actual > x.t.request),
    // Closed mà vẫn thiếu người: Status cần xem lại.
    closed: all.filter((x) => /closed/i.test(x.status) && x.t.gap > 0),
    clear: !short.length && !low.length && !urgent.length,
  };
}

/* ---------- Nhận xét một tuần ---------- */
export interface Named { name: string; value: number }
export interface WeekReview {
  versus: { below: number; belowBefore: number; fell: string[]; rose: string[]; moves: Named[] } | null;
  depts: { row: BoardRow; regions: BoardRow[]; low: string[]; count: number; urgent: number }[];
  lowDepts: string[]; count: number; below: number; under90: number; topGaps: Named[]; urgent: number;
}
const siteRows = (s: BoardSection) => s.rows.filter((r) => r.kind === 'site');
export function weekReview(board: Board, week: string, prev: string | null): WeekReview {
  const rated = (rows: BoardRow[]) => rows.map((r) => ({ name: r.label, now: r.byWeek[week], f: r.byWeek[week].ffmRq, pf: prev ? r.byWeek[prev]?.ffmRq ?? null : null }))
    .flatMap((o) => (o.f === null ? [] : [{ ...o, f: o.f }]));
  const all = rated(board.sections.flatMap(siteRows));
  const lowOf = (l: typeof all) => l.filter((o) => o.f <= 0.95).sort((a, b) => a.f - b.f);
  const low = lowOf(all);
  const before = all.flatMap((o) => (o.pf === null ? [] : [{ ...o, pf: o.pf }]));
  return {
    versus: prev === null ? null : {
      below: low.length, belowBefore: before.filter((o) => o.pf <= 0.95).length,
      fell: before.filter((o) => o.pf > 0.95 && o.f <= 0.95).map((o) => o.name),
      rose: before.filter((o) => o.pf <= 0.95 && o.f > 0.95).map((o) => o.name),
      moves: before.filter((o) => diffPct(o.f, o.pf) !== 0).sort((a, b) => Math.abs(b.f - b.pf) - Math.abs(a.f - a.pf)).slice(0, 3)
        .map((o) => ({ name: o.name, value: diffPct(o.f, o.pf)! })),
    },
    depts: board.sections.map((s) => {
      const its = rated(siteRows(s));
      return { row: s.total, regions: s.rows.filter((r) => r.kind === 'region'), low: lowOf(its).map((o) => o.name), count: its.length, urgent: urgentLines(s.total.list, week).length };
    }),
    lowDepts: board.sections.filter((s) => (s.total.byWeek[week].ffmRq ?? 1) <= 0.95).map((s) => s.dept),
    count: all.length, below: low.length, under90: low.filter((o) => o.f < 0.9).length,
    topGaps: all.filter((o) => o.now.gap > 0).sort((a, b) => b.now.gap - a.now.gap).slice(0, 3).map((o) => ({ name: o.name, value: o.now.gap })),
    urgent: board.nation ? urgentLines(board.nation.list, week).length : 0,
  };
}

/* ---------- Nhận xét nhiều tuần ---------- */
/** Số tuần của một cụm. */
export const WINDOW = 4;
/** Bảng chưa đủ một cụm tuần thì thêm các tuần kế tiếp (chưa có số) để vẫn hiện đủ cột. */
export function padWeeks(weeks: string[]): string[] {
  const out = [...weeks];
  while (out.length && out.length < WINDOW) out.push(String(Number(out[out.length - 1]) + 1));
  return out;
}
/** Hai tuần trước, tuần đang chọn, một tuần kế tiếp; ở đầu hoặc cuối năm thì dồn sang phía còn lại cho đủ 4 tuần. past: các tuần tính tới tuần hiện tại (không có thì cả cụm); còn lại là dự kiến. */
export interface WeekWindow { weeks: string[]; past: string[]; next: string | null }
export function weekWindow(weeks: string[], selected: string, current: string | null): WeekWindow {
  const i = weeks.indexOf(selected);
  const from = Math.max(0, Math.min(i - 2, weeks.length - WINDOW));
  const win = weeks.slice(from, from + WINDOW);
  const past = current === null ? win : win.filter((w) => Number(w) <= Number(current));
  return { weeks: win, past: past.length ? past : win, next: past.length ? win.find((w) => !past.includes(w)) ?? null : null };
}
export const series = (r: BoardRow, weeks: string[], k: keyof FfmTotals) => weeks.map((w) => r.byWeek[w][k]);
/** Chênh giữa tuần đầu và tuần cuối của phần đã qua. */
export function drift(r: BoardRow, win: WeekWindow, k: 'ffmRq' | 'request' | 'actual'): number | null {
  const [a, b] = [win.past[0], win.past[win.past.length - 1]];
  if (a === b) return null;
  const [x, y] = [r.byWeek[a][k], r.byWeek[b][k]];
  return x === null || y === null ? null : k === 'ffmRq' ? diffPct(y, x) : y - x;
}
const steady = (r: BoardRow, win: WeekWindow) => win.past.every((w) => r.byWeek[w].ffmRq !== null);
const lastOf = (win: WeekWindow) => win.past[win.past.length - 1];
/** Actual không đổi từ 3 tuần trở lên mà FFM/RQ chưa vượt 95%. */
export const isStuck = (r: BoardRow, win: WeekWindow): boolean =>
  steady(r, win) && win.past.length >= 3 && win.past.every((w) => r.byWeek[w].actual === r.byWeek[win.past[0]].actual) && r.byWeek[lastOf(win)].ffmRq! <= 0.95;
/** Dưới 90% ở mọi tuần đã qua của cụm (từ 2 tuần trở lên). */
export const isLow = (r: BoardRow, win: WeekWindow): boolean =>
  steady(r, win) && win.past.length >= 2 && win.past.every((w) => r.byWeek[w].ffmRq! < 0.9);

export interface WatchList {
  low: BoardRow[]; stuck: BoardRow[]; down: BoardRow[]; up: BoardRow[];
  next: { week: string; ffm: number | null; diff: number | null; actual: number; drop: Named | null } | null;
}
export function watchList(board: Board, win: WeekWindow): WatchList {
  const rows = board.sections.flatMap(siteRows).filter((r) => steady(r, win));
  const last = lastOf(win);
  const d = (r: BoardRow) => (win.past.length > 1 ? r.byWeek[last].ffmRq! - r.byWeek[win.past[0]].ffmRq! : 0);
  const n = board.nation, w = win.next;
  const drop = w ? board.sections.map((s) => ({ name: s.dept, value: s.total.byWeek[w].actual - s.total.byWeek[last].actual })).sort((a, b) => a.value - b.value)[0] : undefined;
  return {
    low: rows.filter((r) => isLow(r, win)), stuck: rows.filter((r) => isStuck(r, win)),
    down: rows.filter((r) => d(r) <= -0.05).sort((a, b) => d(a) - d(b)), up: rows.filter((r) => d(r) >= 0.05).sort((a, b) => d(b) - d(a)),
    next: n && w ? {
      week: w, ffm: n.byWeek[w].ffmRq, diff: diffPct(n.byWeek[w].ffmRq, n.byWeek[last].ffmRq), actual: n.byWeek[w].actual - n.byWeek[last].actual,
      drop: drop && drop.value < 0 ? drop : null,
    } : null,
  };
}

// Tab FFM: thuyên chuyển nội bộ (migration 0078). App là nguồn gốc của số thuyên chuyển; Sheet không ghi các ca này.
//  Actual End = Actual Begin + OB + Chuyển đến − Attrition − Chuyển đi
// Số đã lưu của vị trí giữ nguyên; thuyên chuyển chỉ được cộng/trừ khi hiển thị, nên dán lại Sheet không làm mất.
import { summaryDept, type FfmMonthly, type FfmPosition, type FfmWeekValues } from './ffm.ts';
import { regionEn } from './ffmSummary.ts';

/** Một đầu của ca thuyên chuyển. */
export interface FfmPosKey { dept: string; region: string; site: string; position: string }

export interface FfmTransfer {
  id: number;
  year: number;
  /** Tuần ISO của ngày hiệu lực. */
  week: number;
  effective_date: string;
  /** null = đến từ ngoài bảng FFM. */
  from: FfmPosKey | null;
  /** null = chuyển ra ngoài bảng FFM. */
  to: FfmPosKey | null;
  qty: number;
  note: string;
}

export const posKey = (p: FfmPosKey) => [p.dept, p.region, p.site, p.position].join('|');

const isNum = (x: unknown): x is number => typeof x === 'number';

/** Vị trí đã cộng/trừ thuyên chuyển. Không sửa mảng đầu vào; vị trí không liên quan được giữ nguyên đối tượng. */
export function applyTransfers(positions: FfmPosition[], transfers: FfmTransfer[]): FfmPosition[] {
  if (!transfers.length) return positions;
  // Theo từng vị trí: số chuyển đến / đi của mỗi tuần.
  const moves = new Map<string, Map<number, { in: number; out: number }>>();
  const add = (key: string, week: number, side: 'in' | 'out', qty: number) => {
    const byWeek = moves.get(key) ?? new Map<number, { in: number; out: number }>();
    const m = byWeek.get(week) ?? { in: 0, out: 0 };
    m[side] += qty;
    byWeek.set(week, m);
    moves.set(key, byWeek);
  };
  for (const t of transfers) {
    if (t.to) add(posKey(t.to), t.week, 'in', t.qty);
    if (t.from) add(posKey(t.from), t.week, 'out', t.qty);
  }
  // Chỉ chỉnh các tuần đã có số thực tế (ít nhất một vị trí có Actual End).
  const actualWeeks = new Set<string>();
  for (const p of positions) for (const [w, v] of Object.entries(p.weeks)) if (isNum(v.actual_end)) actualWeeks.add(w);

  // Ca thuyên chuyển chỉ ghi khối, vùng, kho, vị trí: nhiều dòng trùng thì tính vào dòng đầu, không cộng nhiều lần.
  const done = new Set<string>();
  return positions.map((p) => {
    const key = posKey(p);
    const mine = moves.get(key);
    if (!mine || done.has(key)) return p;
    done.add(key);
    const weeks = { ...p.weeks };
    for (const w of actualWeeks) {
      const n = Number(w);
      let before = 0;
      // Tuần 53 năm trước (khóa 0) tách riêng, không cộng sang tuần 1.
      for (const [wk, m] of mine) if (wk < n && wk !== 0) before += m.in - m.out;
      const now = mine.get(n) ?? { in: 0, out: 0 };
      const net = before + now.in - now.out;
      if (!before && !net && !now.in && !now.out) continue;
      const base = p.weeks[w] ?? {};
      const v: FfmWeekValues = { ...base };
      if (isNum(base.actual_begin) || before) v.actual_begin = (isNum(base.actual_begin) ? base.actual_begin : 0) + before;
      const end = (isNum(base.actual_end) ? base.actual_end : 0) + net;
      v.actual_end = end;
      Object.assign(v, ratios(p.ap, base, end));
      if (now.in) v.transfer_in = now.in;
      if (now.out) v.transfer_out = now.out;
      if (before) v.transfer_adj_begin = before;
      weeks[w] = v;
    }
    return { ...p, weeks };
  });
}

/**
 * Công thức sheet FFM_2027 theo Actual End: GAP = Request − Actual End (Request trống tính 0);
 * FFM/RQ, FFM/AP = Actual End chia Request / AP, Request hoặc AP trống (0) thì là 100%.
 */
export function ratios(ap: number, base: FfmWeekValues, end: number): FfmWeekValues {
  const request = isNum(base.request) ? base.request : 0;
  return { gap: request - end, ffm_rq: request ? end / request : 1, ffm_ap: ap ? end / ap : 1 };
}

/** Ca thuyên chuyển có đầu không còn khớp vị trí nào (vị trí bị xóa hoặc đổi tên trên Sheet). */
export function unmatchedTransfers(positions: FfmPosition[], transfers: FfmTransfer[]): FfmTransfer[] {
  const known = new Set(positions.map(posKey));
  return transfers.filter((t) => (t.from && !known.has(posKey(t.from))) || (t.to && !known.has(posKey(t.to))));
}

/** Khối, vùng, kho mà một đầu thuyên chuyển rơi vào ở bảng tổng hợp (tên như tab FFM_summary, rpv2). */
const summarySide = (k: FfmPosKey): FfmPosKey => ({ dept: summaryDept(k), region: k.region, site: k.site, position: '' });

/** Bảng tuần: số Coolchain, Head Office dán từ FFM_summary cũng cộng/trừ thuyên chuyển. extra: theo kho. */
export function applyTransfersToSummary(extra: FfmPosition[], transfers: FfmTransfer[]): FfmPosition[] {
  return applyTransfers(extra, transfers.map((t) => ({ ...t, from: t.from && summarySide(t.from), to: t.to && summarySide(t.to) })));
}

/**
 * Bảng tháng (rpv2): Actual của tháng có hiệu lực và các tháng sau cộng/trừ số người, FFM/RQ tính lại.
 * Chỉ chỉnh các tháng đã có số thực tế. list: dòng Dept × vùng, hoặc dòng theo DC (có dc).
 */
export function applyTransfersMonthly<T extends FfmMonthly & { dc?: string }>(list: T[], transfers: FfmTransfer[]): T[] {
  const byDc = list.some((m) => m.dc !== undefined);
  const keyOf = (dept: string, region: string, dc: string) => `${dept}|${regionEn(region)}|${byDc ? dc : ''}`;
  const moves = new Map<string, { month: number; n: number }[]>();
  for (const t of transfers) {
    // Ngày cuối/đầu năm có thể thuộc tuần ISO của năm bên cạnh: kẹp về đầu hoặc sau cuối năm.
    const y = Number(t.effective_date.slice(0, 4));
    const month = y < t.year ? 1 : y > t.year ? 13 : Number(t.effective_date.slice(5, 7));
    for (const [side, n] of [[t.to, t.qty], [t.from, -t.qty]] as const) {
      if (!side) continue;
      const s = summarySide(side);
      const k = keyOf(s.dept, s.region, s.site);
      moves.set(k, [...(moves.get(k) ?? []), { month, n }]);
    }
  }
  const actualMonths = new Set(list.filter((m) => isNum(m.actual)).map((m) => m.month));
  return list.map((m) => {
    if (!actualMonths.has(m.month)) return m;
    const net = (moves.get(keyOf(m.dept, m.region, m.dc ?? '')) ?? []).reduce((sum, x) => (x.month <= m.month ? sum + x.n : sum), 0);
    if (!net) return m;
    const actual = (m.actual ?? 0) + net;
    return { ...m, actual, ffm_rq: m.request ? actual / m.request : null };
  });
}

/**
 * Số người còn có thể chuyển đi khỏi một vị trí từ tuần week: mức thấp nhất từ tuần đó trở về sau
 * (số thực tế gần nhất, cộng/trừ các ca đã ghi). null: chưa có số thực tế nên không kiểm được.
 */
export function availableToMove(positions: FfmPosition[], transfers: FfmTransfer[], from: FfmPosKey, week: number): number | null {
  const key = posKey(from);
  const mine = positions.filter((p) => posKey(p) === key);
  const at = (w: number) => mine.map((p) => p.weeks[String(w)]?.actual_end).filter(isNum);
  const data = [...new Set(mine.flatMap((p) => Object.keys(p.weeks).map(Number)))].filter((w) => at(w).length).sort((a, b) => a - b);
  const moves = transfers.flatMap((t) => [
    ...(t.from && posKey(t.from) === key ? [{ week: t.week, n: -t.qty }] : []),
    ...(t.to && posKey(t.to) === key ? [{ week: t.week, n: t.qty }] : []),
  ]);
  let min: number | null = null;
  for (const x of [week, ...data, ...moves.map((m) => m.week)]) {
    const last = data.filter((w) => w <= x).pop();
    if (x < week || last === undefined) continue;
    const n = at(last).reduce((s, v) => s + v, 0) + moves.reduce((s, m) => (m.week <= x ? s + m.n : s), 0);
    min = min === null ? n : Math.min(min, n);
  }
  return min === null ? null : Math.max(min, 0);
}

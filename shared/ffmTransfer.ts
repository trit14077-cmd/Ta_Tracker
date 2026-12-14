// Tab FFM: thuyên chuyển nội bộ (migration 0078). App là nguồn gốc của số thuyên chuyển; Sheet không ghi các ca này.
//  Actual End = Actual Begin + OB + Chuyển đến − Attrition − Chuyển đi
// Số đã lưu của vị trí giữ nguyên; thuyên chuyển chỉ được cộng/trừ khi hiển thị, nên dán lại Sheet không làm mất.
import type { FfmPosition, FfmWeekValues } from './ffm.ts';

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

  return positions.map((p) => {
    const mine = moves.get(posKey(p));
    if (!mine) return p;
    const weeks = { ...p.weeks };
    for (const w of actualWeeks) {
      const n = Number(w);
      let before = 0;
      for (const [wk, m] of mine) if (wk < n) before += m.in - m.out;
      const now = mine.get(n) ?? { in: 0, out: 0 };
      const net = before + now.in - now.out;
      if (!before && !net && !now.in && !now.out) continue;
      const base = p.weeks[w] ?? {};
      const v: FfmWeekValues = { ...base };
      if (isNum(base.actual_begin) || before) v.actual_begin = (isNum(base.actual_begin) ? base.actual_begin : 0) + before;
      const end = (isNum(base.actual_end) ? base.actual_end : 0) + net;
      v.actual_end = end;
      Object.assign(v, ratios(p.ap, base, end));
      if (isNum(base.gap_needs) && now.in) v.gap_needs = base.gap_needs - now.in;
      if (now.in) v.transfer_in = now.in;
      if (now.out) v.transfer_out = now.out;
      if (before) v.transfer_adj_begin = before;
      weeks[w] = v;
    }
    return { ...p, weeks };
  });
}

/** GAP, FFM/RQ, FFM/AP theo Actual End mới, đúng công thức trên sheet. */
export function ratios(ap: number, base: FfmWeekValues, end: number): FfmWeekValues {
  const out: FfmWeekValues = {};
  if (isNum(base.request)) {
    out.gap = base.request - end;
    if (base.request > 0) out.ffm_rq = end / base.request;
    else if (end > 0) out.ffm_rq = 0;
  }
  if (ap > 0) out.ffm_ap = end / ap;
  return out;
}

/** Ca thuyên chuyển có đầu không còn khớp vị trí nào (vị trí bị xóa hoặc đổi tên trên Sheet). */
export function unmatchedTransfers(positions: FfmPosition[], transfers: FfmTransfer[]): FfmTransfer[] {
  const known = new Set(positions.map(posKey));
  return transfers.filter((t) => (t.from && !known.has(posKey(t.from))) || (t.to && !known.has(posKey(t.to))));
}

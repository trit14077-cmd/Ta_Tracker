// Gợi ý target tuần từ cột Needs của FFM: chia theo tỷ lệ TA : Intern = 4 : 1 (mỗi TA 4 phần, mỗi Intern 1 phần).
import type { FfmPosition } from './ffm.ts';

export const TA_WEIGHT = 4;
export const INTERN_WEIGHT = 1;

export const isInternPic = (pic: string): boolean => /^intern/i.test(pic.trim());
export const picWeight = (pic: string): number => (isInternPic(pic) ? INTERN_WEIGHT : TA_WEIGHT);

/** Số tuần ISO trong khóa 'YYYY-Www'. */
export function weekNumberOf(key: string): { year: number; week: number } | null {
  const m = /^(\d{4})-W(\d{2})$/.exec(key);
  return m ? { year: Number(m[1]), week: Number(m[2]) } : null;
}

/** Tuần liền trước của khóa 'YYYY-Www' (tuần 1 lùi về tuần cuối năm trước: 52 hoặc 53). */
export function previousWeek(key: string): { year: number; week: number } | null {
  const w = weekNumberOf(key);
  if (!w) return null;
  if (w.week > 1) return { year: w.year, week: w.week - 1 };
  // 28/12 luôn nằm trong tuần ISO cuối cùng của năm.
  const d = new Date(Date.UTC(w.year - 1, 11, 28));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y0 = Date.UTC(d.getUTCFullYear(), 0, 1);
  return { year: w.year - 1, week: Math.ceil(((d.getTime() - y0) / 86400000 + 1) / 7) };
}

/** Tổng cột Needs của một tuần trên mọi vị trí. Ô trống, "-" hoặc số âm tính 0. */
export function totalNeeds(positions: FfmPosition[], week: number): number {
  let sum = 0;
  for (const p of positions) {
    const v = Number((p.weeks?.[String(week)] as { needs?: unknown } | undefined)?.needs);
    if (Number.isFinite(v) && v > 0) sum += v;
  }
  return sum;
}

/**
 * Chia total cho các PIC theo trọng số (largest remainder: tổng các phần luôn bằng total).
 * Trả về target cho từng PIC trong `pics`, theo thứ tự đầu vào.
 */
export function splitTargets(total: number, pics: string[]): { pic: string; share: number; value: number }[] {
  const sumW = pics.reduce((s, p) => s + picWeight(p), 0);
  if (!pics.length || sumW === 0 || total <= 0) return pics.map((pic) => ({ pic, share: 0, value: 0 }));
  const raw = pics.map((pic) => ({ pic, share: picWeight(pic) / sumW, exact: (total * picWeight(pic)) / sumW }));
  const out = raw.map((r) => ({ pic: r.pic, share: r.share, value: Math.floor(r.exact) }));
  let left = Math.round(total) - out.reduce((s, r) => s + r.value, 0);
  const order = raw.map((r, i) => ({ i, frac: r.exact - Math.floor(r.exact) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const o of order) {
    if (left <= 0) break;
    out[o.i].value += 1;
    left -= 1;
  }
  return out;
}

/**
 * Thống kê các bước WD đang làm (In-Progress) cho tab Tổng quan và Nhắc việc của Follow WD.
 * Hàm thuần, không phụ thuộc giao diện, để test được.
 */
import { WD_STEP_BY_KEY, type WdStage } from './wdFlow.ts';

export interface OpenStepLike {
  record_id: number;
  step_key: string;
  pending_at: string;
  started_at: string | null;
}

const DAY_MS = 86_400_000;

/** Số ngày bước đã chờ tính từ lúc được đánh dấu (làm tròn xuống, không âm); null nếu không có mốc. */
export function waitDays(startedAt: string | null | undefined, now: Date): number | null {
  if (!startedAt) return null;
  const t = new Date(startedAt).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / DAY_MS));
}

export interface StepStat {
  key: string;
  people: number;
  avgDays: number | null;
  maxDays: number | null;
}

/** Mỗi bước có bao nhiêu hồ sơ đang chờ, chờ trung bình / lâu nhất bao nhiêu ngày. Bước nhiều người nhất đứng đầu. */
export function stepStats(open: readonly OpenStepLike[], now: Date): StepStat[] {
  const by = new Map<string, { people: Set<number>; days: number[] }>();
  for (const o of open) {
    if (!WD_STEP_BY_KEY[o.step_key]) continue;
    const g = by.get(o.step_key) || { people: new Set<number>(), days: [] };
    g.people.add(o.record_id);
    const d = waitDays(o.started_at, now);
    if (d !== null) g.days.push(d);
    by.set(o.step_key, g);
  }
  return [...by.entries()]
    .map(([key, g]) => ({
      key,
      people: g.people.size,
      avgDays: g.days.length ? Math.round(g.days.reduce((a, b) => a + b, 0) / g.days.length) : null,
      maxDays: g.days.length ? Math.max(...g.days) : null,
    }))
    .sort((a, b) => b.people - a.people || WD_STEP_BY_KEY[a.key].ord - WD_STEP_BY_KEY[b.key].ord);
}

/** Mỗi giai đoạn có bao nhiêu hồ sơ khác nhau đang có bước mở. */
export function stageCounts(open: readonly OpenStepLike[]): Record<WdStage['id'], number> {
  const sets: Record<number, Set<number>> = { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set() };
  for (const o of open) {
    const def = WD_STEP_BY_KEY[o.step_key];
    if (def) sets[def.stage].add(o.record_id);
  }
  return { 1: sets[1].size, 2: sets[2].size, 3: sets[3].size, 4: sets[4].size };
}

export interface StepStatusLike {
  record_id: number;
  step_key: string;
  status: string;
}

export interface StageBreakdown {
  /** Hồ sơ có ít nhất một bước của giai đoạn đang In-Progress. */
  inProgress: number;
  /** Hồ sơ đã xử lý xong mọi bước của giai đoạn (Done hoặc Cut-off), có ít nhất một bước Done. */
  done: number;
  /** Hồ sơ mà mọi bước của giai đoạn đều Cut-off. */
  cutOff: number;
}

/**
 * Mỗi giai đoạn: bao nhiêu hồ sơ In-Progress / Done / Cut-off (mỗi hồ sơ tính một trạng thái cho mỗi giai đoạn).
 * Hồ sơ mới đánh dấu một phần, không còn bước mở và chưa xong hết giai đoạn thì chưa tính vào cột nào.
 */
export function stageBreakdown(rows: readonly StepStatusLike[]): Record<WdStage['id'], StageBreakdown> {
  const need: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const def of Object.values(WD_STEP_BY_KEY)) need[def.stage] += 1;
  const per = new Map<string, { open: number; done: number; cut: number }>();
  for (const r of rows) {
    const def = WD_STEP_BY_KEY[r.step_key];
    if (!def) continue;
    const k = `${r.record_id}|${def.stage}`;
    const g = per.get(k) || { open: 0, done: 0, cut: 0 };
    if (r.status === 'In-Progress') g.open += 1;
    else if (r.status === 'Done') g.done += 1;
    else if (r.status === 'Cut-off') g.cut += 1;
    per.set(k, g);
  }
  const out: Record<number, StageBreakdown> = {
    1: { inProgress: 0, done: 0, cutOff: 0 }, 2: { inProgress: 0, done: 0, cutOff: 0 },
    3: { inProgress: 0, done: 0, cutOff: 0 }, 4: { inProgress: 0, done: 0, cutOff: 0 },
  };
  for (const [k, g] of per) {
    const stage = Number(k.split('|')[1]);
    if (g.open > 0) out[stage].inProgress += 1;
    else if (g.done + g.cut === need[stage]) {
      if (g.done > 0) out[stage].done += 1;
      else out[stage].cutOff += 1;
    }
  }
  return out as Record<WdStage['id'], StageBreakdown>;
}

export const NO_ASSIGNEE ='Chưa gán người xử lý';

/** Gom tên người: cùng một tên gõ khác hoa/thường hoặc khoảng trắng thì tính một người. Trống = chưa gán. */
export function canonicalAssignee(name: string, seen: Map<string, string>): string {
  const raw = (name || '').replace(/\s+/g, ' ').trim();
  if (!raw) return NO_ASSIGNEE;
  const lower = raw.toLowerCase();
  if (!seen.has(lower)) seen.set(lower, raw);
  return seen.get(lower) as string;
}

// Kỳ lương: từ 26 tháng trước đến 25 tháng này. Khóa 'YYYY-MM' là tháng trả lương (2026-12 = 26/11 → 25/12).
/** Nhận YYYY-MM-DD hoặc DD/MM/YYYY (dạng hiển thị); không đọc được thì trả ''. */
export function payPeriodOf(date: string): string {
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(date);
  const [y, m, d] = dmy ? [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])] : date.slice(0, 10).split('-').map(Number);
  if (!Number.isFinite(Date.UTC(y, m - 1, d))) return '';
  return new Date(Date.UTC(y, m - 1 + (d >= 26 ? 1 : 0), 1)).toISOString().slice(0, 7);
}
export function payPeriodStart(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 2, 26)).toISOString().slice(0, 10);
}
export function currentPayPeriod(now: Date = new Date()): string {
  return payPeriodOf(new Date(now.getTime() + 7 * 3600e3).toISOString()); // giờ Việt Nam
}
export function payPeriodLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  const prev = m === 1 ? 12 : m - 1;
  return `T${m}/${y} (26/${String(prev).padStart(2, '0')} – 25/${String(m).padStart(2, '0')})`;
}
/** Hồ sơ có thuộc kỳ đang xem không. Kỳ hiện tại gồm cả ngày OB sau kỳ và hồ sơ chưa có ngày OB, để không ai bị lọt. */
export function inPayPeriod(obDate: string, key: string, current: string): boolean {
  if (!key) return true;
  const p = obDate ? payPeriodOf(obDate) : '';
  if (!p) return key === current;
  return key === current ? p >= key : p === key;
}

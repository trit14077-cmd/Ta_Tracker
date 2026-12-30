// Cảnh báo sắp đến hạn / quá hạn ở Tổng quan › Việc hôm nay: WD đang làm, hồ sơ nhân sự thiếu, ứng viên thiếu kết quả hoặc thông tin.
// Hàm thuần, test ở tests/frontend/dueAlertsCalc.test.ts.
import { currentPayPeriod, payPeriodOf } from '../../../shared/wdTracking.ts';
import { addDays } from './overviewCalc.ts';

export type DueLevel = 'late' | 'soon' | 'open';
export interface DueItem {
  id: number; code: string; name: string; pic: string; level: DueLevel;
  /** Hạn (YYYY-MM-DD), '' = không có hạn. */
  due: string;
  /** Các nhãn cần dịch, vd "Chưa có kết quả R1". */
  notes: string[];
  /** Dữ liệu hiện nguyên văn, vd tên bước WD. */
  detail: string;
}
export interface WdDueItem extends DueItem { period: string }

interface Person { id: number; candidate_code: string; full_name: string; pic: string | null }
export interface WdDueRow extends Person { ob_date: string | null; wd_step: string | null; wd_deadline: string | null }
export interface HrDueRow extends Person { ob_date: string | null; missing: number }
export interface ResultRow extends Person {
  r1_date: string | null; r1_status: string | null; r2_date: string | null; r2_status: string | null; ob_date: string | null; ob_status: string | null;
}
export interface InfoRow extends Person { cv_link: string | null; source: string | null }

/** Còn từ 0 đến 3 ngày là "sắp đến hạn". */
export const SOON_DAYS = 3;
/** Giống chuông nhắc giấy tờ (0085): chỉ nhắc người OB từ 01/12/2026, hạn bổ sung = ngày OB + 7. */
export const HR_FROM = '2026-12-01';
export const HR_DUE_DAYS = 7;
/** Lịch quá 90 ngày thì coi là hồ sơ treo (khối Hồ sơ kẹt), không nhắc nhập kết quả ở đây. */
export const RESULT_DAYS = 90;
/** Cùng khoảng với khối "Hồ sơ mới thiếu CV hoặc nguồn" (0103). */
export const INFO_DAYS = 30;

export function levelOf(due: string, today: string): DueLevel {
  if (!due) return 'open';
  return due < today ? 'late' : due <= addDays(today, SOON_DAYS) ? 'soon' : 'open';
}
const iso = (v: string | null) => String(v ?? '').slice(0, 10);
const txt = (v: string | null) => String(v ?? '').trim();
const who = (r: Person) => ({ id: Number(r.id), code: r.candidate_code || '', name: r.full_name || '', pic: txt(r.pic) });
const RANK: Record<DueLevel, number> = { late: 0, soon: 1, open: 2 };
const byUrgency = (a: DueItem, b: DueItem) =>
  RANK[a.level] - RANK[b.level] || (a.due || '9').localeCompare(b.due || '9') || a.id - b.id;

/** Kỳ hiện tại gồm cả người OB sau kỳ và người chưa có ngày OB, giống inPayPeriod() của tab Follow WD. */
export function wdItems(rows: readonly WdDueRow[], today: string, now: string = currentPayPeriod()): WdDueItem[] {
  return rows.map((r) => {
    const p = r.ob_date ? payPeriodOf(iso(r.ob_date)) : '';
    const due = iso(r.wd_deadline);
    return { ...who(r), due, level: levelOf(due, today), notes: [], detail: txt(r.wd_step), period: !p || p > now ? now : p };
  }).sort(byUrgency);
}
/** Số hồ sơ theo kỳ lương, kỳ mới trước; kỳ hiện tại luôn có. */
export function wdPeriods(items: readonly WdDueItem[], now: string = currentPayPeriod()): { key: string; n: number }[] {
  const m = new Map<string, number>([[now, 0]]);
  for (const x of items) m.set(x.period, (m.get(x.period) ?? 0) + 1);
  return [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.key.localeCompare(a.key));
}

/** Người đã Joined, OB từ HR_FROM, chưa nghỉ, còn thiếu trường bắt buộc. */
export function hrItems(rows: readonly HrDueRow[], left: ReadonlySet<number>, today: string): (DueItem & { missing: number })[] {
  return rows.filter((r) => r.missing > 0 && iso(r.ob_date) >= HR_FROM && !left.has(Number(r.id))).map((r) => {
    const due = addDays(iso(r.ob_date), HR_DUE_DAYS);
    return { ...who(r), due, level: levelOf(due, today), notes: [], detail: '', missing: r.missing };
  }).sort(byUrgency);
}

/** Vòng gần nhất đã qua ngày mà kết quả trống hoặc Pending; '' = không thiếu. */
export function missingResult(r: ResultRow, today: string): { round: '' | 'R1' | 'R2' | 'OB'; date: string } {
  const round = iso(r.ob_date) || txt(r.ob_status) ? 'OB' : iso(r.r2_date) || txt(r.r2_status) ? 'R2' : 'R1';
  const [date, status] = round === 'OB' ? [iso(r.ob_date), txt(r.ob_status)] : round === 'R2' ? [iso(r.r2_date), txt(r.r2_status)] : [iso(r.r1_date), txt(r.r1_status)];
  const wait = !!date && date < today && date >= addDays(today, -RESULT_DAYS) && (!status || status === 'Pending');
  return wait ? { round, date } : { round: '', date: '' };
}
/** Một người thiếu cả kết quả lẫn thông tin chỉ tính một lần. */
export function candidateItems(results: readonly ResultRow[], infos: readonly InfoRow[], today: string): DueItem[] {
  const m = new Map<number, DueItem>();
  for (const r of results) {
    const { round, date } = missingResult(r, today);
    if (round) m.set(Number(r.id), { ...who(r), due: date, level: 'late', notes: [`Chưa có kết quả ${round}`], detail: '' });
  }
  for (const r of infos) {
    const notes = [...(txt(r.cv_link) ? [] : ['Thiếu CV']), ...(txt(r.source) ? [] : ['Thiếu nguồn'])];
    if (!notes.length) continue;
    const old = m.get(Number(r.id));
    if (old) old.notes.push(...notes);
    else m.set(Number(r.id), { ...who(r), due: '', level: 'open', notes, detail: '' });
  }
  return [...m.values()].sort(byUrgency);
}

export interface PicGroup<T extends DueItem> { pic: string; late: number; soon: number; items: T[] }
/** Gom theo TA: nhiều việc quá hạn đứng trước, rồi đến tổng số. */
export function byPic<T extends DueItem>(items: readonly T[]): PicGroup<T>[] {
  const m = new Map<string, PicGroup<T>>();
  for (const x of items) {
    const g = m.get(x.pic) ?? { pic: x.pic, late: 0, soon: 0, items: [] };
    g.items.push(x);
    if (x.level !== 'open') g[x.level]++;
    m.set(x.pic, g);
  }
  return [...m.values()].sort((a, b) => b.late - a.late || b.items.length - a.items.length || a.pic.localeCompare(b.pic, 'vi', { numeric: true }));
}

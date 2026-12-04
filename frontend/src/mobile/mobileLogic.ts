// Task 37: giao diện điện thoại riêng (không phải bản máy tính co lại).
// File này chỉ chứa phần tính toán thuần (không React, không supabase) để test được.

export type UiPref = 'auto' | 'mobile' | 'desktop';
export type UiKind = 'mobile' | 'desktop';

/**
 * Tự chuyển sang bản điện thoại cho màn hẹp (dưới 768px). Bật từ PR 5/5 của task 37 (đủ màn cho TA và Admin).
 * Muốn tắt nhanh: đặt false – khi đó chỉ link có ?ui=mobile mới mở bản điện thoại.
 */
export const MOBILE_AUTO = true;

export const UI_PREF_KEY = 'ta_ui_mode';
export const NARROW_QUERY = '(max-width: 767px)';

export function normalizePref(v: unknown): UiPref {
  return v === 'mobile' || v === 'desktop' ? v : 'auto';
}

/** ?ui=mobile | ?ui=desktop | ?ui=auto trên link ghi đè lựa chọn đã lưu. */
export function prefFromSearch(search: string): UiPref | null {
  const v = new URLSearchParams(search).get('ui');
  return v === 'mobile' || v === 'desktop' || v === 'auto' ? v : null;
}

/** Bản điện thoại chỉ dùng cho màn hẹp; màn rộng luôn là bản máy tính. */
export function pickUi(isNarrow: boolean, pref: UiPref, autoOn = MOBILE_AUTO): UiKind {
  if (!isNarrow || pref === 'desktop') return 'desktop';
  if (pref === 'mobile') return 'mobile';
  return autoOn ? 'mobile' : 'desktop';
}

// ---- Thanh điều hướng dưới (5 mục)
export type MobileTab = 'home' | 'admin_home' | 'search' | 'add' | 'approvals' | 'calendar' | 'notifications';

export function mobileTabs(role: 'admin' | 'pic'): MobileTab[] {
  return role === 'admin'
    ? ['admin_home', 'search', 'approvals', 'calendar', 'notifications']
    : ['home', 'search', 'add', 'calendar', 'notifications'];
}

// ---- Trang chủ TA: "Việc hôm nay"
export interface HomeTaskIn {
  id: number;
  title: string;
  due: string;
  due_time: string;
  status: 'open' | 'done';
  candidate_id: number;
  candidate_code: string;
  full_name: string;
}
export interface HomeEventIn {
  id: string;
  kind: string;
  title: string;
  date: string;
  time: string;
  done: boolean;
  candidate_id: number;
  candidate_code: string;
  full_name: string;
}
export interface TodayItem {
  key: string;
  kind: 'task' | 'interview';
  late: boolean;
  /** ngày (yyyy-mm-dd) của việc quá hạn, giờ (hh:mm) của việc hôm nay, '' nếu không có giờ */
  when: string;
  title: string;
  candidate_id: number;
  candidate_code: string;
  full_name: string;
  task_id?: number;
}

const INTERVIEW_KINDS = new Set(['r1', 'r2', 'interview']);

/** Việc quá hạn trước (cũ nhất trước), rồi việc + lịch phỏng vấn hôm nay theo giờ (không giờ xếp cuối). */
export function buildToday(tasks: HomeTaskIn[], events: HomeEventIn[], today: string): { items: TodayItem[]; today: number; late: number } {
  const late: TodayItem[] = [];
  const now: TodayItem[] = [];
  for (const k of tasks) {
    if (k.status === 'done' || !k.due || k.due > today) continue;
    const base = { kind: 'task' as const, title: k.title, candidate_id: k.candidate_id, candidate_code: k.candidate_code, full_name: k.full_name, task_id: k.id };
    if (k.due < today) late.push({ ...base, key: `t${k.id}`, late: true, when: k.due });
    else now.push({ ...base, key: `t${k.id}`, late: false, when: (k.due_time || '').slice(0, 5) });
  }
  for (const e of events) {
    if (e.done || e.date !== today || !INTERVIEW_KINDS.has(e.kind)) continue;
    now.push({ key: `e${e.id}`, kind: 'interview', late: false, when: (e.time || '').slice(0, 5), title: e.title, candidate_id: e.candidate_id, candidate_code: e.candidate_code, full_name: e.full_name });
  }
  late.sort((a, b) => a.when.localeCompare(b.when));
  now.sort((a, b) => (a.when || '99:99').localeCompare(b.when || '99:99'));
  return { items: [...late, ...now], today: now.length, late: late.length };
}

/** "Hôm qua" / "dd/mm" cho việc quá hạn. */
export function lateLabel(due: string, today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  if (d.toISOString().slice(0, 10) === due) return 'Hôm qua';
  return `${due.slice(8, 10)}/${due.slice(5, 7)}`;
}

const WEEKDAY_VI = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const WEEKDAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** "Thứ Sáu, 04/12/2026" (tiếng Anh: "Friday, 04/12/2026") */
export function longDate(iso: string, lang: 'vi' | 'en' = 'vi'): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const wd = (lang === 'en' ? WEEKDAY_EN : WEEKDAY_VI)[d.getUTCDay()];
  return `${wd}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** Chữ cái đầu của tên gọi (từ cuối) cho ô tròn đại diện. */
export function initial(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return (w[w.length - 1]?.[0] || '?').toUpperCase();
}

/** Tên gọi: từ cuối của họ tên ("Nguyễn Thị Lan" → "Lan"). */
export function callName(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return w[w.length - 1] || '';
}

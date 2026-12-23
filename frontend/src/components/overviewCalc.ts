// Phần tính số của tab "Tổng quan" (task 34), tách khỏi OverviewHome.tsx để test được (tests/frontend/overviewCalc.test.ts).
// Chỉ có hàm thuần: không gọi service, không đọc giờ máy (trừ localIso). Không import services/* (kéo theo supabase,
// typecheck gốc không có import.meta.env); kiểu dữ liệu khai báo tối thiểu và để generic để TaskItem/CalendarEvent đi qua nguyên vẹn.
import { defaultWeek, totalsForWeek, type FfmPosition } from '../../../shared/ffm.ts';
import { STUCK_STATE_LABEL, type StuckItem } from '../../../shared/stuckRules.ts';

export type TaskFilter = 'all' | 'late' | 'today' | 'next';
export type TaskStatus = Exclude<TaskFilter, 'all'>;

/** Phần tối thiểu của TaskItem / CalendarEvent / AlertsData (services/opsService.ts) mà trang Tổng quan dùng. */
export interface TaskLike { due: string; due_time: string }
export type EventKind = 'task' | 'interview' | 'r1' | 'r2' | 'ob' | 'event';
export interface EventLike { kind: EventKind; date: string; time: string }
export interface AlertsLike<C> { missing_docs: (C & { detail: string })[]; passed_no_hr: C[] }

/* ---------- ngày dạng 'YYYY-MM-DD' (tính bằng UTC để không lệch múi giờ) ---------- */
export const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
};
export const mondayOf = (iso: string) => addDays(iso, -((toDate(iso).getUTCDay() + 6) % 7));
export const ddmm = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
export const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
/** Ngày hôm nay theo giờ máy người dùng. */
export const localIso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const isInterview = (k: EventKind) => k === 'r1' || k === 'r2' || k === 'interview';

/* ---------- FFM theo kho ---------- */
export interface SiteRow { site: string; request: number; actual: number; gap: number; ffmRq: number | null }

/** Gom FFM theo kho ở tuần mặc định (hoặc `week` khi chỉ đưa vào một phần vị trí mà vẫn cần đúng tuần chung); bỏ kho không có Request; kho FFM/RQ thấp nhất lên đầu. */
export function buildFfmSites(positions: FfmPosition[], now: Date = new Date(), week: string | null = defaultWeek(positions, now)): { sites: SiteRow[]; week: string | null } {
  if (!week) return { sites: [], week: null };
  const bySite = new Map<string, FfmPosition[]>();
  for (const p of positions) {
    const list = bySite.get(p.site) || [];
    list.push(p);
    bySite.set(p.site, list);
  }
  const sites = [...bySite.entries()]
    .map(([site, list]) => {
      const t = totalsForWeek(list, week);
      return { site, request: t.request, actual: t.actual, gap: t.gap, ffmRq: t.ffmRq };
    })
    .filter((r) => r.request > 0)
    .sort((a, b) => (a.ffmRq ?? 0) - (b.ffmRq ?? 0));
  return { sites, week };
}

/* ---------- các ô "Chờ bạn xử lý" ---------- */
/** Yêu cầu mã ghế đã gửi / đã xác nhận nhưng chưa cấp mã. TA chỉ đếm yêu cầu của mình; admin và chế độ Cả team đếm hết. */
export function countSeatOpen(
  seats: { status: string; owner_id: string }[],
  opts: { team: boolean; isAdmin: boolean; userId: string },
): number {
  return seats.filter((s) => (s.status === 'gui' || s.status === 'xac_nhan') && (opts.team || opts.isAdmin || s.owner_id === opts.userId)).length;
}

export const countDropdownPending = (rows: { status: string }[]) => rows.filter((r) => r.status === 'pending').length;

/** Số hồ sơ (không phải số bước) còn bước WD đang làm. */
export const countWdOpen = (steps: { record_id: number }[]) => new Set(steps.map((s) => s.record_id)).size;

/* ---------- toàn bộ số hiển thị ---------- */
export interface OverviewInput<T extends TaskLike, E extends EventLike, C> {
  today: string;
  tasks: T[];
  events: E[];
  alerts: AlertsLike<C> | null;
  /** Task 28: hồ sơ kẹt quá ngưỡng (stuck_summary.items, kẹt lâu nhất trước) + tổng số (danh sách tối đa 30). */
  stuckItems?: StuckItem[];
  stuckCount?: number;
}

export interface DayBar { d: string; r1: number; r2: number; ob: number }

export function taskStatus(k: Pick<TaskLike, 'due'>, today: string): TaskStatus {
  return k.due && k.due < today ? 'late' : k.due === today ? 'today' : 'next';
}

export function buildOverview<T extends TaskLike, E extends EventLike, C>(data: OverviewInput<T, E, C>) {
  const { today } = data;
  const in7 = addDays(today, 7);
  const status = (k: T) => taskStatus(k, today);
  const tasks = [...data.tasks].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.due_time || '').localeCompare(b.due_time || ''));
  const counts = { all: tasks.length, late: 0, today: 0, next: 0 };
  for (const k of tasks) counts[status(k)] += 1;
  const evToday = data.events.filter((e) => e.date === today && e.kind !== 'task').sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const interviewsToday = evToday.filter((e) => isInterview(e.kind));
  const obSoon = data.events.filter((e) => e.kind === 'ob' && e.date >= today && e.date <= in7);
  const from = mondayOf(today);
  const days = Array.from({ length: 14 }, (_, i) => addDays(from, i)).filter((d) => {
    const w = toDate(d).getUTCDay();
    return w !== 0 && w !== 6;
  });
  const bars: DayBar[] = days.map((d) => {
    const ev = data.events.filter((e) => e.date === d);
    return {
      d,
      r1: ev.filter((e) => e.kind === 'r1').length,
      r2: ev.filter((e) => e.kind === 'r2' || e.kind === 'interview').length,
      ob: ev.filter((e) => e.kind === 'ob').length,
    };
  });
  const maxBar = Math.max(1, ...bars.map((b) => b.r1 + b.r2 + b.ob));
  const byRule = (data.stuckItems || []).map((c) => ({
    candidate_id: c.candidate_id,
    candidate_code: c.candidate_code,
    full_name: c.full_name,
    why: `Kẹt ở bước ${STUCK_STATE_LABEL[c.state] || c.state}`,
    detail: `${c.days} ngày`,
  }));
  const fromAlerts = [
    ...(data.alerts?.missing_docs || []).map((c) => ({ ...c, why: 'Offer còn thiếu giấy tờ', detail: c.detail })),
    ...(data.alerts?.passed_no_hr || []).map((c) => ({ ...c, why: 'Đạt R2, chưa có thông tin nhân sự', detail: '' })),
  ];
  // kẹt bước (lâu nhất trước) rồi tới hồ sơ thiếu giấy tờ / thiếu thông tin nhân sự
  const stuck = [...byRule, ...fromAlerts] as ((typeof fromAlerts)[number] | (typeof byRule)[number])[];
  const stuckTotal = (data.stuckCount ?? byRule.length) + fromAlerts.length;
  return { today, status, tasks, counts, evToday, interviewsToday, obSoon, bars, maxBar, stuck, stuckTotal };
}

/** Lọc danh sách việc theo tab Tất cả / Quá hạn / Hôm nay / Sắp tới, tối đa `limit` dòng. */
export function filterTasks<T extends TaskLike>(view: { tasks: T[]; status: (k: T) => TaskStatus }, filter: TaskFilter, limit = 8): T[] {
  return view.tasks.filter((k) => filter === 'all' || view.status(k) === filter).slice(0, limit);
}

// Tab "Tổng quan" (task 34): trang mở đầu sau khi đăng nhập. TA thấy việc hôm nay / quá hạn, lịch phỏng vấn và OB,
// hồ sơ đang kẹt; Admin chuyển "Của tôi / Cả team" để xem số cả team. Chỉ đọc dữ liệu có sẵn (RPC list_tasks,
// calendar_range, alerts; bảng seat_requests, dropdown_requests, candidate_wd_steps, ffm_positions), không thêm bảng mới.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, CheckCircle2, ClipboardCheck, Armchair, ListFilter, RefreshCw } from 'lucide-react';
import { useLang } from '../i18n.tsx';
import type { UserProfile } from '../services/authService.ts';
import { opsService, type AlertsData, type CalendarEvent, type TaskItem } from '../services/opsService.ts';
import { seatService } from '../services/seatService.ts';
import { adminService } from '../services/adminService.ts';
import { wdService } from '../services/wdService.ts';
import { ffmService } from '../services/ffmService.ts';
import { defaultWeek, totalsForWeek, type FfmPosition } from '../../../shared/ffm.ts';
import { greetingByHour } from './LoginScreen.tsx';
import buildingUrl from '../assets/supra-building.jpg';

export type OverviewTarget = 'tasks' | 'calendar' | 'ffm' | 'seat_codes' | 'droplist' | 'follow_wd';

interface Props {
  user: UserProfile;
  onNavigate: (tab: OverviewTarget) => void;
  onOpenCandidate: (id: number) => void;
}

type Scope = 'mine' | 'team';
type TaskFilter = 'all' | 'late' | 'today' | 'next';

/* ---------- ngày dạng 'YYYY-MM-DD' (theo ngày server rr_today, tính bằng UTC để không lệch múi giờ) ---------- */
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
};
const mondayOf = (iso: string) => addDays(iso, -((toDate(iso).getUTCDay() + 6) % 7));
const ddmm = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const localIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const isInterview = (k: CalendarEvent['kind']) => k === 'r1' || k === 'r2' || k === 'interview';

interface SiteRow { site: string; request: number; actual: number; gap: number; ffmRq: number | null }

interface Data {
  today: string;
  tasks: TaskItem[];
  events: CalendarEvent[];
  alerts: AlertsData | null;
  seatOpen: number;
  ddPending: number;
  wdOpen: number;
  sites: SiteRow[];
  ffmWeek: string | null;
}

async function loadFfmSites(): Promise<{ sites: SiteRow[]; week: string | null }> {
  const years = await ffmService.years();
  if (!years.length) return { sites: [], week: null };
  const { positions } = await ffmService.load(years[0]);
  const week = defaultWeek(positions);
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

const settled = <T,>(r: PromiseSettledResult<T>, fallback: T): T => (r.status === 'fulfilled' ? r.value : fallback);

export const OverviewHome: React.FC<Props> = ({ user, onNavigate, onOpenCandidate }) => {
  const { t } = useLang();
  const isAdmin = user.role === 'admin';
  const [scope, setScope] = useState<Scope>('mine');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyTask, setBusyTask] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const team = scope === 'team';
    const base = localIso();
    const from = mondayOf(base);
    const [tasksR, teamLateR, calR, alertsR, seatR, ddR, wdR, ffmR] = await Promise.allSettled([
      opsService.listTasks(team ? 'upcoming' : 'mine'),
      team ? opsService.listTasks('overdue') : Promise.resolve({ tasks: [] as TaskItem[], today: '' }),
      opsService.getCalendar(from, addDays(from, 13), team ? '' : isAdmin ? user.pic_code || '' : ''),
      opsService.getAlerts(),
      seatService.list(),
      isAdmin ? adminService.listDropdownRequests() : Promise.resolve([]),
      wdService.openSteps(),
      loadFfmSites(),
    ]);
    if (tasksR.status === 'rejected' && calR.status === 'rejected') {
      setError('Không tải được dữ liệu tổng quan.');
    }
    const tasksRes = settled(tasksR, { tasks: [] as TaskItem[], today: '' });
    const late = settled(teamLateR, { tasks: [] as TaskItem[], today: '' }).tasks;
    const seats = settled(seatR, []);
    const ffm = settled(ffmR, { sites: [] as SiteRow[], week: null as string | null });
    setData({
      today: tasksRes.today || base,
      tasks: [...late, ...tasksRes.tasks].filter((k) => k.status !== 'done'),
      events: settled(calR, { events: [] as CalendarEvent[], truncated: false }).events,
      alerts: settled(alertsR, null),
      seatOpen: seats.filter((s) => (s.status === 'gui' || s.status === 'xac_nhan') && (team || isAdmin || s.owner_id === user.id)).length,
      ddPending: settled(ddR, []).filter((r) => r.status === 'pending').length,
      wdOpen: new Set(settled(wdR, []).map((s) => s.record_id)).size,
      sites: ffm.sites,
      ffmWeek: ffm.week,
    });
    setLoading(false);
  }, [scope, isAdmin, user.pic_code, user.id]);

  useEffect(() => {
    load();
  }, [load]);

  const view = useMemo(() => {
    if (!data) return null;
    const { today } = data;
    const in7 = addDays(today, 7);
    const status = (k: TaskItem): Exclude<TaskFilter, 'all'> => (k.due && k.due < today ? 'late' : k.due === today ? 'today' : 'next');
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
    const bars = days.map((d) => {
      const ev = data.events.filter((e) => e.date === d);
      return {
        d,
        r1: ev.filter((e) => e.kind === 'r1').length,
        r2: ev.filter((e) => e.kind === 'r2' || e.kind === 'interview').length,
        ob: ev.filter((e) => e.kind === 'ob').length,
      };
    });
    const maxBar = Math.max(1, ...bars.map((b) => b.r1 + b.r2 + b.ob));
    const stuck = [
      ...(data.alerts?.missing_docs || []).map((c) => ({ ...c, why: 'Offer còn thiếu giấy tờ', detail: c.detail })),
      ...(data.alerts?.passed_no_hr || []).map((c) => ({ ...c, why: 'Đạt R2, chưa có thông tin nhân sự', detail: '' })),
    ];
    return { today, status, tasks, counts, evToday, interviewsToday, obSoon, bars, maxBar, stuck };
  }, [data]);

  const markDone = async (k: TaskItem) => {
    setBusyTask(k.id);
    try {
      await opsService.updateTask(k.id, { status: 'done' });
      setData((d) => (d ? { ...d, tasks: d.tasks.filter((x) => x.id !== k.id) } : d));
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Không lưu được công việc.');
    } finally {
      setBusyTask(null);
    }
  };

  const card = 'rounded-2xl border border-[#E5E9F3] bg-white p-5 min-w-0';
  const linkBtn = 'inline-flex items-center gap-1 text-[13px] font-semibold text-[#1C2E8C] hover:underline';

  const pending = data
    ? [
        { key: 'dd', show: isAdmin && data.ddPending > 0, n: data.ddPending, title: 'Đề xuất Drop-list chờ duyệt', icon: ListFilter, go: 'droplist' as const },
        { key: 'seat', show: data.seatOpen > 0, n: data.seatOpen, title: 'Yêu cầu mã ghế chưa cấp mã', icon: Armchair, go: 'seat_codes' as const },
        { key: 'wd', show: data.wdOpen > 0, n: data.wdOpen, title: 'Hồ sơ còn bước WD đang làm', icon: ClipboardCheck, go: 'follow_wd' as const },
      ].filter((p) => p.show)
    : [];

  const TABS: { key: TaskFilter; label: string }[] = [
    { key: 'all', label: 'Tất cả' },
    { key: 'late', label: 'Quá hạn' },
    { key: 'today', label: 'Hôm nay' },
    { key: 'next', label: 'Sắp tới' },
  ];
  const BADGE: Record<Exclude<TaskFilter, 'all'>, { label: string; cls: string }> = {
    late: { label: 'Quá hạn', cls: 'bg-red-50 text-red-800' },
    today: { label: 'Hôm nay', cls: 'bg-[#E6ECFB] text-[#1C2E8C]' },
    next: { label: 'Sắp tới', cls: 'bg-slate-100 text-slate-700' },
  };
  const shownTasks = view ? view.tasks.filter((k) => filter === 'all' || view.status(k) === filter).slice(0, 8) : [];

  return (
    <div className="space-y-5 text-[#0F1A3D]">
      {/* ---------- Đầu trang: lời chào, ô số, lịch 2 tuần, việc chờ xử lý ---------- */}
      <section
        className="rounded-[20px] p-5 md:p-7 text-white bg-cover bg-[center_30%] flex flex-wrap gap-5"
        style={{ backgroundImage: `linear-gradient(90deg, rgba(11,23,71,.94) 0%, rgba(11,23,71,.80) 50%, rgba(11,23,71,.45) 100%), url(${buildingUrl})` }}
      >
        <div className="flex-[3_1_520px] min-w-0 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl md:text-[32px] font-extrabold leading-tight tracking-[-0.02em]">
                <span>{t(greetingByHour(new Date()))}</span>
                <span data-no-i18n>, {user.full_name || user.username}</span>
              </h2>
              <p className="mt-1.5 text-sm text-[#C9D3EE]">
                <span data-no-i18n>{WEEKDAY[new Date().getDay()]} {ddmm(localIso())}/{localIso().slice(0, 4)}</span>
                {view && view.counts.late > 0 && (
                  <>
                    <span> · </span>
                    <span className="font-semibold text-[#FFC49A]" data-no-i18n>{view.counts.late}</span>
                    <span> </span>
                    <span>việc quá hạn cần xử lý trước</span>
                  </>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isAdmin && (
                <div role="group" aria-label="Phạm vi số liệu" className="flex rounded-full border border-white/25 bg-white/15 p-1 text-xs font-bold">
                  {(['mine', 'team'] as Scope[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={scope === s}
                      onClick={() => setScope(s)}
                      className={`h-8 rounded-full px-3.5 transition ${scope === s ? 'bg-white text-[#0B1747]' : 'text-white hover:bg-white/10'}`}
                    >
                      {s === 'mine' ? 'Của tôi' : 'Cả team'}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={load}
                aria-label="Tải lại"
                title="Tải lại"
                className="h-10 w-10 rounded-full border border-white/25 bg-white/15 flex items-center justify-center hover:bg-white/25"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {[
              { label: 'Việc hôm nay', value: view?.counts.today, sub: 'Việc đang mở', subN: view?.counts.all, tone: 'text-white', go: 'tasks' as const },
              { label: 'Quá hạn', value: view?.counts.late, sub: 'Cần xử lý trước', subN: undefined, tone: 'text-[#FFB27A]', go: 'tasks' as const },
              { label: 'Phỏng vấn hôm nay', value: view?.interviewsToday.length, sub: 'Xem lịch', subN: undefined, tone: 'text-white', go: 'calendar' as const },
              { label: 'Sắp OB (7 ngày)', value: view?.obSoon.length, sub: 'Xem lịch', subN: undefined, tone: 'text-white', go: 'calendar' as const },
            ].map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => onNavigate(s.go)}
                className="text-left rounded-2xl border border-white/20 bg-white/10 px-4 py-3.5 hover:bg-white/15 transition"
              >
                <span className="block text-xs font-medium text-[#D5DCF0]">{s.label}</span>
                <span className={`mt-1.5 block text-3xl font-extrabold leading-none ${s.tone}`} data-no-i18n>{s.value ?? '–'}</span>
                <span className="mt-1.5 flex gap-1 text-[11.5px] text-[#B9C6EA]">
                  <span>{s.sub}</span>
                  {s.subN !== undefined && <span data-no-i18n>: {s.subN}</span>}
                </span>
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-white/20 bg-white/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-bold">{scope === 'team' ? 'Lịch 2 tuần của cả team' : 'Lịch 2 tuần của tôi'}</span>
              <div className="flex flex-wrap gap-3.5 text-[11.5px] text-[#D5DCF0]">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#8FB4FF]" />Phỏng vấn R1</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#D5DCF0]" />Phỏng vấn R2</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#F2A766]" />Onboard</span>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-10 gap-1.5 md:gap-2 items-end h-32" data-no-i18n>
              {(view?.bars || []).map((b) => {
                const isToday = b.d === view?.today;
                const h = (n: number) => `${(n / (view?.maxBar || 1)) * 96}px`;
                return (
                  <div key={b.d} className="flex h-full flex-col justify-end" title={`${ddmm(b.d)}: R1 ${b.r1} · R2 ${b.r2} · OB ${b.ob}`}>
                    <div className="flex flex-col overflow-hidden rounded-[3px]" style={{ outline: isToday ? '2px solid #fff' : undefined }}>
                      <div className="bg-[#F2A766]" style={{ height: h(b.ob) }} />
                      <div className="bg-[#D5DCF0]" style={{ height: h(b.r2) }} />
                      <div className={isToday ? 'bg-[#B9D0FF]' : 'bg-[#8FB4FF]'} style={{ height: h(b.r1) }} />
                    </div>
                    <span className={`mt-1.5 text-center text-[11px] ${isToday ? 'font-bold text-white' : 'text-[#B9C6EA]'}`}>
                      {WEEKDAY[toDate(b.d).getUTCDay()]} {ddmm(b.d).slice(0, 2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <aside className="flex-[2_1_300px] min-w-0 rounded-2xl bg-white/95 p-4 md:p-5 text-[#0F1A3D] flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-bold">Chờ bạn xử lý</h3>
            {pending.length > 0 && <span className="rounded-full bg-[#FDEBDD] px-2.5 py-0.5 text-xs font-bold text-[#8A3E0B]" data-no-i18n>{pending.length}</span>}
          </div>
          {pending.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center text-sm text-[#56607F]">
              <CheckCircle2 className="h-8 w-8 text-[#8FA0C8]" />
              <span>{loading ? 'Đang tải...' : 'Không có việc nào đang chờ.'}</span>
            </div>
          ) : (
            pending.map((p) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onNavigate(p.go)}
                  className="flex items-center gap-3 rounded-xl border border-[#E5E9F3] bg-white p-3 text-left hover:border-[#1C2E8C]/40 hover:bg-[#F7F9FD] transition"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#EEF1F8] text-[#1C2E8C]"><Icon className="h-[18px] w-[18px]" /></span>
                  <span className="min-w-0 flex-1 text-[13.5px] font-semibold">{p.title}</span>
                  <span className="text-lg font-extrabold text-[#1C2E8C]" data-no-i18n>{p.n}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#8FA0C8]" />
                </button>
              );
            })
          )}
        </aside>
      </section>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {/* ---------- Việc của tôi + Lịch hôm nay ---------- */}
      <div className="flex flex-wrap gap-5">
        <section className={`${card} flex-[3_1_520px]`}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h3 className="text-base font-bold">{scope === 'team' ? 'Việc của cả team' : 'Việc của tôi'}</h3>
            <div role="tablist" aria-label="Lọc việc" className="flex gap-1 rounded-[10px] bg-[#F1F3F9] p-[3px]">
              {TABS.map((tb) => (
                <button
                  key={tb.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === tb.key}
                  onClick={() => setFilter(tb.key)}
                  className={`h-[30px] rounded-lg px-3 text-[12.5px] font-semibold transition ${filter === tb.key ? 'bg-white text-[#0F1A3D] shadow-sm' : 'text-[#56607F] hover:text-[#0F1A3D]'}`}
                >
                  <span>{tb.label}</span> <span data-no-i18n>{view ? view.counts[tb.key] : ''}</span>
                </button>
              ))}
            </div>
          </div>
          <ul className="mt-3">
            {shownTasks.length === 0 ? (
              <li className="border-t border-[#EEF1F6] py-8 text-center text-sm text-[#56607F]">{loading ? 'Đang tải...' : 'Không có việc nào.'}</li>
            ) : (
              shownTasks.map((k) => {
                const st = view!.status(k);
                return (
                  <li key={k.id} className="flex items-center gap-3 border-t border-[#EEF1F6] px-1 py-3">
                    <input
                      type="checkbox"
                      aria-label="Đánh dấu đã xong"
                      title="Đánh dấu đã xong"
                      disabled={busyTask === k.id}
                      onChange={() => markDone(k)}
                      className="h-[18px] w-[18px] shrink-0 accent-[#1C2E8C]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold" data-no-i18n>{k.title}</div>
                      {k.candidate_id ? (
                        <button type="button" onClick={() => onOpenCandidate(k.candidate_id)} className="max-w-full truncate text-left text-xs text-[#56607F] hover:text-[#1C2E8C] hover:underline" data-no-i18n>
                          {k.full_name || k.candidate_code}
                          {scope === 'team' && k.owner ? ` · ${k.owner}` : ''}
                        </button>
                      ) : scope === 'team' && k.owner ? (
                        <div className="text-xs text-[#56607F]" data-no-i18n>{k.owner}</div>
                      ) : null}
                    </div>
                    <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11.5px] font-bold ${BADGE[st].cls}`}>{BADGE[st].label}</span>
                    <span className="w-[72px] shrink-0 text-right text-[12.5px] text-[#3C4670]" data-no-i18n>{st === 'today' && k.due_time ? k.due_time.slice(0, 5) : ddmm(k.due)}</span>
                  </li>
                );
              })
            )}
          </ul>
          <button type="button" onClick={() => onNavigate('tasks')} className={`${linkBtn} mt-2`}>
            Mở tab Công việc <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>

        <section className={`${card} flex-[2_1_320px]`}>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">Lịch hôm nay</h3>
            <button type="button" onClick={() => onNavigate('calendar')} className={linkBtn}>
              Mở Lịch <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {!view || view.evToday.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-[#56607F]">
                <CalendarDays className="h-7 w-7 text-[#8FA0C8]" />
                <span>{loading ? 'Đang tải...' : 'Hôm nay không có lịch.'}</span>
              </div>
            ) : (
              view.evToday.slice(0, 8).map((e) => {
                const tone = e.kind === 'ob' ? 'bg-[#FFF3E8] border-[#F7DCC3]' : e.kind === 'r2' ? 'bg-[#F1EEFB] border-[#E0D9F5]' : e.kind === 'event' ? 'bg-slate-50 border-slate-200' : 'bg-[#EEF3FF] border-[#D6E0FA]';
                const kind = e.kind === 'r1' ? 'Phỏng vấn R1' : e.kind === 'r2' ? 'Phỏng vấn R2' : e.kind === 'interview' ? 'Phỏng vấn khác' : e.kind === 'ob' ? 'Onboard' : 'Sự kiện';
                return (
                  <div key={e.id} className="flex gap-3">
                    <span className="w-11 shrink-0 pt-0.5 text-[13px] font-bold text-[#1C2E8C]" data-no-i18n>{e.time ? e.time.slice(0, 5) : '--:--'}</span>
                    <button
                      type="button"
                      disabled={!e.candidate_id}
                      onClick={() => e.candidate_id && onOpenCandidate(e.candidate_id)}
                      className={`min-w-0 flex-1 rounded-[10px] border px-3 py-2.5 text-left ${tone} ${e.candidate_id ? 'hover:brightness-[.97]' : 'cursor-default'}`}
                    >
                      <span className="block text-xs font-semibold text-[#4C5678]">{kind}</span>
                      <span className="block truncate text-[13.5px] font-semibold" data-no-i18n>{e.candidate_id ? e.full_name || e.candidate_code : e.title}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* ---------- Hồ sơ đang kẹt + Tiến độ theo kho ---------- */}
      <div className="flex flex-wrap gap-5">
        <section className={`${card} flex-[2_1_320px]`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold">Hồ sơ đang kẹt</h3>
            {view && view.stuck.length > 0 && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-800" data-no-i18n>{view.stuck.length}</span>}
          </div>
          <ul className="mt-2">
            {!view || view.stuck.length === 0 ? (
              <li className="py-8 text-center text-sm text-[#56607F]">{loading ? 'Đang tải...' : 'Không có hồ sơ nào đang kẹt.'}</li>
            ) : (
              view.stuck.slice(0, 6).map((c) => (
                <li key={`${c.why}-${c.candidate_id}`} className="border-t border-[#EEF1F6]">
                  <button type="button" onClick={() => onOpenCandidate(c.candidate_id)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-[#F7F9FD]">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E3E9F6] text-xs font-bold text-[#1C2E8C]" data-no-i18n>
                      {(c.full_name || c.candidate_code || '?').split(' ').filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold" data-no-i18n>{c.full_name || c.candidate_code}</span>
                      <span className="block truncate text-xs text-[#56607F]">{c.why}</span>
                    </span>
                    {c.detail && <span className="max-w-[40%] truncate text-right text-xs font-semibold text-[#9B1C1C]" data-no-i18n>{c.detail}</span>}
                  </button>
                </li>
              ))
            )}
          </ul>
        </section>

        <section className={`${card} flex-[3_1_520px]`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold">
              <span>Tiến độ tuyển theo kho</span>
              {data?.ffmWeek && <span className="ml-2 text-xs font-medium text-[#56607F]" data-no-i18n>W{data.ffmWeek}</span>}
            </h3>
            <button type="button" onClick={() => onNavigate('ffm')} className={linkBtn}>
              Mở FFM <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {!data || data.sites.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#56607F]">{loading ? 'Đang tải...' : 'Chưa có số FFM.'}</div>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[440px] text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-[#56607F]">
                    <th scope="col" className="px-1.5 py-2 font-semibold">Site</th>
                    <th scope="col" className="px-1.5 py-2 text-right font-semibold">Request</th>
                    <th scope="col" className="px-1.5 py-2 text-right font-semibold">Actual</th>
                    <th scope="col" className="w-[36%] px-1.5 py-2 font-semibold">FFM/RQ</th>
                    <th scope="col" className="px-1.5 py-2 text-right font-semibold">GAP</th>
                  </tr>
                </thead>
                <tbody data-no-i18n>
                  {data.sites.slice(0, 8).map((r) => {
                    const p = r.ffmRq ?? 0;
                    const bar = p >= 0.95 ? 'bg-[#1C2E8C]' : p >= 0.8 ? 'bg-[#6F84C9]' : 'bg-[#E8833A]';
                    const txt = p >= 0.95 ? 'text-[#1C2E8C]' : p >= 0.8 ? 'text-[#3C4670]' : 'text-[#9A4A0E]';
                    return (
                      <tr key={r.site} className="border-t border-[#EEF1F6]">
                        <td className="px-1.5 py-2.5 font-semibold">{r.site}</td>
                        <td className="px-1.5 py-2.5 text-right">{r.request}</td>
                        <td className="px-1.5 py-2.5 text-right">{r.actual}</td>
                        <td className="px-1.5 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EEF1F8]">
                              <div className={`h-2 rounded-full ${bar}`} style={{ width: `${Math.min(100, Math.round(p * 100))}%` }} />
                            </div>
                            <span className={`w-10 text-right font-bold ${txt}`}>{r.ffmRq === null ? '–' : `${Math.round(p * 100)}%`}</span>
                          </div>
                        </td>
                        <td className={`px-1.5 py-2.5 text-right font-bold ${r.gap > 0 ? 'text-[#9B1C1C]' : 'text-[#1C6B3A]'}`}>{r.gap > 0 ? -r.gap : r.gap === 0 ? 0 : `+${-r.gap}`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

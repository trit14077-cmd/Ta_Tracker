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
import { applyTransfers } from '../../../shared/ffmTransfer.ts';
import { ffmService } from '../services/ffmService.ts';
import { stuckService, type StuckSummary } from '../services/stuckService.ts';
import {
  addDays, buildFfmSites, buildOverview, countDropdownPending, countSeatOpen, countWdOpen, ddmm, filterTasks, localIso, mondayOf,
  toDate, WEEKDAY, type SiteRow, type TaskFilter,
} from './overviewCalc.ts';
import { greetingByHour } from './LoginScreen.tsx';
import { EmptyState } from './EmptyState.tsx';
import { TH, TH_R } from './ui.tsx';
import buildingUrl from '../assets/supra-building.jpg';

export type OverviewTarget = 'tasks' | 'calendar' | 'ffm' | 'seat_codes' | 'droplist' | 'follow_wd';

interface Props {
  user: UserProfile;
  onNavigate: (tab: OverviewTarget) => void;
  onOpenCandidate: (id: number) => void;
  /** Task 28: mở bảng ứng viên lọc sẵn hồ sơ kẹt / treo. */
  onOpenStuck?: (level?: 'stuck' | 'treo') => void;
}

type Scope = 'mine' | 'team';

interface Data {
  today: string;
  tasks: TaskItem[];
  events: CalendarEvent[];
  alerts: AlertsData | null;
  stuckSummary: StuckSummary | null;
  stuckItems: StuckSummary['items'];
  stuckCount: number;
  seatOpen: number;
  ddPending: number;
  wdOpen: number;
  sites: SiteRow[];
  ffmWeek: string | null;
}

async function loadFfmSites(): Promise<{ sites: SiteRow[]; week: string | null }> {
  const years = await ffmService.years();
  if (!years.length) return { sites: [], week: null };
  const { positions, transfers } = await ffmService.load(years[0]);
  return buildFfmSites(applyTransfers(positions, transfers));
}

/* Bảng màu của khung đầu trang. Cam chỉ dùng cho cảnh báo (quá hạn, số việc chờ); biểu đồ dùng 3 màu khác hẳn cam
   và đủ sáng trên nền navy, để "cảnh báo" không lẫn với "dữ liệu bình thường". */
const WARN = '#FFB27A';
const CHART = { r1: '#38BDF8', r2: '#A78BFA', ob: '#34D399' };
const PENDING_ACCENT = '#7DD3FC';

const settled = <T,>(r: PromiseSettledResult<T>, fallback: T): T => (r.status === 'fulfilled' ? r.value : fallback);

export const OverviewHome: React.FC<Props> = ({ user, onNavigate, onOpenCandidate, onOpenStuck }) => {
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
    const [tasksR, teamLateR, calR, alertsR, seatR, ddR, wdR, ffmR, stuckR] = await Promise.allSettled([
      opsService.listTasks(team ? 'upcoming' : 'mine'),
      team ? opsService.listTasks('overdue') : Promise.resolve({ tasks: [] as TaskItem[], today: '' }),
      opsService.getCalendar(from, addDays(from, 13), team ? '' : isAdmin ? user.pic_code || '' : ''),
      opsService.getAlerts(),
      seatService.list(),
      isAdmin ? adminService.listDropdownRequests() : Promise.resolve([]),
      wdService.openSteps({ currentPeriodOnly: true }),
      loadFfmSites(),
      stuckService.summary(),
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
      stuckSummary: settled<StuckSummary | null>(stuckR, null),
      stuckItems: settled<StuckSummary | null>(stuckR, null)?.items || [],
      stuckCount: settled<StuckSummary | null>(stuckR, null)?.stuck || 0,
      seatOpen: countSeatOpen(seats, { team, isAdmin, userId: user.id }),
      ddPending: countDropdownPending(settled(ddR, [])),
      wdOpen: countWdOpen(settled(wdR, [])),
      sites: ffm.sites,
      ffmWeek: ffm.week,
    });
    setLoading(false);
  }, [scope, isAdmin, user.pic_code, user.id]);

  useEffect(() => {
    load();
  }, [load]);

  const view = useMemo(() => (data ? buildOverview(data) : null), [data]);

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
  const pendingTotal = pending.reduce((sum, p) => sum + p.n, 0);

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
  const shownTasks = view ? filterTasks(view, filter) : [];

  return (
    <div className="space-y-5 text-[#0F1A3D]">
      {/* ---------- Đầu trang: lời chào, ô số, lịch 2 tuần, việc chờ xử lý ---------- */}
      <section
        // Tràn sát header và sidebar: bù lại padding p-3 md:p-6 của <main> (App.tsx); padding ngang bằng padding của <main>
        // để chữ trong khung thẳng hàng với các thẻ bên dưới.
        // Kiểu ảnh nền + kính mờ (theo mẫu gửi 03/12): ảnh tòa nhà hiện rõ; phủ #10205E đậm ở mép trên (nối liền thanh
        // trên cùng, App.tsx darkTop) và bên trái (chữ chào luôn đọc được), nhạt dần sang phải. Các thẻ là kính tối có blur.
        className="-mx-3 -mt-3 md:-mx-6 md:-mt-6 px-3 py-5 md:px-6 md:py-6 text-white bg-cover bg-[center_38%] flex flex-col gap-5"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(16,32,94,1) 0%, rgba(16,32,94,0) 26%), linear-gradient(90deg, rgba(16,32,94,.84) 0%, rgba(16,32,94,.55) 45%, rgba(16,32,94,.2) 100%), url(${buildingUrl})`,
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl md:text-[32px] font-extrabold leading-tight tracking-[-0.02em]">
              <span>{t(greetingByHour(new Date()))}</span>
              <span data-no-i18n>, {user.full_name || user.username}</span>
            </h2>
            <p className="mt-1.5 text-sm text-[#E2E8F0]">
              <span data-no-i18n>{WEEKDAY[new Date().getDay()]} {ddmm(localIso())}/{localIso().slice(0, 4)}</span>
              {view && view.counts.late > 0 && (
                <>
                  <span> · </span>
                  <span className="font-bold" style={{ color: WARN }} data-no-i18n>{view.counts.late}</span>
                  <span> </span>
                  <span className="font-semibold" style={{ color: WARN }}>việc quá hạn cần xử lý trước</span>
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

        {/* Hàng dưới: cột ô số + biểu đồ và khung "Chờ bạn xử lý" cao bằng nhau, mép trên/dưới thẳng hàng. */}
        <div className="flex flex-wrap items-stretch gap-5">
          <div className="flex-[3_1_520px] min-w-0 flex flex-col gap-4">
            <div data-tour="ov-cards" className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              {[
                { label: 'Việc hôm nay', value: view?.counts.today, sub: 'Việc đang mở', subN: view?.counts.all, tone: 'text-white', go: 'tasks' as const },
                { label: 'Quá hạn', value: view?.counts.late, sub: 'Cần xử lý trước', subN: undefined, tone: 'text-[#FFB27A]', go: 'tasks' as const }, // = WARN
                // Chỉ đếm R1, R2, phỏng vấn khác; dòng phụ ghi tổng lịch hôm nay (có cả nhận việc, sự kiện) để khớp khối Lịch hôm nay.
                { label: 'Phỏng vấn hôm nay', value: view?.interviewsToday.length, sub: 'Lịch hôm nay', subN: view?.evToday.length, tone: 'text-white', go: 'calendar' as const },
                { label: 'Sắp nhận việc (7 ngày)', value: view?.obSoon.length, sub: 'Xem lịch', subN: undefined, tone: 'text-white', go: 'calendar' as const },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => onNavigate(s.go)}
                  className="text-left rounded-2xl border border-white/20 bg-[#10205E]/45 backdrop-blur-md px-4 py-3 hover:bg-[#10205E]/60 transition"
                >
                  <span className="block text-xs font-semibold text-[#F1F5F9]">{s.label}</span>
                  <span className={`mt-1.5 block text-3xl font-extrabold leading-none ${s.tone}`} data-no-i18n>{s.value ?? '–'}</span>
                  <span className="mt-1.5 flex gap-1 text-xs text-[#E2E8F0]">
                    <span>{s.sub}</span>
                    {s.subN !== undefined && <span data-no-i18n>: {s.subN}</span>}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-1 flex-col justify-between rounded-2xl border border-white/20 bg-[#10205E]/45 backdrop-blur-md p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-bold">{scope === 'team' ? 'Lịch 2 tuần của cả team' : 'Lịch 2 tuần của tôi'}</span>
                <div className="flex flex-wrap gap-3.5 text-xs text-[#E2E8F0]">
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: CHART.r1 }} />Phỏng vấn vòng 1</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: CHART.r2 }} />Phỏng vấn vòng 2</span>
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: CHART.ob }} />Nhận việc</span>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-10 gap-1.5 md:gap-2 items-end h-28" data-no-i18n>
                {(view?.bars || []).map((b) => {
                  const isToday = b.d === view?.today;
                  const h = (n: number) => `${(n / (view?.maxBar || 1)) * 68}px`;
                  const total = b.r1 + b.r2 + b.ob;
                  return (
                    <div key={b.d} className="flex h-full flex-col justify-end" title={`${ddmm(b.d)}: V1 ${b.r1} · V2 ${b.r2} · OB ${b.ob}`}>
                      {total > 0 && <span className="mb-1 text-center text-[11px] font-bold leading-none text-white">{total}</span>}
                      <div className="flex flex-col overflow-hidden rounded-[3px]" style={{ outline: isToday ? '2px solid #fff' : undefined, outlineOffset: 1 }}>
                        <div style={{ height: h(b.ob), backgroundColor: CHART.ob }} />
                        <div style={{ height: h(b.r2), backgroundColor: CHART.r2 }} />
                        <div style={{ height: h(b.r1), backgroundColor: CHART.r1 }} />
                      </div>
                      <span className={`mt-1.5 text-center text-[11px] ${isToday ? 'font-bold text-white' : 'text-[#CBD5E1]'}`}>
                        {WEEKDAY[toDate(b.d).getUTCDay()]} {ddmm(b.d).slice(0, 2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Kính mờ cùng tông với các ô số (không dùng nền trắng). */}
          <aside data-tour="ov-todo" className="flex-[2_1_300px] min-w-0 rounded-2xl border border-white/20 bg-[#10205E]/45 backdrop-blur-md p-4 md:p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold">Chờ bạn xử lý</h3>
              {pendingTotal > 0 && <span className="rounded-full px-2.5 py-0.5 text-xs font-bold text-[#0B1747]" style={{ backgroundColor: WARN }} data-no-i18n>{pendingTotal}</span>}
            </div>
            {pending.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center text-sm text-[#E2E8F0]">
                <CheckCircle2 className="h-8 w-8" style={{ color: PENDING_ACCENT }} />
                <span>{loading ? 'Đang tải...' : 'Không có việc nào đang chờ.'}</span>
              </div>
            ) : (
              pending.map((p) => {
                const Icon = p.icon;
                const accent = PENDING_ACCENT;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => onNavigate(p.go)}
                    className="group flex items-center gap-3.5 rounded-xl bg-white/[.08] px-3.5 py-3 text-left ring-1 ring-inset ring-white/10 hover:bg-white/[.12] hover:ring-white/25 transition"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${accent}2E`, color: accent, boxShadow: `inset 0 0 0 1px ${accent}55` }}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1 text-[13.5px] font-semibold text-[#E6EBF8]">{p.title}</span>
                    <span className="text-2xl font-extrabold leading-none tabular-nums text-white" data-no-i18n>{p.n}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-white/40 transition group-hover:translate-x-0.5 group-hover:text-white" />
                  </button>
                );
              })
            )}
          </aside>
        </div>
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
              <li className="border-t border-[#EEF1F6]">
                {loading ? (
                  <div className="py-8 text-center text-sm text-[#56607F]">Đang tải...</div>
                ) : (
                  <EmptyState
                    compact
                    icon={CheckCircle2}
                    title={filter === 'today' ? 'Hôm nay không có việc nào.' : filter === 'late' ? 'Không có việc nào quá hạn.' : filter === 'next' ? 'Chưa có việc nào sắp tới.' : 'Không có việc nào.'}
                    actions={[{ label: 'Xem lịch phỏng vấn', icon: CalendarDays, onClick: () => onNavigate('calendar') }]}
                  />
                )}
              </li>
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
                const tone = e.kind === 'ob' ? 'bg-[#ECFDF5] border-[#C6F0DC]' : e.kind === 'r2' ? 'bg-[#F1EEFB] border-[#E0D9F5]' : e.kind === 'event' ? 'bg-slate-50 border-slate-200' : 'bg-[#EEF3FF] border-[#D6E0FA]';
                const kind = e.kind === 'r1' ? 'Phỏng vấn vòng 1' : e.kind === 'r2' ? 'Phỏng vấn vòng 2' : e.kind === 'interview' ? 'Phỏng vấn khác' : e.kind === 'ob' ? 'Nhận việc' : 'Sự kiện';
                return (
                  <div key={e.id} className="flex gap-3">
                    {e.time ? (
                      <span className="w-14 shrink-0 pt-0.5 text-[13px] font-bold text-[#1C2E8C]" data-no-i18n>{e.time.slice(0, 5)}</span>
                    ) : (
                      <span className="w-14 shrink-0 pt-0.5 text-xs font-semibold text-[#56607F]">Cả ngày</span>
                    )}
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
            <div className="flex items-center gap-2">
              {view && view.stuckTotal > 0 && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-800" data-no-i18n>{view.stuckTotal}</span>}
              {onOpenStuck && (data?.stuckCount || 0) > 0 && (
                <button type="button" onClick={() => onOpenStuck('stuck')} className="inline-flex items-center gap-1 text-xs font-semibold text-[#1C2E8C] hover:underline">
                  Xem tất cả hồ sơ kẹt <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          {/* Task 28 – Admin: số hồ sơ kẹt theo từng TA */}
          {isAdmin && (data?.stuckSummary?.by_pic || []).some((p) => p.stuck > 0) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {data!.stuckSummary!.by_pic.filter((p) => p.stuck > 0).slice(0, 12).map((p) => (
                <span key={p.pic || '-'} className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800" data-no-i18n>
                  {(p.pic || '—') + ': ' + p.stuck}
                </span>
              ))}
            </div>
          )}
          <ul className="mt-2">
            {!view || view.stuck.length === 0 ? (
              <li>
                {loading ? <div className="py-8 text-center text-sm text-[#56607F]">Đang tải...</div> : <EmptyState compact icon={CheckCircle2} title="Không có hồ sơ nào đang kẹt." />}
              </li>
            ) : (
              view.stuck.slice(0, 8).map((c) => (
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
          {onOpenStuck && (data?.stuckSummary?.treo || 0) > 0 && (
            <button type="button" onClick={() => onOpenStuck('treo')} className="mt-2 w-full border-t border-[#EEF1F6] pt-2 text-left text-xs text-[#56607F] hover:text-[#1C2E8C]">
              <span data-no-i18n>{data!.stuckSummary!.treo}</span> hồ sơ treo (chờ quá <span data-no-i18n>{data!.stuckSummary!.rules.stale_after}</span> ngày) không còn cảnh báo. Bấm để xem và dọn.
            </button>
          )}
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
            loading ? (
              <div className="py-8 text-center text-sm text-[#56607F]">Đang tải...</div>
            ) : (
              <EmptyState compact title="Chưa có số FFM năm nay." actions={[{ label: 'Mở FFM', icon: ArrowRight, onClick: () => onNavigate('ffm') }]} />
            )
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[440px] text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-[#56607F]">
                    <th scope="col" className={TH}>Site</th>
                    <th scope="col" className={TH_R}>Request</th>
                    <th scope="col" className={TH_R}>Actual</th>
                    <th scope="col" className={`w-[36%] ${TH}`}>FFM/RQ</th>
                    <th scope="col" className={TH_R}>GAP</th>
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

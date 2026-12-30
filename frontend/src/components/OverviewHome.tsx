// Tab "Tổng quan" theo vai trò: Admin (cả nước, lọc theo miền) / quản lý nhóm (pic_delegations, lọc theo thành viên) / TA, Intern (của mình).
// Số của nhóm lấy từ RPC overview_team (0103); target và phễu tuần tính như báo cáo TA_Target (taSplit.ts); lịch từ calendar_range.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, BadgeCheck, Building2, CheckCircle2, ClipboardList, FileWarning, ListChecks, RefreshCw, ShieldAlert, Split, Tags, UserCheck, type LucideIcon,
} from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import { opsService, type AlertsData, type CalendarEvent } from '../services/opsService.ts';
import { overviewService, type OverviewTeam, type TeamTask } from '../services/overviewService.ts';
import { taSplitService, type TaSplitData } from '../services/taSplitService.ts';
import { ffmService } from '../services/ffmService.ts';
import { seatService } from '../services/seatService.ts';
import { adminService } from '../services/adminService.ts';
import { wdService } from '../services/wdService.ts';
import { rehireService } from '../services/rehireService.ts';
import { dcHubService } from '../services/dcHubService.ts';
import { stuckService, type StuckSummary } from '../services/stuckService.ts';
import { liveFfm } from '../../../shared/ffmAuto.ts';
import { FFM_REGIONS } from '../../../shared/ffmSites.ts';
import { isoWeekKey } from '../../../shared/opsRules.ts';
import { weekNumberOf } from '../../../shared/targetSplit.ts';
import { needsOfWeek, splitWeek, withActuals } from '../../../shared/taSplit.ts';
import { STUCK_STATES, STUCK_STATE_LABEL } from '../../../shared/stuckRules.ts';
import { cycleOf, currentCycleKey, daysToLock } from '../../../shared/cnbRules.ts';
import { defaultWeek, weekLabel, type FfmPosition } from '../../../shared/ffm.ts';
import { useLang } from '../i18n.tsx';
import { canSeeTab, staffKind } from '../lib/navTabs.ts';
import {
  addDays, buildFfmSites, buildOverview, countDropdownPending, countSeatOpen, countWdOpen, ddmm, filterTasks, localIso, mondayOf, WEEKDAY, type TaskFilter,
} from './overviewCalc.ts';
import { funnelOf, overviewKind, ownersBySite, peopleOf, regionCards, shortPic, underSplit } from './overviewRoles.ts';
import { AgendaRows, Card, FunnelBars, MissingRows, MyPositions, ObRows, PeopleTable, RegionCards, SitesTable, StuckRows, TaskRows, TwoWeeks, vnPct } from './OverviewParts.tsx';
import { DueAlerts } from './DueAlerts.tsx';
import { LossReasonsChart } from './LossReasonsChart.tsx';
import { OnsiteRegisterPanel } from './OnsiteRegisterPanel.tsx';
import { greetingByHour } from './LoginScreen.tsx';
import buildingUrl from '../assets/supra-building.jpg';
import { alertDialog } from './overlay.tsx';
import { LINK_BTN, BTN, Banner } from './ui.tsx';

export type OverviewTarget = 'tasks' | 'calendar' | 'ffm' | 'seat_codes' | 'droplist' | 'follow_wd' | 'hr_profiles' | 'targets' | 'rehire' | 'dc_hub';

interface Props {
  user: UserProfile;
  onNavigate: (tab: OverviewTarget) => void;
  onOpenCandidate: (id: number) => void;
  onOpenStuck?: (level: 'stuck' | 'treo') => void;
}

interface Data {
  today: string;
  week: number;
  team: OverviewTeam | null;
  events: CalendarEvent[];
  alerts: AlertsData | null;
  split: TaSplitData | null;
  /** FFM đã cộng thuyên chuyển. */
  positions: FfmPosition[];
  stuckSummary: StuckSummary | null;
  seatOpen: number;
  wdOpen: number;
  ddPending: number;
  rehirePending: number;
  dcPending: number;
  /** Nguồn nào tải lỗi (kèm thông báo): chỉ các khối dùng nguồn đó báo lỗi, không hiện số 0 giả. */
  down: Partial<Record<'team' | 'cal' | 'split' | 'pending', string>>;
}

const WARN = 'var(--color-hero-warn)';
const PENDING_ACCENT = 'var(--color-polo)';
const settled = <T,>(r: PromiseSettledResult<T>, fallback: T): T => (r.status === 'fulfilled' ? r.value : fallback);
const HEAD_BTN = (on: boolean) => `h-9 rounded-lg px-3 text-sm font-semibold whitespace-nowrap transition ${on ? 'bg-white text-brand' : 'text-white hover:bg-white/15'}`;

export const OverviewHome: React.FC<Props> = ({ user, onNavigate, onOpenCandidate, onOpenStuck }) => {
  const { t } = useLang();
  const kind = overviewKind(user);
  const isAdmin = kind === 'admin';
  const own = user.pic_code ?? '';
  const [region, setRegion] = useState('');
  const [who, setWho] = useState('');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyTask, setBusyTask] = useState<number | null>(null);
  const [busyNudge, setBusyNudge] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    const today = localIso();
    const from = mondayOf(today);
    const wk = weekNumberOf(isoWeekKey(today));
    const year = wk?.year ?? Number(today.slice(0, 4)), week = wk?.week ?? 1;
    const [team, cal, alerts, split, seats, wd, stuck, dd, rehire, dc] = await Promise.allSettled([
      overviewService.team(),
      opsService.getCalendar(from, addDays(from, 13)),
      opsService.getAlerts(),
      taSplitService.load(year, week, from, addDays(from, 6)),
      seatService.list(),
      wdService.openSteps({ currentPeriodOnly: true }),
      stuckService.summary(),
      isAdmin ? adminService.listDropdownRequests() : Promise.resolve([]),
      isAdmin ? rehireService.notices() : Promise.resolve(null),
      isAdmin ? dcHubService.loadRequests() : Promise.resolve(null),
    ]);
    const sp = settled(split, null);
    // Tuần 53/2026: số FFM hiện theo bảng 2027; Needs để chia target giữ nguồn cũ.
    const moved = sp ? await ffmService.loadMoved(year, week).catch(() => null) : null;
    let positions = moved ?? (sp ? liveFfm(sp) : []);
    if (sp && !positions.length) {
      // Đầu năm, sheet FFM của năm mới chưa nhập: hiện số của năm gần nhất.
      try {
        const [last] = await ffmService.years();
        if (last) { const f = await ffmService.load(last); positions = liveFfm(f); }
      } catch { /* không có số FFM thì khối kho hiện trống */ }
    }
    const why = (...list: PromiseSettledResult<unknown>[]) => {
      const bad = list.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      return bad ? (bad.reason instanceof Error ? bad.reason.message : 'Không tải được dữ liệu tổng quan.') : undefined;
    };
    setData({
      today, week, team: settled(team, null), events: settled(cal, { events: [], truncated: false }).events, alerts: settled(alerts, null), split: sp, positions,
      stuckSummary: settled(stuck, null),
      seatOpen: countSeatOpen(settled(seats, []), { team: kind === 'manager', isAdmin, userId: user.id }),
      wdOpen: countWdOpen(settled(wd, [])),
      ddPending: countDropdownPending(settled(dd, [])),
      rehirePending: settled(rehire, null)?.pending ?? 0,
      dcPending: (settled(dc, null)?.requests ?? []).filter((r) => r.status === 'pending').length,
      down: { team: why(team), cal: why(cal), split: why(split), pending: why(alerts, seats, wd, stuck, dd, rehire, dc) },
    });
    setReloadKey((k) => k + 1);
    setLoading(false);
  }, [isAdmin, kind, user.id]);
  useEffect(() => { void load(); }, [load]);

  /* ---------- số theo tuần, tính một lần cho mọi phạm vi ---------- */
  const wk = useMemo(() => {
    if (!data?.split) return null;
    const { positions, manual, settings, actuals } = data.split;
    const needs = needsOfWeek(positions, data.week);
    return { needs, settings, rows: withActuals(splitWeek(needs, manual, settings), actuals) };
  }, [data]);
  const members = useMemo(() => (kind === 'manager' ? [own, ...[...(user.group_pics ?? [])].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))] : [own]), [kind, own, user.group_pics]);

  /** null = mọi PIC (Admin xem cả nước). */
  const scope = useMemo<ReadonlySet<string> | null>(() => {
    if (!isAdmin) return new Set(who ? [who] : members);
    return region ? new Set((wk?.rows ?? []).filter((r) => r.region === region && r.pic).map((r) => r.pic)) : null;
  }, [isAdmin, region, who, members, wk]);

  const v = useMemo(() => {
    if (!data) return null;
    const has = (pic: string) => scope === null || scope.has(pic);
    const rows = (wk?.rows ?? []).filter((r) => (isAdmin ? !region || r.region === region : has(r.pic)));
    const funnel = wk?.settings.funnel ?? [];
    const team = data.team;
    // Việc / sự kiện riêng không gắn PIC: chỉ hiện của chính mình khi xem toàn phạm vi.
    const mineToo = !region && !who;
    const tasks = (team?.tasks ?? []).filter((k) => (k.owner_pic ? has(k.owner_pic) : mineToo));
    const events = data.events.filter((e) => (e.candidate_id ? has(e.pic) : mineToo && (e.owner === user.username)));
    const base = buildOverview({ today: data.today, tasks, events, alerts: null });
    const count = (list: { pic: string; n: number }[] | undefined, pic?: string) => (list ?? []).reduce((s, x) => s + ((pic === undefined ? has(x.pic) : x.pic === pic) ? x.n : 0), 0);
    const busy = (team?.task_counts ?? []).filter((c) => (c.pic ? has(c.pic) : mineToo));
    const extra = (pic: string) => ({
      interviews: base.interviewsToday.filter((e) => e.pic === pic).length,
      overdue: (team?.task_counts ?? []).find((c) => c.pic === pic)?.overdue ?? 0,
      stuck: count(team?.stuck_counts, pic),
    });
    // Admin: ai có target, hoặc không có target nhưng đang có việc trễ / hồ sơ kẹt. Quản lý nhóm: đủ mọi thành viên.
    const more = isAdmin
      ? (region ? [] : (team?.members ?? []).map((m) => m.pic).filter((p) => { const e = extra(p); return e.interviews + e.overdue + e.stuck > 0; }))
      : who ? [who] : members;
    const mgrRegions = wk?.settings.splitters.filter((s) => s.username.trim().toLowerCase() === user.username.toLowerCase()).map((s) => s.region.trim()) ?? [];
    const regions = isAdmin ? (region ? [region] : [...FFM_REGIONS]) : mgrRegions.length ? mgrRegions : [...new Set(rows.map((r) => r.region).filter(Boolean))];
    const allOwners = ownersBySite(wk?.rows ?? []);
    const ffmWeek = defaultWeek(data.positions);
    let sites = buildFfmSites(isAdmin && !region ? data.positions : data.positions.filter((p) => regions.includes(p.region)), undefined, ffmWeek).sites;
    if (who) sites = sites.filter((s) => (allOwners.get(s.site) ?? []).includes(who));
    return {
      ...base, extra, ffmWeek, sites, owners: allOwners,
      people: peopleOf(rows, funnel, more), total: funnelOf(rows, funnel),
      late: busy.reduce((s, c) => s + c.overdue, 0), openTasks: busy.reduce((s, c) => s + c.open, 0),
      stuck: (team?.stuck ?? []).filter((s) => has(s.pic)), stuckTotal: count(team?.stuck_counts),
      stuckBy: STUCK_STATES.map((s) => ({ s, n: count((team?.stuck_counts ?? []).filter((x) => x.state === s)) })).filter((x) => x.n > 0),
      missing: (team?.missing ?? []).filter((m) => has(m.pic)), missingTotal: count(team?.missing_counts),
      docs: (data.alerts?.missing_docs ?? []).filter((c) => has(c.pic)),
      noHr: (data.alerts?.passed_no_hr ?? []).filter((c) => has(c.pic)).length,
      request: sites.reduce((s, x) => s + x.request, 0), actual: sites.reduce((s, x) => s + x.actual, 0),
      unsplit: kind === 'manager' && mgrRegions.length ? underSplit(wk?.needs ?? [], wk?.rows ?? [], mgrRegions) : 0,
    };
  }, [data, wk, scope, region, who, isAdmin, kind, members, user.username]);

  const lossFilters = useMemo(() => (region ? { region } : {}), [region]);
  const cards = useMemo(() => (isAdmin && data ? regionCards(data.positions, wk?.rows ?? [], FFM_REGIONS) : []), [isAdmin, data, wk]);
  const docsOf = useMemo(() => new Map((v?.docs ?? []).map((c) => [c.candidate_id, c.detail])), [v]);

  const markDone = async (k: TeamTask) => {
    setBusyTask(k.id);
    try {
      await opsService.updateTask(k.id, { status: 'done' });
      setData((d) => (d?.team ? {
        ...d, team: {
          ...d.team, tasks: d.team.tasks.filter((x) => x.id !== k.id),
          task_counts: d.team.task_counts.map((c) => (c.pic === k.owner_pic ? { ...c, open: c.open - 1, overdue: c.overdue - (k.due < d.today ? 1 : 0) } : c)),
        },
      } : d));
    } catch (e) {
      void alertDialog(e instanceof Error ? e.message : 'Không cập nhật được công việc.');
    } finally {
      setBusyTask(null);
    }
  };
  const nudge = async (pic: string) => {
    setBusyNudge(pic);
    try {
      await overviewService.nudge(pic);
      setData((d) => (d?.team ? { ...d, team: { ...d.team, nudged: [...d.team.nudged, pic] } } : d));
    } catch (e) {
      void alertDialog(e instanceof Error ? e.message : 'Không gửi được nhắc việc.');
    } finally {
      setBusyNudge('');
    }
  };

  const show = (tab: OverviewTarget) => canSeeTab(user, tab);
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  const go = (tab: OverviewTarget) => () => onNavigate(tab);
  const link = (tab: OverviewTarget, label: string) => (show(tab) ? <button type="button" onClick={go(tab)} className={`${LINK_BTN} inline-flex items-center gap-1 text-xs`}>{label} <ArrowRight className="h-3.5 w-3.5" /></button> : null);

  type Pending = { key: string; icon: LucideIcon; title: string; n: number; tab?: OverviewTarget; jump?: string };
  const pending: Pending[] = data && v ? ([
    { key: 'dd', icon: Tags, title: 'Đề xuất Drop-list chờ duyệt', n: data.ddPending, tab: 'droplist' },
    { key: 'dc', icon: Building2, title: 'Yêu cầu từ DC Hub chờ duyệt', n: data.dcPending, tab: 'dc_hub' },
    { key: 'rehire', icon: ShieldAlert, title: 'Đề xuất không tuyển lại chờ duyệt', n: data.rehirePending, tab: 'rehire' },
    { key: 'split', icon: Split, title: 'Kho, vị trí chưa chia đủ target', n: v.unsplit, tab: 'targets' },
    { key: 'seat', icon: BadgeCheck, title: 'Yêu cầu mã ghế chưa cấp', n: data.seatOpen, tab: 'seat_codes' },
    { key: 'wd', icon: ListChecks, title: 'Hồ sơ còn bước WD đang làm', n: data.wdOpen, tab: 'follow_wd' },
    { key: 'hr', icon: UserCheck, title: 'Đạt R2, chưa có thông tin nhân sự', n: v.noHr, tab: 'tasks' },
    { key: 'cv', icon: FileWarning, title: 'Hồ sơ mới thiếu CV hoặc nguồn', n: v.missingTotal, jump: 'ov-missing' },
  ] as Pending[]).filter((p) => p.n > 0 && (!p.tab || show(p.tab))) : [];
  // Hồ sơ thiếu CV thường rất nhiều, cộng vào sẽ che mất số việc cần duyệt.
  const pendingTotal = pending.reduce((s, p) => s + (p.tab ? p.n : 0), 0);

  const n = (x: number | undefined) => (x === undefined ? '–' : x);
  const target = v?.total.target ?? 0, ob = v?.total.actual[5] ?? 0, leads = v?.total.actual[0] ?? 0, planLeads = Math.round(v?.total.plan[0] ?? 0);
  type Kpi = { key: string; label: string; value: React.ReactNode; sub: string; subN?: React.ReactNode; warn?: boolean; to: string };
  const K: Record<string, Kpi> = {
    ffm: { key: 'ffm', label: '%FFM', value: v ? vnPct(v.actual, v.request) : '–', sub: 'Còn thiếu', subN: v ? Math.max(0, v.request - v.actual) : '–', to: 'ov-sites' },
    ob: { key: 'ob', label: 'Nhận việc tuần này', value: v ? `${ob} / ${target}` : '–', sub: 'Đạt target', subN: target > 0 ? `${Math.round((ob / target) * 100)}%` : '–', to: 'ov-funnel' },
    leads: { key: 'leads', label: 'Leads tuần này', value: v ? `${leads} / ${planLeads}` : '–', sub: 'Cần thêm', subN: v ? Math.max(0, planLeads - leads) : '–', to: 'ov-funnel' },
    pv: { key: 'pv', label: 'Phỏng vấn hôm nay', value: n(v?.interviewsToday.length), sub: 'Lịch hôm nay', subN: n(v?.evToday.length), to: 'ov-today' },
    late: { key: 'late', label: 'Việc quá hạn', value: n(v?.late), sub: 'Việc đang mở', subN: n(v?.openTasks), warn: (v?.late ?? 0) > 0, to: 'ov-tasks' },
    stuck: { key: 'stuck', label: 'Hồ sơ kẹt', value: n(v?.stuckTotal), sub: 'Chờ quá số ngày quy định', warn: (v?.stuckTotal ?? 0) > 0, to: 'ov-stuck' },
    soon: { key: 'soon', label: 'Sắp nhận việc (7 ngày)', value: n(v?.obSoon.length), sub: 'Còn thiếu hồ sơ', subN: v ? v.obSoon.filter((e) => docsOf.has(e.candidate_id)).length : '–', to: 'ov-ob' },
  };
  const down = data?.down ?? {};
  const KPI_SOURCE: Record<string, keyof typeof down> = { ffm: 'split', ob: 'split', leads: 'split', pv: 'cal', soon: 'cal', late: 'team', stuck: 'team' };
  const kpis = (isAdmin ? ['ffm', 'ob', 'pv', 'late', 'stuck', 'soon'] : kind === 'manager' ? ['ob', 'late', 'stuck', 'pv', 'soon', 'ffm'] : ['pv', 'late', 'ob', 'leads', 'stuck', 'soon']).map((k) => (down[KPI_SOURCE[k]] ? { ...K[k], value: '–', subN: '–', warn: false } : K[k]));
  /** Khối có nguồn tải lỗi: báo lỗi tại chỗ kèm nút Thử lại. */
  const guard = (source: keyof typeof down, node: React.ReactNode) => (down[source]
    ? <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={() => void load()} disabled={loading}>Thử lại</button>}>{down[source]}</Banner>
    : node);

  const cycle = currentCycleKey();
  const lockIn = daysToLock(cycle);
  const many = kind !== 'staff' && !who;
  const list = { who: many, loading, onOpen: onOpenCandidate };
  const TABS: { key: TaskFilter; label: string }[] = [{ key: 'all', label: 'Tất cả' }, { key: 'late', label: 'Quá hạn' }, { key: 'today', label: 'Hôm nay' }, { key: 'next', label: 'Sắp tới' }];

  const tasksCard = (cls: string) => (
    <Card id="ov-tasks" className={cls} title={kind === 'staff' ? 'Việc của tôi' : isAdmin ? 'Việc của cả team' : 'Việc của nhóm'}
      right={(
        <div role="tablist" aria-label="Lọc việc" className="flex flex-wrap gap-1 rounded-lg bg-ice p-[3px]">
          {TABS.map((tb) => (
            <button key={tb.key} type="button" role="tab" aria-selected={filter === tb.key} onClick={() => setFilter(tb.key)}
              className={filter === tb.key ? BTN.outlineSm : BTN.ghostSm}>
              <span>{tb.label}</span> <span data-no-i18n>{v ? v.counts[tb.key] : ''}</span>
            </button>
          ))}
        </div>
      )}>
      {guard('team', <TaskRows {...list} tasks={v ? filterTasks(v, filter, 300) : []} status={(k) => v!.status(k)} busy={busyTask} onDone={(k) => void markDone(k)}
        empty={filter === 'today' ? 'Hôm nay không có việc nào.' : filter === 'late' ? 'Không có việc nào quá hạn.' : filter === 'next' ? 'Chưa có việc nào sắp tới.' : 'Không có việc nào.'} />)}
      <div className="mt-2">{link('tasks', 'Mở tab Công việc')}</div>
    </Card>
  );
  const treo = data?.stuckSummary?.treo ?? 0;
  const stuckCard = (cls: string) => (
    <Card id="ov-stuck" className={cls} title="Hồ sơ kẹt"
      sub={v && v.stuckBy.length > 0 ? v.stuckBy.map((x, i) => <span key={x.s}>{i > 0 && ' · '}<span>{STUCK_STATE_LABEL[x.s]}</span> <b data-no-i18n>{x.n}</b></span>) : undefined}
      right={onOpenStuck && (v?.stuckTotal ?? 0) > 0 ? <button type="button" onClick={() => onOpenStuck('stuck')} className={`${LINK_BTN} inline-flex items-center gap-1 text-xs`}>Xem tất cả <ArrowRight className="h-3.5 w-3.5" /></button> : undefined}>
      {guard('team', <StuckRows {...list} items={v?.stuck ?? []} />)}
      {onOpenStuck && treo > 0 && !region && !who && (
        <button type="button" onClick={() => onOpenStuck('treo')} className="mt-2 w-full border-t border-line pt-2 text-left text-xs text-ink-soft hover:text-brand">
          <span data-no-i18n>{treo}</span> hồ sơ treo (chờ quá <span data-no-i18n>{data!.stuckSummary!.rules.stale_after}</span> ngày) không còn cảnh báo. Bấm để xem và dọn.
        </button>
      )}
    </Card>
  );
  const todayCard = (cls: string) => <Card id="ov-today" className={cls} title="Lịch hôm nay" right={link('calendar', 'Mở Lịch')}>{guard('cal', <AgendaRows {...list} events={v?.evToday ?? []} />)}</Card>;
  const obCard = (cls: string) => <Card id="ov-ob" className={cls} title="Sắp nhận việc" sub="Trong 7 ngày tới">{guard('cal', <ObRows {...list} events={v?.obSoon ?? []} missing={docsOf} />)}</Card>;
  const funnelCard = (cls: string) => <Card id="ov-funnel" className={cls} title="Phễu tuần so với kế hoạch" sub={<><span>Tuần</span> <span data-no-i18n>{data?.week ?? ''}</span></>}>{guard('split', <FunnelBars f={v?.total ?? { target: 0, plan: [], actual: [] }} loading={loading && !data} />)}</Card>;
  const sitesCard = (cls: string) => <Card id="ov-sites" className={cls} title="Tiến độ tuyển theo kho" sub={<><span>Kho thấp nhất xếp trên</span>{v?.ffmWeek && <span data-no-i18n> · W{weekLabel(v.ffmWeek)}</span>}</>} right={link('ffm', 'Mở FFM')}>{guard('split', <SitesTable sites={v?.sites ?? []} owners={v?.owners ?? new Map()} loading={loading} />)}</Card>;
  const weeksCard = (cls: string) => <Card className={cls} title="Lịch 2 tuần">{guard('cal', <TwoWeeks bars={v?.bars ?? []} max={v?.maxBar ?? 1} today={v?.today ?? ''} />)}</Card>;
  const missingCard = (cls: string) => <Card id="ov-missing" className={cls} title="Hồ sơ mới thiếu CV hoặc nguồn" sub="Hồ sơ tạo trong 30 ngày gần đây">{guard('team', <MissingRows {...list} items={v?.missing ?? []} />)}</Card>;
  const peopleCard = (
    <Card className="xl:col-span-12" title={isAdmin ? 'Kết quả theo từng người' : 'Từng thành viên'} sub="Người đạt thấp nhất xếp trên. Bấm tên để xem từng vị trí.">
      {guard('split', <PeopleTable people={v?.people ?? []} total={v?.total ?? { target: 0, plan: [], actual: [] }} extra={v?.extra ?? (() => ({ interviews: 0, overdue: 0, stuck: 0 }))} showRegion={isAdmin && !region} loading={loading}
        nudge={{ done: new Set(data?.team?.nudged ?? []), busy: busyNudge, send: (p) => void nudge(p), can: (p) => p !== own && (data?.team?.members ?? []).some((m) => m.pic === p) }} />)}
    </Card>
  );
  const picker = isAdmin
    ? { label: 'Lọc theo miền', all: 'Cả nước', items: FFM_REGIONS.map((r) => ({ key: r as string, label: r as string })), cur: region, set: setRegion }
    : kind === 'manager' ? { label: 'Chọn thành viên', all: 'Cả nhóm', items: members.map((m) => ({ key: m, label: shortPic(m) })), cur: who, set: setWho } : null;

  return (
    <div className="space-y-5 text-ink">
      <section
        // Tràn sát header và sidebar: bù lại padding p-3 md:p-6 của <main> (App.tsx). Phủ màu brand đậm ở mép trên và bên trái để chữ luôn đọc được.
        className="-mx-3 -mt-3 md:-mx-6 md:-mt-6 px-3 py-5 md:px-6 md:py-6 text-white bg-cover bg-[center_38%] flex flex-col gap-5"
        style={{
          backgroundImage: `linear-gradient(180deg, var(--color-brand) 0%, transparent 26%), linear-gradient(90deg, color-mix(in srgb, var(--color-brand) 84%, transparent) 0%, color-mix(in srgb, var(--color-brand) 55%, transparent) 45%, color-mix(in srgb, var(--color-brand) 20%, transparent) 100%), url(${buildingUrl})`,
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl md:text-3xl font-extrabold leading-tight tracking-[-0.02em]">
              <span>{t(greetingByHour(new Date()))}</span>
              <span data-no-i18n>, {user.full_name || user.username}</span>
            </h2>
            <p className="mt-1.5 text-sm text-line">
              <span data-no-i18n>{WEEKDAY[new Date().getDay()]} {ddmm(localIso())}/{localIso().slice(0, 4)}</span>
              {isAdmin && lockIn >= 0 && lockIn <= 7 && (
                <><span> · </span><span>Ngày chốt OB</span> <b data-no-i18n>{ddmm(cycleOf(cycle).lockDate)}</b><span>, số ngày còn lại</span>: <b data-no-i18n>{lockIn}</b></>
              )}
              {kind === 'manager' && <><span> · </span><span>Số của bạn và người trong nhóm bạn quản lý</span></>}
              {kind === 'staff' && <><span> · </span><span data-no-i18n>{staffKind(user) === 'intern' ? 'Intern' : 'TA'} {own}</span></>}
            </p>
          </div>
          <div className="flex max-w-full items-start gap-2">
            {picker && (
              <div role="group" aria-label={picker.label} className="flex flex-wrap gap-1 rounded-xl border border-white/20 bg-brand/60 p-1 backdrop-blur-md">
                <button type="button" aria-pressed={!picker.cur} onClick={() => picker.set('')} className={HEAD_BTN(!picker.cur)}>{picker.all}</button>
                {picker.items.map((x) => <button key={x.key} type="button" aria-pressed={picker.cur === x.key} onClick={() => picker.set(x.key)} className={HEAD_BTN(picker.cur === x.key)} {...(isAdmin ? {} : { 'data-no-i18n': true })}>{x.label}</button>)}
              </div>
            )}
            <button type="button" onClick={() => void load()} disabled={loading} aria-label="Tải lại" title="Tải lại" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-brand/60 backdrop-blur-md hover:bg-brand/80">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-stretch gap-5">
          <div data-tour="ov-cards" className="grid flex-[3_1_520px] min-w-0 grid-cols-2 gap-3 lg:grid-cols-3">
            {kpis.map((s) => (
              <button key={s.key} type="button" onClick={() => jump(s.to)} className="rounded-2xl border border-white/20 bg-brand/60 px-4 py-3 text-left backdrop-blur-md transition hover:bg-brand/75">
                <span className="block text-xs font-semibold text-ice">{s.label}</span>
                <span className="mt-1.5 block text-3xl font-extrabold leading-none tabular-nums" style={s.warn ? { color: WARN } : undefined} data-no-i18n>{s.value}</span>
                <span className="mt-1.5 flex flex-wrap gap-1 text-xs text-line"><span>{s.sub}</span>{s.subN !== undefined && <span data-no-i18n>: {s.subN}</span>}</span>
              </button>
            ))}
          </div>
          <aside data-tour="ov-todo" className="flex flex-[2_1_300px] min-w-0 flex-col gap-2 rounded-2xl border border-white/20 bg-brand/60 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Chờ bạn xử lý</h3>
              {pendingTotal > 0 && <span className="rounded-full px-2.5 py-0.5 text-xs font-bold text-brand" style={{ backgroundColor: WARN }} data-no-i18n>{pendingTotal}</span>}
            </div>
            {down.pending && (
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-line"><span>Có mục chưa tải được, danh sách này có thể thiếu.</span><button type="button" onClick={() => void load()} disabled={loading} className="font-semibold text-white underline">Thử lại</button></p>
            )}
            {pending.length === 0 && down.pending ? null : pending.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center text-sm text-line">
                {loading ? <ClipboardList className="h-8 w-8" style={{ color: PENDING_ACCENT }} /> : <CheckCircle2 className="h-8 w-8" style={{ color: PENDING_ACCENT }} />}
                <span>{loading ? 'Đang tải...' : 'Không có việc nào đang chờ.'}</span>
              </div>
            ) : pending.map((p) => {
              const Icon = p.icon;
              return (
                <button key={p.key} type="button" onClick={() => (p.tab ? onNavigate(p.tab) : jump(p.jump!))} className="flex min-h-10 items-center gap-3 rounded-lg bg-white/[.08] px-3 py-1.5 text-left ring-1 ring-inset ring-white/10 transition hover:bg-white/[.14]">
                  <Icon className="h-4 w-4 shrink-0" style={{ color: PENDING_ACCENT }} />
                  <span className="min-w-0 flex-1 text-sm">{p.title}</span>
                  <b className="tabular-nums" data-no-i18n>{p.n}</b>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-line-strong" />
                </button>
              );
            })}
          </aside>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-12">
        {data && <DueAlerts today={data.today} scope={scope} reloadKey={reloadKey} onOpen={onOpenCandidate} wdLink={link('follow_wd', 'Mở Follow WD')} hrLink={link('hr_profiles', 'Mở Hồ sơ nhân sự')} />}
        {isAdmin && (
          <>
            <Card className="xl:col-span-12" title="Ba miền" sub="Bấm một miền để lọc cả trang.">{guard('split', <RegionCards cards={cards} active={region} onPick={setRegion} />)}</Card>
            {peopleCard}
            {funnelCard('xl:col-span-5')}{sitesCard('xl:col-span-7')}
            {stuckCard('xl:col-span-4')}{todayCard('xl:col-span-4')}{obCard('xl:col-span-4')}
            {tasksCard('xl:col-span-7')}
            <div className="grid content-start gap-5 xl:col-span-5">{weeksCard('')}{missingCard('')}</div>
            {data && <div className="min-w-0 xl:col-span-12"><LossReasonsChart from={`${data.today.slice(0, 7)}-01`} to={data.today} filters={lossFilters} reloadKey={reloadKey} cardClass="rounded-2xl border border-line bg-white" /></div>}
          </>
        )}
        {kind === 'manager' && (
          <>
            {peopleCard}
            {funnelCard('xl:col-span-5')}{sitesCard('xl:col-span-7')}
            {tasksCard('xl:col-span-7')}{stuckCard('xl:col-span-5')}
            {todayCard('xl:col-span-4')}{obCard('xl:col-span-4')}{missingCard('xl:col-span-4')}
            {weeksCard('xl:col-span-12')}
          </>
        )}
        {kind === 'staff' && (
          <>
            {tasksCard('xl:col-span-7')}{todayCard('xl:col-span-5')}
            {funnelCard('xl:col-span-5')}
            <Card className="xl:col-span-7" title="Vị trí tôi phụ trách" right={link('targets', 'Mở Chỉ tiêu')}>{guard('split', <MyPositions rows={v?.people.find((p) => p.pic === own)?.rows ?? []} loading={loading} />)}</Card>
            {stuckCard('xl:col-span-4')}{obCard('xl:col-span-4')}{missingCard('xl:col-span-4')}
            {weeksCard('xl:col-span-6')}
            <Card className="xl:col-span-6" title="Đăng ký Onsite"><OnsiteRegisterPanel pic={own} /></Card>
          </>
        )}
      </div>
    </div>
  );
};

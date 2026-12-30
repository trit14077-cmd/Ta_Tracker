// Trung tâm điều hành: mở tab Tổng quan là thấy ngay đang chậm ở đâu và việc cần làm tiếp.
// Một bộ lọc (kỳ, kho, phòng ban, TA) áp cho mọi khối và nằm trên địa chỉ. Công thức giữ nguyên của Báo cáo (RPC report_*),
// tab FFM và target tuần; xem docs/CHI_SO_DASHBOARD.md. Phạm vi hồ sơ do RLS quyết theo quyền hiện có.
import React, { useMemo, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import type { UserProfile } from '../services/authService.ts';
import type { DropdownDataResponse } from '../services/candidateService.ts';
import { reportService } from '../services/reportService.ts';
import { ffmService } from '../services/ffmService.ts';
import { opsService } from '../services/opsService.ts';
import { overviewService, type TeamTask } from '../services/overviewService.ts';
import { nowLoader } from '../services/controlNowService.ts';
import { ControlNow } from './ControlNow.tsx';
import { focusTarget } from '../lib/targetFocus.ts';
import { seatService } from '../services/seatService.ts';
import { adminService } from '../services/adminService.ts';
import { rehireService } from '../services/rehireService.ts';
import { dcHubService } from '../services/dcHubService.ts';
import { BLANK_GROUP, drillService } from '../services/drillService.ts';
import { liveFfm } from '../../../shared/ffmAuto.ts';
import { needsOfWeek, splitWeek, withActuals } from '../../../shared/taSplit.ts';
import { isoWeekKey } from '../../../shared/opsRules.ts';
import { weekNumberOf } from '../../../shared/targetSplit.ts';
import { MIN_SAMPLE, PRESET_LABELS, THRESH, blank, dayToIso, isoToDay, monthBounds, monthLabel, monthOf, prevRange, rates, type Preset, type Totals } from '../../../shared/dashboardCalc.ts';
import {
  behind, centerQuery, centerRange, ffmBlock, ffmWeekAt, funnelSteps, lastChurn, parseCenterQuery, periodKind, reasonCounts, NO_REASON,
  type CenterFilters, type DrillMetric, type DrillRow, type FfmBlock, type FfmLine,
} from '../../../shared/controlCenter.ts';
import { ffmTone, weekLabel, withoutMovedWeek } from '../../../shared/ffm.ts';
import { canSeeTab } from '../lib/navTabs.ts';
import { useRouteState } from '../lib/useRouteState.ts';
import { countDropdownPending, countSeatOpen, mondayOf } from './overviewCalc.ts';
import { funnelOf, myRegions, overviewKind } from './overviewRoles.ts';
import { DateRangeField } from './DateRangeField.tsx';
import { SearchableSelect } from './SearchableSelect.tsx';
import { parseDisplayDateToIso } from '../../../shared/validation.ts';
import type { OverviewTarget } from './OverviewHome.tsx';
import type { FilterValues } from '../services/savedFiltersService.ts';
import {
  Bar, BlockBody, BlockError, ChurnLine, FfmBars, FfmDrawer, FunnelSteps, KpiStrip, More, Num, Panel, RecordsDrawer, TasksDrawer, ffmText, fmt, pct1, useBlock, type Block, type KpiCell,
} from './ControlParts.tsx';
import { BTN, CARD, FIELD, FilterField, H, SortTh, useSort } from './ui.tsx';

interface Props {
  user: UserProfile;
  dropdowns: DropdownDataResponse;
  onNavigate: (tab: OverviewTarget) => void;
  onOpenCandidate: (id: number) => void;
  onOpenStuck: () => void;
  onOpenList: (f: Partial<FilterValues>) => void;
}
type Open =
  | { kind: 'records'; title: string; note: string; metric: DrillMetric; load: () => Promise<DrillRow[]> }
  | { kind: 'ffm'; title: string; site: string; block: FfmBlock }
  | { kind: 'tasks'; title: string; tasks: TeamTask[] };
const dmy = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const relative = (cur: number, prev: number) => (prev ? ((cur - prev) / prev) * 100 : null);
const points = (cur: number | null, prev: number | null) => (cur === null || prev === null ? null : (cur - prev) * 100);

export const ControlCenter: React.FC<Props> = ({ user, dropdowns, onNavigate, onOpenCandidate, onOpenStuck, onOpenList }) => {
  const kind = overviewKind(user), isAdmin = kind === 'admin';
  const members = useMemo(() => (isAdmin ? [] : [...new Set([user.pic_code ?? '', ...(user.managed_pics ?? [])].filter(Boolean))]), [isAdmin, user.pic_code, user.managed_pics]);

  /* ---------- bộ lọc trên địa chỉ ---------- */
  // TA dán địa chỉ của người khác: bỏ mã TA ngoài phạm vi của mình.
  const read = (query: string) => { const got = parseCenterQuery(query); return isAdmin || !got.pic || members.includes(got.pic) ? got : { ...got, pic: '' }; };
  const [f, put] = useRouteState<CenterFilters>('#/overview', read, centerQuery);
  const [customOpen, setCustomOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [open, setOpen] = useState<Open | null>(null);

  const meta = useBlock(`meta${refresh}`, () => reportService.getMeta());
  const today = meta.data?.today ?? '';
  const [from, to] = useMemo<[string, string]>(() => (today ? centerRange(f, today, meta.data?.minDate ?? '') : ['', '']), [f, today, meta.data]);
  const [pf, pt] = useMemo<[string, string]>(() => (from ? prevRange(from, to) : ['', '']), [from, to]);
  const filters = useMemo(() => ({ site: f.site, dept: f.dept, pic: f.pic }), [f.site, f.dept, f.pic]);
  const key = from ? JSON.stringify([from, to, filters, today, refresh]) : '';
  const loads = useMemo(() => nowLoader(), [refresh]);
  const per = periodKind(from, to);
  const refDay = to && to < today ? to : today;

  /* ---------- từng khối tải riêng ---------- */
  const totals = useBlock(key && `t${key}`, async () => {
    const [T, P] = await Promise.all([reportService.getTotals(from, to, filters, today), reportService.getTotals(pf, pt, filters, today)]);
    return { T, P };
  });
  const byPic = useBlock(key && `p${key}`, () => reportService.getGroupTotals(from, to, filters, 'pic', today));
  const bySite = useBlock(key && `s${key}`, () => reportService.getGroupTotals(from, to, filters, 'site', today));
  // Luôn lấy đủ 12 tháng để có đường xu hướng, kể cả khi đang lọc một tuần.
  const trend = useBlock(key && `c${key}`, () => {
    const y = Number(refDay.slice(0, 4)), m = Number(refDay.slice(5, 7));
    const back = dayToIso(Date.UTC(y, m - 12, 1) / 86400000);
    return reportService.getTrend(from < back ? from : back, to, filters);
  });
  const left = useBlock(key && `l${key}`, () => drillService.rows('left', from, to, filters, today));
  const split = useBlock(refDay && `w${refDay}${refresh}`, async () => {
    const wk = weekNumberOf(isoWeekKey(refDay)), mon = mondayOf(refDay);
    const year = wk?.year ?? Number(refDay.slice(0, 4)), week = wk?.week ?? 1;
    const s = await loads.split(year, week, mon, dayToIso(isoToDay(mon) + 6));
    // Tuần 53/2026: số FFM hiện theo bảng 2027 (kỳ trước vẫn so với bảng 2026); Needs để chia target giữ nguồn cũ.
    const moved = await loads.moved(year, week).catch(() => null);
    const older = moved ? withoutMovedWeek(liveFfm(s)) : null;
    let positions = moved ?? liveFfm(s);
    if (!positions.length) {
      // Đầu năm, sheet FFM của năm mới chưa nhập: hiện số của năm gần nhất (như Tổng quan cũ).
      const [last] = await ffmService.years();
      if (last) { const x = await ffmService.load(last); positions = liveFfm(x); }
    }
    return { positions, older, funnel: s.settings.funnel, splitters: s.settings.splitters, rows: withActuals(splitWeek(needsOfWeek(s.positions, week), s.manual, s.settings), s.actuals), year };
  });
  const monthTarget = useBlock(per === 'month' ? `m${from}${refresh}` : '', () => opsService.getTargets('month', monthOf(from)));
  const team = useBlock(`o${refresh}`, () => overviewService.team());
  const pending = useBlock(`a${refresh}`, async () => {
    const [seats, dd, rehire, dc] = await Promise.all([
      seatService.list(),
      isAdmin ? adminService.listDropdownRequests() : [],
      isAdmin ? rehireService.notices() : null,
      isAdmin ? dcHubService.loadRequests() : null,
    ]);
    const all: { label: string; n: number; tab: OverviewTarget }[] = [
      { label: 'Yêu cầu của DC', n: (dc?.requests ?? []).filter((r) => r.status === 'pending').length, tab: 'dc_hub' },
      { label: 'Yêu cầu mã ghế', n: countSeatOpen(seats, { team: kind === 'manager', isAdmin, userId: user.id }), tab: 'seat_codes' },
      { label: 'Đề xuất danh mục', n: countDropdownPending(dd), tab: 'droplist' },
      { label: 'Đề nghị tuyển lại', n: rehire?.pending ?? 0, tab: 'rehire' },
    ];
    return all.filter((x) => x.n > 0 && (['droplist', 'rehire', 'dc_hub'].includes(x.tab) ? isAdmin : canSeeTab(user, x.tab)));
  });

  /* ---------- FFM và target: cùng phạm vi miền / người với Tổng quan cũ ---------- */
  const ffm = useMemo(() => {
    if (!split.data || !from) return null;
    const { positions, older, rows, splitters } = split.data;
    const regions = myRegions({ isAdmin, username: user.username, members }, splitters, rows);
    const scope = { ...filters, regions };
    const week = ffmWeekAt(positions, to, today);
    // Kỳ trước khác năm thì không có trong bộ số đang tải.
    const prevWeek = pt.slice(0, 4) === String(split.data.year) ? ffmWeekAt(older ?? positions, pt, today) : null;
    return { now: ffmBlock(positions, scope, week), prev: prevWeek && prevWeek !== week ? ffmBlock(older ?? positions, scope, prevWeek) : null };
  }, [split.data, from, to, pt, today, filters, isAdmin, members, user.username]);

  const target = useMemo(() => {
    const none = { ob: null as number | null, leads: null as number | null, byPic: new Map<string, number>() };
    if (per === 'week' && split.data) {
      const inDept = f.dept ? new Set(split.data.positions.filter((p) => p.dept === f.dept).map((p) => `${p.site}|${p.position}`)) : null;
      const rows = split.data.rows.filter((r) => (isAdmin || members.includes(r.pic)) && (!f.pic || r.pic === f.pic) && (!f.site || r.site === f.site) && (!inDept || inDept.has(`${r.site}|${r.position}`)));
      const sum = funnelOf(rows, split.data.funnel);
      const m = new Map<string, number>();
      for (const r of rows) m.set(r.pic, (m.get(r.pic) ?? 0) + r.target);
      return { ob: sum.target || null, leads: Math.round(sum.plan[0] ?? 0) || null, byPic: m };
    }
    if (per === 'month' && monthTarget.data && !f.site) {
      const list = monthTarget.data.targets.filter((x) => !x.position && x.dept === f.dept);
      return { ob: list.find((x) => x.pic === f.pic)?.value ?? null, leads: null, byPic: new Map(list.filter((x) => x.pic && (!f.pic || x.pic === f.pic)).map((x) => [x.pic, x.value])) };
    }
    return none;
  }, [per, split.data, monthTarget.data, f.pic, f.site, f.dept, isAdmin, members]);

  /* ---------- mở hồ sơ đằng sau số ---------- */
  const scopeText = (x: { site?: string; dept?: string; pic?: string }) => [x.site, x.dept, x.pic].filter(Boolean).join(' · ');
  const drill = (metric: DrillMetric, title: string, more: { site?: string; pic?: string } = {}, a = from, b = to) => {
    const w = { ...filters, ...more };
    setOpen({ kind: 'records', title, metric, note: [`${dmy(a)} – ${dmy(b)}`, scopeText(w)].filter(Boolean).join(' · '), load: () => drillService.rows(metric, a, b, w, today) });
  };
  const openFfm = (site = '', block = ffm?.now) => { if (block) setOpen({ kind: 'ffm', title: site ? `FFM ${site}` : 'FFM theo kho và vị trí', site, block }); };
  const openTargets = (pic: string) => { focusTarget(pic === BLANK_GROUP ? '' : pic); onNavigate('targets'); };
  const listOf = (r: FfmLine, position = true) => { setOpen(null); onOpenList({ site: r.site, ...(position ? { position: r.position } : {}) }); };

  /* ---------- dải chỉ số ---------- */
  const T = totals.data?.T, P = totals.data?.P;
  const R = T ? rates(T) : null, RP = P ? rates(P) : null;
  const churn = trend.data ? lastChurn(trend.data, from, to, today) : null;
  const count = (v: number | undefined, tg: number | null): KpiCell['target'] => (tg === null || v === undefined ? null : { text: fmt(tg), ok: v >= tg, gap: tg > 0 ? `${Math.round((v / tg) * 100)}%` : undefined });
  const rate = (v: number | null | undefined, tg: number, den: number): KpiCell['target'] => ({ text: `≥ ${Math.round(tg * 100)}%`, ok: v === null || v === undefined || den < MIN_SAMPLE ? null : v >= tg });
  const cells: KpiCell[] = [
    { key: 'ffm', label: 'FFM', block: split, value: pct1(ffm?.now?.ratio), onOpen: ffm?.now ? () => openFfm() : undefined,
      target: { text: '≥ 95%', ok: ffm?.now?.ratio == null ? null : ffm.now.ratio >= 0.95, gap: ffm?.now && ffm.now.request > ffm.now.actual ? `-${fmt(ffm.now.request - ffm.now.actual)}` : undefined },
      delta: { v: points(ffm?.now?.ratio ?? null, ffm?.prev?.ratio ?? null), unit: 'điểm', goodUp: true } },
    { key: 'ob', label: 'Nhận việc (OB)', block: totals, value: fmt(T?.ob), onOpen: T?.ob ? () => drill('ob', 'Nhận việc (OB)') : undefined, target: count(T?.ob, target.ob), delta: { v: T && P ? relative(T.ob, P.ob) : null, unit: '%', goodUp: true } },
    { key: 'leads', label: 'Leads', block: totals, value: fmt(T?.leads), onOpen: T?.leads ? () => drill('leads', 'Leads') : undefined, target: count(T?.leads, target.leads), delta: { v: T && P ? relative(T.leads, P.leads) : null, unit: '%', goodUp: true } },
    { key: 'cr', label: 'Chuyển đổi OB / Leads', block: totals, value: pct1(R?.cr), onOpen: T?.ob ? () => drill('ob', 'Nhận việc (OB)') : undefined, target: rate(R?.cr, THRESH.cr, T?.leads ?? 0), delta: { v: points(R?.cr ?? null, RP?.cr ?? null), unit: 'điểm', goodUp: true } },
    { key: 'er30', label: 'Còn làm sau 30 ngày', block: totals, value: pct1(R?.er30), onOpen: T?.er30n ? () => drill('er30', 'Còn làm sau 30 ngày') : undefined, target: rate(R?.er30, THRESH.er30, T?.er30d ?? 0), delta: { v: points(R?.er30 ?? null, RP?.er30 ?? null), unit: 'điểm', goodUp: true } },
    { key: 'churn', label: churn ? `Nghỉ việc ${monthLabel(churn.cur.month)}` : 'Nghỉ việc', block: trend, value: pct1(churn?.cur.churn), target: null,
      onOpen: churn?.cur.att ? () => { const [a, b] = monthBounds(churn.cur.month); drill('left', `Nghỉ việc ${monthLabel(churn.cur.month)}`, {}, a, b); } : undefined,
      delta: { v: points(churn?.cur.churn ?? null, churn?.prev?.churn ?? null), unit: 'điểm', goodUp: false } },
  ];

  /* ---------- cần chú ý ---------- */
  const late = useMemo(() => {
    const ok = (pic: string) => !f.pic || pic === f.pic;
    return (team.data?.task_counts ?? []).filter((c) => c.overdue > 0 && ok(c.pic)).sort((a, b) => b.overdue - a.overdue);
  }, [team.data, f.pic]);
  const stuck = (team.data?.stuck_counts ?? []).reduce((s, x) => s + (!f.pic || x.pic === f.pic ? x.n : 0), 0);
  const slowSites = behind(ffm?.now?.sites ?? []), slowPos = behind(ffm?.now?.positions ?? []);
  const steps = T ? funnelSteps(T) : [];
  const reasons = useMemo(() => reasonCounts(left.data ?? []), [left.data]);
  const chart = (trend.data ?? []).filter((p) => p.month <= today.slice(0, 7)).slice(-12);

  const opt = meta.data?.options;
  // TA đã tắt trong drop-list không hiện ở ô lọc, như Báo cáo.
  const picks = isAdmin ? (opt?.pic ?? []).filter((v) => !dropdowns.lists.pic?.some((o) => o.value === v && !o.active)) : members;
  const dirty = Boolean(centerQuery(f));
  const setPreset = (v: string) => {
    if (v === 'custom') { setCustomOpen(true); return; }
    setCustomOpen(false);
    put({ preset: v as Preset, from: '', to: '' });
  };

  return (
    <div className="space-y-4 text-ink">
      <div className={`${CARD} flex flex-wrap items-end gap-x-3 gap-y-4 px-4 pb-3 pt-4`} role="search" aria-label="Bộ lọc chung">
        <FilterField label="Kỳ" className="w-40">
          <select aria-label="Kỳ" className={FIELD} value={customOpen ? 'custom' : f.preset} onChange={(e) => setPreset(e.target.value)}>
            {PRESET_LABELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </FilterField>
        {(customOpen || f.preset === 'custom') && (
          <DateRangeField label="Khoảng ngày" from={dmy(f.from)} to={dmy(f.to)} onChange={(a, b) => {
            const [x, y] = [parseDisplayDateToIso(a).iso, parseDisplayDateToIso(b).iso];
            if (x && y && x <= y) { put({ preset: 'custom', from: x, to: y }); setCustomOpen(false); }
          }} />
        )}
        <FilterField label="Kho" className="w-52"><SearchableSelect value={f.site} options={opt?.site ?? []} placeholder="Tất cả kho" onChange={(v) => put({ site: v })} /></FilterField>
        <FilterField label="Phòng ban" className="w-48"><SearchableSelect value={f.dept} options={opt?.dept ?? []} placeholder="Tất cả phòng ban" onChange={(v) => put({ dept: v })} /></FilterField>
        {picks.length > 1 && <FilterField label="TA" className="w-48"><SearchableSelect value={f.pic} options={picks} placeholder="Tất cả TA" onChange={(v) => put({ pic: v })} /></FilterField>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted tabular-nums" data-no-i18n>{from && `${dmy(from)} – ${dmy(to)}`}</span>
          {dirty && <button type="button" className={BTN.outline} onClick={() => { setCustomOpen(false); put(parseCenterQuery('')); }}>Xóa lọc</button>}
          <button type="button" className={BTN.outline} onClick={() => setRefresh((n) => n + 1)}><RefreshCw className="h-4 w-4" aria-hidden /><span>Tải lại</span></button>
        </div>
      </div>
      {meta.error && <BlockError block={meta} />}

      {today && (
        <ControlNow username={user.username} isAdmin={isAdmin} members={members} today={today} filters={filters} loads={loads} refresh={refresh}
          onDrill={drill} onFfm={(block, site) => openFfm(site, block)} onTargets={openTargets} onJob={(site, position) => onOpenList({ site, position })}
          onRecords={(title, metric, [a, b], rows) => setOpen({ kind: 'records', title, metric, note: [`${dmy(a)} – ${dmy(b)}`, scopeText(filters)].filter(Boolean).join(' · '), load: async () => rows })} />
      )}

      <h2 className={H.section}>Theo kỳ đang chọn</h2>
      <KpiStrip cells={cells} />

      {/* ---------- cần chú ý ---------- */}
      <section data-tour="ov-todo" className={`${CARD} min-w-0`}>
        <header className="border-b border-line px-4 py-3"><h3 className={H.card}>Cần chú ý</h3></header>
        <div className="grid divide-y divide-line lg:grid-cols-2 lg:divide-y-0 xl:grid-cols-4 [&>*]:min-w-0 [&>*]:p-4 lg:[&>*+*]:border-l lg:[&>*]:border-line">
          <Watch title="Kho dưới 95% FFM" n={slowSites.length} block={split} empty="Không có kho nào dưới 95%.">
            {slowSites.map((r) => <WatchRow key={r.key} raw label={r.site} sub={`${pct1(r.t.ffmRq)}`} tone={ffmTone(r.t.ffmRq) === 'bad' ? 'bad' : 'warn'} n={r.t.gap} unit="thiếu" onClick={() => listOf(r, false)} />)}
          </Watch>
          <Watch title="Vị trí thiếu nhiều người" n={slowPos.length} block={split} empty="Không có vị trí nào dưới 95%.">
            {slowPos.map((r) => <WatchRow key={r.key} raw label={r.position} sub={`${r.site} · ${pct1(r.t.ffmRq)}`} tone={ffmTone(r.t.ffmRq) === 'bad' ? 'bad' : 'warn'} n={r.t.gap} unit="thiếu" onClick={() => listOf(r)} />)}
          </Watch>
          <Watch title="Việc quá hạn, hồ sơ kẹt" n={late.length + (stuck ? 1 : 0)} block={team} empty="Không có việc quá hạn hay hồ sơ kẹt." hint={f.site || f.dept ? 'Khối này không lọc theo kho và phòng ban.' : undefined}>
            {stuck > 0 && <WatchRow label="Hồ sơ kẹt" tone="warn" n={stuck} unit="hồ sơ" onClick={onOpenStuck} />}
            {late.map((c) => <WatchRow key={c.pic || '-'} raw={Boolean(c.pic)} label={c.pic || 'Việc chưa gắn TA'} tone="bad" n={c.overdue} unit="việc" onClick={() => setOpen({ kind: 'tasks', title: c.pic || 'Việc chưa gắn TA', tasks: (team.data?.tasks ?? []).filter((k) => k.owner_pic === c.pic && k.due < (team.data?.today ?? '')) })} />)}
          </Watch>
          <Watch title="Đang chờ duyệt" n={pending.data?.length ?? 0} block={pending} empty="Không có yêu cầu nào đang chờ." hint={dirty ? 'Khối này không áp bộ lọc.' : undefined}>
            {(pending.data ?? []).map((x) => <WatchRow key={x.tab} label={x.label} tone="none" n={x.n} unit="yêu cầu" onClick={() => onNavigate(x.tab)} />)}
          </Watch>
        </div>
      </section>

      {/* ---------- FFM + phễu ---------- */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="FFM theo kho" hint={ffm?.now && <><span>Số đang có / số cần, tuần</span> <span data-no-i18n>W{weekLabel(ffm.now.week)}</span>. <span>Vạch đen là mốc 95%.</span></>}>
          <BlockBody block={split} empty={!ffm?.now?.sites.length} emptyText="Chưa có số FFM cho bộ lọc này.">
            <FfmBars rows={ffm?.now?.sites ?? []} onOpen={(r) => openFfm(r.site)} />
          </BlockBody>
        </Panel>
        <Panel title="Phễu tuyển dụng" hint="Mỗi bước đếm theo ngày của chính bước đó, nên tỷ lệ có thể vượt 100% ở kỳ ngắn. Bên phải: tỷ lệ từ bước trước / ngưỡng.">
          <BlockBody block={totals} empty={!steps.some((s) => s.n > 0)} emptyText="Chưa có hồ sơ nào trong kỳ này.">
            <FunnelSteps steps={steps} onOpen={(k, label) => drill(k, label)} />
          </BlockBody>
        </Panel>
      </div>

      {/* ---------- hiệu quả ---------- */}
      <PerfPanel title="Hiệu quả theo TA" first="TA" block={byPic} rows={picRows(byPic.data ?? [], target.byPic)} mode="pic"
        onOpen={(m, label, name) => drill(m, `${label} · ${name}`, { pic: name })} onPick={(name) => name !== BLANK_GROUP && picks.length > 1 && put({ pic: name })} />
      <PerfPanel title="Hiệu quả theo kho" first="Kho" block={bySite} mode="site"
        rows={siteRows(bySite.data ?? [], ffm?.now?.sites ?? [])}
        onOpen={(m, label, name) => drill(m, `${label} · ${name}`, { site: name })} onFfm={openFfm} onPick={(name) => name !== BLANK_GROUP && put({ site: name })} />

      {/* ---------- nghỉ việc ---------- */}
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <Panel title="Xu hướng nghỉ việc" hint="12 tháng gần nhất. Số nghỉ trong tháng / (số đang làm đầu tháng + OB trong tháng).">
          <BlockBody block={trend} empty={!chart.some((p) => p.churn !== null)} emptyText="Chưa có số nghỉ việc.">
            <ChurnLine points={chart} onOpen={(p) => { const [a, b] = monthBounds(p.month); drill('left', `Nghỉ việc ${monthLabel(p.month)}`, {}, a, b); }} />
          </BlockBody>
        </Panel>
        <Panel title="Lý do nghỉ việc" hint={<><span>Người nghỉ trong kỳ đang chọn:</span> <b data-no-i18n>{fmt(left.data?.length)}</b></>}>
          <BlockBody block={left} empty={!reasons.length} emptyText="Không có ai nghỉ trong kỳ này.">
            <ul className="space-y-0.5">
              {reasons.map(([name, n]) => (
                <li key={name}>
                  <button type="button" onClick={() => setOpen({ kind: 'records', title: name, metric: 'left', note: `${dmy(from)} – ${dmy(to)}`, load: async () => (left.data ?? []).filter((r) => (r.attrition_reason?.trim() || NO_REASON) === name) })}
                    className="grid w-full grid-cols-[minmax(0,1fr)_minmax(60px,1fr)_2.5rem_3.5rem] items-center gap-3 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-ice">
                    <span className="truncate" title={name}>{name}</span><Bar part={n / reasons.reduce((m, x) => Math.max(m, x[1]), 1)} tone={name === NO_REASON ? 'none' : undefined} />
                    <b className="text-right tabular-nums" data-no-i18n>{fmt(n)}</b><span className="text-right text-xs tabular-nums text-ink-soft" data-no-i18n>{pct1(n / (left.data?.length || 1))}</span>
                  </button>
                </li>
              ))}
            </ul>
          </BlockBody>
        </Panel>
      </div>

      {open?.kind === 'records' && <RecordsDrawer title={open.title} note={open.note} metric={open.metric} load={open.load} onOpen={onOpenCandidate} onClose={() => setOpen(null)} />}
      {open?.kind === 'tasks' && <TasksDrawer title={open.title} tasks={open.tasks} onOpen={onOpenCandidate} onClose={() => setOpen(null)} />}
      {open?.kind === 'ffm' && (() => {
        const rows = open.block.positions.filter((r) => !open.site || r.site === open.site);
        const s = open.site ? open.block.sites.find((x) => x.site === open.site)?.t : open.block;
        return <FfmDrawer title={open.title} week={open.block.week} total={s ?? { request: 0, actual: 0 }} rows={rows} onCandidates={(r) => listOf(r)} onFfm={canSeeTab(user, 'ffm') ? () => { setOpen(null); onNavigate('ffm'); } : undefined} onClose={() => setOpen(null)} />;
      })()}
    </div>
  );
};

/* ---------- cột "Cần chú ý" ---------- */
const Watch: React.FC<{ title: string; n: number; block: Block<unknown>; empty: string; hint?: string; children: React.ReactNode }> = ({ title, n, block, empty, hint, children }) => {
  const [all, setAll] = useState(false);
  const rows = React.Children.toArray(children);
  return (
    <div>
      <h4 className="mb-1 flex items-baseline justify-between gap-2 text-sm font-semibold"><span>{title}</span>{block.data !== null && <span className="tabular-nums text-ink-soft" data-no-i18n>{n}</span>}</h4>
      {hint && <p className="mb-1 text-xs text-muted">{hint}</p>}
      <BlockBody block={block} empty={rows.length === 0} emptyText={empty}>
        <ul className="-mx-1.5">{all ? rows : rows.slice(0, 5)}</ul>
        <More n={rows.length} limit={5} all={all} onToggle={() => setAll((v) => !v)} />
      </BlockBody>
    </div>
  );
};
const DOT = { bad: 'bg-bad-fill', warn: 'bg-warn-fill', none: 'bg-steel' } as const;
const WatchRow: React.FC<{ label: string; sub?: string; raw?: boolean; tone: keyof typeof DOT; n: number; unit: string; onClick: () => void }> = ({ label, sub, raw, tone, n, unit, onClick }) => (
  <li>
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-ice">
      <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden />
      <span className="min-w-0 flex-1"><span className="block truncate font-medium" title={label} {...(raw ? { 'data-no-i18n': true } : {})}>{label}</span>{sub && <span className="block truncate text-xs text-muted" data-no-i18n>{sub}</span>}</span>
      <span className="shrink-0 text-xs text-ink-soft"><span>{unit}</span> <b className="text-sm tabular-nums text-ink" data-no-i18n>{fmt(n)}</b></span>
      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
    </button>
  </li>
);

/* ---------- bảng hiệu quả ---------- */
interface PerfRow { name: string; t: Totals | null; target: number | null; ffm: FfmLine['t'] | null }
function siteRows(rec: [string, Totals][], ffm: FfmLine[]): PerfRow[] {
  const by = new Map<string, PerfRow>(rec.map(([name, t]) => [name, { name, t, target: null, ffm: null }]));
  for (const x of ffm) by.set(x.site, { ...(by.get(x.site) ?? { name: x.site, t: null, target: null }), ffm: x.t });
  return [...by.values()];
}
/** TA có target mà chưa có hồ sơ nào trong kỳ vẫn phải hiện: đó chính là người đang chậm nhất. */
function picRows(rec: [string, Totals][], target: Map<string, number>): PerfRow[] {
  const seen = new Set(rec.map(([name]) => name));
  return [
    ...rec.map(([name, t]) => ({ name, t, target: target.get(name) ?? null, ffm: null })),
    ...[...target].filter(([name, n]) => name && n > 0 && !seen.has(name)).map(([name, n]) => ({ name, t: blank(), target: n, ffm: null })),
  ];
}
type PerfKey = 'name' | 'ob' | 'done' | 'leads' | 'r1' | 'r2' | 'cr' | 'er30' | 'ffm' | 'gap';
const perfValue = (r: PerfRow, k: PerfKey): number | string | null => {
  if (k === 'name') return r.name;
  if (k === 'ffm') return r.ffm?.ffmRq ?? null;
  if (k === 'gap') return r.ffm ? r.ffm.gap : null;
  if (k === 'done') return r.target && r.t ? r.t.ob / r.target : null;
  if (!r.t) return null;
  if (k === 'cr') return rates(r.t).cr;
  if (k === 'er30') return rates(r.t).er30;
  return r.t[k];
};
const PerfPanel: React.FC<{
  title: string; first: string; mode: 'pic' | 'site'; block: Block<unknown>; rows: PerfRow[];
  onOpen: (m: DrillMetric, label: string, name: string) => void; onPick: (name: string) => void; onFfm?: (site: string) => void;
}> = ({ title, first, mode, block, rows, onOpen, onPick, onFfm }) => {
  const [all, setAll] = useState(false);
  const { sorted, sort, toggle } = useSort<PerfRow, PerfKey>(rows, perfValue);
  const maxOb = Math.max(1, ...rows.map((r) => r.t?.ob ?? 0)), maxLeads = Math.max(1, ...rows.map((r) => r.t?.leads ?? 0));
  const th = (k: PerfKey, label: string, right = true) => <SortTh key={k} k={k} sort={sort} toggle={toggle} right={right} className="px-3 py-2 text-xs">{label}</SortTh>;
  const td = 'px-3 py-2 text-right tabular-nums';
  const low = (v: number | string | null, tg: number) => (typeof v === 'number' && v < tg ? 'text-bad font-semibold' : '');
  return (
    <Panel title={title} hint={<><span>Bấm tiêu đề cột để sắp xếp, bấm số để xem hồ sơ. Tỷ lệ tính trên dưới 10 người không tô màu.</span></>}>
      <BlockBody block={block} empty={rows.length === 0} emptyText="Chưa có hồ sơ nào trong kỳ này.">
        <div className="-mx-4 overflow-x-auto">
          <table className="tbl w-full min-w-[760px] text-sm">
            <thead><tr>
              {th('name', first, false)}
              {mode === 'site' && <>{th('ffm', 'FFM')}{th('gap', 'Thiếu')}</>}
              {th('ob', 'Nhận việc')}
              {mode === 'pic' && th('done', '% target')}
              {th('leads', 'Leads')}{th('r1', 'R1 đạt')}{th('r2', 'R2 đạt')}{th('cr', 'OB / Leads')}{th('er30', 'Còn làm sau 30 ngày')}
            </tr></thead>
            <tbody>
              {(all ? sorted : sorted.slice(0, 10)).map((r) => {
                const v = (k: PerfKey) => perfValue(r, k);
                const num = (k: 'ob' | 'leads' | 'r1' | 'r2', label: string) => <Num v={r.t?.[k] ?? null} label={`${label} ${r.name}`} onOpen={() => onOpen(k, label, r.name)} />;
                const done = v('done');
                return (
                  <tr key={r.name} className="border-t border-line hover:bg-ice">
                    <td className="whitespace-nowrap px-3 py-2"><button type="button" title="Lọc theo dòng này" onClick={() => onPick(r.name)} className="text-left font-medium hover:underline" data-no-i18n>{r.name}</button></td>
                    {mode === 'site' && (
                      <>
                        <td className={td}><span className="ml-auto flex w-32 items-center gap-2"><Bar part={r.ffm?.ffmRq ?? 0} tone={ffmTone(r.ffm?.ffmRq ?? null)} /><Num v={r.ffm ? 1 : 0} text={pct1(r.ffm?.ffmRq)} label={`FFM ${r.name}`} onOpen={() => onFfm?.(r.name)} className={`w-14 shrink-0 text-right font-bold ${ffmText(r.ffm?.ffmRq ?? null)}`} /></span></td>
                        <td className={td} data-no-i18n>{r.ffm ? (r.ffm.gap > 0 ? fmt(r.ffm.gap) : 0) : '–'}</td>
                      </>
                    )}
                    <td className={td}><span className="ml-auto flex w-28 items-center gap-2"><Bar part={(r.t?.ob ?? 0) / maxOb} /><span className="w-10 shrink-0 font-bold">{num('ob', 'Nhận việc')}</span></span></td>
                    {mode === 'pic' && <td className={td} data-no-i18n>{r.target ? <><b className={typeof done === 'number' && done < 1 ? 'text-bad' : 'text-good'}>{Math.round(Number(done) * 100)}%</b> <span className="text-xs text-muted">/ {fmt(r.target)}</span></> : '–'}</td>}
                    <td className={td}><span className="ml-auto flex w-28 items-center gap-2"><Bar part={(r.t?.leads ?? 0) / maxLeads} /><span className="w-12 shrink-0">{num('leads', 'Leads')}</span></span></td>
                    <td className={td}>{num('r1', 'R1 đạt')}</td><td className={td}>{num('r2', 'R2 đạt')}</td>
                    <td className={`${td} ${(r.t?.leads ?? 0) >= MIN_SAMPLE ? low(v('cr'), THRESH.cr) : ''}`} data-no-i18n>{pct1(v('cr') as number | null)}</td>
                    <td className={`${td} ${(r.t?.er30d ?? 0) >= MIN_SAMPLE ? low(v('er30'), THRESH.er30) : ''}`} data-no-i18n>{pct1(v('er30') as number | null)}{r.t && r.t.er30d > 0 && <span className="text-xs font-normal text-muted"> ({r.t.er30n}/{r.t.er30d})</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <More n={rows.length} limit={10} all={all} onToggle={() => setAll((x) => !x)} />
      </BlockBody>
    </Panel>
  );
};

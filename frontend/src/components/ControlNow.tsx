// Hai hàng đầu màn Điều hành: "Tháng này" và "Tuần này". Luôn là kỳ hiện tại, không theo ô Kỳ; vẫn theo Kho, Phòng ban, TA.
// Phần tính ở shared/controlNow.ts. Mỗi thẻ tự báo đang tải / lỗi như các khối khác.
import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { reportService, type OptionKey } from '../services/reportService.ts';
import { opsService } from '../services/opsService.ts';
import { controlNowService, type NowFilters, type NowLoader } from '../services/controlNowService.ts';
import { MIN_SAMPLE, THRESH, blank, monthLabel, monthOf, rates, type Totals } from '../../../shared/dashboardCalc.ts';
import { behind, funnelSteps, type DrillMetric, type DrillRow, type FfmBlock, type FunnelStep } from '../../../shared/controlCenter.ts';
import {
  activeJobs, dropRounds, fulfilRows, hcPeriod, lossesIn, mainDrop, monthTargets, nowSpans, pctOf, regionTargets, personTargets, weekCount, weekRef, weeksOfMonth, yearsOf,
  type DropRound, type Fulfil, type FulfilRow, type HcPeriod, type Job, type Loss, type Span, type WeekRef,
} from '../../../shared/controlNow.ts';
import { ffmTone } from '../../../shared/ffm.ts';
import type { ReasonRound } from '../../../shared/reasonRules.ts';
import { needsOfWeek, splitWeek, withActuals, type ActualCount, type SplitRow } from '../../../shared/taSplit.ts';
import { groupName, picsOf } from '../../../shared/taTargetReport.ts';
import { overviewService } from '../services/overviewService.ts';
import { taSplitService } from '../services/taSplitService.ts';
import { addDays } from './overviewCalc.ts';
import { myRegions, statusOf, weakest } from './overviewRoles.ts';
import { Bar, BlockBody, More, Num, Panel, ffmText, fmt, pct1, useBlock, type Block } from './ControlParts.tsx';
import { H, LINK_BTN, TONE_TEXT } from './ui.tsx';

export interface NowProps {
  username: string;
  isAdmin: boolean;
  members: string[];
  today: string;
  filters: NowFilters;
  loads: NowLoader;
  refresh: number;
  onDrill: (metric: DrillMetric, title: string, more: { site?: string; pic?: string }, from: string, to: string) => void;
  onRecords: (title: string, metric: DrillMetric, span: Span, rows: DrillRow[]) => void;
  onFfm: (block: FfmBlock, site: string) => void;
  onTargets: (pic: string) => void;
}

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const pct0 = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `-${fmt(-n)}` : '0');
const doneTone = (v: number | null) => (v === null ? 'none' : v >= 1 ? 'good' : v >= 0.8 ? 'warn' : 'bad') as keyof typeof TONE_TEXT;
const ROUND_LABEL: Record<ReasonRound, string> = { r1: 'R1', r2: 'R2', ob: 'OB' };

export const ControlNow: React.FC<NowProps> = ({ username, isAdmin, members, today, filters, loads, refresh, onDrill, onRecords, onFfm, onTargets }) => {
  const spans = useMemo(() => nowSpans(today), [today]);
  const cur = weekRef(today);
  const weeks = useMemo(() => {
    const prev = weeksOfMonth(monthOf(spans.prevMonth[0]), today);
    const back = [1, 2, 3, 4].map((n) => weekRef(addDays(today, -7 * n)));
    // Mấy ngày đầu tháng có thể thuộc tuần của tháng trước: khi đó dùng luôn tuần hiện tại.
    const own = weeksOfMonth(monthOf(today), today);
    return { month: own.length ? own : [weekRef(today)], prev, back };
  }, [spans, today]);
  const span: Span = [spans.week[0] < spans.month[0] ? spans.week[0] : spans.month[0], spans.week[1] > spans.month[1] ? spans.week[1] : spans.month[1]];
  const key = JSON.stringify([today, filters, refresh]);

  /* ---------- tải ---------- */
  const split = useBlock(`split${today}${refresh}`, async () => {
    const s = await loads.split(cur.year, cur.week, ...spans.week);
    return { rows: withActuals(splitWeek(needsOfWeek(s.positions, cur.week), s.manual, s.settings), s.actuals), positions: s.positions, funnel: s.settings.funnel, splitters: s.settings.splitters, settings: s.settings, actuals: s.actuals };
  });
  const tables = useBlock(`ffm${today}${refresh}`, async () => {
    const years = yearsOf([...weeks.prev, ...weeks.month, ...weeks.back, cur]);
    return new Map(await Promise.all(years.map(async (y) => [y, await loads.year(y)] as const)));
  });
  const totals = useBlock(`sum${key}`, async () => {
    const names = ['month', 'prevMonth', 'week', 'prevWeek', 'er30', 'er60'] as const;
    const got = await reportService.getPeriodSeries(names.map((k) => ({ key: k, label: k, from: spans[k][0], to: spans[k][1] })), filters, today);
    return Object.fromEntries(names.map((k, i) => [k, got[i].t])) as Record<(typeof names)[number], Totals>;
  });
  const events = useBlock(`ev${key}`, () => controlNowService.events(span, spans.prevMonth[0], filters));
  const byPic = useBlock(`pic${key}`, () => reportService.getGroupTotals(...spans.week, filters, 'pic', today));
  // Người chung target (hai Khanh) mà hồ sơ không nằm trong số đang xem: chỉ lấy số đếm.
  const partners = useMemo(() => {
    const seen = filters.pic ? [filters.pic] : members;
    return seen.flatMap((p) => picsOf(groupName(p))).filter((p) => !seen.includes(p));
  }, [filters.pic, members]);
  const partnerMonth = useBlock(`pm${today}${refresh}${partners.join()}`, () => (partners.length ? taSplitService.actualsOf(...spans.month) : Promise.resolve([])));
  const staff = useBlock(`staff${refresh}`, async () => (await overviewService.team()).members.map((m) => m.pic));
  const goals = useBlock(`goal${monthOf(today)}${refresh}`, () => opsService.getTargets('month', monthOf(today)));

  /* ---------- FFM ---------- */
  const regions = useMemo(() => (split.data ? myRegions({ isAdmin, username, members }, split.data.splitters, split.data.rows) : null), [split.data, isAdmin, username, members]);
  const hc = useMemo(() => {
    if (!tables.data || !split.data) return null;
    const scope = { ...filters, regions }, t = tables.data;
    const lastPrev = weeks.prev[weeks.prev.length - 1];
    const one = (w: WeekRef, before: WeekRef) => hcPeriod(t, [w], before, scope);
    return {
      month: hcPeriod(t, weeks.month, lastPrev, scope), prevMonth: hcPeriod(t, weeks.prev, weeks.prev[0], scope),
      week: one(cur, weeks.back[0]), back: [0, 1, 2].map((i) => one(weeks.back[i], weeks.back[i + 1])),
    };
  }, [tables.data, split.data, filters, regions, weeks, cur.year, cur.week]);
  const ffmBlock = join(tables, split);

  /* ---------- target, job, lý do rớt ---------- */
  const inScope = useMemo(() => {
    if (!split.data) return () => false;
    const inDept = filters.dept ? new Set(split.data.positions.filter((p) => p.dept === filters.dept).map((p) => `${p.site}|${p.position}`)) : null;
    return (r: Pick<SplitRow, 'pic' | 'site' | 'position'>) => (isAdmin || members.includes(r.pic) || partners.includes(r.pic)) && (!filters.pic || r.pic === filters.pic || partners.includes(r.pic)) && (!filters.site || r.site === filters.site) && (!inDept || inDept.has(`${r.site}|${r.position}`));
  }, [split.data, filters, isAdmin, members, partners]);
  const shared = useMemo(() => (split.data?.rows ?? []).filter(inScope), [split.data, inScope]);
  const rows = useMemo(() => shared.filter((r) => !partners.includes(r.pic)), [shared, partners]);
  const partnerWeek = useMemo(() => (split.data?.actuals ?? []).filter((a) => partners.includes(a.pic) && inScope(a)), [split.data, partners, inScope]);
  const lost = useMemo(() => ({ week: lossesIn(events.data?.losses ?? [], spans.week), month: lossesIn(events.data?.losses ?? [], spans.month) }), [events.data, spans]);
  const jobs = useMemo(() => activeJobs(rows, split.data?.funnel ?? [], lost.week), [rows, split.data, lost.week]);
  // Mức 5 (TA), 2 (Intern) là của cả người, không chia theo kho hay phòng ban: đang lọc thì tuần lấy phần chia theo kho, tháng để trống.
  const base = useMemo(() => {
    if (!staff.data || filters.site || filters.dept) return undefined;
    return personTargets(filters.pic ? staff.data.filter((p) => groupName(p) === groupName(filters.pic)) : staff.data);
  }, [staff.data, filters]);
  // TA chỉ thấy hồ sơ của mình nên không so với target chung cả team.
  const monthGoal = useMemo(() => {
    const own = (goals.data?.targets ?? []).filter((x) => isAdmin || members.includes(x.pic) || partners.includes(x.pic));
    return monthTargets(filters.site ? [] : own, filters.dept, filters.pic, base, weekCount(monthOf(today)));
  }, [goals.data, filters, isAdmin, members, partners, base, today]);
  // Needs là của cả kho: người chỉ thấy hồ sơ của mình, hoặc đang lọc một TA, thì không so với target khu vực.
  const areas = useMemo(() => (isAdmin && !filters.pic && tables.data ? regionTargets(tables.data, weeks.month, filters) : undefined), [isAdmin, filters, tables.data, weeks.month]);
  const extra = useMemo(() => {
    const regionOf = new Map((split.data?.positions ?? []).map((p) => [p.site, p.region]));
    const of = (a: ActualCount, k: 'week' | 'month') => ({ pic: a.pic, site: a.site, region: regionOf.get(a.site) ?? '', week: 0, month: 0, [k]: a.counts[5] ?? 0 });
    return [...partnerWeek.map((a) => of(a, 'week')), ...(partnerMonth.data ?? []).filter((a) => partners.includes(a.pic) && inScope(a)).map((a) => of(a, 'month'))];
  }, [split.data, partnerWeek, partnerMonth.data, partners, inScope]);
  const fulfil = useMemo(() => fulfilRows(events.data?.obs ?? [], shared, monthGoal, spans, { areas, extra, base }), [events.data, shared, monthGoal, spans, areas, extra, base]);

  const people = (s: Span) => {
    const [a, b] = s;
    const within = (d: string | null) => Boolean(d && d >= a && d <= b);
    const obs = events.data?.obs ?? [], left = events.data?.left ?? [];
    return { waiting: obs.filter((r) => r.ob_status === 'Accepted' && within(r.ob_date)), left: left.filter((r) => within(r.attrition_date)) };
  };
  const flow = (now: Totals | undefined, before: Totals | undefined, s: Span, prev: Span, losses: Loss[], er?: [Totals, Totals]) => {
    if (!now || !before || !events.data) return null;
    const p = people(s), q = people(prev);
    return (
      <FunnelCard now={now} before={before} waiting={p.waiting} left={p.left} leftBefore={q.left.length} losses={losses} er={er}
        onStage={(k, label) => onDrill(k, label, {}, ...s)} onRows={(title, metric, list) => onRecords(title, metric, s, list)} />
    );
  };
  const flowBlock = join(totals, events), goalBlock = join(join(split, join(tables, join(partnerMonth, staff))), join(events, goals));
  const T = totals.data;

  return (
    <>
      <section className="space-y-3" aria-label="Tháng này" data-tour="ov-month">
        <LineHead title="Tháng này" note={`${monthLabel(monthOf(today))} · ${dm(spans.month[0])} – ${dm(spans.month[1])}`} />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]">
          <Panel title="FFM tháng" hint="So với tháng trước.">
            <BlockBody block={ffmBlock} empty={!hc?.month} emptyText="Chưa có số FFM cho bộ lọc này.">
              {hc?.month && <HcCard now={hc.month} before={[['Tháng trước', hc.prevMonth]]} onOpen={() => onFfm(hc.month!.block, '')} />}
            </BlockBody>
          </Panel>
          <Panel title="Recruitment tháng" hint="Dưới mỗi vòng là số người rớt và lý do nhiều nhất. Bấm số để xem hồ sơ.">
            <BlockBody block={flowBlock} empty={false} emptyText="">{flow(T?.month, T?.prevMonth, spans.month, spans.prevMonth, lost.month, T ? [T.er30, T.er60] : undefined)}</BlockBody>
          </Panel>
          <Panel title="% thực đạt tháng" hint="OB / target. Mỗi tuần TA 5, Intern 2, nhân số tuần của tháng. Có số đặt riêng ở tab Chỉ tiêu thì lấy số đó.">
            <BlockBody block={goalBlock} empty={false} emptyText=""><FulfilBig f={fulfil[0].month} onTargets={() => onTargets('')} groups={fulfil.filter((r) => r.kind === 'group')} /></BlockBody>
          </Panel>
        </div>
      </section>

      <section className="space-y-3" aria-label="Tuần này" data-tour="ov-week">
        <LineHead title="Tuần này" note={`W${cur.week} · ${dm(spans.week[0])} – ${dm(spans.week[1])}`} />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Panel title="FFM tuần" hint="So với 3 tuần trước.">
            <BlockBody block={ffmBlock} empty={!hc?.week} emptyText="Chưa có số FFM cho bộ lọc này.">
              {hc?.week && (
                <>
                  <HcCard now={hc.week} before={hc.back.map((b, i) => [`W${weeks.back[i].week}`, b])} onOpen={() => onFfm(hc.week!.block, '')} />
                  <LowSites block={hc.week.block} onOpen={(site) => onFfm(hc.week!.block, site)} />
                </>
              )}
            </BlockBody>
          </Panel>
          <Panel title="Job đang tuyển" hint={<><span>Kho và vị trí Critical, Urgent trên FFM tuần này. Mỗi ô: thực tế / kế hoạch.</span> <b data-no-i18n>{split.data ? jobs.length : ''}</b></>}>
            <BlockBody block={join(split, events)} empty={!jobs.length} emptyText="Không có job nào đang tuyển.">
              <JobTable jobs={jobs} onRows={(title, round, list) => onRecords(title, round, spans.week, list)} />
            </BlockBody>
          </Panel>
          <Panel title="% thực đạt tuần, tháng" hint="OB / target. Mỗi tuần TA 5, Intern 2; tháng nhân số tuần. Khu vực: theo Needs của kho.">
            <BlockBody block={goalBlock} empty={false} emptyText=""><FulfilTable rows={fulfil} teamLabel={!isAdmin && members.length === 1 ? (partners.length ? 'Nhóm chung target' : 'Của tôi') : 'Cả team'} onTargets={onTargets} /></BlockBody>
          </Panel>
          <Panel title="Recruitment tuần" hint="So với cả tuần trước. Dưới mỗi vòng là số người rớt và lý do nhiều nhất.">
            <BlockBody block={flowBlock} empty={false} emptyText="">{flow(T?.week, T?.prevWeek, spans.week, spans.prevWeek, lost.week)}</BlockBody>
          </Panel>
        </div>
        <Panel title="Performance TA tuần" hint="Bấm mũi tên để xem đóng góp theo Site và Sub source. Số nhỏ là tỷ lệ từ bước trước, đỏ khi dưới ngưỡng.">
          <BlockBody block={join(byPic, join(join(split, staff), events))} empty={!byPic.data?.length && !rows.length} emptyText="Chưa có hồ sơ nào trong kỳ này.">
            <TaTable groups={byPic.data ?? []} rows={rows} shared={shared} base={base} staff={(staff.data ?? []).filter((p) => !filters.pic || p === filters.pic)} partnerActuals={partnerWeek} funnel={split.data?.funnel ?? []} waiting={people(spans.week).waiting} span={spans.week} filters={filters} today={today}
              onDrill={onDrill} onRows={(title, list) => onRecords(title, 'ob', spans.week, list)} onTargets={onTargets} />
          </BlockBody>
        </Panel>
      </section>
    </>
  );
};

/** Hai nguồn cùng cần cho một thẻ: lỗi hoặc đang tải của nguồn nào cũng tính. */
function join(a: Block<unknown>, b: Block<unknown>): Block<unknown> {
  return { data: a.data !== null && b.data !== null ? true : null, loading: a.loading || b.loading, error: a.error || b.error, reload: () => { if (a.error || !b.error) a.reload(); if (b.error) b.reload(); } };
}
const LineHead: React.FC<{ title: string; note: string }> = ({ title, note }) => (
  <h2 className={`${H.section} flex flex-wrap items-baseline gap-x-3`}><span>{title}</span><span className="text-sm font-normal text-muted tabular-nums" data-no-i18n>{note}</span></h2>
);

/* ---------- FFM ---------- */
const TH = 'px-1.5 py-1.5 text-right text-xs font-semibold';
const TD = 'px-1.5 py-1.5 text-right tabular-nums';
const HcCard: React.FC<{ now: HcPeriod; before: [string, HcPeriod | null][]; onOpen: () => void }> = ({ now, before, onOpen }) => {
  const line = (label: string, [a, b]: [number, number]) => (
    <tr className="border-t border-line"><td className="px-1.5 py-1.5" data-no-i18n>{label}</td><td className={TD} data-no-i18n>{fmt(a)}</td><td className={`${TD} font-bold`} data-no-i18n>{fmt(b)}</td><td className={TD} data-no-i18n>{signed(b - a)}</td></tr>
  );
  return (
    <>
      <div className="flex items-baseline gap-2">
        <Num v={1} text={pct1(now.ratio)} label="%FFM" onOpen={onOpen} className={`text-3xl font-extrabold ${ffmText(now.ratio)}`} />
        <span className="text-xs text-muted"><span data-no-i18n>W{now.ref.week}</span> · <span>Thiếu</span> <b data-no-i18n>{fmt(Math.max(0, now.request[1] - now.current[1]))}</b></span>
      </div>
      <table className="mt-2 w-full text-sm">
        <thead><tr><th /><th className={TH}>Đầu kỳ</th><th className={TH}>Cuối kỳ</th><th className={TH}>Thay đổi</th></tr></thead>
        <tbody>{line('HC request', now.request)}{line('HC current', now.current)}</tbody>
      </table>
      <table className="mt-3 w-full text-sm">
        <thead><tr><th className={`${TH} !text-left`}>So với</th><th className={TH} data-no-i18n>%FFM</th><th className={TH} data-no-i18n>Request</th><th className={TH} data-no-i18n>Current</th></tr></thead>
        <tbody>
          {before.map(([name, p]) => (
            <tr key={name} className="border-t border-line align-top">
              <td className="px-1.5 py-1.5">{name}</td>
              {p ? (
                <>
                  <td className={TD} data-no-i18n>{pct1(p.ratio)}<Diff v={now.ratio === null || p.ratio === null ? null : (now.ratio - p.ratio) * 100} good /></td>
                  <td className={TD} data-no-i18n>{fmt(p.request[1])}<Diff v={now.request[1] - p.request[1]} /></td>
                  <td className={TD} data-no-i18n>{fmt(p.current[1])}<Diff v={now.current[1] - p.current[1]} good /></td>
                </>
              ) : <td colSpan={3} className="px-1.5 py-1.5 text-right text-xs text-muted">Chưa có số</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
};
/** Chênh lệch của kỳ này so với dòng đó. good: tăng là tốt; không ghi thì không tô màu. */
const Diff: React.FC<{ v: number | null; good?: boolean }> = ({ v, good }) => {
  if (v === null) return null;
  const n = Math.round(v * 10) / 10;
  return <span className={`block text-xs ${!n || !good ? 'text-muted' : n > 0 ? 'text-good' : 'text-bad'}`}>{n > 0 ? '▲' : n < 0 ? '▼' : '='} {fmt(Math.abs(n))}</span>;
};
const LowSites: React.FC<{ block: FfmBlock; onOpen: (site: string) => void }> = ({ block, onOpen }) => {
  const [all, setAll] = useState(false);
  const low = behind(block.sites).filter((s) => ffmTone(s.t.ffmRq) === 'bad');
  return (
    <div className="mt-4 border-t border-line pt-3">
      <h4 className="mb-1 flex justify-between text-sm font-semibold"><span>Kho dưới 90%</span><span className="tabular-nums text-ink-soft" data-no-i18n>{low.length}</span></h4>
      {!low.length && <p className="text-sm text-muted">Không có kho nào dưới 90%.</p>}
      <ul className="-mx-1.5">
        {(all ? low : low.slice(0, 5)).map((s) => (
          <li key={s.key}>
            <button type="button" onClick={() => onOpen(s.site)} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-ice">
              <span className="min-w-0 flex-1 truncate font-medium" title={s.site} data-no-i18n>{s.site}</span>
              <b className="tabular-nums text-bad" data-no-i18n>{pct1(s.t.ffmRq)}</b>
              <span className="w-20 text-right text-xs text-ink-soft"><span>Thiếu</span> <b className="tabular-nums" data-no-i18n>{fmt(s.t.gap)}</b></span>
            </button>
          </li>
        ))}
      </ul>
      <More n={low.length} limit={5} all={all} onToggle={() => setAll((v) => !v)} />
    </div>
  );
};

/* ---------- phễu ngang ---------- */
const DROP_AT: Partial<Record<FunnelStep['key'], ReasonRound>> = { r1: 'r1', r2: 'r2', ob: 'ob' };
const FunnelCard: React.FC<{
  now: Totals; before: Totals; waiting: DrillRow[]; left: DrillRow[]; leftBefore: number; losses: Loss[]; er?: [Totals, Totals];
  onStage: (k: DrillMetric, label: string) => void; onRows: (title: string, metric: DrillMetric, rows: DrillRow[]) => void;
}> = ({ now, before, waiting, left, leftBefore, losses, er, onStage, onRows }) => {
  const steps = funnelSteps(now), max = Math.max(1, ...steps.map((s) => s.n)), drops = dropRounds(losses);
  const R = rates(now), net = now.ob - left.length;
  const cohort = (label: string, n: number, d: number) => <Stat label={label} title="Người có mốc đủ ngày rơi vào tháng này: số còn làm / tổng số." value={d ? pct1(n / d) : '–'} sub={d ? `${fmt(n)}/${fmt(d)}` : ''} bad={d >= MIN_SAMPLE && n / d < THRESH.er30} />;
  return (
    <>
      <div className="@container">
        <ol className="grid grid-cols-2 gap-2 @md:grid-cols-3 @3xl:grid-cols-6">
          {steps.map((s) => {
            const round = DROP_AT[s.key], drop = round && drops.find((d) => d.round === round);
            return (
              <li key={s.key} className="min-w-0 text-sm">
                <div className="rounded-lg border border-line p-2">
                  <div className="text-xs font-semibold text-ink-soft">{s.label}</div>
                  <div className="flex items-baseline justify-between gap-1">
                    <Num v={s.n} label={s.label} onOpen={() => onStage(s.key, s.label)} className="text-xl font-extrabold" />
                    <span className="text-xs" data-no-i18n><Diff v={s.n - before[s.key]} good /></span>
                  </div>
                  <Bar part={s.n / max} />
                  <div className="mt-1 h-4 whitespace-nowrap text-xs text-muted tabular-nums" data-no-i18n>{s.rate !== null && <><b className={s.low ? 'text-bad' : 'text-ink'}>{pct1(s.rate)}</b>{s.threshold !== null && ` / ${Math.round(s.threshold * 100)}%`}</>}</div>
                </div>
                {drop && <DropList drop={drop} limit={2} onOpen={(reason) => onRows(`${ROUND_LABEL[drop.round]} · ${reason ?? 'Rớt'}`, drop.round, losses.filter((l) => l.round === drop.round && (!reason || l.reason === reason)).map((l) => l.row))} />}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="@container mt-4 border-t border-line pt-3">
      <dl className={`grid grid-cols-2 gap-3 ${er ? '@sm:grid-cols-4 @3xl:grid-cols-7' : '@sm:grid-cols-3 @lg:grid-cols-5'}`}>
        <Stat label="OB / Leads" value={pct1(R.cr)} bad={now.leads >= MIN_SAMPLE && R.cr !== null && R.cr < THRESH.cr} />
        <Stat label="Chờ OB" title="Đã accept, ngày OB trong kỳ, chưa nhận việc." value={fmt(waiting.length)} onOpen={waiting.length ? () => onRows('Chờ OB', 'ob', waiting) : undefined} />
        <Stat label="ER" title="Người nhận việc trong kỳ và hiện còn làm." value={fmt(now.er)} sub={pct1(R.erp)} onOpen={now.er ? () => onStage('er', 'ER') : undefined} />
        {er && <>{cohort('ER30', er[0].er30n, er[0].er30d)}{cohort('ER60', er[1].er60n, er[1].er60d)}</>}
        <Stat label="Nghỉ việc" title="Đếm theo ngày nghỉ trong kỳ, gồm cả người nhận việc từ trước." value={fmt(left.length)} diff={left.length - leftBefore} onOpen={left.length ? () => onRows('Nghỉ việc', 'left', left) : undefined} />
        <Stat label="Net" title="OB trừ số người nghỉ trong kỳ." value={signed(net)} bad={net < 0} diff={net - (before.ob - leftBefore)} good />
      </dl>
      </div>
    </>
  );
};
const Stat: React.FC<{ label: string; title?: string; value: string; sub?: string; bad?: boolean; diff?: number; good?: boolean; onOpen?: () => void }> = ({ label, title, value, sub, bad, diff, good, onOpen }) => (
  <div title={title}>
    <dt className="text-xs font-semibold text-ink-soft">{label}</dt>
    <dd className="flex items-baseline gap-2"><Num v={onOpen ? 1 : 0} text={value} label={label} onOpen={onOpen} className={`text-lg font-bold ${bad ? 'text-bad' : 'text-ink'}`} />
      {sub && <span className="text-xs text-muted tabular-nums" data-no-i18n>{sub}</span>}{diff !== undefined && <span data-no-i18n><Diff v={diff} good={good} /></span>}</dd>
  </div>
);
const DropList: React.FC<{ drop: DropRound; limit: number; onOpen: (reason: string | null) => void }> = ({ drop, limit, onOpen }) => (
  <div className="mt-1.5 px-1 text-xs">
    <button type="button" disabled={!drop.n} onClick={() => onOpen(null)} className="font-semibold text-bad enabled:hover:underline disabled:text-muted"><span>Rớt</span> <span className="tabular-nums" data-no-i18n>{fmt(drop.n)}</span></button>
    <ul>
      {drop.reasons.slice(0, limit).map(([reason, n]) => (
        <li key={reason}><button type="button" onClick={() => onOpen(reason)} title={reason} className="flex w-full gap-1 text-left text-ink-soft hover:underline" data-no-i18n><span className="min-w-0 flex-1 truncate">{reason}</span><b className="tabular-nums">{n}</b></button></li>
      ))}
    </ul>
  </div>
);

/* ---------- job ---------- */
const STAGE_HEAD = ['Leads', 'R1', 'LU', 'SU', 'R2'];
const JobTable: React.FC<{ jobs: Job[]; onRows: (title: string, round: ReasonRound, rows: DrillRow[]) => void }> = ({ jobs, onRows }) => {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState('');
  return (
    <>
      <div className="-mx-4 overflow-x-auto">
        <table className="tbl w-full min-w-[820px] text-sm">
          <thead><tr>
            <th className="px-3 py-2 text-left text-xs">Job</th>{STAGE_HEAD.map((s) => <th key={s} className={TH} data-no-i18n>{s}</th>)}
            <th className={TH}>OB / target</th><th className={TH}>% đạt</th><th className={TH}>OB / Leads</th><th className="px-3 py-2 text-left text-xs">Nguyên nhân rớt chính</th>
          </tr></thead>
          <tbody>
            {(all ? jobs : jobs.slice(0, 8)).map((j) => {
              const done = pctOf({ ob: j.actual[5], target: j.target }), top = mainDrop(j.drops), on = open === j.key;
              return (
                <React.Fragment key={j.key}>
                  <tr className="border-t border-line align-top hover:bg-ice">
                    <td className="px-3 py-2">
                      <button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : j.key)} className="flex items-start gap-1 text-left" data-no-i18n>
                        {on ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
                        <span><b className="font-semibold">{j.position}</b><span className="block text-xs text-muted">{[j.site, j.status, j.pics.join(', ')].filter(Boolean).join(' · ')}</span></span>
                      </button>
                    </td>
                    {STAGE_HEAD.map((s, i) => <td key={s} className={TD} data-no-i18n><b className={Math.round(j.plan[i]) > 0 && j.actual[i] < Math.round(j.plan[i]) * 0.8 ? 'text-bad' : ''}>{fmt(j.actual[i])}</b><span className="text-xs text-muted">/{fmt(Math.round(j.plan[i]))}</span></td>)}
                    <td className={TD} data-no-i18n><b>{fmt(j.actual[5])}</b><span className="text-xs text-muted">/{fmt(j.target)}</span></td>
                    <td className={`${TD} font-bold ${TONE_TEXT[doneTone(done)]}`} data-no-i18n>{pct0(done)}</td>
                    <td className={TD} data-no-i18n>{pct1(j.actual[0] ? j.actual[5] / j.actual[0] : null)}</td>
                    <td className="max-w-[220px] px-3 py-2 text-xs" data-no-i18n>{top ? <><b className="text-bad">{ROUND_LABEL[top.round]} {top.n}</b> · {top.reason} ({top.count})</> : '–'}</td>
                  </tr>
                  {on && (
                    <tr className="bg-ice"><td colSpan={10} className="px-4 py-2">
                      <div className="grid gap-4 sm:grid-cols-3">
                        {j.drops.map((d) => (
                          <div key={d.round}><b className="text-xs" data-no-i18n>{ROUND_LABEL[d.round]}</b>
                            <DropList drop={d} limit={8} onOpen={(reason) => onRows(`${j.position} · ${j.site} · ${ROUND_LABEL[d.round]}`, d.round, j.losses.filter((l) => l.round === d.round && (!reason || l.reason === reason)).map((l) => l.row))} /></div>
                        ))}
                      </div>
                    </td></tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <More n={jobs.length} limit={8} all={all} onToggle={() => setAll((v) => !v)} />
    </>
  );
};

/* ---------- % thực đạt ---------- */
const FulfilBig: React.FC<{ f: Fulfil; groups: FulfilRow[]; onTargets: () => void }> = ({ f, groups, onTargets }) => {
  const v = pctOf(f);
  return (
    <>
      <div className={`text-3xl font-extrabold tabular-nums ${TONE_TEXT[doneTone(v)]}`} data-no-i18n>{pct0(v)}</div>
      <p className="mt-1 text-sm"><span data-no-i18n>OB <b>{fmt(f.ob)}</b> / {fmt(f.target)}</span></p>
      <div className="mt-2"><Bar part={v ?? 0} tone={doneTone(v)} /></div>
      {f.target === null && <p className="mt-2 text-xs text-muted"><span>Chưa đặt target tháng.</span> <button type="button" className={LINK_BTN} onClick={onTargets}>Mở tab Chỉ tiêu</button></p>}
      {groups.length > 0 && (
        <div className="mt-4 border-t border-line pt-3"><h4 className="mb-1 text-xs font-semibold text-ink-soft">OB theo khu vực</h4>
          {groups.some((g) => g.month.target !== null) && <p className="mb-1 text-xs text-muted">Target khu vực: Needs tuần đầu tháng cộng phần phát sinh thêm ở các tuần sau. Tổng có thể khác target cả team.</p>}
          <ul className="text-sm">{groups.map((g) => {
            const p = pctOf(g.month);
            return <li key={g.name} className="flex justify-between py-0.5"><span>{g.name}</span><span className="tabular-nums" data-no-i18n>{fmt(g.month.ob)}{g.month.target !== null && <> / {fmt(g.month.target)} <b className={`ml-1 ${TONE_TEXT[doneTone(p)]}`}>{pct0(p)}</b></>}</span></li>;
          })}</ul></div>
      )}
    </>
  );
};
const FulfilTable: React.FC<{ rows: FulfilRow[]; teamLabel: string; onTargets: (pic: string) => void }> = ({ rows, teamLabel, onTargets }) => {
  const [all, setAll] = useState(false);
  const cell = (f: Fulfil) => { const v = pctOf(f); return <td className={TD} data-no-i18n><b className={TONE_TEXT[doneTone(v)]}>{pct0(v)}</b><span className="block text-xs text-muted">{fmt(f.ob)}/{fmt(f.target)}</span></td>; };
  const head = rows.filter((r) => r.kind !== 'pic'), pics = rows.filter((r) => r.kind === 'pic');
  return (
    <>
      <table className="w-full text-sm">
        <thead><tr><th /><th className={TH}>Tuần</th><th className={TH}>Tháng</th></tr></thead>
        <tbody>
          {[...head, ...(all ? pics : pics.slice(0, 8))].map((r) => (
            <tr key={r.name} className={`border-t border-line ${r.kind === 'team' ? 'bg-ice font-bold' : ''}`}>
              <td className="px-1.5 py-1.5">{r.kind === 'pic' ? <button type="button" onClick={() => onTargets(r.name)} className="text-left hover:underline" data-no-i18n>{r.name}</button> : <span className="font-semibold">{r.kind === 'team' ? teamLabel : r.name}</span>}</td>
              {cell(r.week)}{cell(r.month)}
            </tr>
          ))}
        </tbody>
      </table>
      <More n={pics.length} limit={8} all={all} onToggle={() => setAll((v) => !v)} />
    </>
  );
};

/* ---------- performance TA (bố cục PFM_TA) ---------- */
const PERF: { k: 'leads' | 'r1' | 'lu' | 'su' | 'r2' | 'ob'; label: string; rate?: 'r1p' | 'lup' | 'sup' | 'r2p' | 'obp'; den?: keyof Totals }[] = [
  { k: 'leads', label: 'Leads' }, { k: 'r1', label: 'R1', rate: 'r1p', den: 'leads' }, { k: 'lu', label: 'LU', rate: 'lup', den: 'r1' },
  { k: 'su', label: 'SU', rate: 'sup', den: 'lu' }, { k: 'r2', label: 'R2', rate: 'r2p', den: 'su' }, { k: 'ob', label: 'OB', rate: 'obp', den: 'r2' },
];
const TaTable: React.FC<{
  groups: [string, Totals][]; rows: { pic: string; target: number }[];
  /** Phần chia gồm cả người chung target. */
  shared: { pic: string; target: number }[];
  /** Mức tuần theo người; không có khi đang lọc kho, phòng ban. */
  base?: ReadonlyMap<string, number>; staff: string[]; partnerActuals: ActualCount[]; funnel: readonly number[]; waiting: DrillRow[]; span: Span; filters: NowFilters; today: string;
  onDrill: NowProps['onDrill']; onRows: (title: string, rows: DrillRow[]) => void; onTargets: (pic: string) => void;
}> = ({ groups, rows, shared, base, staff, partnerActuals, funnel, waiting, span, filters, today, onDrill, onRows, onTargets }) => {
  const [open, setOpen] = useState('');
  const list = useMemo(() => {
    const target = new Map<string, number>();
    for (const r of rows) if (r.pic) target.set(r.pic, (target.get(r.pic) ?? 0) + r.target);
    if (base) for (const p of staff) if (!target.has(p)) target.set(p, base.get(groupName(p)) ?? 0);
    const seen = new Set(groups.map(([n]) => n));
    return [...groups.map(([name, t]) => ({ name, t, target: target.get(name) ?? 0 })), ...[...target].filter(([n, v]) => v > 0 && !seen.has(n)).map(([name, v]) => ({ name, t: blank(), target: v }))]
      .sort((a, b) => Number(/^intern/i.test(a.name)) - Number(/^intern/i.test(b.name)) || a.name.localeCompare(b.name, 'vi', { numeric: true }));
  }, [groups, rows, base, staff]);
  /** Người chung target: target và số đạt là của cả nhóm; các cột còn lại vẫn của từng người. */
  const jointOf = (name: string) => {
    const pics = picsOf(groupName(name));
    if (pics.length < 2) return null;
    return {
      target: shared.filter((r) => pics.includes(r.pic)).reduce((s, r) => s + r.target, 0),
      actual: PERF.map((p, i) => list.filter((x) => pics.includes(x.name)).reduce((s, x) => s + x.t[p.k], 0) + partnerActuals.filter((a) => pics.includes(a.pic)).reduce((s, a) => s + (a.counts[i] ?? 0), 0)),
    };
  };
  return (
    <div className="-mx-4 overflow-x-auto">
      <table className="tbl w-full min-w-[980px] text-sm">
        <thead><tr>
          <th className="px-3 py-2 text-left text-xs">TA</th><th className={TH}>Target</th><th className={TH}>% đạt</th>
          {PERF.map((p) => <th key={p.k} className={TH} data-no-i18n>{p.label}</th>)}
          <th className={TH}>Chờ OB</th><th className={TH} data-no-i18n>ER</th><th className={TH} title="Nhận việc trong tuần và đã nghỉ.">Đã nghỉ</th><th className={TH}>OB / Leads</th><th className="px-3 py-2 text-left text-xs">Cảnh báo</th><th />
        </tr></thead>
        <tbody>
          {list.map(({ name, t, target: own }) => {
            const joint = jointOf(name), target = base ? base.get(groupName(name)) ?? 0 : joint?.target ?? own;
            const R = rates(t), on = open === name, wait = waiting.filter((r) => (r.pic || '(Trống)') === name);
            const line = { target, plan: funnel.map((x) => x * target), actual: joint?.actual ?? PERF.map((p) => t[p.k]) };
            const st = statusOf(line), weak = st.tone === 'warn' || st.tone === 'bad' ? weakest(line) : null, done = pctOf({ ob: line.actual[5], target });
            return (
              <React.Fragment key={name}>
                <tr className="border-t border-line align-top hover:bg-ice">
                  <td className="whitespace-nowrap px-3 py-2"><button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : name)} className="flex items-center gap-1 font-semibold" data-no-i18n>{on ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}{name}</button></td>
                  <td className={TD}><span data-no-i18n>{target ? fmt(target) : '–'}</span>{joint && <span className="block text-xs text-muted" title={groupName(name)}>chung</span>}</td>
                  <td className={`${TD} font-bold ${TONE_TEXT[doneTone(done)]}`} data-no-i18n>{pct0(done)}</td>
                  {PERF.map((p) => {
                    const v = p.rate ? R[p.rate] : null, low = v !== null && p.den && t[p.den] >= MIN_SAMPLE && v < THRESH[p.rate!];
                    return <td key={p.k} className={TD}><Num v={t[p.k]} label={`${p.label} ${name}`} onOpen={() => onDrill(p.k, `${p.label} · ${name}`, { pic: name }, ...span)} className="font-semibold" />{p.rate && <span className={`block text-xs ${low ? 'font-semibold text-bad' : 'text-muted'}`} data-no-i18n>{pct0(v)}</span>}</td>;
                  })}
                  <td className={TD}><Num v={wait.length} label={`Chờ OB ${name}`} onOpen={() => onRows(`Chờ OB · ${name}`, wait)} /></td>
                  <td className={TD}><Num v={t.er} label={`ER ${name}`} onOpen={() => onDrill('er', `ER · ${name}`, { pic: name }, ...span)} /></td>
                  <td className={TD}><Num v={t.att} label={`ATT ${name}`} onOpen={() => onDrill('att', `ATT · ${name}`, { pic: name }, ...span)} /></td>
                  <td className={`${TD} ${t.leads >= MIN_SAMPLE && (R.cr ?? 0) < THRESH.cr ? 'font-semibold text-bad' : ''}`} data-no-i18n>{pct1(R.cr)}</td>
                  <td className="px-3 py-2 text-xs"><b className={TONE_TEXT[st.tone]}>{st.label}</b>{weak && <span className="block text-muted"><span>Thiếu</span> <span data-no-i18n>{fmt(weak.missing)} {weak.stage}</span></span>}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right"><button type="button" className={`text-xs ${LINK_BTN}`} onClick={() => onTargets(groupName(name))}>Chi tiết</button></td>
                </tr>
                {on && <tr className="bg-ice"><td colSpan={15} className="px-4 py-3"><Contribution pic={name} t={t} span={span} filters={filters} today={today} /></td></tr>}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
/** Đóng góp: phần trăm trên tổng của chính TA đó. */
const Contribution: React.FC<{ pic: string; t: Totals; span: Span; filters: NowFilters; today: string }> = ({ pic, t, span, filters, today }) => {
  const block = useBlock(JSON.stringify([pic, span, filters, today]), () => {
    const by = (dim: OptionKey) => reportService.getGroupTotals(...span, { ...filters, pic }, dim, today);
    return Promise.all([by('site'), by('sub_source')]);
  });
  const table = (title: string, list: [string, Totals][]) => (
    <div className="min-w-0">
      <table className="w-full text-sm">
        <thead><tr><th className={`${TH} !text-left`}>{title}</th><th className={TH} data-no-i18n>Leads</th><th className={TH}>% Leads</th><th className={TH} data-no-i18n>R2</th><th className={TH} data-no-i18n>OB</th><th className={TH}>% OB</th></tr></thead>
        <tbody>{list.map(([name, x]) => (
          <tr key={name} className="border-t border-line" data-no-i18n><td className="px-1.5 py-1.5">{name}</td><td className={TD}>{fmt(x.leads)}</td><td className={TD}>{pct0(t.leads ? x.leads / t.leads : null)}</td><td className={TD}>{fmt(x.r2)}</td><td className={TD}>{fmt(x.ob)}</td><td className={`${TD} font-bold`}>{pct0(t.ob ? x.ob / t.ob : null)}</td></tr>
        ))}</tbody>
      </table>
    </div>
  );
  return <BlockBody block={block} empty={!block.data?.[0].length} emptyText="Chưa có hồ sơ nào trong kỳ này.">{block.data && <div className="grid gap-6 lg:grid-cols-2">{table('Site', block.data[0])}{table('Sub source', block.data[1])}</div>}</BlockBody>;
};

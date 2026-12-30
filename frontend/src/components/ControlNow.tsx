// Đầu màn Điều hành: "Tháng này" và "Tuần này". Luôn là kỳ hiện tại, không theo ô Kỳ; vẫn theo Kho, Phòng ban, TA.
// TA và Intern thấy target của mình trước. Phần tính ở shared/controlNow.ts, phần hiển thị ở ControlNowParts.tsx.
import React, { useMemo, useState } from 'react';
import { reportService } from '../services/reportService.ts';
import { opsService } from '../services/opsService.ts';
import { controlNowService } from '../services/controlNowService.ts';
import { MIN_SAMPLE, THRESH, monthLabel, monthOf, rates, type Totals } from '../../../shared/dashboardCalc.ts';
import {
  activeJobs, fulfilRows, hcPeriod, lossesIn, monthTargets, nowSpans, pctOf, regionTargets, personTargets, weekRef, weeksOfMonth, yearsOf,
  type HcPeriod, type Loss, type Span, type WeekRef,
} from '../../../shared/controlNow.ts';
import { needsOfWeek, splitWeek, withActuals, type ActualCount, type SplitRow } from '../../../shared/taSplit.ts';
import { groupName, picsOf } from '../../../shared/taTargetReport.ts';
import { overviewService } from '../services/overviewService.ts';
import { taSplitService } from '../services/taSplitService.ts';
import { addDays } from './overviewCalc.ts';
import { myRegions, shortPic } from './overviewRoles.ts';
import { BlockBody, Panel, ffmText, fmt, pct1, useBlock, type Block } from './ControlParts.tsx';
import {
  AreaList, Contribution, Diff, FunnelCard, HcTable, JobTable, LineHead, LowSites, MineCard, NowStrip, TaTable, doneTone, pct0, signed, type NowCell, type NowProps,
} from './ControlNowParts.tsx';
import { LINK_BTN, TONE_TEXT } from './ui.tsx';

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export const ControlNow: React.FC<NowProps> = ({ username, isAdmin, members, today, filters, loads, refresh, onDrill, onRecords, onFfm, onTargets, onJob }) => {
  /** Một TA hoặc Intern đăng nhập: xem theo target của chính mình. Admin và quản lý nhóm xem cả team. */
  const personal = !isAdmin && members.length === 1;
  const [contrib, setContrib] = useState(false);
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

  /* ---------- target, job, lý do rớt ---------- */
  const inScope = useMemo(() => {
    if (!split.data) return () => false;
    const inDept = filters.dept ? new Set(split.data.positions.filter((p) => p.dept === filters.dept).map((p) => `${p.site}|${p.position}`)) : null;
    return (r: Pick<SplitRow, 'pic' | 'site' | 'position'>) => (isAdmin || members.includes(r.pic) || partners.includes(r.pic)) && (!filters.pic || r.pic === filters.pic || partners.includes(r.pic)) && (!filters.site || r.site === filters.site) && (!inDept || inDept.has(`${r.site}|${r.position}`));
  }, [split.data, filters, isAdmin, members, partners]);
  const shared = useMemo(() => (split.data?.rows ?? []).filter(inScope), [split.data, inScope]);
  const rows = useMemo(() => shared.filter((r) => !partners.includes(r.pic)), [shared, partners]);
  /* ---------- FFM ---------- */
  const regions = useMemo(() => (split.data ? myRegions({ isAdmin, username, members }, split.data.splitters, split.data.rows) : null), [split.data, isAdmin, username, members]);
  // TA: chỉ các kho được chia tuần này. Người khác: theo miền được xem.
  const sites = useMemo(() => (personal ? [...new Set(rows.map((r) => r.site))] : null), [personal, rows]);
  const hc = useMemo(() => {
    if (!tables.data || !split.data || (sites && !sites.length)) return null;
    const scope = sites ? { site: filters.site, dept: filters.dept, sites } : { ...filters, regions }, t = tables.data;
    const lastPrev = weeks.prev[weeks.prev.length - 1];
    const one = (w: WeekRef, before: WeekRef) => hcPeriod(t, [w], before, scope);
    return {
      month: hcPeriod(t, weeks.month, lastPrev, scope), prevMonth: hcPeriod(t, weeks.prev, weeks.prev[0], scope),
      week: one(cur, weeks.back[0]), back: [0, 1, 2].map((i) => one(weeks.back[i], weeks.back[i + 1])),
    };
  }, [tables.data, split.data, filters, regions, sites, weeks, cur.year, cur.week]);
  const ffmBlock = join(tables, split);

  const partnerWeek = useMemo(() => (split.data?.actuals ?? []).filter((a) => partners.includes(a.pic) && inScope(a)), [split.data, partners, inScope]);
  const lost = useMemo(() => ({ week: lossesIn(events.data?.losses ?? [], spans.week), month: lossesIn(events.data?.losses ?? [], spans.month) }), [events.data, spans]);
  const jobs = useMemo(() => activeJobs(rows, split.data?.funnel ?? [], lost.week), [rows, split.data, lost.week]);
  // Mức theo người (PERSON_OB) là của cả người, không chia theo kho hay phòng ban: đang lọc thì tuần lấy phần chia theo kho, tháng để trống.
  const bases = useMemo(() => {
    if (!staff.data || filters.site || filters.dept) return undefined;
    const pics = filters.pic ? staff.data.filter((p) => groupName(p) === groupName(filters.pic)) : staff.data;
    return { week: personTargets(pics, 'week'), month: personTargets(pics, 'month') };
  }, [staff.data, filters]);
  const base = bases?.week;
  // TA chỉ thấy hồ sơ của mình nên không so với target chung cả team.
  const monthGoal = useMemo(() => {
    const own = (goals.data?.targets ?? []).filter((x) => isAdmin || members.includes(x.pic) || partners.includes(x.pic));
    return monthTargets(filters.site ? [] : own, filters.dept, filters.pic, bases?.month);
  }, [goals.data, filters, isAdmin, members, partners, bases]);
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
  const flowBlock = join(totals, events), goalBlock = join(join(split, join(tables, join(partnerMonth, staff))), join(events, goals));
  const T = totals.data;

  /* ---------- một kỳ: dải chỉ số và ba thẻ ---------- */
  interface Period {
    k: 'month' | 'week'; span: Span; prev: Span; now?: Totals; before?: Totals; losses: Loss[];
    hc: HcPeriod | null | undefined; hcBefore: [string, HcPeriod | null][]; er?: [Totals, Totals];
  }
  const month: Period = { k: 'month', span: spans.month, prev: spans.prevMonth, now: T?.month, before: T?.prevMonth, losses: lost.month, hc: hc?.month, hcBefore: [['Tháng trước', hc?.prevMonth ?? null]], er: T ? [T.er30, T.er60] : undefined };
  const week: Period = { k: 'week', span: spans.week, prev: spans.prevWeek, now: T?.week, before: T?.prevWeek, losses: lost.week, hc: hc?.week, hcBefore: (hc?.back ?? []).map((b, i) => [`W${weeks.back[i].week}`, b]) };
  const kpis = ({ k, span: s, prev, now, before, hc: h, hcBefore, er }: Period): NowCell[] => {
    const { waiting, left } = people(s), leftBefore = people(prev).left.length, R = now ? rates(now) : null, net = (now?.ob ?? 0) - left.length, goal = fulfil[0][k], v = pctOf(goal), was = hcBefore[0]?.[1];
    const cohort = (label: string, n: number, d: number) => <span className="whitespace-nowrap" title="Người có mốc đủ ngày rơi vào tháng này: số còn làm / tổng số." data-no-i18n>{label} <b className={d >= MIN_SAMPLE && n / d < THRESH.er30 ? 'text-bad' : 'text-ink-soft'}>{d ? pct1(n / d) : '–'}</b>{d > 0 && ` (${fmt(n)}/${fmt(d)})`}</span>;
    return [
      { label: personal ? '%FFM kho của tôi' : '%FFM', main: true, block: ffmBlock, value: pct1(h?.ratio), tone: ffmText(h?.ratio ?? null), onOpen: h ? () => onFfm(h.block, '') : undefined,
        sub: h ? <><Diff v={h.ratio === null || !was || was.ratio === null ? null : (h.ratio - was.ratio) * 100} good /> <span>Thiếu</span> <span data-no-i18n>{fmt(Math.max(0, h.request[1] - h.current[1]))} · W{h.ref.week}</span></> : <span>{personal ? 'Tuần này chưa được chia kho nào.' : 'Chưa có số FFM cho bộ lọc này.'}</span> },
      personal
        ? { label: 'OB của tôi', main: true, block: flowBlock, value: fmt(now?.ob), sub: now && before && <Diff v={now.ob - before.ob} good />, onOpen: now?.ob ? () => onDrill('ob', 'OB', {}, ...s) : undefined }
        : { label: '% thực đạt', main: true, block: goalBlock, value: pct0(v), tone: TONE_TEXT[doneTone(v)],
          sub: goal.target ? <span data-no-i18n>OB {fmt(goal.ob)} / {fmt(goal.target)}</span> : <><span data-no-i18n>OB {fmt(goal.ob)}</span> · <button type="button" className={LINK_BTN} onClick={() => onTargets('')}>Mở tab Chỉ tiêu</button></> },
      { label: 'OB / Leads', block: flowBlock, value: pct1(R?.cr), tone: now && now.leads >= MIN_SAMPLE && R && R.cr !== null && R.cr < THRESH.cr ? 'text-bad' : undefined, sub: now && <span data-no-i18n>{fmt(now.ob)} / {fmt(now.leads)}</span> },
      { label: 'Chờ OB', title: 'Đã accept, ngày OB trong kỳ, chưa nhận việc.', block: flowBlock, value: fmt(waiting.length), sub: <span>đã accept</span>, onOpen: waiting.length ? () => onRecords('Chờ OB', 'ob', s, waiting) : undefined },
      { label: 'ER', title: 'Người nhận việc trong kỳ và hiện còn làm.', block: flowBlock, value: fmt(now?.er), onOpen: now?.er ? () => onDrill('er', 'ER', {}, ...s) : undefined,
        sub: <span className="flex flex-wrap gap-x-2"><span className="whitespace-nowrap"><span data-no-i18n>{pct1(R?.erp)}</span> <span>còn làm</span></span>{er && <>{cohort('ER30', er[0].er30n, er[0].er30d)}{cohort('ER60', er[1].er60n, er[1].er60d)}</>}</span> },
      { label: 'Nghỉ việc', title: 'Đếm theo ngày nghỉ trong kỳ, gồm cả người nhận việc từ trước.', block: flowBlock, value: fmt(left.length), sub: <Diff v={left.length - leftBefore} good={false} />, onOpen: left.length ? () => onRecords('Nghỉ việc', 'left', s, left) : undefined },
      { label: 'Net', title: 'OB trừ số người nghỉ trong kỳ.', block: flowBlock, value: signed(net), tone: net < 0 ? 'text-bad' : net > 0 ? 'text-good' : undefined, sub: before && <Diff v={net - (before.ob - leftBefore)} good /> },
    ];
  };
  const period = (p: Period) => {
    const isMonth = p.k === 'month', groups = fulfil.filter((r) => r.kind === 'group');
    return (
      <>
        <NowStrip cells={kpis(p)} />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Panel title="Phễu tuyển dụng" hint={isMonth ? 'So với tháng trước. Bấm số để xem hồ sơ.' : 'So với cả tuần trước. Bấm số để xem hồ sơ.'} className="md:col-span-2 xl:col-span-1">
            <BlockBody block={flowBlock} empty={false} emptyText="">{p.now && p.before && <FunnelCard now={p.now} before={p.before} losses={p.losses} onStage={(k, label) => onDrill(k, label, {}, ...p.span)} onRows={(title, metric, list) => onRecords(title, metric, p.span, list)} />}</BlockBody>
          </Panel>
          <Panel title="Headcount" hint={isMonth ? 'So với tháng trước.' : 'So với 3 tuần trước.'}>
            <BlockBody block={ffmBlock} empty={!p.hc} emptyText="Chưa có số FFM cho bộ lọc này.">{p.hc && <HcTable now={p.hc} before={p.hcBefore} />}</BlockBody>
          </Panel>
          {isMonth && !personal ? (
            <Panel title="Thực đạt theo khu vực" hint="OB / target">
              <BlockBody block={goalBlock} empty={!groups.length} emptyText="Chưa có hồ sơ nào trong kỳ này."><AreaList rows={groups} /></BlockBody>
            </Panel>
          ) : (
            <Panel title="Kho dưới 90%" hint={personal ? 'Trong các kho tôi được chia.' : 'Kho thiếu nhiều người nhất lên đầu.'}>
              <BlockBody block={ffmBlock} empty={!p.hc} emptyText="Chưa có số FFM cho bộ lọc này.">{p.hc && <LowSites block={p.hc.block} onOpen={(site) => onFfm(p.hc!.block, site)} />}</BlockBody>
            </Panel>
          )}
        </div>
      </>
    );
  };
  const jobTable = (
    <BlockBody block={join(split, events)} empty={!jobs.length} emptyText={personal ? 'Tuần này chưa được chia kho nào.' : 'Không có job nào đang tuyển.'}>
      <JobTable jobs={jobs} mine={personal} onRows={(title, round, list) => onRecords(title, round, spans.week, list)} onJob={onJob} />
    </BlockBody>
  );
  const monthSection = (
    <section className="space-y-4" aria-label="Tháng này" data-tour="ov-month">
      <LineHead title="Tháng này" note={`${monthLabel(monthOf(today))} · ${dm(spans.month[0])} – ${dm(spans.month[1])}`} />
      {period(month)}
    </section>
  );
  const weekNote = `W${cur.week} · ${dm(spans.week[0])} – ${dm(spans.week[1])}`;

  if (personal) {
    const me = members[0], pair = partners.length > 0, target = fulfil[0].week.target ?? 0, own = T?.week;
    const counts = own ? [own.leads, own.r1, own.lu, own.su, own.r2, own.ob] : [0, 0, 0, 0, 0, 0];
    const actual = counts.map((n, i) => n + partnerWeek.reduce((s, a) => s + (a.counts[i] ?? 0), 0));
    /** Hai người chung target: mỗi người góp mấy OB. */
    const share = (k: 'week' | 'month') => <span data-no-i18n>{[[me, fulfil[0][k].ob - extra.reduce((s, x) => s + x[k], 0)] as const, ...partners.map((p) => [p, extra.filter((x) => x.pic === p).reduce((s, x) => s + x[k], 0)] as const)].map(([p, n]) => `${shortPic(p)} ${n}`).join(' · ')}</span>;
    const g = fulfil[0].month;
    return (
      <>
        <section className="space-y-4" aria-label="Target của tôi" data-tour="ov-mine">
          <LineHead title={pair ? 'Target chung' : 'Target của tôi'} note={pair ? groupName(me) : me} />
          <BlockBody block={join(goalBlock, totals)} empty={false} emptyText="">
            <MineCard target={target} plan={(split.data?.funnel ?? []).map((x) => x * target)} actual={actual} onTargets={() => onTargets(groupName(me))} goals={[
              { label: 'Tuần này', f: fulfil[0].week, note: pair ? share('week') : <span data-no-i18n>{weekNote}</span> },
              { label: 'Tháng này', f: g, note: pair ? share('month') : bases && g.target === bases.month.get(groupName(me)) ? <span data-no-i18n>{`${dm(spans.month[0])} – ${dm(spans.month[1])}`}</span> : <span>Số đặt riêng ở tab Chỉ tiêu</span> },
            ]} />
          </BlockBody>
          <Panel title="Kho, vị trí tôi được chia" hint={<><span>Theo tab Chỉ tiêu, tuần này. Mỗi ô: thực tế / kế hoạch. Tổng số chỗ được chia:</span> <b data-no-i18n>{fmt(rows.reduce((s, r) => s + r.target, 0))}</b></>}>
            {jobTable}
            <button type="button" aria-expanded={contrib} onClick={() => setContrib((v) => !v)} className={`mt-3 text-sm ${LINK_BTN}`}>{contrib ? 'Ẩn đóng góp theo Site và Sub source' : 'Xem đóng góp theo Site và Sub source'}</button>
            {contrib && own && <div className="mt-3"><Contribution pic={me} t={own} span={spans.week} filters={filters} today={today} /></div>}
          </Panel>
        </section>
        <section className="space-y-4" aria-label="Tuần này" data-tour="ov-week"><LineHead title="Tuần này" note={weekNote} />{period(week)}</section>
        {monthSection}
      </>
    );
  }
  return (
    <>
      {monthSection}
      <section className="space-y-4" aria-label="Tuần này" data-tour="ov-week">
        <LineHead title="Tuần này" note={weekNote} />
        {period(week)}
        <Panel title="Thực đạt và performance theo TA" hint="Tuần: TA 5, Intern 2 OB. Tháng: TA 20, Intern 5 OB, có số đặt riêng ở tab Chỉ tiêu thì lấy số đó. Bấm mũi tên để xem theo Site và Sub source. Số nhỏ là tỷ lệ từ bước trước, đỏ khi dưới ngưỡng.">
          <BlockBody block={join(join(byPic, totals), goalBlock)} empty={!byPic.data?.length && !rows.length && fulfil.length < 2} emptyText="Chưa có hồ sơ nào trong kỳ này.">
            {T && <TaTable fulfil={fulfil} team={T.week} teamLabel="Cả team" groups={byPic.data ?? []} rows={rows} shared={shared} base={base} staff={(staff.data ?? []).filter((p) => !filters.pic || p === filters.pic)} partnerActuals={partnerWeek} funnel={split.data?.funnel ?? []} waiting={people(spans.week).waiting} span={spans.week} filters={filters} today={today}
              onDrill={onDrill} onRows={(title, list) => onRecords(title, 'ob', spans.week, list)} onTargets={onTargets} />}
          </BlockBody>
        </Panel>
        <Panel title="Job đang tuyển" hint={<><span>Kho và vị trí Critical, Urgent trên FFM tuần này. Mỗi ô: thực tế / kế hoạch.</span> <b data-no-i18n>{split.data ? jobs.length : ''}</b></>}>{jobTable}</Panel>
      </section>
    </>
  );
};

/** Hai nguồn cùng cần cho một thẻ: lỗi hoặc đang tải của nguồn nào cũng tính. */
function join(a: Block<unknown>, b: Block<unknown>): Block<unknown> {
  return { data: a.data !== null && b.data !== null ? true : null, loading: a.loading || b.loading, error: a.error || b.error, reload: () => { if (a.error || !b.error) a.reload(); if (b.error) b.reload(); } };
}

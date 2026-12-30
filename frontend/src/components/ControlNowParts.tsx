// Phần hiển thị của hai hàng "Tháng này", "Tuần này" ở Điều hành (ControlNow.tsx). Mọi kỳ dùng chung một khung: dải chỉ số, rồi ba thẻ cao bằng nhau.
import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { reportService, type OptionKey } from '../services/reportService.ts';
import type { NowFilters, NowLoader } from '../services/controlNowService.ts';
import { MIN_SAMPLE, THRESH, blank, rates, type Totals } from '../../../shared/dashboardCalc.ts';
import { behind, funnelSteps, type DrillMetric, type DrillRow, type FfmBlock, type FunnelStep } from '../../../shared/controlCenter.ts';
import { dropRounds, mainDrop, pctOf, type DropRound, type Fulfil, type FulfilRow, type HcPeriod, type Job, type Loss, type Span } from '../../../shared/controlNow.ts';
import { ffmTone } from '../../../shared/ffm.ts';
import type { ReasonRound } from '../../../shared/reasonRules.ts';
import { STAGES, type ActualCount } from '../../../shared/taSplit.ts';
import { groupName, picsOf } from '../../../shared/taTargetReport.ts';
import { statusOf, weakest } from './overviewRoles.ts';
import { Bar, BlockBody, More, Num, fmt, pct1, useBlock, type Block } from './ControlParts.tsx';
import { CARD, H, LINK_BTN, TONE_TEXT } from './ui.tsx';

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
  /** Mở danh sách ứng viên của một kho, vị trí. */
  onJob: (site: string, position: string) => void;
}

export const pct0 = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
export const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `-${fmt(-n)}` : '0');
export const doneTone = (v: number | null) => (v === null ? 'none' : v >= 1 ? 'good' : v >= 0.8 ? 'warn' : 'bad') as keyof typeof TONE_TEXT;
export const ROUND_LABEL: Record<ReasonRound, string> = { r1: 'R1', r2: 'R2', ob: 'OB' };
const TH = 'px-2 py-1.5 text-right text-xs font-semibold';
const TD = 'px-2 py-2 text-right tabular-nums';

export const LineHead: React.FC<{ title: string; note: string }> = ({ title, note }) => (
  <h2 className={`${H.section} flex flex-wrap items-baseline gap-x-3`}><span>{title}</span><span className="text-sm font-normal text-muted tabular-nums" data-no-i18n>{note}</span></h2>
);
/** Chênh lệch so với kỳ trước. good: tăng là tốt; false: tăng là xấu; không ghi thì không tô màu. */
export const Diff: React.FC<{ v: number | null; good?: boolean; block?: boolean }> = ({ v, good, block }) => {
  if (v === null) return null;
  const n = Math.round(v * 10) / 10;
  return <span className={`${block ? 'block ' : ''}whitespace-nowrap text-xs font-normal ${!n || good === undefined ? 'text-muted' : n > 0 === good ? 'text-good' : 'text-bad'}`} data-no-i18n>{n > 0 ? '▲' : n < 0 ? '▼' : '='} {fmt(Math.abs(n))}</span>;
};
/** "26% 9/35". Bảng nhiều dòng thì không tô màu để màu chỉ còn ở cột cảnh báo. */
const GoalText: React.FC<{ f: Fulfil }> = ({ f }) => (
  <span className="whitespace-nowrap tabular-nums" data-no-i18n>{f.target ? <><b>{pct0(pctOf(f))}</b> <span className="font-normal text-muted">{fmt(f.ob)}/{fmt(f.target)}</span></> : fmt(f.ob)}</span>
);

/* ---------- dải chỉ số ---------- */
export interface NowCell { label: string; title?: string; block: Block<unknown>; value: string; tone?: string; main?: boolean; sub?: React.ReactNode; onOpen?: () => void }
export const NowStrip: React.FC<{ cells: NowCell[] }> = ({ cells }) => (
  <dl className={`${CARD} grid grid-cols-2 overflow-hidden md:grid-cols-4 xl:grid-cols-[1.35fr_1.35fr_repeat(5,minmax(0,1fr))]`}>
    {cells.map((c) => (
      <div key={c.label} title={c.title} className="-ml-px -mt-px min-w-0 border-l border-t border-line px-4 py-3">
        <dt className="text-xs font-semibold text-ink-soft">{c.label}</dt>
        {c.block.error ? (
          <dd className="mt-1 text-xs text-bad"><span>{c.block.error}</span> <button type="button" className={LINK_BTN} onClick={c.block.reload}>Thử lại</button></dd>
        ) : c.block.loading && !c.block.data ? (
          <dd className="mt-2 h-10 animate-pulse rounded-sm bg-slate-100" role="status" aria-label="Đang tải..." />
        ) : (
          <dd className="mt-0.5">
            <span className={`flex items-center leading-tight ${c.main ? 'h-8' : 'h-8 pt-1'}`}><Num v={c.onOpen ? 1 : 0} text={c.value} label={c.label} onOpen={c.onOpen} className={`font-extrabold ${c.main ? 'text-3xl' : 'text-xl'} ${c.tone ?? 'text-ink'}`} /></span>
            <span className="mt-0.5 block text-xs text-muted tabular-nums">{c.sub}</span>
          </dd>
        )}
      </div>
    ))}
  </dl>
);

/* ---------- headcount ---------- */
export const HcTable: React.FC<{ now: HcPeriod; before: [string, HcPeriod | null][] }> = ({ now, before }) => {
  const line = (label: string, [a, b]: [number, number]) => (
    <tr className="border-t border-line"><td className="py-2" data-no-i18n>{label}</td><td className={TD} data-no-i18n>{fmt(a)}</td><td className={`${TD} font-bold`} data-no-i18n>{fmt(b)}</td><td className={`${TD} !pr-0`} data-no-i18n>{signed(b - a)}</td></tr>
  );
  return (
    <>
      <table className="w-full text-sm">
        <thead><tr><th /><th className={TH}>Đầu kỳ</th><th className={TH}>Cuối kỳ</th><th className={`${TH} !pr-0`}>Thay đổi</th></tr></thead>
        <tbody>{line('HC request', now.request)}{line('HC current', now.current)}</tbody>
      </table>
      <table className="mt-3 w-full text-sm">
        <thead><tr><th className={`${TH} !pl-0 !text-left`}>So với</th><th className={TH} data-no-i18n>%FFM</th><th className={TH} data-no-i18n>Request</th><th className={`${TH} !pr-0`} data-no-i18n>Current</th></tr></thead>
        <tbody>
          {before.map(([name, p]) => (
            <tr key={name} className="border-t border-line align-top">
              <td className="py-1.5">{name}</td>
              {p ? (
                <>
                  <td className={TD} data-no-i18n>{pct1(p.ratio)}<Diff block v={now.ratio === null || p.ratio === null ? null : (now.ratio - p.ratio) * 100} good /></td>
                  <td className={TD} data-no-i18n>{fmt(p.request[1])}<Diff block v={now.request[1] - p.request[1]} /></td>
                  <td className={`${TD} !pr-0`} data-no-i18n>{fmt(p.current[1])}<Diff block v={now.current[1] - p.current[1]} good /></td>
                </>
              ) : <td colSpan={3} className="py-1.5 text-right text-xs text-muted">Chưa có số</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
};

/* ---------- danh sách có thanh ---------- */
const BarRow: React.FC<{ name: string; part: number | null; onOpen?: () => void; children: React.ReactNode }> = ({ name, part, onOpen, children }) => {
  const body = <><span className="flex justify-between gap-2 text-sm"><span className="min-w-0 truncate" title={name}>{name}</span><span className="shrink-0 tabular-nums">{children}</span></span>{part !== null && <span className="mt-1.5 block"><Bar part={part} /></span>}</>;
  return <li className="border-t border-line first:border-t-0">{onOpen ? <button type="button" onClick={onOpen} className="-mx-2 block w-[calc(100%+1rem)] rounded-md px-2 py-2 text-left hover:bg-ice">{body}</button> : <div className="py-2">{body}</div>}</li>;
};
export const LowSites: React.FC<{ block: FfmBlock; onOpen: (site: string) => void }> = ({ block, onOpen }) => {
  const [all, setAll] = useState(false);
  const low = behind(block.sites).filter((s) => ffmTone(s.t.ffmRq) === 'bad');
  if (!low.length) return <p className="text-sm text-muted">Không có kho nào dưới 90%.</p>;
  return (
    <>
      <ul className="-mt-2">
        {(all ? low : low.slice(0, 5)).map((s) => (
          <BarRow key={s.key} name={s.site} part={s.t.ffmRq} onOpen={() => onOpen(s.site)}><b className="text-bad" data-no-i18n>{pct1(s.t.ffmRq)}</b> <span className="text-xs text-muted"><span>Thiếu</span> <span data-no-i18n>{fmt(s.t.gap)}</span></span></BarRow>
        ))}
      </ul>
      <More n={low.length} limit={5} all={all} onToggle={() => setAll((v) => !v)} />
    </>
  );
};
export const AreaList: React.FC<{ rows: FulfilRow[] }> = ({ rows }) => (
  <>
    <ul className="-mt-2">{rows.map((g) => <BarRow key={g.name} name={g.name} part={pctOf(g.month)}><GoalText f={g.month} /></BarRow>)}</ul>
    {rows.some((g) => g.month.target !== null) && <p className="mt-2 text-xs text-muted">Target khu vực: Needs tuần đầu tháng cộng phần phát sinh thêm ở các tuần sau. Tổng có thể khác target cả team.</p>}
  </>
);

/* ---------- phễu ngang ---------- */
const DROP_AT: readonly ReasonRound[] = ['r1', 'r2', 'ob'];
export const FunnelCard: React.FC<{
  now: Totals; before: Totals; losses: Loss[];
  onStage: (k: DrillMetric, label: string) => void; onRows: (title: string, metric: DrillMetric, rows: DrillRow[]) => void;
}> = ({ now, before, losses, onStage, onRows }) => {
  const steps: FunnelStep[] = funnelSteps(now), max = Math.max(1, ...steps.map((s) => s.n)), drops = dropRounds(losses);
  return (
    <div className="@container">
      <ol className="grid grid-cols-3 gap-x-1 gap-y-4 @lg:grid-cols-6">
        {steps.map((s, i) => (
          <li key={s.key} className="min-w-0">
            <div className="flex h-12 items-end @lg:h-20" aria-hidden><div className={`min-h-1 w-full rounded-t-sm ${i === steps.length - 1 ? 'bg-brand' : 'bg-polo'}`} style={{ height: `${(s.n / max) * 100}%` }} /></div>
            <div className="border-t-2 border-line px-1 pt-2">
              <div className="text-xs font-semibold text-ink-soft">{s.label}</div>
              <Num v={s.n} label={s.label} onOpen={() => onStage(s.key, s.label)} className="text-xl font-extrabold" />
              <div className="flex flex-wrap gap-x-1.5 text-xs text-muted tabular-nums">
                {s.rate !== null && <span className="whitespace-nowrap" data-no-i18n><b className={s.low ? 'text-bad' : 'text-ink'}>{pct1(s.rate)}</b>{s.threshold !== null && ` / ${Math.round(s.threshold * 100)}%`}</span>}
                <Diff v={s.n - before[s.key]} good />
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 grid gap-x-5 gap-y-3 border-t border-line pt-3 @lg:grid-cols-3">
        {DROP_AT.map((round) => {
          const drop = drops.find((d) => d.round === round);
          return drop && <DropList key={round} drop={drop} limit={2} onOpen={(reason) => onRows(`${ROUND_LABEL[round]} · ${reason ?? 'Rớt'}`, round, losses.filter((l) => l.round === round && (!reason || l.reason === reason)).map((l) => l.row))} />;
        })}
      </div>
    </div>
  );
};
export const DropList: React.FC<{ drop: DropRound; limit: number; onOpen: (reason: string | null) => void }> = ({ drop, limit, onOpen }) => (
  <div className="min-w-0 text-xs">
    <button type="button" disabled={!drop.n} onClick={() => onOpen(null)} className="font-semibold text-bad enabled:hover:underline disabled:text-muted"><span className="text-ink" data-no-i18n>{ROUND_LABEL[drop.round]} · </span><span>Rớt</span> <span className="tabular-nums" data-no-i18n>{fmt(drop.n)}</span></button>
    <ul>
      {drop.reasons.slice(0, limit).map(([reason, n]) => (
        <li key={reason}><button type="button" onClick={() => onOpen(reason)} title={reason} className="flex w-full gap-1 text-left text-ink-soft hover:underline" data-no-i18n><span className="min-w-0 flex-1 truncate">{reason}</span><b className="tabular-nums">{n}</b></button></li>
      ))}
    </ul>
  </div>
);

/* ---------- target của một TA ---------- */
export interface MineGoal { label: string; f: Fulfil; note: React.ReactNode }
export const MineCard: React.FC<{ goals: MineGoal[]; plan: number[]; actual: number[]; target: number; onTargets: () => void }> = ({ goals, plan, actual, target, onTargets }) => {
  const line = { target, plan, actual }, st = statusOf(line), weak = weakest(line);
  return (
    <div className={`${CARD} grid overflow-hidden sm:grid-cols-2 xl:grid-cols-4`}>
      {goals.map(({ label, f, note }) => {
        const v = pctOf(f);
        return (
          <div key={label} className="-ml-px -mt-px border-l border-t border-line px-5 py-4">
            <h3 className="text-xs font-semibold text-ink-soft">{label}</h3>
            <p className="mb-2 mt-1 text-4xl font-extrabold leading-tight text-ink tabular-nums" data-no-i18n>{fmt(f.ob)}<span className="text-lg font-semibold text-muted"> / {fmt(f.target)} OB</span></p>
            {f.target ? (
              <><Bar part={v ?? 0} /><p className="mt-2 text-sm font-semibold">{f.ob >= f.target ? <span className="text-good">Đã đạt target</span> : <><span>Còn thiếu</span> <span data-no-i18n>{fmt(f.target - f.ob)} OB</span></>} <span className="font-normal text-muted" data-no-i18n>· {pct0(v)}</span></p></>
            ) : <p className="text-sm text-muted">Bỏ lọc Kho, Phòng ban để xem target tháng.</p>}
            <p className="mt-0.5 text-xs text-muted">{note}</p>
          </div>
        );
      })}
      <div className="-ml-px -mt-px border-l border-t border-line px-5 py-4 sm:col-span-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h3 className="text-xs font-semibold text-ink-soft"><span>Để đạt target tuần này cần</span></h3><button type="button" className={`text-xs ${LINK_BTN}`} onClick={onTargets}>Chi tiết</button></div>
        <ol className="mt-2 grid grid-cols-3 gap-x-4 gap-y-3 sm:grid-cols-6">
          {STAGES.map((s, i) => {
            const need = Math.round(plan[i] ?? 0), left = need - actual[i];
            return (
              <li key={s} className="min-w-0">
                <div className="text-xs font-semibold text-ink-soft" data-no-i18n>{s}</div>
                <div className="whitespace-nowrap tabular-nums" data-no-i18n><b className="text-lg">{fmt(actual[i])}</b><span className="text-sm text-muted"> / {fmt(need)}</span></div>
                <div className="my-1"><Bar part={need ? actual[i] / need : 0} /></div>
                <div className="text-xs">{left > 0 ? <span className="text-muted"><span>còn</span> <span data-no-i18n>{fmt(left)}</span></span> : need > 0 ? <span className="text-good">đủ</span> : null}</div>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-sm"><b className={TONE_TEXT[st.tone]}>{st.label}</b>{weak && <span className="text-ink-soft"> · <span>thiếu nhiều nhất</span> <b data-no-i18n>{weak.stage} {fmt(weak.missing)}</b></span>}</p>
      </div>
    </div>
  );
};

/* ---------- job ---------- */
const STAGE_HEAD = ['Leads', 'R1', 'LU', 'SU', 'R2'];
/** mine: bảng của một TA, thêm cột còn thiếu và bỏ tên người. */
export const JobTable: React.FC<{ jobs: Job[]; mine?: boolean; onRows: (title: string, round: ReasonRound, rows: DrillRow[]) => void; onJob: NowProps['onJob'] }> = ({ jobs, mine, onRows, onJob }) => {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState('');
  return (
    <>
      <div className="-mx-4 overflow-x-auto">
        <table className="tbl w-full min-w-[900px] text-sm">
          <thead><tr>
            <th className="px-4 py-2 text-left text-xs">Kho, vị trí</th>{mine && <th className={TH}>Còn thiếu</th>}{STAGE_HEAD.map((s) => <th key={s} className={TH} data-no-i18n>{s}</th>)}
            <th className={TH}>OB / target</th><th className={TH}>% đạt</th><th className={TH}>OB / Leads</th><th className="px-3 py-2 text-left text-xs">Nguyên nhân rớt chính</th><th />
          </tr></thead>
          <tbody>
            {(all ? jobs : jobs.slice(0, 8)).map((j) => {
              const done = pctOf({ ob: j.actual[5], target: j.target }), top = mainDrop(j.drops), on = open === j.key;
              return (
                <React.Fragment key={j.key}>
                  <tr className="border-t border-line align-top hover:bg-ice">
                    <td className="px-4 py-2">
                      <button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : j.key)} className="flex items-start gap-1 text-left" data-no-i18n>
                        {on ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
                        <span><b className="font-semibold">{j.position}</b><span className="block text-xs text-muted">{[j.site, j.status, mine ? '' : j.pics.join(', ')].filter(Boolean).join(' · ')}</span></span>
                      </button>
                    </td>
                    {mine && <td className={TD}><b className={j.target > j.actual[5] ? 'text-bad' : 'text-good'} data-no-i18n>{fmt(Math.max(0, j.target - j.actual[5]))}</b></td>}
                    {STAGE_HEAD.map((s, i) => <td key={s} className={TD} data-no-i18n><b className={Math.round(j.plan[i]) > 0 && j.actual[i] < Math.round(j.plan[i]) * 0.8 ? 'text-bad' : ''}>{fmt(j.actual[i])}</b><span className="text-xs text-muted">/{fmt(Math.round(j.plan[i]))}</span></td>)}
                    <td className={TD} data-no-i18n><b>{fmt(j.actual[5])}</b><span className="text-xs text-muted">/{fmt(j.target)}</span></td>
                    <td className={`${TD} font-bold ${TONE_TEXT[doneTone(done)]}`} data-no-i18n>{pct0(done)}</td>
                    <td className={TD} data-no-i18n>{pct1(j.actual[0] ? j.actual[5] / j.actual[0] : null)}</td>
                    <td className="max-w-[220px] px-3 py-2 text-xs" data-no-i18n>{top ? <><b className="text-bad">{ROUND_LABEL[top.round]} {top.n}</b> · {top.reason} ({top.count})</> : '–'}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right"><button type="button" className={`text-xs ${LINK_BTN}`} onClick={() => onJob(j.site, j.position)}>Xem hồ sơ</button></td>
                  </tr>
                  {on && (
                    <tr className="bg-ice"><td colSpan={mine ? 12 : 11} className="px-4 py-2">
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

/* ---------- performance TA (bố cục PFM_TA) ---------- */
const PERF: { k: 'leads' | 'r1' | 'lu' | 'su' | 'r2' | 'ob'; label: string; rate?: 'r1p' | 'lup' | 'sup' | 'r2p' | 'obp'; den?: keyof Totals }[] = [
  { k: 'leads', label: 'Leads' }, { k: 'r1', label: 'R1', rate: 'r1p', den: 'leads' }, { k: 'lu', label: 'LU', rate: 'lup', den: 'r1' },
  { k: 'su', label: 'SU', rate: 'sup', den: 'lu' }, { k: 'r2', label: 'R2', rate: 'r2p', den: 'su' }, { k: 'ob', label: 'OB', rate: 'obp', den: 'r2' },
];
export const TaTable: React.FC<{
  /** Dòng % thực đạt (fulfilRows): cả team, khu vực, từng người. */
  fulfil: FulfilRow[]; team: Totals; teamLabel: string;
  groups: [string, Totals][]; rows: { pic: string; target: number }[];
  /** Phần chia gồm cả người chung target. */
  shared: { pic: string; target: number }[];
  /** Mức tuần theo người; không có khi đang lọc kho, phòng ban. */
  base?: ReadonlyMap<string, number>; staff: string[]; partnerActuals: ActualCount[]; funnel: readonly number[]; waiting: DrillRow[]; span: Span; filters: NowFilters; today: string;
  onDrill: NowProps['onDrill']; onRows: (title: string, rows: DrillRow[]) => void; onTargets: (pic: string) => void;
}> = ({ fulfil, team, teamLabel, groups, rows, shared, base, staff, partnerActuals, funnel, waiting, span, filters, today, onDrill, onRows, onTargets }) => {
  const [open, setOpen] = useState('');
  const list = useMemo(() => {
    const target = new Map<string, number>();
    for (const r of rows) if (r.pic) target.set(r.pic, (target.get(r.pic) ?? 0) + r.target);
    if (base) for (const p of staff) if (!target.has(p)) target.set(p, base.get(groupName(p)) ?? 0);
    // Người tháng này có OB nhưng tuần này không có gì vẫn phải có dòng.
    const known = new Set([...groups.map(([n]) => n), ...target.keys()].map(groupName));
    const rest = fulfil.filter((r) => r.kind === 'pic' && !known.has(r.name)).map((r) => ({ name: r.name, t: blank(), target: 0 }));
    const seen = new Set(groups.map(([n]) => n));
    return [...groups.map(([name, t]) => ({ name, t, target: target.get(name) ?? 0 })), ...[...target].filter(([n, v]) => v > 0 && !seen.has(n)).map(([name, v]) => ({ name, t: blank(), target: v })), ...rest]
      .sort((a, b) => Number(/^intern/i.test(a.name)) - Number(/^intern/i.test(b.name)) || a.name.localeCompare(b.name, 'vi', { numeric: true }));
  }, [fulfil, groups, rows, base, staff]);
  /** Người chung target: target và số đạt là của cả nhóm; các cột còn lại vẫn của từng người. */
  const jointOf = (name: string) => {
    const pics = picsOf(groupName(name));
    if (pics.length < 2) return null;
    return {
      target: shared.filter((r) => pics.includes(r.pic)).reduce((s, r) => s + r.target, 0),
      actual: PERF.map((p, i) => list.filter((x) => pics.includes(x.name)).reduce((s, x) => s + x.t[p.k], 0) + partnerActuals.filter((a) => pics.includes(a.pic)).reduce((s, a) => s + (a.counts[i] ?? 0), 0)),
    };
  };
  const areas = fulfil.filter((r) => r.kind === 'group'), all = fulfil[0], R0 = rates(team);
  const cell = (f: Fulfil | undefined, shared = false) => <td className={TD}>{f ? <GoalText f={f} /> : <span className="text-muted">–</span>}{shared && <span className="block text-xs text-muted">chung</span>}</td>;
  const firstIntern = list.find((x) => /^intern/i.test(x.name))?.name;
  return (
    <>
    {areas.length > 0 && (
      <dl className="-mx-4 -mt-4 grid grid-cols-2 border-b border-line lg:grid-cols-4">
        {areas.map((g) => (
          <div key={g.name} className="-mb-px -ml-px border-b border-l border-line px-4 py-2.5 text-sm">
            <dt className="text-xs font-semibold text-ink-soft">{g.name}</dt>
            <dd className="mt-0.5 flex flex-wrap justify-between gap-x-3"><span><span className="text-muted">Tuần</span> <GoalText f={g.week} /></span><span><span className="text-muted">Tháng</span> <GoalText f={g.month} /></span></dd>
          </div>
        ))}
      </dl>
    )}
    <div className="-mx-4 overflow-x-auto">
      <table className="tbl w-full min-w-[1080px] text-sm">
        <thead><tr>
          <th className="px-4 py-2 text-left text-xs">TA</th><th className={TH}>Đạt tuần</th><th className={TH}>Đạt tháng</th>
          {PERF.map((p) => <th key={p.k} className={TH} data-no-i18n>{p.label}</th>)}
          <th className={TH}>Chờ OB</th><th className={TH} data-no-i18n>ER</th><th className={TH} title="Nhận việc trong tuần và đã nghỉ.">Đã nghỉ</th><th className={TH}>OB / Leads</th><th className="px-3 py-2 text-left text-xs">Cảnh báo</th><th />
        </tr></thead>
        <tbody>
          <tr className="border-t border-line bg-tint font-semibold">
            <td className="whitespace-nowrap px-4 py-2">{teamLabel}</td>{cell(all?.week)}{cell(all?.month)}
            {PERF.map((p) => <td key={p.k} className={TD}><Num v={team[p.k]} label={p.label} onOpen={() => onDrill(p.k, p.label, {}, ...span)} />{p.rate && <span className="block text-xs font-normal text-muted" data-no-i18n>{pct0(R0[p.rate])}</span>}</td>)}
            <td className={TD}><Num v={waiting.length} label="Chờ OB" onOpen={() => onRows('Chờ OB', waiting)} /></td>
            <td className={TD}><Num v={team.er} label="ER" onOpen={() => onDrill('er', 'ER', {}, ...span)} /></td>
            <td className={TD}><Num v={team.att} label="ATT" onOpen={() => onDrill('att', 'ATT', {}, ...span)} /></td>
            <td className={TD} data-no-i18n>{pct1(R0.cr)}</td><td /><td />
          </tr>
          {list.map(({ name, t, target: own }) => {
            const joint = jointOf(name), target = base ? base.get(groupName(name)) ?? 0 : joint?.target ?? own;
            const R = rates(t), on = open === name, wait = waiting.filter((r) => (r.pic || '(Trống)') === name);
            const line = { target, plan: funnel.map((x) => x * target), actual: joint?.actual ?? PERF.map((p) => t[p.k]) };
            const st = statusOf(line), weak = st.tone === 'warn' || st.tone === 'bad' ? weakest(line) : null;
            const month = fulfil.find((r) => r.kind === 'pic' && r.name === groupName(name))?.month;
            return (
              <React.Fragment key={name}>
                {name === firstIntern && <tr className="bg-ice"><td colSpan={15} className="border-t border-line px-4 py-1 text-xs font-semibold text-ink-soft">Intern</td></tr>}
                <tr className="border-t border-line align-top hover:bg-ice">
                  <td className="whitespace-nowrap px-4 py-2"><button type="button" aria-expanded={on} onClick={() => setOpen(on ? '' : name)} className="flex items-center gap-1 font-semibold" data-no-i18n>{on ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}{name}</button></td>
                  {cell({ ob: line.actual[5], target: target || null }, Boolean(joint))}{cell(month, Boolean(joint))}
                  {PERF.map((p) => {
                    const v = p.rate ? R[p.rate] : null, low = v !== null && p.den && t[p.den] >= MIN_SAMPLE && v < THRESH[p.rate!];
                    return <td key={p.k} className={TD}><Num v={t[p.k]} label={`${p.label} ${name}`} onOpen={() => onDrill(p.k, `${p.label} · ${name}`, { pic: name }, ...span)} className="font-semibold" />{p.rate && <span className={`block text-xs ${low ? 'font-semibold text-bad' : 'text-muted'}`} data-no-i18n>{pct0(v)}</span>}</td>;
                  })}
                  <td className={TD}><Num v={wait.length} label={`Chờ OB ${name}`} onOpen={() => onRows(`Chờ OB · ${name}`, wait)} /></td>
                  <td className={TD}><Num v={t.er} label={`ER ${name}`} onOpen={() => onDrill('er', `ER · ${name}`, { pic: name }, ...span)} /></td>
                  <td className={TD}><Num v={t.att} label={`ATT ${name}`} onOpen={() => onDrill('att', `ATT · ${name}`, { pic: name }, ...span)} /></td>
                  <td className={`${TD} ${t.leads >= MIN_SAMPLE && (R.cr ?? 0) < THRESH.cr ? 'font-semibold text-bad' : ''}`} data-no-i18n>{pct1(R.cr)}</td>
                  <td className="px-3 py-2 text-xs"><b className={TONE_TEXT[st.tone]}>{st.label}</b>{weak && <span className="block text-muted"><span>Thiếu</span> <span data-no-i18n>{fmt(weak.missing)} {weak.stage}</span></span>}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-right"><button type="button" className={`text-xs ${LINK_BTN}`} onClick={() => onTargets(groupName(name))}>Chi tiết</button></td>
                </tr>
                {on && <tr className="bg-ice"><td colSpan={15} className="px-4 py-3"><Contribution pic={name} t={t} span={span} filters={filters} today={today} /></td></tr>}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
};
/** Đóng góp: phần trăm trên tổng của chính TA đó. */
export const Contribution: React.FC<{ pic: string; t: Totals; span: Span; filters: NowFilters; today: string }> = ({ pic, t, span, filters, today }) => {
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

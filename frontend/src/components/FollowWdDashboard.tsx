// Tổng quan của tab Theo dõi WD: 4 số + 6 biểu đồ, vừa một màn hình laptop (từ xl). Các bảng chi tiết nằm ở "Xem thêm".
import React, { useEffect, useRef, useState } from 'react';
import { waitDays, type StageBreakdown, type StepStat } from '../../../shared/wdTracking.ts';
import { WD_STAGES, WD_STEP_BY_KEY } from '../../../shared/wdFlow.ts';
import type { CandidateRecord } from '../services/candidateService.ts';
import type { WdOpenStep } from '../services/wdService.ts';
import { Num } from './ControlParts.tsx';
import { H } from './ui.tsx';

const NAVY = 'var(--color-brand)';
const STEEL = 'var(--color-steel)';
const LIGHT = 'var(--color-polo)';
const RED = 'var(--color-bad-fill)';
const GREY = 'var(--color-line-strong)';
const LATE_DAYS = 7;

type StageId = (typeof WD_STAGES)[number]['id'];

interface Props {
  rows: CandidateRecord[];
  openSteps: WdOpenStep[];
  stageN: Record<StageId, StageBreakdown>;
  stepRows: StepStat[];
  onShowAll: () => void;
  /** Mở tab Danh sách với đúng những người của con số vừa bấm. */
  onList: (f: WdListFilter) => void;
  /** Đang lọc theo bước / giai đoạn: các số theo bước không mở được danh sách khớp nữa. */
  stepFiltered: boolean;
}
export interface WdListFilter { status: 'In-Progress' | 'Done' | 'Cut-off' | 'none' | ''; ta?: string; pending?: string; step?: string }

const str = (r: CandidateRecord, k: string): string => String(r[k] ?? '');
const pctOf = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

/** 'YYYY-MM' của ngày nhận việc; nhận cả DD/MM/YYYY và YYYY-MM-DD. */
function monthKey(v: string): string {
  let m = /^(\d{4})-(\d{2})/.exec(v);
  if (m) return `${m[1]}-${m[2]}`;
  m = /^\d{1,2}\/(\d{1,2})\/(\d{4})/.exec(v);
  return m ? `${m[2]}-${m[1].padStart(2, '0')}` : '';
}

const Card: React.FC<{ title: string; span: string; legend?: [string, string][]; children: React.ReactNode }> = ({ title, span, legend, children }) => (
  <section className={`${span} flex min-h-[230px] min-w-0 flex-col rounded-xl border border-line bg-white px-3.5 py-3 shadow-sm xl:min-h-0`}>
    <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
      <h3 className={H.sub}>{title}</h3>
      {legend && (
        <span className="ml-auto flex items-center gap-2.5 text-2xs font-medium text-slate-500">
          {legend.map(([label, color]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <i className="h-2 w-2 rounded-sm" style={{ background: color }} />
              {label}
            </span>
          ))}
        </span>
      )}
    </div>
    <div className="flex min-h-0 flex-1 flex-col justify-around overflow-y-auto">{children}</div>
  </section>
);

const Empty: React.FC = () => <p className="text-center text-xs text-slate-400">Chưa có dữ liệu</p>;

const LineChart: React.FC<{ points: { label: string; joined: number; done: number }[] }> = ({ points }) => {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w, h } = size;
  const L = 28, R = 16, T = 18, B = 22;
  const max = Math.max(4, ...points.map((p) => p.joined));
  const X = (i: number) => (points.length < 2 ? (L + w - R) / 2 : L + (i * (w - L - R)) / (points.length - 1));
  const Y = (v: number) => T + (1 - v / max) * (h - T - B);
  const line = (k: 'joined' | 'done') => points.map((p, i) => `${X(i).toFixed(1)},${Y(p[k]).toFixed(1)}`).join(' ');
  return (
    <div ref={box} className="relative min-h-[180px] flex-1 xl:min-h-0">
      {w > 0 && h > 0 && points.length > 0 && (
        <svg width={w} height={h} className="absolute inset-0" data-no-i18n>
          <defs>
            <linearGradient id="wd-line-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={NAVY} stopOpacity=".16" />
              <stop offset="1" stopColor={NAVY} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((f) => {
            const v = Math.round(max * f);
            return (
              <g key={f}>
                <line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke="var(--color-line)" />
                <text x={2} y={Y(v) + 4} fontSize="10" fill="var(--color-muted)">{v}</text>
              </g>
            );
          })}
          {points.length > 1 && <polygon points={`${X(0)},${Y(0)} ${line('joined')} ${X(points.length - 1)},${Y(0)}`} fill="url(#wd-line-fill)" />}
          {([['joined', NAVY], ['done', STEEL]] as const).map(([k, color]) => (
            <g key={k}>
              <polyline points={line(k)} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              {points.map((p, i) => (
                <circle key={p.label} cx={X(i)} cy={Y(p[k])} r="3" fill="#fff" stroke={color} strokeWidth="2">
                  <title>{`${p.label}: ${p[k]}`}</title>
                </circle>
              ))}
            </g>
          ))}
          {points.map((p, i) => (
            <text key={p.label} x={X(i)} y={h - 6} fontSize="10" textAnchor={i === 0 && points.length > 1 ? 'start' : i === points.length - 1 && points.length > 1 ? 'end' : 'middle'} fill="var(--color-muted)">{p.label}</text>
          ))}
        </svg>
      )}
      {points.length === 0 && <div className="flex h-full items-center justify-center"><Empty /></div>}
    </div>
  );
};

/** Thanh ngang có nhãn nằm trên: dùng cho tỷ lệ, nhãn dài vẫn đọc đủ. */
const Meter: React.FC<{ label: string; part: number; color: string; value: React.ReactNode; title?: string }> = ({ label, part, color, value, title }) => (
  <div title={title}>
    <div className="mb-1 flex items-baseline justify-between gap-2 text-xs"><span className="min-w-0">{label}</span><span className="shrink-0 tabular-nums">{value}</span></div>
    <div className="h-2 overflow-hidden rounded-full bg-ice" aria-hidden><i className="block h-full" style={{ width: `${part * 100}%`, background: color }} /></div>
  </div>
);

const Bar: React.FC<{ label: string; parts: [number, string][]; max: number; onOpen?: () => void }> = ({ label, parts, max, onOpen }) => (
  <div className="flex items-center gap-2.5 text-xs">
    <span className="w-[92px] shrink-0 truncate" title={label} data-no-i18n>{label}</span>
    <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-ice">
      {parts.map(([n, bg], i) => <i key={i} className="h-full" style={{ width: `${(n / max) * 100}%`, background: bg }} />)}
    </div>
    <b className="min-w-7 shrink-0 text-right text-brand"><Num v={parts.reduce((a, [n]) => a + n, 0)} label={label} onOpen={onOpen} /></b>
  </div>
);

export const FollowWdDashboard: React.FC<Props> = ({ rows, openSteps, stageN, stepRows, onShowAll, onList, stepFiltered }) => {
  const count = { 'In-Progress': 0, Done: 0, 'Cut-off': 0, none: 0 };
  const months = new Map<string, { joined: number; done: number }>();
  const pending = new Map<string, { name: string; n: number; raw: Set<string> }>();
  const lateIds = new Set<number>();
  const now = new Date();
  for (const o of openSteps) {
    if (WD_STEP_BY_KEY[o.step_key] && (waitDays(o.started_at, now) ?? 0) > LATE_DAYS) lateIds.add(o.record_id);
  }
  const tas = new Map<string, { ok: number; late: number }>();
  for (const r of rows) {
    const st = str(r, 'wd_status');
    if (st === 'In-Progress' || st === 'Done' || st === 'Cut-off') count[st] += 1;
    else count.none += 1;
    const mk = monthKey(str(r, 'ob_date'));
    if (mk) {
      const m = months.get(mk) || { joined: 0, done: 0 };
      m.joined += 1;
      if (st === 'Done') m.done += 1;
      months.set(mk, m);
    }
    if (st !== 'In-Progress') continue;
    const who = str(r, 'pending_at').replace(/\s+/g, ' ').trim();
    if (who) {
      const p = pending.get(who.toLowerCase()) || { name: who, n: 0, raw: new Set<string>() };
      p.n += 1;
      p.raw.add(str(r, 'pending_at'));
      pending.set(who.toLowerCase(), p);
    }
    const ta = str(r, 'pic') || '–';
    const t = tas.get(ta) || { ok: 0, late: 0 };
    if (lateIds.has(Number(r.id))) t.late += 1;
    else t.ok += 1;
    tas.set(ta, t);
  }
  const total = rows.length;
  const points = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-8)
    .map(([k, v]) => ({ label: `${k.slice(5)}/${k.slice(2, 4)}`, ...v }));
  const pendingTop = [...pending.values()].sort((a, b) => b.n - a.n).slice(0, 5);
  const taTop = [...tas.entries()].sort((a, b) => b[1].ok + b[1].late - (a[1].ok + a[1].late)).slice(0, 5);
  const taMax = Math.max(1, ...taTop.map(([, t]) => t.ok + t.late));
  const inMonth = months.get(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)?.joined ?? 0;

  const kpis: [string, number, string, WdListFilter?][] = [
    ['Nhân sự Joined', total, `${inMonth} trong tháng này`, { status: '' }],
    ['Đang xử lý', count['In-Progress'], `${pctOf(count['In-Progress'], total)}% tổng số`, { status: 'In-Progress' }],
    ['Hoàn tất', count.Done, `${pctOf(count.Done, total)}% tổng số`, { status: 'Done' }],
    ['Cần chú ý', count['Cut-off'] + count.none, `${count['Cut-off']} cut-off, ${count.none} chưa điền`],
  ];
  const slices: [string, number, string, WdListFilter['status']][] = [
    ['Hoàn tất', count.Done, NAVY, 'Done'], ['Đang xử lý', count['In-Progress'], LIGHT, 'In-Progress'], ['Cut-off', count['Cut-off'], GREY, 'Cut-off'], ['Chưa điền', count.none, RED, 'none'],
  ];
  return (
    <div className="flex flex-col gap-3 xl:h-full xl:min-h-0">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpis.map(([label, n, sub, to]) => (
          <div key={label} className="grid grid-cols-[1fr_auto] items-center gap-x-2 rounded-xl bg-brand px-4 py-2.5 text-white">
            <span className="text-xs font-semibold">{label}</span>
            <b className="row-span-2 text-3xl font-extrabold leading-none tabular-nums"><Num v={n} label={label} onOpen={to && (() => onList(to))} /></b>
            <em className="text-2xs not-italic text-tint">{sub}</em>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:min-h-0 xl:flex-1 xl:grid-cols-12 xl:grid-rows-2">
        <Card title="Tình trạng hồ sơ" span="xl:col-span-3">
          <div className="flex items-baseline gap-1.5"><b className="text-2xl leading-tight text-brand" data-no-i18n>{pctOf(count.Done, total)}%</b><span className="text-xs text-muted">hoàn tất</span></div>
          {slices.map(([label, n, color, status]) => (
            <Meter key={label} label={label} part={total ? n / total : 0} color={color}
              value={<><Num v={n} label={label} onOpen={() => onList({ status })} className="font-bold text-brand" /> <span className="text-muted" data-no-i18n>· {pctOf(n, total)}%</span></>} />
          ))}
        </Card>
        <Card title="Joined và hoàn tất WD theo tháng" span="xl:col-span-6" legend={[['Joined', NAVY], ['Hoàn tất', STEEL]]}>
          <LineChart points={points} />
        </Card>
        <Card title="Tiến độ theo giai đoạn" span="xl:col-span-3">
          {WD_STAGES.map((g) => {
            const b = stageN[g.id];
            const all = b.inProgress + b.done + b.cutOff;
            return (
              <Meter key={g.id} label={g.name} part={all ? b.done / all : 0} color={NAVY} title={`${g.name}\nIn-Progress: ${b.inProgress} · Done: ${b.done} · Cut-off: ${b.cutOff}`}
                value={<><b className="text-brand" data-no-i18n>{pctOf(b.done, all)}%</b> <span className="text-muted" data-no-i18n>· {b.done.toLocaleString('vi-VN')}/{all.toLocaleString('vi-VN')}</span></>} />
            );
          })}
        </Card>
        <Card title="Đang pending ở ai" span="xl:col-span-4">
          {/* Tên gõ nhiều kiểu (hoa thường, dấu cách) thì bộ lọc của Danh sách không gom được: để số không bấm. */}
          {pendingTop.map((p) => <Bar key={p.name} label={p.name} max={pendingTop[0].n} parts={[[p.n, NAVY]]} onOpen={p.raw.size === 1 ? () => onList({ status: 'In-Progress', pending: [...p.raw][0] }) : undefined} />)}
          {pendingTop.length === 0 && <Empty />}
        </Card>
        <Card title="TA đang tồn nhiều task" span="xl:col-span-4" legend={[['Đang xử lý', LIGHT], ['Trên 7 ngày', RED]]}>
          {taTop.map(([ta, t]) => <Bar key={ta} label={ta} max={taMax} parts={[[t.ok, LIGHT], [t.late, RED]]} onOpen={ta === '–' ? undefined : () => onList({ status: 'In-Progress', ta })} />)}
          {taTop.length === 0 && <Empty />}
        </Card>
        <Card title="Bước đang chờ" span="xl:col-span-4">
          {stepRows.slice(0, 5).map((st) => (
            <div key={st.key} className="flex items-center gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate" title={WD_STEP_BY_KEY[st.key].step}>{WD_STEP_BY_KEY[st.key].step}</span>
              <span className="whitespace-nowrap text-slate-500"><Num v={st.people} label={WD_STEP_BY_KEY[st.key].step} onOpen={stepFiltered ? undefined : () => onList({ status: '', step: `step:${st.key}` })} /> <span>người</span></span>
              <span className={`min-w-[56px] whitespace-nowrap rounded-full px-1.5 py-0.5 text-center text-2xs font-semibold ${st.maxDays !== null && st.maxDays > LATE_DAYS ? 'bg-bad-soft text-bad' : st.maxDays !== null && st.maxDays >= 4 ? 'bg-warn-soft text-warn' : 'bg-tint text-slate-600'}`}>
                {st.maxDays === null ? '–' : `${st.maxDays} ngày`}
              </span>
            </div>
          ))}
          {stepRows.length === 0 && <Empty />}
          {stepRows.length > 5 && (
            <button type="button" onClick={onShowAll} className="self-start text-2xs font-semibold text-brand-hover hover:underline">Xem tất cả</button>
          )}
        </Card>
      </div>
    </div>
  );
};

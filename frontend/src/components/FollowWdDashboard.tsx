// Tổng quan của tab Theo dõi WD: 4 số + 6 biểu đồ, vừa một màn hình laptop (từ xl). Các bảng chi tiết nằm ở "Xem thêm".
import React, { useEffect, useRef, useState } from 'react';
import { waitDays, type StageBreakdown, type StepStat } from '../../../shared/wdTracking.ts';
import { WD_STAGES, WD_STEP_BY_KEY } from '../../../shared/wdFlow.ts';
import type { CandidateRecord } from '../services/candidateService.ts';
import type { WdOpenStep } from '../services/wdService.ts';

const NAVY = '#10205E';
const ROYAL = '#2B4AA8';
const LIGHT = '#8FA6EA';
const RED = '#E5484D';
const GREY = '#CBD3E3';
const LATE_DAYS = 7;

type StageId = (typeof WD_STAGES)[number]['id'];

interface Props {
  rows: CandidateRecord[];
  openSteps: WdOpenStep[];
  stageN: Record<StageId, StageBreakdown>;
  stepRows: StepStat[];
  onShowAll: () => void;
}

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
  <section className={`${span} flex min-h-[230px] min-w-0 flex-col rounded-xl border border-[#E6EAF1] bg-white px-3.5 py-3 shadow-sm xl:min-h-0`}>
    <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
      <h3 className="text-[12.5px] font-bold text-[#10205E]">{title}</h3>
      {legend && (
        <span className="ml-auto flex items-center gap-2.5 text-[10px] font-medium text-slate-500">
          {legend.map(([label, color]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <i className="h-2 w-2 rounded-[3px]" style={{ background: color }} />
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
                <line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke="#EEF1F7" />
                <text x={2} y={Y(v) + 4} fontSize="10" fill="#9AA4BA">{v}</text>
              </g>
            );
          })}
          {points.length > 1 && <polygon points={`${X(0)},${Y(0)} ${line('joined')} ${X(points.length - 1)},${Y(0)}`} fill="url(#wd-line-fill)" />}
          {([['joined', NAVY], ['done', '#5B7FE0']] as const).map(([k, color]) => (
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
            <text key={p.label} x={X(i)} y={h - 6} fontSize="10" textAnchor={i === 0 && points.length > 1 ? 'start' : i === points.length - 1 && points.length > 1 ? 'end' : 'middle'} fill="#7A859E">{p.label}</text>
          ))}
        </svg>
      )}
      {points.length === 0 && <div className="flex h-full items-center justify-center"><Empty /></div>}
    </div>
  );
};

const Bar: React.FC<{ label: string; parts: [number, string][]; max: number }> = ({ label, parts, max }) => (
  <div className="flex items-center gap-2.5 text-xs">
    <span className="w-[92px] shrink-0 truncate" title={label} data-no-i18n>{label}</span>
    <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-[#F1F4FA]">
      {parts.map(([n, bg], i) => <i key={i} className="h-full" style={{ width: `${(n / max) * 100}%`, background: bg }} />)}
    </div>
    <b className="w-7 text-right text-[#10205E]" data-no-i18n>{parts.reduce((a, [n]) => a + n, 0)}</b>
  </div>
);

export const FollowWdDashboard: React.FC<Props> = ({ rows, openSteps, stageN, stepRows, onShowAll }) => {
  const count = { 'In-Progress': 0, Done: 0, 'Cut-off': 0, none: 0 };
  const months = new Map<string, { joined: number; done: number }>();
  const pending = new Map<string, { name: string; n: number }>();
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
      const p = pending.get(who.toLowerCase()) || { name: who, n: 0 };
      p.n += 1;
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

  const kpis: [string, number, string][] = [
    ['Nhân sự Joined', total, `${inMonth} trong tháng này`],
    ['Đang xử lý', count['In-Progress'], `${pctOf(count['In-Progress'], total)}% tổng số`],
    ['Hoàn tất', count.Done, `${pctOf(count.Done, total)}% tổng số`],
    ['Cần chú ý', count['Cut-off'] + count.none, `${count['Cut-off']} cut-off, ${count.none} chưa điền`],
  ];
  const slices: [string, number, string][] = [
    ['Hoàn tất', count.Done, NAVY], ['Đang xử lý', count['In-Progress'], LIGHT], ['Cut-off', count['Cut-off'], GREY], ['Chưa điền', count.none, RED],
  ];
  let acc = 0;
  const donut = total
    ? `conic-gradient(${slices.map(([, n, c]) => { const from = acc; acc += (n / total) * 100; return `${c} ${from}% ${acc}%`; }).join(', ')})`
    : '#EEF1F7';

  return (
    <div className="flex flex-col gap-3 xl:h-full xl:min-h-0">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpis.map(([label, n, sub]) => (
          <div key={label} className="grid grid-cols-[1fr_auto] items-center gap-x-2 rounded-xl px-4 py-2.5 text-white" style={{ background: `linear-gradient(120deg, ${NAVY}, ${ROYAL})` }}>
            <span className="text-xs font-semibold">{label}</span>
            <b className="row-span-2 text-[27px] font-extrabold leading-none tabular-nums" data-no-i18n>{n.toLocaleString('vi-VN')}</b>
            <em className="text-[10.5px] not-italic text-[#C9D4F5]">{sub}</em>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:min-h-0 xl:flex-1 xl:grid-cols-12 xl:grid-rows-2">
        <Card title="Tình trạng hồ sơ" span="xl:col-span-3">
          <div className="mx-auto flex aspect-square w-[124px] items-center justify-center rounded-full" style={{ background: donut }}>
            <div className="flex h-[90px] w-[90px] flex-col items-center justify-center rounded-full bg-white">
              <b className="text-[22px] leading-tight text-[#10205E]" data-no-i18n>{pctOf(count.Done, total)}%</b>
              <span className="text-[10px] text-slate-500">hoàn tất</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 text-[10.5px]">
            {slices.map(([label, n, color]) => (
              <span key={label} className="flex min-w-0 items-center gap-1.5">
                <i className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: color }} />
                <span className="truncate">{label}</span>
                <b className="ml-auto text-[#10205E]" data-no-i18n>{n}</b>
              </span>
            ))}
          </div>
        </Card>
        <Card title="Joined và hoàn tất WD theo tháng" span="xl:col-span-6" legend={[['Joined', NAVY], ['Hoàn tất', '#5B7FE0']]}>
          <LineChart points={points} />
        </Card>
        <Card title="Tiến độ theo giai đoạn" span="xl:col-span-3">
          <div className="grid grid-cols-2 gap-y-2">
            {WD_STAGES.map((g) => {
              const b = stageN[g.id];
              const p = pctOf(b.done, b.inProgress + b.done + b.cutOff);
              return (
                <div key={g.id} className="flex min-w-0 flex-col items-center gap-1" title={`${g.name}\nIn-Progress: ${b.inProgress} · Done: ${b.done} · Cut-off: ${b.cutOff}`}>
                  <div className="flex h-[74px] w-[74px] items-center justify-center rounded-full" style={{ background: `conic-gradient(${NAVY} ${p}%, #E8ECF8 0)` }}>
                    <span className="flex h-[56px] w-[56px] items-center justify-center rounded-full bg-white text-[13px] font-bold text-[#10205E]" data-no-i18n>{p}%</span>
                  </div>
                  <b className="w-full truncate text-center text-[10.5px]">{g.name}</b>
                </div>
              );
            })}
          </div>
        </Card>
        <Card title="Đang pending ở ai" span="xl:col-span-4">
          {pendingTop.map((p) => <Bar key={p.name} label={p.name} max={pendingTop[0].n} parts={[[p.n, `linear-gradient(90deg, ${NAVY}, ${ROYAL})`]]} />)}
          {pendingTop.length === 0 && <Empty />}
        </Card>
        <Card title="TA đang tồn nhiều task" span="xl:col-span-4" legend={[['Đang xử lý', LIGHT], ['Trên 7 ngày', RED]]}>
          {taTop.map(([ta, t]) => <Bar key={ta} label={ta} max={taMax} parts={[[t.ok, LIGHT], [t.late, RED]]} />)}
          {taTop.length === 0 && <Empty />}
        </Card>
        <Card title="Bước đang chờ" span="xl:col-span-4">
          {stepRows.slice(0, 5).map((st) => (
            <div key={st.key} className="flex items-center gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate" title={WD_STEP_BY_KEY[st.key].step}>{WD_STEP_BY_KEY[st.key].step}</span>
              <span className="whitespace-nowrap text-slate-500">{`${st.people} người`}</span>
              <span className={`min-w-[56px] whitespace-nowrap rounded-full px-1.5 py-0.5 text-center text-[10.5px] font-semibold ${st.maxDays !== null && st.maxDays > LATE_DAYS ? 'bg-red-50 text-red-700' : st.maxDays !== null && st.maxDays >= 4 ? 'bg-amber-50 text-amber-800' : 'bg-[#E8ECF8] text-slate-600'}`}>
                {st.maxDays === null ? '–' : `${st.maxDays} ngày`}
              </span>
            </div>
          ))}
          {stepRows.length === 0 && <Empty />}
          {stepRows.length > 5 && (
            <button type="button" onClick={onShowAll} className="self-start text-[11px] font-semibold text-[#2B4AA8] hover:underline">Xem tất cả</button>
          )}
        </Card>
      </div>
    </div>
  );
};

// Các khối của Trung tâm điều hành (ControlCenter.tsx). Mỗi khối tự lo trạng thái đang tải / trống / lỗi của mình.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { FfmTotals } from '../../../shared/ffm.ts';
import { ffmTone } from '../../../shared/ffm.ts';
import { monthLabel, type TrendPoint } from '../../../shared/dashboardCalc.ts';
import type { DrillRow, FfmLine, FunnelStep, StageKey } from '../../../shared/controlCenter.ts';
import type { TeamTask } from '../services/overviewService.ts';
import { Drawer } from './overlay.tsx';
import { BTN, Banner, CARD, H, LINK_BTN, Loading, rowAction } from './ui.tsx';
import { ddmm } from './overviewCalc.ts';

/* ---------- tải số theo khối ---------- */
export interface Block<T> { data: T | null; loading: boolean; error: string; reload: () => void }
/** key đổi thì tải lại; key rỗng = chưa đủ thông tin để tải. Kết quả về trễ của bộ lọc cũ bị bỏ. */
export function useBlock<T>(key: string, run: () => Promise<T>): Block<T> {
  const [s, set] = useState<{ key: string; data: T | null; loading: boolean; error: string }>({ key: '', data: null, loading: true, error: '' });
  const [again, setAgain] = useState(0);
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (!key) return;
    let alive = true;
    // Đổi bộ lọc: bỏ số cũ ngay để không ai đọc nhầm số của bộ lọc trước.
    set((o) => ({ key, data: o.key === key ? o.data : null, loading: true, error: '' }));
    latest.current().then(
      (data) => { if (alive) set({ key, data, loading: false, error: '' }); },
      (e: unknown) => { if (alive) set({ key, data: null, loading: false, error: e instanceof Error ? e.message : 'Không tải được số liệu.' }); },
    );
    return () => { alive = false; };
  }, [key, again]);
  const reload = useCallback(() => setAgain((n) => n + 1), []);
  return { data: s.data, loading: s.loading, error: s.error, reload };
}

export const BlockError: React.FC<{ block: Block<unknown> }> = ({ block }) => (
  <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={block.reload}>Thử lại</button>}>{block.error}</Banner>
);
/** Lỗi > đang tải > trống > nội dung. */
export const BlockBody: React.FC<{ block: Block<unknown>; empty: boolean; emptyText: string; children: React.ReactNode }> = ({ block, empty, emptyText, children }) =>
  block.error ? <BlockError block={block} />
    : block.loading && !block.data ? <Loading />
      : empty ? <p className="py-6 text-center text-sm text-muted">{emptyText}</p>
        : <div aria-busy={block.loading || undefined} className={block.loading ? 'opacity-60' : ''}>{children}</div>;

export const Panel: React.FC<{ title: string; hint?: React.ReactNode; actions?: React.ReactNode; className?: string; tour?: string; children: React.ReactNode }> = ({ title, hint, actions, className = '', tour, children }) => (
  <section data-tour={tour} className={`${CARD} min-w-0 ${className}`}>
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-3">
      <div className="min-w-0"><h3 className={H.card}>{title}</h3>{hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}</div>
      {actions}
    </header>
    <div className="p-4">{children}</div>
  </section>
);

/* ---------- số và màu ---------- */
const nf = new Intl.NumberFormat('vi-VN');
export const fmt = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? '–' : nf.format(v));
export const pct1 = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? '–' : `${(v * 100).toFixed(1).replace('.', ',')}%`);
const TEXT = { bad: 'text-red-700', warn: 'text-amber-700', good: 'text-emerald-700', none: 'text-muted' } as const;
const FILL = { bad: 'bg-red-600', warn: 'bg-amber-500', good: 'bg-emerald-600', none: 'bg-slate-300' } as const;
export const ffmText = (v: number | null) => TEXT[ffmTone(v)];

/** Con số bấm được: mở hồ sơ đằng sau. Số 0 hoặc chưa có thì không có gì để mở. */
export const Num: React.FC<{ v: number | null | undefined; text?: string; label: string; onOpen?: () => void; className?: string }> = ({ v, text, label, onOpen, className = '' }) =>
  onOpen && v ? (
    <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }} title="Xem danh sách" aria-label={label}
      className={`rounded-sm tabular-nums underline decoration-line-strong decoration-dotted underline-offset-4 hover:decoration-solid hover:decoration-current ${className}`} data-no-i18n>{text ?? fmt(v)}</button>
  ) : <span className={`tabular-nums ${className}`} data-no-i18n>{text ?? fmt(v)}</span>;

export const Bar: React.FC<{ part: number; tone?: keyof typeof FILL; mark?: number }> = ({ part, tone, mark }) => (
  <span className="relative block h-2 w-full overflow-hidden rounded-sm bg-slate-100" aria-hidden>
    <span className={`block h-full ${tone ? FILL[tone] : 'bg-steel'}`} style={{ width: `${Math.max(0, Math.min(1, part)) * 100}%` }} />
    {mark !== undefined && <span className="absolute inset-y-0 w-px bg-ink" style={{ left: `${mark * 100}%` }} />}
  </span>
);

/* ---------- dải chỉ số ---------- */
export interface KpiCell {
  key: string; label: string; block: Block<unknown>; value: string; onOpen?: () => void;
  /** Dòng target: nhãn + số; null = chưa có target cho kỳ này. */
  target: { text: string; ok: boolean | null; gap?: string } | null;
  delta: { v: number | null; unit: '%' | 'điểm'; goodUp: boolean };
}
const Delta: React.FC<{ d: KpiCell['delta'] }> = ({ d }) => {
  if (d.v === null) return <span>Kỳ trước chưa có số</span>;
  const flat = Math.abs(d.v) < 0.05;
  const good = d.v > 0 === d.goodUp;
  return (
    <span><b className={`tabular-nums ${flat ? 'text-ink-soft' : good ? 'text-emerald-700' : 'text-red-700'}`} data-no-i18n>{flat ? '=' : d.v > 0 ? '▲' : '▼'} {Math.abs(d.v).toFixed(1).replace('.', ',')}{d.unit === '%' ? '%' : ''}</b>{d.unit === 'điểm' && <span> điểm %</span>} <span>so kỳ trước</span></span>
  );
};
export const KpiStrip: React.FC<{ cells: KpiCell[] }> = ({ cells }) => (
  <section data-tour="ov-cards" aria-label="Chỉ số chính" className={`${CARD} grid grid-cols-2 overflow-hidden md:grid-cols-3 xl:grid-cols-6`}>
    {cells.map((c) => (
      <div key={c.key} className="-ml-px -mt-px min-w-0 border-l border-t border-line px-4 py-3">
        <div className="text-xs font-semibold text-ink-soft">{c.label}</div>
        {c.block.error ? (
          <div className="mt-1 text-xs text-red-700"><span>{c.block.error}</span> <button type="button" className={LINK_BTN} onClick={c.block.reload}>Thử lại</button></div>
        ) : c.block.loading && !c.block.data ? (
          <div className="mt-2 h-12 animate-pulse rounded-sm bg-slate-100" role="status" aria-label="Đang tải..." />
        ) : (
          <>
            <Num v={c.onOpen ? 1 : 0} text={c.value} label={c.label} onOpen={c.onOpen} className="mt-0.5 block text-2xl font-extrabold leading-tight text-ink" />
            <div className="mt-1 text-xs text-ink-soft">
              {c.target ? (
                <><span>Target</span> <b className="tabular-nums" data-no-i18n>{c.target.text}</b>{c.target.ok !== null && <> · <b className={c.target.ok ? 'text-emerald-700' : 'text-red-700'}>{c.target.ok ? 'Đạt' : 'Chưa đạt'}</b></>}{c.target.gap && <span data-no-i18n> ({c.target.gap})</span>}</>
              ) : <span>Chưa đặt target</span>}
            </div>
            <div className="mt-0.5 text-xs text-muted"><Delta d={c.delta} /></div>
          </>
        )}
      </div>
    ))}
  </section>
);

/* ---------- FFM theo kho ---------- */
export const FfmBars: React.FC<{ rows: FfmLine[]; limit?: number; onOpen: (r: FfmLine) => void }> = ({ rows, limit = 10, onOpen }) => {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="space-y-0.5">
        {(all ? rows : rows.slice(0, limit)).map((r) => (
          <li key={r.key}>
            <button type="button" onClick={() => onOpen(r)} className="grid w-full grid-cols-[minmax(0,1fr)_minmax(60px,1.1fr)_3.5rem_4.75rem] items-center gap-3 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-ice">
              <span className="truncate font-medium" title={r.site} data-no-i18n>{r.site || '—'}</span>
              <Bar part={r.t.ffmRq ?? 0} tone={ffmTone(r.t.ffmRq)} mark={0.95} />
              <b className={`text-right tabular-nums ${ffmText(r.t.ffmRq)}`} data-no-i18n>{pct1(r.t.ffmRq)}</b>
              <span className="text-right text-xs tabular-nums text-ink-soft" data-no-i18n>{fmt(r.t.actual)}/{fmt(r.t.request)}</span>
            </button>
          </li>
        ))}
      </ul>
      <More n={rows.length} limit={limit} all={all} onToggle={() => setAll((v) => !v)} />
    </>
  );
};
export const More: React.FC<{ n: number; limit: number; all: boolean; onToggle: () => void }> = ({ n, limit, all, onToggle }) => n <= limit ? null : (
  <button type="button" onClick={onToggle} className={`mt-2 ${LINK_BTN}`}>{all ? <span>Thu gọn</span> : <><span>Xem tất cả</span> <span data-no-i18n>({n})</span></>}</button>
);

/* ---------- phễu ---------- */
export const FunnelSteps: React.FC<{ steps: FunnelStep[]; onOpen: (k: StageKey, label: string) => void }> = ({ steps, onOpen }) => {
  const max = Math.max(1, ...steps.map((s) => s.n));
  return (
    <ol className="space-y-1">
      {steps.map((s, i) => (
        <li key={s.key} className="grid grid-cols-[5.5rem_minmax(0,1fr)_3.5rem_7.5rem] items-center gap-3 py-1.5 text-sm">
          <span className="font-medium">{s.label}</span>
          <Bar part={s.n / max} />
          <Num v={s.n} label={s.label} onOpen={() => onOpen(s.key, s.label)} className="text-right font-bold" />
          <span className="text-right text-xs text-ink-soft">
            {i === 0 ? <span>Từ bước trước</span> : (
              <><b className={`tabular-nums ${s.low ? 'text-red-700' : 'text-ink'}`} data-no-i18n>{pct1(s.rate)}</b> <span className="text-muted" data-no-i18n>/ {s.threshold === null ? '–' : `${Math.round(s.threshold * 100)}%`}</span></>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
};

/* ---------- xu hướng nghỉ việc ---------- */
export const ChurnLine: React.FC<{ points: TrendPoint[]; onOpen: (p: TrendPoint) => void }> = ({ points, onOpen }) => {
  const W = 640, HH = 210, L = 38, R = 14, T = 24, B = 28;
  const max = Math.max(0.05, ...points.map((p) => p.churn ?? 0));
  const top = Math.ceil(max * 20) / 20;
  const x = (i: number) => (points.length < 2 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (points.length - 1));
  const y = (v: number) => T + (1 - v / top) * (HH - T - B);
  const seg = points.map((p, i) => (p.churn === null ? null : `${x(i)},${y(p.churn)}`)).filter(Boolean).join(' ');
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${HH}`} className="w-full min-w-[480px]" role="group" aria-label="Tỷ lệ nghỉ việc theo tháng">
        {[0, 0.5, 1].map((f) => (
          <g key={f}><line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke="var(--color-line)" /><text x={L - 6} y={y(top * f) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">{Math.round(top * f * 100)}%</text></g>
        ))}
        <polyline points={seg} fill="none" stroke="var(--color-brand)" strokeWidth="2" />
        {points.map((p, i) => (
          <g key={p.month}>
            <text x={x(i)} y={HH - 8} textAnchor="middle" fontSize="11" fill="var(--color-ink-soft)">{monthLabel(p.month).replace(/\/20/, '/')}</text>
            {p.churn !== null && (
              <g role={p.att ? 'button' : undefined} tabIndex={p.att ? 0 : undefined} aria-label={`${monthLabel(p.month)}: ${pct1(p.churn)}`} style={{ cursor: p.att ? 'pointer' : 'default' }}
                onClick={() => p.att && onOpen(p)} onKeyDown={(e) => { if (p.att && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(p); } }}>
                <title>{`${monthLabel(p.month)}: ${pct1(p.churn)} · ${p.att} / (${p.start} + ${p.ob})`}</title>
                <circle cx={x(i)} cy={y(p.churn)} r="14" fill="transparent" />
                <circle cx={x(i)} cy={y(p.churn)} r="4" fill="var(--color-brand)" />
                <text x={x(i)} y={y(p.churn) - 9} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--color-ink)">{pct1(p.churn)}</text>
              </g>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
};

/* ---------- ngăn kéo: hồ sơ / vị trí / việc đằng sau một con số ---------- */
const DATE_OF: Record<string, [keyof DrillRow, string]> = {
  leads: ['created_at', 'Ngày lead'], r1: ['r1_date', 'Ngày R1'], lu: ['r2_date', 'Ngày R2'], su: ['r2_date', 'Ngày R2'], r2: ['r2_date', 'Ngày R2'],
  ob: ['ob_date', 'Ngày OB'], er: ['ob_date', 'Ngày OB'], er30: ['ob_date', 'Ngày OB'], left: ['attrition_date', 'Ngày nghỉ'],
};
const vnDay = (r: DrillRow, metric: string) => {
  const raw = metric === 'leads' ? r.r1_date || new Date(Date.parse(r.created_at) + 7 * 3600000).toISOString() : String(r[DATE_OF[metric][0]] ?? '');
  return raw ? `${raw.slice(8, 10)}/${raw.slice(5, 7)}/${raw.slice(0, 4)}` : '–';
};
const TD = 'px-2 py-2 align-top';
export const RecordsDrawer: React.FC<{ title: string; note?: string; metric: string; load: () => Promise<DrillRow[]>; onOpen: (id: number) => void; onClose: () => void }> = ({ title, note, metric, load, onOpen, onClose }) => {
  const block = useBlock('drill', load);
  const [shown, setShown] = useState(100);
  const rows = block.data ?? [];
  return (
    <Drawer onClose={onClose} width="sm:max-w-3xl" title={title} subtitle={<><span data-no-i18n>{note}</span>{block.data && <> · <b data-no-i18n>{fmt(rows.length)}</b> <span>hồ sơ</span></>}</>}>
      <BlockBody block={block} empty={rows.length === 0} emptyText="Không có hồ sơ nào trong phạm vi này.">
        <div className="overflow-x-auto">
          <table className="tbl w-full text-sm">
            <thead><tr>{['Ứng viên', 'TA', 'Kho / vị trí', DATE_OF[metric][1], metric === 'left' ? 'Lý do nghỉ' : 'Trạng thái'].map((h) => <th key={h} className="px-2 py-2 text-left text-xs font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {rows.slice(0, shown).map((r) => (
                <tr key={r.id} {...rowAction(() => onOpen(r.id))} className="cursor-pointer border-t border-line hover:bg-ice">
                  <td className={TD} data-no-i18n><b className="block font-semibold">{r.full_name || '–'}</b><span className="text-xs text-muted">{r.candidate_code}</span></td>
                  <td className={TD} data-no-i18n>{r.pic || '–'}</td>
                  <td className={TD} data-no-i18n>{r.site || '–'}<span className="block text-xs text-muted">{r.position}</span></td>
                  <td className={`${TD} whitespace-nowrap tabular-nums`} data-no-i18n>{vnDay(r, metric)}</td>
                  <td className={TD}>{metric === 'left' ? r.attrition_reason || 'Chưa ghi lý do' : r.emp_status || r.ob_status || r.r2_status || r.r1_status || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length > shown && <button type="button" className={`mt-3 ${BTN.outlineSm}`} onClick={() => setShown((n) => n + 200)}><span>Xem thêm</span> <span data-no-i18n>({fmt(rows.length - shown)})</span></button>}
      </BlockBody>
    </Drawer>
  );
};

export const FfmDrawer: React.FC<{ title: string; week: string; total: Pick<FfmTotals, 'request' | 'actual'>; rows: FfmLine[]; onCandidates: (r: FfmLine) => void; onFfm?: () => void; onClose: () => void }> = ({ title, week, total, rows, onCandidates, onFfm, onClose }) => (
  <Drawer onClose={onClose} width="sm:max-w-3xl" title={title}
    subtitle={<><span>Tuần</span> <span data-no-i18n>W{week} · {fmt(total.actual)}/{fmt(total.request)} · {pct1(total.request > 0 ? total.actual / total.request : null)}</span></>}
    footer={onFfm && <button type="button" className={BTN.outline} onClick={onFfm}>Mở tab FFM</button>}>
    <p className="mb-2 text-xs text-muted">Bấm một dòng để mở danh sách ứng viên của kho và vị trí đó.</p>
    <div className="overflow-x-auto">
      <table className="tbl w-full text-sm">
        <thead><tr>{['Kho', 'Vị trí', 'TA'].map((h) => <th key={h} className="px-2 py-2 text-left text-xs font-semibold">{h}</th>)}{['Cần', 'Đang có', 'Thiếu', 'FFM'].map((h) => <th key={h} className="px-2 py-2 text-right text-xs font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} {...rowAction(() => onCandidates(r))} className="cursor-pointer border-t border-line hover:bg-ice">
              <td className={TD} data-no-i18n>{r.site}</td><td className={TD} data-no-i18n>{r.position}</td><td className={TD} data-no-i18n>{r.pic || '–'}</td>
              <td className={`${TD} text-right tabular-nums`} data-no-i18n>{fmt(r.t.request)}</td><td className={`${TD} text-right tabular-nums`} data-no-i18n>{fmt(r.t.actual)}</td>
              <td className={`${TD} text-right tabular-nums`} data-no-i18n>{r.t.gap > 0 ? fmt(r.t.gap) : 0}</td>
              <td className={`${TD} text-right font-bold tabular-nums ${ffmText(r.t.ffmRq)}`} data-no-i18n>{pct1(r.t.ffmRq)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </Drawer>
);

export const TasksDrawer: React.FC<{ title: string; tasks: TeamTask[]; onOpen: (id: number) => void; onClose: () => void }> = ({ title, tasks, onOpen, onClose }) => (
  <Drawer onClose={onClose} title={title} subtitle={<><b data-no-i18n>{tasks.length}</b> <span>việc quá hạn</span></>}>
    {tasks.length === 0 ? <p className="py-6 text-center text-sm text-muted">Không có việc quá hạn.</p> : (
      <ul className="divide-y divide-line">
        {tasks.map((k) => (
          <li key={k.id}>
            <button type="button" disabled={!k.candidate_id} onClick={() => onOpen(k.candidate_id)} className="flex w-full items-start justify-between gap-3 rounded-md px-1 py-2.5 text-left text-sm enabled:hover:bg-ice">
              <span className="min-w-0" data-no-i18n><b className="block font-semibold">{k.title}</b><span className="text-xs text-muted">{[k.full_name, k.candidate_code, k.owner_pic].filter(Boolean).join(' · ')}</span></span>
              <b className="shrink-0 tabular-nums text-red-700" data-no-i18n>{ddmm(k.due)}</b>
            </button>
          </li>
        ))}
      </ul>
    )}
  </Drawer>
);

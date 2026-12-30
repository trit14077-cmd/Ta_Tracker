// Tab FFM > Attrition: % Churn theo quý / tháng như tab Churn_QoQ, kèm biểu đồ. Headcount tự lấy từ bảng FFM của năm; năm nào admin đã dán tab "Rpv2(1)" thì dùng số đã dán.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ffmService } from '../services/ffmService.ts';
import { attritionService } from '../services/attritionService.ts';
import { leaverTable, torData, type LeaverCount } from '../../../shared/attrition.ts';
import { AttritionLeavers } from './AttritionLeavers.tsx';
import { AttritionTor } from './AttritionTor.tsx';
import { TorExport, TorReport } from './TorReport.tsx';
import type { TorView } from '../../../shared/torReport.ts';
import { AttritionRaw } from './AttritionRaw.tsx';
import { churnMonths, churnOf, parseChurnTable, type FfmChurnRow } from '../../../shared/ffmChurn.ts';
import { parseFfmTsv } from '../../../shared/ffm.ts';
import { regionEn } from '../../../shared/ffmSummary.ts';
import { FfmSheetTable, type SheetCell, type SheetLead, type SheetRow } from './FfmSheetTable.tsx';
import { Banner, BTN, AREA, LINK_BTN, Loading, CARD, H, SEG, segBtn, subTab } from './ui.tsx';
import { confirmDialog } from './overlay.tsx';
import { TrendingDown } from 'lucide-react';
import { EmptyState } from './EmptyState.tsx';

const DEPTS = ['Ambient FMCG', 'Ambient Retail', 'Coolchain', 'Head Office'];
const REGION_ORDER = ['North', 'South', 'Central'];
const SUB_COLS = ['Actual Begin', 'Actual End', 'OB', 'Churn', '% Churn'] as const;
// Màu theo Dept, giữ nguyên dù lọc; toàn quốc dùng màu chữ.
const LINES = [
  { name: 'Ambient FMCG', color: 'var(--color-steel)' }, { name: 'Ambient Retail', color: 'var(--color-chart-orange)' },
  { name: 'Coolchain', color: 'var(--color-polo)' }, { name: 'Head Office', color: 'var(--color-chart-teal)' }, { name: 'Nation Wide', color: 'var(--color-brand)' },
];
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const dash = (n: number) => (n === 0 ? '-' : n.toLocaleString('en-US'));
const pct = (v: number | null, digits = 0) => (v === null ? '' : `${(v * 100).toFixed(digits)}%`);

interface Period { key: string; label: string; months: number[] }

function periodsOf(rows: FfmChurnRow[], mode: 'quarter' | 'month', year: number): Period[] {
  const have = churnMonths(rows);
  const yy = `'${String(year).slice(2)}`;
  const list: Period[] = mode === 'month'
    ? have.map((m) => ({ key: `m${m}`, label: `${MONTH_EN[m - 1]}${yy}`, months: [m] }))
    : [1, 2, 3, 4].map((q) => ({ key: `q${q}`, label: `Q${q}${yy}`, months: [3 * q - 2, 3 * q - 1, 3 * q] }))
      .filter((p) => p.months.some((m) => have.includes(m)));
  return [...list, { key: 'ytd', label: `YTD${yy}`, months: have }];
}

function Chart({ rows, periods }: { rows: FfmChurnRow[]; periods: Period[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const series = LINES.map((l) => ({
    ...l, values: periods.map((p) => churnOf(l.name === 'Nation Wide' ? rows : rows.filter((r) => r.dept === l.name), p.months).pct),
  }));
  const max = Math.max(0.05, ...series.flatMap((s) => s.values.map((v) => v ?? 0)));
  const top = Math.ceil(max * 20) / 20;
  const W = 800, H = 240, left = 40, right = 12, up = 10, down = 24;
  const x = (i: number) => left + ((W - left - right) * (i + 0.5)) / periods.length;
  const y = (v: number) => up + (H - up - down) * (1 - v / top);
  return (
    <div className={`${CARD} p-3`}>
      <div className="flex flex-wrap gap-3 text-xs text-slate-700">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1">
            <span className="inline-block w-3 h-[3px] rounded-sm" style={{ background: s.color }} />{s.name}
            {hover !== null && <span className="font-semibold">{pct(s.values[hover], 1) || '—'}</span>}
          </span>
        ))}
        {hover !== null && <span className="text-slate-500">{periods[hover].label}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="% Churn" onMouseLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={left} x2={W - right} y1={y(top * f)} y2={y(top * f)} stroke="var(--color-line)" />
            <text x={left - 6} y={y(top * f) + 3} textAnchor="end" fontSize="10" fill="var(--color-muted)">{pct(top * f)}</text>
          </g>
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={up} y2={H - down} stroke="var(--color-muted)" />}
        {series.map((s) => (
          <g key={s.name}>
            <polyline fill="none" stroke={s.color} strokeWidth="2"
              points={s.values.flatMap((v, i) => (v === null ? [] : [`${x(i)},${y(v)}`])).join(' ')} />
            {s.values.map((v, i) => (v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r="4" fill={s.color} stroke="#fff" strokeWidth="2" />))}
          </g>
        ))}
        {periods.map((p, i) => (
          <g key={p.key}>
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--color-muted)">{p.label}</text>
            <rect x={x(i) - (W - left - right) / periods.length / 2} y={0} width={(W - left - right) / periods.length} height={H}
              fill="transparent" onMouseEnter={() => setHover(i)} />
          </g>
        ))}
      </svg>
    </div>
  );
}

function ImportBox({ onDone }: { onDone: (year: number) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async () => {
    const data = parseChurnTable(parseFfmTsv(text));
    if (!data.rows.length) { setMsg('Không tìm thấy các khối theo DC. Hãy copy cả tab Rpv2(1).'); return; }
    if (!(await confirmDialog(`Thay toàn bộ số Attrition năm ${data.year} bằng dữ liệu vừa dán?`))) return;
    setBusy(true);
    setMsg(null);
    try {
      await ffmService.importChurn(data.year, data.rows);
      setText('');
      onDone(data.year);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} p-3 space-y-2`}>
      <label className="text-xs text-slate-700 block">Tab Rpv2(1) trên Google Sheets (bấm Ctrl+A, Ctrl+C rồi dán vào đây)
        <textarea className={`${AREA} mt-1 h-28 font-mono`} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="flex items-center gap-2">
        <button type="button" className={BTN.primary} disabled={busy || !text.trim()} onClick={submit}>{busy ? 'Đang nhập…' : 'Nhập'}</button>
        {msg && <span className="text-xs text-bad">{msg}</span>}
      </div>
    </div>
  );
}

/** Hai tab con: Chart (%TOR, % Churn) và Data raw (danh sách người nghỉ, chỉ ai được cấp quyền). */
export function FfmAttrition({ year, isAdmin, canRaw, onYear }: { year: number; isAdmin: boolean; canRaw: boolean; onYear: (y: number) => void }) {
  const [tab, setTab] = useState<'chart' | 'raw'>('chart');
  return (
    <div className="space-y-3">
      {canRaw && (
        <div className="flex gap-4 border-b border-line">
          {([['chart', 'Chart'], ['raw', 'Data raw']] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={tab === k} className={subTab(tab === k)} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>
      )}
      {tab === 'raw' && canRaw ? <AttritionRaw isAdmin={isAdmin} /> : <AttritionChart year={year} isAdmin={isAdmin} canRaw={canRaw} onYear={onYear} />}
    </div>
  );
}

const AUTO_NOTE = 'Headcount tự lấy từ bảng FFM của năm: số cuối tháng từng kho, tháng chưa chốt thì lấy tuần cuối. OB đếm từ hồ sơ ứng viên.';
const VIEWS: readonly (readonly [TorView | 'all', string])[] = [['quarter', 'TOR theo quý'], ['quarter_avg', 'TOR theo quý (TB tháng)'], ['month', 'TOR theo tháng'], ['all', 'Tổng quan']];

function AttritionChart({ year, isAdmin, canRaw, onYear }: { year: number; isAdmin: boolean; canRaw: boolean; onYear: (y: number) => void }) {
  const [counts, setCounts] = useState<LeaverCount[] | null>(null);
  const [rows, setRows] = useState<FfmChurnRow[] | null>(null);
  const [auto, setAuto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'quarter' | 'month'>('quarter');
  const [view, setView] = useState<TorView | 'all'>('quarter');
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(() => {
    setRows(null);
    setError(null);
    let live = true;
    (async () => {
      const [pasted, c] = await Promise.all([ffmService.loadChurn(year), attritionService.counts(year)]);
      const r = pasted.length ? pasted : await ffmService.loadHeadcount(year, c);
      if (!live) return;
      setCounts(c);
      setAuto(!pasted.length);
      setRows(r);
    })().catch((e: Error) => { if (live) { setError(e.message); setRows([]); } });
    return () => { live = false; };
  }, [year]);
  useEffect(load, [load]);

  const tor = useMemo(() => (rows?.length ? torData(rows, counts, year) : null), [rows, counts, year]);

  const leavers = useMemo(() => leaverTable(counts ?? []), [counts]);

  if (rows === null) return <Loading>Đang tải Attrition…</Loading>;

  const report = !error && tor && tor.months.length > 0 ? tor : null;
  const periods = periodsOf(rows, mode, year);
  const shown = periods.map((p) => ({ key: p.key, band: p.label }));
  const row = (key: string, kind: 'data' | 'region' | 'dept' | 'grand', list: FfmChurnRow[], lead: SheetLead[]): SheetRow => ({
    key, kind, lead,
    periods: periods.map((p): SheetCell[] => {
      const v = churnOf(list, p.months);
      return [{ text: dash(v.begin) }, { text: dash(v.end) }, { text: dash(v.ob) }, { text: dash(v.churn) }, { text: pct(v.pct) }];
    }),
  });
  const depts = DEPTS.filter((d) => rows.some((r) => r.dept === d));
  const regionsOf = (list: FfmChurnRow[]) => [...new Set(list.map((r) => r.region))]
    .sort((a, b) => REGION_ORDER.indexOf(regionEn(a)) - REGION_ORDER.indexOf(regionEn(b)));

  const top: SheetRow[] = [];
  for (const d of depts) {
    const own = rows.filter((r) => r.dept === d);
    for (const g of regionsOf(own)) top.push(row(`${d}-${g}`, 'region', own.filter((r) => r.region === g), [{ text: d }, { text: `Total ${regionEn(g)}` }]));
    top.push(row(d, 'dept', own, [{ text: `Total ${d}`, span: 2 }]), { key: `gap-${d}`, kind: 'gap' });
  }
  top.push(row('all', 'grand', rows, [{ text: 'Total Nation Wide', span: 2 }]));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {isAdmin && (
          <button type="button" className={importOpen ? BTN.outlineOn : BTN.primary} onClick={() => setImportOpen((v) => !v)}>
            {importOpen ? 'Đóng nhập liệu' : 'Dán từ Sheets'}
          </button>
        )}
        {report && (
          <>
            <span className={SEG}>{VIEWS.map(([k, label]) => <button key={k} type="button" aria-pressed={view === k} className={segBtn(view === k)} onClick={() => setView(k)}>{label}</button>)}</span>
            <span className="grow" />
            <TorExport data={report} year={year} canRaw={canRaw} source={auto ? AUTO_NOTE : undefined} />
          </>
        )}
      </div>
      {report && auto && <p className="text-xs text-muted">{AUTO_NOTE}</p>}
      {importOpen && isAdmin && <ImportBox onDone={() => { setImportOpen(false); load(); }} />}
      {error ? (
        <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={load}>Thử lại</button>}><span>Không tải được số Attrition.</span> <span data-no-i18n>{error}</span></Banner>
      ) : !rows.length && leavers.months.length > 0 ? (
        <AttritionLeavers data={leavers} isAdmin={isAdmin} running={new Date().getFullYear() === year ? new Date().getMonth() + 1 : 0} />
      ) : !rows.length ? (
        <div className={CARD}><EmptyState icon={TrendingDown} title={`Chưa có số Attrition năm ${year}.`} hint={isAdmin ? 'Bấm "Dán từ Sheets" để nạp số.' : 'Liên hệ admin để nạp dữ liệu.'} />
          <div className="pb-4 text-center"><button type="button" className={BTN.outline} onClick={() => onYear(year - 1)}>{`Xem năm ${year - 1}`}</button></div></div>
      ) : report && view !== 'all' ? (
        <TorReport key={year} data={report} year={year} view={view} />
      ) : (
        <>
          {tor && tor.months.length > 0 && <AttritionTor data={tor} />}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <h3 className={`${H.card} mr-2`}>{auto ? '% Churn theo bảng FFM' : '% Churn theo Rpv2(1)'}</h3>
            {([['quarter', 'Theo quý'], ['month', 'Theo tháng']] as const).map(([k, label]) => (
              <button key={k} type="button" className={mode === k ? BTN.outlineOn : BTN.outline} onClick={() => setMode(k)}>{label}</button>
            ))}
          </div>
          <Chart rows={rows} periods={periods.filter((p) => p.key !== 'ytd')} />
          <FfmSheetTable title="% CHURN" periods={shown} subCols={SUB_COLS}
            cols={[{ head: 'Dept', width: 120 }, { head: 'Region', width: 130 }]} rows={top} />
          {depts.map((d) => {
            const own = rows.filter((r) => r.dept === d);
            const body: SheetRow[] = [];
            for (const g of regionsOf(own)) {
              const inRegion = own.filter((r) => r.region === g);
              const dcs = [...new Set([...inRegion].sort((a, b) => a.ord - b.ord).map((r) => r.dc))];
              dcs.forEach((dc, i) => body.push(row(`${g}-${dc}`, 'data', inRegion.filter((r) => r.dc === dc), [{ text: i === 0 ? regionEn(g) : '' }, { text: dc }])));
              body.push(row(`t-${g}`, 'region', inRegion, [{ text: `Total ${regionEn(g)}`, span: 2 }]));
            }
            body.push(row('total', 'dept', own, [{ text: `Total ${d}`, span: 2 }]));
            return (
              <FfmSheetTable key={d} title={d.toUpperCase()} periods={shown} subCols={SUB_COLS}
                cols={[{ head: 'Region', width: 90 }, { head: d === 'Head Office' ? 'Unit' : 'DC', width: 160 }]} rows={body} />
            );
          })}
        </>
      )}
    </div>
  );
}

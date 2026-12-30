// Tab Attrition > Chart: báo cáo TOR theo bố cục file TOR_TSC (quý, quý trung bình tháng, tháng) và nút xuất Excel.
import React, { useMemo, useState } from 'react';
import type { TorData } from '../../../shared/attrition.ts';
import { TOR_ALL, TOR_COLS, TOR_HIGH, torBlocks, torColumns, torOf, torViewMode, type TorView } from '../../../shared/torReport.ts';
import { attritionService } from '../services/attritionService.ts';
import { ALL, DEPTS, TorChart } from './AttritionTor.tsx';
import { FfmSheetTable, type SheetCell, type SheetRow } from './FfmSheetTable.tsx';
import { Banner, BTN, CARD, H, TH, TH_R } from './ui.tsx';

const num = (v: number) => (v ? Math.round(v).toLocaleString('en-US') : '-');
const pct = (v: number | null, digits: number) => (v === null ? '' : `${(v * 100).toFixed(digits)}%`);
const NOTE: Record<TorView, string> = {
  quarter: '%TOR quý / YTD = tổng người nghỉ cả kỳ ÷ trung bình (nhân sự đầu kỳ, cuối kỳ).',
  quarter_avg: '%TOR quý / YTD = trung bình cộng %TOR các tháng.',
  month: '%TOR tháng = Số người nghỉ ÷ trung bình (nhân sự đầu kỳ, cuối kỳ).',
};

export function TorExport({ data, year, canRaw, source }: { data: TorData; year: number; canRaw: boolean; source?: string }) {
  const [names, setNames] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try { await attritionService.exportTor(data, year, canRaw && names, source); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      {canRaw && (
        <label className="flex items-center gap-1.5 text-xs text-ink-soft"><input type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} /><span>Kèm danh sách người nghỉ</span></label>
      )}
      <button type="button" className={BTN.primary} disabled={busy} onClick={run}>{busy ? 'Đang xuất…' : 'Xuất Excel'}</button>
      {error && <Banner tone="error" className="w-full" onClose={() => setError(null)}><span>Không xuất được file Excel.</span> <span data-no-i18n>{error}</span></Banner>}
    </>
  );
}

export function TorReport({ data, year, view }: { data: TorData; year: number; view: TorView }) {
  const [off, setOff] = useState<string[]>([]);
  const { months, sites, hasRaw } = data;
  const mode = torViewMode(view);
  const cols = useMemo(() => torColumns(months, year, view), [months, year, view]);
  const byMonth = useMemo(() => torColumns(months, year, 'month').slice(0, -1), [months, year]);
  const blocks = useMemo(() => torBlocks(data, year), [data, year]);

  const groups = [...DEPTS.filter((d) => sites.some((s) => s.dept === d.name)).map((d) => ({ ...d, label: d.name, sites: sites.filter((s) => s.dept === d.name) })), { ...ALL, label: TOR_ALL, sites }];
  const shown = groups.filter((g) => !off.includes(g.name));
  const star = (idx: number[]) => (idx.includes(data.cur) ? '*' : '');
  const plot = (list: typeof cols, bars: boolean) => (
    <TorChart bars={bars} selected={-1} labels={list.map((c) => `${c.label}${star(c.idx)}`)}
      series={shown.map((g) => ({ name: g.name, color: g.color, p: list.map((c) => torOf(g.sites, months.length, c.idx, mode)) }))} />
  );

  const small = (head: string, list: { label: string; idx: number[] }[]) => (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr><th className={TH} rowSpan={2}>{head}</th>{groups.map((g) => <th key={g.name} className={`${TH} text-center`} colSpan={3} data-no-i18n>{g.label}</th>)}</tr>
          <tr>{groups.flatMap((g) => ['%TOR', 'Vol', 'Invol'].map((t) => <th key={`${g.name}-${t}`} className={TH_R} data-no-i18n>{t}</th>))}</tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.label}>
              <td className="border-b border-line px-2 py-1 text-xs font-semibold whitespace-nowrap" data-no-i18n>{c.label}{star(c.idx)}</td>
              {groups.flatMap((g) => {
                const v = torOf(g.sites, months.length, c.idx, mode);
                return [v.tor, hasRaw ? v.torVol : null, hasRaw ? v.torInv : null].map((x, i) => (
                  <td key={`${g.name}-${i}`} className={`border-b border-line px-2 py-1 text-right text-xs tabular-nums whitespace-nowrap ${x !== null && x > TOR_HIGH ? 'bg-bad-soft font-semibold text-bad' : ''}`}>{pct(x, 1) || '–'}</td>
                ));
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const rate = (v: number | null): SheetCell => ({ text: pct(v, 0), ...(v !== null && v > TOR_HIGH ? { tone: 'bad' as const } : {}) });
  const tableRows = (list: (typeof blocks)[number]['rows']): SheetRow[] => list.map((r): SheetRow => (r.kind === 'gap' ? r : {
    key: r.key, kind: r.kind,
    lead: r.lead[1] === '' ? [{ text: r.lead[0], span: 2 }] : r.lead.map((text) => ({ text })),
    periods: cols.map((c): SheetCell[] => {
      const v = torOf(r.sites, months.length, c.idx, mode);
      const split = (cell: SheetCell): SheetCell => (hasRaw ? cell : { text: '' });
      return [{ text: num(v.begin) }, { text: num(v.end) }, { text: num(v.ob) }, { text: num(v.leavers) }, rate(v.tor),
        split({ text: num(v.voluntary) }), split({ text: num(v.involuntary) }), split(rate(v.torVol)), split(rate(v.torInv))];
    }),
  }));

  const ytd = cols[cols.length - 1];
  const quarters = cols.slice(0, -1);
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted"><span>{NOTE[view]}</span>{!hasRaw && <> <span>Chưa có Data raw của năm này nên chưa tách VOL / InVOL.</span></>}</p>
      <div className="flex flex-wrap items-center gap-2">
        {groups.map((g) => (
          <label key={g.name} className="flex items-center gap-1.5 text-xs text-ink-soft">
            <input type="checkbox" checked={!off.includes(g.name)} onChange={() => setOff((o) => (o.includes(g.name) ? o.filter((n) => n !== g.name) : [...o, g.name]))} />
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: g.color }} /><span data-no-i18n>{g.label}</span>
          </label>
        ))}
      </div>
      <div className={`grid gap-3 ${view === 'month' ? '' : 'xl:grid-cols-2'}`}>
        <div className={`${CARD} space-y-2 p-3`}><h3 className={H.card}>%TOR theo tháng</h3>{plot(byMonth, false)}</div>
        {view !== 'month' && <div className={`${CARD} space-y-2 p-3`}><h3 className={H.card}>%TOR theo quý</h3>{plot(quarters, true)}</div>}
      </div>
      {data.cur >= 0 && <p className="text-xs text-muted">* Có tháng đang chạy, chưa đủ số liệu</p>}
      <div className={`${CARD} space-y-3 p-3`}>
        <h3 className={H.card}>Bảng %TOR: Tổng, Vol, Invol</h3>
        {small('Tháng', [...byMonth, ytd])}
        {view !== 'month' && small('Quý', cols)}
      </div>
      {blocks.map((b) => (
        <FfmSheetTable key={b.key} title={b.title} subCols={TOR_COLS} periods={cols.map((c) => ({ key: c.key, band: `${c.label}${c.key === 'YTD' ? '' : star(c.idx)}` }))}
          cols={[{ head: b.heads[0], width: b.key === 'all' ? 130 : 90 }, { head: b.heads[1], width: b.key === 'all' ? 120 : 170 }]} rows={tableRows(b.rows)} />
      ))}
    </div>
  );
}

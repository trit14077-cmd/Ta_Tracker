// Báo cáo HR (chỉ admin) – port tab "Báo cáo HR" của Dashboard Apps Script. Gộp số đã có trên app:
// %TOR và số nghỉ cùng nguồn với FFM › Attrition (Rpv2(1) hoặc bảng FFM, Data raw 0130), chi phí (hr_costs),
// FFM theo tuần, phễu tuyển và giữ chân (report RPC), yêu cầu tuyển HO/BO & Rank 5+ (hiring_requests), ghi chú theo tuần.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Upload } from 'lucide-react';
import { BTN, SEG, TH, TH_R, segBtn, subTab } from './ui.tsx';
import { hrReportService } from '../services/hrReportService.ts';
import { ffmService } from '../services/ffmService.ts';
import { reportService } from '../services/reportService.ts';
import { attritionService } from '../services/attritionService.ts';
import { confirmDialog } from './overlay.tsx';
import { hiringRequestService } from '../services/hiringRequestService.ts';
import {
  TOR_MODE_LABELS, churnWithRaw, costOf, countLeavers, noteKey, parseAttrition, parseCost, rankMap, reportPeriod, sitesOfDept, splitOf,
  torMonths, torMtd, torPeriod, unmappedSites, weekLimit, type HrAttritionCount, type HrCost, type HrNote, type TorMode,
} from '../../../shared/hrReport.ts';
import type { FfmChurnRow } from '../../../shared/ffmChurn.ts';
import {
  MOVED_WEEK, isMovedWeek, parseFfmTsv, summaryPositions, totalsByDept, totalsForWeek, weeklyDcAsPositions, weeksWithActuals, withoutMovedWeek, type FfmPosition,
} from '../../../shared/ffm.ts';
import { liveFfm } from '../../../shared/ffmAuto.ts';
import { TOR_DEPTS as UNITS } from '../../../shared/torReport.ts';
import { applyTransfersToSummary } from '../../../shared/ffmTransfer.ts';
import { monthBounds, rates, retention, type PeriodTotals, type Totals } from '../../../shared/dashboardCalc.ts';
import { buildViews, HR_STATUS_LABELS, summarize, type HrView } from '../../../shared/hiringRequests.ts';

const MON = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? '–' : `${(v * 100).toFixed(d)}%`);
const int = (v: number | null | undefined) => (v === null || v === undefined ? '–' : Math.round(v).toLocaleString('vi-VN'));
const money = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${Math.round(v).toLocaleString('vi-VN')} đ`);
const CARD = 'bg-white border border-line rounded-xl shadow-sm p-3';
const H2 = 'text-sm font-semibold text-brand mb-2';
const pad = (m: number) => String(m).padStart(2, '0');

interface Data {
  today: string;
  churn: FfmChurnRow[];
  att: HrAttritionCount[]; raw: boolean;
  costs: HrCost[];
  positions: FfmPosition[];
  weekPositions: FfmPosition[];
  traffic: PeriodTotals[];
  ytd: Totals;
  hr: HrView[];
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className={CARD}>
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="text-xl font-bold text-brand tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}
    </div>
  );
}

function PasteBox({ title, hint, onSubmit }: { title: string; hint: string; onSubmit: (rows: string[][]) => Promise<string> }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const go = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const m = await onSubmit(parseFfmTsv(text));
      setText('');
      setMsg({ ok: true, text: m });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`${CARD} space-y-2`}>
      <label className="text-xs text-slate-700 block"><b>{title}</b> – {hint}
        <textarea className="mt-1 w-full h-24 border border-slate-300 rounded p-2 text-xs font-mono bg-white text-black" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="flex items-center gap-2">
        <button type="button" className={BTN.primarySm} disabled={busy || !text.trim()} onClick={go}>{busy ? 'Đang nhập…' : 'Nhập'}</button>
        {msg && <span className={`text-xs ${msg.ok ? 'text-emerald-700' : 'text-bad'}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

function NotesCard({ year, week }: { year: number; week: number }) {
  const [notes, setNotes] = useState<Record<string, HrNote>>({});
  const [unit, setUnit] = useState<string>(UNITS[0]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    hrReportService.loadNotes(year, week).then((l) => setNotes(Object.fromEntries(l.map((n) => [n.key, n])))).catch((e: Error) => setMsg(e.message));
  }, [year, week]);
  const key = noteKey(year, week, unit);
  const n = notes[key] ?? { key, root_cause: '', action_plan: '', support: '' };
  const set = (f: keyof Omit<HrNote, 'key'>, v: string) => setNotes((s) => ({ ...s, [key]: { ...n, [f]: v } }));
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try { await hrReportService.saveNote(n); setMsg('Đã lưu.'); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  const FIELDS: [keyof Omit<HrNote, 'key'>, string][] = [['root_cause', 'Root cause'], ['action_plan', 'Action plan'], ['support', 'Support needed']];
  return (
    <div className={CARD}>
      <div className={H2}>Highlights, kế hoạch hành động & hỗ trợ cần thiết · W{week}</div>
      <div className={`${SEG} mb-2`}>
        {UNITS.map((u) => <button key={u} type="button" className={segBtn(u === unit)} onClick={() => setUnit(u)}>{u}</button>)}
      </div>
      <div className="grid md:grid-cols-3 gap-2">
        {FIELDS.map(([f, label]) => (
          <label key={f} className="text-xs text-slate-700">{label}
            <textarea maxLength={4000} className="mt-1 w-full h-24 border border-slate-300 rounded p-2 text-xs bg-white text-black" value={n[f]} onChange={(e) => set(f, e.target.value)} />
          </label>
        ))}
      </div>
      <div className="flex items-center gap-2 mt-2">
        <button type="button" className={BTN.primarySm} disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu ghi chú'}</button>
        {msg && <span className="text-xs text-slate-600">{msg}</span>}
      </div>
    </div>
  );
}

export function HrReportView() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<TorMode>('cum');
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const meta = await reportService.getMeta();
      const today = meta.today;
      const { year, months, cur } = reportPeriod(today);
      const shownMonths = cur ? [...months, cur] : months;
      const ps = shownMonths.map((m) => { const [f, t] = monthBounds(`${year}-${pad(m)}`); return { key: `${year}-${pad(m)}`, label: MON[m - 1], from: f, to: t }; });
      const lastM = months[months.length - 1] ?? 1;
      const [pasted, counts, leavers, attPasted, costs, ffm, traffic, ytd, hrRows, hrStats] = await Promise.all([
        ffmService.loadChurn(year), attritionService.counts(year), hrReportService.loadLeavers(year), hrReportService.loadAttrition(year), hrReportService.loadCosts(year), ffmService.load(year),
        reportService.getPeriodSeries(ps, {}, today),
        reportService.getTotals(`${year}-01-01`, monthBounds(`${year}-${pad(lastM)}`)[1], {}, today),
        hiringRequestService.list(), hiringRequestService.stats(),
      ]);
      // Headcount và số nghỉ: cùng cách chọn nguồn với FFM › Attrition.
      const churn = churnWithRaw(pasted.length ? pasted : await ffmService.loadHeadcount(year, counts), counts, year, today);
      const raw = Boolean(counts?.length);
      const att = raw ? countLeavers(leavers, year, rankMap(ffm.positions)) : attPasted;
      // Số tuần: như màn FFM Week (tuần 53/2026 nằm ở bảng 2027).
      const live = liveFfm(ffm);
      const positions = year === MOVED_WEEK.year ? withoutMovedWeek(live) : live;
      const extra = applyTransfersToSummary(weeklyDcAsPositions(ffm.weeklyDc.filter((r) => !isMovedWeek(year, Number(r.week)))), ffm.transfers);
      setData({
        today, churn, att, raw, costs, positions: ffm.positions, weekPositions: summaryPositions(positions, extra),
        traffic, ytd, hr: buildViews(hrRows, hrStats, today),
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const view = useMemo(() => {
    if (!data) return null;
    const { year, months, cur } = reportPeriod(data.today);
    const have = new Set(data.churn.filter((r) => r.actual_end > 0).map((r) => r.month));
    const ms = months.filter((m) => have.has(m));
    const byUnit = (u: string) => data.churn.filter((r) => r.dept === u);
    const prevEnd = (rows: FfmChurnRow[]) => (cur ? rows.filter((r) => r.month === cur - 1).reduce((s, r) => s + r.actual_end, 0) : 0);
    const mtdOf = (rows: FfmChurnRow[], sites?: Set<string>) => (cur ? torMtd(splitOf(data.att, [cur], sites).total, prevEnd(rows)) : null);
    // Data raw: kho không khớp thì không tính, như Chart của Attrition.
    const all = data.raw ? sitesOfDept(data.churn) : undefined;
    const torRows = [...UNITS.map((u) => ({ name: u, rows: byUnit(u), sites: sitesOfDept(data.churn, u) })), { name: 'Toàn quốc', rows: data.churn, sites: all }]
      .map((x) => ({ name: x.name, months: torMonths(x.rows, ms), ytd: torPeriod(x.rows, ms, mode), mtd: mtdOf(x.rows, x.sites), split: splitOf(data.att, ms, x.sites) }));
    const split = splitOf(data.att, ms, all);
    const yearChurn = torMonths(data.churn, ms).reduce((s, m) => s + m.churn, 0);
    const cost = costOf(data.costs, months);
    const rt = retention(data.ytd);
    // FFM theo tuần: 4 tuần có số gần nhất, không vượt tuần hiện tại
    const nowW = weekLimit(data.today, year);
    const weeks = weeksWithActuals(data.weekPositions).filter((w) => Number(w) <= nowW).slice(-4);
    const lastW = weeks[weeks.length - 1];
    const ffmByWeek = weeks.map((w) => ({ w, total: totalsForWeek(data.weekPositions, w), dept: totalsByDept(data.weekPositions, w) }));
    const low: { dept: string; site: string; rq: number; act: number; pct: number }[] = [];
    if (lastW) {
      const sites = new Map<string, FfmPosition[]>();
      for (const p of data.weekPositions) { const k = `${p.dept}|${p.site}`; sites.set(k, [...(sites.get(k) ?? []), p]); }
      for (const [k, list] of sites) {
        const t = totalsForWeek(list, lastW);
        if (t.ffmRq !== null && t.ffmRq < 0.95) { const [dept, site] = k.split('|'); low.push({ dept, site, rq: t.request, act: t.actual, pct: t.ffmRq }); }
      }
      low.sort((a, b) => a.pct - b.pct);
    }
    // HO/BO & Rank 5+: yêu cầu còn mở
    const key = data.hr.filter((v) => /^head office/i.test(v.site) || /^head office/i.test(v.dept) || /^[1-5]/.test(v.rank.trim()));
    const open = key.filter((v) => v.state === 'open' && v.status !== 'filled')
      .map((v) => ({ ...v, days: Math.max(0, Math.round((Date.parse(data.today) - Date.parse(v.request_date)) / 86400000)) }))
      .sort((a, b) => b.days - a.days);
    return {
      year, months, cur, ms, torRows, split, yearChurn, cost, rt, weeks, lastW: lastW ? Number(lastW) : nowW, ffmByWeek, low, open,
      hrSum: summarize(key), nationTor: torRows[torRows.length - 1], unmapped: unmappedSites(data.att, data.churn),
    };
  }, [data, mode]);

  if (error) return <div className={`${CARD} text-sm text-bad`}>{error}</div>;
  if (!data || !view) return <div className="text-xs text-slate-500">Đang tải Báo cáo HR…</div>;
  const v = view;
  const ytdLabel = v.ms.length ? `T1–T${v.ms[v.ms.length - 1]}/${v.year}` : `${v.year}`;

  const importAtt = async (rows: string[][]) => {
    const r = parseAttrition(rows, rankMap(data.positions));
    if (!r.counts.length) throw new Error('Không đọc được dòng nào. Cần dòng tiêu đề có "Chức danh" và cột "Month" hoặc "Ngày nghỉ việc".');
    const s = r.skipped;
    if (!await confirmDialog(`Năm ${r.year}: ${r.total} người nghỉ (bỏ qua ${s.intern} thực tập, ${s.noTitle} thiếu chức danh, ${s.noMonth} thiếu tháng, ${s.otherYear} khác năm).\nChỉ lưu số đếm theo kho × tháng, không lưu tên. Thay số cũ của năm ${r.year}?`)) return 'Đã hủy.';
    await hrReportService.importAttrition(r.year, r.counts);
    await load();
    return `Đã nhập ${r.total} người nghỉ năm ${r.year}.`;
  };
  const importCost = async (rows: string[][]) => {
    const r = parseCost(rows);
    if (r.error || !r.rows.length) throw new Error(r.error || 'Không đọc được chi phí.');
    if (!await confirmDialog(`Thay chi phí năm ${r.year} (${r.rows.length} tháng) bằng dữ liệu vừa dán?`)) return 'Đã hủy.';
    await hrReportService.importCosts(r.year, r.rows);
    await load();
    return `Đã nhập chi phí ${r.rows.length} tháng năm ${r.year}.`;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="text-base font-bold text-brand">Báo cáo tuyển dụng HR {v.year}</div>
        <span className="text-xs text-slate-500">Lũy kế {ytdLabel}{v.cur ? ` · T${v.cur} đang chạy tới ${data.today.split('-').reverse().join('/')}` : ''}</span>
        <div className="ml-auto flex items-center gap-2">
          <div className={SEG}>
            {(Object.keys(TOR_MODE_LABELS) as TorMode[]).map((m) => (
              <button key={m} type="button" className={segBtn(m === mode)} onClick={() => setMode(m)} title="Cách tính %TOR cả kỳ">{TOR_MODE_LABELS[m]}</button>
            ))}
          </div>
          <button type="button" className={importOpen ? BTN.outlineOn : BTN.outlineSm} onClick={() => setImportOpen((o) => !o)}><Upload size={14} />Nhập dữ liệu</button>
          <button type="button" className={BTN.outlineSm} onClick={() => { setData(null); void load(); }}><RefreshCw size={14} />Tải lại</button>
        </div>
      </div>

      {importOpen && (
        <div className="grid md:grid-cols-2 gap-2">
          {!data.raw && <PasteBox title="Tab Attrition" hint="Ctrl+A, Ctrl+C trên tab rồi dán. App chỉ lưu số đếm, không lưu tên." onSubmit={importAtt} />}
          <PasteBox title="Tab Cost" hint="Ctrl+A, Ctrl+C trên tab rồi dán (cột Month, OB, Channel Cost, Proposed Cost)." onSubmit={importCost} />
        </div>
      )}
      {!data.churn.length && <div className={`${CARD} text-xs text-warn`}>Chưa có số nhân sự của năm này ở FFM › Attrition nên chưa tính được %TOR.</div>}
      {v.unmapped.length > 0 && (
        <div className={`${CARD} text-xs text-warn`}>
          {data.raw ? 'Tên kho ở Data raw không khớp kho nào trong bảng nhân sự nên không được tính:' : 'Tên kho ở tab Attrition không khớp kho nào trong bảng nhân sự, nên không được tính vào số tách theo khối (vẫn có trong số toàn quốc):'}{' '}
          {v.unmapped.slice(0, 8).map(([s, n]) => `${s} (${n})`).join(', ')}{v.unmapped.length > 8 ? '…' : ''}
        </div>
      )}

      {/* 1. Lũy kế năm */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
        <Kpi label={`%TOR ${ytdLabel} (${TOR_MODE_LABELS[mode].toLowerCase()})`} value={pct(v.nationTor.ytd)} sub={v.cur ? `MTD T${v.cur}: ${pct(v.nationTor.mtd)}` : undefined} />
        <Kpi label="Số người nghỉ" value={int(v.yearChurn)} sub={data.att.length ? `Tự nguyện ${int(v.split.vol)} · Công ty cho nghỉ ${int(v.split.invol)}` : 'Chưa dán tab Attrition để tách loại'} />
        <Kpi label="Theo khối" value={data.att.length ? `${int(v.split.blue)} / ${int(v.split.white)}` : '–'} sub="Lao động trực tiếp / Văn phòng" />
        <Kpi label="Nhân sự mới (OB)" value={int(data.ytd.ob)} sub={`CR ${pct(rates(data.ytd).cr)} trên ${int(data.ytd.leads)} lead`} />
        <Kpi label="Giữ chân" value={`${pct(v.rt.r30, 0)} / ${pct(v.rt.r60, 0)}`} sub="Còn làm sau 30 / 60 ngày" />
        <Kpi label="Chi phí tuyển" value={data.costs.length ? money(v.cost.cost) : '–'} sub={data.costs.length ? `Cost/OB ${money(v.cost.cph)} · Ngân sách ${money(v.cost.budget || null)}` : 'Chưa dán tab Cost'} />
      </div>

      {/* 2. %TOR theo tháng */}
      <div className={`${CARD} overflow-x-auto`}>
        <div className={H2}>%TOR theo tháng</div>
        <table className="w-full text-xs">
          <thead><tr className="border-b border-line">
            <th className={TH}>Khối</th>
            {v.ms.map((m) => <th key={m} className={TH_R}>{MON[m - 1]}</th>)}
            <th className={TH_R}>Lũy kế</th>
            {v.cur && <th className={TH_R}>MTD T{v.cur}</th>}
            {data.att.length > 0 && <><th className={TH_R}>Tự nguyện</th><th className={TH_R}>Cty cho nghỉ</th></>}
          </tr></thead>
          <tbody>
            {v.torRows.map((r) => (
              <tr key={r.name} className={`border-b border-slate-100 ${r.name === 'Toàn quốc' ? 'font-semibold bg-slate-50' : ''}`}>
                <td className="px-1.5 py-1.5 whitespace-nowrap">{r.name}</td>
                {r.months.map((m) => <td key={m.month} className="px-1.5 py-1.5 text-right tabular-nums" title={`Nghỉ ${m.churn} · đầu kỳ ${m.begin} · cuối kỳ ${m.end}`}>{pct(m.pct)}</td>)}
                <td className="px-1.5 py-1.5 text-right tabular-nums font-semibold">{pct(r.ytd)}</td>
                {v.cur && <td className="px-1.5 py-1.5 text-right tabular-nums">{pct(r.mtd)}</td>}
                {data.att.length > 0 && <><td className="px-1.5 py-1.5 text-right tabular-nums">{int(r.split.vol)}</td><td className="px-1.5 py-1.5 text-right tabular-nums">{int(r.split.invol)}</td></>}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="text-[11px] text-slate-500 mt-1">%TOR tháng = số nghỉ ÷ trung bình (đầu kỳ, cuối kỳ). Lũy kế "cộng dồn" = số nghỉ cả kỳ ÷ trung bình (đầu tháng đầu, cuối tháng cuối); "trung bình tháng" = trung bình %TOR các tháng. MTD = số nghỉ từ đầu tháng (tab Attrition) ÷ nhân sự cuối tháng trước.</div>
      </div>

      {/* 3. Đáp ứng tuyển dụng theo tuần */}
      <div className="grid lg:grid-cols-3 gap-3">
        <div className={`${CARD} lg:col-span-2 overflow-x-auto`}>
          <div className={H2}>Đáp ứng tuyển dụng theo tuần (%FFM theo Request)</div>
          {!v.weeks.length ? <div className="text-xs text-slate-500">Chưa có số FFM theo tuần.</div> : (
            <table className="w-full text-xs">
              <thead><tr className="border-b border-line"><th className={TH}>Khối</th>{v.ffmByWeek.map((w) => <th key={w.w} className={TH_R}>W{w.w}</th>)}<th className={TH_R}>Gap W{v.lastW}</th></tr></thead>
              <tbody>
                {[...UNITS, 'Toàn quốc'].map((u) => {
                  const cell = (w: (typeof v.ffmByWeek)[number]) => (u === 'Toàn quốc' ? w.total : w.dept.get(u));
                  const last = v.ffmByWeek[v.ffmByWeek.length - 1];
                  return (
                    <tr key={u} className={`border-b border-slate-100 ${u === 'Toàn quốc' ? 'font-semibold bg-slate-50' : ''}`}>
                      <td className="px-1.5 py-1.5 whitespace-nowrap">{u}</td>
                      {v.ffmByWeek.map((w) => { const t = cell(w); return <td key={w.w} className={`px-1.5 py-1.5 text-right tabular-nums ${t?.ffmRq != null && t.ffmRq < 0.95 ? 'text-bad' : ''}`}>{pct(t?.ffmRq, 0)}</td>; })}
                      <td className="px-1.5 py-1.5 text-right tabular-nums">{int(cell(last)?.gap)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className={`${CARD} overflow-y-auto max-h-80`}>
          <div className={H2}>Kho dưới 95% · W{v.lastW}</div>
          {!v.low.length ? <div className="text-xs text-slate-500">Không có kho nào dưới 95%.</div> : (
            <table className="w-full text-xs">
              <thead><tr className="border-b border-line"><th className={TH}>Kho</th><th className={TH_R}>Req</th><th className={TH_R}>Actual</th><th className={TH_R}>%</th></tr></thead>
              <tbody>{v.low.map((x) => (
                <tr key={`${x.dept}|${x.site}`} className="border-b border-slate-100">
                  <td className="px-1.5 py-1"><div>{x.site || '–'}</div><div className="text-[10px] text-slate-500">{x.dept}</div></td>
                  <td className="px-1.5 py-1 text-right tabular-nums">{int(x.rq)}</td><td className="px-1.5 py-1 text-right tabular-nums">{int(x.act)}</td>
                  <td className="px-1.5 py-1 text-right tabular-nums text-bad">{pct(x.pct, 0)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>

      {/* 4. Lưu lượng tuyển dụng */}
      <div className={`${CARD} overflow-x-auto`}>
        <div className={H2}>Lưu lượng tuyển dụng theo tháng</div>
        <table className="w-full text-xs">
          <thead><tr className="border-b border-line"><th className={TH}>Bước</th>{data.traffic.map((p) => <th key={p.p.key} className={TH_R}>{p.p.label}</th>)}</tr></thead>
          <tbody>
            {([['Lead', 'leads'], ['R1 Passed', 'r1'], ['LU (lên R2)', 'lu'], ['SU (có kết quả R2)', 'su'], ['R2 Passed', 'r2'], ['OB', 'ob']] as [string, keyof Totals][]).map(([label, k]) => (
              <tr key={k} className="border-b border-slate-100">
                <td className="px-1.5 py-1.5 whitespace-nowrap">{label}</td>
                {data.traffic.map((p) => <td key={p.p.key} className="px-1.5 py-1.5 text-right tabular-nums">{int(p.t[k])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 5. HO/BO & Rank 5+ */}
      <div className={`${CARD} overflow-x-auto`}>
        <div className={H2}>Tuyển dụng HO/BO & Rank 5 trở lên</div>
        <div className="flex flex-wrap gap-4 text-xs text-slate-700 mb-2">
          <span>Đang mở: <b>{v.hrSum.open}</b> yêu cầu · thiếu <b>{v.hrSum.gap}</b> người</span>
          <span>Đúng hạn: <b>{pct(v.hrSum.on_time_rate, 0)}</b> ({v.hrSum.on_time_base} yêu cầu)</span>
          <span>Số ngày lấp đầy TB: <b>{v.hrSum.ttf_avg ?? '–'}</b></span>
          <span>Nhận offer: <b>{pct(v.hrSum.accept_rate, 0)}</b></span>
        </div>
        {!v.open.length ? <div className="text-xs text-slate-500">Không có yêu cầu HO/BO hay Rank 5+ đang mở (xem tab Yêu cầu tuyển).</div> : (
          <table className="w-full text-xs">
            <thead><tr className="border-b border-line">
              <th className={TH}>Phòng ban</th><th className={TH}>Đơn vị</th><th className={TH}>Vị trí</th><th className={TH}>Rank</th>
              <th className={TH_R}>Cần</th><th className={TH_R}>Thiếu</th><th className={TH}>Trạng thái</th><th className={TH}>Hạn</th><th className={TH_R}>Đã mở (ngày)</th>
            </tr></thead>
            <tbody>{v.open.map((x) => (
              <tr key={x.id} className="border-b border-slate-100">
                <td className="px-1.5 py-1">{x.dept}</td><td className="px-1.5 py-1">{x.site}</td><td className="px-1.5 py-1">{x.position}</td><td className="px-1.5 py-1">{x.rank}</td>
                <td className="px-1.5 py-1 text-right tabular-nums">{x.hc}</td><td className="px-1.5 py-1 text-right tabular-nums">{x.gap}</td>
                <td className="px-1.5 py-1">{HR_STATUS_LABELS[x.status]}</td>
                <td className={`px-1.5 py-1 ${x.on_time === false ? 'text-bad' : ''}`}>{x.need_by ? x.need_by.split('-').reverse().join('/') : '–'}</td>
                <td className="px-1.5 py-1 text-right tabular-nums">{x.days}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      {/* 6. Ghi chú */}
      <NotesCard year={v.year} week={v.lastW} />
    </div>
  );
}

/** Tab Báo cáo: admin có thêm mục con "Báo cáo HR"; người khác chỉ thấy báo cáo TA như cũ. */
export function ReportsTabs({ isAdmin, children }: { isAdmin: boolean; children: React.ReactNode }) {
  const [tab, setTab] = useState<'ta' | 'hr'>('ta');
  if (!isAdmin) return <>{children}</>;
  return (
    <div className="space-y-3">
      <div className="flex gap-1 border-b border-line">
        <button type="button" className={subTab(tab === 'ta')} onClick={() => setTab('ta')}>Báo cáo TA</button>
        <button type="button" className={subTab(tab === 'hr')} onClick={() => setTab('hr')}>Báo cáo HR</button>
      </div>
      {tab === 'ta' ? children : <HrReportView />}
    </div>
  );
}

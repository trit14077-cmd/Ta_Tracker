// Chuyển từ OLD/src/components/OverviewDashboard.tsx (M5-3). Giữ nguyên giao diện; chỉ đổi nguồn số liệu:
// thay vì tải mọi dòng (getReportRows) rồi tính bằng dashboardCalc, gọi RPC tổng hợp ở server (reportService,
// cùng quy tắc – supabase/tests/report_parity_test.sql). Bộ lọc gửi lên server; thứ tự khi bằng nhau theo tên.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Num, RecordsDrawer } from './ControlParts.tsx';
import { drillService, type DrillFilters } from '../services/drillService.ts';
import type { DrillMetric } from '../../../shared/controlCenter.ts';
import { DEFAULT_REPORT, parseReportQuery, reportQuery, type ReportRoute } from '../../../shared/routeFilters.ts';
import { useRouteState } from '../lib/useRouteState.ts';
import { BarChart3, LayoutGrid, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { reportPrefsService } from '../services/reportPrefsService.ts';
import { DEFAULT_REPORT_PREFS, REPORT_CARDS, REPORT_SECTIONS, isShown, toggleReportItem, type ReportPrefs } from '../../../shared/reportPrefs.ts';
import { LINK_BTN, BTN, SEG, chipBtn, segBtn, Loading, CARD, H, Banner } from './ui.tsx';
import { EmptyState } from './EmptyState.tsx';
import { TaCharts } from './TaCharts.tsx';
import { LossReasonsChart } from './LossReasonsChart.tsx';
import type { UserProfile } from '../services/authService.ts';
import { reportService, type OptionKey, type ReportFilters, type ReportMeta, type ReportReasons } from '../services/reportService.ts';
import { donutsFromReasons } from '../services/reportAdapters.ts';
import {
  DonutData,
  MIN_SAMPLE,
  Preset,
  PRESET_LABELS,
  THRESH,
  Totals,
  TrendPoint,
  DEN_OF,
  monthBounds,
  monthKeys,
  monthLabel,
  presetRange,
  prevRange,
  rates,
  daysBetween,
} from '../../../shared/dashboardCalc.ts';

/**
 * "Báo cáo": the first page of the Recruitment Dashboard, per TA only.
 * Filter bar -> 8 flat KPI cards (Leads ... ATT) -> 5 donuts with reasons -> monthly performance by TA -> monthly trend.
 * A TA only receives their own people from the server; Admin receives everyone and can filter by TA.
 */

const PASS_COLOR = 'var(--color-steel)';
const NON_COLOR = 'var(--color-line-strong)';

const nf = new Intl.NumberFormat('vi-VN');
const fmtN = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? '–' : nf.format(Math.round(v)));
const fmtP = (v: number | null) => (v === null || Number.isNaN(v) ? '–' : `${(v * 100).toFixed(1).replace('.', ',')}%`);
const dmy = (iso: string) => iso.split('-').reverse().join('/');
const fmtP0 = (v: number | null) => (v === null || Number.isNaN(v) ? '–' : `${Math.round(v * 100)}%`);

/** Change against the previous period: counts as a percentage, rates in points. */
function Delta({ cur, prev, kind }: { cur: number | null; prev: number | null; kind: 'n' | 'p' }) {
  if (cur === null || prev === null || prev === 0 || Number.isNaN(cur) || Number.isNaN(prev)) {
    return <span className="text-xs text-slate-500">–</span>;
  }
  const d = kind === 'p' ? (cur - prev) * 100 : ((cur - prev) / prev) * 100;
  const up = d >= 0;
  return (
    <span className={`text-xs font-bold ${up ? 'text-good' : 'text-bad'}`} title="So với kỳ trước">
      {up ? '▲' : '▼'} {Math.abs(d).toFixed(kind === 'p' ? 1 : 0).replace('.', ',')}
      {kind === 'p' ? ' đ' : '%'}
    </span>
  );
}

const Donut: React.FC<{ pass: number; total: number }> = ({ pass, total }) => {
  const r = 42;
  const sw = 17;
  const C = 2 * Math.PI * r;
  const frac = total > 0 ? Math.min(1, pass / total) : 0;
  const gap = frac > 0 && frac < 1 ? 10 : 0; // pixels of the ring left empty between the two arcs
  const passLen = Math.max(0, frac * C - gap);
  const nonLen = Math.max(0, (1 - frac) * C - gap);
  return (
    <svg viewBox="0 0 120 120" className="w-[108px] h-[108px] mx-auto">
      {nonLen > 0 && (
        <circle cx="60" cy="60" r={r} fill="none" stroke={NON_COLOR} strokeWidth={sw} strokeLinecap="round"
          strokeDasharray={`${nonLen} ${C}`} transform={`rotate(${-90 + ((passLen + gap) / C) * 360 + (gap / 2 / C) * 360} 60 60)`} />
      )}
      {passLen > 0 && (
        <circle cx="60" cy="60" r={r} fill="none" stroke={PASS_COLOR} strokeWidth={sw} strokeLinecap="round"
          strokeDasharray={`${passLen} ${C}`} transform={`rotate(${-90 + (gap / 2 / C) * 360} 60 60)`} />
      )}
      {total > 0 && frac === 0 && <circle cx="60" cy="60" r={r} fill="none" stroke={NON_COLOR} strokeWidth={sw} />}
      <text x="60" y="66" textAnchor="middle" fontSize="20" fontWeight="700" fill="var(--color-ink)">{fmtP0(total ? pass / total : null)}</text>
    </svg>
  );
};

interface Props {
  onOpenCandidate: (id: number) => void;
  user: UserProfile;
  /** Dùng để ẩn TA đã bị vô hiệu hóa khỏi bộ lọc TA. */
  dropdowns?: import('../services/candidateService').DropdownDataResponse;
}

const PERF_DIM: Record<'pic' | 'source' | 'subSource' | 'site' | 'position', OptionKey> = {
  pic: 'pic', source: 'source', subSource: 'sub_source', site: 'site', position: 'position',
};
type CardDrill = 'leads' | 'r1' | 'lu' | 'su' | 'r2' | 'ob' | 'er';
/** Số nào bấm được và tên của danh sách mở ra. */
const CARD_DRILL: Record<CardDrill | 'att', string> = { leads: 'Leads', r1: 'R1 đạt', lu: 'Hẹn R2 (LU)', su: 'Có đến R2 (SU)', r2: 'R2 đạt', ob: 'Nhận việc (OB)', er: 'Nhận việc, còn đang làm (ER)', att: 'Nhận việc trong kỳ, đã nghỉ (ATT)' };
const NO_OPTIONS: Record<OptionKey, string[]> = { pic: [], site: [], source: [], sub_source: [], region: [], dept: [], position: [] };

interface MainData { T: Totals; P: Totals; trendAll: TrendPoint[]; reasons: ReportReasons; counts: { all: number; filtered: number } }

export const OverviewDashboard: React.FC<Props> = ({ user, dropdowns, onOpenCandidate }) => {
  const [meta, setMeta] = useState<ReportMeta | null>(null);
  const today = meta?.today || '';
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');

  // Bộ lọc nằm trên địa chỉ. Chỉ Admin lọc được theo TA; người khác đã bị RLS giới hạn sẵn.
  const isAdmin = user.role === 'admin';
  const [route, put] = useRouteState<ReportRoute>('#/reports', (q) => { const r = parseReportQuery(q); return isAdmin ? r : { ...r, pic: '' }; }, reportQuery);
  const { preset, from: cFrom, to: cTo, pic: fPic, site: fSite, source: fSource, region: fRegion, dept: fDept, position: fPos, subSource: fSub } = route;
  /** Con số vừa bấm: mở danh sách hồ sơ tạo ra nó. */
  const [drill, setDrill] = useState<{ metric: DrillMetric; title: string; a: string; b: string; f: DrillFilters } | null>(null);
  const [more, setMore] = useState(false);
  const [pinned, setPinned] = useState<Record<string, boolean>>({});
  const [perfMonth, setPerfMonth] = useState<string>('all');
  const [perfDim, setPerfDim] = useState<'pic' | 'source' | 'subSource' | 'site' | 'position'>('pic');
  // Tự chọn chỉ số (0073): danh sách thẻ / khối bị ẩn, theo tài khoản; đọc bản trong trình duyệt trước để không nháy.
  const [rp, setRp] = useState<ReportPrefs>(() => reportPrefsService.peek());
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    let alive = true;
    void reportPrefsService.get().then((p) => { if (alive) setRp(p); });
    return () => { alive = false; };
  }, []);
  const saveRp = (next: ReportPrefs) => { setRp(next); reportPrefsService.set(next); };
  const show = (id: string) => isShown(rp, id);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setMeta(await reportService.getMeta());
      setReloadKey((k) => k + 1);
      const d = new Date();
      setUpdatedAt(`${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được dữ liệu báo cáo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const minDate = meta?.minDate || '';
  const [from, to] = useMemo<[string, string]>(() => {
    if (!today) return ['', ''];
    if (preset === 'custom') return [cFrom || minDate || today, cTo || today];
    return presetRange(preset, today, minDate);
  }, [preset, cFrom, cTo, today, minDate]);

  // Bộ lọc gửi lên server (tên cột DB). Hệ cũ lọc mảng dòng ở trình duyệt.
  const filters = useMemo<ReportFilters>(
    () => ({ pic: fPic, site: fSite, source: fSource, region: fRegion, dept: fDept, position: fPos, sub_source: fSub }),
    [fPic, fSite, fSource, fRegion, fDept, fPos, fSub]
  );

  const distinct = (k: OptionKey) => (meta ? meta.options[k] : []);

  const ready = Boolean(from && to);
  const [pf, pt] = useMemo(() => (ready ? prevRange(from, to) : ['', '']), [from, to, ready]);

  // Kỳ đang xem + kỳ trước + xu hướng + lý do + số hồ sơ: 5 RPC song song; bỏ kết quả cũ nếu bộ lọc đã đổi.
  const [data, setData] = useState<MainData | null>(null);
  useEffect(() => {
    if (!ready || !today) return;
    let alive = true;
    Promise.all([
      reportService.getTotals(from, to, filters, today),
      reportService.getTotals(pf, pt, filters, today),
      reportService.getTrend(from, to, filters),
      reportService.getReasons(from, to, filters),
      reportService.getCounts(filters),
    ])
      .then(([T, P, trendAll, reasons, counts]) => { if (alive) { setData({ T, P, trendAll, reasons, counts }); setError(''); } })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được dữ liệu báo cáo.'); });
    return () => { alive = false; };
  }, [ready, from, to, pf, pt, filters, today, reloadKey]);
  const T: Totals | null = data?.T ?? null;
  const P: Totals | null = data?.P ?? null;
  const R = T ? rates(T) : null;
  const RP = P ? rates(P) : null;
  const nDays = ready ? Math.max(1, daysBetween(from, to < today ? to : today) + 1) : 1;

  const trendPts = useMemo(() => (data ? data.trendAll.slice(-12) : []), [data]);
  const lastChurn = useMemo(() => {
    for (let i = trendPts.length - 1; i >= 0; i--) {
      const [, last] = monthBounds(trendPts[i].month);
      if (trendPts[i].churn !== null && last <= today) return { cur: trendPts[i], prev: trendPts[i - 1] };
    }
    const i = trendPts.length - 1;
    return i >= 0 && trendPts[i].churn !== null ? { cur: trendPts[i], prev: trendPts[i - 1] } : null;
  }, [trendPts, today]);

  const months = useMemo(() => (ready ? monthKeys(from, to) : []), [from, to, ready]);
  useEffect(() => {
    if (perfMonth !== 'all' && !months.includes(perfMonth)) setPerfMonth(months.length ? months[months.length - 1] : 'all');
  }, [months, perfMonth]);

  // ---------- 8 thẻ số phẳng
  const gap = (rk: keyof typeof THRESH, den: keyof Totals, num: keyof Totals) =>
    T ? Math.max(0, Math.round(THRESH[rk] * (T[den] as number) - (T[num] as number))) : 0;
  const thr = (rk: keyof typeof THRESH, den: keyof Totals, num: keyof Totals): [string, string] => {
    const miss = gap(rk, den, num);
    return ['Ngưỡng', `${fmtP0(THRESH[rk])} · ${miss > 0 ? 'thiếu ' + fmtN(miss) : 'đạt'}`];
  };
  const prevLine = (v: number | null): [string, string] => ['Kỳ trước', fmtN(v)];

  interface FlipCard { id: string; name: string; abbr: string; big: string; sub: React.ReactNode; back: [string, React.ReactNode][] }
  const cards: FlipCard[] = T && P && R && RP ? [
    {
      id: 'leads', name: 'Leads', abbr: 'Ứng viên', big: fmtN(T.leads),
      sub: <Delta cur={T.leads} prev={P.leads} kind="n" />,
      back: [['Trung bình', `${(T.leads / nDays).toFixed(1).replace('.', ',')} / ngày`], prevLine(P.leads)],
    },
    {
      id: 'r1', name: 'Screening Passed', abbr: 'R1', big: fmtN(T.r1),
      sub: <><b>{fmtP(R.r1p)}</b> <Delta cur={R.r1p} prev={RP.r1p} kind="p" /></>,
      back: [['R1 / Leads', fmtP(R.r1p)], thr('r1p', 'leads', 'r1'), prevLine(P.r1)],
    },
    {
      id: 'lu', name: 'Line Up', abbr: 'LU', big: fmtN(T.lu),
      sub: <><b>{fmtP(R.lup)}</b> <Delta cur={R.lup} prev={RP.lup} kind="p" /></>,
      back: [['LU / R1', fmtP(R.lup)], thr('lup', 'r1', 'lu'), prevLine(P.lu)],
    },
    {
      id: 'su', name: 'Show Up', abbr: 'SU', big: fmtN(T.su),
      sub: <><b>{fmtP(R.sup)}</b> <Delta cur={R.sup} prev={RP.sup} kind="p" /></>,
      back: [['SU / LU', fmtP(R.sup)], thr('sup', 'lu', 'su'), prevLine(P.su)],
    },
    {
      id: 'r2', name: 'Pass Interview', abbr: 'R2', big: fmtN(T.r2),
      sub: <><b>{fmtP(R.r2p)}</b> <Delta cur={R.r2p} prev={RP.r2p} kind="p" /></>,
      back: [['R2 / SU', fmtP(R.r2p)], thr('r2p', 'su', 'r2'), prevLine(P.r2)],
    },
    {
      id: 'ob', name: 'Onboard', abbr: 'OB', big: fmtN(T.ob),
      sub: <>OB/R2 <b>{fmtP(R.obp)}</b> <Delta cur={R.obp} prev={RP.obp} kind="p" /></>,
      back: [
        ['Joined · Noshow · Canceled', (() => { const d = T.ob + T.ns + T.cc; return d ? `${fmtP0(T.ob / d)} · ${fmtP0(T.ns / d)} · ${fmtP0(T.cc / d)}` : '–'; })()],
        ['CR (OB / Leads)', fmtP(R.cr)], prevLine(P.ob),
      ],
    },
    {
      id: 'er', name: 'Joined & Active', abbr: 'ER', big: fmtN(T.er),
      sub: <>ER <b>{fmtP(R.erp)}</b> <Delta cur={R.erp} prev={RP.erp} kind="p" /></>,
      back: [
        ['ER > 30 ngày', fmtP(R.er30)], ['ER > 60 ngày', fmtP(R.er60)],
        ['Đủ 30 / 60 ngày', `${fmtN(T.er30n)}/${fmtN(T.er30d)} · ${fmtN(T.er60n)}/${fmtN(T.er60d)}`],
      ],
    },
    {
      id: 'att', name: 'Tỷ lệ nghỉ việc', abbr: 'ATT', big: lastChurn?.cur.churn != null ? fmtP(lastChurn.cur.churn) : '–',
      sub: lastChurn ? <>% Churn · {monthLabel(lastChurn.cur.month)}{lastChurn.prev?.churn != null && <> <Delta cur={lastChurn.cur.churn} prev={lastChurn.prev.churn} kind="p" /></>}</> : '% Churn',
      back: [
        ['Nghỉ trong tháng', lastChurn ? <Num v={lastChurn.cur.att} label="Nghỉ trong tháng" onOpen={() => { const [a, b] = monthBounds(lastChurn.cur.month); setDrill({ metric: 'left', title: 'Nghỉ trong tháng', a, b, f: filters }); }} /> : '–'],
        ['Đang làm đầu tháng', lastChurn ? fmtN(lastChurn.cur.start) : '–'],
        ['Nghỉ < 30 ngày', `${fmtN(T.att30)} · ${fmtP(T.att ? T.att30 / T.att : null)}`],
        ['OB − ER', fmtN(T.ob - T.er)],
      ],
    },
  ] : [];

  // ---------- donuts
  const donutData: DonutData[] = useMemo(() => (data ? donutsFromReasons(data.T, data.reasons) : []), [data]);

  // ---------- monthly performance by TA
  const perfFrom = perfMonth === 'all' ? from : monthBounds(perfMonth)[0] > from ? monthBounds(perfMonth)[0] : from;
  const perfTo = perfMonth === 'all' ? to : monthBounds(perfMonth)[1] < to ? monthBounds(perfMonth)[1] : to;
  const [perfList, setPerfList] = useState<[string, Totals][]>([]);
  const [perfTotal, setPerfTotal] = useState<Totals | null>(null);
  useEffect(() => {
    if (!ready || !today) return;
    let alive = true;
    Promise.all([
      reportService.getGroupTotals(perfFrom, perfTo, filters, PERF_DIM[perfDim], today),
      reportService.getTotals(perfFrom, perfTo, filters, today),
    ])
      .then(([list, tot]) => { if (alive) { setPerfList(list); setPerfTotal(tot); } })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được hiệu suất theo tháng.'); });
    return () => { alive = false; };
  }, [ready, perfDim, perfFrom, perfTo, filters, today, reloadKey]);

  const rateCell = (t: Totals, key: keyof typeof THRESH, isTot: boolean) => {
    const r = rates(t) as unknown as Record<string, number | null>;
    const den = DEN_OF[key];
    const v = r[key];
    if (v === null || v === undefined || (!isTot && den && (t[den] as number) < MIN_SAMPLE)) return <td className="px-2 py-2 text-center text-slate-300">–</td>;
    const low = v < THRESH[key];
    return (
      <td className={`px-2 py-2 text-center font-semibold ${low ? 'text-bad' : 'text-sky-600'}`}>
        {Math.round(v * 100)}% <span className="text-xs">{low ? '▼' : '▲'}</span>
      </td>
    );
  };

  const perfRow = (name: string, t: Totals, isTot: boolean) => {
    const rr = rates(t);
    const open = (k: CardDrill | 'att') => (
      <Num v={t[k]} label={`${CARD_DRILL[k]} ${name}`}
        onOpen={() => setDrill({ metric: k, title: isTot ? CARD_DRILL[k] : `${CARD_DRILL[k]} · ${name}`, a: perfFrom, b: perfTo, f: isTot ? filters : { ...filters, [PERF_DIM[perfDim]]: name } })} />
    );
    const er30Low = rr.er30 !== null && rr.er30 < THRESH.er30;
    return (
      <tr key={name} className={isTot ? 'bg-slate-50 font-extrabold border-t border-line' : 'border-t border-line hover:bg-slate-50'}>
        <td className="px-3 py-2 text-left whitespace-nowrap font-semibold">{name}</td>
        {(['leads', 'r1', 'lu', 'su', 'r2', 'ob'] as const).map((k) => <td key={k} className="px-2 py-2 text-center">{open(k)}</td>)}
        <td className="px-2 py-2 text-center border-l border-slate-200">{open('er')}</td>
        {rateCell(t, 'erp', isTot)}
        <td className={`px-2 py-2 text-center ${rr.er30 === null ? 'text-slate-300' : er30Low ? 'text-bad font-semibold' : 'text-sky-600 font-semibold'}`}>
          {rr.er30 === null ? '–' : `${Math.round(rr.er30 * 100)}% (${t.er30n}/${t.er30d})`}
        </td>
        <td className="px-2 py-2 text-center">{open('att')}</td>
        <td className="px-2 py-2 text-center border-l border-slate-200">
          {rr.cr === null ? '–' : (
            <span className={rr.cr < THRESH.cr ? 'text-bad font-semibold' : 'text-sky-600 font-semibold'}>
              {Math.round(rr.cr * 100)}% <span className="text-xs">{rr.cr < THRESH.cr ? '▼' : '▲'}</span>
            </span>
          )}
        </td>
        {rateCell(t, 'r1p', isTot)}
        {rateCell(t, 'lup', isTot)}
        {rateCell(t, 'sup', isTot)}
        {rateCell(t, 'r2p', isTot)}
        {rateCell(t, 'obp', isTot)}
      </tr>
    );
  };

  // ---------- trend chart (SVG)
  const TrendChart = () => {
    const W = 1100, H = 280, L = 44, Rr = 44, Tt = 20, B = 36;
    const n = trendPts.length;
    if (!n) return <ReportEmpty />;
    const maxC = Math.max(1, ...trendPts.flatMap((p) => [p.ob, p.att]));
    const maxP = Math.max(0.05, ...trendPts.map((p) => p.churn || 0));
    const gw = (W - L - Rr) / n;
    const y = (v: number) => Tt + (H - Tt - B) * (1 - v / maxC);
    const yp = (v: number) => Tt + (H - Tt - B) * (1 - v / maxP);
    const line = trendPts.map((p, i) => (p.churn === null ? null : `${L + gw * i + gw / 2},${yp(p.churn)}`)).filter(Boolean).join(' ');
    return (
      <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto min-w-[720px]">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={W - Rr} y1={Tt + (H - Tt - B) * f} y2={Tt + (H - Tt - B) * f} stroke="var(--color-line)" />
            <text x={L - 6} y={Tt + (H - Tt - B) * f + 3} textAnchor="end" fontSize="10" fill="var(--color-muted)">{Math.round(maxC * (1 - f))}</text>
            <text x={W - Rr + 6} y={Tt + (H - Tt - B) * f + 3} fontSize="10" fill="var(--color-muted)">{Math.round(maxP * (1 - f) * 100)}%</text>
          </g>
        ))}
        {trendPts.map((p, i) => {
          const x0 = L + gw * i + gw * 0.16;
          const bw = gw * 0.3;
          return (
            <g key={p.month}>
              <rect x={x0} y={y(p.ob)} width={bw} height={Tt + (H - Tt - B) - y(p.ob)} rx="3" fill="var(--color-steel)" />
              <rect x={x0 + bw + 3} y={y(p.att)} width={bw} height={Tt + (H - Tt - B) - y(p.att)} rx="3" fill="var(--color-warn-fill)" />
              <text x={x0 + bw / 2} y={y(p.ob) - 4} textAnchor="middle" fontSize="10" fill="var(--color-brand-hover)" fontWeight="700">{p.ob || ''}</text>
              <text x={x0 + bw * 1.5 + 3} y={y(p.att) - 4} textAnchor="middle" fontSize="10" fill="var(--color-warn)" fontWeight="700">{p.att || ''}</text>
              <text x={L + gw * i + gw / 2} y={H - 14} textAnchor="middle" fontSize="11" fill="var(--color-muted)">{monthLabel(p.month)}</text>
            </g>
          );
        })}
        {line && <polyline points={line} fill="none" stroke="var(--color-bad-fill)" strokeWidth="2" />}
        {trendPts.map((p, i) => p.churn === null ? null : (
          <g key={p.month + 'c'}>
            <circle cx={L + gw * i + gw / 2} cy={yp(p.churn)} r="3.5" fill="var(--color-bad-fill)" />
            <text x={L + gw * i + gw / 2} y={yp(p.churn) - 8} textAnchor="middle" fontSize="10" fill="var(--color-bad)" fontWeight="700">{(p.churn * 100).toFixed(1).replace('.', ',')}%</text>
          </g>
        ))}
      </svg>
      </div>
    );
  };

  const box = 'bg-white border border-line rounded-xl px-3 h-10 flex items-center gap-1.5 min-w-0';
  const sel = 'bg-transparent outline-none text-sm text-slate-900 min-w-0 flex-1';
  const card = 'bg-white border border-line rounded-2xl shadow-sm';
  const clearAll = () => {
    put(DEFAULT_REPORT);
  };
  // Task 22: kỳ chưa có số → gợi ý xem toàn bộ thời gian, hoặc bỏ các ô lọc đang bật
  const reportFiltered = Boolean(fPic || fSite || fSource || fRegion || fDept || fPos || fSub);
  const ReportEmpty = () => (
    <EmptyState
      kind={reportFiltered ? 'filtered' : 'empty'}
      icon={reportFiltered ? undefined : BarChart3}
      title={reportFiltered ? 'Không có hồ sơ khớp bộ lọc trong kỳ này.' : 'Kỳ này chưa có hồ sơ.'}
      actions={[
        ...(preset !== 'all' ? [{ label: 'Xem toàn bộ thời gian', onClick: () => put({ preset: 'all' }) }] : []),
        ...(reportFiltered ? [{ label: 'Xóa bộ lọc', onClick: clearAll }] : []),
      ]}
    />
  );
  const activeFilters = [fPic, fSite, fSource, fRegion, fDept, fPos, fSub].filter(Boolean).length;

  return (
    <div className="overflow-x-auto">
      <div className="space-y-4">
        {/* Filter bar */}
        <div data-tour="rep-filters" className="pb-3 border-b border-line space-y-3">
          <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))_auto]">
            <div className={`${CARD} px-3 min-h-10 py-1 flex flex-wrap items-center gap-1.5 min-w-0 sm:col-span-2 xl:col-span-1`}>
              <b className="text-slate-500 font-medium whitespace-nowrap text-sm">Thời gian:</b>
              <select className="bg-transparent outline-none text-sm text-slate-900 w-[112px] flex-none" value={preset} onChange={(e) => put({ preset: e.target.value as Preset })}>
                {PRESET_LABELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <input type="date" className="bg-transparent outline-none text-xs w-[118px]" value={from} disabled={preset !== 'custom'} onChange={(e) => put({ preset: 'custom', from: e.target.value })} />
              <span className="text-slate-500">→</span>
              <input type="date" className="bg-transparent outline-none text-xs w-[118px]" value={to} disabled={preset !== 'custom'} onChange={(e) => put({ preset: 'custom', to: e.target.value })} />
            </div>
            {user.role === 'admin' ? (
              <div className={box}><b className="text-slate-500 font-medium text-sm">TA:</b>
                <select className={sel} value={fPic} onChange={(e) => put({ pic: e.target.value })}>
                  <option value="">Tất cả TA</option>
                  {distinct('pic').filter((v) => !dropdowns?.lists.pic?.some((o) => o.value === v && !o.active)).map((v) => <option key={v}>{v}</option>)}
                </select></div>
            ) : (
              <div className={box}><b className="text-slate-500 font-medium text-sm">TA:</b><span className="text-sm font-semibold">{user.pic_code || user.username}</span></div>
            )}
            <div className={box}><b className="text-slate-500 font-medium text-sm">Site:</b>
              <select className={sel} value={fSite} onChange={(e) => put({ site: e.target.value })}>
                <option value="">Tất cả Site</option>
                {distinct('site').map((v) => <option key={v}>{v}</option>)}
              </select></div>
            <div className={box}><b className="text-slate-500 font-medium text-sm">Source:</b>
              <select className={sel} value={fSource} onChange={(e) => put({ source: e.target.value })}>
                <option value="">Tất cả Source</option>
                {distinct('source').map((v) => <option key={v}>{v}</option>)}
              </select></div>
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-1">
              <button type="button" onClick={() => setMore((m) => !m)} className={more ? BTN.outlineOn : BTN.outline}>
                <SlidersHorizontal className="w-4 h-4" /> Lọc thêm {activeFilters > 0 && <span className="bg-brand text-white rounded-full text-xs px-1.5">{activeFilters}</span>}
              </button>
              <button type="button" onClick={() => setPicking((v) => !v)} className={picking ? BTN.outlineOn : BTN.outline} aria-expanded={picking}>
                <LayoutGrid className="w-4 h-4" /> Chọn chỉ số {rp.hidden.length > 0 && <span className="bg-brand text-white rounded-full text-xs px-1.5" title="Số mục đang ẩn" data-no-i18n>−{rp.hidden.length}</span>}
              </button>
              <button type="button" onClick={clearAll} className={BTN.outline}>Xóa bộ lọc</button>
              <button type="button" onClick={load} disabled={loading} className={BTN.outline}>
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Làm mới
              </button>
            </div>
          </div>
          {more && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className={box}><b className="text-slate-500 font-medium text-sm">Vùng:</b>
                <select className={sel} value={fRegion} onChange={(e) => put({ region: e.target.value })}><option value="">Tất cả</option>{distinct('region').map((v) => <option key={v}>{v}</option>)}</select></div>
              <div className={box}><b className="text-slate-500 font-medium text-sm">Phòng/Ban:</b>
                <select className={sel} value={fDept} onChange={(e) => put({ dept: e.target.value })}><option value="">Tất cả</option>{distinct('dept').map((v) => <option key={v}>{v}</option>)}</select></div>
              <div className={box}><b className="text-slate-500 font-medium text-sm">Sub_Source:</b>
                <select className={sel} value={fSub} onChange={(e) => put({ subSource: e.target.value })}><option value="">Tất cả</option>{distinct('sub_source').map((v) => <option key={v}>{v}</option>)}</select></div>
              <div className={box}><b className="text-slate-500 font-medium text-sm">Vị trí:</b>
                <select className={sel} value={fPos} onChange={(e) => put({ position: e.target.value })}><option value="">Tất cả</option>{distinct('position').map((v) => <option key={v}>{v}</option>)}</select></div>
            </div>
          )}
          {picking && (
            <div className="rounded-xl border border-line bg-slate-50/60 p-3 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink">Chọn chỉ số muốn xem</span>
                <span className="text-xs text-slate-500">Lưu theo tài khoản của bạn, đổi máy vẫn giữ.</span>
                <button type="button" className={`${BTN.outlineSm} ml-auto`} onClick={() => saveRp(DEFAULT_REPORT_PREFS)} disabled={rp.hidden.length === 0}>Hiện tất cả</button>
              </div>
              {([['Thẻ chỉ số', REPORT_CARDS], ['Biểu đồ và bảng', REPORT_SECTIONS]] as const).map(([title, items]) => (
                <div key={title}>
                  <div className="text-xs font-semibold uppercase tracking-wide text-brand mb-1.5">{title}</div>
                  <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                    {items.map((it) => (
                      <label key={it.id} className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                        <input type="checkbox" className="w-4 h-4 accent-brand" checked={show(it.id)} onChange={() => saveRp(toggleReportItem(rp, it.id))} />
                        {it.label}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Kỳ đang xem: <b>{from.split('-').reverse().join('/')}</b> → <b>{to.split('-').reverse().join('/')}</b> · so với kỳ trước {pf.split('-').reverse().join('/')} → {pt.split('-').reverse().join('/')}</span>
            <span className="ml-auto">{updatedAt && `Cập nhật ${updatedAt} · `}{data?.counts.filtered ?? 0} / {data?.counts.all ?? 0} ứng viên</span>
          </div>
        </div>

        {error && <Banner tone="error" action={<button type="button" className={LINK_BTN} onClick={load}>Thử lại</button>}>{error}</Banner>}
        {loading && !data && <Loading>Đang tải dữ liệu báo cáo...</Loading>}

        {T && (
          <>
            {/* 8 thẻ số phẳng (ẩn thẻ người dùng đã tắt; màu giữ theo vị trí gốc) */}
            {cards.some((c) => show(c.id)) && (
            <div className={`${card} grid grid-cols-2 overflow-hidden md:grid-cols-4`}>
              {cards.filter((c) => show(c.id)).map((c) => (
                <div key={c.id} className="-ml-px -mt-px min-w-0 border-l border-t border-line px-4 py-3">
                  <div className="text-xs font-semibold text-ink-soft">{c.name} <small className="font-medium text-muted">{c.abbr}</small></div>
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2"><span className="text-2xl font-extrabold leading-tight tabular-nums text-ink">{T && c.id !== 'att' && c.id in CARD_DRILL ? <Num v={T[c.id as CardDrill]} label={c.name} onOpen={() => setDrill({ metric: c.id as CardDrill, title: CARD_DRILL[c.id as CardDrill], a: from, b: to, f: filters })} /> : c.big}</span><span className="text-xs text-ink-soft">{c.sub}</span></div>
                  <div className="mt-1.5 border-t border-line pt-1.5">
                    {c.back.map(([l, v]) => (
                      <div key={l} className="flex justify-between gap-2 py-px text-xs"><span className="text-muted">{l}</span><b className="text-right font-semibold tabular-nums text-ink">{v}</b></div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            )}

            {show('loss') && <LossReasonsChart from={from} to={to} filters={filters} reloadKey={reloadKey} cardClass={card} />}

            {/* 5 donuts */}
            {show('donuts') && (
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
              {donutData.map((d) => {
                const non = Math.max(0, d.total - d.pass);
                const tot = Math.max(d.total, d.pass);
                const canFlip = d.key !== 'r1';
                const flip = () => setPinned((p) => ({ ...p, [d.key]: !p[d.key] }));
                const toggle = canFlip && <button type="button" onClick={flip} className={`absolute right-3 top-2.5 text-xs ${LINK_BTN}`}>{pinned[d.key] ? 'Quay lại' : 'Lý do'}</button>;
                return (
                  <div key={d.key} className="h-[218px] min-w-0">
                    {!pinned[d.key] ? (
                      <div className={`relative flex h-full flex-col overflow-hidden ${card} px-4 pt-3.5 pb-3`}>
                        {toggle}
                        <div className={`font-semibold text-xs leading-tight text-ink ${canFlip ? 'pr-16' : ''}`}>{d.title}<small className="ml-2 font-medium text-muted text-2xs">{d.sub}</small></div>
                        <div className="my-2"><Donut pass={d.pass} total={tot} /></div>
                        <div className="text-xs text-slate-600 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 mt-auto">
                          <div className="flex items-center gap-1 whitespace-nowrap"><i className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: PASS_COLOR }} />Passed <b>{fmtN(d.pass)}</b> <span className="text-slate-500">{fmtP0(tot ? d.pass / tot : null)}</span></div>
                          <div className="flex items-center gap-1 whitespace-nowrap"><i className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: NON_COLOR }} />{d.nonLabel} <b>{fmtN(non)}</b> <span className="text-slate-500">{fmtP0(tot ? non / tot : null)}</span></div>
                        </div>
                      </div>
                    ) : (
                      <div className={`relative flex h-full flex-col overflow-hidden ${card} p-4`}>
                        {toggle}
                        <div className="font-extrabold text-sm">{d.title}<small className="ml-1.5 font-medium text-slate-500 text-xs">{d.sub}</small></div>
                        <div className="text-xs font-bold text-slate-600 mt-2">{d.reasonsTitle}</div>
                        <div className="text-xs text-slate-500 mb-2">{d.note}</div>
                        <div className="flex-1 overflow-auto space-y-1.5">
                          {d.reasons.length === 0 && <div className="text-xs text-slate-500">Chưa có lý do nào được ghi.</div>}
                          {d.reasons.slice(0, 8).map(([name, n]) => {
                            const max = d.reasons[0][1] || 1;
                            return (
                              <div key={name} className="text-xs">
                                <div className="flex justify-between gap-2"><span className="truncate" title={name}>{name}</span><b>{n}</b></div>
                                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.round((n / max) * 100)}%` }} /></div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            )}

            {show('ta') && <TaCharts filters={filters} options={meta?.options || NO_OPTIONS} reloadKey={reloadKey} to={to} today={today} minDate={minDate} isAdmin={user.role === 'admin'}
              trend={(
            <div className={`${card} p-5`}>
              <div className="flex items-center gap-3 mb-1">
                <h3 className={H.card}>Onboard, nghỉ việc &amp; % churn theo tháng</h3>
                <span className="flex items-center gap-3 text-xs text-slate-500 ml-auto">
                  <span><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1" style={{ background: 'var(--color-steel)' }} />Onboard</span>
                  <span><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1" style={{ background: 'var(--color-warn-fill)' }} />Nghỉ việc</span>
                  <span><i className="inline-block w-2.5 h-0.5 mr-1 align-middle" style={{ background: 'var(--color-bad-fill)' }} />% churn</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 mb-1">% churn của tháng = số nghỉ trong tháng / (số đang làm đầu tháng + OB trong tháng).</p>
              <TrendChart />
            </div>
              )} />}

            {/* Monthly performance by TA */}
            {show('perf') && (
            <div className={`${card} p-5`}>
              <div className="flex items-center gap-3 flex-wrap mb-3">
                <h3 className={H.card}>Hiệu suất tuyển dụng theo tháng</h3>
                <div className={SEG}>
                  {([['pic', 'TA'], ['source', 'Source'], ['subSource', 'Sub_Source'], ['site', 'Site'], ['position', 'Position']] as const).map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setPerfDim(k)} className={segBtn(perfDim === k)}>{l}</button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5 ml-auto">
                  {['all', ...months].map((m) => (
                    <button key={m} type="button" onClick={() => setPerfMonth(m)} className={chipBtn(perfMonth === m)}>
                      {m === 'all' ? 'Tất cả' : monthLabel(m)}
                    </button>
                  ))}
                </div>
              </div>
              {perfList.length === 0 ? (
                <ReportEmpty />
              ) : (
                <div className="overflow-auto max-h-[560px] rounded-xl border border-line">
                  <table className="tbl w-full">
                    <thead className="sticky top-0 z-[1]">
                      <tr className="text-xs text-slate-500 bg-slate-50">
                        <th className="px-3 py-2" />
                        <th colSpan={6} className="px-2 py-2 text-center font-bold bg-tint text-brand">Funnel</th>
                        <th colSpan={4} className="px-2 py-2 text-center font-bold bg-ice text-brand border-l border-slate-200">Retention</th>
                        <th colSpan={6} className="px-2 py-2 text-center font-bold bg-tint text-brand border-l border-slate-200">Conversion</th>
                      </tr>
                      <tr className="text-xs text-slate-600 bg-slate-50 border-b border-slate-200">
                        {[({ pic: 'TA', source: 'Source', subSource: 'Sub_Source', site: 'Site', position: 'Position' } as const)[perfDim], 'Leads', 'R1', 'LU', 'SU', 'R2', 'OB', 'ER', '%ER', 'ER30', 'ATT', 'CR', 'R1', 'LU', 'SU', 'R2', 'OB'].map((h, i) => (
                          <th key={i} className={`px-2 py-2 font-bold ${i === 0 ? 'text-left px-3' : 'text-center'}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {perfList.map(([name, t]) => perfRow(name, t, false))}
                      {perfTotal && perfRow(`Tổng (${perfList.length})`, perfTotal, true)}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-xs text-slate-500 mt-2">
                ▼ Đỏ = dưới ngưỡng · ▲ Xanh = đạt ngưỡng: CR &lt;{fmtP0(THRESH.cr)} · R1 &lt;{fmtP0(THRESH.r1p)} · LU &lt;{fmtP0(THRESH.lup)} · SU &lt;{fmtP0(THRESH.sup)} · R2 &lt;{fmtP0(THRESH.r2p)} · OB &lt;{fmtP0(THRESH.obp)} · %ER &lt;{fmtP0(THRESH.erp)} · ER30 &lt;{fmtP0(THRESH.er30)}.
                Tỷ lệ chỉ hiện khi có từ {MIN_SAMPLE} người trở lên ở mẫu số.
              </p>
            </div>
            )}

            {rp.hidden.length === REPORT_CARDS.length + REPORT_SECTIONS.length && (
              <EmptyState
                title="Bạn đang ẩn tất cả chỉ số"
                hint="Bấm “Chọn chỉ số” để bật lại các thẻ và biểu đồ muốn xem."
                actions={[{ label: 'Hiện tất cả', onClick: () => saveRp(DEFAULT_REPORT_PREFS) }]}
              />
            )}
          </>
        )}
      </div>
      {drill && (
        <RecordsDrawer title={drill.title} metric={drill.metric}
          note={`${dmy(drill.a)} – ${dmy(drill.b)}`}
          load={() => drillService.rows(drill.metric, drill.a, drill.b, drill.f, today)}
          onOpen={(id) => { setDrill(null); onOpenCandidate(id); }} onClose={() => setDrill(null)} />
      )}
    </div>
  );
};

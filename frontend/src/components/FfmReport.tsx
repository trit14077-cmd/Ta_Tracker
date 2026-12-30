// Report Week (sheet report-ver2) và Report Month (sheet report_bymonth) của tab FFM: phễu tuyển dụng theo kho và vị trí,
// các tuần hoặc các tháng xếp cạnh nhau, cột thông tin bên trái đứng yên. Chỉ đọc. Màu và định dạng theo đúng hai sheet (token sheet-* trong index.css).
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { frozenOffsets, windowRange } from '../../../shared/ffmGrid.ts';
import { isoWeekRange } from '../../../shared/ffmSummary.ts';
import { weekLabel, type FfmPosition } from '../../../shared/ffm.ts';
import type { PicNames } from '../../../shared/ffmPic.ts';
import { addCounts, CONV_RATES, convOf, ER_RATE, erRate, needsOf, noCounts, planOf, reportByLine, STAGES, yearCounts, type Counts, type ReportGroup } from '../../../shared/ffmReport.ts';
import { activeFilters, applyColumnFilters, columnOptions, type ColumnFilters } from '../../../shared/ffmColumnFilter.ts';
import { HeaderFilter } from './HeaderFilter.tsx';
import { CARD } from './ui.tsx';
import { useFillHeight } from '../lib/useFillHeight.ts';

const ROW_H = 30;
/** Vị trí cuộn làm tròn theo bước này (px) để không vẽ lại ở từng điểm ảnh. */
const STEP = 120;
const snap = (n: number) => Math.max(0, Math.floor(n / STEP) * STEP);
const MONTHS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const STAGE_LABELS = ['Leads', 'R1', 'LU', 'SU', 'R2', 'OB'];

type Tone = 'plan' | 'actual' | 'rate' | 'conv';
interface Col { key: string; label: string; w: number; tone: Tone; hint?: string }
/** Một tuần, một tháng hoặc cả năm. */
interface Block { key: string; kind: 'week' | 'month' | 'year'; left: number; w: number; cols: Col[] }
interface Cell { text: string; cls?: string; pill?: string }
interface Lead { key: 'region' | 'location' | 'dept' | 'sub_dept' | 'site' | 'position' | 'pic' | 'rank'; label: string; w: number }

const HINT: Record<string, string> = {
  leads: 'Hồ sơ tạo trong kỳ', r1: 'Ngày R1 trong kỳ và Passed', lu: 'Có ngày R2 trong kỳ', su: 'Ngày R2 trong kỳ, Passed hoặc Failed',
  r2: 'Ngày R2 trong kỳ và Passed', ob: 'Ngày OB trong kỳ và Joined', inc: 'Ngày OB trong kỳ và Accepted', er: 'OB trong kỳ và hiện vẫn Active',
  er_p: 'ER / OB', er30: 'OB trong kỳ còn làm hoặc đã làm từ 30 ngày', er60: 'OB trong kỳ còn làm hoặc đã làm từ 60 ngày',
};
const CONV_HINT = ['R1 / Leads', 'LU / R1', 'SU / LU', 'R2 / SU', 'OB / R2'];
const colsOf = (kind: Block['kind'], plan: boolean): Col[] => [
  ...(kind === 'week' ? [
    { key: 'status', label: 'Status', w: 84, tone: 'plan' as const }, { key: 'needs', label: 'Needs', w: 76, tone: 'plan' as const },
    { key: 'gap', label: 'GAP/Needs', w: 76, tone: 'plan' as const, hint: 'Needs trừ OB trong tuần' },
    ...(plan ? STAGES.map((k, i) => ({ key: `plan_${k}`, label: STAGE_LABELS[i], w: 48, tone: 'plan' as const, hint: 'Plan tính ngược từ Needs theo tỉ lệ chuẩn' })) : []),
  ] : []),
  ...STAGES.map((k, i) => ({ key: k as string, label: STAGE_LABELS[i], w: 52, tone: 'actual' as const, hint: HINT[k] })),
  { key: 'inc', label: 'INC', w: 44, tone: 'rate', hint: HINT.inc }, { key: 'er', label: 'ER', w: 44, tone: 'rate', hint: HINT.er },
  { key: 'er_p', label: '%ER', w: 50, tone: 'rate', hint: HINT.er_p },
  ...(kind === 'year' ? [{ key: 'er30', label: '%ER30', w: 116, tone: 'rate' as const, hint: HINT.er30 }, { key: 'er60', label: '%ER60', w: 116, tone: 'rate' as const, hint: HINT.er60 }] : []),
  ...CONV_RATES.map((_, i) => ({ key: `conv_${i}`, label: STAGE_LABELS[i + 1], w: 50, tone: 'conv' as const, hint: CONV_HINT[i] })),
];

const n0 = (v: number | null) => (!v ? '-' : v < 0 ? `(${Math.round(-v).toLocaleString('en-US')})` : Math.round(v).toLocaleString('en-US'));
const p0 = (v: number | null) => (!v ? '-' : `${Math.round(v * 100)}%`);
const rate = (v: number | null, min: number, base: string): Cell => ({ text: p0(v), cls: `${base} ${v && v < min ? 'text-sheet-low' : ''}` });
// Có số thì R2, INC, ER nền xám, OB nền xanh lá; %ER chữ xanh dương; tỉ lệ chuyển đổi chữ nghiêng.
const FILLED: Partial<Record<keyof Counts, string>> = {
  r2: 'bg-sheet-gray font-bold', ob: 'bg-sheet-done text-sheet-green-dark font-semibold', inc: 'bg-sheet-gray text-sheet-num', er: 'bg-sheet-gray text-sheet-num',
};
const PILL: Record<string, string> = {
  Critical: 'bg-sheet-critical text-white', Closed: 'bg-sheet-closed text-white', Urgent: 'bg-sheet-urgent text-sheet-urgent-ink', 'On-hold': 'bg-sheet-hold text-sheet-hold-ink',
};
/** Nền đầu bảng của một kỳ: cả năm xanh dương, tuần và tháng xanh lá; phần Status, Needs, Plan xanh đậm. */
const headBg = (b: Block, c: Col, row: 'total' | 'label'): string => {
  const year = b.kind === 'year';
  if (c.tone === 'plan') return '!bg-sheet-navy';
  if (c.tone === 'actual') return year ? (row === 'total' ? '!bg-sheet-navy' : '!bg-sheet-blue') : row === 'total' ? '!bg-sheet-green-dark' : '!bg-sheet-green';
  return year ? '!bg-sheet-royal' : '!bg-sheet-green-light';
};
/** Cột mở đầu một nhóm: có kẻ đậm bên trái như Sheet. */
const GROUP_START = new Set(['plan_leads', 'leads', 'inc', 'er', 'er_p', 'er30', 'er60', 'conv_0']);

/** Các ô của một dòng trong một kỳ. counts = null: máy chủ chưa đếm được. */
function cellsOf(b: Block, counts: Counts | null, needs: number, status: string | null): Record<string, Cell> {
  const out: Record<string, Cell> = {};
  if (b.kind === 'week') {
    out.status = { text: status || '-', pill: PILL[status ?? ''] };
    out.needs = { text: n0(needs), cls: 'bg-sheet-gray text-sheet-navy font-semibold' };
    const gap = counts && needs - counts.ob;
    out.gap = { text: n0(gap) };
    planOf(needs).forEach((v, i) => { out[`plan_${STAGES[i]}`] = { text: n0(v) }; });
  }
  if (!counts) return out;
  for (const k of [...STAGES, 'inc', 'er'] as const) out[k] = { text: n0(counts[k]), cls: counts[k] ? FILLED[k] : '' };
  out.er_p = { ...rate(erRate(counts), ER_RATE, ''), cls: `${b.kind === 'week' ? 'italic' : 'font-semibold'} ${(erRate(counts) ?? 1) < ER_RATE && counts.er ? 'text-sheet-low' : 'text-sheet-num'}` };
  for (const k of ['er30', 'er60'] as const) {
    const v = erRate(counts, k);
    out[k] = v === null ? { text: '-' } : { text: `${Math.round(v * 100)}% (${counts[k]}/${counts.ob})`, cls: 'text-sheet-num font-semibold' };
  }
  // Như Sheet: tuần không có Needs thì không xét tỉ lệ chuyển đổi.
  if (b.kind !== 'week' || needs > 0) convOf(counts).forEach((v, i) => { out[`conv_${i}`] = rate(v, CONV_RATES[i], 'italic'); });
  return out;
}

const cell = 'px-1.5 text-xs tabular-nums border-b border-b-sheet-line whitespace-nowrap overflow-hidden text-ellipsis';
const head = 'px-1.5 py-1 !text-left text-xs leading-tight font-bold';
const totalCell = 'px-1.5 !text-left text-xs tabular-nums whitespace-nowrap overflow-hidden';
const LINE = 'border-l-2 border-l-sheet-line';
/** Khe trắng giữa hai kỳ, thay cột trống của Sheet. */
const GAP = 'border-l-[6px] !border-l-white';
const NOTE = '!bg-sheet-gray !text-sheet-num italic font-normal';
const FROZEN = new Set(['region', 'location', 'dept', 'sub_dept', 'site', 'position']);

export const FfmReport: React.FC<{
  mode: 'week' | 'month'; positions: FfmPosition[]; all: FfmPosition[]; groups: ReportGroup[] | null;
  year: number; week: string | null; weeks: string[]; hasUnit: boolean; pics: PicNames; bar: HTMLElement | null;
}> = ({ mode, positions: list, all, groups, year, week, weeks, hasUnit, pics, bar }) => {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, left: 0, height: 600, width: 1200 });
  const [filters, setFilters] = useState<ColumnFilters>({});
  const active = useMemo(() => activeFilters(filters, weeks), [filters, weeks]);
  const positions = useMemo(() => applyColumnFilters(list, active), [list, active]);
  const [showPic, setShowPic] = useState(true);
  const [showPlan, setShowPlan] = useState(true);

  const leads = useMemo<Lead[]>(() => [
    ...(hasUnit
      ? [{ key: 'region' as const, label: 'Region', w: 96 }, { key: 'location' as const, label: 'Location', w: 82 }, { key: 'dept' as const, label: 'Unit', w: 104 },
        { key: 'sub_dept' as const, label: 'Dept', w: 130 }, { key: 'site' as const, label: 'Site', w: 140 }]
      : [{ key: 'dept' as const, label: 'Dept', w: 110 }, { key: 'region' as const, label: 'Region', w: 96 }, { key: 'site' as const, label: 'Unit', w: 150 }]),
    { key: 'position', label: 'Position', w: 200 },
    ...(showPic ? [{ key: 'pic' as const, label: 'PIC', w: 96 }, { key: 'rank' as const, label: 'Rank', w: 60 }] : []),
  ], [hasUnit, showPic]);
  const leadW = leads.reduce((s, c) => s + c.w, 0);
  const blocks = useMemo<Block[]>(() => {
    let left = leadW;
    const add = (key: string, kind: Block['kind']): Block => {
      const cols = colsOf(kind, showPlan);
      const b = { key, kind, left, cols, w: cols.reduce((s, c) => s + c.w, 0) };
      left += b.w;
      return b;
    };
    return mode === 'week' ? weeks.map((w) => add(w, 'week')) : [add('year', 'year'), ...MONTHS.map((m) => add(m, 'month'))];
  }, [mode, weeks, showPlan, leadW]);
  const width = blocks.reduce((s, b) => s + b.w, leadW);
  // Thu bảng như bảng FFM: cố cho trọn một tuần (hoặc cột cả năm) nằm trong khung, không dưới 65%; điện thoại giữ cỡ thật.
  const firstW = blocks[0]?.w ?? 0;
  const stuckW = leads.reduce((s, c) => s + (FROZEN.has(c.key) ? c.w : 0), 0);
  const fitAll = view.width / (leadW + firstW + 4);
  const zoom = view.width < 768 ? 1 : Math.min(1, fitAll >= 0.7 ? fitAll : Math.max(0.65, view.width / (stuckW + firstW + 4)));
  const seen = { top: view.top / zoom, left: view.left / zoom, height: (view.height + STEP) / zoom, width: (view.width + STEP) / zoom };
  const offsets = frozenOffsets(leads, FROZEN, view.width / zoom);
  const frozenW = leads.reduce((s, c, i) => s + (offsets[i] === null ? 0 : c.w), 0);

  // Ghép trên toàn bộ bảng trước khi lọc, để lọc Rank hay PIC không dồn số của dòng khác vào.
  const counted = useMemo(() => (groups ? reportByLine(all, groups) : null), [all, groups]);
  const years = useMemo(() => new Map([...(counted?.lines ?? [])].map(([p, c]) => [p, yearCounts(c.m)])), [counted]);
  const countOf = (p: FfmPosition, b: Block): Counts | null => {
    if (!counted) return null;
    if (b.kind === 'year') return years.get(p) ?? noCounts();
    return counted.lines.get(p)?.[b.kind === 'week' ? 'w' : 'm'][b.key] ?? noCounts();
  };
  const totals = useMemo(() => new Map(blocks.map((b) => {
    const sum = counted ? positions.reduce((s, p) => addCounts(s, countOf(p, b)!), noCounts()) : null;
    return [b.key, { counts: sum, needs: b.kind === 'week' ? positions.reduce((s, p) => s + needsOf(p, b.key), 0) : 0 }];
  })), [blocks, counted, positions]);
  const missed = useMemo(() => (counted ? yearCounts(counted.missed.m) : null), [counted]);

  useFillHeight(box);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const read = () => {
      const top = snap(el.scrollTop), left = snap(el.scrollLeft), height = el.clientHeight, w = el.clientWidth;
      setView((v) => (v.top === top && v.left === left && v.height === height && v.width === w ? v : { top, left, height, width: w }));
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', read); ro.disconnect(); };
  }, []);
  // Report Week: cuộn tới tuần đang chọn.
  useEffect(() => {
    const b = mode === 'week' ? blocks.find((x) => x.key === week) : undefined;
    if (b) box.current?.scrollTo({ left: b === blocks[0] && (view.width < 768 || fitAll >= 0.7) ? 0 : (b.left - frozenW) * zoom });
  }, [mode, week, blocks, frozenW, zoom]);

  // Chỉ vẽ các dòng và các kỳ đang nhìn thấy: 52 tuần x 23 cột x hơn 200 dòng thì vẽ hết sẽ rất chậm.
  const win = windowRange(seen.top, seen.height, ROW_H, positions.length);
  const drawn = blocks.filter((b) => b.left + b.w > seen.left + frozenW - STEP && b.left < seen.left + seen.width + STEP);
  const from = drawn.length ? blocks.indexOf(drawn[0]) : 0;
  const before = blocks.slice(0, from).reduce((s, b) => s + b.cols.length, 0);
  const after = blocks.slice(from + drawn.length).reduce((s, b) => s + b.cols.length, 0);
  const colCount = blocks.reduce((s, b) => s + b.cols.length, leads.length);
  const across = (Tag: 'th' | 'td', draw: (b: Block) => React.ReactNode) => (
    <>
      {before > 0 && <Tag aria-hidden colSpan={before} className={Tag === 'th' ? '!bg-white' : undefined} />}
      {drawn.map((b) => <React.Fragment key={b.key}>{draw(b)}</React.Fragment>)}
      {after > 0 && <Tag aria-hidden colSpan={after} className={Tag === 'th' ? '!bg-white' : undefined} />}
    </>
  );
  const stick = (i: number): React.CSSProperties | undefined => (offsets[i] === null ? undefined : { position: 'sticky', left: offsets[i]! });
  const front = (i: number, z: string) => (offsets[i] === null ? '' : z);

  const rangeOf = (b: Block) => (b.kind !== 'week' ? null : b.key === '0' ? isoWeekRange(year - 1, 53) : isoWeekRange(year, Number(b.key)));
  const spanOf = (r: { from: string; to: string }) => `(${r.from.slice(3) === r.to.slice(3) ? r.from.slice(0, 2) : r.from}-${r.to})`;
  const title = (b: Block) => {
    const planCols = b.cols.filter((c) => c.tone === 'plan').length, r = rangeOf(b);
    const cls = 'text-xs font-bold px-1.5 !text-left whitespace-nowrap overflow-clip';
    const text = (t: string) => <span className="sticky" style={{ left: frozenW + 6 }}>{t}</span>;
    const m = Number(b.key), last = new Date(Date.UTC(year, m, 0)).getUTCDate(), mm = b.key.padStart(2, '0');
    const name = r ? `Actual Week ${weekLabel(b.key)}` : b.kind === 'year' ? `Actual ${year} · 01/01 To 31/12` : `Actual ${mm}/${year} · 01/${mm} To ${last}/${mm}`;
    return (
      <>
        {r && <th colSpan={planCols} className={`${cls} ${GAP} !bg-sheet-blue !text-white`} data-no-i18n>{text(`Week ${weekLabel(b.key)} ${spanOf(r)}`)}</th>}
        <th colSpan={STAGES.length} className={`${cls} ${r ? '' : GAP} ${b.kind === 'year' ? '!bg-sheet-blue' : '!bg-sheet-green'} !text-white`} data-no-i18n>{text(name)}</th>
        <th aria-hidden colSpan={b.cols.length - planCols - STAGES.length} className="!bg-white" />
      </>
    );
  };
  const labelOf = (b: Block, c: Col) => {
    const r = rangeOf(b);
    if (r && ['status', 'needs', 'gap'].includes(c.key)) return <>{c.label}<br />{spanOf(r)}</>;
    return r && c.key === 'ob' ? `OB (W${weekLabel(b.key)})` : c.label;
  };
  // Các cột thông tin gộp thành một ô cao qua dòng Tổng; phần cố định và phần cuộn phải tách riêng để cuộn ngang không lệch.
  const leadRuns: { at: number; span: number }[] = [];
  leads.forEach((_, i) => {
    const last = leadRuns[leadRuns.length - 1];
    if (last && (offsets[i] === null) === (offsets[i - 1] === null)) last.span += 1;
    else leadRuns.push({ at: i, span: 1 });
  });
  const titleAt = (leadRuns.find((r) => offsets[r.at] !== null) ?? leadRuns[0]).at;
  /** Dòng % của Report Week: tỉ lệ chuẩn dưới Plan, tỉ lệ thực tế dưới Actual. */
  const percent = (b: Block, c: Col): string => {
    if (c.key === 'needs') return '%';
    const plan = STAGES.findIndex((k) => c.key === `plan_${k}`), act = STAGES.findIndex((k) => c.key === k);
    if (plan > 0) return p0(CONV_RATES[plan - 1]);
    const counts = totals.get(b.key)?.counts;
    return act > 0 && counts ? p0(convOf(counts)[act - 1]) : '';
  };
  const totalCells = new Map(drawn.map((b) => {
    const t = totals.get(b.key)!;
    return [b.key, { ...cellsOf(b, t.counts, t.needs, null), status: { text: 'Total' } } as Record<string, Cell>];
  }));

  const toggle = (label: string, on: boolean, set: (v: boolean) => void) => (
    <label className="inline-flex items-center gap-1"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span>{label}</span></label>
  );
  return (
    <>
      {bar && createPortal(<>
        {missed && missed.leads + missed.ob > 0 && (
          <span title="Hồ sơ có vùng, kho, vị trí không nằm trên bảng FFM nên không được tính vào báo cáo"><span>Ngoài bảng FFM cả năm:</span> <span data-no-i18n>{`Leads ${n0(missed.leads)} · OB ${n0(missed.ob)}`}</span></span>
        )}
        {toggle('PIC, Rank', showPic, setShowPic)}
        {mode === 'week' && toggle('Plan', showPlan, setShowPlan)}
      </>, bar)}
      <div ref={box} className={`${CARD} overflow-auto`}>
        <table data-sheet className="table-fixed border-separate border-spacing-0" style={{ width, zoom }}>
          <colgroup>
            {leads.map((c) => <col key={c.key} style={{ width: c.w }} />)}
            {blocks.map((b) => b.cols.map((c) => <col key={`${b.key}-${c.key}`} style={{ width: c.w }} />))}
          </colgroup>
          <thead className="sticky top-0 z-20">
            <tr style={{ height: ROW_H }}>
              {leadRuns.map((r) => (
                <th key={r.at} data-lead rowSpan={mode === 'week' ? 3 : 2} colSpan={r.span} style={stick(r.at)} data-no-i18n
                  className={`${front(r.at, 'z-30')} !bg-sheet-blue !text-sheet-title text-lg font-bold px-1.5 !text-left whitespace-nowrap overflow-hidden`}>
                  {r.at === titleAt ? `RECRUITMENT REPORT - BY DC & POSITION - ${mode === 'week' ? 'WEEKLY' : year}` : ''}
                </th>
              ))}
              {across('th', title)}
            </tr>
            <tr style={{ height: ROW_H }}>
              {across('th', (b) => b.cols.map((c, i) => {
                const text = totalCells.get(b.key)?.[c.key]?.text ?? '-';
                // Tỉ lệ chuyển đổi của dòng Tổng: Report Week nằm ở dòng % bên dưới, Report Month nằm ngay đây.
                const conv = c.tone === 'conv';
                return <th key={c.key} className={`${totalCell} ${i === 0 ? GAP : ''} ${conv ? (mode === 'week' ? '!bg-white' : NOTE) : `${headBg(b, c, 'total')} !text-white font-bold`}`} data-no-i18n>{conv && mode === 'week' ? '' : text}</th>;
              }))}
            </tr>
            {mode === 'week' && (
              <tr style={{ height: ROW_H }}>
                {across('th', (b) => b.cols.map((c, i) => {
                  const on = c.tone === 'plan' || c.tone === 'actual';
                  return <th key={c.key} className={`${totalCell} ${i === 0 ? GAP : ''} ${on ? NOTE : '!bg-white'}`} data-no-i18n>{on ? percent(b, c) : ''}</th>;
                }))}
              </tr>
            )}
            <tr>
              {leads.map((c, i) => (
                <th key={c.key} data-lead style={stick(i)} className={`${head} ${mode === 'week' ? '!bg-sheet-blue' : '!bg-sheet-royal'} !text-sheet-title ${front(i, 'z-30')}`}>
                  <span className="flex items-center justify-between gap-0.5">
                    <span className="flex-1 whitespace-normal">{c.label}</span>
                    <HeaderFilter label={c.label} options={() => columnOptions(list, active, c.key)} show={c.key === 'pic' ? pics.show : undefined} value={filters[c.key]} onChange={(v) => setFilters((f) => ({ ...f, [c.key]: v }))} />
                  </span>
                </th>
              ))}
              {across('th', (b) => b.cols.map((c, i) => (
                <th key={c.key} title={c.hint} className={`${head} ${headBg(b, c, 'label')} !text-white ${i === 0 ? GAP : ''}`} data-no-i18n>{labelOf(b, c)}</th>
              )))}
            </tr>
          </thead>
          <tbody>
            {win.before > 0 && <tr aria-hidden style={{ height: win.before }}><td colSpan={colCount} /></tr>}
            {positions.slice(win.from, win.to).map((p, i) => (
              <tr key={p.id ?? win.from + i} style={{ height: ROW_H }}>
                {leads.map((c, j) => {
                  const text = c.key === 'pic' ? pics.show(p.pic) : String(p[c.key] ?? '');
                  return <td key={c.key} style={stick(j)} title={text} className={`${cell} bg-white text-ink ${c.key === 'site' || c.key === 'position' ? 'font-semibold' : ''} ${front(j, 'z-[1]')}`} data-no-i18n>{text}</td>;
                })}
                {across('td', (b) => {
                  const cells = cellsOf(b, countOf(p, b), b.kind === 'week' ? needsOf(p, b.key) : 0, b.kind === 'week' ? String(p.weeks[b.key]?.status ?? '') : null);
                  return b.cols.map((c, j) => {
                    const x = cells[c.key], cls = x?.cls ?? '';
                    // Report Week căn phải các cột số như Sheet; %, Status và Report Month căn trái.
                    const right = mode === 'week' && c.key !== 'status' && c.key !== 'er_p' && c.tone !== 'conv';
                    return (
                      <td key={c.key} className={`${cell} ${right ? 'text-right' : 'text-left'} ${j === 0 || GROUP_START.has(c.key) ? LINE : ''} ${cls.includes('bg-') ? '' : 'bg-white'} ${/text-sheet/.test(cls) ? '' : 'text-ink'} ${cls}`} data-no-i18n>
                        {x?.pill ? <span className={`inline-block rounded-full px-2 leading-5 ${x.pill}`}>{x.text}</span> : x?.text ?? '-'}
                      </td>
                    );
                  });
                })}
              </tr>
            ))}
            {win.after > 0 && <tr aria-hidden style={{ height: win.after }}><td colSpan={colCount} /></tr>}
          </tbody>
        </table>
        {!positions.length && <div className="px-3 py-6 text-xs text-muted">Không có vị trí nào khớp bộ lọc.</div>}
      </div>
    </>
  );
};

// Report Week (sheet report-ver2) và Report Month (sheet report_bymonth) của tab FFM: phễu tuyển dụng theo kho và vị trí,
// các tuần hoặc các tháng xếp cạnh nhau, cột thông tin bên trái đứng yên. Chỉ đọc.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { frozenOffsets, windowRange } from '../../../shared/ffmGrid.ts';
import { isoWeekRange } from '../../../shared/ffmSummary.ts';
import { weekLabel, type FfmPosition } from '../../../shared/ffm.ts';
import type { PicNames } from '../../../shared/ffmPic.ts';
import { addCounts, CONV_RATES, convOf, ER_RATE, erRate, needsOf, noCounts, planOf, reportByLine, STAGES, yearCounts, type Counts, type ReportGroup } from '../../../shared/ffmReport.ts';
import { useFillHeight } from '../lib/useFillHeight.ts';

const ROW_H = 28;
/** Vị trí cuộn làm tròn theo bước này (px) để không vẽ lại ở từng điểm ảnh. */
const STEP = 120;
const snap = (n: number) => Math.max(0, Math.floor(n / STEP) * STEP);
const MONTHS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const STAGE_LABELS = ['Leads', 'R1', 'LU', 'SU', 'R2', 'OB'];

type Tone = 'plan' | 'actual' | 'rate';
const HEAD: Record<Tone, string> = { plan: '!bg-brand', actual: '!bg-steel-dark', rate: '!bg-brand-hover' };
interface Col { key: string; label: string; w: number; tone: Tone; hint?: string }
/** Một tuần, một tháng hoặc cả năm. */
interface Block { key: string; kind: 'week' | 'month' | 'year'; left: number; w: number; cols: Col[] }
interface Cell { text: string; cls?: string }
interface Lead { key: 'dept' | 'region' | 'site' | 'position' | 'pic' | 'rank'; label: string; w: number }

const HINT: Record<string, string> = {
  leads: 'Hồ sơ tạo trong kỳ', r1: 'Ngày R1 trong kỳ và Passed', lu: 'Có ngày R2 trong kỳ', su: 'Ngày R2 trong kỳ, Passed hoặc Failed',
  r2: 'Ngày R2 trong kỳ và Passed', ob: 'Ngày OB trong kỳ và Joined', inc: 'Ngày OB trong kỳ và Accepted', er: 'OB trong kỳ và hiện vẫn Active',
  er_p: 'ER / OB', er30: 'OB trong kỳ còn làm hoặc đã làm từ 30 ngày', er60: 'OB trong kỳ còn làm hoặc đã làm từ 60 ngày',
};
const CONV_HINT = ['R1 / Leads', 'LU / R1', 'SU / LU', 'R2 / SU', 'OB / R2'];
const colsOf = (kind: Block['kind'], plan: boolean): Col[] => [
  ...(kind === 'week' ? [
    { key: 'status', label: 'Status', w: 72, tone: 'plan' as const }, { key: 'needs', label: 'Needs', w: 54, tone: 'plan' as const },
    { key: 'gap', label: 'GAP/ Needs', w: 56, tone: 'plan' as const, hint: 'Needs trừ OB trong tuần' },
    ...(plan ? STAGES.map((k, i) => ({ key: `plan_${k}`, label: STAGE_LABELS[i], w: 48, tone: 'plan' as const, hint: 'Plan tính ngược từ Needs theo tỉ lệ chuẩn' })) : []),
  ] : []),
  ...STAGES.map((k, i) => ({ key: k as string, label: STAGE_LABELS[i], w: 52, tone: 'actual' as const, hint: HINT[k] })),
  { key: 'inc', label: 'INC', w: 44, tone: 'rate', hint: HINT.inc }, { key: 'er', label: 'ER', w: 44, tone: 'rate', hint: HINT.er },
  { key: 'er_p', label: '%ER', w: 50, tone: 'rate', hint: HINT.er_p },
  ...(kind === 'year' ? [{ key: 'er30', label: '%ER30', w: 116, tone: 'rate' as const, hint: HINT.er30 }, { key: 'er60', label: '%ER60', w: 116, tone: 'rate' as const, hint: HINT.er60 }] : []),
  ...CONV_RATES.map((_, i) => ({ key: `conv_${i}`, label: STAGE_LABELS[i + 1], w: 50, tone: 'rate' as const, hint: CONV_HINT[i] })),
];

const n0 = (v: number | null) => (!v ? '-' : v < 0 ? `(${Math.round(-v).toLocaleString('en-US')})` : Math.round(v).toLocaleString('en-US'));
const p0 = (v: number | null) => (!v ? '-' : `${Math.round(v * 100)}%`);
const rate = (v: number | null, min: number): Cell => ({ text: p0(v), cls: v && v < min ? '!text-bad font-semibold' : '' });

/** Các ô của một dòng trong một kỳ. counts = null: máy chủ chưa đếm được. */
function cellsOf(b: Block, counts: Counts | null, needs: number, status: string | null): Record<string, Cell> {
  const out: Record<string, Cell> = {};
  if (b.kind === 'week') {
    out.status = { text: status || '-', cls: /critical/i.test(status ?? '') ? '!text-bad font-semibold' : /urgent/i.test(status ?? '') ? '!text-warn font-semibold' : '!text-muted' };
    out.needs = { text: n0(needs), cls: 'bg-ice font-semibold' };
    const gap = counts && needs - counts.ob;
    out.gap = { text: n0(gap), cls: gap && gap > 0 ? '!text-bad font-semibold' : '' };
    planOf(needs).forEach((v, i) => { out[`plan_${STAGES[i]}`] = { text: n0(v), cls: '!text-muted' }; });
  }
  if (!counts) return out;
  for (const k of STAGES) out[k] = { text: n0(counts[k]), cls: (k === 'ob' || k === 'r2') && counts[k] ? '!text-good font-semibold' : '' };
  out.inc = { text: n0(counts.inc) };
  out.er = { text: n0(counts.er) };
  out.er_p = rate(erRate(counts), ER_RATE);
  for (const k of ['er30', 'er60'] as const) {
    const v = erRate(counts, k);
    out[k] = v === null ? { text: '-' } : { text: `${Math.round(v * 100)}% (${counts[k]}/${counts.ob})`, cls: v < ER_RATE ? '!text-bad font-semibold' : '' };
  }
  // Như Sheet: tuần không có Needs thì không xét tỉ lệ chuyển đổi.
  if (b.kind !== 'week' || needs > 0) convOf(counts).forEach((v, i) => { out[`conv_${i}`] = rate(v, CONV_RATES[i]); });
  return out;
}

const td = 'px-1.5 text-xs tabular-nums whitespace-nowrap overflow-hidden text-ellipsis border-b border-r border-line';
const th = 'px-1 text-xs text-white whitespace-normal leading-tight border-b border-r !border-line-strong';
const totalTh = '!bg-white text-xs font-bold tabular-nums whitespace-nowrap border-b border-r !border-line-strong px-1.5 text-right';
const FIRST = 'border-l-2 !border-l-steel';

export const FfmReport: React.FC<{
  mode: 'week' | 'month'; positions: FfmPosition[]; all: FfmPosition[]; groups: ReportGroup[] | null;
  year: number; week: string | null; weeks: string[]; hasUnit: boolean; pics: PicNames; bar: HTMLElement | null;
}> = ({ mode, positions, all, groups, year, week, weeks, hasUnit, pics, bar }) => {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, left: 0, height: 600, width: 1200 });
  const [showPic, setShowPic] = useState(true);
  const [showPlan, setShowPlan] = useState(true);

  const leads = useMemo<Lead[]>(() => [
    { key: 'dept', label: hasUnit ? 'Unit' : 'Dept', w: 104 }, { key: 'region', label: 'Region', w: 80 },
    { key: 'site', label: hasUnit ? 'Site' : 'Unit', w: 148 }, { key: 'position', label: 'Position', w: 216 },
    ...(showPic ? [{ key: 'pic' as const, label: 'PIC', w: 92 }, { key: 'rank' as const, label: 'Rank', w: 52 }] : []),
  ], [hasUnit, showPic]);
  const leadW = leads.reduce((s, c) => s + c.w, 0);
  // Đủ chỗ thì cố định cả PIC, Rank; chật thì tới Position; rất hẹp thì frozenOffsets chỉ giữ Position.
  const offsets = frozenOffsets(leads, new Set((leadW <= view.width * 0.6 ? leads : leads.slice(0, 4)).map((c) => c.key)), view.width);
  const frozenW = leads.reduce((s, c, i) => s + (offsets[i] === null ? 0 : c.w), 0);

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
    if (b) box.current?.scrollTo({ left: b.left - frozenW });
  }, [mode, week, blocks, frozenW]);

  // Chỉ vẽ các dòng và các kỳ đang nhìn thấy: 52 tuần x 23 cột x hơn 200 dòng thì vẽ hết sẽ rất chậm.
  const win = windowRange(view.top, view.height + STEP, ROW_H, positions.length);
  const drawn = blocks.filter((b) => b.left + b.w > view.left + frozenW - STEP && b.left < view.left + view.width + STEP * 2);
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

  const title = (b: Block) => {
    const planCols = b.cols.filter((c) => c.tone === 'plan').length;
    const r = b.kind === 'week' ? (b.key === '0' ? isoWeekRange(year - 1, 53) : isoWeekRange(year, Number(b.key))) : null;
    const name = b.kind === 'year' ? `Actual ${year}` : b.kind === 'month' ? `Actual ${b.key.padStart(2, '0')}/${year}` : `Actual Week ${weekLabel(b.key)}`;
    return (
      <>
        {r && <th colSpan={planCols} className={`${th} ${HEAD.plan} !text-left font-bold ${FIRST}`} data-no-i18n>{`Week ${weekLabel(b.key)} (${r.from}–${r.to})`}</th>}
        <th colSpan={b.cols.length - planCols} className={`${th} ${HEAD.actual} !text-left font-bold ${r ? '' : FIRST}`} data-no-i18n>{name}</th>
      </>
    );
  };
  /** Dòng % của Report Week: tỉ lệ chuẩn dưới Plan, tỉ lệ thực tế dưới Actual. */
  const percent = (b: Block, c: Col): Cell => {
    const plan = STAGES.findIndex((k) => c.key === `plan_${k}`), act = STAGES.findIndex((k) => c.key === k);
    if (plan > 0) return { text: p0(CONV_RATES[plan - 1]) };
    const counts = totals.get(b.key)?.counts;
    return act > 0 && counts ? rate(convOf(counts)[act - 1], CONV_RATES[act - 1]) : { text: '' };
  };
  const totalCells = new Map(drawn.map((b) => {
    const t = totals.get(b.key)!;
    return [b.key, { ...cellsOf(b, t.counts, t.needs, null), status: { text: '' } } as Record<string, Cell>];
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
      <div ref={box} className="overflow-auto rounded-lg border border-line-strong bg-white">
        <table data-sheet className="table-fixed border-separate border-spacing-0" style={{ width }}>
          <colgroup>
            {leads.map((c) => <col key={c.key} style={{ width: c.w }} />)}
            {blocks.map((b) => b.cols.map((c) => <col key={`${b.key}-${c.key}`} style={{ width: c.w }} />))}
          </colgroup>
          <thead className="sticky top-0 z-20">
            <tr className="h-7">
              {leads.map((c, i) => <th key={c.key} style={stick(i)} className={`${th} !bg-brand !border-r-brand ${front(i, 'z-30')}`} />)}
              {across('th', title)}
            </tr>
            <tr className="h-7">
              {leads.map((c, i) => <th key={c.key} style={stick(i)} className={`${totalTh} !text-brand-dark !text-left ${front(i, 'z-30')}`}>{i === 0 ? 'Total' : ''}</th>)}
              {across('th', (b) => b.cols.map((c, i) => {
                const x = totalCells.get(b.key)?.[c.key];
                return <th key={c.key} className={`${totalTh} ${i === 0 ? FIRST : ''} ${x?.cls?.includes('text-bad') ? '!text-bad' : '!text-brand-dark'}`} data-no-i18n>{x?.text ?? '-'}</th>;
              }))}
            </tr>
            {mode === 'week' && (
              <tr className="h-6">
                {leads.map((c, i) => <th key={c.key} style={stick(i)} className={`${totalTh} !text-brand-dark !text-left ${front(i, 'z-30')}`}>{i === 0 ? '%' : ''}</th>)}
                {across('th', (b) => b.cols.map((c, i) => {
                  const x = percent(b, c);
                  return <th key={c.key} className={`${totalTh} !font-medium ${i === 0 ? FIRST : ''} ${x.cls ? '!text-bad' : '!text-brand-dark'}`} data-no-i18n>{x.text}</th>;
                }))}
              </tr>
            )}
            <tr className="h-9">
              {leads.map((c, i) => <th key={c.key} style={stick(i)} className={`${th} !bg-brand font-bold text-center ${front(i, 'z-30')}`}>{c.label}</th>)}
              {across('th', (b) => b.cols.map((c, i) => <th key={c.key} title={c.hint} className={`${th} ${HEAD[c.tone]} font-semibold text-center ${i === 0 ? FIRST : ''}`}>{c.label}</th>))}
            </tr>
          </thead>
          <tbody>
            {win.before > 0 && <tr aria-hidden style={{ height: win.before }}><td colSpan={colCount} /></tr>}
            {positions.slice(win.from, win.to).map((p, i) => (
              <tr key={p.id ?? win.from + i} style={{ height: ROW_H }} className="group">
                {leads.map((c, j) => {
                  const text = c.key === 'pic' ? pics.show(p.pic) : String(p[c.key] ?? '');
                  return <td key={c.key} style={stick(j)} title={text} className={`${td} bg-white text-ink group-hover:bg-ice ${front(j, 'z-10')}`} data-no-i18n>{text}</td>;
                })}
                {across('td', (b) => {
                  const cells = cellsOf(b, countOf(p, b), b.kind === 'week' ? needsOf(p, b.key) : 0, b.kind === 'week' ? String(p.weeks[b.key]?.status ?? '') : null);
                  return b.cols.map((c, j) => (
                    <td key={c.key} className={`${td} text-ink group-hover:bg-ice ${c.key === 'status' ? '' : 'text-right'} ${j === 0 ? FIRST : ''} ${cells[c.key]?.cls ?? ''}`} data-no-i18n>{cells[c.key]?.text ?? '-'}</td>
                  ));
                })}
              </tr>
            ))}
            {win.after > 0 && <tr aria-hidden style={{ height: win.after }}><td colSpan={colCount} /></tr>}
          </tbody>
        </table>
        {!positions.length && <div className="p-4 text-sm text-muted">Không có vị trí nào khớp bộ lọc.</div>}
      </div>
    </>
  );
};

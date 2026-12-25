// Bảng dựng theo mẫu Sheet FFM_summary / rpv2: vài cột đầu cố định, mỗi tuần (tháng) một cụm cột, dòng tổng tô màu như Sheet.
import React, { useEffect, useRef } from 'react';
import type { ffmTone } from '../../../shared/ffm.ts';

export type SheetTone = ReturnType<typeof ffmTone>;
export const toneClass: Record<SheetTone, string> = {
  bad: 'text-bad font-bold', warn: 'text-warn font-bold', good: 'text-good font-bold', none: 'text-slate-500',
};

/** onOpen: bấm ô để xem các dòng tạo ra số đó. */
export interface SheetCell { text: string; tone?: SheetTone; onOpen?: () => void; label?: string }
/** Ô cột đầu: chữ thường, gộp nhiều cột (span), hoặc tự vẽ <td> (ô sửa được). */
export type SheetLead =
  | { text: React.ReactNode; span?: number }
  | { render: (className: string, style: React.CSSProperties) => React.ReactNode };
export type SheetRow =
  | { key: string; kind: 'gap' }
  | { key: string; kind: 'data' | 'region' | 'dept' | 'grand'; lead: SheetLead[]; periods: SheetCell[][]; tail?: string };

const ROW = {
  data: 'bg-white text-ink',
  region: 'bg-tint text-brand',
  dept: 'bg-brand-dark text-white',
  grand: 'bg-charcoal text-white',
};
const HEAD = 'bg-brand-dark text-white font-bold text-left whitespace-nowrap';
// Ô phần trăm ở dòng tổng cỡ lớn hơn và đậm, giống Sheet.
const CELL = 'px-2 py-1 text-sm tabular-nums whitespace-nowrap border-b border-r border-slate-200';

export function FfmSheetTable({ title, cols, periods, subCols, rows, tailHead }: {
  title: string;
  cols: { head: string; width: number }[];
  periods: { key: string | number; band: string }[];
  subCols: readonly string[];
  rows: SheetRow[];
  tailHead?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const last = periods.length ? periods[periods.length - 1].key : '';
  // Cuộn sẵn tới tuần/tháng mới nhất (bên phải).
  useEffect(() => { if (box.current) box.current.scrollLeft = box.current.scrollWidth; }, [last, periods.length]);

  const frozen = (i: number, span = 1): React.CSSProperties => {
    const left = cols.slice(0, i).reduce((s, c) => s + c.width, 0);
    const width = cols.slice(i, i + span).reduce((s, c) => s + c.width, 0);
    return { left, width, minWidth: width, maxWidth: width };
  };

  return (
    <div ref={box} className="bg-white border border-line rounded-xl shadow-sm overflow-auto">
      <table className="min-w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th className={`${CELL} ${HEAD} sticky z-[2]`} style={frozen(0, cols.length)} colSpan={cols.length}>{title}</th>
            {periods.map((p) => <th key={p.key} className={`${CELL} ${HEAD} border-l-4 border-l-white`} colSpan={subCols.length}>{p.band}</th>)}
            {tailHead && <th className={`${CELL} ${HEAD} border-l-4 border-l-white`} rowSpan={2}>{tailHead}</th>}
          </tr>
          <tr>
            {cols.map((c, i) => <th key={c.head} className={`${CELL} ${HEAD} sticky z-[2]`} style={frozen(i)}>{c.head}</th>)}
            {periods.flatMap((p) => subCols.map((c, i) => (
              <th key={`${p.key}-${c}`} className={`${CELL} ${HEAD} ${i === 0 ? 'border-l-4 border-l-white' : ''}`}>{c}</th>
            )))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            if (r.kind === 'gap') return <tr key={r.key}><td className="h-2" colSpan={cols.length + periods.length * subCols.length + (tailHead ? 1 : 0)} /></tr>;
            const bg = ROW[r.kind];
            let col = 0;
            return (
              <tr key={r.key}>
                {r.lead.map((l, j) => {
                  const i = col;
                  const span = 'span' in l ? l.span ?? 1 : 1;
                  col += span;
                  const cls = `${CELL} ${bg} sticky z-[1] overflow-hidden text-ellipsis ${j === 0 || r.kind !== 'data' ? 'font-bold' : ''}`;
                  if ('render' in l) return <React.Fragment key={i}>{l.render(cls, frozen(i))}</React.Fragment>;
                  return <td key={i} className={cls} style={frozen(i, span)} colSpan={span}>{l.text}</td>;
                })}
                {r.periods.flatMap((cells, p) => cells.map((c, i) => (
                  // Ô phần trăm nền trắng, chữ màu theo ngưỡng, kể cả trên dòng tổng (giống Sheet).
                  <td key={`${p}-${i}`}
                    className={`${CELL} ${c.tone ? `bg-white ${toneClass[c.tone]}` : bg} ${c.tone && (r.kind === 'dept' || r.kind === 'grand') ? 'text-base font-bold' : ''} ${i === 0 ? 'border-l-4 border-l-white' : ''}`}>{c.onOpen ? <button type="button" className="underline-offset-2 hover:underline" onClick={c.onOpen} aria-label={c.label}>{c.text}</button> : c.text}</td>
                )))}
                {tailHead && <td className={`${CELL} ${bg} border-l-4 border-l-white`}>{r.tail}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Bảng dựng theo mẫu Sheet FFM_summary / rpv2: vài cột đầu cố định, mỗi tuần (tháng) một cụm cột, dòng tổng tô màu như Sheet.
import React, { useEffect, useRef } from 'react';
import type { ffmTone } from '../../../shared/ffm.ts';

export type SheetTone = ReturnType<typeof ffmTone>;
export const toneClass: Record<SheetTone, string> = {
  bad: 'text-[#CC0000] font-bold', warn: 'text-[#FF6D01] font-bold', good: 'text-[#34A853] font-bold', none: 'text-slate-500',
};

export interface SheetCell { text: string; tone?: SheetTone }
/** Ô cột đầu: chữ thường, gộp nhiều cột (span), hoặc tự vẽ <td> (ô sửa được). */
export type SheetLead =
  | { text: React.ReactNode; span?: number }
  | { render: (className: string, style: React.CSSProperties) => React.ReactNode };
export type SheetRow =
  | { key: string; kind: 'gap' }
  | { key: string; kind: 'data' | 'region' | 'dept' | 'grand'; lead: SheetLead[]; periods: SheetCell[][]; tail?: string };

const ROW = {
  data: 'bg-white text-black',
  region: 'bg-[#CFE2F3] text-[#1C4587]',
  dept: 'bg-[#073763] text-white',
  grand: 'bg-black text-white',
};
const HEAD = 'bg-[#073763] text-white font-bold text-left whitespace-nowrap';
// Sheet dùng Montserrat cỡ 10pt (≈13px); ô phần trăm ở dòng tổng cỡ 12pt (≈16px) đậm.
const CELL = 'px-2 py-1 text-[13px] font-[Montserrat,sans-serif] whitespace-nowrap border-b border-r border-slate-200';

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
    <div ref={box} className="bg-white border border-[#E6EAF1] rounded-xl shadow-sm overflow-auto">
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
                    className={`${CELL} ${c.tone ? `bg-white ${toneClass[c.tone]}` : bg} ${c.tone && (r.kind === 'dept' || r.kind === 'grand') ? 'text-base font-bold' : ''} ${i === 0 ? 'border-l-4 border-l-white' : ''}`}>{c.text}</td>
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

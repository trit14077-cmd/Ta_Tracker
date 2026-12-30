// Phần dùng chung trong ngăn chi tiết của FFM Week và FFM Month: ô số, biểu đồ FFM/RQ, danh sách dòng con, bảng vị trí.
import React from 'react';
import { bandOf, type BoardRow, type PositionLine } from '../../../shared/ffmReview.ts';
import { totalNeeds } from '../../../shared/targetSplit.ts';
import type { FfmPosition } from '../../../shared/ffm.ts';
import { rowAction } from './ui.tsx';
import { BAND_TEXT, fmtP, GapTd, NumTd, PctTd, ROW_BG, StatusPill, TD, TH } from './FfmBoardParts.tsx';

export type Er = Map<number, Record<string, number>> | null;
/** ER cộng từ các dòng vị trí; null khi máy chủ chưa có số. */
export const erOf = (er: Er, list: FfmPosition[], w: string): number | null => (er ? list.reduce((s, p) => s + (p.id === undefined ? 0 : er.get(p.id)?.[w] ?? 0), 0) : null);
export const sumField = (list: FfmPosition[], w: string, f: 'incoming') => list.reduce((s, p) => s + (Number(p.weeks[w]?.[f]) || 0), 0);

export const DrawerSection: React.FC<{ title: React.ReactNode; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-1.5"><h4 className="text-sm font-bold text-brand-dark">{title}</h4>{children}</section>
);
export const Kpis: React.FC<{ items: [React.ReactNode, React.ReactNode][] }> = ({ items }) => (
  <div className="grid grid-cols-3 gap-x-4 gap-y-3 sm:grid-cols-6">
    {items.map(([k, x], i) => <div key={i}><div className="text-xs text-muted">{k}</div><div className="text-lg font-bold tabular-nums" data-no-i18n>{x}</div></div>)}
  </div>
);

const FILL = { bad: 'bg-bad-fill', warn: 'bg-warn-fill', good: 'bg-good-fill', none: 'bg-line' };
/** Cột FFM/RQ theo kỳ. Trục không bắt đầu từ 0 để thấy được chênh vài phần trăm, nên luôn ghi mốc dưới biểu đồ. */
export const TrendBars: React.FC<{ items: { key: string; label: React.ReactNode; v: number | null; on?: boolean }[] }> = ({ items }) => {
  const vs = items.flatMap((x) => (x.v === null ? [] : [x.v]));
  if (!vs.length) return null;
  const base = Math.max(0, Math.min(0.7, Math.floor((Math.min(...vs) - 0.05) * 10) / 10)), top = Math.max(1, ...vs);
  return (
    <div className="overflow-x-auto">
      <div className="flex min-w-[420px] items-end gap-1.5 border-b border-line-strong">
        {items.map((x) => (
          <div key={x.key} className="flex-1 text-center">
            <div className={`text-xs font-semibold ${BAND_TEXT[bandOf(x.v)]}`} data-no-i18n>{fmtP(x.v)}</div>
            <div className={`mx-auto max-w-14 rounded-t ${FILL[bandOf(x.v)]}`} style={{ height: x.v === null ? 0 : Math.max(2, Math.round(((x.v - base) / (top - base)) * 96)) }} />
          </div>
        ))}
      </div>
      <div className="flex min-w-[420px] gap-1.5 pt-1">{items.map((x) => <div key={x.key} className={`flex-1 text-center text-xs ${x.on ? 'font-bold text-ink' : 'text-muted'}`}>{x.label}</div>)}</div>
      {base > 0 && <p className="mt-1 text-xs text-muted"><span>Trục bắt đầu từ</span> <span data-no-i18n>{fmtP(base)}</span></p>}
    </div>
  );
};

/** Các dòng cấp dưới của khối hoặc vùng; bấm để xem tiếp. */
export const KidTable: React.FC<{ items: { id: string; name: string; request: number | null; actual: number | null; ffmRq: number | null }[]; onOpen: (id: string) => void }> = ({ items, onOpen }) => (
  <div className="overflow-x-auto rounded-lg border border-line">
    <table className="head-light w-full border-separate border-spacing-0">
      <thead><tr><th className={`${TH} text-left`} data-no-i18n>Dept / Region / DC</th>{['Request', 'Actual', 'GAP', 'FFM/RQ'].map((h) => <th key={h} className={`${TH} text-right`} data-no-i18n>{h}</th>)}</tr></thead>
      <tbody>{items.map((x) => (
        <tr key={x.id} {...rowAction(() => onOpen(x.id))} className="cursor-pointer bg-white hover:bg-ice">
          <td className={`${TD} font-semibold text-brand`} data-no-i18n>{x.name}</td><NumTd v={x.request} /><NumTd v={x.actual} />
          <GapTd v={x.request === null || x.actual === null ? null : x.request - x.actual} /><PctTd v={x.ffmRq} />
        </tr>
      ))}</tbody>
    </table>
  </div>
);

const POS_HEADS = ['AP', 'Request', 'Actual', 'OB', 'ER', 'Churn', 'GAP', 'FFM/AP', 'FFM/RQ', 'Needs', 'Incoming'];
export const PositionTable: React.FC<{ lines: PositionLine[]; total?: BoardRow; week: string; er: Er; showPic: (code: string) => string; onOpen?: (x: PositionLine) => void }> = ({ lines, total, week, er, showPic, onOpen }) => (
  <div className="overflow-x-auto rounded-lg border border-line">
    <table className="head-light w-full border-separate border-spacing-0">
      <thead><tr><th className={`${TH} text-left`}>Vị trí</th>{POS_HEADS.map((h) => <th key={h} className={`${TH} text-right`} data-no-i18n>{h}</th>)}<th className={`${TH} text-left`} data-no-i18n>Status</th><th className={`${TH} text-left`} data-no-i18n>TA</th></tr></thead>
      <tbody>
        {lines.map((x, i) => (
          <tr key={x.p.id ?? i} {...(onOpen ? rowAction(() => onOpen(x)) : {})} className={`bg-white ${onOpen ? 'cursor-pointer hover:bg-ice' : ''}`}>
            <td className={`${TD} min-w-44 !whitespace-normal`} data-no-i18n>{x.p.position}{x.p.rank ? <span className="text-muted"> · {x.p.rank}</span> : null}</td>
            <NumTd v={x.p.ap} /><NumTd v={x.t.request} /><NumTd v={x.t.actual} /><NumTd v={x.t.ob} /><NumTd v={erOf(er, [x.p], week)} /><NumTd v={x.t.attrition} />
            <GapTd v={x.t.gap} /><PctTd v={x.t.ffmAp} /><PctTd v={x.t.ffmRq} />
            <NumTd v={totalNeeds([x.p], Number(week))} /><NumTd v={sumField([x.p], week, 'incoming')} />
            <td className={TD}><StatusPill status={x.status} /></td><td className={TD} data-no-i18n>{x.p.pic ? showPic(x.p.pic) : '-'}</td>
          </tr>
        ))}
        {total && (
          <tr className={ROW_BG.dept}>
            <td className={TD} data-no-i18n>Total</td>
            <NumTd v={total.ap} /><NumTd v={total.byWeek[week].request} /><NumTd v={total.byWeek[week].actual} /><NumTd v={total.byWeek[week].ob} /><NumTd v={erOf(er, total.list, week)} /><NumTd v={total.byWeek[week].attrition} />
            <GapTd v={total.byWeek[week].gap} /><PctTd v={total.byWeek[week].ffmAp} /><PctTd v={total.byWeek[week].ffmRq} />
            <NumTd v={totalNeeds(total.list, Number(week))} /><NumTd v={sumField(total.list, week, 'incoming')} /><td className={TD} /><td className={TD} />
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

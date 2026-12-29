// Phần dùng chung của FFM Week và FFM Month: cách ghi số, màu, ô bảng như tab Fulfillment của Dashboard Apps Script.
import React from 'react';
import { bandOf, diffPct, weekNo, weekSpan, type Band } from '../../../shared/ffmReview.ts';

/** 0 hoặc trống là "-", tối đa 1 số lẻ. */
export const fmtN = (v: number | null | undefined) => (!v ? '-' : v.toLocaleString('vi-VN', { maximumFractionDigits: 1 }));
export const fmtP = (v: number | null | undefined) => (!v ? '-' : `${Math.round(v * 100)}%`);
export const signed = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtN(Math.abs(d))}`;
export const weekTitle = (year: number, w: string) => `W${weekNo(w)}(${weekSpan(year, w)})`;
export const BAND_TEXT: Record<Band, string> = { bad: 'text-bad', warn: 'text-warn', good: 'text-good', none: 'text-muted' };
const BAND_PILL: Record<Exclude<Band, 'none'>, [string, string]> = {
  bad: ['bg-bad-soft text-bad', 'Báo động'], warn: ['bg-warn-soft text-warn', 'Cần chú ý'], good: ['bg-good-soft text-good', 'Đúng tiến độ'],
};

export const Pct: React.FC<{ v: number | null }> = ({ v }) => <b className={BAND_TEXT[bandOf(v)]} data-no-i18n>{fmtP(v)}</b>;
export const BandPill: React.FC<{ v: number | null }> = ({ v }) => {
  const b = bandOf(v);
  return b === 'none' ? null : <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${BAND_PILL[b][0]}`}>{BAND_PILL[b][1]}</span>;
};
export const Delta: React.FC<{ d: number | null; empty?: string }> = ({ d, empty = '' }) => (
  !d ? <>{empty}</> : <span className={`whitespace-nowrap font-semibold ${d > 0 ? 'text-good' : 'text-bad'}`} data-no-i18n>{d > 0 ? '▲' : '▼'} {Math.abs(d)}%</span>
);
export const StatusPill: React.FC<{ status: string }> = ({ status }) => (
  !status ? <>-</> : <span data-no-i18n className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${/critical/i.test(status) ? 'bg-bad-soft text-bad' : /urgent/i.test(status) ? 'bg-warn-soft text-warn' : 'bg-slate-100 text-slate-600'}`}>{status}</span>
);
export const Legend: React.FC = () => (
  <span className="text-xs text-muted">
    <span data-no-i18n>FFM/RQ: </span><b className="text-bad">Báo động</b><span data-no-i18n> &lt;90% · </span><b className="text-warn">Cần chú ý</b><span data-no-i18n> 90–95% · </span><b className="text-good">Đúng tiến độ</b><span data-no-i18n> &gt;95%</span>
  </span>
);

/* ---------- Bảng ---------- */
export type RowKind = 'site' | 'region' | 'dept' | 'grand';
export const ROW_BG: Record<RowKind, string> = {
  site: 'bg-white text-ink hover:bg-ice', region: 'bg-white text-ink font-semibold hover:bg-ice',
  dept: 'bg-tint text-brand-dark font-bold', grand: 'bg-white text-ink font-bold',
};
export const TH = 'border-b border-line-strong bg-white px-2 py-2 text-xs font-semibold text-muted whitespace-nowrap';
export const TD = 'border-b border-line px-2 py-2 text-[13px] tabular-nums whitespace-nowrap';
/** Kỳ đang chọn (tuần đang xem, cột Hiện tại). */
export const ON = 'bg-brand/5';
/** Vạch ngăn giữa hai tuần hoặc hai tháng. */
export const SPLIT = 'border-l border-l-line-strong';
export const PctTd: React.FC<{ v: number | null; className?: string }> = ({ v, className = '' }) => (
  <td className={`${TD} text-right font-bold ${BAND_TEXT[bandOf(v)]} ${className}`} data-no-i18n>{fmtP(v)}</td>
);
export const NumTd: React.FC<{ v: number | null | undefined; className?: string }> = ({ v, className = '' }) => <td className={`${TD} text-right ${className}`} data-no-i18n>{fmtN(v)}</td>;
export const GapTd: React.FC<{ v: number | null; className?: string }> = ({ v, className = '' }) => (
  <td className={`${TD} text-right ${v && v > 0 ? 'font-bold text-bad' : ''} ${className}`} data-no-i18n>{fmtN(v)}</td>
);
export const DeltaTd: React.FC<{ a: number | null; b: number | null | undefined; className?: string }> = ({ a, b, className = '' }) => (
  <td className={`${TD} text-right ${className}`}><Delta d={diffPct(a, b)} empty="-" /></td>
);

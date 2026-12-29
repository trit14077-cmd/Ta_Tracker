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
export const ROW_BG: Record<RowKind, string> = { site: 'bg-white text-ink', region: 'bg-slate-200 text-ink font-bold', dept: 'bg-brand text-white font-bold', grand: 'bg-brand-dark text-white font-bold' };
export const TH = 'border-b border-r border-white/20 bg-brand-dark px-2 py-1.5 text-xs font-semibold text-white whitespace-nowrap';
export const TD = 'border-b border-r border-line px-2 py-1 text-[13px] tabular-nums whitespace-nowrap';
const strong = (k: RowKind) => k === 'dept' || k === 'grand';
/** Ô có màu theo ngưỡng; trên dòng nền xanh thì lót nền trắng để vẫn đọc được màu. */
export const PctTd: React.FC<{ v: number | null; kind: RowKind; className?: string }> = ({ v, kind, className = '' }) => (
  <td className={`${TD} text-right font-bold ${BAND_TEXT[bandOf(v)]} ${strong(kind) ? 'bg-white' : ''} ${className}`} data-no-i18n>{fmtP(v)}</td>
);
export const NumTd: React.FC<{ v: number | null | undefined; className?: string }> = ({ v, className = '' }) => <td className={`${TD} text-right ${className}`} data-no-i18n>{fmtN(v)}</td>;
export const GapTd: React.FC<{ v: number | null; kind: RowKind }> = ({ v, kind }) => (
  <td className={`${TD} text-right ${v && v > 0 ? `font-bold text-bad ${strong(kind) ? 'bg-white' : ''}` : ''}`} data-no-i18n>{fmtN(v)}</td>
);
export const DeltaTd: React.FC<{ a: number | null; b: number | null | undefined; kind: RowKind; className?: string }> = ({ a, b, kind, className = '' }) => {
  const d = diffPct(a, b);
  return <td className={`${TD} text-right ${d && strong(kind) ? 'bg-white' : ''} ${className}`}><Delta d={d} empty="-" /></td>;
};
export const BoardCard: React.FC<{ title: React.ReactNode; children: React.ReactNode }> = ({ title, children }) => (
  <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-white">
    <h3 className="border-b border-line px-3 py-2 text-sm font-bold text-brand" data-no-i18n>{title}</h3>
    {children}
  </div>
);

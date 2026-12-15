// Khung bảng và vài kiểu dùng chung cho các tab trên trang hub của DC.
import React from 'react';
import { TH } from './ui.tsx';

export const card = 'bg-white border border-slate-200 rounded-xl';
export const td = 'px-3 py-2 border-t border-slate-100';
export const num = `${td} text-right tabular-nums`;
export const todayVn = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
export const viDate = (d: string | null) => (d ? d.split('-').reverse().join('/') : '—');

export const Table: React.FC<{ head: string[]; empty: string; children: React.ReactNode[] }> = ({ head, empty, children }) => (
  <div className={`${card} overflow-x-auto`}>
    <table className="w-full text-xs">
      <thead><tr>{head.map((h, i) => <th key={i} className={`${TH} px-3`}>{h}</th>)}</tr></thead>
      <tbody>{children.length ? children : <tr><td className={`${td} text-slate-500`} colSpan={head.length}>{empty}</td></tr>}</tbody>
    </table>
  </div>
);

export const Boxes: React.FC<{ items: [string, number | string][] }> = ({ items }) => (
  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
    {items.map(([label, n]) => (
      <div key={label} className={`${card} p-3`}>
        <div className="text-xs text-slate-500">{label}</div>
        <div className="text-2xl font-bold tabular-nums">{n}</div>
      </div>
    ))}
  </div>
);

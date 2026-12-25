// Biểu đồ FFM của một kho: Request và Actual End theo tuần.
import React from 'react';
import { isoWeek, weeksWithActuals, type FfmPosition } from '../../../shared/ffm.ts';
import { weekSeries } from '../../../shared/dcHub.ts';
import { card } from './HubTable.tsx';

const W = 720, H = 220, L = 36, R = 12, T = 14, B = 26;
const LINES = [
  { key: 'request', label: 'Request', color: '#64707F' },
  { key: 'actual', label: 'Actual End', color: '#00447C' },
] as const;

export const FfmChart: React.FC<{ positions: FfmPosition[] }> = ({ positions }) => {
  const current = isoWeek(new Date());
  const weeks = weeksWithActuals(positions).filter((w) => Number(w) <= current).sort((a, b) => Number(a) - Number(b)).slice(-12);
  if (weeks.length < 2) return null;
  const data = weekSeries(positions, weeks);
  const max = Math.max(1, ...data.flatMap((d) => [d.request, d.actual]));
  const x = (i: number) => L + (i * (W - L - R)) / (weeks.length - 1);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  return (
    <div className={`${card} p-3`}>
      <div className="flex gap-4 text-xs text-slate-600 mb-1">
        {LINES.map((l) => (
          <span key={l.key} className="inline-flex items-center gap-1.5"><span className="inline-block w-4 h-0.5" style={{ background: l.color }} />{l.label}</span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="FFM">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="#E5EAF0" />
            <text x={L - 6} y={y(max * f) + 3} textAnchor="end" fontSize="10" fill="#64707F">{Math.round(max * f)}</text>
          </g>
        ))}
        {data.map((d, i) => <text key={d.week} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#64707F">{`W${d.week}`}</text>)}
        {LINES.map((l) => (
          <g key={l.key}>
            <polyline fill="none" stroke={l.color} strokeWidth="2" strokeLinejoin="round" points={data.map((d, i) => `${x(i)},${y(d[l.key])}`).join(' ')} />
            {data.map((d, i) => <circle key={d.week} cx={x(i)} cy={y(d[l.key])} r="3" fill={l.color}><title>{`W${d.week} · ${l.label}: ${d[l.key]}`}</title></circle>)}
          </g>
        ))}
      </svg>
    </div>
  );
};

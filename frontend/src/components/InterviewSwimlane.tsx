// Sơ đồ swimlane của tab Interview Flow: chỉ vẽ SVG từ SwimlaneLayout (shared/interviewSwimlane.ts), không có logic nghiệp vụ.
import React from 'react';
import type { SwimlaneLayout } from '../../../shared/interviewSwimlane.ts';

const MUTED = '#94a3b8';
const BAD = '#dc2626';

export const InterviewSwimlane: React.FC<{
  layout: SwimlaneLayout;
  selectedId: number | null;
  onSelect: (id: number) => void;
}> = ({ layout, selectedId, onSelect }) => (
  <svg
    viewBox={`0 0 ${layout.width} ${layout.height}`}
    style={{ width: '100%', minWidth: 720, height: 'auto', display: 'block' }}
    role="img"
    aria-label="Sơ đồ quy trình"
  >
    <defs>
      <marker id="ivf-ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0,0L8,4L0,8z" fill={MUTED} />
      </marker>
      <marker id="ivf-ard" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0,0L8,4L0,8z" fill={BAD} />
      </marker>
    </defs>

    {layout.lanes.map((l) => (
      <g key={l.key}>
        <rect x={l.x} y={l.y} width={l.w} height={l.h} rx={12} fill={l.color} fillOpacity={0.07} stroke={l.color} strokeOpacity={0.25} />
        <rect x={l.x + 6} y={10} width={l.w - 12} height={22} rx={11} fill={l.color} />
        <text x={l.x + l.w / 2} y={25} textAnchor="middle" fill="#fff" fontSize={11.5} fontWeight={700}>{l.label}</text>
      </g>
    ))}

    {layout.phases.map((p) => (
      <g key={p.key}>
        <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={10} fill={p.color} />
        <text transform={`translate(26,${p.textY}) rotate(-90)`} textAnchor="middle" fill="#fff" fontSize={13} fontWeight={800}>{p.label}</text>
      </g>
    ))}

    {layout.edges.map((e) => (
      <path
        key={e.id}
        d={e.d}
        fill="none"
        stroke={e.dashed ? BAD : MUTED}
        strokeWidth={1.6}
        strokeDasharray={e.dashed ? '5 4' : undefined}
        markerEnd={e.arrow ? `url(#ivf-${e.arrow})` : undefined}
      />
    ))}
    {layout.diamonds.map((d) => <path key={d.id} d={d.d} fill="#fff" stroke={MUTED} strokeWidth={1.4} />)}
    {layout.labels.map((l) => (
      <text key={l.id} x={l.x} y={l.y} textAnchor={l.anchor} fontSize={10.5} fontWeight={600} fill={l.red ? BAD : '#475569'}>{l.text}</text>
    ))}

    {[layout.start, layout.end].map((p) =>
      p ? (
        <g key={p.text}>
          <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={17} fill="#f1f5f9" stroke="#cbd5e1" />
          <text x={p.x + p.w / 2} y={p.y + 21} textAnchor="middle" fontSize={12} fontWeight={700} fill="#334155">{p.text}</text>
        </g>
      ) : null,
    )}

    {layout.nodes.map((n) => {
      const sel = n.id === selectedId;
      const fill = n.cls === 'rej' ? '#fef2f2' : n.cls === 'hl' ? '#eff6ff' : n.cls === 'alt' ? '#fffbeb' : '#fff';
      const stroke = sel ? '#1d4ed8' : n.cls === 'rej' ? '#fca5a5' : n.cls === 'hl' ? '#93c5fd' : '#cbd5e1';
      return (
        <g
          key={n.id}
          transform={`translate(${n.x},${n.y})`}
          role="button"
          tabIndex={0}
          aria-label={n.title}
          aria-pressed={sel}
          style={{ cursor: 'pointer', outline: 'none' }}
          onClick={() => onSelect(n.id)}
          onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(n.id); } }}
        >
          <title>{n.title}</title>
          <rect width={n.w} height={n.h} rx={10} fill={fill} stroke={stroke} strokeWidth={sel ? 2.5 : 1.4} strokeDasharray={n.cls === 'alt' ? '4 3' : undefined} />
          <circle cx={16} cy={23} r={10} fill={n.color} />
          <text x={16} y={26.5} textAnchor="middle" fill="#fff" fontSize={10} fontWeight={700}>{n.stepNo}</text>
          {n.lines.map((l, i) => <text key={i} x={34} y={l.y} fontSize={11.5} fontWeight={600} fill="#1e293b">{l.text}</text>)}
          {n.sub && <text x={34} y={n.subY} fontSize={10.5} fill="#2563eb" fontWeight={600}>{n.sub}</text>}
          {n.attach > 0 && (
            <g transform={`translate(${n.w - 38},-8)`}>
              <title>{`${n.attach} file đính kèm`}</title>
              <rect width={32} height={17} rx={8.5} fill="#475569" />
              <path transform="translate(5.5,2.5) scale(.5)" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"
                d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
              <text x={21} y={12.5} textAnchor="middle" fill="#fff" fontSize={10} fontWeight={700}>{n.attach}</text>
            </g>
          )}
        </g>
      );
    })}
  </svg>
);

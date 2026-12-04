import React from 'react';

// Giao diện mới (PR3): trạng thái hiện bằng chấm màu + chữ cùng màu, không khung.
const TONES = {
  ok: { dot: 'bg-emerald-500', text: 'text-emerald-700' },
  joined: { dot: 'bg-[#10205E]', text: 'text-[#10205E]' },
  fail: { dot: 'bg-red-500', text: 'text-red-700' },
  left: { dot: 'bg-rose-400', text: 'text-rose-700' },
  wait: { dot: 'bg-amber-500', text: 'text-amber-700' },
  other: { dot: 'bg-slate-400', text: 'text-slate-600' },
} as const;

export function statusTone(value: string): keyof typeof TONES {
  const lower = (value || '').trim().toLowerCase();
  if (lower === 'passed' || lower === 'accepted' || lower === 'sent' || lower === 'đầy đủ' || lower.startsWith('đạt')) return 'ok';
  if (lower === 'joined' || lower === 'working') return 'joined';
  if (lower === 'failed' || lower === 'declined' || lower === 'withdrawn' || lower === 'terminated' || lower === 'không đạt') return 'fail';
  if (lower === 'resigned' || lower === 'no show' || lower === 'cancelled') return 'left';
  if (lower === 'pending' || lower === 'probation' || lower === 'pending ob' || lower === 'rescheduled' || lower === 'postponed' || lower.includes('chờ') || lower.includes('thiếu')) return 'wait';
  return 'other';
}

export const StatusChip: React.FC<{ value: string }> = ({ value }) => {
  const v = (value || '').trim();
  if (!v) return <span className="text-slate-500 text-xs">—</span>;
  const t = TONES[statusTone(v)];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${t.text}`}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${t.dot}`} aria-hidden="true" />
      <span>{v}</span>
    </span>
  );
};

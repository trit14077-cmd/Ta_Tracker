import React from 'react';
import type { CardStatus } from '../../../shared/pipelineRules.ts';

// Giao diện mới (PR3): trạng thái hiện bằng chấm màu + chữ cùng màu, không khung.
const TONES = {
  ok: { dot: 'bg-emerald-500', text: 'text-emerald-700' },
  joined: { dot: 'bg-brand', text: 'text-brand' },
  fail: { dot: 'bg-red-500', text: 'text-red-700' },
  left: { dot: 'bg-rose-400', text: 'text-rose-700' },
  wait: { dot: 'bg-amber-500', text: 'text-amber-700' },
  info: { dot: 'bg-blue-500', text: 'text-blue-700' },
  hold: { dot: 'bg-violet-400', text: 'text-violet-700' },
  other: { dot: 'bg-slate-400', text: 'text-slate-600' },
} as const;

export type Tone = keyof typeof TONES;

/** Trạng thái thông tin nhân sự (hr_info.status): chưa có = xám, nháp = chờ, đã nộp = đang xử lý, đã xác nhận = xong. */
export const HR_STATUS_TONE: Record<string, Tone> = {
  none: 'other',
  draft: 'wait',
  submitted: 'info',
  verified: 'ok',
};

/** Chip trạng thái dùng chung cho mọi tab: chấm màu + chữ cùng màu, không khung. Màn hình tự chọn tone theo ý nghĩa
 *  (ok = xong/đạt, wait = đang chờ/thiếu, info = đã gửi/đang xử lý, fail = hủy/không đạt, hold = tạm dừng, other = chưa có). */
export const ToneChip: React.FC<{ tone: Tone; children: React.ReactNode }> = ({ tone, children }) => {
  const t = TONES[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${t.text}`}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${t.dot}`} aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
};

export function statusTone(value: string): Tone {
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
  return <ToneChip tone={statusTone(v)}>{v}</ToneChip>;
};

/** Vòng và status theo sơ đồ, ví dụ "R2 · LU ● Đã lên lịch". Dùng chung cho thẻ ứng viên và cột Họ và tên. */
export const RoundStatus: React.FC<{ status: CardStatus }> = ({ status }) => (
  <span className="inline-flex items-center gap-1.5" title={status.detail || undefined}>
    <span className="text-xs text-slate-500 whitespace-nowrap">{status.round === 'NV' ? 'Nhân sự' : status.round}</span>
    <ToneChip tone={status.dropped ? 'fail' : 'ok'}>{status.value}</ToneChip>
  </span>
);

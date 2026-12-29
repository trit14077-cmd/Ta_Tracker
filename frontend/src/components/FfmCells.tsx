// Ô bảng FFM dùng chung cho bảng 2026 (FfmView) và bảng theo sheet 2027 (FfmSheetGrid).
import React, { useId, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { FIELD_SM } from './ui.tsx';
import { STATUS_OPTIONS } from '../../../shared/ffmEdit.ts';
import type { FfmWeekField, FfmWeekValues } from '../../../shared/ffm.ts';

// Ô có màu riêng dùng tdBase: hai lớp màu chữ cùng lúc thì lớp mặc định đè mất.
export const tdBase = 'px-2 py-1.5 text-xs border-b border-slate-100 whitespace-nowrap';
/** Đọc một ô số của tuần; ô chữ hoặc trống thành null. */
export const nv = (v: FfmWeekValues, k: FfmWeekField): number | null => {
  const x = v[k];
  return typeof x === 'number' ? x : null;
};
export const pctText = (v: number | null) => (v === null ? '' : String(Math.round(v * 1000) / 10).replace(/\.0$/, '') + '%');
export const numText = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
export const textOf = (x: unknown) => (typeof x === 'string' ? x : '');

/* ---------- FFM: chi tiết theo vị trí, có dòng tổng cho từng dept × region ---------- */
/* Ô sửa được (admin): bấm để nhập, Enter/rời ô để lưu, Esc để hủy. Ô không sửa được hiển thị như thường. */
export function EditCell({ display, initial, editable, onCommit, className, style, options }: {
  /** Giá trị gợi ý khi gõ. */
  options?: () => string[];
  display: React.ReactNode; initial: string; editable: boolean; onCommit: (raw: string) => void; className: string; style?: React.CSSProperties;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  const listId = useId();
  if (!editable) return <td className={className} style={style}>{display}</td>;
  if (!editing) {
    return (
      <td className={`${className} cursor-pointer hover:bg-tint`} style={style} title="Bấm để sửa"
        onClick={() => { setDraft(initial); setEditing(true); }}>{display}</td>
    );
  }
  const finish = (save: boolean) => {
    setEditing(false);
    if (save && draft.trim() !== initial.trim()) onCommit(draft);
  };
  return (
    <td className={className} style={style}>
      <input autoFocus className={`${FIELD_SM} w-full min-w-[56px]`}
        list={options ? listId : undefined} value={draft} onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { setDraft(initial); finish(false); }
        }} />
      {options && <datalist id={listId}>{options().map((o) => <option key={o} value={o} />)}</datalist>}
    </td>
  );
}

/** Chữ của ô đầu dòng kèm nút xóa dòng (admin). */
export function RowHead({ text, name, onDelete }: { text: string; name: string; onDelete?: () => void }) {
  if (!onDelete) return <>{text}</>;
  return (
    <span className="flex items-center gap-1">
      <button type="button" title="Xóa dòng này" aria-label={`Xóa dòng ${name}`} onClick={(e) => { e.stopPropagation(); onDelete(); }}
        className="shrink-0 rounded-sm p-0.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-bad focus-visible:text-bad"><Trash2 className="h-3.5 w-3.5" /></button>
      <span className="truncate">{text}</span>
    </span>
  );
}

const STATUS_TONE: Record<string, string> = { Critical: 'text-bad font-semibold', Urgent: 'text-warn font-semibold', 'On-hold': 'text-slate-500', Closed: 'text-good' };

/** Ô Status: admin chọn từ danh sách, chọn là lưu. Giá trị lạ đang có sẵn vẫn được giữ trong danh sách. */
export function StatusCell({ value, editable, onCommit, className = tdBase }: { value: string; editable: boolean; onCommit: (raw: string) => void; className?: string }) {
  const tone = STATUS_TONE[value] ?? 'text-slate-800';
  if (!editable) return <td className={`${className} ${tone}`}>{value || '—'}</td>;
  const known = (STATUS_OPTIONS as readonly string[]).includes(value);
  return (
    <td className={className}>
      <select aria-label="Status" value={value} onChange={(e) => onCommit(e.target.value)}
        className={`w-[96px] text-xs bg-transparent border border-slate-200 rounded-sm px-1 py-0.5 cursor-pointer hover:border-slate-400 ${tone}`}>
        <option value="">—</option>
        {value && !known && <option value={value}>{value}</option>}
        {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
    </td>
  );
}

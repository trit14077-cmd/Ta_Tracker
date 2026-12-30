// Ô bảng FFM dùng chung cho bảng 2026 (FfmView) và bảng theo sheet 2027 (FfmSheetGrid).
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2 } from 'lucide-react';
import { FIELD_SM } from './ui.tsx';
import { STATUS_OPTIONS } from '../../../shared/ffmEdit.ts';
import { foldVi as norm } from '../../../shared/briefAi.ts';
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
export function EditCell({ display, initial, editable, onCommit, className, style, options, sheet }: {
  /** Bảng có chọn vùng (2027): bấm là chọn ô, bấm đúp mới sửa. Màn cảm ứng vẫn chạm là sửa. */
  sheet?: boolean;
  /** Danh sách xổ xuống để chọn; vẫn gõ được giá trị mới. */
  options?: () => string[];
  display: React.ReactNode; initial: string; editable: boolean; onCommit: (raw: string) => void; className: string; style?: React.CSSProperties;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  if (!editable) return <td className={className} style={style}>{display}</td>;
  const open = () => { setDraft(initial); setEditing(true); };
  if (!editing) {
    return (
      <td className={`${className} ${sheet ? 'cursor-cell' : 'cursor-pointer'} hover:bg-tint`} style={style} title={sheet ? undefined : 'Bấm để sửa'}
        onDoubleClick={sheet ? open : undefined}
        onClick={() => { if (!sheet || window.matchMedia('(hover: none)').matches) open(); }}>{display}</td>
    );
  }
  const finish = (save: boolean) => {
    setEditing(false);
    if (save && draft.trim() !== initial.trim()) onCommit(draft);
  };
  if (options) {
    return (
      <td className={className} style={style}>
        <PickInput initial={initial} options={options} onDone={(v) => { setEditing(false); if (v !== null && v.trim() !== initial.trim()) onCommit(v); }} />
      </td>
    );
  }
  return (
    <td className={className} style={style}>
      <input autoFocus className={`${FIELD_SM} w-full min-w-[56px]`}
        value={draft} onChange={(e) => setDraft(e.target.value)} onFocus={sheet ? (e) => e.currentTarget.select() : undefined}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { setDraft(initial); finish(false); }
        }} />
    </td>
  );
}

/** Ô đang sửa có danh sách xổ xuống: mở ra thấy hết, gõ để lọc, bấm một dòng là lưu. Danh sách vẽ ngoài bảng để không bị khung cuộn cắt mất. */
function PickInput({ initial, options, onDone }: { initial: string; options: () => string[]; onDone: (v: string | null) => void }) {
  const [list] = useState(options);
  const [text, setText] = useState(initial);
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);
  const [at, setAt] = useState<React.CSSProperties | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLUListElement>(null);
  const done = useRef(false);
  const id = useId();
  const shown = typed ? list.filter((o) => norm(o).includes(norm(text))) : list;
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };

  useLayoutEffect(() => {
    const place = () => {
      const b = input.current?.getBoundingClientRect();
      if (!b) return;
      const below = window.innerHeight - b.bottom - 8, up = below < 180 && b.top > below;
      const minWidth = Math.max(b.width, 180), maxWidth = Math.min(420, window.innerWidth - 16);
      const left = Math.max(8, Math.min(b.left, window.innerWidth - (box.current?.offsetWidth ?? minWidth) - 8));
      setAt({ left, minWidth, maxWidth, maxHeight: Math.min(280, (up ? b.top : below) - 4), ...(up ? { bottom: window.innerHeight - b.top + 2 } : { top: b.bottom + 2 }) });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, []);
  // Mở ra thì cuộn tới giá trị đang có; dùng phím mũi tên thì cuộn theo dòng đang chọn.
  const ready = at !== null;
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(active >= 0 ? `[data-i="${active}"]` : '[aria-selected="true"]');
    if (el && box.current) {
      const b = box.current;
      if (el.offsetTop < b.scrollTop || el.offsetTop + el.offsetHeight > b.scrollTop + b.clientHeight) b.scrollTop = el.offsetTop - b.clientHeight / 2;
    }
  }, [active, ready]);

  return (
    <>
      <input ref={input} autoFocus className={`${FIELD_SM} w-full min-w-[56px]`} role="combobox" aria-expanded={shown.length > 0} aria-controls={id} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined} autoComplete="off" value={text}
        onFocus={(e) => e.currentTarget.select()} onBlur={() => finish(text)}
        onChange={(e) => { setText(e.target.value); setTyped(true); setActive(-1); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, shown.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); finish(shown[active] ?? text); }
          else if (e.key === 'Escape') finish(null);
        }} />
      {at && shown.length > 0 && createPortal(
        <ul ref={box} id={id} role="listbox" style={at} onMouseDown={(e) => e.preventDefault()}
          className="fixed z-[80] overflow-auto rounded-lg border border-line bg-white py-1 text-xs shadow-lg">
          {shown.map((o, i) => (
            <li key={o} id={`${id}-${i}`} data-i={i} role="option" aria-selected={o === initial} onClick={() => finish(o)}
              className={`cursor-pointer px-3 py-1.5 hover:bg-tint ${i === active ? 'bg-tint' : ''} ${o === initial ? 'font-semibold text-brand' : 'text-ink'}`}>{o}</li>
          ))}
        </ul>, document.body)}
    </>
  );
}

/** Chữ của ô đầu dòng kèm nút xóa dòng (admin). */
export function RowHead({ text, name, onDelete }: { text: string; name: string; onDelete?: () => void }) {
  if (!onDelete) return <>{text}</>;
  return (
    <span className="flex items-center gap-1">
      <button type="button" title="Xóa dòng này" aria-label={`Xóa dòng ${name}`} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onDelete(); }}
        className="shrink-0 rounded-sm p-0.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-bad focus-visible:text-bad"><Trash2 className="h-3.5 w-3.5" /></button>
      <span className="truncate">{text}</span>
    </span>
  );
}

export const STATUS_TONE: Record<string, string> = { Critical: 'text-bad font-semibold', Urgent: 'text-warn font-semibold', 'On-hold': 'text-slate-500', Closed: 'text-good' };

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

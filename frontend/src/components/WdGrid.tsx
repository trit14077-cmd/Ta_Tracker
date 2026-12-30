// Các mảnh của bảng Follow WD kiểu Google Sheet: menu trên tiêu đề cột (sắp xếp, lọc, ẩn cột), ô chọn giá trị, thanh Hoàn tác.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, ChevronDown, EyeOff } from 'lucide-react';
import { HideColumn } from './ColumnTools.tsx';
import { FIELD_SM, LINK_BTN } from './ui.tsx';

const HEIGHT = 380;

/** Khung nổi bám theo nút; đóng khi bấm ra ngoài, cuộn, đổi cỡ cửa sổ hoặc nhấn Esc. */
const Pop: React.FC<{ anchor: HTMLElement; width: number; label: string; onClose: () => void; children: React.ReactNode }> = ({ anchor, width, label, onClose, children }) => {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const outside = (e: Event) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !anchor.contains(t)) close.current();
    };
    // Lọc làm bảng ngắn lại cũng sinh sự kiện cuộn: chỉ đóng khi nút thật sự dời chỗ.
    const at = anchor.getBoundingClientRect();
    const onScroll = () => {
      const now = anchor.getBoundingClientRect();
      if (Math.abs(now.top - at.top) > 2 || Math.abs(now.left - at.left) > 2) close.current();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close.current(); anchor.focus(); } };
    const onResize = () => close.current();
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [anchor]);
  const r = anchor.getBoundingClientRect();
  const below = window.innerHeight - r.bottom;
  const up = below < 260 && r.top > below;
  return createPortal(
    <div ref={box} role="dialog" aria-label={label}
      style={{ position: 'fixed', zIndex: 60, width, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), maxHeight: Math.min(HEIGHT, (up ? r.top : below) - 12), ...(up ? { bottom: window.innerHeight - r.top + 3 } : { top: r.bottom + 3 }) }}
      className="flex flex-col overflow-hidden rounded-lg border border-line-strong bg-white text-xs font-normal text-ink shadow-lg">
      {children}
    </div>,
    document.body,
  );
};

const BLANK = '(Trống)';
const SEARCH_FROM = 8;
const has = (text: string, q: string) => text.toLowerCase().includes(q.trim().toLowerCase());

export interface HeadOption { value: string; count: number }

/** Tiêu đề cột: bấm để mở menu sắp xếp, tick giá trị cần xem, ẩn cột. value rỗng = không lọc. */
export const HeadMenu: React.FC<{
  colKey: string;
  title: string;
  label?: React.ReactNode;
  dir?: 'asc' | 'desc';
  onSort: (dir: 'asc' | 'desc' | null) => void;
  /** Bỏ trống = cột chỉ sắp xếp, không lọc. */
  options?: () => HeadOption[];
  value?: string[];
  onChange?: (v: string[]) => void;
  canHide?: boolean;
}> = ({ colKey, title, label, dir, onSort, options, value = [], onChange, canHide = true }) => {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [q, setQ] = useState('');
  const hide = useContext(HideColumn);
  const list = anchor && options ? options() : [];
  const shown = list.filter((o) => has(o.value || BLANK, q));
  const toggle = (v: string) => onChange?.(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const sortBtn = (d: 'asc' | 'desc') => (
    <button type="button" aria-pressed={dir === d} onClick={() => { onSort(dir === d ? null : d); setAnchor(null); }}
      className={`inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md font-semibold ${dir === d ? 'bg-brand text-white' : 'bg-ice text-brand hover:bg-tint'}`}>
      {d === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
      {d === 'asc' ? 'Tăng dần' : 'Giảm dần'}
    </button>
  );
  return (
    <>
      <button type="button" title={title} aria-haspopup="dialog" aria-expanded={Boolean(anchor)}
        onClick={(e) => { setQ(''); setAnchor(anchor ? null : e.currentTarget); }}
        className={`group/h relative flex h-8 w-full items-center px-1 pr-2 text-left text-2xs font-semibold leading-[1.15] hover:bg-white/15 ${value.length ? 'shadow-[inset_0_-3px_0_0_white]' : ''}`}>
        <span className="min-w-0 flex-1">{label ?? title}{dir && (dir === 'asc' ? ' ↑' : ' ↓')}</span>
        <ChevronDown aria-hidden className={`absolute bottom-0.5 right-2.5 h-2.5 w-2.5 group-hover/h:opacity-100 ${value.length ? 'opacity-100' : 'opacity-0'}`} />
      </button>
      {anchor && (
        <Pop anchor={anchor} width={260} label={title} onClose={() => setAnchor(null)}>
          <div className="flex gap-1 p-2 pb-1">{sortBtn('asc')}{sortBtn('desc')}</div>
          {list.length >= SEARCH_FROM && <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gõ để tìm" aria-label="Gõ để tìm" className={`${FIELD_SM} mx-2 mt-1 shrink-0`} />}
          {options && (
            <div className="min-h-0 flex-1 overflow-y-auto p-1">
              {shown.map((o) => (
                <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 hover:bg-ice">
                  <input type="checkbox" checked={value.includes(o.value)} onChange={() => toggle(o.value)} className="h-3.5 w-3.5 shrink-0 accent-brand" />
                  <span className="min-w-0 flex-1 break-words" data-no-i18n={o.value ? true : undefined}>{o.value || BLANK}</span>
                  <span className="text-muted tabular-nums">{o.count}</span>
                </label>
              ))}
              {shown.length === 0 && <p className="px-2 py-3 text-center text-muted">Không có giá trị nào khớp.</p>}
            </div>
          )}
          <div className="flex shrink-0 items-center justify-between border-t border-line px-3 py-1.5">
            {options ? <button type="button" disabled={!value.length} onClick={() => onChange?.([])} className={LINK_BTN}>Bỏ lọc</button> : <span />}
            {canHide && hide && (
              <button type="button" onClick={() => { setAnchor(null); hide(colKey, title); }} className="inline-flex items-center gap-1 text-ink-soft hover:text-brand">
                <EyeOff className="h-3 w-3" /> Ẩn cột này
              </button>
            )}
          </div>
        </Pop>
      )}
    </>
  );
};

export interface PickGroup { label?: string; options: string[] }

/** Ô chọn giá trị: viên bo tròn, bấm mở danh sách. editable=false thì chỉ hiện chữ. */
export const PickCell: React.FC<{
  label: string;
  value: string;
  /** Chữ hiện khi ô trống. */
  blank?: string;
  tone?: string;
  editable: boolean;
  groups: () => PickGroup[];
  onPick: (v: string) => void;
  /** Cho phép xóa giá trị. */
  clearable?: boolean;
  wide?: boolean;
}> = ({ label, value, blank = '', tone = '', editable, groups, onPick, clearable, wide }) => {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [q, setQ] = useState('');
  const text = value || blank;
  const pill = `relative flex min-h-4 w-full min-w-0 items-center rounded-lg px-1 py-px text-left leading-[14px] ${tone || (value ? 'bg-ice' : '')}`;
  if (!editable) return <span title={text} className={pill}><span className="min-w-0 break-words">{text}</span></span>;
  const all = anchor ? groups().map((g) => ({ ...g, options: [...new Set(g.options)] })) : [];
  const total = all.reduce((n, g) => n + g.options.length, 0);
  const shown = all.map((g) => ({ ...g, options: g.options.filter((o) => has(o, q)) })).filter((g) => g.options.length);
  const pick = (v: string) => { setAnchor(null); anchor?.focus(); if (v !== value) onPick(v); };
  return (
    <>
      <button type="button" title={text} aria-label={`${label}: ${text || BLANK}`} aria-haspopup="dialog" aria-expanded={Boolean(anchor)}
        onClick={(e) => { setQ(''); setAnchor(anchor ? null : e.currentTarget); }}
        className={`${pill} ${tone ? '' : 'group-hover:bg-ice hover:!bg-tint'}`}>
        <span className="min-w-0 flex-1 break-words">{text}</span>
        <ChevronDown aria-hidden className="absolute right-0.5 top-1 h-2.5 w-2.5 opacity-0 group-hover:opacity-80" />
      </button>
      {anchor && (
        <Pop anchor={anchor} width={wide ? 340 : 190} label={label} onClose={() => setAnchor(null)}>
          {total >= SEARCH_FROM && <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gõ để tìm" aria-label="Gõ để tìm" className={`${FIELD_SM} mx-2 mt-2 shrink-0`} />}
          <div className="min-h-0 flex-1 overflow-y-auto p-1">
            {shown.map((g, i) => (
              <div key={g.label ?? i}>
                {g.label && <p className="px-2 pb-0.5 pt-2 text-2xs font-semibold text-muted">{g.label}</p>}
                {g.options.map((o) => (
                  <button key={o} type="button" aria-pressed={o === value} onClick={() => pick(o)}
                    className={`block w-full rounded-md px-2 py-1 text-left ${o === value ? 'bg-tint font-semibold text-brand' : 'hover:bg-ice'}`}>{o}</button>
                ))}
              </div>
            ))}
            {shown.length === 0 && <p className="px-2 py-3 text-center text-muted">Không có giá trị nào khớp.</p>}
            {clearable && value && !q && <button type="button" onClick={() => pick('')} className="mt-1 block w-full rounded-md border-t border-line px-2 py-1 text-left text-muted hover:bg-ice">Xóa ô này</button>}
          </div>
        </Pop>
      )}
    </>
  );
};

export interface UndoItem { id: number; name: string; label: string; run: () => Promise<void> }

/** Thanh báo đã lưu kèm nút Hoàn tác, tự tắt sau 6 giây (dừng khi rê chuột vào). */
export const UndoBar: React.FC<{ item: UndoItem; onDone: () => void }> = ({ item, onDone }) => {
  const [hold, setHold] = useState(false);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (hold) return undefined;
    const t = window.setTimeout(() => done.current(), 6000);
    return () => window.clearTimeout(t);
  }, [hold, item.id]);
  return createPortal(
    <div role="status" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}
      className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-ink py-1.5 pl-4 pr-2 text-xs text-white shadow-lg">
      <span><span data-no-i18n>{item.name}</span>: <span>Đã lưu</span> <span>{item.label}</span></span>
      <button type="button" onClick={() => { onDone(); void item.run(); }} className="rounded-md px-2 py-1 font-semibold text-polo hover:bg-white/10">Hoàn tác</button>
    </div>,
    document.body,
  );
};

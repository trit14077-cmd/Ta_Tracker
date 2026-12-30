// Nút lọc ngay trên tiêu đề cột, kiểu Excel: bấm phễu, tick các giá trị muốn xem.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ListFilter } from 'lucide-react';
import { FIELD_SM, LINK_BTN } from './ui.tsx';

const WIDTH = 240;
const HEIGHT = 340;

/**
 * value = các giá trị đang chọn; undefined = không lọc.
 * fixedText = nút luôn hiện chữ của all, không đổi theo giá trị đang tick.
 * keepAll = tick hết vẫn là đang lọc (hồ sơ để trống ô đó không khớp).
 * show = chữ hiện của một giá trị (giá trị lọc vẫn giữ nguyên).
 * all = chữ khi không lọc: nút hiện như một ô chọn, chưa tick gì nghĩa là tất cả.
 */
export const HeaderFilter: React.FC<{ label: string; all?: string; keepAll?: boolean; fixedText?: boolean; className?: string; options: () => string[]; show?: (o: string) => string; value?: string[]; onChange: (v?: string[]) => void }> = ({ label, all: allText, keepAll, fixedText, className = 'max-w-[210px]', options, show = (o) => o, value, onChange }) => {
  const [open, setOpen] = useState<{ top: number; left: number; all: string[] } | null>(null);
  const [q, setQ] = useState('');
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !btn.current?.contains(t)) setOpen(null);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(null); btn.current?.focus(); } };
    document.addEventListener('mousedown', outside);
    document.addEventListener('scroll', outside, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('scroll', outside, true);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const toggle = () => {
    if (open || !btn.current) { setOpen(null); return; }
    const r = btn.current.getBoundingClientRect();
    setQ('');
    setOpen({
      top: Math.max(8, Math.min(r.bottom + 4, window.innerHeight - HEIGHT - 8)),
      left: Math.max(8, Math.min(r.left, window.innerWidth - WIDTH - 8)),
      all: [...new Set([...options(), ...(value ?? [])])],
    });
  };
  const all = open?.all ?? [];
  const shown = all.filter((o) => show(o).toLowerCase().includes(q.trim().toLowerCase()));
  const on = (o: string) => (value ? value.includes(o) : !allText);
  const pick = (next: string[]) => onChange((!keepAll && all.every((o) => next.includes(o))) || (allText && !next.length) ? undefined : next);
  const allShownOn = shown.length > 0 && shown.every(on);

  return (
    <>
      {allText ? (
        <button ref={btn} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={Boolean(open)} aria-label={`Lọc ${label}`} title={value?.map(show).join(', ')}
          className={`${FIELD_SM} inline-flex ${className} items-center gap-1.5 ${value ? '!border-brand font-semibold' : ''}`}>
          {value && !fixedText ? <span className="truncate" data-no-i18n>{(value[0] && show(value[0])) || '(Trống)'}{value.length > 1 ? ` +${value.length - 1}` : ''}</span> : <span className="truncate">{allText}</span>}
          <ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0" />
        </button>
      ) : <button ref={btn} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={Boolean(open)} aria-label={`Lọc ${label}`} title={`Lọc ${label}`}
        className={`shrink-0 rounded-sm p-0.5 ${value ? 'bg-white [&_svg]:!text-brand' : 'opacity-70 hover:opacity-100'}`}>
        <ListFilter className="h-3 w-3" />
      </button>}
      {open && createPortal(
        <div ref={box} role="dialog" aria-label={`Lọc ${label}`} style={{ top: open.top, left: open.left, width: WIDTH }}
          className="fixed z-[100] rounded-lg border border-line bg-white p-2 text-xs text-ink shadow-xl">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm giá trị" aria-label="Tìm giá trị" className={`${FIELD_SM} w-full`} />
          {(!allText || q.trim()) && <label className="mt-1 flex items-center gap-2 border-b border-line px-1 py-1.5 font-semibold">
            <input type="checkbox" checked={allShownOn} onChange={() => {
              const rest = all.filter((o) => on(o) && !shown.includes(o));
              pick(allShownOn ? rest : [...rest, ...shown]);
            }} />
            Chọn tất cả
          </label>}
          <div className="max-h-52 overflow-y-auto py-1">
            {shown.map((o) => (
              <label key={o} className="flex items-center gap-2 rounded-sm px-1 py-1 hover:bg-tint">
                <input type="checkbox" checked={on(o)} onChange={() => pick(on(o) ? all.filter((x) => on(x) && x !== o) : [...all.filter(on), o])} />
                <span className="min-w-0 break-words">{(o && show(o)) || '(Trống)'}</span>
              </label>
            ))}
            {!shown.length && <div className="px-1 py-2 text-muted">Không có giá trị phù hợp.</div>}
          </div>
          <div className="flex justify-between border-t border-line px-1 pt-2">
            <button type="button" className={LINK_BTN} disabled={!value} onClick={() => onChange(undefined)}>Bỏ lọc</button>
            <button type="button" className={LINK_BTN} onClick={() => setOpen(null)}>Xong</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

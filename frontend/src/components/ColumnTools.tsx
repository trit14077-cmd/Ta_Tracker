// Bọc quanh một bảng có sẵn để: kéo mép phải tiêu đề chỉnh độ rộng cột, bấm nút trên tiêu đề (hoặc chuột phải) để ẩn cột.
// Vạch kéo luôn hiện; nút ẩn luôn hiện, riêng bảng table-fixed (cột rất hẹp) chỉ hiện khi rê chuột.
// Không đổi code trong bảng: chỉ thêm CSS theo thứ tự cột. Lưu theo trình duyệt. Tiêu đề phải là MỘT dòng, không gộp ô.
// Cột nhận diện bằng thuộc tính data-col của <th>, không có thì theo thứ tự.
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EyeOff } from 'lucide-react';

interface Layout { widths: Record<string, number>; hidden: { key: string; label: string }[] }
const EMPTY: Layout = { widths: {}, hidden: [] };
const MIN_W = 48;
const EDGE = 10;

function read(key: string): Layout {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null') as Partial<Layout> | null;
    return v && typeof v === 'object' ? { widths: v.widths ?? {}, hidden: Array.isArray(v.hidden) ? v.hidden : [] } : EMPTY;
  } catch {
    return EMPTY;
  }
}

interface Props {
  id: string;
  children: React.ReactNode;
  /** Có thì việc ẩn do màn hình tự lo (vd. bảng Ứng viên lưu cột theo tài khoản). */
  onHide?: (key: string) => void;
  /** Có thì độ rộng do màn hình giữ (vd. bảng Ứng viên lưu theo view); onWidths gọi khi thả chuột. */
  widths?: Record<string, number>;
  onWidths?: (widths: Record<string, number>) => void;
  /** Cột không cho ẩn. */
  locked?: string[];
}

export const ColumnTools: React.FC<Props> = ({ id, children, onHide, widths: outer, onWidths, locked = [] }) => {
  const storeKey = `ta_cols_${id}`;
  const scope = useId().replace(/[^a-zA-Z0-9]/g, '');
  const root = useRef<HTMLDivElement>(null);
  const [stored, setLayout] = useState<Layout>(() => read(storeKey));
  const [live, setLive] = useState<Record<string, number> | null>(null); // đang kéo
  const layout: Layout = { hidden: stored.hidden, widths: live ?? outer ?? stored.widths };
  const [ths, setThs] = useState<{ th: HTMLTableCellElement; key: string; hideable: boolean; always: boolean }[]>([]);
  const keys = ths.map((h) => h.key);
  const [hover, setHover] = useState<{ key: string; label: string; top: number; left: number } | null>(null);
  const dragged = useRef(false);

  const heads = useCallback(() => [...(root.current?.querySelectorAll<HTMLTableCellElement>('table > thead > tr:first-child > th') ?? [])], []);
  const keyOf = (th: HTMLTableCellElement, i: number) => th.dataset.col || `#${i}`;

  useEffect(() => {
    if (!hover) return;
    const off = () => setHover(null);
    window.addEventListener('scroll', off, true);
    return () => window.removeEventListener('scroll', off, true);
  }, [hover]);

  const saveWidths = (widths: Record<string, number>) => {
    if (onWidths) onWidths(widths); else save({ ...layout, widths });
  };
  const save = (next: Layout) => {
    setLayout(next);
    try { localStorage.setItem(storeKey, JSON.stringify(next)); } catch { /* trình duyệt chặn lưu trữ: chỉ không nhớ */ }
  };

  const thAt = (t: EventTarget | null) => {
    const th = (t as Element | null)?.closest?.('th') as HTMLTableCellElement | null;
    const i = th ? heads().indexOf(th) : -1;
    return th && i >= 0 ? { th, key: keyOf(th, i) } : null;
  };
  const nearEdge = (th: HTMLElement, x: number) => th.getBoundingClientRect().right - x <= EDGE;
  const labelOf = (th: HTMLElement) => (th.innerText || th.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
  const canHide = (key: string, th: HTMLElement) => !locked.includes(key) && labelOf(th) !== '';

  // Bảng có thể đổi số cột sau khi tải xong hoặc khi người dùng chọn cột.
  useLayoutEffect(() => {
    const next = heads().map((th, i) => {
      const key = keyOf(th, i);
      return { th, key, hideable: canHide(key, th), always: !th.closest('table')?.classList.contains('table-fixed') };
    });
    if (next.length === ths.length && next.every((h, i) => h.th === ths[i].th && h.key === ths[i].key && h.hideable === ths[i].hideable)) return;
    // Vạch kéo và nút ẩn đặt absolute trong <th>.
    next.forEach(({ th }) => { if (getComputedStyle(th).position === 'static') th.style.position = 'relative'; });
    setThs(next);
  });

  const hide = (key: string, label: string) => {
    setHover(null);
    if (onHide) { onHide(key); return; }
    save({ ...layout, hidden: [...layout.hidden.filter((h) => h.key !== key), { key, label }] });
  };

  const onMove = (e: React.PointerEvent) => {
    if (e.buttons) return;
    const hit = thAt(e.target);
    if (!hit) {
      if (hover && !(e.target as Element).closest('[data-col-hide]')) setHover(null);
      return;
    }
    hit.th.style.cursor = nearEdge(hit.th, e.clientX) ? 'col-resize' : '';
    if (!canHide(hit.key, hit.th) || ths.find((h) => h.th === hit.th)?.always) { if (hover) setHover(null); return; }
    if (hover?.key !== hit.key) {
      const b = hit.th.getBoundingClientRect();
      setHover({ key: hit.key, label: labelOf(hit.th), top: b.top + 2, left: b.right - 30 });
    }
  };

  const onDown = (e: React.PointerEvent) => {
    const hit = thAt(e.target);
    if (!hit || e.button !== 0 || !nearEdge(hit.th, e.clientX)) return;
    e.preventDefault();
    setHover(null);
    const x0 = e.clientX;
    const w0 = hit.th.getBoundingClientRect().width;
    dragged.current = true;
    let next = layout.widths;
    const move = (ev: PointerEvent) => {
      next = { ...layout.widths, [hit.key]: Math.max(MIN_W, Math.round(w0 + ev.clientX - x0)) };
      setLive(next);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setLive(null);
      if (next !== layout.widths) saveWidths(next);
      // Sự kiện click bắn ngay sau pointerup: bỏ qua để không thành bấm sắp xếp.
      window.setTimeout(() => { dragged.current = false; }, 0);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const hiddenHere = onHide ? [] : layout.hidden.filter((h) => keys.includes(h.key));
  const sized = keys.some((k) => layout.widths[k]);
  const t = `[data-ct="${scope}"] table`;
  const css = ths.map(({ key: k, hideable, always }, i) => {
    const n = `:nth-child(${i + 1})`;
    const pad = hideable && always ? `${t} > thead > tr:first-child > ${n}{padding-right:34px}` : '';
    if (hiddenHere.some((h) => h.key === k)) return `${t} > * > tr > ${n}:not([colspan]),${t} > colgroup > col${n}{display:none}`;
    const w = layout.widths[k];
    if (!w) return pad;
    return pad + `${t} > * > tr > ${n}:not([colspan]){width:${w}px!important;min-width:${w}px!important;max-width:${w}px!important}`
      + `${t} > * > tr > ${n}:not([colspan]):not(:focus-within){overflow:hidden;text-overflow:ellipsis}`
      + `${t} > colgroup > col${n}{width:${w}px!important}`;
  }).join('') + (sized ? `${t}:not(.table-fixed){width:max-content!important;min-width:0!important}` : '');

  const link = 'text-blue-700 hover:underline';
  return (
    <div ref={root} data-ct={scope} onPointerMove={onMove} onPointerDown={onDown} onPointerLeave={() => setHover(null)}
      onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } }}
      onContextMenu={(e) => {
        const hit = thAt(e.target);
        if (hit && canHide(hit.key, hit.th)) { e.preventDefault(); hide(hit.key, labelOf(hit.th)); }
      }}>
      {css && <style>{css}</style>}
      {(hiddenHere.length > 0 || sized) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-xs text-slate-600 bg-white border-b border-slate-200">
          {hiddenHere.length > 0 && <span>Cột đang ẩn (bấm để hiện lại):</span>}
          {hiddenHere.map((h) => (
            <button key={h.key} type="button" className={link} onClick={() => save({ ...layout, hidden: layout.hidden.filter((x) => x.key !== h.key) })}>{h.label}</button>
          ))}
          {hiddenHere.length > 1 && <button type="button" className={link} onClick={() => save({ ...layout, hidden: [] })}>Hiện tất cả</button>}
          {sized && <button type="button" className={`${link} ml-auto`} onClick={() => saveWidths({})}>Độ rộng mặc định</button>}
        </div>
      )}
      {children}
      {ths.map(({ th, key, hideable, always }) => createPortal(
        <>
          {hideable && always && (
            <button type="button" data-col-hide title="Ẩn cột này" aria-label="Ẩn cột này"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => hide(key, labelOf(th))}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded opacity-70 hover:opacity-100 focus-visible:opacity-100 hover:bg-white/20">
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          )}
          <span data-col-grip title="Kéo để chỉnh độ rộng cột" className="absolute right-0 inset-y-0 w-2.5 flex items-center justify-end pr-0.5 cursor-col-resize touch-none opacity-60 hover:opacity-100">
            <span className="block w-[3px] h-4 rounded-full bg-[#8FB4E8]" />
          </span>
        </>,
        th, key,
      ))}
      {hover && (
        <button type="button" data-col-hide title="Ẩn cột này" aria-label="Ẩn cột này"
          style={{ position: 'fixed', top: hover.top, left: hover.left, zIndex: 60 }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); hide(hover.key, hover.label); }}
          className="p-1 rounded border border-slate-300 bg-white text-slate-600 shadow-sm hover:text-red-700">
          <EyeOff className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};

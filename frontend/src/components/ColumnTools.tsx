// Bọc quanh một bảng có sẵn để: kéo mép phải tiêu đề chỉnh độ rộng cột, bấm nút trên tiêu đề (hoặc chuột phải) để ẩn cột.
// Không đổi code trong bảng: chỉ thêm CSS theo thứ tự cột. Lưu theo trình duyệt. Tiêu đề phải là MỘT dòng, không gộp ô.
// Cột nhận diện bằng thuộc tính data-col của <th>, không có thì theo thứ tự.
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { EyeOff } from 'lucide-react';

interface Layout { widths: Record<string, number>; hidden: { key: string; label: string }[] }
const EMPTY: Layout = { widths: {}, hidden: [] };
const MIN_W = 48;
const EDGE = 7;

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
  /** Cột không cho ẩn. */
  locked?: string[];
}

export const ColumnTools: React.FC<Props> = ({ id, children, onHide, locked = [] }) => {
  const storeKey = `ta_cols_${id}`;
  const scope = useId().replace(/[^a-zA-Z0-9]/g, '');
  const root = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout>(() => read(storeKey));
  const [keys, setKeys] = useState<string[]>([]);
  const [hover, setHover] = useState<{ key: string; label: string; top: number; left: number } | null>(null);
  const dragged = useRef(false);

  const heads = useCallback(() => [...(root.current?.querySelectorAll<HTMLTableCellElement>('table > thead > tr:first-child > th') ?? [])], []);
  const keyOf = (th: HTMLTableCellElement, i: number) => th.dataset.col || `#${i}`;

  // Bảng có thể đổi số cột sau khi tải xong hoặc khi người dùng chọn cột.
  useLayoutEffect(() => {
    const next = heads().map(keyOf);
    if (next.join('|') !== keys.join('|')) setKeys(next);
  });
  useEffect(() => {
    if (!hover) return;
    const off = () => setHover(null);
    window.addEventListener('scroll', off, true);
    return () => window.removeEventListener('scroll', off, true);
  }, [hover]);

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
    if (!canHide(hit.key, hit.th)) { if (hover) setHover(null); return; }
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
    let next = layout;
    const move = (ev: PointerEvent) => {
      next = { ...layout, widths: { ...layout.widths, [hit.key]: Math.max(MIN_W, Math.round(w0 + ev.clientX - x0)) } };
      setLayout(next);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      save(next);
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
  const css = keys.map((k, i) => {
    const n = `:nth-child(${i + 1})`;
    if (hiddenHere.some((h) => h.key === k)) return `${t} > * > tr > ${n}:not([colspan]),${t} > colgroup > col${n}{display:none}`;
    const w = layout.widths[k];
    if (!w) return '';
    return `${t} > * > tr > ${n}:not([colspan]){width:${w}px!important;min-width:${w}px!important;max-width:${w}px!important}`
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
          {sized && <button type="button" className={`${link} ml-auto`} onClick={() => save({ ...layout, widths: {} })}>Độ rộng mặc định</button>}
        </div>
      )}
      {children}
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

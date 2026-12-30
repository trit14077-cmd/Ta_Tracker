// Chọn ô, copy, dán, kéo xuống trên bảng lớn (bảng FFM 2027; bảng Ứng viên chỉ chọn và copy), theo thói quen Google Sheets.
// Vùng chọn không nằm trong state: chọn và kéo chỉ đổi thuộc tính data-* của các ô đang vẽ, không vẽ lại bảng.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { toast } from '../components/overlay.tsx';
import { clipHtml, clipText, fillArea, parseClip, pasteSize, rectOf, tile, type Rect } from '../../../shared/ffmClipboard.ts';

export interface SheetChange { r: number; c: number; raw: string }
interface Options {
  box: RefObject<HTMLDivElement | null>;
  rows: number;
  cols: number;
  /** Dòng số liệu (khác dòng tổng). */
  isRow: (r: number) => boolean;
  text: (r: number, c: number) => string;
  editable: boolean;
  /** Ghi nhiều ô; clear: xóa trắng bằng phím Delete. */
  onChange: (cells: SheetChange[], clear?: boolean) => void;
  onUndo: () => void;
  /** Số cột đầu luôn được vẽ, và số cột bị bỏ qua (thay bằng một ô trống) ngay sau đó. */
  lead: number;
  skipped: number;
  /** Toạ độ trên bảng, chưa thu phóng. */
  left: (c: number) => number;
  width: (c: number) => number;
  frozen: (c: number) => boolean;
  frozenW: number;
  rowH: number;
  zoom: number;
  /** Số ô đầu dòng không thuộc vùng chọn (ô tick, Thao tác). */
  first?: number;
  /** Mọi dòng đều đang được vẽ, cao thấp khác nhau: cuộn theo vị trí thật của ô thay vì tính từ rowH. */
  measured?: boolean;
  /** Copy kèm bản HTML để Excel giữ số 0 ở đầu SĐT, CCCD. */
  html?: boolean;
  /** Đổi (lọc, sắp lại, ẩn cột) thì bỏ vùng chọn, vì số thứ tự dòng, cột đã chỉ sang ô khác. */
  resetKey: string;
}
type Cell = { r: number; c: number };
const HANDLE = 14;
/** Màn cảm ứng: chạm là sửa ngay như cũ, không có chọn vùng. */
const touchOnly = () => window.matchMedia('(hover: none)').matches;

export function useSheetSelection(options: Options) {
  const o = useRef(options);
  const sel = useRef<{ from: Cell; to: Cell } | null>(null);
  const fill = useRef<Rect | null>(null);
  const marked = useRef<HTMLElement[]>([]);
  const stopDrag = useRef<(() => void) | null>(null);

  const cellOf = (el: Element | null): Cell | null => {
    const td = el?.closest('td'), tr = td?.closest<HTMLElement>('tr[data-l]');
    if (!td || !tr || !o.current.box.current?.contains(tr) || td.hasAttribute('aria-hidden')) return null;
    const { lead, skipped, first = 0 } = o.current, i = td.cellIndex - first;
    if (i < 0) return null;
    return { r: Number(tr.dataset.l), c: i < lead ? i : i - (skipped ? 1 : 0) + skipped };
  };
  const tdOf = ({ r, c }: Cell): HTMLElement | null => {
    const { lead, skipped, box, first = 0 } = o.current;
    if (c >= lead && c < lead + skipped) return null;
    const td = box.current?.querySelector<HTMLTableRowElement>(`tr[data-l="${r}"]`)?.cells[first + (c < lead ? c : c - skipped + (skipped ? 1 : 0))];
    return td && !td.hasAttribute('aria-hidden') ? td : null;
  };

  const paint = () => {
    for (const td of marked.current) for (const k of ['sel', 'edge', 'at', 'corner']) delete td.dataset[k];
    marked.current = [];
    const s = sel.current, el = o.current.box.current;
    if (!s || !el) return;
    const mark = (a: Rect, kind: string) => {
      for (const tr of el.querySelectorAll<HTMLTableRowElement>('tr[data-l]')) {
        const r = Number(tr.dataset.l);
        if (r < a.r0 || r > a.r1) continue;
        for (const td of tr.cells) {
          const at = cellOf(td);
          if (!at || at.c < a.c0 || at.c > a.c1) continue;
          td.dataset.sel = kind;
          td.dataset.edge = `${r === a.r0 ? 't' : ''}${r === a.r1 ? 'b' : ''}${at.c === a.c0 ? 'l' : ''}${at.c === a.c1 ? 'r' : ''}`;
          marked.current.push(td);
        }
      }
    };
    const area = rectOf(s.from, s.to);
    mark(area, 'on');
    if (fill.current) mark(fill.current, 'fill');
    const first = tdOf(s.from), last = tdOf({ r: area.r1, c: area.c1 });
    if (first) first.dataset.at = '';
    if (last && o.current.editable) last.dataset.corner = '';
  };

  useLayoutEffect(() => { o.current = options; });
  useLayoutEffect(() => { sel.current = null; fill.current = null; stopDrag.current?.(); }, [options.resetKey]);
  // Cuộn tới đâu bảng vẽ tới đó: sau mỗi lần vẽ thì tô lại các ô đang chọn.
  useLayoutEffect(paint);
  useEffect(() => () => stopDrag.current?.(), []);

  const select = (from: Cell, to: Cell = from) => { sel.current = { from, to }; paint(); };
  const rowsIn = (r0: number, r1: number) => { const out: number[] = []; for (let r = r0; r <= r1; r += 1) if (o.current.isRow(r)) out.push(r); return out; };

  /** Cuộn cho ô nằm trọn trong khung, không bị tiêu đề hay cột cố định che. */
  const reveal = ({ r, c }: Cell) => {
    const { box, rowH, zoom, left, width, frozen, frozenW } = o.current, el = box.current;
    if (!el) return;
    const head = el.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    if (o.current.measured) {
      const td = tdOf({ r, c })?.getBoundingClientRect(), b = el.getBoundingClientRect();
      if (!td) return;
      const t = b.top + head, bot = b.top + el.clientHeight, lft = b.left + frozenW, rgt = b.left + el.clientWidth;
      if (td.top < t) el.scrollTop -= t - td.top; else if (td.bottom > bot) el.scrollTop += td.bottom - bot;
      if (frozen(c)) return;
      if (td.left < lft) el.scrollLeft -= lft - td.left; else if (td.right > rgt) el.scrollLeft += td.right - rgt;
      return;
    }
    const top = r * rowH * zoom, bottom = top + rowH * zoom, viewH = el.clientHeight - head;
    if (top < el.scrollTop) el.scrollTop = top; else if (bottom > el.scrollTop + viewH) el.scrollTop = bottom - viewH;
    if (frozen(c)) return;
    const l = left(c) * zoom, w = width(c) * zoom, fw = frozenW * zoom;
    if (l < el.scrollLeft + fw) el.scrollLeft = l - fw; else if (l + w > el.scrollLeft + el.clientWidth) el.scrollLeft = l + w - el.clientWidth;
  };
  const move = (dr: number, dc: number, extend = false, far = false) => {
    const s = sel.current;
    if (!s) return;
    const { rows, cols } = o.current, at = extend ? s.to : s.from;
    const clamp = (n: number, max: number) => Math.max(0, Math.min(max - 1, n));
    const to = { r: clamp(at.r + dr * (far ? rows : 1), rows), c: clamp(at.c + dc * (far ? cols : 1), cols) };
    select(extend ? s.from : to, to);
    reveal(to);
  };

  const put = (from: number[], cells: (r: number, i: number, c: number) => string | undefined, c0: number, c1: number) => {
    const out: SheetChange[] = [];
    from.forEach((r, i) => { for (let c = c0; c <= Math.min(c1, o.current.cols - 1); c += 1) { const raw = cells(r, i, c); if (raw !== undefined) out.push({ r, c, raw }); } });
    if (out.length) o.current.onChange(out);
  };
  /** Điền phần kéo thêm bằng cách lặp lại vùng nguồn. */
  const fillFrom = (src: Rect, dest: Rect) => {
    const { text } = o.current, from = rowsIn(src.r0, src.r1), w = src.c1 - src.c0 + 1;
    if (!from.length) return;
    if (dest.r0 > src.r1 || dest.r1 < src.r0) {
      const to = rowsIn(dest.r0, dest.r1), up = dest.r1 < src.r0;
      put(to, (_, i, c) => text(from[up ? tile(i - to.length, 0, from.length) : i % from.length], c), src.c0, src.c1);
    } else put(from, (r, _, c) => text(r, tile(c, src.c0, w)), dest.c0, dest.c1);
  };
  /** Ctrl+D, Ctrl+R: chép dòng đầu (cột đầu) của vùng chọn cho cả vùng; chỉ chọn một dòng thì lấy dòng ngay trên. */
  const fillKey = (down: boolean) => {
    if (!sel.current) return;
    const a = rectOf(sel.current.from, sel.current.to);
    if (down) {
      const list = rowsIn(a.r0, a.r1);
      if (a.r0 === a.r1) { const above = rowsIn(0, a.r0 - 1).pop(); if (above !== undefined) put(list, (_, _i, c) => o.current.text(above, c), a.c0, a.c1); }
      else put(list.slice(1), (_, _i, c) => o.current.text(list[0], c), a.c0, a.c1);
    } else {
      const src = a.c0 === a.c1 ? a.c0 - 1 : a.c0;
      if (src >= 0) put(rowsIn(a.r0, a.r1), (r) => o.current.text(r, src), src + 1, a.c1);
    }
  };

  // Copy và dán đi qua sự kiện của trình duyệt nên không cần xin quyền đọc clipboard.
  useEffect(() => {
    const here = () => {
      const el = o.current.box.current, on = document.activeElement;
      return sel.current && el && on && el.contains(on) && !(on instanceof HTMLInputElement) ? rectOf(sel.current.from, sel.current.to) : null;
    };
    const copy = (e: ClipboardEvent) => {
      const a = here();
      if (!a || !e.clipboardData) return;
      const list = rowsIn(a.r0, a.r1), out: string[][] = [];
      for (const r of list.length ? list : [a.r0]) { const line: string[] = []; for (let c = a.c0; c <= a.c1; c += 1) line.push(o.current.text(r, c)); out.push(line); }
      e.clipboardData.setData('text/plain', clipText(out));
      if (o.current.html) e.clipboardData.setData('text/html', clipHtml(out));
      toast(`Đã copy ${out.length * out[0].length} ô.`);
      e.preventDefault();
    };
    const paste = (e: ClipboardEvent) => {
      const a = here(), raw = e.clipboardData?.getData('text/plain');
      if (!a || !raw || !o.current.editable) return;
      e.preventDefault();
      const clip = parseClip(raw), list = rowsIn(a.r0, o.current.rows - 1);
      const size = pasteSize(clip, Math.max(1, rowsIn(a.r0, a.r1).length), a.c1 - a.c0 + 1), into = list.slice(0, size.rows);
      if (!into.length) return;
      const wide = Math.max(...clip.map((x) => x.length));
      select({ r: into[0], c: a.c0 }, { r: into[into.length - 1], c: Math.min(o.current.cols - 1, a.c0 + size.cols - 1) });
      put(into, (_, i, c) => clip[i % clip.length][(c - a.c0) % wide], a.c0, a.c0 + size.cols - 1);
    };
    document.addEventListener('copy', copy);
    document.addEventListener('paste', paste);
    return () => { document.removeEventListener('copy', copy); document.removeEventListener('paste', paste); };
  }, []);

  /** Con trỏ đang ở ô vuông góc dưới bên phải của vùng chọn. */
  const onHandle = (x: number, y: number): boolean => {
    const s = sel.current;
    if (!s || !o.current.editable) return false;
    const a = rectOf(s.from, s.to), b = tdOf({ r: a.r1, c: a.c1 })?.getBoundingClientRect();
    return !!b && x <= b.right + 2 && x >= b.right - HANDLE && y <= b.bottom + 2 && y >= b.bottom - HANDLE;
  };

  /** Kéo chuột; ra tới mép khung thì bảng tự cuộn theo. */
  const drag = (el: HTMLElement, start: { x: number; y: number }, over: (at: Cell) => void, done: (ok: boolean) => void) => {
    let { x, y } = start, frame = 0;
    const look = () => {
      const b = el.getBoundingClientRect(), head = el.querySelector('thead')?.getBoundingClientRect().bottom ?? b.top;
      const right = b.left + el.clientWidth, bottom = b.top + el.clientHeight;
      const px = Math.max(b.left + 3, Math.min(right - 3, x)), py = Math.max(head + 3, Math.min(bottom - 3, y));
      const at = cellOf(document.elementFromPoint(px, py));
      if (at) over(at);
    };
    const step = () => {
      const b = el.getBoundingClientRect(), head = el.querySelector('thead')?.getBoundingClientRect().bottom ?? b.top;
      const speed = (d: number) => Math.max(0, Math.min(60, d * 2));
      const dy = speed(y - (b.top + el.clientHeight - 24)) - speed(head - y), dx = speed(x - (b.left + el.clientWidth - 24)) - speed(b.left - x);
      if (dx || dy) { el.scrollBy(dx, dy); look(); }
      frame = requestAnimationFrame(step);
    };
    const onMove = (e: MouseEvent) => { if (e.buttons === 0) { end(true); return; } x = e.clientX; y = e.clientY; look(); };
    const onUp = () => end(true);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); end(false); } };
    const end = (ok: boolean) => {
      cancelAnimationFrame(frame);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('keydown', onKey, true);
      stopDrag.current = null;
      done(ok);
    };
    stopDrag.current = () => end(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('keydown', onKey, true);
    frame = requestAnimationFrame(step);
  };

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget, t = e.target as HTMLElement;
    if (e.button !== 0 || !el.contains(t) || touchOnly()) return;
    const start = { x: e.clientX, y: e.clientY };
    if (onHandle(start.x, start.y) && sel.current) {
      e.preventDefault();
      el.focus({ preventScroll: true });
      const src = rectOf(sel.current.from, sel.current.to);
      drag(el, start, (at) => { fill.current = fillArea(src, at); paint(); }, (ok) => {
        const dest = fill.current;
        fill.current = null;
        if (ok && dest) {
          sel.current = { from: { r: Math.min(src.r0, dest.r0), c: Math.min(src.c0, dest.c0) }, to: { r: Math.max(src.r1, dest.r1), c: Math.max(src.c1, dest.c1) } };
          fillFrom(src, dest);
        }
        paint();
      });
      return;
    }
    if (t.closest('input, button')) return;
    const at = cellOf(t);
    if (!at) return;
    const from = e.shiftKey && sel.current ? sel.current.from : at;
    select(from, at);
    if (t.closest('select')) return; // ô Status: vẫn mở danh sách để chọn
    e.preventDefault(); // không bôi đen chữ; focus dưới đây làm ô đang sửa được lưu
    el.focus({ preventScroll: true });
    drag(el, start, (to) => { if (to.r !== sel.current?.to.r || to.c !== sel.current.to.c) select(from, to); }, () => {});
  };
  const onMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (sel.current && !e.buttons) e.currentTarget.toggleAttribute('data-handle', onHandle(e.clientX, e.clientY));
  };

  const edit = () => {
    const s = sel.current;
    if (!s) return;
    reveal(s.from);
    const td = tdOf(s.from);
    const list = td?.querySelector('select');
    if (list) list.focus();
    else if (td) flushSync(() => { td.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const el = e.currentTarget, t = e.target as HTMLElement, ctrl = e.ctrlKey || e.metaKey;
    if (!sel.current || !(t === el || (el.contains(t) && t.closest('td')))) return;
    if (t instanceof HTMLButtonElement) return;
    if (t !== el && !cellOf(t)) return; // ô tick đầu dòng: giữ phím mặc định
    const go = (dr: number, dc: number) => { e.preventDefault(); el.focus({ preventScroll: true }); move(dr, dc); };
    if (t !== el && !ctrl) {
      // Đang gõ trong ô hoặc đang ở danh sách Status: chỉ nhận phím kết thúc.
      if (e.key === 'Tab') go(0, e.shiftKey ? -1 : 1);
      else if (e.key === 'Enter' && t instanceof HTMLInputElement) go(e.shiftKey ? -1 : 1, 0);
      else if (e.key === 'Escape') { e.preventDefault(); el.focus({ preventScroll: true }); }
      return;
    }
    if (t instanceof HTMLInputElement) return;
    const arrows: Record<string, [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] };
    const { editable, rows, cols, onUndo, onChange } = o.current, key = e.key.toLowerCase();
    if (arrows[e.key]) { e.preventDefault(); move(...arrows[e.key], e.shiftKey, ctrl); }
    else if (e.key === 'Tab') go(0, e.shiftKey ? -1 : 1);
    else if (e.key === 'Escape') { sel.current = null; paint(); }
    else if (ctrl && key === 'a') { e.preventDefault(); if (rows && cols) select({ r: 0, c: 0 }, { r: rows - 1, c: cols - 1 }); }
    else if (!editable || e.altKey) return;
    else if (ctrl) {
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); onUndo(); }
      else if (key === 'd') { e.preventDefault(); fillKey(true); }
      else if (key === 'r' && !e.shiftKey) { e.preventDefault(); fillKey(false); }
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      const a = rectOf(sel.current.from, sel.current.to), out: SheetChange[] = [];
      for (const r of rowsIn(a.r0, a.r1)) for (let c = a.c0; c <= a.c1; c += 1) out.push({ r, c, raw: '' });
      onChange(out, true);
    } else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); edit(); }
    // Gõ là thay nội dung ô: ô mở ra với chữ cũ đang được bôi đen, phím vừa gõ rơi vào ô đó.
    else if ((e.key.length === 1 && e.key !== ' ') || e.key === 'Process') edit();
  };
  return { tabIndex: 0, onMouseDown, onMouseMove, onKeyDown };
}

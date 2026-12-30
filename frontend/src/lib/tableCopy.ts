// Quét chọn vùng ô rồi Ctrl+C trên MỌI bảng của app, không cần khai báo ở từng màn: kéo chuột qua các ô,
// hoặc bấm ô đầu rồi giữ Shift bấm ô cuối. Chỉ copy chữ đang hiện, không dán.
// Bảng có dòng data-l (FFM Tổng quan, Report, Ứng viên) tự lo bằng useSheetSelection, ở đây bỏ qua.
import { clipHtml, clipText, copyValue, rectOf, type Rect } from '../../../shared/ffmClipboard.ts';
import { toast } from '../components/overlay.tsx';

type Cell = HTMLTableCellElement;
interface Grid { at: (Cell | undefined)[][]; rect: Map<Cell, Rect> }

const tableOf = (cell: Cell) => cell.closest('table')!;
const cellAt = (el: Element | null): Cell | null => {
  const cell = el?.closest<Cell>('td, th') ?? null, table = cell?.closest('table');
  if (!cell || !table || cell.closest('[aria-hidden="true"]') || table.querySelector('tr[data-l]')) return null;
  return cell;
};
const inHead = (cell: Cell) => Boolean(cell.closest('thead'));

/** Vị trí thật của từng ô, tính cả ô gộp dòng, gộp cột. */
function gridOf(table: HTMLTableElement): Grid {
  const at: Grid['at'] = [...table.rows].map(() => []), rect: Grid['rect'] = new Map();
  [...table.rows].forEach((tr, r) => {
    let c = 0;
    for (const cell of tr.cells) {
      while (at[r][c]) c += 1;
      const r1 = Math.min(at.length - 1, r + Math.max(1, cell.rowSpan) - 1), c1 = c + cell.colSpan - 1;
      for (let y = r; y <= r1; y += 1) for (let x = c; x <= c1; x += 1) at[y][x] = cell;
      rect.set(cell, { r0: r, r1, c0: c, c1 });
      c = c1 + 1;
    }
  });
  return { at, rect };
}
/** Vùng chữ nhật chứa hai ô, nới ra cho trọn các ô gộp. */
function areaOf({ at, rect }: Grid, a: Rect, b: Rect): Rect {
  const lo = rectOf({ r: a.r0, c: a.c0 }, { r: b.r0, c: b.c0 }), hi = rectOf({ r: a.r1, c: a.c1 }, { r: b.r1, c: b.c1 });
  const out = { r0: lo.r0, r1: hi.r1, c0: lo.c0, c1: hi.c1 };
  for (let grown = true; grown;) {
    grown = false;
    for (let r = out.r0; r <= out.r1; r += 1) for (let c = out.c0; c <= out.c1; c += 1) {
      const x = at[r][c] && rect.get(at[r][c]!);
      if (!x || (x.r0 >= out.r0 && x.r1 <= out.r1 && x.c0 >= out.c0 && x.c1 <= out.c1)) continue;
      out.r0 = Math.min(out.r0, x.r0); out.r1 = Math.max(out.r1, x.r1); out.c0 = Math.min(out.c0, x.c0); out.c1 = Math.max(out.c1, x.c1);
      grown = true;
    }
  }
  return out;
}
const shown = (cell: Cell | undefined) => Boolean(cell && cell.getClientRects().length);
function textOf(cell: Cell): string {
  const field = cell.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input:not([type="checkbox"]):not([type="radio"]), select, textarea');
  if (field instanceof HTMLSelectElement) return copyValue(field.selectedOptions[0]?.text ?? '');
  return copyValue(field ? field.value : cell.innerText);
}

/** Khung cuộn gần nhất theo từng chiều, để kéo ra mép thì bảng cuộn theo. */
function scroller(from: Element, axis: 'x' | 'y'): Element | null {
  for (let el = from.parentElement; el; el = el.parentElement) {
    const s = getComputedStyle(el), more = axis === 'x' ? el.scrollWidth > el.clientWidth + 1 : el.scrollHeight > el.clientHeight + 1;
    if (more && /auto|scroll/.test(axis === 'x' ? s.overflowX : s.overflowY)) return el;
  }
  return document.scrollingElement;
}

/** Gắn một lần cho cả trang; trả về hàm gỡ. */
export function installTableCopy(): () => void {
  let anchor: Cell | null = null;
  let range: { table: HTMLTableElement; area: Rect } | null = null;
  let marked: Cell[] = [];
  let stop: (() => void) | null = null;
  // Bảng thêm, bớt hoặc xếp lại dòng thì vùng chọn không còn đúng ô nữa.
  const watch = new MutationObserver((list) => {
    if (list.some((m) => [...m.addedNodes, ...m.removedNodes].some((n) => n instanceof Element && n.matches('tr, td, th, tbody')))) clear();
  });

  function clear() {
    for (const cell of marked) { delete cell.dataset.sel; delete cell.dataset.edge; }
    marked = [];
    range = null;
    watch.disconnect();
  }
  const select = (from: Cell, to: Cell) => {
    const table = tableOf(from), grid = gridOf(table), a = grid.rect.get(from), b = grid.rect.get(to);
    clear();
    if (!a || !b) return;
    const area = areaOf(grid, a, b);
    range = { table, area };
    for (const [cell, x] of grid.rect) {
      if (x.r0 < area.r0 || x.r1 > area.r1 || x.c0 < area.c0 || x.c1 > area.c1) continue;
      cell.dataset.sel = 'on';
      cell.dataset.edge = `${x.r0 === area.r0 ? 't' : ''}${x.r1 === area.r1 ? 'b' : ''}${x.c0 === area.c0 ? 'l' : ''}${x.c1 === area.c1 ? 'r' : ''}`;
      marked.push(cell);
    }
    watch.observe(table, { childList: true, subtree: true });
  };
  /** Kéo xong thả chuột ra vẫn có một cú click vào dòng: chặn lại, không thì dòng bị mở. */
  const eatClick = () => {
    const eat = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); };
    window.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', eat, true), 0);
  };

  const drag = (from: Cell, start: MouseEvent) => {
    const table = tableOf(from), body = !inHead(from);
    let x = start.clientX, y = start.clientY, frame = 0, last: Cell = from, on = false;
    let sx: Element | null = null, sy: Element | null = null;
    /** Phần bảng đang nhìn thấy, trừ tiêu đề đứng yên. */
    const view = () => {
      const bx = sx!.getBoundingClientRect(), by = sy!.getBoundingClientRect(), page = document.scrollingElement;
      const left = sx === page ? 0 : bx.left, top = sy === page ? 0 : by.top;
      const head = body ? table.tHead?.getBoundingClientRect() : undefined;
      // tHead không dính nhưng các ô th thì có: đo ô thay cho thead.
      const stuck = head && Math.max(0, ...[...table.tHead!.querySelectorAll('th')].slice(0, 40).map((th) => (getComputedStyle(th).position === 'sticky' ? th.getBoundingClientRect().bottom : 0)));
      return { left, right: left + sx!.clientWidth, top: Math.max(top, stuck ?? 0), bottom: top + sy!.clientHeight };
    };
    const look = () => {
      const v = view();
      const hit = cellAt(document.elementFromPoint(Math.max(v.left + 3, Math.min(v.right - 3, x)), Math.max(v.top + 3, Math.min(v.bottom - 3, y))));
      if (!hit || tableOf(hit) !== table || hit === last || (body && inHead(hit))) return;
      last = hit;
      select(from, hit);
    };
    const step = () => {
      const v = view(), speed = (d: number) => Math.max(0, Math.min(40, d));
      const dy = speed(y - (v.bottom - 16)) - speed(v.top - y), dx = speed(x - (v.right - 16)) - speed(v.left + 8 - x);
      if (dy) sy!.scrollTop += dy;
      if (dx) sx!.scrollLeft += dx;
      if (dx || dy) look();
      frame = requestAnimationFrame(step);
    };
    const move = (e: MouseEvent) => {
      if (!e.buttons) { stop?.(); return; }
      x = e.clientX; y = e.clientY;
      if (!on) {
        // Còn trong ô đầu: để nguyên cho bôi đen một phần chữ. Ra ô khác mới là quét chọn.
        const hit = cellAt(e.target instanceof Element ? e.target : null);
        if (!hit || hit === from || tableOf(hit) !== table || (body && inHead(hit))) return;
        on = true;
        sx = scroller(table, 'x'); sy = scroller(table, 'y');
        document.documentElement.dataset.cellDrag = '';
        frame = requestAnimationFrame(step);
      }
      getSelection()?.removeAllRanges();
      e.preventDefault();
      look();
    };
    const up = () => { if (on) eatClick(); stop?.(); };
    stop = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up, true);
      delete document.documentElement.dataset.cellDrag;
      stop = null;
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up, true);
  };

  const down = (e: MouseEvent) => {
    if (e.button !== 0) return; // chuột phải: giữ vùng chọn
    stop?.();
    const t = e.target instanceof Element ? e.target : null, cell = cellAt(t);
    const field = t?.closest('input, textarea, select, [contenteditable="true"]');
    if (e.shiftKey && cell && anchor?.isConnected && anchor !== cell && tableOf(anchor) === tableOf(cell) && field !== document.activeElement) {
      e.preventDefault();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      getSelection()?.removeAllRanges();
      select(anchor, cell);
      const done = () => { window.removeEventListener('mouseup', done, true); eatClick(); };
      window.addEventListener('mouseup', done, true);
      return;
    }
    clear();
    anchor = cell;
    if (!cell || field || t?.closest('[draggable="true"]')) return;
    if (t?.closest('a, img')) e.preventDefault(); // không kéo cả đường link đi
    drag(cell, e);
  };
  const copy = (e: ClipboardEvent) => {
    const on = document.activeElement;
    if (!range || !e.clipboardData || on instanceof HTMLInputElement || on instanceof HTMLTextAreaElement || String(getSelection() ?? '')) return;
    const { table, area } = range, { at, rect } = gridOf(table);
    const cols: number[] = [], out: string[][] = [];
    for (let c = area.c0; c <= area.c1; c += 1) if (at.slice(area.r0, area.r1 + 1).some((row) => shown(row[c]))) cols.push(c); // bỏ cột đang ẩn
    for (let r = area.r0; r <= area.r1; r += 1) {
      if (!at[r]?.some(shown)) continue;
      out.push(cols.map((c) => {
        const cell = at[r][c], x = cell && rect.get(cell);
        // Ô gộp: chữ nằm ở ô đầu, các ô còn lại để trống như Excel.
        return cell && x && x.r0 === r && c === cols.find((k) => k >= x.c0) ? textOf(cell) : '';
      }));
    }
    if (!out.length || !cols.length) return;
    e.clipboardData.setData('text/plain', clipText(out));
    e.clipboardData.setData('text/html', clipHtml(out));
    e.preventDefault();
    toast(`Đã copy ${out.length * cols.length} ô.`);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !range) return;
    e.preventDefault(); // cửa sổ đang mở không đóng theo
    stop?.();
    clear();
  };

  document.addEventListener('mousedown', down, true);
  document.addEventListener('copy', copy);
  document.addEventListener('keydown', key, true);
  return () => {
    stop?.();
    clear();
    document.removeEventListener('mousedown', down, true);
    document.removeEventListener('copy', copy);
    document.removeEventListener('keydown', key, true);
  };
}

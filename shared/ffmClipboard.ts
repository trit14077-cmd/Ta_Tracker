// Copy, dán, kéo xuống trên bảng FFM 2027 (như Google Sheets). Hàm thuần: đọc và ghi chữ trong clipboard, chia giá trị vào vùng đích, gộp nhiều ô của một dòng thành một lần lưu.
import type { FfmPosition } from './ffm.ts';
import { applyPositionPatch, recalcPatch, type FfmPatch } from './ffmEdit.ts';

/** Chữ copy từ Sheets, Excel hoặc từ bảng này → từng ô. Ô có xuống dòng hoặc tab nằm trong dấu ngoặc kép. */
export function parseClip(text: string): string[][] {
  const s = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  const rows: string[][] = [[]];
  let i = 0;
  for (;;) {
    let value: string;
    const quoted = s[i] === '"' ? /^"((?:[^"]|"")*)"(?=[\t\n]|$)/.exec(s.slice(i)) : null;
    if (quoted) { value = quoted[1].replace(/""/g, '"'); i += quoted[0].length; }
    else { const from = i; while (i < s.length && s[i] !== '\t' && s[i] !== '\n') i += 1; value = s.slice(from, i); }
    rows[rows.length - 1].push(value);
    if (i >= s.length) return rows;
    if (s[i] === '\n') rows.push([]);
    i += 1;
  }
}

export const clipText = (rows: readonly (readonly string[])[]): string =>
  rows.map((r) => r.map((v) => (/[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join('\t')).join('\n');

/** Số có số 0 ở đầu (SĐT, CCCD), số dài và chữ bắt đầu bằng = + @ -: Excel tự đổi thành số hoặc công thức nếu không ghi rõ là chữ. */
const asText = (v: string): boolean => /^0[\d ]+$|^\d{12,}$|^[=+@-]./.test(v);
/** Bản HTML đi kèm chữ thường khi copy, để Excel giữ nguyên số 0 ở đầu. */
export const clipHtml = (rows: readonly (readonly string[])[]): string => {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br style="mso-data-placement:same-cell">');
  return `<meta charset="utf-8"><table>${rows.map((r) => `<tr>${r.map((v) => `<td${asText(v) ? ` style="mso-number-format:'\\@'"` : ''}>${esc(v)}</td>`).join('')}</tr>`).join('')}</table>`;
};

/** Chữ đang hiện trên bảng → chữ để copy: số có dấu ngăn hàng nghìn và tiền thành số trơn cho Excel tính được, dấu gạch của ô trống thành trống. */
export function copyValue(shown: string): string {
  const v = shown.replace(/\u00a0/g, ' ').replace(/[ \t]*\n\s*/g, '\n').trim();
  if (/^[—–-]$/.test(v)) return '';
  return /^\(?-?[1-9]\d{0,2}([.,]\d{3})+\)?( ?[₫đ])?$/.test(v) ? v.replace(/[.,₫đ ]/g, '') : v;
}

/** Vùng dán: vùng đang chọn chia hết cho phần đã copy thì lặp lại cho đầy, không thì dán đúng cỡ đã copy. */
export function pasteSize(clip: readonly (readonly string[])[], rows: number, cols: number): { rows: number; cols: number } {
  const h = clip.length, w = Math.max(...clip.map((r) => r.length));
  return rows % h === 0 && cols % w === 0 ? { rows, cols } : { rows: h, cols: w };
}

export interface Rect { r0: number; r1: number; c0: number; c1: number }
export const rectOf = (a: { r: number; c: number }, b: { r: number; c: number }): Rect =>
  ({ r0: Math.min(a.r, b.r), r1: Math.max(a.r, b.r), c0: Math.min(a.c, b.c), c1: Math.max(a.c, b.c) });

/** Kéo ô vuông ở góc tới ô `to`: kéo theo một chiều (chiều đi xa hơn). Trả về phần được điền thêm, null là chưa ra khỏi vùng chọn. */
export function fillArea(src: Rect, to: { r: number; c: number }): Rect | null {
  const down = to.r - src.r1, up = src.r0 - to.r, right = to.c - src.c1, left = src.c0 - to.c;
  const most = Math.max(down, up, right, left);
  if (most <= 0) return null;
  if (most === down) return { ...src, r0: src.r1 + 1, r1: to.r };
  if (most === up) return { ...src, r0: to.r, r1: src.r0 - 1 };
  if (most === right) return { ...src, c0: src.c1 + 1, c1: to.c };
  return { ...src, c0: to.c, c1: src.c0 - 1 };
}
/** Ô nguồn của ô đích khi kéo điền: lặp lại phần nguồn theo đúng nhịp, cả khi kéo lên hoặc sang trái. */
export const tile = (at: number, from: number, size: number): number => from + ((((at - from) % size) + size) % size);

/** Gộp patch sau đè lên patch trước, theo từng ô của từng tuần. */
function merge(a: FfmPatch, b: FfmPatch): FfmPatch {
  if (!b.weeks) return { ...a, ...b, ...(a.weeks ? { weeks: a.weeks } : {}) };
  const weeks = { ...a.weeks };
  for (const [w, v] of Object.entries(b.weeks)) weeks[w] = { ...weeks[w], ...v };
  return { ...a, ...b, weeks };
}

/** Sửa nhiều ô của một dòng: tính lại lần lượt từng ô, đúng như sửa tay từng ô, rồi gộp thành một patch để lưu một lần. */
export function applyEdits(p: FfmPosition, edits: readonly FfmPatch[]): { next: FfmPosition; patch: FfmPatch } {
  let next = p, patch: FfmPatch = {};
  for (const e of edits) {
    const step = recalcPatch(next, e);
    next = applyPositionPatch(next, step);
    patch = merge(patch, step);
  }
  return { next, patch };
}

/** Patch trả các ô vừa sửa về số cũ, cho nút Hoàn tác và khi lưu lỗi. */
export function undoPatch(before: FfmPosition, patch: FfmPatch): FfmPatch {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(patch)) if (k !== 'weeks') out[k] = before[k as keyof FfmPosition] ?? '';
  if (patch.weeks) {
    out.weeks = Object.fromEntries(Object.entries(patch.weeks).map(([w, v]) => [w, Object.fromEntries(
      Object.keys(v).map((f) => [f, (before.weeks[w] as Record<string, number | string | null> | undefined)?.[f] ?? null]))]));
  }
  return out as FfmPatch;
}

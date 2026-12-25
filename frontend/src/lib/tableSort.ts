export type SortDir = 'asc' | 'desc';

const isBlank = (v: unknown) => v === null || v === undefined || v === '';
/** So sánh số theo số, chữ theo tiếng Việt; ô trống luôn xuống cuối dù xếp chiều nào. */
export function compareCells(a: unknown, b: unknown, dir: SortDir): number {
  if (isBlank(a) || isBlank(b)) return isBlank(a) === isBlank(b) ? 0 : isBlank(a) ? 1 : -1;
  const d = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'vi', { numeric: true, sensitivity: 'base' });
  return dir === 'asc' ? d : -d;
}

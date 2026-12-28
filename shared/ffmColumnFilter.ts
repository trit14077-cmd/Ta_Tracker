// Lọc trên tiêu đề cột của bảng FFM (Tổng quan). Khóa cột: "site", "position"... hoặc "53|status" (tuần|cột).
import type { FfmPosition, FfmWeekField } from './ffm.ts';

export type ColumnFilters = Record<string, string[] | undefined>;
const PERCENT = new Set(['ffm_ap', 'ffm_rq']);

/** Giá trị một ô như đang hiện trên bảng; '' = trống. */
export function columnValue(p: FfmPosition, key: string): string {
  const [week, field] = key.includes('|') ? key.split('|') : ['', key];
  const v: unknown = week ? p.weeks[week]?.[field as FfmWeekField] : p[field as keyof FfmPosition];
  if (v === null || v === undefined) return '';
  return typeof v === 'number' && PERCENT.has(field) ? `${Math.round(v * 100)}%` : String(v).trim();
}

/** Bộ lọc của tuần không còn hiện trên bảng thì không áp, tránh mất dòng mà không thấy lý do. */
export function activeFilters(filters: ColumnFilters, weeks: string[]): [string, string[]][] {
  return Object.entries(filters).filter((e): e is [string, string[]] => Boolean(e[1]) && (!e[0].includes('|') || weeks.includes(e[0].split('|')[0])));
}

export function applyColumnFilters(rows: FfmPosition[], active: [string, string[]][]): FfmPosition[] {
  return active.length ? rows.filter((p) => active.every(([k, vals]) => vals.includes(columnValue(p, k)))) : rows;
}

/** Các giá trị để chọn: lấy từ dòng còn lại sau khi áp bộ lọc của cột khác, như Excel. */
export function columnOptions(rows: FfmPosition[], active: [string, string[]][], key: string): string[] {
  const left = applyColumnFilters(rows, active.filter(([k]) => k !== key));
  return [...new Set(left.map((p) => columnValue(p, key)))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b, 'vi', { numeric: true }));
}

// View đã lưu của bảng FFM theo sheet 2027: cột và tuần đang ẩn, dòng tổng nhóm, bộ lọc tiêu đề cột, bộ lọc trên thanh lọc. Nhớ trên máy.
import type { ColumnFilters } from '../../../shared/ffmColumnFilter.ts';
import type { FfmFilter } from '../../../shared/ffm.ts';

export interface FfmSheetView { hidden: string[]; groupTotals: boolean; columns: ColumnFilters; filter: FfmFilter }
const STORE = 'ffm-sheet-view';
/** Bản trước tự nhớ riêng các cột ẩn ở khóa này. */
const OLD_HIDDEN = 'ffm-sheet-hidden';
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const entries = (v: unknown) => (v && typeof v === 'object' ? Object.entries(v) : []);

export function readFfmView(): FfmSheetView {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || 'null') as Record<string, unknown> | null;
    if (!v) return { hidden: texts(JSON.parse(localStorage.getItem(OLD_HIDDEN) || '[]')), groupTotals: false, columns: {}, filter: {} };
    return {
      hidden: texts(v.hidden), groupTotals: v.groupTotals === true,
      columns: Object.fromEntries(entries(v.columns).filter(([, x]) => Array.isArray(x)).map(([k, x]) => [k, texts(x)])),
      // Bản trước lưu mỗi ô lọc một giá trị (chữ).
      filter: Object.fromEntries(entries(v.filter).map(([k, x]) => [k, typeof x === 'string' ? texts([x]) : texts(x)]).filter(([, x]) => x.length)) as FfmFilter,
    };
  } catch { return { hidden: [], groupTotals: false, columns: {}, filter: {} }; }
}

/** false = trình duyệt chặn lưu trữ. */
export function saveFfmView(v: FfmSheetView): boolean {
  try { localStorage.setItem(STORE, JSON.stringify(v)); return true; } catch { return false; }
}

/** So hai view, không kể thứ tự chọn. */
export function viewKey(v: FfmSheetView): string {
  const sorted = (o: object) => Object.entries(o).filter(([, x]) => x !== undefined && x !== '').map(([k, x]) => [k, Array.isArray(x) ? [...x].sort() : x]).sort(([a], [b]) => String(a).localeCompare(String(b)));
  return JSON.stringify([[...v.hidden].sort(), v.groupTotals, sorted(v.columns), sorted(v.filter)]);
}

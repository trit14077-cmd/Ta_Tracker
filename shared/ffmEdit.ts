// Tab FFM: sửa số liệu trực tiếp (migration 0062). Hàm thuần: đổi ô nhập thành patch gửi lên RPC và cập nhật bản ghi trên màn hình.
import { parseFfmCell, type FfmPosition } from './ffm.ts';

/** Trường cấp vị trí (không theo tuần). */
export const POSITION_FIELDS = ['site', 'position', 'pic', 'rank', 'ap'] as const;
export type PositionField = (typeof POSITION_FIELDS)[number];

/** Trường theo tuần, hiển thị trên bảng FFM. */
export type WeekEditField = 'request' | 'actual_begin' | 'actual_end' | 'incoming' | 'ffm_ap' | 'ffm_rq' | 'gap' | 'attrition' | 'status' | 'ob' | 'remark';

/** Các lựa chọn của cột Status (đúng chữ đang dùng trên Sheet). */
export const STATUS_OPTIONS = ['Critical', 'Urgent', 'On-hold', 'Closed'] as const;

/** Trường kiểu chữ trong tuần; các trường còn lại là số hoặc phần trăm. */
const TEXT_WEEK_FIELDS: ReadonlySet<WeekEditField> = new Set(['status', 'remark']);

export type FfmPatch = {
  site?: string;
  position?: string;
  pic?: string;
  rank?: string;
  ap?: number;
  weeks?: Record<string, Record<string, number | string | null>>;
};

/** Đổi chữ người dùng nhập thành giá trị lưu. Số/% dùng cùng quy tắc với lúc nhập từ sheet; ô trống thành null. */
export function parseWeekInput(field: WeekEditField, raw: string): number | string | null {
  if (TEXT_WEEK_FIELDS.has(field)) {
    const s = raw.trim();
    return s === '' ? null : s;
  }
  return parseFfmCell(raw);
}

/** Patch cho một ô theo tuần, ví dụ { weeks: { "15": { request: 3 } } }. Ô số nhập chữ thì trả về lỗi tiếng Việt. */
export function weekPatch(week: string, field: WeekEditField, raw: string): FfmPatch | string {
  const v = parseWeekInput(field, raw);
  if (typeof v === 'string' && !TEXT_WEEK_FIELDS.has(field)) return 'Ô này chỉ nhận số hoặc phần trăm (VD: 12 hoặc 89%).';
  return { weeks: { [week]: { [field]: v } } };
}

/** Patch cho một trường cấp vị trí. AP phải là số nguyên không âm; trả về lỗi tiếng Việt nếu sai. */
export function positionPatch(field: PositionField, raw: string): FfmPatch | string {
  if (field === 'ap') {
    const s = raw.trim();
    if (!/^\d+$/.test(s)) return 'AP phải là số nguyên không âm.';
    return { ap: Number(s) };
  }
  const s = raw.trim();
  if (field === 'position' && s === '') return 'Vị trí không được để trống.';
  return { [field]: s } as FfmPatch;
}

/** Áp patch lên bản ghi (bản sao) để màn hình cập nhật ngay, khớp với cách RPC gộp theo tuần. */
export function applyPositionPatch(p: FfmPosition, patch: FfmPatch): FfmPosition {
  const next: FfmPosition = { ...p, weeks: { ...p.weeks } };
  if (patch.site !== undefined) next.site = patch.site;
  if (patch.position !== undefined) next.position = patch.position;
  if (patch.pic !== undefined) next.pic = patch.pic;
  if (patch.rank !== undefined) next.rank = patch.rank;
  if (patch.ap !== undefined) next.ap = patch.ap;
  for (const [wk, fields] of Object.entries(patch.weeks ?? {})) {
    next.weeks[wk] = { ...(next.weeks[wk] ?? {}), ...fields } as FfmPosition['weeks'][string];
  }
  return next;
}

// Tab FFM: sửa số liệu trực tiếp (migration 0062). Hàm thuần: đổi ô nhập thành patch gửi lên RPC và cập nhật bản ghi trên màn hình.
import { parseFfmCell, PREV_YEAR_WEEK, type FfmPosition } from './ffm.ts';
import { ratios } from './ffmTransfer.ts';

/** Trường cấp vị trí (không theo tuần). */
export const POSITION_FIELDS = ['region', 'location', 'dept', 'sub_dept', 'site', 'position', 'pic', 'rank', 'ap'] as const;
export type PositionField = (typeof POSITION_FIELDS)[number];

/** Trường theo tuần, hiển thị trên bảng FFM. */
export type WeekEditField = 'request' | 'actual_begin' | 'actual_end' | 'incoming' | 'ffm_ap' | 'ffm_rq' | 'gap' | 'attrition' | 'status' | 'needs' | 'ob' | 'remark';

/** Các lựa chọn của cột Status (đúng chữ đang dùng trên Sheet). */
export const STATUS_OPTIONS = ['Critical', 'Urgent', 'On-hold', 'Closed'] as const;

/** Trường kiểu chữ trong tuần; các trường còn lại là số hoặc phần trăm. */
const TEXT_WEEK_FIELDS: ReadonlySet<WeekEditField> = new Set(['status', 'remark']);

/** Vùng hợp lệ của bảng FFM. */
export const FFM_REGIONS = ['Miền Bắc', 'Miền Nam', 'Miền Trung'] as const;

export type FfmPatch = {
  region?: string;
  location?: string;
  /** Cột "Unit" của bảng 2027. */
  dept?: string;
  /** Cột "Dept" của bảng 2027. */
  sub_dept?: string;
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
  if (field === 'dept' && s === '') return 'Unit không được để trống.';
  if (field === 'region' && !(FFM_REGIONS as readonly string[]).includes(s)) return `Region phải là một trong: ${FFM_REGIONS.join(', ')}.`;
  return { [field]: s } as FfmPatch;
}

/** Áp patch lên bản ghi (bản sao) để màn hình cập nhật ngay, khớp với cách RPC gộp theo tuần. */
export function applyPositionPatch(p: FfmPosition, patch: FfmPatch): FfmPosition {
  const next: FfmPosition = { ...p, weeks: { ...p.weeks } };
  for (const k of ['region', 'location', 'dept', 'sub_dept'] as const) if (patch[k] !== undefined) next[k] = patch[k];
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

/**
 * App tự tính lại sau khi sửa, theo công thức sheet FFM_2027: Actual End = Actual Begin + OB − Attrition,
 * GAP/Needs = Needs − OB, rồi GAP, FFM/RQ, FFM/AP. Thuyên chuyển cộng/trừ riêng khi hiển thị (ffmTransfer.ts).
 * Actual End đổi bao nhiêu thì Actual Begin và Actual End của các tuần sau dịch bấy nhiêu.
 * p là số đã lưu (chưa cộng thuyên chuyển). Trả về patch đã kèm các ô tính lại.
 */
export function recalcPatch(p: FfmPosition, patch: FfmPatch): FfmPatch {
  const isNum = (x: unknown): x is number => typeof x === 'number';
  const ap = patch.ap ?? p.ap;
  const weeks: Record<string, Record<string, number | string | null>> = {};
  const set = (w: string, v: Record<string, unknown>) => { weeks[w] = { ...weeks[w], ...(v as Record<string, number>) }; };
  for (const [w, fields] of Object.entries(patch.weeks ?? {})) set(w, fields);

  const all = Object.keys(p.weeks).filter((w) => w !== PREV_YEAR_WEEK).sort((a, b) => Number(a) - Number(b));
  // Tuần của năm trước không có AP để so (AP trên dòng là của năm nay) và không đẩy chênh lệch sang tuần 1.
  const ratiosOf = (w: string, v: Parameters<typeof ratios>[1], end: number) => {
    const { ffm_ap, ...rest } = ratios(ap, v, end);
    return w === PREV_YEAR_WEEK ? rest : { ...rest, ffm_ap };
  };
  for (const [w, fields] of Object.entries(patch.weeks ?? {})) {
    const next = { ...(p.weeks[w] ?? {}), ...fields };
    const flow = ['actual_begin', 'ob', 'attrition'].some((f) => f in fields);
    if ('ob' in fields || 'needs' in fields) set(w, { gap_needs: (isNum(next.needs) ? next.needs : 0) - (isNum(next.ob) ? next.ob : 0) });
    if (!flow && !('request' in fields)) continue;
    let end = next.actual_end;
    // Actual Begin trống tính là 0, trừ khi tuần đó đã có Actual End khác 0 (số cũ nhập thiếu Begin).
    const begin = isNum(next.actual_begin) ? next.actual_begin : end ? null : 0;
    if (flow && begin !== null) {
      end = begin + (isNum(next.ob) ? next.ob : 0) - (isNum(next.attrition) ? next.attrition : 0);
      set(w, { actual_end: end });
      const delta = isNum(p.weeks[w]?.actual_end) ? end - (p.weeks[w].actual_end as number) : 0;
      if (delta && w !== PREV_YEAR_WEEK) {
        for (const later of all.filter((x) => Number(x) > Number(w))) {
          const v = p.weeks[later];
          if (!isNum(v.actual_end)) continue;
          const e = v.actual_end + delta;
          set(later, { ...(isNum(v.actual_begin) ? { actual_begin: v.actual_begin + delta } : {}), actual_end: e, ...ratios(ap, v, e) });
        }
      }
    }
    if (isNum(end)) set(w, ratiosOf(w, next, end));
  }
  if (patch.ap !== undefined) {
    for (const w of all) {
      const e = p.weeks[w].actual_end;
      if (isNum(e)) set(w, { ffm_ap: ap ? e / ap : 1 });
    }
  }
  return Object.keys(weeks).length ? { ...patch, weeks } : patch;
}

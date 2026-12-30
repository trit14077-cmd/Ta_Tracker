// Ô lọc TA tự thêm: chọn trường bất kỳ trong hồ sơ rồi lọc. Lưu thành một chuỗi JSON trong FilterValues.extra (0122).
import { FIELD_BY_KEY, VISIBLE_FIELDS, type FieldDefinition } from '../../../shared/fieldCatalog.ts';
import { formatIsoDateToDisplay } from '../../../shared/validation.ts';

export interface ExtraCond { in?: string[]; like?: string; from?: string; to?: string; has?: boolean }
export type ExtraMap = Record<string, ExtraCond>;
export type ExtraKind = 'list' | 'text' | 'date' | 'number' | 'has';

/** Trường đã có ô lọc cố định, hoặc tính ra khi đọc. */
const FIXED = new Set(['pic', 'position', 'site', 'source', 'r1_status', 'r2_status', 'ob_status', 'emp_status', 'tenor', 'ob_month',
  'r1_date', 'r2_date', 'ob_date', 'wd_process', 'wd_step', 'pending_at']);
export const EXTRA_FIELDS: FieldDefinition[] = VISIBLE_FIELDS.filter((f) => !FIXED.has(f.key));
const ALLOWED = new Set(EXTRA_FIELDS.map((f) => f.key));

export function extraKind(f: FieldDefinition): ExtraKind {
  if (f.type === 'document' || f.key === 'cv_file' || f.key === 'cv_link') return 'has';
  if (f.type === 'date' || f.type === 'readonly_timestamp') return 'date';
  if (f.type === 'money' || f.type === 'percentage') return 'number';
  return f.dropdownListKey ? 'list' : 'text';
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
function cleanCond(raw: unknown): ExtraCond | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const out: ExtraCond = {};
  if (Array.isArray(r.in) && r.in.length) out.in = [...new Set(r.in.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 200)))].sort();
  if (str(r.like)) out.like = str(r.like);
  if (str(r.from)) out.from = str(r.from);
  if (str(r.to)) out.to = str(r.to);
  if (typeof r.has === 'boolean') out.has = r.has;
  return Object.keys(out).length ? out : null;
}

/** Ô lọc có sẵn, người dùng ẩn được. clear = các phần của bộ lọc phải xóa khi ẩn ô. */
export const BUILTIN_FILTERS: { key: string; label: string; clear: string[] }[] = [
  ...([['pic', 'PIC phụ trách'], ['position', 'Vị trí (Position)'], ['site', 'Điểm làm việc (Site)'], ['source', 'Nguồn chính (Source)'],
    ['r1_status', 'Kết quả V1 (R1_STT)'], ['r2_status', 'Kết quả V2 (R2_STT)'], ['ob_status', 'Trạng thái OB (OB Status)'], ['emp_status', 'Làm việc (Emp_STT)'],
    ['tenor', 'Thâm niên (Tenor)'], ['wd_process', 'Quy trình (WD)'], ['wd_step', 'Bước (WD)'], ['pending_at', 'Pending ai'], ['ob_month', 'Tháng OB'],
    ['loss', 'Lý do mất ứng viên'], ['rehire', 'Không nên tuyển lại']] as const).map(([key, label]) => ({ key, label, clear: [key] })),
  { key: 'r1_from_display', label: 'Ngày R1 (R1_Date)', clear: ['r1_from_display', 'r1_to_display'] },
  { key: 'r2_from_display', label: 'Ngày R2 (R2_Date)', clear: ['r2_from_display', 'r2_to_display'] },
  { key: 'ob_from_display', label: 'Ngày OB (OBD)', clear: ['ob_from_display', 'ob_to_display'] },
  { key: 'stuck', label: 'Kẹt bước', clear: ['stuck'] },
  { key: 'dup', label: 'Trùng SĐT', clear: ['dup'] },
];
const BUILTIN_KEYS = new Set(BUILTIN_FILTERS.map((b) => b.key));

/** Bố cục ô lọc của một người: 'rank' = ô tự thêm, '-pic' = ô có sẵn đã ẩn. Trống = mặc định. */
export const cleanFields = (raw: unknown): string[] =>
  (Array.isArray(raw) ? [...new Set(raw.filter((k): k is string => typeof k === 'string' && (ALLOWED.has(k) || (k[0] === '-' && BUILTIN_KEYS.has(k.slice(1))))))] : []);
/** Bố cục từ danh sách ô muốn hiện. */
export const layoutOf = (shown: string[]): string[] =>
  cleanFields([...BUILTIN_FILTERS.filter((b) => !shown.includes(b.key)).map((b) => `-${b.key}`), ...shown.filter((k) => ALLOWED.has(k))]);

/** Bỏ trường lạ và điều kiện trống, xếp theo tên trường: hai bộ lọc giống nhau ra cùng một chuỗi. */
export function stringifyExtra(m: Record<string, unknown>): string {
  const out: ExtraMap = {};
  for (const k of Object.keys(m).sort()) {
    const c = ALLOWED.has(k) ? cleanCond(m[k]) : null;
    if (c) out[k] = c;
  }
  return Object.keys(out).length ? JSON.stringify(out) : '';
}
export function parseExtra(s: string | undefined): ExtraMap {
  if (!s) return {};
  try {
    const o: unknown = JSON.parse(s);
    const clean = o && typeof o === 'object' ? stringifyExtra(o as Record<string, unknown>) : '';
    return clean ? (JSON.parse(clean) as ExtraMap) : {};
  } catch {
    return {};
  }
}
export const setExtra = (s: string, key: string, cond: ExtraCond | undefined): string => stringifyExtra({ ...parseExtra(s), [key]: cond });

/** Chữ trên thẻ lọc đang bật. raw = là dữ liệu, không dịch. */
export function extraText(key: string, c: ExtraCond): { label: string; value: string; raw: boolean } {
  const f = FIELD_BY_KEY[key];
  const label = f.label;
  if (c.has !== undefined) return { label, value: c.has ? 'Đã có' : 'Chưa có', raw: false };
  if (c.in) return { label, value: c.in.map((v) => v || '(Trống)').join(', '), raw: true };
  if (c.like) return { label, value: `"${c.like}"`, raw: true };
  const show = (v: string) => (extraKind(f) === 'date' ? formatIsoDateToDisplay(v) : Number(v).toLocaleString('vi-VN'));
  return { label, value: c.from && c.to ? `${show(c.from)} → ${show(c.to)}` : c.from ? `≥ ${show(c.from)}` : `≤ ${show(c.to ?? '')}`, raw: true };
}

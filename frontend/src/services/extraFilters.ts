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

export const cleanFields = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.filter((k): k is string => ALLOWED.has(k)))] : []);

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

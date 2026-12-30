// Task 29: phần logic thuần của bộ lọc đã lưu (không gọi mạng, có unit test).
import { cleanFields, extraText, parseExtra, setExtra, stringifyExtra } from './extraFilters.ts';
import { REASON_GROUP_LABEL } from '../../../shared/reasonRules.ts';

export const MAX_PERSONAL_FILTERS = 10;
export const FILTER_KIND = 'candidate_filter';

/** Các ô lọc được lưu (giống state `filters` của CandidateTableView). */
export interface FilterValues {
  pic: string;
  position: string;
  site: string;
  source: string;
  r1_status: string;
  r2_status: string;
  ob_status: string;
  emp_status: string;
  tenor: string;
  date_from_display: string;
  date_to_display: string;
  r1_from_display: string;
  r1_to_display: string;
  r2_from_display: string;
  r2_to_display: string;
  ob_from_display: string;
  ob_to_display: string;
  ob_month: string;
  wd_process: string;
  wd_step: string;
  /** Pending ai: gõ một phần tên. */
  pending_at: string;
  /** Ô lọc tự thêm, chuỗi JSON (xem extraFilters.ts). */
  extra: string;
  region: string;
  location: string;
  archived: boolean;
  dup: boolean;
  stuck: '' | 'stuck' | 'treo';
  loss: string;
  rehire: boolean;
}

export const EMPTY_FILTERS: FilterValues = {
  pic: '', position: '', site: '', source: '', r1_status: '', r2_status: '', ob_status: '', emp_status: '', tenor: '',
  date_from_display: '', date_to_display: '', r1_from_display: '', r1_to_display: '', r2_from_display: '', r2_to_display: '',
  ob_from_display: '', ob_to_display: '', ob_month: '', region: '', location: '',
  wd_process: '', wd_step: '', pending_at: '', extra: '',
  archived: false, dup: false, stuck: '', loss: '', rehire: false,
};

/** Các ô chọn được nhiều giá trị. Lưu thành một chuỗi nối bằng SEP; một giá trị thì y như bộ lọc đã lưu trước đây. */
const MULTI_KEYS: readonly string[] = ['pic', 'position', 'site', 'source', 'r1_status', 'r2_status', 'ob_status', 'emp_status', 'tenor', 'loss', 'wd_process', 'wd_step'];
const SEP = '\u001f';
export const splitValues = (v: string | undefined): string[] => (v ?? '').split(SEP).filter((x) => x.trim() !== '');
/** Bỏ trùng và xếp thứ tự, để hai bộ lọc giống nhau luôn ra cùng một chuỗi. */
export const joinValues = (vs: readonly string[] | undefined): string => [...new Set(vs ?? [])].filter((x) => x.trim() !== '').sort().join(SEP);
/** Tháng OB gõ nhiều tháng cách nhau bằng dấu phẩy: "Nov'26, Dec'26". */
export const obMonthValues = (text: string): string => joinValues(text.split(',').map((x) => x.trim()));

export interface SavedFilter {
  /** 'p:<id>' bộ lọc riêng, 's:<id>' bộ lọc dùng chung. */
  key: string;
  name: string;
  shared: boolean;
  filters: Partial<FilterValues>;
  sortBy: string;
  sortDir: 'asc' | 'desc';
}

interface PersonalItem {
  id: string;
  name: string;
  filters: Partial<FilterValues>;
  sortBy: string;
  sortDir: 'asc' | 'desc';
}
export interface PersonalStore {
  /** Các trường người dùng tự thêm ô lọc. */
  fields?: string[];
  items: PersonalItem[];
  default: string | null;
}

const STRING_KEYS = Object.keys(EMPTY_FILTERS).filter((k) => typeof EMPTY_FILTERS[k as keyof FilterValues] === 'string');
const BOOL_KEYS = Object.keys(EMPTY_FILTERS).filter((k) => typeof EMPTY_FILTERS[k as keyof FilterValues] === 'boolean');

/** Chỉ giữ ô lọc có giá trị, đúng kiểu (bỏ khóa lạ, chuỗi rỗng, false). */
export function compactFilters(f: Partial<Record<string, unknown>>): Partial<FilterValues> {
  const out: Record<string, unknown> = {};
  for (const k of STRING_KEYS) {
    const v = f[k];
    if (typeof v !== 'string') continue;
    const clean = k === 'extra' ? stringifyExtra(parseExtra(v)) : MULTI_KEYS.includes(k) ? joinValues(splitValues(v).map((x) => x.slice(0, 200))) : v.slice(0, 200);
    if (clean.trim() !== '') out[k] = clean;
  }
  for (const k of BOOL_KEYS) if (f[k] === true) out[k] = true;
  if (out.stuck !== undefined && out.stuck !== 'stuck' && out.stuck !== 'treo') delete out.stuck;
  return out as Partial<FilterValues>;
}

/** Bộ lọc đầy đủ khi áp: ô không lưu thì về trống. */
export function expandFilters(f: Partial<FilterValues>): FilterValues {
  return { ...EMPTY_FILTERS, ...compactFilters(f as Record<string, unknown>) };
}

export function countActive(f: Partial<FilterValues>): number {
  return Object.keys(compactFilters(f as Record<string, unknown>)).length;
}

export function normName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, 80);
}

export function parseStore(raw: unknown): PersonalStore {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const items = Array.isArray(o.items) ? o.items : [];
  const clean: PersonalItem[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const r = it as Record<string, unknown>;
    const id = String(r.id || '');
    const name = normName(String(r.name || ''));
    if (!id || !name) continue;
    clean.push({
      id,
      name,
      filters: compactFilters((r.filters || {}) as Record<string, unknown>),
      sortBy: String(r.sortBy || 'id'),
      sortDir: r.sortDir === 'asc' ? 'asc' : 'desc',
    });
  }
  const fields = cleanFields(o.fields);
  return { ...(fields.length ? { fields } : {}), items: clean.slice(0, MAX_PERSONAL_FILTERS), default: typeof o.default === 'string' ? o.default : null };
}

/** Thêm bộ lọc riêng. Lỗi (chuỗi) nếu trống tên, trùng tên, hoặc đã đủ 10. */
export function addPersonal(store: PersonalStore, name: string, filters: Partial<FilterValues>, sortBy: string,
                            sortDir: 'asc' | 'desc', id: string): PersonalStore | string {
  const n = normName(name);
  if (!n) return 'Nhập tên bộ lọc.';
  if (store.items.length >= MAX_PERSONAL_FILTERS) return `Tối đa ${MAX_PERSONAL_FILTERS} bộ lọc. Xóa bớt rồi lưu lại.`;
  if (store.items.some((x) => x.name.toLowerCase() === n.toLowerCase())) return `Đã có bộ lọc tên "${n}".`;
  return { ...store, items: [...store.items, { id, name: n, filters: compactFilters(filters as Record<string, unknown>), sortBy, sortDir }] };
}

export function renamePersonal(store: PersonalStore, id: string, name: string): PersonalStore | string {
  const n = normName(name);
  if (!n) return 'Nhập tên bộ lọc.';
  if (store.items.some((x) => x.id !== id && x.name.toLowerCase() === n.toLowerCase())) return `Đã có bộ lọc tên "${n}".`;
  return { ...store, items: store.items.map((x) => (x.id === id ? { ...x, name: n } : x)) };
}

export function removePersonal(store: PersonalStore, id: string): PersonalStore {
  return { ...store, items: store.items.filter((x) => x.id !== id), default: store.default === `p:${id}` ? null : store.default };
}

export function toSaved(store: PersonalStore): SavedFilter[] {
  return store.items.map((x) => ({ key: `p:${x.id}`, name: x.name, shared: false, filters: x.filters, sortBy: x.sortBy, sortDir: x.sortDir }));
}


/** Một bộ lọc đang bật, để hiện thành thẻ gỡ được. clear = phần cần đặt lại khi gỡ. raw = giá trị là dữ liệu, không dịch. */
export interface ActiveFilter { key: string; label: string; value: string; raw: boolean; clear: Partial<FilterValues> }
const CHIP_LABEL: [keyof FilterValues, string][] = [
  ['pic', 'PIC'], ['position', 'Vị trí'], ['site', 'Site'], ['region', 'Miền'], ['location', 'Tỉnh / thành'], ['source', 'Nguồn'],
  ['r1_status', 'R1_STT'], ['r2_status', 'R2_STT'], ['ob_status', 'OB Status'], ['emp_status', 'Emp_STT'], ['tenor', 'Tenor'], ['ob_month', 'Tháng OB'],
  ['wd_process', 'Quy trình (WD)'], ['wd_step', 'Bước (WD)'], ['pending_at', 'Pending ai'],
];
const DATE_RANGES = [
  ['date_from_display', 'date_to_display', 'Ngày V1 / OB'], ['r1_from_display', 'r1_to_display', 'Ngày R1'],
  ['r2_from_display', 'r2_to_display', 'Ngày R2'], ['ob_from_display', 'ob_to_display', 'Ngày OB'],
] as const;
export const LOSS_LABEL: Record<string, string> = { ...REASON_GROUP_LABEL, other: 'Khác / chưa ghi lý do' };
export function activeFilters(all: Partial<FilterValues>): ActiveFilter[] {
  const f = compactFilters(all as Record<string, unknown>);
  const out: ActiveFilter[] = [];
  const add = (key: keyof FilterValues, label: string, value: string, raw: boolean, clear: Partial<FilterValues> = { [key]: EMPTY_FILTERS[key] }) => out.push({ key, label, value, raw, clear });
  for (const [k, label] of CHIP_LABEL) if (f[k]) add(k, label, splitValues(String(f[k])).join(', '), true);
  for (const [a, b, label] of DATE_RANGES) {
    const from = f[a] ?? '', to = f[b] ?? '';
    if (from || to) add(a, label, from && to ? `${from} → ${to}` : from ? `≥ ${from}` : `≤ ${to}`, true, { [a]: '', [b]: '' });
  }
  if (f.loss) add('loss', 'Lý do mất ứng viên', splitValues(f.loss).map((x) => LOSS_LABEL[x] ?? x).join(', '), false);
  if (f.stuck) add('stuck', 'Kẹt bước', f.stuck === 'stuck' ? 'Chỉ hồ sơ kẹt' : 'Hồ sơ treo (chờ quá lâu)', false);
  for (const [k, c] of Object.entries(parseExtra(f.extra))) {
    const t = extraText(k, c);
    out.push({ key: `extra:${k}`, ...t, clear: { extra: setExtra(f.extra ?? '', k, undefined) } });
  }
  if (f.dup) add('dup', 'Trùng SĐT', '', false);
  if (f.rehire) add('rehire', 'Có cờ không tuyển lại', '', false);
  return out;
}

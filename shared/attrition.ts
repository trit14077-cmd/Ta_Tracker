// Tab Attrition: đọc file danh sách nghỉ việc (tab "Attrition" trên Sheet), lọc ca mới / ca thiếu thông tin,
// và tính %TOR như màn Attrition của Dashboard Apps Script (TOR.gs). Hàm thuần, không gọi máy chủ.
import { churnMonths, type FfmChurnRow } from './ffmChurn.ts';
import { renameSite } from './siteNames.ts';

/* ---------- Danh sách nghỉ việc ---------- */

export const ATTRITION_FIELDS = [
  { key: 'emp_code', label: 'Mã NV' }, { key: 'full_name', label: 'Họ và tên' }, { key: 'job_title', label: 'Chức danh' },
  { key: 'site', label: 'Nhóm' }, { key: 'join_date', label: 'Ngày vào công ty', date: true }, { key: 'leave_date', label: 'Ngày nghỉ việc', date: true },
  { key: 'leave_type', label: 'Phân loại nghỉ việc' }, { key: 'leave_reason', label: 'Lý do nghỉ việc' },
  { key: 'division', label: 'Phòng/Vùng/Miền' }, { key: 'unit', label: 'Các đơn vị thành viên' }, { key: 'department', label: 'Phòng/Bộ phận/Nhóm' }, { key: 'team', label: 'Đội' },
  { key: 'gender', label: 'Giới tính' }, { key: 'birth_date', label: 'Ngày sinh', date: true }, { key: 'job_group', label: 'Nhóm chức danh' }, { key: 'job_level', label: 'Cấp bậc' },
] as const satisfies readonly { key: string; label: string; date?: boolean }[];
export type AttritionField = (typeof ATTRITION_FIELDS)[number]['key'];
/** Ô trống là chuỗi rỗng; ngày ghi yyyy-mm-dd. */
export type AttritionCase = Record<AttritionField, string>;
export type SavedCase = AttritionCase & { id: number };

const REQUIRED: AttritionField[] = ['emp_code', 'site', 'job_title', 'leave_date', 'leave_type', 'leave_reason'];
const DATES = new Set<string>(ATTRITION_FIELDS.filter((f) => 'date' in f).map((f) => f.key));
export const labelOf = (key: AttritionField): string => ATTRITION_FIELDS.find((f) => f.key === key)!.label;

const clean = (v: unknown): string => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const same = (a: string, b: string) => clean(a).toLowerCase() === clean(b).toLowerCase();
const pad = (n: number) => String(n).padStart(2, '0');

function isoDate(y: number, m: number, d: number): string {
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : '';
}

/** Ngày trong file: số thứ tự của Excel, dd/mm/yyyy hoặc yyyy-mm-dd. Không đọc được thì trả rỗng. */
export function parseDay(v: unknown): string {
  const s = clean(v);
  if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    const t = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000);
    return isoDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  const vn = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  if (vn) return isoDate(Number(vn[3]), Number(vn[2]), Number(vn[1]));
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  return iso ? isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3])) : '';
}

export interface SkippedRow { row: number; why: string }
export interface AttritionFile { cases: AttritionCase[]; skipped: SkippedRow[]; missing: string[] }

/** Dò dòng tiêu đề theo tên cột rồi đọc từng dòng. Cột app tự tính (Week, Month, Thâm niên...) và ghi chú không tên bị bỏ qua. */
export function parseAttrition(rows: readonly (readonly unknown[])[]): AttritionFile {
  const names = new Map(ATTRITION_FIELDS.map((f) => [f.label.toLowerCase(), f.key]));
  const head = rows.slice(0, 15).findIndex((r) => r.some((c) => same(clean(c), 'Mã NV')) && r.some((c) => same(clean(c), 'Ngày nghỉ việc')));
  if (head < 0) return { cases: [], skipped: [], missing: ['Mã NV', 'Ngày nghỉ việc'] };
  const cols = new Map<AttritionField, number>();
  Array.from(rows[head], clean).forEach((c, i) => {
    const key = names.get(c.toLowerCase());
    if (key && !cols.has(key)) cols.set(key, i);
  });
  const missing = REQUIRED.filter((k) => !cols.has(k)).map(labelOf);
  const cases: AttritionCase[] = [], skipped: SkippedRow[] = [];
  if (missing.length) return { cases, skipped, missing };
  rows.slice(head + 1).forEach((r, i) => {
    const row = head + i + 2;
    const one = Object.fromEntries(ATTRITION_FIELDS.map((f) => {
      const at = cols.get(f.key), raw = at === undefined ? '' : clean(r[at]);
      if (raw.startsWith('#')) return [f.key, '']; // lỗi công thức như #NUM!
      if (DATES.has(f.key)) return [f.key, parseDay(raw)];
      return [f.key, f.key === 'site' ? renameSite(raw) : raw];
    })) as AttritionCase;
    one.emp_code = one.emp_code.replace(/\.0+$/, '');
    if (!one.emp_code && !one.full_name && !one.leave_date) return;
    if (!one.emp_code) skipped.push({ row, why: 'Thiếu Mã NV' });
    else if (!one.leave_date) skipped.push({ row, why: 'Thiếu hoặc sai Ngày nghỉ việc' });
    else cases.push(one);
  });
  return { cases, skipped, missing };
}

export interface CaseConflict { id: number; emp_code: string; full_name: string; field: AttritionField; old: string; now: string }
export interface MergePlan {
  inserts: AttritionCase[];
  fills: { id: number; set: Partial<AttritionCase> }[];
  conflicts: CaseConflict[];
  /** Số dòng đã có đủ trên web, không cần làm gì. */
  unchanged: number;
}

const codeKey = (s: string) => clean(s).toLowerCase().replace(/^0+(?=\d)/, '');

/**
 * So file mới với số đang có. Ca chưa có thì thêm; ca đã có thì chỉ điền ô còn trống; ô đã có mà file ghi khác thì giữ số cũ và báo ra.
 * Cùng một ca: trùng Mã NV và trùng ngày nghỉ, hoặc trùng ngày vào (hoặc một bên chưa có ngày vào). Vào làm lại thì ngày vào khác nên là ca khác.
 */
export function planMerge(saved: readonly SavedCase[], incoming: readonly AttritionCase[]): MergePlan {
  type Work = { id: number | null; data: AttritionCase; set: Partial<AttritionCase> };
  const byCode = new Map<string, Work[]>();
  const all: Work[] = [];
  const add = (id: number | null, c: AttritionCase) => {
    const w: Work = { id, data: { ...c }, set: {} }, k = codeKey(c.emp_code);
    all.push(w);
    byCode.set(k, [...(byCode.get(k) ?? []), w]);
  };
  saved.forEach((c) => add(c.id, c));
  const conflicts: CaseConflict[] = [];
  let unchanged = 0;
  for (const c of incoming) {
    const list = byCode.get(codeKey(c.emp_code)) ?? [];
    const hit = list.find((w) => w.data.leave_date === c.leave_date)
      ?? list.find((w) => w.data.join_date && w.data.join_date === c.join_date)
      ?? list.find((w) => !w.data.join_date || !c.join_date);
    if (!hit) { add(null, c); continue; }
    let touched = false;
    for (const { key } of ATTRITION_FIELDS) {
      if (key === 'emp_code' || !c[key]) continue;
      if (!hit.data[key]) { hit.data[key] = c[key]; hit.set[key] = c[key]; touched = true; }
      else if (!same(hit.data[key], c[key]) && hit.id !== null) {
        touched = true;
        conflicts.push({ id: hit.id, emp_code: hit.data.emp_code, full_name: hit.data.full_name, field: key, old: hit.data[key], now: c[key] });
      }
    }
    if (!touched) unchanged += 1;
  }
  return {
    inserts: all.filter((w) => w.id === null).map((w) => w.data),
    fills: all.flatMap((w) => (w.id !== null && Object.keys(w.set).length ? [{ id: w.id, set: w.set }] : [])),
    conflicts, unchanged,
  };
}

/** Các ô còn trống của một ca, để lọc "còn thiếu thông tin". */
export const blanksOf = (c: AttritionCase): AttritionField[] => ATTRITION_FIELDS.filter((f) => !c[f.key]).map((f) => f.key);

/** Thâm niên lúc nghỉ, chia nhóm như cột "Thâm niên" trên Sheet. */
export function tenureOf(c: Pick<AttritionCase, 'join_date' | 'leave_date'>): string {
  if (!c.join_date || !c.leave_date) return '';
  const days = (Date.parse(c.leave_date) - Date.parse(c.join_date)) / 86400000;
  if (days < 0) return '';
  const m = days / 30;
  return m < 1 ? '<1M' : m < 3 ? '1-3M' : m < 6 ? '3-6M' : days <= 365 ? '6M-1Y' : '>1Y';
}

/* ---------- %TOR ---------- */

/** Một dòng đếm từ máy chủ (attrition_month_counts): không có tên người. */
export interface LeaverCount { month: number; site: string; leavers: number; voluntary: number; interns: number; no_title: number }
/** Số của một tháng: đầu kỳ, cuối kỳ, OB, nghỉ, nghỉ tự nguyện. */
export type TorMonth = [begin: number, end: number, ob: number, leavers: number, voluntary: number];
export interface TorSite { dept: string; region: string; name: string; m: TorMonth[] }
export interface TorData {
  months: number[];
  /** Vị trí của tháng đang chạy trong months, -1 nếu không có. */
  cur: number;
  sites: TorSite[];
  /** false: chưa có Data raw của năm này, số người nghỉ lấy từ Rpv2(1) và chưa tách được tự nguyện. */
  hasRaw: boolean;
  unmapped: { site: string; n: number }[];
  noTitle: { site: string; month: number; n: number }[];
  /** Tháng có tổng người nghỉ khác với cột Churn của Rpv2(1). */
  offMonths: { month: number; raw: number; sheet: number }[];
}

const siteKey = (s: string) => renameSite(clean(s)).toLowerCase();

export function torData(rows: readonly FfmChurnRow[], counts: readonly LeaverCount[] | null, year: number, today = new Date()): TorData {
  const running = today.getFullYear() === year ? today.getMonth() + 1 : 0;
  const months = churnMonths([...rows]).filter((m) => year < today.getFullYear() || (running > 0 && m <= running));
  const hasRaw = !!counts?.length;
  const sites = new Map<string, TorSite>();
  for (const r of [...rows].sort((a, b) => a.ord - b.ord)) {
    const at = months.indexOf(r.month);
    if (at < 0) continue;
    const key = `${r.dept}|${r.region}|${siteKey(r.dc)}`;
    const s = sites.get(key) ?? { dept: r.dept, region: r.region, name: renameSite(r.dc), m: months.map((): TorMonth => [0, 0, 0, 0, 0]) };
    sites.set(key, s);
    s.m[at] = [Number(r.actual_begin), Number(r.actual_end), Number(r.ob), hasRaw ? 0 : Number(r.churn), 0];
  }
  const list = [...sites.values()];
  const unmapped = new Map<string, number>();
  const noTitle: TorData['noTitle'] = [];
  for (const c of counts ?? []) {
    if (c.no_title) noTitle.push({ site: c.site, month: c.month, n: c.no_title });
    const at = months.indexOf(c.month);
    if (at < 0 || !c.leavers) continue;
    const s = list.find((x) => siteKey(x.name) === siteKey(c.site));
    if (!s) { unmapped.set(c.site, (unmapped.get(c.site) ?? 0) + c.leavers); continue; }
    s.m[at][3] += c.leavers;
    s.m[at][4] += c.voluntary;
  }
  const offMonths = !hasRaw ? [] : months.flatMap((month, i) => {
    const raw = list.reduce((t, s) => t + s.m[i][3], 0);
    const sheet = rows.filter((r) => r.month === month).reduce((t, r) => t + Number(r.churn), 0);
    return raw === sheet ? [] : [{ month, raw, sheet }];
  });
  return { months, cur: running ? months.indexOf(running) : -1, sites: list, hasRaw, unmapped: [...unmapped].map(([site, n]) => ({ site, n })), noTitle, offMonths };
}

export interface LeaverSite { name: string; m: [leavers: number, voluntary: number][] }

/** Người nghỉ theo tháng và kho, chỉ từ Data raw: dùng khi năm đó chưa có headcount để tính %TOR. */
export function leaverTable(counts: readonly LeaverCount[]): { months: number[]; sites: LeaverSite[]; noTitle: number } {
  const months = [...new Set(counts.filter((c) => c.leavers > 0).map((c) => c.month))].sort((a, b) => a - b);
  const sites = new Map<string, LeaverSite>();
  for (const c of counts) {
    if (!c.leavers) continue;
    const s = sites.get(siteKey(c.site)) ?? { name: renameSite(clean(c.site)), m: months.map((): [number, number] => [0, 0]) };
    sites.set(siteKey(c.site), s);
    const v = s.m[months.indexOf(c.month)];
    v[0] += c.leavers;
    v[1] += c.voluntary;
  }
  const all = (s: LeaverSite) => s.m.reduce((t, v) => t + v[0], 0);
  return { months, sites: [...sites.values()].sort((a, b) => all(b) - all(a) || a.name.localeCompare(b.name, 'vi')), noTitle: counts.reduce((t, c) => t + c.no_title, 0) };
}

export function sumSites(sites: readonly TorSite[], months: number): TorMonth[] {
  return Array.from({ length: months }, (_, i) => sites.reduce<TorMonth>((t, s) => t.map((v, k) => v + s.m[i][k]) as TorMonth, [0, 0, 0, 0, 0]));
}

export type TorMode = 'avg' | 'cum';
export interface TorPeriod { begin: number; end: number; ob: number; leavers: number; voluntary: number; involuntary: number; tor: number | null; torVol: number | null; torInv: number | null }

/** Một kỳ là danh sách vị trí tháng. avg: trung bình cộng %TOR các tháng; cum: cộng dồn người nghỉ chia trung bình nhân sự đầu và cuối kỳ. */
export function torPeriod(m: readonly TorMonth[], idx: readonly number[], mode: TorMode): TorPeriod {
  const at = idx.map((i) => m[i]);
  const total = (k: number) => at.reduce((t, v) => t + v[k], 0);
  const begin = at[0]?.[0] ?? 0, end = at[at.length - 1]?.[1] ?? 0;
  const leavers = total(3), voluntary = total(4);
  const rate = (n: (v: TorMonth) => number, sum: number): number | null => {
    if (mode === 'cum' || at.length === 1) return begin + end ? sum / ((begin + end) / 2) : null;
    const each = at.filter((v) => v[0] + v[1] > 0).map((v) => n(v) / ((v[0] + v[1]) / 2));
    return each.length ? each.reduce((a, b) => a + b, 0) / each.length : null;
  };
  return {
    begin, end, ob: total(2), leavers, voluntary, involuntary: leavers - voluntary,
    tor: rate((v) => v[3], leavers), torVol: rate((v) => v[4], voluntary), torInv: rate((v) => v[3] - v[4], leavers - voluntary),
  };
}

/** Q1..Q4 và YTD theo các tháng có số. */
export function torQuarters(months: readonly number[]): { key: string; idx: number[] }[] {
  const q = [1, 2, 3, 4].map((n) => ({ key: `Q${n}`, idx: months.flatMap((m, i) => (Math.ceil(m / 3) === n ? [i] : [])) })).filter((p) => p.idx.length);
  return [...q, { key: 'YTD', idx: months.map((_, i) => i) }];
}

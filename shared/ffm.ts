// Tab FFM (migration 0060): dữ liệu lấy từ 3 tab của sheet "Recruitment The Supra": FFM (chi tiết theo vị trí, theo tuần),
// FFM_summary (tổng theo Dept/Region, tính lại từ chi tiết) và rpv2 (so theo tháng). Hàm thuần, không phụ thuộc React/Supabase.
import { renameSite } from './siteNames.ts';

/** 13 cột mỗi tuần trên sheet FFM, theo đúng thứ tự cột. */
export const FFM_WEEK_FIELDS = [
  'request', 'actual_begin', 'actual_end', 'ffm_ap', 'ffm_rq', 'gap', 'attrition',
  'status', 'needs', 'ob', 'incoming', 'gap_needs', 'remark',
] as const;
export type FfmWeekField = (typeof FFM_WEEK_FIELDS)[number];

/** Giá trị một tuần của một vị trí. Số đã parse; ô "-" hoặc trống là null. */
/** transfer_*: số thuyên chuyển app tính thêm khi hiển thị (ffmTransfer.ts), không lưu trong vị trí. */
export type FfmWeekValues = Partial<Record<FfmWeekField | 'transfer_in' | 'transfer_out' | 'transfer_adj_begin', number | string | null>>;

export interface FfmPosition {
  /** id trong bảng ffm_positions (có khi đọc từ server; dùng để sửa). */
  id?: number;
  /** Khối: cột "Dept" của sheet 2026, cột "Unit" của sheet 2027 (Ambient FMCG, Coolchain, HR...). */
  dept: string;
  region: string;
  /** Tỉnh / thành (cột Location, có từ sheet 2027). */
  location?: string;
  /** Phòng ban trong khối (cột "Dept" của sheet 2027, ví dụ FMCG-Ops). */
  sub_dept?: string;
  /** Phân biệt các dòng trùng khối, vùng, kho, vị trí (sheet 2027 tách dòng theo Rank): 0, 1, 2... */
  line?: number;
  site: string;
  position: string;
  pic: string;
  rank: string;
  ap: number;
  /** key = số tuần (chuỗi), ví dụ "15" */
  weeks: Record<string, FfmWeekValues>;
}

export interface FfmMonthly {
  month: number; // 1..12
  dept: string;
  region: string;
  ap: number | null;
  request: number | null;
  actual: number | null;
  ffm_rq: number | null;
}

/** RPV2 theo từng DC (kho): cùng số liệu như FfmMonthly nhưng thêm tên DC. */
export interface FfmMonthlyDc extends FfmMonthly {
  dc: string;
}

export interface FfmTotals {
  ap: number;
  request: number;
  actual: number; // tổng actual_end
  ob: number;
  attrition: number;
  gap: number; // request - actual
  ffmAp: number | null; // actual / ap
  ffmRq: number | null; // actual / request
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/** Đọc một ô: "-", trống → null; "89%" → 0.89; số → số; còn lại → chuỗi đã cắt khoảng trắng. */
export function parseFfmCell(raw: string | undefined): number | string | null {
  const s = (raw ?? '').trim();
  if (s === '' || s === '-') return null;
  if (/^-?\d+(\.\d+)?%$/.test(s)) return Number(s.slice(0, -1)) / 100;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function numOrNull(v: number | string | null | undefined): number | null {
  return typeof v === 'number' ? v : null;
}

/** Tên cột theo tuần trên sheet (bỏ phần "W1"). */
const WEEK_HEADERS: Record<FfmWeekField, string> = {
  request: 'Request', actual_begin: 'Actual Begin', actual_end: 'Actual End', ffm_ap: 'FFM/AP', ffm_rq: 'FFM/RQ', gap: 'GAP', attrition: 'Attrition',
  status: 'Status', needs: 'Needs', ob: 'OB', incoming: 'Incoming', gap_needs: 'GAP/Needs', remark: 'Remark',
};

/**
 * Đọc bảng tab FFM (đã thành mảng dòng × ô, dòng 0 = nhãn "Week N", dòng 2 = tiêu đề cột).
 * Các block tuần bắt đầu tại cột có tiêu đề "Request Wxx"; số tuần lấy từ dòng 0 (để tuần trùng nhãn như 53 không bị nhầm).
 */
export function parseFfmTable(rows: string[][]): FfmPosition[] {
  const labels = rows[0] ?? [];
  const headers = rows[2] ?? [];
  const blocks: { start: number; week: string }[] = [];
  for (let c = 7; c < headers.length; c++) {
    if (!/^Request\s+W\d+$/.test((headers[c] ?? '').trim())) continue;
    const fromLabel = /Week\s+(\d+)/.exec(labels[c] ?? '');
    const fromHeader = /W(\d+)$/.exec((headers[c] ?? '').trim());
    const week = fromLabel?.[1] ?? fromHeader?.[1];
    if (week) blocks.push({ start: c, week: String(Number(week)) });
  }
  // Sheet 2027 thêm Location, Unit và đổi thứ tự cột: dò theo tên. Sheet cũ không có cột Unit, "Dept" chính là khối.
  const at = (name: RegExp) => headers.findIndex((h) => name.test((h ?? '').trim()));
  const isNew = at(/^Unit$/i) >= 0;
  const col = isNew
    ? { dept: at(/^Unit$/i), region: at(/^Region$/i), site: at(/^Site$/i), position: at(/^Position$/i), pic: at(/^PIC$/i), rank: at(/^Rank$/i), ap: at(/^AP\d*$/i) }
    : { dept: 0, region: 1, site: 2, position: 3, pic: 4, rank: 5, ap: 6 };
  const fieldCols = blocks.map((b, i) => {
    if (!isNew) return FFM_WEEK_FIELDS.map((_, k) => b.start + k);
    const end = blocks[i + 1]?.start ?? headers.length;
    return FFM_WEEK_FIELDS.map((f) => {
      for (let c = b.start; c < end; c++) if (WEEK_HEADERS[f] === (headers[c] ?? '').trim().replace(/\s+W\d+$/, '')) return c;
      return -1;
    });
  });
  const seen = new Map<string, number>();
  const out: FfmPosition[] = [];
  for (const row of rows.slice(3)) {
    const cell = (c: number) => (row[c] ?? '').trim();
    const position = cell(col.position);
    if (position === '') continue;
    const weeks: Record<string, FfmWeekValues> = {};
    blocks.forEach((b, i) => {
      const vals: FfmWeekValues = {};
      FFM_WEEK_FIELDS.forEach((f, k) => { vals[f] = parseFfmCell(row[fieldCols[i][k]]); });
      weeks[b.week] = vals;
    });
    const dept = renameSite(cell(col.dept)), region = cell(col.region), site = renameSite(cell(col.site));
    const key = [dept, region, site, position].join('|');
    const line = seen.get(key) ?? 0;
    seen.set(key, line + 1);
    out.push({
      dept, region, site, position,
      ...(isNew ? { location: cell(at(/^Location$/i)), sub_dept: cell(at(/^Dept$/i)), line } : {}),
      pic: cell(col.pic),
      rank: cell(col.rank),
      ap: Number(parseFfmCell(row[col.ap]) ?? 0) || 0,
      weeks,
    });
  }
  return out;
}

/**
 * Đọc tab rpv2 (so theo tháng). Dòng 1 có nhãn "End Jan'26", "End Feb'26", ...; mỗi tháng là 4 cột: Request, Actual, FFM/RQ
 * (cột AP chỉ đọc một lần, ở cột đầu).
 */
export function parseRpv2Table(rows: string[][]): FfmMonthly[] {
  const labels = rows[1] ?? [];
  const months: { start: number; month: number }[] = [];
  labels.forEach((label, c) => {
    const m = /End\s+([A-Za-z]{3})/.exec(label ?? '');
    if (m && MONTHS[m[1].toLowerCase()]) months.push({ start: c, month: MONTHS[m[1].toLowerCase()] });
  });
  const out: FfmMonthly[] = [];
  for (const row of rows.slice(3)) {
    const dept = (row[1] ?? '').trim();
    // Từ dòng tiêu đề khối theo DC trở xuống là phần của parseRpv2DcTable.
    if (RPV2_BLOCK_DEPT[dept.toUpperCase()] && row.some((c) => /^End\s/.test((c ?? '').trim()))) break;
    const region = (row[2] ?? '').trim().replace(/^Total\s+/, '');
    if (dept === '' || /^Total\s/.test(dept) || region === '') continue;
    const ap = numOrNull(parseFfmCell(row[3])) ?? 0;
    for (const m of months) {
      // Nhãn "End Jan'26" nằm ở cột Request; Actual và FFM/RQ là hai cột kế tiếp.
      out.push({
        month: m.month,
        dept: renameSite(dept),
        region,
        ap,
        request: numOrNull(parseFfmCell(row[m.start])),
        actual: numOrNull(parseFfmCell(row[m.start + 1])),
        ffm_rq: numOrNull(parseFfmCell(row[m.start + 2])),
      });
    }
  }
  return out;
}

// Tên khối trong tab rpv2 (dòng tiêu đề khối, ví dụ "AMBIENT FMCG") → tên Dept dùng trong app.
const RPV2_BLOCK_DEPT: Record<string, string> = {
  'AMBIENT FMCG': 'Ambient FMCG', 'AMBIENT RETAIL': 'Ambient Retail', COOLCHAIN: 'Coolchain', 'COOL CHAIN': 'Coolchain', COLDCHAIN: 'Coolchain', 'COLD CHAIN': 'Coolchain', 'HEAD OFFICE': 'Head Office',
};

/**
 * Đọc các khối theo DC ở nửa dưới tab rpv2. Mỗi khối: một dòng tên khối (AMBIENT FMCG...) có nhãn "End Jan'26", một dòng tiêu đề
 * (Region, DC, AP2026...), rồi các dòng DC. Cột Region chỉ ghi ở dòng đầu của mỗi vùng; dòng "Total ..." bị bỏ qua.
 * Các tháng và vị trí cột lấy từ khối trên cùng, giống parseRpv2Table.
 */
export function parseRpv2DcTable(rows: string[][]): FfmMonthlyDc[] {
  const labels = rows[1] ?? [];
  const months: { start: number; month: number }[] = [];
  labels.forEach((label, c) => {
    const m = /End\s+([A-Za-z]{3})/.exec(label ?? '');
    if (m && MONTHS[m[1].toLowerCase()]) months.push({ start: c, month: MONTHS[m[1].toLowerCase()] });
  });
  const out: FfmMonthlyDc[] = [];
  let dept = '';
  let region = '';
  let skipHeader = false;
  for (const row of rows.slice(3)) {
    const first = (row[1] ?? '').trim();
    const hasEnd = row.some((c) => /^End\s/.test((c ?? '').trim()));
    if (hasEnd && RPV2_BLOCK_DEPT[first.toUpperCase()]) { dept = RPV2_BLOCK_DEPT[first.toUpperCase()]; region = ''; skipHeader = true; continue; }
    if (!dept) continue;
    if (skipHeader) { skipHeader = false; continue; }
    if (first !== '' && !/^Total\s/.test(first)) region = first;
    const dc = renameSite((row[2] ?? '').trim());
    if (dc === '' || /^Total\s/.test(first) || region === '') continue;
    const ap = numOrNull(parseFfmCell(row[3])) ?? 0;
    for (const m of months) {
      out.push({
        month: m.month, dept, region, dc, ap,
        request: numOrNull(parseFfmCell(row[m.start])),
        actual: numOrNull(parseFfmCell(row[m.start + 1])),
        ffm_rq: numOrNull(parseFfmCell(row[m.start + 2])),
      });
    }
  }
  return out;
}

/** Tổng cộng của một tập vị trí ở một tuần (dùng cho FFM_summary và các thẻ KPI). */
export function totalsForWeek(positions: FfmPosition[], week: string): FfmTotals {
  let ap = 0, request = 0, actual = 0, ob = 0, attrition = 0;
  for (const p of positions) {
    const v = p.weeks[week];
    if (!v) continue;
    ap += p.ap;
    request += numOrNull(v.request) ?? 0;
    actual += numOrNull(v.actual_end) ?? 0;
    ob += numOrNull(v.ob) ?? 0;
    attrition += numOrNull(v.attrition) ?? 0;
  }
  return {
    ap, request, actual, ob, attrition,
    gap: request - actual,
    ffmAp: ap > 0 && week !== PREV_YEAR_WEEK ? actual / ap : null,
    ffmRq: request > 0 ? actual / request : null,
  };
}

/** Các tuần có ít nhất một ô Actual End khác 0, sắp tăng dần. */
export function weeksWithActuals(positions: FfmPosition[]): string[] {
  const set = new Set<string>();
  for (const p of positions) {
    for (const [w, v] of Object.entries(p.weeks)) {
      if ((numOrNull(v.actual_end) ?? 0) !== 0) set.add(w);
    }
  }
  return [...set].sort((a, b) => Number(a) - Number(b));
}

/** Số tuần ISO của một ngày (tuần 1 là tuần có thứ Năm đầu tiên của năm). Tuần trên sheet FFM khớp với tuần ISO. */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; // Chủ nhật = 7
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/**
 * Tuần mặc định khi mở tab: tuần thực tế mới nhất không vượt quá tuần ISO hiện tại.
 * Sheet có sẵn các tuần sau (W50–W53 là bản sao của W49 với OB = 0), nên không lấy tuần lớn nhất.
 */
export function defaultWeek(positions: FfmPosition[], today: Date = new Date(), year?: number): string | null {
  return pastWeeks(positions, today, year).pop() ?? null;
}

/**
 * Các tuần có số tính tới hôm nay, tăng dần. Bảng 2027 xem khi còn trong tuần 53/2026 thì chỉ có tuần 53, không lấy các tuần chưa tới.
 * year: năm của bộ số; bỏ trống thì nhận ra bảng 2027 nhờ có tuần 53 ở đầu.
 */
export function pastWeeks(positions: FfmPosition[], today: Date = new Date(), year?: number): string[] {
  const weeks = weeksWithActuals(positions);
  const of = year ?? (weeks.includes(PREV_YEAR_WEEK) ? MOVED_WEEK.toYear : null);
  if (of !== null && of > isoYear(today)) return weeks.filter((w) => w === PREV_YEAR_WEEK);
  const cur = isoWeek(today);
  return weeks.filter((w) => Number(w) <= cur);
}

const isoYear = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 4 - (d.getDay() || 7)).getFullYear();

/** Tuần mặc định khi xem số của một năm cụ thể: năm chưa tới thì tuần đầu, năm đã qua thì tuần cuối có số. */
export function defaultWeekOfYear(positions: FfmPosition[], year: number, today: Date = new Date()): string | null {
  const now = isoYear(today);
  if (year === now) return defaultWeek(positions, today);
  const w = weeksWithActuals(positions);
  return (year > now ? w[0] : w[w.length - 1]) ?? null;
}

/**
 * Tuần 53/2026 (28/12–03/01) chuyển sang bảng 2027, đứng trước tuần 1. Trên bảng 2027 lưu với khóa "0" để đứng đầu;
 * số của tuần này tách riêng, không nối công thức sang tuần 1. Bảng 2026 không hiện tuần 53 nữa (số cũ vẫn lưu, phần chia target còn dùng).
 */
export const PREV_YEAR_WEEK = '0';
export const MOVED_WEEK = { year: 2026, week: 53, toYear: 2027 } as const;
export const isMovedWeek = (year: number, week: number): boolean => year === MOVED_WEEK.year && week === MOVED_WEEK.week;

/** Số tuần để hiện trên màn hình: khóa "0" của bảng 2027 là tuần 53. */
export const weekLabel = (week: string | null): string => (week === PREV_YEAR_WEEK ? String(MOVED_WEEK.week) : week ?? '');

/** Bỏ tuần 53 khỏi số của bảng 2026. */
export function withoutMovedWeek(positions: FfmPosition[]): FfmPosition[] {
  return positions.map((p) => {
    if (!(MOVED_WEEK.week in p.weeks)) return p;
    const weeks = { ...p.weeks };
    delete weeks[String(MOVED_WEEK.week)];
    return { ...p, weeks };
  });
}

/** Chênh lệch tuần này so với tuần trước (cho mũi tên ▲▼ trên thẻ KPI). */
export function weekDelta(cur: number | null, prev: number | null): number | null {
  if (cur === null || prev === null) return null;
  return cur - prev;
}

/** Màu theo tỷ lệ FFM: dưới 90% đỏ, 90–95% vàng, từ 95% xanh; null thì trung tính. */
export function ffmTone(v: number | null): 'bad' | 'warn' | 'good' | 'none' {
  if (v === null) return 'none';
  if (v < 0.9) return 'bad';
  if (v < 0.95) return 'warn';
  return 'good';
}

/** Tách văn bản dán từ Google Sheets (TSV) thành mảng dòng × ô. Bỏ dòng cuối trống. */
export function parseFfmTsv(text: string): string[][] {
  const lines = text.replace(/\r/g, '').split('\n');
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  return lines.map((l) => l.split('\t'));
}

/** Tổng theo nhóm dept × region ở một tuần. key = `${dept}|${region}`. */
export function totalsByDeptRegion(positions: FfmPosition[], week: string): Map<string, FfmTotals & { dept: string; region: string }> {
  const groups = new Map<string, FfmPosition[]>();
  for (const p of positions) {
    const k = `${p.dept}|${p.region}`;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const out = new Map<string, FfmTotals & { dept: string; region: string }>();
  for (const [k, list] of groups) {
    const [dept, region] = k.split('|');
    out.set(k, { ...totalsForWeek(list, week), dept, region });
  }
  return out;
}

/** Tổng theo dept (gộp mọi region) ở một tuần. */
export function totalsByDept(positions: FfmPosition[], week: string): Map<string, FfmTotals> {
  const groups = new Map<string, FfmPosition[]>();
  for (const p of positions) groups.set(p.dept, [...(groups.get(p.dept) ?? []), p]);
  const out = new Map<string, FfmTotals>();
  for (const [dept, list] of groups) out.set(dept, totalsForWeek(list, week));
  return out;
}

/** Các ô lọc theo cột cấp vị trí. */
export const FFM_FILTER_KEYS = ['region', 'location', 'dept', 'sub_dept', 'site', 'position', 'pic', 'rank'] as const;
export type FfmFilterKey = (typeof FFM_FILTER_KEYS)[number] | 'status';
/** Mỗi ô lọc chọn được nhiều giá trị; không có hoặc rỗng = tất cả. */
export type FfmFilter = Partial<Record<FfmFilterKey, string[]>>;

/** Lựa chọn "ô trống" (chưa có PIC, chưa có Status). */
export const FFM_BLANK = '(Trống)';

/** Giá trị của một vị trí ở một ô lọc; Status lấy ở tuần `week`. */
export function filterValue(p: FfmPosition, key: FfmFilterKey, week: string | null): string {
  const v = key === 'status' ? (week ? p.weeks[week]?.status : null) : p[key];
  return String(v ?? '').trim() || FFM_BLANK;
}

/** week: tuần dùng để lọc Status. */
export function filterPositions(positions: FfmPosition[], f: FfmFilter, week: string | null = null): FfmPosition[] {
  const on = (Object.entries(f) as [FfmFilterKey, string[] | undefined][]).filter((x): x is [FfmFilterKey, string[]] => Boolean(x[1]?.length));
  return on.length ? positions.filter((p) => on.every(([k, v]) => v.includes(filterValue(p, k, week)))) : positions;
}

/** Lựa chọn của một ô lọc: chỉ các giá trị còn dòng sau khi áp những ô lọc khác, ô trống xếp cuối. */
export function filterOptions(positions: FfmPosition[], f: FfmFilter, key: FfmFilterKey, week: string | null = null): string[] {
  const left = filterPositions(positions, { ...f, [key]: undefined }, week);
  return [...new Set(left.map((p) => filterValue(p, key, week)))]
    .sort((a, b) => Number(a === FFM_BLANK) - Number(b === FFM_BLANK) || a.localeCompare(b, 'vi', { numeric: true }));
}

/** Danh sách giá trị khác nhau để đổ vào ô chọn lọc, đã sắp xếp. */
export function distinctValues(positions: FfmPosition[], key: 'dept' | 'region' | 'pic'): string[] {
  return [...new Set(positions.map((p) => p[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
}

// ---- FFM_summary: Coolchain và Head Office (migration 0077) ----
// Hai khối này không có trong tab FFM, số được gõ tay theo tuần ở tab FFM_summary.

/** Số một tuần của một DC thuộc Coolchain / Head Office. */
export interface FfmWeeklyDc {
  week: number;
  dept: string;
  region: string;
  dc: string;
  /** Thứ tự dòng trên Sheet. */
  ord: number;
  ap: number;
  request: number | null;
  actual: number | null;
  ob: number | null;
  churn: number | null;
}

const SUMMARY_EXTRA_DEPT: Record<string, string> = { COOLCHAIN: 'Coolchain', 'COOL CHAIN': 'Coolchain', COLDCHAIN: 'Coolchain', 'COLD CHAIN': 'Coolchain', 'HEAD OFFICE': 'Head Office' };
const SUMMARY_REGION: Record<string, string> = { North: 'Miền Bắc', South: 'Miền Nam', Central: 'Miền Trung' };

/**
 * Đọc các khối COOLCHAIN và HEAD OFFICE. Mỗi khối: dòng tên khối có nhãn "FULFILLMENT Wnn" cho từng tuần, dòng tiêu đề
 * (Region, DC, AP2026, Request, Actual, OB, Churn...), rồi các dòng DC. Vùng chỉ ghi ở dòng đầu; dòng "Total ..." bỏ qua.
 * Cột nhãn được dò theo tên khối nên copy từ A1 hay B1 đều đọc được.
 */
export function parseFfmSummaryExtra(rows: string[][]): FfmWeeklyDc[] {
  const out: FfmWeeklyDc[] = [];
  let dept = '';
  let region = '';
  let c0 = 0;
  let apCol = -1;
  let ord = 0;
  let title: string[] = [];
  let weeks: { col: number; week: number }[] = [];
  const cell = (row: string[], c: number) => (row[c] ?? '').trim();
  for (const row of rows) {
    // Dòng tên khối: có nhãn tuần. Khối của Dept khác thì ngừng đọc cho tới khối kế tiếp.
    if (row.some((c) => /^FULFILLMENT\s+W\d+/i.test((c ?? '').trim()))) {
      const at = row.findIndex((c) => (c ?? '').trim() !== '');
      dept = SUMMARY_EXTRA_DEPT[cell(row, at).toUpperCase()] ?? '';
      c0 = at;
      title = row;
      region = '';
      weeks = [];
      continue;
    }
    if (!dept) continue;
    if (!weeks.length) {
      let prev = -1;
      row.forEach((c, col) => {
        if ((c ?? '').trim() !== 'Request') return;
        // Nhãn tuần gần nhất nằm sau cụm trước và không vượt quá cột Request.
        for (let i = col; i > prev; i--) {
          const m = /FULFILLMENT\s+W(\d+)/i.exec(title[i] ?? '');
          if (m) { weeks.push({ col, week: Number(m[1]) }); break; }
        }
        prev = col;
      });
      apCol = row.findIndex((c) => /^AP/i.test((c ?? '').trim()));
      continue;
    }
    const first = cell(row, c0);
    if (/^Total\b/i.test(first)) continue;
    if (first !== '') region = SUMMARY_REGION[first] ?? first;
    const dc = renameSite(cell(row, c0 + 1));
    if (dc === '' || region === '') continue;
    const ap = numOrNull(parseFfmCell(row[apCol])) ?? 0;
    ord += 1;
    for (const w of weeks) {
      out.push({
        week: w.week, dept, region, dc, ord, ap,
        request: numOrNull(parseFfmCell(row[w.col])),
        actual: numOrNull(parseFfmCell(row[w.col + 1])),
        ob: numOrNull(parseFfmCell(row[w.col + 2])),
        churn: numOrNull(parseFfmCell(row[w.col + 3])),
      });
    }
  }
  return out;
}

/**
 * Đổi số Coolchain / Head Office thành "vị trí" (mỗi DC một dòng) để cộng chung với tab FFM trên màn FFM Week.
 */
export function weeklyDcAsPositions(list: FfmWeeklyDc[]): FfmPosition[] {
  const byDc = new Map<string, FfmPosition>();
  for (const r of [...list].sort((a, b) => a.ord - b.ord)) {
    const key = `${r.dept}|${r.region}|${r.dc}`;
    let p = byDc.get(key);
    if (!p) {
      p = { dept: r.dept, region: r.region, site: r.dc, position: '', pic: '', rank: '', ap: r.ap, weeks: {} };
      byDc.set(key, p);
    }
    p.weeks[String(r.week)] = { request: r.request, actual_end: r.actual, ob: r.ob, attrition: r.churn };
  }
  return [...byDc.values()];
}

/** Dept của tab FFM xếp vào khối nào của FFM_summary: kho giữ nguyên, phòng ban ngồi ở Head Office gom làm một. */
export function summaryDept(p: Pick<FfmPosition, 'dept' | 'site'>): string {
  if (/^(cool|cold) ?chain$/i.test(p.dept)) return 'Coolchain';
  if (/^ambient /i.test(p.dept)) return p.dept;
  // Sheet 2027 ghi Head Office theo thành phố: HO-HCM, HO-HN.
  return /^(head office|HO-)/i.test(p.site) ? 'Head Office' : p.dept;
}

/**
 * Số cho màn FFM Week, chia khối như tab FFM_summary. Khối nào đã nhập từ FFM_summary (Coolchain, Head Office)
 * thì lấy số đó, không cộng thêm số tab FFM của cùng khối để khỏi đếm hai lần.
 */
export function summaryPositions(fromFfmTab: FfmPosition[], extra: FfmPosition[]): FfmPosition[] {
  const imported = new Set(extra.map((p) => p.dept));
  const own = fromFfmTab.map((p) => ({ ...p, dept: summaryDept(p) })).filter((p) => !imported.has(p.dept));
  return [...own, ...extra];
}

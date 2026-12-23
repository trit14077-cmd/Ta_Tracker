/**
 * Tab "Hiring Operation" (migration 0053): JD và điều kiện từng vị trí theo site.
 * Phần thuần để test: dán từ Google Sheets (A:W) → dòng, tự điền xuống các ô gộp, lọc.
 */
import { parseTsv } from './interviewFlow.ts';
import { normalizePosition, positionEn } from './positionCatalog.ts';

export const HO_COLUMNS = [
  'dept', 'region', 'site', 'address', 'map_link', 'position', 'jd_link', 'ranking', 'peer_salary', 'salary', 'lcb',
  'meal_allowance', 'attraction_allowance', 'seniority_allowance', 'work_time', 'insurance', 'overtime',
  'interview_process', 'requirements', 'title_sap', 'referral', 'signon',
] as const;
export type HoKey = (typeof HO_COLUMNS)[number];
export type HoInput = Record<HoKey, string>;
export interface HoRow extends HoInput {
  id: number;
  active: boolean;
}

export const HO_LABELS: Record<HoKey, string> = {
  dept: 'Dept', region: 'Vùng', site: 'Site', address: 'Địa chỉ', map_link: 'Link định vị', position: 'Vị trí',
  jd_link: 'Link JD', ranking: 'Ranking', peer_salary: 'Peer lương', salary: 'Mức lương', lcb: 'LCB',
  meal_allowance: 'Phụ cấp cơm', attraction_allowance: 'Phụ cấp thu hút', seniority_allowance: 'Phụ cấp thâm niên',
  work_time: 'Thời gian làm việc', insurance: 'BHXH', overtime: 'Tăng ca', interview_process: 'Quy trình phỏng vấn',
  requirements: 'Yêu cầu', title_sap: 'Title SAP/WD', referral: 'Referral', signon: 'Sign-on',
};

/** Ô dài nhiều dòng: hiện dạng khối văn bản trong chi tiết / form. */
export const HO_LONG: HoKey[] = ['interview_process', 'requirements', 'referral', 'signon'];

/** Cột N của sheet là cột trống (giữa Phụ cấp thu hút và Phụ cấp thâm niên): bỏ qua khi dán. */
const SHEET_BLANK_COL = 13;

export function emptyHoInput(): HoInput {
  return Object.fromEntries(HO_COLUMNS.map((k) => [k, ''])) as HoInput;
}

const clean = (v: string | undefined): string => (v ?? '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();

export interface HoParseResult {
  rows: HoInput[];
  skipped: { line: number; reason: string }[];
}

/**
 * Dán vùng A:W của sheet "Hiring Operation" (có thể kèm dòng tiêu đề, ô đầu = "Dept").
 * Sheet gộp ô: dòng tiếp theo để trống Dept thì lấy Dept, Vùng, Site, Địa chỉ, Link định vị của dòng trước.
 * Dòng thiếu Vị trí bị bỏ và báo lý do.
 */
export function parseHoPaste(text: string): HoParseResult {
  const rows: HoInput[] = [];
  const skipped: { line: number; reason: string }[] = [];
  let prev: HoInput | null = null;
  parseTsv(text).forEach((cells, idx) => {
    const line = idx + 1;
    if (cells.every((c) => clean(c) === '')) return;
    if (idx === 0 && clean(cells[0]).toLowerCase() === 'dept') return;
    const rec = emptyHoInput();
    HO_COLUMNS.forEach((k, i) => { rec[k] = clean(cells[i < SHEET_BLANK_COL ? i : i + 1]); });
    if (!rec.dept && prev) {
      for (const k of ['dept', 'region', 'site', 'address', 'map_link'] as const) rec[k] = prev[k];
    }
    if (!rec.position) { skipped.push({ line, reason: 'Thiếu Vị trí' }); return; }
    rows.push(rec);
    prev = rec;
  });
  return { rows, skipped };
}

const posKey = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi');

/** Viết tên vị trí đúng như trong Drop-list khi chỉ lệch hoa/thường hoặc khoảng trắng (giữ dấu). Không khớp: giữ nguyên. */
export function withDropListPosition<T extends { position: string }>(row: T, options: string[]): T {
  if (options.includes(row.position)) return row;
  const hit = options.find((o) => posKey(o) === posKey(row.position));
  return hit ? { ...row, position: hit } : row;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

export function filterHo(rows: HoRow[], f: { region: string; dept: string; site: string; q: string }): HoRow[] {
  const needle = fold(f.q.trim());
  return rows.filter((r) => {
    if (f.region && r.region !== f.region) return false;
    if (f.dept && r.dept !== f.dept) return false;
    if (f.site && r.site !== f.site) return false;
    if (!needle) return true;
    return fold(HO_COLUMNS.map((k) => r[k]).join(' ')).includes(needle);
  });
}

/** Link hợp lệ để mở (http/https); tên file như "JD Trưởng Kho.pdf" thì trả null. */
export function safeHref(v: string): string | null {
  const t = v.trim();
  if (/^https?:\/\//i.test(t)) return t;
  if (/^g\.co\//i.test(t)) return `https://${t}`;
  return null;
}

// ---- Chế độ "Tra cứu" (giao diện kiểu tìm JD): gom nhóm theo site, rút gọn lương, tách bước phỏng vấn ----

export type HoBucket = '' | 'bac' | 'trung' | 'nam' | 'ho';
export const HO_BUCKET_LABELS: { id: HoBucket; label: string }[] = [
  { id: '', label: 'Tất cả' }, { id: 'bac', label: 'Bắc' }, { id: 'trung', label: 'Trung' }, { id: 'nam', label: 'Nam' }, { id: 'ho', label: 'HO' },
];

/** Dòng không có site (phòng ban văn phòng) hoặc site "Head Office..." thuộc HO; còn lại theo Vùng. */
export function regionBucket(r: Pick<HoInput, 'site' | 'region'>): HoBucket {
  if (!r.site.trim() || /^head office/i.test(r.site.trim())) return 'ho';
  const f = fold(r.region);
  if (f.includes('bac')) return 'bac';
  if (f.includes('trung')) return 'trung';
  if (f.includes('nam')) return 'nam';
  return '';
}

export const siteLabel = (r: Pick<HoInput, 'site'>): string => r.site.trim() || 'Head Office';

export interface HoLookupFilter { bucket: HoBucket; rank: string; dept: string; site: string; q: string }

export function filterHoLookup(rows: HoRow[], f: HoLookupFilter): HoRow[] {
  const needle = fold(f.q.trim());
  return rows.filter((r) => {
    if (f.bucket && regionBucket(r) !== f.bucket) return false;
    if (f.rank && r.ranking !== f.rank) return false;
    if (f.dept && r.dept !== f.dept) return false;
    if (f.site && siteLabel(r) !== f.site) return false;
    if (!needle) return true;
    return fold(HO_COLUMNS.map((k) => r[k]).join(' ')).includes(needle);
  });
}

/** Gom theo site, giữ thứ tự xuất hiện trong sheet. */
export function groupBySite(rows: HoRow[]): { site: string; rows: HoRow[] }[] {
  const map = new Map<string, HoRow[]>();
  for (const r of rows) {
    const k = siteLabel(r);
    const list = map.get(k);
    if (list) list.push(r); else map.set(k, [r]);
  }
  return [...map].map(([site, list]) => ({ site, rows: list }));
}

/** "21,000,000-24,000,000 ₫" → "21tr-24tr"; "6,500,000" → "6,500k"; chữ khác giữ nguyên. */
export function shortMoney(v: string): string {
  return v
    .replace(/\s*[₫đ]/g, '')
    .replace(/\s*-\s*/g, '-')
    .trim()
    .replace(/[\dx]+(?:,[\dx]{3})*/g, (tok) => {
      const m = tok.replace(/,/g, '');
      if (m.length > 6 && m.endsWith('000000')) return `${m.slice(0, -6)}tr`;
      if (m.length > 3 && m.endsWith('000')) return `${m.slice(0, -3).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}k`;
      return tok;
    });
}

export type RankTone = 'red' | 'orange' | 'blue' | 'green' | 'slate';
/** Màu theo chữ số đầu của rank: 3 đỏ, 4 cam, 5 xanh dương, 6 xanh lá. */
export function rankTone(rank: string): RankTone {
  switch (rank.trim()[0]) {
    case '3': return 'red';
    case '4': return 'orange';
    case '5': return 'blue';
    case '6': return 'green';
    default: return 'slate';
  }
}

export interface InterviewStep { title: string; detail: string }

/** "- Round 1 (TA Screening): mô tả" → { title: "TA Screening", detail: "mô tả" }. Không có "Round" thì trả []. */
export function parseInterviewSteps(text: string): InterviewStep[] {
  const steps: InterviewStep[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^-?\s*(Round\s*\d+)\s*(?:\(([^)]*)\))?\s*:?\s*(.*)$/i.exec(line);
    if (m) steps.push({ title: (m[2] || m[1]).trim(), detail: m[3].trim() });
    else if (steps.length) steps[steps.length - 1].detail = `${steps[steps.length - 1].detail}\n${line}`.trim();
  }
  return steps;
}

/** Đoạn tóm tắt để TA dán gửi ứng viên. Chỉ in các mục có dữ liệu. */
export function buildCandidateSummary(r: HoInput): string {
  const lines: string[] = [`Vị trí: ${r.position}${r.ranking ? ` (Rank ${r.ranking})` : ''}`];
  const add = (label: string, v: string) => { if (v.trim()) lines.push(`${label}: ${v.trim()}`); };
  add('Nơi làm việc', [siteLabel(r), r.dept].filter(Boolean).join(' - '));
  add('Địa chỉ', r.address);
  add('Mức lương', r.salary);
  add('Phụ cấp cơm', r.meal_allowance);
  add('Phụ cấp thu hút', r.attraction_allowance);
  add('Phụ cấp thâm niên', r.seniority_allowance);
  add('Thời gian làm việc', r.work_time);
  add('BHXH', r.insurance);
  add('Tăng ca', r.overtime);
  const steps = parseInterviewSteps(r.interview_process);
  if (steps.length) lines.push('Quy trình phỏng vấn:', ...steps.map((s, i) => `${i + 1}. ${s.title}${s.detail ? `: ${s.detail.replace(/\n/g, ' ')}` : ''}`));
  else add('Quy trình phỏng vấn', r.interview_process);
  return lines.join('\n');
}

// ---- Chế độ "Tổng quát": gom vị trí gần giống nhau thành nhóm (Nhân viên kho, Lái xe nâng...), vào trong mới chia vị trí → site ----

export interface HoFamily { id: string; vi: string; en: string }
const HO_FAMILIES: (HoFamily & { re: RegExp })[] = [
  { id: 'forklift', vi: 'Nhân viên lái xe nâng', en: 'Forklift Driver', re: /lai xe nang/ },
  { id: 'driver', vi: 'Nhân viên lái xe', en: 'Driver', re: /lai xe/ },
  { id: 'data', vi: 'Kiểm soát dữ liệu kho vận', en: 'Warehouse Data Control', re: /kiem soat (du lieu|so lieu)/ },
  { id: 'coordination', vi: 'Điều phối kho vận, giao vận', en: 'Logistics Coordination', re: /dieu phoi/ },
  { id: 'safety', vi: 'An toàn và An ninh', en: 'Safety & Security', re: /an toan|an ninh|\b(she|hse)\b/ },
  { id: 'staff', vi: 'Nhân viên kho', en: 'Warehouse Staff', re: /^(nhan vien|cong nhan)\b.*\bkho\b/ },
  { id: 'warehouse_mgmt', vi: 'Quản lý và giám sát kho', en: 'Warehouse Management', re: /^(truong|pho|giam sat|thu|chuyen vien quan ly)\b.*(\bkho\b|trung tam phan phoi)/ },
];

/** Nhóm của một dòng; vị trí không thuộc nhóm vận hành nào thì gom theo phòng ban. */
export function hoFamily(r: Pick<HoInput, 'position' | 'dept'>): HoFamily {
  const f = fold(normalizePosition(r.position)).replace(/\s+/g, ' ').trim();
  const hit = /phan tich/.test(f) ? undefined : HO_FAMILIES.find((x) => x.re.test(f));
  if (hit) return { id: hit.id, vi: hit.vi, en: hit.en };
  const dept = r.dept.trim();
  return dept ? { id: `dept:${dept}`, vi: dept, en: '' } : { id: 'other', vi: 'Khác', en: 'Other' };
}

/** Tên tiếng Anh để hiện cạnh tên tiếng Việt; '' khi chưa có trong danh mục (không lặp lại tên gốc). */
export function positionEnTitle(position: string): string {
  const en = positionEn(position);
  return en === normalizePosition(position) ? '' : en;
}

export interface HoPositionGroup { position: string; en: string; ranks: string[]; rows: HoRow[] }
export interface HoFamilyGroup extends HoFamily { positions: HoPositionGroup[]; total: number; sites: number }

const uniqStr = (a: string[]) => [...new Set(a.filter(Boolean))];

/** Nhóm → vị trí → từng site. Nhóm nhiều dòng nhất đứng trước; vị trí giữ thứ tự trong sheet. */
export function groupByFamily(rows: HoRow[]): HoFamilyGroup[] {
  const fam = new Map<string, { f: HoFamily; pos: Map<string, HoRow[]> }>();
  for (const r of rows) {
    const f = hoFamily(r);
    let g = fam.get(f.id);
    if (!g) { g = { f, pos: new Map() }; fam.set(f.id, g); }
    const k = normalizePosition(r.position);
    g.pos.set(k, [...(g.pos.get(k) ?? []), r]);
  }
  return [...fam.values()].map(({ f, pos }) => {
    const all = [...pos.values()].flat();
    return {
      ...f, total: all.length, sites: uniqStr(all.map(siteLabel)).length,
      positions: [...pos].map(([position, rs]) => ({ position, en: positionEnTitle(position), ranks: uniqStr(rs.map((r) => r.ranking)), rows: rs })),
    };
  }).sort((a, b) => b.total - a.total);
}

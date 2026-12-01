/**
 * Tab "Hiring Operation" (migration 0053): JD và điều kiện từng vị trí theo site.
 * Phần thuần để test: dán từ Google Sheets (A:W) → dòng, tự điền xuống các ô gộp, lọc.
 */
import { parseTsv } from './interviewFlow.ts';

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

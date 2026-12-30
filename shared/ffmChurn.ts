// Tab Attrition: số theo tháng của từng DC (tab "Rpv2(1)" trên Sheet) và cách tính % Churn như tab Churn_QoQ.
import { renameSite } from './siteNames.ts';

export interface FfmChurnRow {
  month: number; // 1..12
  dept: string;
  region: string;
  dc: string;
  /** Thứ tự DC trên Sheet. */
  ord: number;
  actual_begin: number;
  actual_end: number;
  ob: number;
  churn: number;
}

const BLOCKS: Record<string, string> = {
  'AMBIENT FMCG': 'Ambient FMCG', 'AMBIENT RETAIL': 'Ambient Retail', COOLCHAIN: 'Coolchain', 'COOL CHAIN': 'Coolchain', COLDCHAIN: 'Coolchain', 'COLD CHAIN': 'Coolchain', 'HEAD OFFICE': 'Head Office',
};
const REGIONS: Record<string, string> = { North: 'Miền Bắc', South: 'Miền Nam', Central: 'Miền Trung' };
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_LABEL = /^([A-Za-z]{3})['’](\d{2})$/;

/** "-" là 0, ô trống là chưa có. */
const num = (s: string): number | null => {
  if (s === '') return null;
  if (s === '-') return 0;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

/**
 * Đọc các khối AMBIENT FMCG / AMBIENT RETAIL / COOLCHAIN / HEAD OFFICE của tab "Rpv2(1)". Mỗi khối: dòng tên khối
 * có nhãn tháng ("Jan'26"; tab "TOR_bymonth" của file TOR_TSC cùng bố cục, cột tên "Begin"), dòng tiêu đề (Region, DC, ..., "Actual Begin", "Actual End", OB, Churn), rồi các dòng DC.
 * Dòng "Total ..." và bảng tổng theo vùng ở đầu tab bỏ qua: app tự cộng từ số DC.
 */
export function parseChurnTable(rows: string[][]): { year: number; rows: FfmChurnRow[] } {
  const out: FfmChurnRow[] = [];
  let year = 0;
  let dept = '';
  let region = '';
  let c0 = 0;
  let ord = 0;
  let title: string[] = [];
  let months: { col: number; month: number }[] = [];
  const cell = (row: string[], c: number) => (row[c] ?? '').trim();
  for (const row of rows) {
    const at = row.findIndex((c) => (c ?? '').trim() !== '');
    if (at < 0) continue;
    if (row.some((c) => MONTH_LABEL.test((c ?? '').trim()))) {
      dept = BLOCKS[cell(row, at).toUpperCase()] ?? '';
      c0 = at;
      title = row;
      region = '';
      months = [];
      continue;
    }
    if (!dept) continue;
    if (!months.length) {
      row.forEach((c, col) => {
        if (!/^(Actual )?Begin$/.test((c ?? '').trim())) return;
        const m = MONTH_LABEL.exec(cell(title, col));
        const month = m ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : 0;
        if (!m || !month) return;
        year = 2000 + Number(m[2]);
        months.push({ col, month });
      });
      continue;
    }
    const first = cell(row, c0);
    if (/^Total\b/i.test(first)) continue;
    if (first !== '') region = REGIONS[first] ?? first;
    const dc = renameSite(cell(row, c0 + 1));
    if (dc === '' || region === '') continue;
    ord += 1;
    for (const m of months) {
      const v = [0, 1, 2, 3].map((i) => num(cell(row, m.col + i)));
      if (v.every((x) => x === null)) continue;
      out.push({ month: m.month, dept, region, dc, ord, actual_begin: v[0] ?? 0, actual_end: v[1] ?? 0, ob: v[2] ?? 0, churn: v[3] ?? 0 });
    }
  }
  return { year, rows: out };
}

export interface ChurnValue { begin: number; end: number; ob: number; churn: number; pct: number | null }

/**
 * Số của một kỳ (tháng, quý, từ đầu năm) như Sheet: đầu kỳ là tháng đầu; cuối kỳ là tháng gần nhất có số;
 * OB và Churn cộng dồn; % = Churn / trung bình (đầu kỳ, cuối kỳ). list: các dòng của một nhóm (DC, vùng, Dept, toàn bộ).
 */
export function churnOf(list: FfmChurnRow[], months: number[]): ChurnValue {
  const by = new Map<number, { begin: number; end: number; ob: number; churn: number }>();
  for (const r of list) {
    const m = by.get(r.month) ?? { begin: 0, end: 0, ob: 0, churn: 0 };
    by.set(r.month, { begin: m.begin + r.actual_begin, end: m.end + r.actual_end, ob: m.ob + r.ob, churn: m.churn + r.churn });
  }
  const found = months.flatMap((m) => by.get(m) ?? []);
  const begin = by.get(months[0])?.begin ?? 0;
  const end = [...found].reverse().find((m) => m.end > 0)?.end ?? by.get(months[0])?.end ?? 0;
  const ob = found.reduce((s, m) => s + m.ob, 0);
  const churn = found.reduce((s, m) => s + m.churn, 0);
  return { begin, end, ob, churn, pct: end > 0 && begin + end > 0 ? churn / ((begin + end) / 2) : null };
}

/** Các tháng đã có số thực tế. */
export const churnMonths = (list: FfmChurnRow[]) =>
  [...new Set(list.filter((r) => r.actual_end > 0).map((r) => r.month))].sort((a, b) => a - b);

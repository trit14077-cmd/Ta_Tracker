// FFM Summary kiểu Sheet "FFM_summary": nhóm Dept → Region (→ Site/DC), có dòng tổng theo Dept và tổng toàn quốc,
// mỗi tuần một cụm cột (Request, Actual, OB, Churn, GAP, FFM/AP, FFM/RQ).
import { totalsForWeek, type FfmPosition, type FfmTotals } from './ffm.ts';

export interface SummaryRow {
  kind: 'region' | 'site' | 'dept' | 'grand';
  dept: string;
  region: string;
  site: string;
  /** Tên hiện ở cột đầu của dòng; với dòng tổng để trống (giao diện tự ghi "Tổng ..."). */
  label: string;
  ap: number;
  byWeek: Record<string, FfmTotals>;
}

const sumAp = (list: FfmPosition[]) => list.reduce((s, p) => s + p.ap, 0);

function mk(kind: SummaryRow['kind'], list: FfmPosition[], weeks: string[], dept: string, region: string, site: string, label: string): SummaryRow {
  const byWeek: Record<string, FfmTotals> = {};
  for (const w of weeks) byWeek[w] = totalsForWeek(list, w);
  return { kind, dept, region, site, label, ap: sumAp(list), byWeek };
}

/** Giữ thứ tự xuất hiện đầu tiên của từng giá trị. */
function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const arr = m.get(k);
    if (arr) arr.push(it); else m.set(k, [it]);
  }
  return m;
}

/**
 * level 'region': mỗi Region một dòng, sau đó dòng tổng của Dept.
 * level 'site': mỗi Site một dòng, sau mỗi Region có dòng tổng Region, rồi dòng tổng Dept.
 * Cuối cùng luôn có dòng tổng toàn quốc (nếu có dữ liệu).
 */
export function buildSummary(positions: FfmPosition[], weeks: string[], level: 'region' | 'site'): SummaryRow[] {
  const rows: SummaryRow[] = [];
  for (const [dept, dl] of groupBy(positions, (p) => p.dept)) {
    for (const [region, rl] of groupBy(dl, (p) => p.region)) {
      if (level === 'site') {
        for (const [site, sl] of groupBy(rl, (p) => p.site)) rows.push(mk('site', sl, weeks, dept, region, site, site || '—'));
      }
      rows.push(mk('region', rl, weeks, dept, region, '', level === 'region' ? region || '—' : ''));
    }
    rows.push(mk('dept', dl, weeks, dept, '', '', ''));
  }
  if (positions.length) rows.push(mk('grand', positions, weeks, '', '', '', ''));
  return rows;
}

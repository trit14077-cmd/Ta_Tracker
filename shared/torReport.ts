// Báo cáo TOR theo file "TOR_TSC": bảng tổng Dept / Region rồi từng khối theo kho; mỗi kỳ 9 cột. Dùng chung cho màn hình và file Excel.
import { sumSites, torPeriod, torQuarters, type TorData, type TorMode, type TorPeriod, type TorSite } from './attrition.ts';
import { regionEn } from './ffmSummary.ts';

export const TOR_DEPTS = ['Ambient FMCG', 'Ambient Retail', 'Coolchain', 'Head Office'];
export const TOR_ALL = 'Nation Wide';
export const TOR_COLS = ['Begin', 'End', 'OB', 'Churn', '%TOR', 'VOL', 'InVOL', '%TOR Vol', '%TOR Invol'] as const;
/** %TOR trên mức này tô đỏ. */
export const TOR_HIGH = 0.05;
const REGION_ORDER = ['North', 'South', 'Central'];
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** quarter: %TOR cộng dồn cả kỳ; quarter_avg: trung bình cộng %TOR các tháng; month: từng tháng và YTD cộng dồn. */
export type TorView = 'quarter' | 'quarter_avg' | 'month';
export const torViewMode = (v: TorView): TorMode => (v === 'quarter_avg' ? 'avg' : 'cum');

export interface TorCol { key: string; label: string; idx: number[] }
export const monthLabel = (month: number, year: number) => `${MONTH_EN[month - 1]}'${String(year).slice(2)}`;

export function torColumns(months: readonly number[], year: number, view: TorView): TorCol[] {
  const yy = String(year).slice(2);
  const span = months.length > 1 ? `${MONTH_EN[months[0] - 1]}–${MONTH_EN[months[months.length - 1] - 1]}` : MONTH_EN[months[0] - 1];
  const all = torQuarters(months);
  const quarters = all.map((q) => ({ key: q.key, label: q.key === 'YTD' ? `YTD'${yy} (${span})` : `${q.key}'${yy}`, idx: q.idx }));
  if (view !== 'month') return quarters;
  return [...months.map((m, i) => ({ key: `M${m}`, label: monthLabel(m, year), idx: [i] })), quarters[quarters.length - 1]];
}

export type TorRow =
  | { key: string; kind: 'gap' }
  /** lead rỗng ở ô thứ hai: tên dòng tổng chiếm cả hai cột đầu. */
  | { key: string; kind: 'data' | 'region' | 'dept' | 'grand'; lead: [string, string]; sites: TorSite[] };
export interface TorBlock { key: string; title: string; heads: [string, string]; rows: TorRow[] }

export function torBlocks(data: TorData, year: number): TorBlock[] {
  const depts = [...TOR_DEPTS, ...new Set(data.sites.map((s) => s.dept).filter((d) => !TOR_DEPTS.includes(d)))]
    .map((name) => ({ name, sites: data.sites.filter((s) => s.dept === name) })).filter((d) => d.sites.length);
  const regions = (list: TorSite[]) => {
    const rank = (r: string) => { const i = REGION_ORDER.indexOf(r); return i < 0 ? REGION_ORDER.length : i; };
    return [...new Set(list.map((s) => regionEn(s.region)))].sort((a, b) => rank(a) - rank(b))
      .map((name) => ({ name, sites: list.filter((s) => regionEn(s.region) === name) }));
  };
  const top: TorRow[] = [];
  for (const d of depts) {
    for (const r of regions(d.sites)) top.push({ key: `${d.name}|${r.name}`, kind: 'region', lead: [d.name, `Total ${r.name}`], sites: r.sites });
    top.push({ key: d.name, kind: 'dept', lead: [`Total ${d.name}`, ''], sites: d.sites }, { key: `gap|${d.name}`, kind: 'gap' });
  }
  top.push({ key: 'all', kind: 'grand', lead: [`Total ${TOR_ALL}`, ''], sites: data.sites });
  return [
    { key: 'all', title: `CHURN ${year}`, heads: ['Dept', 'Region'], rows: top },
    ...depts.map((d): TorBlock => ({
      key: d.name, title: d.name.toUpperCase(), heads: ['Region', d.name === 'Head Office' ? 'Unit' : 'DC'],
      rows: [
        ...regions(d.sites).flatMap((r): TorRow[] => [
          ...r.sites.map((s, i): TorRow => ({ key: `${r.name}|${s.name}`, kind: 'data', lead: [i ? '' : r.name, s.name], sites: [s] })),
          { key: `total|${r.name}`, kind: 'region', lead: [`Total ${r.name}`, ''], sites: r.sites },
        ]),
        { key: 'total', kind: 'dept', lead: [`Total ${d.name}`, ''], sites: d.sites },
      ],
    })),
  ];
}

export const torOf = (sites: readonly TorSite[], months: number, idx: readonly number[], mode: TorMode): TorPeriod => torPeriod(sumSites(sites, months), idx, mode);

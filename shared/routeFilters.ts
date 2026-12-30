// Bộ lọc của tab FFM và Báo cáo ghi trên địa chỉ (phần sau dấu ?). Logic thuần; chỉ ghi phần khác mặc định để địa chỉ ngắn.
import { PRESET_LABELS, type Preset } from './dashboardCalc.ts';
import type { FfmFilterKey } from './ffm.ts';

export type FfmSub = 'ffm' | 'summary' | 'rpv2' | 'attrition' | 'report_week' | 'report_month';
const FFM_SUBS: readonly FfmSub[] = ['ffm', 'summary', 'rpv2', 'attrition', 'report_week', 'report_month'];
/** year, week null = để màn hình tự chọn (năm nay, tuần gần nhất có số). */
export interface FfmRoute extends Record<FfmFilterKey, string[]> { sub: FfmSub; year: number | null; week: string | null }
const FFM_KEYS: Record<FfmFilterKey, string> = {
  dept: 'phong', region: 'mien', pic: 'ta', location: 'tinh', sub_dept: 'bophan', site: 'kho', position: 'vitri', rank: 'rank', status: 'status',
};
const FFM_FILTERS = Object.entries(FFM_KEYS) as [FfmFilterKey, string][];
/** Bỏ hết ô lọc, giữ năm, tuần và tab con. */
export const NO_FFM_FILTER = Object.fromEntries(FFM_FILTERS.map(([k]) => [k, []])) as unknown as Record<FfmFilterKey, string[]>;

export function parseFfmQuery(query: string): FfmRoute {
  const q = new URLSearchParams(query);
  const year = Number(q.get('nam'));
  const week = q.get('tuan') ?? '';
  return {
    sub: FFM_SUBS.find((s) => s === q.get('tab')) ?? 'ffm',
    year: Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : null,
    week: /^\d{1,2}$/.test(week) ? week : null,
    ...(Object.fromEntries(FFM_FILTERS.map(([k, name]) => [k, q.getAll(name).filter(Boolean)])) as unknown as Record<FfmFilterKey, string[]>),
  };
}
export function ffmQuery(f: FfmRoute): string {
  const q = new URLSearchParams();
  if (f.sub !== 'ffm') q.set('tab', f.sub);
  if (f.year) q.set('nam', String(f.year));
  if (f.week) q.set('tuan', f.week);
  for (const [k, name] of FFM_FILTERS) for (const v of f[k]) q.append(name, v);
  return q.toString();
}

export interface ReportRoute { preset: Preset; from: string; to: string; pic: string; site: string; source: string; region: string; dept: string; position: string; subSource: string }
export const DEFAULT_REPORT: ReportRoute = { preset: 'ytd', from: '', to: '', pic: '', site: '', source: '', region: '', dept: '', position: '', subSource: '' };
const REPORT_KEYS = { ta: 'pic', kho: 'site', nguon: 'source', mien: 'region', phong: 'dept', vitri: 'position', nguonphu: 'subSource' } as const;
const day = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '');

export function parseReportQuery(query: string): ReportRoute {
  const q = new URLSearchParams(query);
  const out: ReportRoute = { ...DEFAULT_REPORT, preset: PRESET_LABELS.find(([id]) => id === q.get('ky'))?.[0] ?? DEFAULT_REPORT.preset };
  if (out.preset === 'custom') { out.from = day(q.get('from')); out.to = day(q.get('to')); }
  for (const [k, f] of Object.entries(REPORT_KEYS)) out[f] = q.get(k) ?? '';
  return out;
}
export function reportQuery(f: ReportRoute): string {
  const q = new URLSearchParams();
  if (f.preset !== DEFAULT_REPORT.preset) q.set('ky', f.preset);
  if (f.preset === 'custom') { if (f.from) q.set('from', f.from); if (f.to) q.set('to', f.to); }
  for (const [k, field] of Object.entries(REPORT_KEYS)) if (f[field]) q.set(k, f[field]);
  return q.toString();
}

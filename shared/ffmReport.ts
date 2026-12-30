// Report Week và Report Month của tab FFM, theo sheet report-ver2 và report_bymonth: phễu tuyển dụng theo kho và vị trí.
// Status, Needs lấy từ bảng FFM; Plan tính ngược từ Needs; số thực tế do máy chủ đếm từ hồ sơ (migration 0131).
import { lineFinder } from './ffmAuto.ts';
import type { FfmPosition } from './ffm.ts';

export const STAGES = ['leads', 'r1', 'lu', 'su', 'r2', 'ob'] as const;
export const COUNT_KEYS = [...STAGES, 'inc', 'er', 'er30', 'er60'] as const;
export type Counts = Record<(typeof COUNT_KEYS)[number], number>;
/** Tỉ lệ chuẩn R1/Leads, LU/R1, SU/LU, R2/SU, OB/R2 của Sheet: dùng để tính Plan và tô đỏ khi thấp hơn. */
export const CONV_RATES = [0.68, 0.59, 0.59, 0.68, 0.79] as const;
/** %ER, %ER30, %ER60 thấp hơn mức này thì tô đỏ. */
export const ER_RATE = 0.5;

/** Một dòng máy chủ trả về; c = [đơn vị, số tuần hoặc tháng, ...COUNT_KEYS]. */
export interface ReportGroup { region: string; site: string; position: string; rank: string; c: ['w' | 'm', number, ...number[]][] }
export interface LineCounts { w: Record<string, Counts>; m: Record<string, Counts> }

export const noCounts = (): Counts => Object.fromEntries(COUNT_KEYS.map((k) => [k, 0])) as Counts;
export const addCounts = (into: Counts, x: Counts | undefined): Counts => { if (x) for (const k of COUNT_KEYS) into[k] += x[k]; return into; };

/** Ghép số đếm vào dòng vị trí. missed: tổng của các hồ sơ có vùng, kho, vị trí không nằm trên bảng FFM. */
export function reportByLine(positions: FfmPosition[], groups: ReportGroup[]): { lines: Map<FfmPosition, LineCounts>; missed: LineCounts } {
  const find = lineFinder(positions);
  const lines = new Map<FfmPosition, LineCounts>();
  const missed: LineCounts = { w: {}, m: {} };
  for (const g of groups) {
    const p = find(g);
    const row = p ? lines.get(p) ?? { w: {}, m: {} } : missed;
    if (p) lines.set(p, row);
    for (const [u, n, ...v] of g.c) addCounts(row[u][n] ??= noCounts(), Object.fromEntries(COUNT_KEYS.map((k, i) => [k, v[i] ?? 0])) as Counts);
  }
  return { lines, missed };
}

/** Cộng các tháng thành số cả năm. */
export const yearCounts = (m: Record<string, Counts> | undefined): Counts => Object.values(m ?? {}).reduce(addCounts, noCounts());

/** Plan của sáu bước, từ Needs: OB = Needs, rồi chia ngược cho từng tỉ lệ chuẩn. */
export function planOf(needs: number): number[] {
  const out = [needs];
  for (let i = CONV_RATES.length - 1; i >= 0; i -= 1) out.unshift(out[0] / CONV_RATES[i]);
  return out;
}

const ratio = (a: number, b: number): number | null => (b ? a / b : null);
/** Tỉ lệ chuyển đổi thực tế giữa các bước; null khi bước trước bằng 0. */
export const convOf = (c: Counts): (number | null)[] => CONV_RATES.map((_, i) => ratio(c[STAGES[i + 1]], c[STAGES[i]]));
export const erRate = (c: Counts, k: 'er' | 'er30' | 'er60' = 'er'): number | null => ratio(c[k], c.ob);
export const needsOf = (p: FfmPosition, w: string): number => Number(p.weeks[w]?.needs) || 0;

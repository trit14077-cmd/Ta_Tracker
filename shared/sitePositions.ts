// Chức danh nào thuộc Site nào: lấy từ bảng FFM năm mới nhất (user chốt 30/12/2026), không có bảng quy tắc riêng.
// Trình duyệt nạp một lần cùng Drop-list (candidateService.getDropdowns). Chưa nạp (máy chủ, FFM trống) thì mọi hàm trả rỗng.
import { normalizePosition } from './positionCatalog.ts';
import { renameSite } from './siteNames.ts';

export interface SitePositionRow { site: string; position: string; rank: string; dept: string }
export interface SitePositionInfo { dept: string; ranks: string[] }

/** Bỏ khác biệt hoa thường, dấu câu, khoảng trắng: "Sóng Thần (New)" = "Sóng Thần-New". */
export const plainName = (s: string): string => s.normalize('NFC').toLowerCase().replace(/&/g, ' và ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Tên kho ở hồ sơ khác tên trên sheet FFM_2027. */
const SITE_ALIAS: Record<string, string> = {
  'head office': 'ho hcm', 'head office hn': 'ho hn', 'fmcg đồng nai 1 vinacafe': 'fmcg đồng nai vncf',
};
export const siteKey = (s: string): string => { const k = plainName(renameSite(s || '')); return SITE_ALIAS[k] ?? k; };
export const positionKey = (s: string): string => plainName(normalizePosition(s || ''));

/** "Unit" trên FFM khác tên Phòng/Ban trong Drop-list. */
const DEPT_ALIAS: Record<string, string> = { Security: 'Security & Safety', 'CEO Office': '' };

let rows: SitePositionRow[] = [];
let bySite = new Map<string, Map<string, SitePositionInfo>>();
let byPosition = new Map<string, { ranks: string[]; warehouse: boolean }>();
let titles: string[] = [];

const addAll = (list: string[], more: string[]) => { for (const x of more) if (!list.includes(x)) list.push(x); };

/** titleList: các chức danh đang dùng trong Drop-list (để bảng FFM cho chọn). */
export function registerSitePositions(next: SitePositionRow[], titleList: string[] = []): void {
  rows = next;
  titles = titleList;
  bySite = new Map();
  byPosition = new Map();
  for (const r of next) {
    const s = siteKey(r.site), p = positionKey(r.position);
    if (!s || !p) continue;
    const ranks = r.rank.split('/').map((x) => x.trim().toUpperCase()).filter((x) => /^[2-6][ABC]$/.test(x));
    const m = bySite.get(s) ?? new Map<string, SitePositionInfo>();
    bySite.set(s, m);
    const cur = m.get(p) ?? { dept: DEPT_ALIAS[r.dept] ?? r.dept, ranks: [] };
    addAll(cur.ranks, ranks);
    m.set(p, cur);
    const all = byPosition.get(p) ?? { ranks: [], warehouse: false };
    addAll(all.ranks, ranks);
    if (!s.startsWith('ho ')) all.warehouse = true;
    byPosition.set(p, all);
  }
}

export const sitePositionRows = (): readonly SitePositionRow[] => rows;
export const positionTitles = (): readonly string[] => titles;
export const sitePositionInfo = (site: string, position: string): SitePositionInfo | undefined => bySite.get(siteKey(site))?.get(positionKey(position));
export const ffmPositionInfo = (position: string): { ranks: string[]; warehouse: boolean } | undefined => byPosition.get(positionKey(position));

/** Các chức danh trong list có ở Site này. Rỗng: chưa chọn Site, hoặc FFM chưa có Site này. */
export function positionsAtSite(site: string, list: readonly string[]): string[] {
  const m = site ? bySite.get(siteKey(site)) : undefined;
  return m ? list.filter((p) => m.has(positionKey(p))) : [];
}

export const AT_SITE_LABEL = 'Có ở Site này (theo FFM)';
export const OTHER_LABEL = 'Chức danh khác';

/**
 * Ô chọn chức danh khi đã chọn Site: chức danh có ở Site đó đứng trước, còn lại đứng sau (vẫn chọn được).
 * groupOf = undefined khi không có gì để tách; nơi gọi dùng lại cách chia nhóm cũ.
 */
export function positionChoices(site: string, sorted: string[]): { options: string[]; groupOf?: (p: string) => string } {
  const mine = new Set(positionsAtSite(site, sorted));
  if (!mine.size) return { options: sorted };
  return {
    options: [...sorted.filter((p) => mine.has(p)), ...sorted.filter((p) => !mine.has(p))],
    groupOf: (p) => (mine.has(p) ? AT_SITE_LABEL : OTHER_LABEL),
  };
}

/** Các Site trên FFM đang có chức danh này (tên Site như trên FFM). */
export function sitesOfPosition(position: string): string[] {
  const p = positionKey(position);
  return [...new Set(rows.filter((r) => positionKey(r.position) === p).map((r) => r.site))].sort((a, b) => a.localeCompare(b, 'vi'));
}

/** Ô Position trên bảng FFM: tên bảng đang dùng, cộng các chức danh trong Drop-list mà bảng chưa có. */
export function ffmPositionOptions(used: readonly string[]): string[] {
  const seen = new Set(used.map(positionKey));
  return [...used, ...titles.filter((t) => !seen.has(positionKey(t)))].sort((a, b) => a.localeCompare(b, 'vi'));
}

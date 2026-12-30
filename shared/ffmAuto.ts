// Tab FFM từ năm 2027: OB và Incoming tự đếm từ hồ sơ ứng viên (migration 0117), theo công thức COUNTIFS của sheet FFM.
//  OB = ngày OB trong tuần và Joined; Incoming = ngày OB trong tuần và Accepted; ghép theo vùng, kho, vị trí.
// Số đã lưu của vị trí giữ nguyên, số đếm chỉ thay vào khi hiển thị; Actual End và các tuần sau tính lại theo OB.
import { renameSite } from './siteNames.ts';
import { normalizePosition } from './positionCatalog.ts';
import { regionEn } from './ffmSummary.ts';
import { applyTransfers, ratios, type FfmTransfer } from './ffmTransfer.ts';
import { PREV_YEAR_WEEK, type FfmPosition, type FfmWeekValues } from './ffm.ts';

/** Năm đầu tiên tự đếm; các năm trước giữ số đã chép từ Sheet. */
export const FFM_AUTO_FROM = 2027;

export interface FfmAutoCount { region: string; site: string; position: string; rank: string; week: number; ob: number; incoming: number }

/** Bỏ khác biệt hoa thường, dấu câu, khoảng trắng: "Sóng Thần (New)" = "Sóng Thần-New". */
const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/&/g, ' và ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Tên kho ở hồ sơ khác tên trên sheet FFM_2027. */
const SITE_ALIAS: Record<string, string> = {
  'head office': 'ho hcm', 'head office hn': 'ho hn', 'fmcg đồng nai 1 vinacafe': 'fmcg đồng nai vncf',
};
const siteOf = (s: string) => { const k = plain(renameSite(s)); return SITE_ALIAS[k] ?? k; };
const keyOf = (r: { region: string; site: string; position: string }) => [regionEn(r.region), siteOf(r.site), plain(normalizePosition(r.position))].join('|');

const num = (x: unknown): number => (typeof x === 'number' ? x : 0);
const isNum = (x: unknown): x is number => typeof x === 'number';

/** Dòng nhận số đếm khi nhiều dòng trùng vùng, kho, vị trí: đúng Rank trước (dòng "5A/5B" nhận cả hai), không có thì dòng đầu. */
function pick(lines: number[], positions: FfmPosition[], rank: string): number {
  const r = plain(rank);
  if (!r) return lines[0];
  return lines.find((i) => plain(positions[i].rank) === r)
    ?? lines.find((i) => positions[i].rank.split('/').some((x) => plain(x) === r))
    ?? lines[0];
}

function lineIndex(positions: FfmPosition[]): Map<string, number[]> {
  const lines = new Map<string, number[]>();
  positions.forEach((p, i) => { const k = keyOf(p); lines.set(k, [...(lines.get(k) ?? []), i]); });
  return lines;
}

/** Tìm dòng vị trí nhận số đếm của một vùng, kho, vị trí, rank; undefined khi không khớp dòng nào. */
export function lineFinder(positions: FfmPosition[]): (r: { region: string; site: string; position: string; rank: string }) => FfmPosition | undefined {
  const lines = lineIndex(positions);
  return (r) => { const at = lines.get(keyOf(r)); return at && positions[pick(at, positions, r.rank)]; };
}

/** ER (migration 0129): số người đã vào làm trong tuần và hiện vẫn Active. Tuần 0 của bảng 2027 là tuần 53/2026. */
export interface FfmErCount { region: string; site: string; position: string; rank: string; week: number; er: number }
/** Gắn ER vào từng dòng vị trí: id dòng → tuần → số người. Ghép tên như OB. */
export function erByLine(positions: FfmPosition[], counts: FfmErCount[]): Map<number, Record<string, number>> {
  const lines = lineIndex(positions);
  const out = new Map<number, Record<string, number>>();
  for (const c of counts) {
    const at = lines.get(keyOf(c));
    const id = at && positions[pick(at, positions, c.rank)].id;
    if (id === undefined) continue;
    const row = out.get(id) ?? {};
    row[c.week] = (row[c.week] ?? 0) + c.er;
    out.set(id, row);
  }
  return out;
}

/**
 * Thay OB, Incoming bằng số đếm ở mọi tuần đang có trên bảng, tính lại Actual End, GAP, FFM, GAP/Needs và đẩy phần chênh sang các tuần sau.
 * counts = null (năm cũ, máy chủ chưa có hàm đếm): giữ nguyên số đã lưu. missed: số đếm không khớp dòng nào.
 */
export function applyAutoCounts(positions: FfmPosition[], counts: FfmAutoCount[] | null): { positions: FfmPosition[]; missed: FfmAutoCount[] } {
  if (!counts || !positions.length) return { positions, missed: [] };
  const weeks = [...new Set(positions.flatMap((p) => Object.keys(p.weeks)))].filter((w) => w !== PREV_YEAR_WEEK).sort((a, b) => Number(a) - Number(b));
  const lines = lineIndex(positions);

  const got = new Map<string, { ob: number; incoming: number }>();
  const missed: FfmAutoCount[] = [];
  for (const c of counts) {
    if (!weeks.includes(String(c.week))) continue;
    const at = lines.get(keyOf(c));
    if (!at) { missed.push(c); continue; }
    const k = `${pick(at, positions, c.rank)}|${c.week}`;
    const old = got.get(k) ?? { ob: 0, incoming: 0 };
    got.set(k, { ob: old.ob + c.ob, incoming: old.incoming + c.incoming });
  }

  const out = positions.map((p, i) => {
    const next: FfmPosition['weeks'] = { ...p.weeks };
    let shift = 0;
    for (const w of weeks) {
      const base = p.weeks[w] ?? {};
      const n = got.get(`${i}|${w}`) ?? { ob: 0, incoming: 0 };
      const v: FfmWeekValues = { ...base, ob: n.ob, incoming: n.incoming, gap_needs: num(base.needs) - n.ob };
      const before = shift;
      shift += n.ob - num(base.ob);
      if (shift || before) {
        if (isNum(base.actual_begin)) v.actual_begin = base.actual_begin + before;
        if (isNum(base.actual_end)) {
          const end = base.actual_end + shift;
          Object.assign(v, { actual_end: end }, ratios(p.ap, base, end));
        }
      }
      next[w] = v;
    }
    return { ...p, weeks: next };
  });
  return { positions: out, missed };
}

/** Số FFM để hiển thị: số đã lưu, thay OB / Incoming tự đếm, rồi cộng trừ thuyên chuyển. */
export const liveFfm = (d: { positions: FfmPosition[]; transfers: FfmTransfer[]; auto: FfmAutoCount[] | null }): FfmPosition[] =>
  applyTransfers(applyAutoCounts(d.positions, d.auto).positions, d.transfers);

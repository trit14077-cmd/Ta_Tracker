/**
 * Task 38 (migration 0069): theo dõi yêu cầu tuyển dụng theo phòng ban (khối văn phòng / quản lý, cấp 3–5).
 * Phần thuần để test: dán từ Google Sheets (file BO_recruitment) → dòng, trạng thái suy ra từ phễu, 3 chỉ số
 * (On time rate, Time to fill, Accept offer rate) và bảng tổng hợp theo phòng ban.
 *
 * Định nghĩa (chốt 04/12/2026):
 *  - Ngày đủ người = ngày OB của người nhận việc thứ `hc` (OB Joined, xếp theo ngày).
 *  - On time rate = số yêu cầu đủ người trong hạn ÷ số yêu cầu đã tới hạn hoặc đã đủ người
 *    (không tính yêu cầu tạm dừng / đã hủy / không ghi hạn).
 *  - Time to fill = số ngày từ ngày yêu cầu tới ngày đủ người, trung bình trên các yêu cầu đã đủ người.
 *  - Accept offer rate = nhận việc ÷ (nhận việc + từ chối offer). Offer = R2 Passed; từ chối = OB Canceled / Noshow.
 */
import { parseTsv } from './interviewFlow.ts';

export type HrState = 'open' | 'hold' | 'canceled';

export interface HrInput {
  dept: string;
  region: string;
  site: string;
  position: string;
  rank: string;
  hc: number;
  request_date: string; // YYYY-MM-DD
  need_by: string; // YYYY-MM-DD hoặc ''
  state: HrState;
  remarks: string;
}
export interface HrRow extends Omit<HrInput, 'need_by'> {
  id: number;
  need_by: string | null;
}
/** Số đếm từ hiring_request_stats(). */
export interface HrStats {
  request_id: number;
  cvs: number;
  r1: number;
  r2: number;
  offer: number;
  joined: number;
  waiting_ob: number;
  offer_rejected: number;
  joined_dates: string[];
}

export type HrStatus = 'sourcing' | 'interviewing' | 'waiting_ob' | 'filled' | 'hold' | 'canceled';
export const HR_STATUS_LABELS: Record<HrStatus, string> = {
  sourcing: 'Đang tìm CV',
  interviewing: 'Đang phỏng vấn',
  waiting_ob: 'Chờ nhận việc',
  filled: 'Đủ người',
  hold: 'Tạm dừng',
  canceled: 'Đã hủy',
};
export const HR_STATE_LABELS: Record<HrState, string> = { open: 'Đang tuyển', hold: 'Tạm dừng', canceled: 'Đã hủy' };

export const emptyHrInput = (today: string): HrInput => ({
  dept: '', region: '', site: '', position: '', rank: '', hc: 1, request_date: today, need_by: '', state: 'open', remarks: '',
});

const EMPTY_STATS = (id: number): HrStats => ({
  request_id: id, cvs: 0, r1: 0, r2: 0, offer: 0, joined: 0, waiting_ob: 0, offer_rejected: 0, joined_dates: [],
});

// ============ dán từ Google Sheets ============

const clean = (v: string | undefined): string => (v ?? '').replace(/\s+/g, ' ').trim();
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

/** "10/5/2026" (tháng/ngày/năm như file mẫu; phần đầu > 12 thì hiểu là ngày/tháng), "2026-10-05" → "2026-10-05"; sai → ''. */
export function parseSheetDate(v: string): string {
  const s = clean(v);
  let y: number, m: number, d: number;
  let mt = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (mt) {
    [y, m, d] = [Number(mt[1]), Number(mt[2]), Number(mt[3])];
  } else {
    mt = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
    if (!mt) return '';
    const [a, b] = [Number(mt[1]), Number(mt[2])];
    y = Number(mt[3]);
    [m, d] = a > 12 ? [b, a] : [a, b];
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return '';
  return dt.toISOString().slice(0, 10);
}

/** Trạng thái trong file → trạng thái lưu. Sourcing / Interviewing / Waiting OB / Onboarded do hệ thống tự suy ra. */
function sheetState(v: string): HrState {
  const f = fold(clean(v));
  if (f === 'hold' || f.includes('tam dung')) return 'hold';
  if (f.includes('cancel') || f.includes('huy')) return 'canceled';
  return 'open';
}

type ColKey = 'dept' | 'region' | 'site' | 'position' | 'rank' | 'state' | 'hc' | 'request_date' | 'need_by' | 'remarks';
const HEADERS: Record<ColKey, string[]> = {
  dept: ['function', 'phong ban'],
  region: ['region', 'mien'],
  site: ['unit', 'don vi', 'site'],
  position: ['position', 'vi tri'],
  rank: ['rank'],
  state: ['status', 'trang thai'],
  hc: ['hiring request', 'so luong', 'hc'],
  request_date: ['request time', 'ngay yeu cau'],
  need_by: ['requested filled time', 'han'],
  remarks: ['remarks', 'ghi chu'],
};
/** Thứ tự cột của file mẫu khi dán không kèm dòng tiêu đề (A = No). Ghi chú là ô cuối cùng có chữ. */
const DEFAULT_COLS: Partial<Record<ColKey, number>> = {
  dept: 1, region: 2, site: 3, position: 4, rank: 5, state: 6, hc: 7, request_date: 8, need_by: 9,
};

function headerMap(cells: string[]): Partial<Record<ColKey, number>> | null {
  const folded = cells.map((c) => fold(clean(c)));
  if (!folded.includes('position') && !folded.includes('vi tri')) return null;
  const map: Partial<Record<ColKey, number>> = {};
  (Object.keys(HEADERS) as ColKey[]).forEach((k) => {
    const i = folded.findIndex((h) => HEADERS[k].includes(h));
    if (i >= 0) map[k] = i;
  });
  return map;
}

export interface HrParseResult {
  rows: HrInput[];
  skipped: { line: number; reason: string }[];
}

export function parseHrPaste(text: string): HrParseResult {
  const rows: HrInput[] = [];
  const skipped: { line: number; reason: string }[] = [];
  let cols: Partial<Record<ColKey, number>> = DEFAULT_COLS;
  let hasRemarksCol = false;
  parseTsv(text).forEach((cells, idx) => {
    const line = idx + 1;
    if (cells.every((c) => clean(c) === '')) return;
    const head = headerMap(cells);
    if (head) {
      cols = head;
      hasRemarksCol = head.remarks !== undefined;
      return;
    }
    const at = (k: ColKey) => (cols[k] === undefined ? '' : clean(cells[cols[k]!]));
    const position = at('position');
    if (!position) return; // dòng tổng / dòng trống phần phễu: bỏ qua, không báo
    const request_date = parseSheetDate(at('request_date'));
    if (!request_date) {
      skipped.push({ line, reason: `${position}: thiếu hoặc sai ngày yêu cầu` });
      return;
    }
    let need_by = parseSheetDate(at('need_by'));
    if (need_by && need_by < request_date) need_by = '';
    const hcNum = parseInt(at('hc'), 10);
    rows.push({
      dept: at('dept'),
      region: at('region'),
      site: at('site'),
      position,
      rank: at('rank'),
      hc: Number.isFinite(hcNum) && hcNum > 0 ? Math.min(hcNum, 500) : 1,
      request_date,
      need_by,
      state: sheetState(at('state')),
      // Không có tiêu đề: Ghi chú là cột cuối của file mẫu (20–21 cột tùy có R3).
      remarks: hasRemarksCol ? at('remarks') : cells.length >= 20 ? clean(cells[cells.length - 1]) : '',
    });
  });
  return { rows, skipped };
}

// ============ trạng thái, chỉ số ============

const DAY = 86_400_000;
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

export interface HrView extends HrRow {
  stats: HrStats;
  status: HrStatus;
  /** Ngày đủ người (YYYY-MM-DD) hoặc null. */
  filled_on: string | null;
  gap: number;
  /** true = đủ người đúng hạn, false = trễ (đã đủ người sau hạn, hoặc quá hạn chưa đủ), null = chưa tính. */
  on_time: boolean | null;
  /** Số ngày tới khi đủ người; null khi chưa đủ. */
  ttf: number | null;
}

export function buildViews(rows: HrRow[], stats: HrStats[], today: string): HrView[] {
  const byId = new Map(stats.map((s) => [s.request_id, s]));
  return rows.map((r) => {
    const s = byId.get(r.id) ?? EMPTY_STATS(r.id);
    const dates = [...s.joined_dates].sort();
    const filled_on = dates.length >= r.hc ? dates[r.hc - 1] : null;
    let status: HrStatus;
    if (r.state === 'canceled') status = 'canceled';
    else if (filled_on) status = 'filled';
    else if (r.state === 'hold') status = 'hold';
    else if (s.joined + s.waiting_ob >= r.hc && s.waiting_ob > 0) status = 'waiting_ob';
    else if (s.r1 > 0) status = 'interviewing';
    else status = 'sourcing';
    let on_time: boolean | null = null;
    if (r.state !== 'canceled' && r.need_by && (filled_on || (r.state === 'open' && r.need_by < today))) {
      on_time = Boolean(filled_on && filled_on <= r.need_by);
    }
    return {
      ...r,
      stats: s,
      status,
      filled_on,
      gap: r.state === 'canceled' ? 0 : Math.max(r.hc - s.joined, 0),
      on_time,
      ttf: filled_on ? Math.max(days(r.request_date, filled_on), 0) : null,
    };
  });
}

export interface HrSummary {
  key: string; // phòng ban, '' = tổng
  requests: number; // không tính yêu cầu đã hủy
  open: number; // chưa đủ người, không tạm dừng / hủy
  hc: number;
  joined: number;
  waiting_ob: number;
  gap: number;
  cvs: number;
  offer: number;
  /** 0..1 hoặc null khi chưa có yêu cầu nào tới hạn. */
  on_time_rate: number | null;
  on_time_base: number;
  /** Số ngày trung bình, làm tròn; null khi chưa yêu cầu nào đủ người. */
  ttf_avg: number | null;
  /** 0..1 hoặc null khi chưa có offer nào có kết quả. */
  accept_rate: number | null;
  accept_base: number;
}

export function summarize(views: HrView[], key = ''): HrSummary {
  const live = views.filter((v) => v.status !== 'canceled');
  const timed = live.filter((v) => v.on_time !== null);
  const filled = live.filter((v) => v.ttf !== null);
  const joined = live.reduce((n, v) => n + v.stats.joined, 0);
  const rejected = live.reduce((n, v) => n + v.stats.offer_rejected, 0);
  const sum = (f: (v: HrView) => number) => live.reduce((n, v) => n + f(v), 0);
  return {
    key,
    requests: live.length,
    open: live.filter((v) => v.status !== 'filled' && v.status !== 'hold').length,
    hc: sum((v) => v.hc),
    joined,
    waiting_ob: sum((v) => v.stats.waiting_ob),
    gap: sum((v) => v.gap),
    cvs: sum((v) => v.stats.cvs),
    offer: sum((v) => v.stats.offer),
    on_time_rate: timed.length ? timed.filter((v) => v.on_time).length / timed.length : null,
    on_time_base: timed.length,
    ttf_avg: filled.length ? Math.round(filled.reduce((n, v) => n + v.ttf!, 0) / filled.length) : null,
    accept_rate: joined + rejected ? joined / (joined + rejected) : null,
    accept_base: joined + rejected,
  };
}

/** Một dòng mỗi phòng ban (xếp theo số yêu cầu giảm dần), phòng ban trống ghi "(Chưa ghi phòng ban)". */
export function summarizeByDept(views: HrView[]): HrSummary[] {
  const groups = new Map<string, HrView[]>();
  views.forEach((v) => {
    const k = v.dept || '(Chưa ghi phòng ban)';
    groups.set(k, [...(groups.get(k) ?? []), v]);
  });
  return [...groups.entries()]
    .map(([k, vs]) => summarize(vs, k))
    .filter((s) => s.requests > 0)
    .sort((a, b) => b.requests - a.requests || a.key.localeCompare(b.key, 'vi'));
}

export interface HrFilter {
  q: string;
  dept: string;
  region: string;
  status: HrStatus | '';
  year: string; // năm của ngày yêu cầu, '' = tất cả
}

export function filterViews(views: HrView[], f: HrFilter): HrView[] {
  const needle = fold(f.q.trim());
  return views.filter((v) => {
    if (f.dept && v.dept !== f.dept) return false;
    if (f.region && v.region !== f.region) return false;
    if (f.status && v.status !== f.status) return false;
    if (f.year && v.request_date.slice(0, 4) !== f.year) return false;
    if (!needle) return true;
    return fold([v.dept, v.region, v.site, v.position, v.rank, v.remarks].join(' ')).includes(needle);
  });
}

export const pct = (r: number | null): string => (r === null ? '–' : `${Math.round(r * 100)}%`);

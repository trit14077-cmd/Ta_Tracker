// Số cho hai hàng "Tháng này", "Tuần này" của màn Điều hành. Đọc thẳng recruitment_records (RLS như danh sách ứng viên), không cần hàm mới trên máy chủ.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { ffmService } from './ffmService.ts';
import { taSplitService, type TaSplitData } from './taSplitService.ts';
import { liveFfm } from '../../../shared/ffmAuto.ts';
import { isMovedWeek, MOVED_WEEK, PREV_YEAR_WEEK, type FfmPosition } from '../../../shared/ffm.ts';
import { LOSS_STATUS, ROUNDS, type EventRow, type Span } from '../../../shared/controlNow.ts';

const COLS = 'id,candidate_code,full_name,pic,site,position,region,dept,created_at,r1_date,r1_status,r1_sub_status,r2_date,r2_status,r2_sub_status,ob_date,ob_status,ob_sub_status,emp_status,attrition_date,attrition_reason';
const PAGE = 1000;
export interface NowFilters { site: string; dept: string; pic: string }
export interface NowEvents { obs: EventRow[]; losses: EventRow[]; left: EventRow[] }

async function pages(f: NowFilters, narrow: (q: ReturnType<typeof base>) => ReturnType<typeof base>): Promise<EventRow[]> {
  const out: EventRow[] = [];
  for (let at = 0; ; at += PAGE) {
    let q = narrow(base());
    for (const k of ['site', 'dept', 'pic'] as const) if (f[k]) q = q.eq(k, f[k]);
    const { data, error } = await q.order('id', { ascending: false }).range(at, at + PAGE - 1);
    if (error) throw new ApiError('Không tải được danh sách hồ sơ.', 500, error.code || 'DB_ERROR');
    out.push(...((data ?? []) as EventRow[]));
    if ((data ?? []).length < PAGE) return out;
  }
}
const base = () => supabase.from('recruitment_records').select(COLS).eq('is_archived', false);

export const controlNowService = {
  /** now: tuần và tháng đang xem. leftFrom: lùi tới đầu kỳ trước để so số người nghỉ. */
  async events([from, to]: Span, leftFrom: string, f: NowFilters): Promise<NowEvents> {
    const lost = ROUNDS.map((r) => `and(${r}_date.gte.${from},${r}_date.lte.${to},${r}_status.in.(${LOSS_STATUS[r].map((s) => `"${s}"`).join(',')}))`).join(',');
    const [obs, losses, left] = await Promise.all([
      pages(f, (q) => q.gte('ob_date', from).lte('ob_date', to).in('ob_status', ['Joined', 'Accepted'])),
      pages(f, (q) => q.or(lost)),
      pages(f, (q) => q.gte('attrition_date', leftFrom).lte('attrition_date', to).eq('ob_status', 'Joined').not('ob_date', 'is', null)),
    ]);
    return { obs, losses, left };
  },
};

/** Bộ nhớ tạm cho một lần mở màn: bảng FFM và phần chia target chỉ tải một lần dù nhiều khối cùng cần. Lỗi thì bỏ ra để "Thử lại" tải lại. */
export interface NowLoader {
  split: (year: number, week: number, from: string, to: string) => Promise<TaSplitData>;
  /** Bảng FFM của một năm, đã cộng OB tự đếm và thuyên chuyển. */
  year: (year: number) => Promise<FfmPosition[]>;
  /** Như ffmService.loadMoved. */
  moved: (year: number, week: number) => Promise<FfmPosition[] | null>;
}
export function nowLoader(): NowLoader {
  const splits = new Map<string, Promise<TaSplitData>>(), years = new Map<number, Promise<FfmPosition[]>>();
  const keep = <K, T>(m: Map<K, Promise<T>>, k: K, run: () => Promise<T>): Promise<T> => {
    const old = m.get(k);
    if (old) return old;
    const p = run();
    m.set(k, p);
    p.catch(() => m.delete(k));
    return p;
  };
  const year = (y: number) => keep(years, y, async () => liveFfm(await ffmService.load(y)));
  return {
    year,
    split: (y, week, from, to) => keep(splits, `${y}-${week}`, () => {
      const p = taSplitService.load(y, week, from, to);
      if (!years.has(y)) void keep(years, y, async () => liveFfm(await p)).catch(() => undefined);
      return p;
    }),
    moved: async (y, week) => {
      if (!isMovedWeek(y, week)) return null;
      const list = await year(MOVED_WEEK.toYear);
      return list.some((p) => PREV_YEAR_WEEK in p.weeks) ? list : null;
    },
  };
}

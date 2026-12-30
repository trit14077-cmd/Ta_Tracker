// Dữ liệu cho khối cảnh báo ở Tổng quan › Việc hôm nay. Chỉ đọc, theo quyền của người gọi (RLS); cách tính ở components/dueAlertsCalc.ts.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { hrProfileService } from './hrProfileService.ts';
import { addDays } from '../components/overviewCalc.ts';
import {
  candidateItems, hrItems, wdItems, HR_FROM, INFO_DAYS, RESULT_DAYS, type InfoRow, type ResultRow, type WdDueRow,
} from '../components/dueAlertsCalc.ts';

const WHO = 'id,candidate_code,full_name,pic';
const PAGE = 1000;
const table = (cols: string) => supabase.from('recruitment_records').select(cols).eq('is_archived', false);

/** Lấy hết, từng trang 1000 dòng. */
async function all<T>(query: () => ReturnType<typeof table>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().order('id').range(from, from + PAGE - 1);
    if (error) throw new ApiError('Không tải được danh sách cảnh báo.', 500, error.code || 'DB_ERROR');
    const page = (data ?? []) as unknown as T[];
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}

export const dueAlertsService = {
  async wd(today: string) {
    return wdItems(await all<WdDueRow>(() => table(`${WHO},ob_date,wd_step,wd_deadline`).eq('ob_status', 'Joined').eq('wd_status', 'In-Progress')), today);
  },
  async hr(today: string) {
    const [rows, left] = await Promise.all([
      hrProfileService.list(),
      all<{ id: number }>(() => table('id').eq('ob_status', 'Joined').gte('ob_date', HR_FROM).not('attrition_date', 'is', null)),
    ]);
    return hrItems(rows.map((r) => ({ ...r, id: r.record_id, missing: r.missing_keys.length })), new Set(left.map((r) => Number(r.id))), today);
  },
  async candidates(today: string) {
    const from = addDays(today, -RESULT_DAYS);
    const waiting = (k: string) => `and(${k}_date.gte.${from},${k}_date.lt.${today},${k}_status.in.("",Pending))`;
    const [results, infos] = await Promise.all([
      all<ResultRow>(() => table(`${WHO},r1_date,r1_status,r2_date,r2_status,ob_date,ob_status`).or(['r1', 'r2', 'ob'].map(waiting).join(','))),
      all<InfoRow>(() => table(`${WHO},cv_link,source`).neq('pic', '').gte('created_at', `${addDays(today, -INFO_DAYS)}T00:00:00+07:00`).or('cv_link.eq."",source.eq.""')),
    ]);
    return candidateItems(results, infos, today);
  },
};

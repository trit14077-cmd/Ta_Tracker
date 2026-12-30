// Chia target theo kho · vị trí (migration 0095). Đầu vào: ffm_positions; lưu cấu hình và dòng giao tay.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { ffmService } from './ffmService.ts';
import { DEFAULT_SETTINGS, type ActualCount, type ManualAssign, type SplitSettings } from '../../../shared/taSplit.ts';
import type { FfmAutoCount } from '../../../shared/ffmAuto.ts';
import type { FfmPosition } from '../../../shared/ffm.ts';
import type { FfmTransfer } from '../../../shared/ffmTransfer.ts';
import type { ObExtra } from '../../../shared/taTargetReport.ts';

function fail(error: { code?: string; message: string }, fallback: string): never {
  if (error.code === '42501') throw new ApiError('Bạn không có quyền chia target cho kho, vị trí hoặc người này.', 403, 'FORBIDDEN');
  throw new ApiError(fallback, 500, error.code || 'DB_ERROR');
}

export interface TaSplitData {
  positions: FfmPosition[];
  transfers: FfmTransfer[];
  auto: FfmAutoCount[] | null;
  settings: SplitSettings;
  manual: ManualAssign[];
  actuals: ActualCount[];
}

type ActualRow = { pic: string; site: string; position: string; leads: number; r1: number; lu: number; su: number; r2: number; ob: number };

const countsOf = (data: unknown): ActualCount[] => ((data ?? []) as ActualRow[]).map((r) => ({ pic: r.pic, site: r.site, position: r.position, counts: [r.leads, r.r1, r.lu, r.su, r.r2, r.ob] }));

export const taSplitService = {
  async load(year: number, week: number, from: string, to: string): Promise<TaSplitData> {
    const [ffm, set, man, act] = await Promise.all([
      ffmService.load(year),
      supabase.from('ta_split_settings').select('data').eq('id', 1).maybeSingle(),
      supabase.from('ta_split_manual').select('site,position,pic,value').eq('year', year).eq('week', week).order('id').limit(5000),
      supabase.rpc('ta_split_actuals', { p_from: from, p_to: to }),
    ]);
    if (set.error) fail(set.error, 'Không tải được cấu hình chia target.');
    if (man.error) fail(man.error, 'Không tải được phần chia thủ công.');
    if (act.error) fail(act.error, 'Không tải được số thực tế của tuần.');
    return {
      positions: ffm.positions,
      transfers: ffm.transfers,
      auto: ffm.auto,
      settings: { ...DEFAULT_SETTINGS, ...((set.data?.data ?? {}) as Partial<SplitSettings>) },
      manual: (man.data ?? []) as ManualAssign[],
      actuals: countsOf(act.data),
    };
  },

  /** Số thực tế theo người, kho, vị trí trong khoảng ngày (đếm trên mọi hồ sơ, không theo quyền xem hồ sơ). */
  async actualsOf(from: string, to: string): Promise<ActualCount[]> {
    const { data, error } = await supabase.rpc('ta_split_actuals', { p_from: from, p_to: to });
    if (error) fail(error, 'Không tải được số thực tế của tuần.');
    return countsOf(data);
  },
  /** INC / ER / ATT của báo cáo TA: hồ sơ có ngày OB trong khoảng, chỉ những hồ sơ người gọi xem được (RLS). */
  async obExtras(from: string, to: string): Promise<ObExtra[]> {
    const out: ObExtra[] = [];
    for (let at = 0; ; at += 1000) {
      const { data, error } = await supabase.from('recruitment_records')
        .select('id,pic,site,position,ob_status,emp_status')
        .eq('is_archived', false).gte('ob_date', from).lte('ob_date', to).in('ob_status', ['Accepted', 'Joined'])
        .order('id').range(at, at + 999);
      if (error) fail(error, 'Không tải được số OB của tuần.');
      for (const r of (data ?? []) as Record<string, string | null>[]) {
        const counts = r.ob_status === 'Accepted' ? [1, 0, 0] : r.emp_status === 'Active' ? [0, 1, 0] : r.emp_status === 'Resigned' ? [0, 0, 1] : null;
        if (counts) out.push({ pic: r.pic ?? '', site: r.site ?? '', position: r.position ?? '', counts });
      }
      if ((data ?? []).length < 1000) return out;
    }
  },

  /** Thay phần chia thủ công của một kho · vị trí trong tuần. rows rỗng = về chia tự động. */
  async setManual(year: number, week: number, site: string, position: string, rows: { pic: string; value: number }[]): Promise<void> {
    const { error } = await supabase.rpc('ta_split_set', { p_year: year, p_week: week, p_site: site, p_position: position, p_rows: rows });
    if (error) fail(error, 'Không lưu được phần chia thủ công.');
  },

  async loadSettings(): Promise<SplitSettings> {
    const { data, error } = await supabase.from('ta_split_settings').select('data').eq('id', 1).maybeSingle();
    if (error) fail(error, 'Không tải được cấu hình chia target.');
    return { ...DEFAULT_SETTINGS, ...((data?.data ?? {}) as Partial<SplitSettings>) };
  },

  async saveSettings(data: SplitSettings): Promise<void> {
    const { error } = await supabase.from('ta_split_settings').upsert({ id: 1, data, updated_at: new Date().toISOString() });
    if (error) fail(error, 'Không lưu được cấu hình chia target.');
  },
};

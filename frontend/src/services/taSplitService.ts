// Chia target theo kho · vị trí (migration 0095). Đầu vào: ffm_positions; lưu cấu hình và dòng giao tay.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { ffmService } from './ffmService.ts';
import { DEFAULT_SETTINGS, type ActualCount, type ManualAssign, type SplitSettings } from '../../../shared/taSplit.ts';
import type { FfmPosition } from '../../../shared/ffm.ts';

function fail(error: { code?: string; message: string }, fallback: string): never {
  if (error.code === '42501') throw new ApiError('Bạn không có quyền chia target cho kho, vị trí hoặc người này.', 403, 'FORBIDDEN');
  throw new ApiError(fallback, 500, error.code || 'DB_ERROR');
}

export interface TaSplitData {
  positions: FfmPosition[];
  settings: SplitSettings;
  manual: ManualAssign[];
  actuals: ActualCount[];
}

type ActualRow = { pic: string; site: string; position: string; leads: number; r1: number; lu: number; su: number; r2: number; ob: number };

export const taSplitService = {
  async load(year: number, week: number, from: string, to: string): Promise<TaSplitData> {
    const [ffm, set, man, act] = await Promise.all([
      ffmService.load(year),
      supabase.from('ta_split_settings').select('data').eq('id', 1).maybeSingle(),
      supabase.from('ta_split_manual').select('site,position,pic,value').eq('year', year).eq('week', week).order('id').limit(5000),
      supabase.rpc('ta_split_actuals', { p_from: from, p_to: to }),
    ]);
    if (set.error) fail(set.error, 'Không tải được cấu hình chia target.');
    if (man.error) fail(man.error, 'Không tải được phần chia tay.');
    if (act.error) fail(act.error, 'Không tải được số thực tế của tuần.');
    return {
      positions: ffm.positions,
      settings: { ...DEFAULT_SETTINGS, ...((set.data?.data ?? {}) as Partial<SplitSettings>) },
      manual: (man.data ?? []) as ManualAssign[],
      actuals: ((act.data ?? []) as ActualRow[]).map((r) => ({ pic: r.pic, site: r.site, position: r.position, counts: [r.leads, r.r1, r.lu, r.su, r.r2, r.ob] })),
    };
  },

  /** Thay phần chia tay của một kho · vị trí trong tuần. rows rỗng = về chia tự động. */
  async setManual(year: number, week: number, site: string, position: string, rows: { pic: string; value: number }[]): Promise<void> {
    const { error } = await supabase.rpc('ta_split_set', { p_year: year, p_week: week, p_site: site, p_position: position, p_rows: rows });
    if (error) fail(error, 'Không lưu được phần chia tay.');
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

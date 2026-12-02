// Tab FFM (migration 0060). Đọc thẳng bảng ffm_positions / ffm_monthly qua PostgREST (RLS: ai đăng nhập cũng đọc).
// Nhập từ sheet qua RPC ffm_import (chỉ admin).
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import type { FfmMonthly, FfmPosition } from '../../../shared/ffm.ts';

function dbError(error: { code?: string } | null, fallback: string): ApiError {
  const code = error?.code || 'ERROR';
  if (code === '42501' || code === 'PT403') return new ApiError('Chỉ admin được nhập dữ liệu FFM.', 403, 'FORBIDDEN');
  return new ApiError(fallback, 500, code);
}

export const ffmService = {
  /** Các năm đã có dữ liệu, mới nhất trước. */
  async years(): Promise<number[]> {
    const { data, error } = await supabase.from('ffm_positions').select('year').limit(10000);
    if (error) throw dbError(error, 'Không tải được danh sách năm FFM.');
    return [...new Set((data || []).map((r: { year: number }) => r.year))].sort((a, b) => b - a);
  },

  async load(year: number): Promise<{ positions: FfmPosition[]; monthly: FfmMonthly[] }> {
    const [pos, mon] = await Promise.all([
      supabase.from('ffm_positions').select('dept,region,site,position,pic,rank,ap,weeks').eq('year', year).limit(5000),
      supabase.from('ffm_monthly').select('month,dept,region,ap,request,actual,ffm_rq').eq('year', year).limit(5000),
    ]);
    if (pos.error) throw dbError(pos.error, 'Không tải được dữ liệu FFM.');
    if (mon.error) throw dbError(mon.error, 'Không tải được dữ liệu FFM theo tháng.');
    return {
      positions: (pos.data || []) as unknown as FfmPosition[],
      monthly: (mon.data || []) as unknown as FfmMonthly[],
    };
  },

  /** Nạp dữ liệu từ sheet. replace = true: xóa cả năm rồi nạp lại. Trả về số vị trí đã ghi. */
  async importYear(year: number, positions: FfmPosition[], monthly: FfmMonthly[], replace: boolean): Promise<number> {
    const { data, error } = await supabase.rpc('ffm_import', {
      p_year: year, p_positions: positions, p_monthly: monthly, p_replace: replace,
    });
    if (error) throw dbError(error, 'Không nhập được dữ liệu FFM.');
    return Number(data ?? 0);
  },
};

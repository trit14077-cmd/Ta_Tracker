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

  /** Site do admin thêm trong app (migration 0061). Chỉ admin đọc được. */
  async listAddedSites(): Promise<FfmAddedSite[]> {
    const { data, error } = await supabase.from('ffm_sites').select('dept,region,name,created_at').order('name').limit(1000);
    if (error) throw dbError(error, 'Không tải được danh sách site đã thêm.');
    return (data || []) as FfmAddedSite[];
  },

  /** Thêm site mới (chỉ admin). Báo lỗi tiếng Việt nếu trùng. */
  async addSite(site: { dept: string; region: string; name: string }): Promise<void> {
    const { error } = await supabase.rpc('ffm_site_add', { p_dept: site.dept, p_region: site.region, p_name: site.name });
    if (error) {
      if (error.code === 'PT409') throw new ApiError('Site này đã có trong danh sách (cùng Dept và vùng).', 409, 'DUPLICATE');
      throw dbError(error, 'Không thêm được site.');
    }
  },
};

export interface FfmAddedSite {
  dept: string;
  region: string;
  name: string;
  created_at: string;
}

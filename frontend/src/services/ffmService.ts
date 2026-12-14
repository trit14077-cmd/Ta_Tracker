// Tab FFM (migration 0060). Đọc thẳng bảng ffm_positions / ffm_monthly qua PostgREST (RLS: ai đăng nhập cũng đọc).
// Nhập từ sheet qua RPC ffm_import (chỉ admin).
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import type { FfmMonthly, FfmMonthlyDc, FfmPosition, FfmWeeklyDc } from '../../../shared/ffm.ts';
import type { FfmPatch } from '../../../shared/ffmEdit.ts';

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

  async load(year: number): Promise<{ positions: FfmPosition[]; monthly: FfmMonthly[]; monthlyDc: FfmMonthlyDc[]; weeklyDc: FfmWeeklyDc[] }> {
    const [pos, mon, dc, wk] = await Promise.all([
      supabase.from('ffm_positions').select('id,dept,region,site,position,pic,rank,ap,weeks').eq('year', year).order('id').limit(5000),
      supabase.from('ffm_monthly').select('month,dept,region,ap,request,actual,ffm_rq').eq('year', year).limit(5000),
      supabase.from('ffm_monthly_dc').select('month,dept,region,dc,ap,request,actual,ffm_rq').eq('year', year).limit(10000),
      supabase.from('ffm_weekly_dc').select('week,dept,region,dc,ord,ap,request,actual,ob,churn').eq('year', year).limit(10000),
    ]);
    if (pos.error) throw dbError(pos.error, 'Không tải được dữ liệu FFM.');
    if (mon.error) throw dbError(mon.error, 'Không tải được dữ liệu FFM theo tháng.');
    // Bảng theo DC (migration 0076, 0077) có thể chưa có trên máy chủ cũ: lỗi thì coi như chưa có số.
    return {
      weeklyDc: wk.error ? [] : ((wk.data || []) as unknown as FfmWeeklyDc[]),
      monthlyDc: dc.error ? [] : ((dc.data || []) as unknown as FfmMonthlyDc[]),
      positions: (pos.data || []) as unknown as FfmPosition[],
      monthly: (mon.data || []) as unknown as FfmMonthly[],
    };
  },

  /**
   * Nạp dữ liệu từ sheet. replace = true: xóa số cũ của năm rồi nạp lại. Trả về số vị trí đã ghi.
   * Chỉ dán tab FFM_summary thì không gọi ffm_import, số tab FFM và rpv2 giữ nguyên.
   */
  async importYear(
    year: number, positions: FfmPosition[], monthly: FfmMonthly[], replace: boolean,
    monthlyDc: FfmMonthlyDc[] = [], weeklyDc: FfmWeeklyDc[] = [],
  ): Promise<number> {
    let count = 0;
    if (positions.length || monthly.length) {
      const { data, error } = await supabase.rpc('ffm_import', {
        p_year: year, p_positions: positions, p_monthly: monthly, p_replace: replace,
      });
      if (error) throw dbError(error, 'Không nhập được dữ liệu FFM.');
      count = Number(data ?? 0);
    }
    if (monthlyDc.length) {
      const r = await supabase.rpc('ffm_monthly_dc_import', { p_year: year, p_rows: monthlyDc, p_replace: replace });
      if (r.error) throw dbError(r.error, 'Đã nhập FFM nhưng chưa nhập được số RPV2 theo DC.');
    }
    if (weeklyDc.length) {
      const r = await supabase.rpc('ffm_weekly_dc_import', { p_year: year, p_rows: weeklyDc, p_replace: replace });
      if (r.error) throw dbError(r.error, 'Chưa nhập được số Cool Chain và Head Office.');
    }
    return count;
  },

  /** Sửa một vị trí (admin): trường cấp vị trí và/hoặc số liệu theo tuần. */
  async savePosition(id: number, patch: FfmPatch): Promise<void> {
    const { error } = await supabase.rpc('ffm_position_save', { p_id: id, p: patch });
    if (error) {
      if (error.code === 'PT409') throw new ApiError('Vị trí này đã có trong năm với cùng Dept, vùng, site.', 409, 'DUPLICATE');
      throw dbError(error, 'Không lưu được thay đổi FFM.');
    }
  },

  /** Sửa AP hoặc FFM/RQ theo tháng (admin, tab RPV2). */
  async saveMonthly(year: number, month: number, dept: string, region: string, patch: { ap?: number | null; ffm_rq?: number | null }): Promise<void> {
    const { error } = await supabase.rpc('ffm_monthly_save', { p_year: year, p_month: month, p_dept: dept, p_region: region, p: patch });
    if (error) throw dbError(error, 'Không lưu được số theo tháng.');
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

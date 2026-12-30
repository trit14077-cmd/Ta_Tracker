// Báo cáo HR (migration 0101) – chỉ admin. Đọc thẳng bảng qua PostgREST (RLS: chỉ admin), ghi qua RPC.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import type { HrAttritionCount, HrCost, HrNote, LeaverRow } from '../../../shared/hrReport.ts';

function dbError(error: { code?: string } | null, fallback: string): ApiError {
  const code = error?.code || 'ERROR';
  if (code === '42501' || code === 'PT403') return new ApiError('Chỉ admin được dùng Báo cáo HR.', 403, 'FORBIDDEN');
  if (code === 'PT422') return new ApiError('Dữ liệu không hợp lệ.', 422, 'INVALID_INPUT');
  return new ApiError(fallback, 500, code);
}

const PAGE = 1000;

export const hrReportService = {
  /** Data raw của tab Attrition (0130), chỉ các cột để đếm: không tải tên, mã nhân viên. */
  async loadLeavers(year: number): Promise<LeaverRow[]> {
    const out: LeaverRow[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase.from('attrition_cases').select('site,job_title,leave_date,leave_type,leave_reason')
        .gte('leave_date', `${year}-01-01`).lte('leave_date', `${year}-12-31`).order('id').range(from, from + PAGE - 1);
      if (error) throw dbError(error, 'Không tải được số người nghỉ.');
      out.push(...((data ?? []) as LeaverRow[]));
      if ((data ?? []).length < PAGE) return out;
    }
  },

  async loadAttrition(year: number): Promise<HrAttritionCount[]> {
    const { data, error } = await supabase.from('hr_attrition_counts').select('month,site,invol,blue,n').eq('year', year).limit(10000);
    if (error) throw dbError(error, 'Không tải được số người nghỉ.');
    return (data || []) as HrAttritionCount[];
  },

  async importAttrition(year: number, rows: HrAttritionCount[]): Promise<number> {
    const { data, error } = await supabase.rpc('hr_attrition_import', { p_year: year, p_rows: rows });
    if (error) throw dbError(error, 'Không nhập được số người nghỉ.');
    return Number(data) || 0;
  },

  async loadCosts(year: number): Promise<HrCost[]> {
    const { data, error } = await supabase.from('hr_costs').select('month,cost,ob,budget').eq('year', year).order('month').limit(100);
    if (error) throw dbError(error, 'Không tải được chi phí.');
    return ((data || []) as HrCost[]).map((r) => ({ ...r, cost: Number(r.cost), ob: Number(r.ob), budget: r.budget === null ? null : Number(r.budget) }));
  },

  async importCosts(year: number, rows: HrCost[]): Promise<number> {
    const { data, error } = await supabase.rpc('hr_cost_import', { p_year: year, p_rows: rows });
    if (error) throw dbError(error, 'Không nhập được chi phí.');
    return Number(data) || 0;
  },

  /** Ghi chú của một tuần (mọi khối). */
  async loadNotes(year: number, week: number): Promise<HrNote[]> {
    const { data, error } = await supabase.from('hr_report_notes').select('key,root_cause,action_plan,support')
      .like('key', `${year}-W${week}|%`).limit(100);
    if (error) throw dbError(error, 'Không tải được ghi chú.');
    return (data || []) as HrNote[];
  },

  async saveNote(n: HrNote): Promise<void> {
    const { error } = await supabase.rpc('hr_report_note_save', {
      p_key: n.key, p_root_cause: n.root_cause, p_action_plan: n.action_plan, p_support: n.support,
    });
    if (error) throw dbError(error, 'Không lưu được ghi chú.');
  },
};

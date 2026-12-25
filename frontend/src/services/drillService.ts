// Hồ sơ đằng sau một con số của Điều hành và Báo cáo. Đọc thẳng recruitment_records: RLS áp như danh sách ứng viên.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { DRILL, type DrillMetric, type DrillRow } from '../../../shared/controlCenter.ts';
import { addDays } from '../../../shared/opsRules.ts';

/** Tên cột như bộ lọc của Báo cáo (ReportFilters). */
export interface DrillFilters { site?: string; dept?: string; pic?: string; source?: string; sub_source?: string; region?: string; position?: string }
const TEXT_COLS = ['site', 'dept', 'source', 'sub_source', 'region', 'position'] as const;
const COLS = 'id,candidate_code,full_name,pic,site,position,created_at,r1_date,r1_status,r2_date,r2_status,ob_date,ob_status,emp_status,attrition_date,attrition_reason';
const PAGE = 1000;
/** Nhóm trống trong bảng tổng hợp của máy chủ. */
export const BLANK_GROUP = '(Trống)';

export const drillService = {
  /** Toàn bộ hồ sơ của một chỉ số trong kỳ (tải theo trang 1.000 dòng), mới nhất trước. */
  async rows(metric: DrillMetric, from: string, to: string, f: DrillFilters, today: string): Promise<DrillRow[]> {
    const spec = DRILL[metric];
    const out: DrillRow[] = [];
    for (let at = 0; ; at += PAGE) {
      let q = supabase.from('recruitment_records').select(COLS).eq('is_archived', false);
      if (spec.date === 'lead') {
        // Ngày tạo tính theo giờ Việt Nam, như v_report_rows.
        q = q.or(`and(r1_date.gte.${from},r1_date.lte.${to}),and(r1_date.is.null,created_at.gte.${from}T00:00:00+07:00,created_at.lt.${addDays(to, 1)}T00:00:00+07:00)`);
      } else q = q.gte(spec.date, from).lte(spec.date, to);
      for (const [col, vals] of Object.entries(spec.in)) q = q.in(col, vals);
      for (const col of TEXT_COLS) { const v = f[col]; if (v) q = q.eq(col, v === BLANK_GROUP ? '' : v); }
      if (f.pic) q = f.pic === BLANK_GROUP ? q.is('pic', null) : q.eq('pic', f.pic);
      const { data, error } = await q.order('id', { ascending: false }).range(at, at + PAGE - 1);
      if (error) throw new ApiError('Không tải được danh sách hồ sơ.', 500, error.code || 'DB_ERROR');
      out.push(...((data ?? []) as DrillRow[]));
      if ((data ?? []).length < PAGE) break;
    }
    return spec.keep ? out.filter((r) => spec.keep!(r, today)) : out;
  },
};

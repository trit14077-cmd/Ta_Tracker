// Tab FFM (migration 0060). Đọc thẳng bảng ffm_positions / ffm_monthly qua PostgREST (RLS: ai đăng nhập cũng đọc).
// Nhập từ sheet qua RPC ffm_import (chỉ admin).
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { isMovedWeek, MOVED_WEEK, PREV_YEAR_WEEK, type FfmMonthly, type FfmMonthlyDc, type FfmPosition, type FfmWeeklyDc } from '../../../shared/ffm.ts';
import type { FfmPatch } from '../../../shared/ffmEdit.ts';
import type { FfmChurnRow } from '../../../shared/ffmChurn.ts';
import { FFM_AUTO_FROM, liveFfm, type FfmAutoCount, type FfmErCount } from '../../../shared/ffmAuto.ts';
import type { ReportGroup } from '../../../shared/ffmReport.ts';
import type { LeaverCount } from '../../../shared/attrition.ts';
import { headcountFromFfm } from '../../../shared/attritionHeadcount.ts';
import type { FfmPosKey, FfmTransfer } from '../../../shared/ffmTransfer.ts';
import type { PicAccount } from '../../../shared/ffmPic.ts';
import { userAdminService } from './userAdminService.ts';

type TransferRow = Omit<FfmTransfer, 'from' | 'to'> & {
  from_dept: string | null; from_region: string; from_site: string; from_position: string;
  to_dept: string | null; to_region: string; to_site: string; to_position: string;
};
const side = (dept: string | null, region: string, site: string, position: string): FfmPosKey | null =>
  (dept === null ? null : { dept, region, site, position });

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

  /** Số FFM để hiện của tuần 53/2026: lấy từ bảng 2027. Tuần khác, hoặc bảng 2027 chưa có tuần 53, thì null. */
  async loadMoved(year: number, week: number): Promise<FfmPosition[] | null> {
    if (!isMovedWeek(year, week)) return null;
    const positions = liveFfm(await ffmService.load(MOVED_WEEK.toYear));
    return positions.some((p) => PREV_YEAR_WEEK in p.weeks) ? positions : null;
  },

  async load(year: number): Promise<{ positions: FfmPosition[]; monthly: FfmMonthly[]; monthlyDc: FfmMonthlyDc[]; weeklyDc: FfmWeeklyDc[]; transfers: FfmTransfer[]; auto: FfmAutoCount[] | null }> {
    // Vị trí lấy mọi cột: máy chủ chưa áp migration 0115 (location, sub_dept, line) vẫn đọc được.
    const [pos, mon, dc, wk, tr, au] = await Promise.all([
      supabase.from('ffm_positions').select('*').eq('year', year).order('id').limit(5000),
      supabase.from('ffm_monthly').select('month,dept,region,ap,request,actual,ffm_rq').eq('year', year).limit(5000),
      supabase.from('ffm_monthly_dc').select('month,dept,region,dc,ap,request,actual,ffm_rq').eq('year', year).limit(10000),
      supabase.from('ffm_weekly_dc').select('week,dept,region,dc,ord,ap,request,actual,ob,churn').eq('year', year).limit(10000),
      supabase.from('ffm_transfers').select('id,year,week,effective_date,from_dept,from_region,from_site,from_position,to_dept,to_region,to_site,to_position,qty,note')
        .eq('year', year).order('effective_date', { ascending: false }).limit(5000),
      year >= FFM_AUTO_FROM ? supabase.rpc('ffm_auto_counts', { p_year: year }) : null,
    ]);
    if (pos.error) throw dbError(pos.error, 'Không tải được dữ liệu FFM.');
    if (mon.error) throw dbError(mon.error, 'Không tải được dữ liệu FFM theo tháng.');
    // Bảng theo DC (migration 0076, 0077) có thể chưa có trên máy chủ cũ: lỗi thì coi như chưa có số.
    return {
      // OB, Incoming tự đếm (migration 0117). Chưa áp thì null: giữ số đã lưu và cho sửa tay như cũ.
      auto: au && !au.error ? ((au.data ?? []) as FfmAutoCount[]) : null,
      // Migration 0078 chưa áp thì coi như chưa có ca thuyên chuyển.
      transfers: tr.error ? [] : ((tr.data || []) as unknown as TransferRow[]).map((r) => ({
        id: r.id, year: r.year, week: r.week, effective_date: r.effective_date, qty: r.qty, note: r.note,
        from: side(r.from_dept, r.from_region, r.from_site, r.from_position),
        to: side(r.to_dept, r.to_region, r.to_site, r.to_position),
      })),
      weeklyDc: wk.error ? [] : ((wk.data || []) as unknown as FfmWeeklyDc[]),
      monthlyDc: dc.error ? [] : ((dc.data || []) as unknown as FfmMonthlyDc[]),
      positions: (pos.data || []) as unknown as FfmPosition[],
      // Bản nhập cũ đọc lẫn dòng kho của rpv2 vào bảng này (Dept là North/South/Central): bỏ.
      monthly: ((mon.data || []) as unknown as FfmMonthly[]).filter((m) => !['North', 'South', 'Central'].includes(m.dept)),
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
      if (r.error) throw dbError(r.error, 'Chưa nhập được số Coolchain và Head Office.');
    }
    return count;
  },

  /** ER theo vị trí và tuần (migration 0129). null: máy chủ chưa có hàm đếm. */
  async loadEr(year: number): Promise<FfmErCount[] | null> {
    const { data, error } = await supabase.rpc('ffm_er_counts', { p_year: year });
    return error ? null : ((data ?? []) as FfmErCount[]);
  },

  /** Phễu theo kho, vị trí từng tuần và từng tháng (migration 0131). null: máy chủ chưa có hàm đếm. */
  async loadReport(year: number): Promise<ReportGroup[] | null> {
    const { data, error } = await supabase.rpc('ffm_report_counts', { p_year: year });
    if (error?.code === 'PGRST202') return null;
    if (error) throw dbError(error, 'Không tải được số thực tế của báo cáo.');
    return (data ?? []) as ReportGroup[];
  },

  /** Số Attrition theo tháng của từng DC (migration 0079). */
  async loadChurn(year: number): Promise<FfmChurnRow[]> {
    const { data, error } = await supabase.from('ffm_churn')
      .select('month,dept,region,dc,ord,actual_begin,actual_end,ob,churn').eq('year', year).limit(10000);
    if (error) throw dbError(error, 'Không tải được số Attrition.');
    return (data || []) as unknown as FfmChurnRow[];
  },

  /** Headcount cho Attrition tính từ bảng FFM của năm, khi chưa dán Rpv2(1). */
  async loadHeadcount(year: number, counts: LeaverCount[] | null): Promise<FfmChurnRow[]> {
    const [d, report] = await Promise.all([ffmService.load(year), ffmService.loadReport(year).catch(() => null)]);
    return headcountFromFfm({ year, monthlyDc: d.monthlyDc, positions: liveFfm(d), weeklyDc: d.weeklyDc, counts, report });
  },

  async importChurn(year: number, rows: FfmChurnRow[]): Promise<void> {
    const { error } = await supabase.rpc('ffm_churn_import', { p_year: year, p_rows: rows });
    if (error) throw dbError(error, 'Không nhập được số Attrition.');
  },

  /** Ghi một ca thuyên chuyển (admin). from / to là id vị trí, null = ngoài bảng FFM. */
  async addTransfer(t: { from: number | null; to: number | null; qty: number; date: string; note: string }): Promise<void> {
    const { error } = await supabase.rpc('ffm_transfer_add', { p: t });
    if (!error) return;
    if (error.code === 'PT422') throw new ApiError('Kiểm tra lại: chọn hai đầu khác nhau, số người từ 1, ngày hiệu lực không sau hôm nay và thuộc đúng năm đang xem.', 422, 'INVALID_INPUT');
    throw dbError(error, 'Không lưu được ca thuyên chuyển.');
  },

  async deleteTransfer(id: number): Promise<void> {
    const { error } = await supabase.rpc('ffm_transfer_delete', { p_id: id });
    if (error) throw dbError(error, 'Không xóa được ca thuyên chuyển.');
  },

  /** Sửa một vị trí (admin): trường cấp vị trí và/hoặc số liệu theo tuần. */
  async savePosition(id: number, patch: FfmPatch): Promise<void> {
    const { data, error } = await supabase.rpc('ffm_position_save', { p_id: id, p: patch });
    if (error) {
      if (error.code === 'PT409' && error.details === 'has_transfers') throw new ApiError('Vị trí này đang có ca thuyên chuyển. Xóa ca thuyên chuyển trước rồi đổi Unit hoặc Region.', 409, 'CONFLICT');
      if (error.code === 'PT409') throw new ApiError('Vị trí này đã có trong năm với cùng Dept, vùng, site.', 409, 'DUPLICATE');
      throw dbError(error, 'Không lưu được thay đổi FFM.');
    }
    // Máy chủ chưa áp migration 0123 bỏ qua các cột này mà không báo lỗi: so lại để không hiện số chưa lưu.
    const row = data as Partial<FfmPosition> | null;
    if ((['region', 'location', 'dept', 'sub_dept'] as const).some((k) => patch[k] !== undefined && row?.[k] !== patch[k])) {
      throw new ApiError('Máy chủ chưa cho sửa Region, Location, Unit, Dept (cần áp migration 0123).', 501, 'NOT_READY');
    }
  },

  /** Mã PIC kèm tên đăng nhập, để cột PIC hiện tên (migration 0125). Máy chủ chưa có hàm thì đọc các tài khoản mình được thấy. */
  async listPicAccounts(): Promise<PicAccount[]> {
    const { data, error } = await supabase.rpc('ffm_pic_names');
    return error ? userAdminService.listUsers() : ((data ?? []) as PicAccount[]);
  },

  /** Thêm một dòng vị trí (admin, migration 0124). Trả về dòng đã lưu, có sẵn các tuần. */
  async addPosition(year: number, row: Partial<FfmPosition>): Promise<FfmPosition> {
    const { data, error } = await supabase.rpc('ffm_position_add', { p_year: year, p: row });
    if (!error) return data as unknown as FfmPosition;
    if (error.code === 'PGRST202') throw new ApiError('Máy chủ chưa có chức năng thêm dòng FFM (cần áp migration 0124).', 501, 'NOT_READY');
    if (error.code === 'PT409') throw new ApiError('Dòng này đã có trên bảng (cùng Unit, Dept, Region, Site, Position, Rank).', 409, 'DUPLICATE');
    throw dbError(error, 'Không thêm được dòng FFM.');
  },

  /** Xóa một dòng vị trí (admin, migration 0116). Dòng cũ còn trong nhật ký. */
  async deletePosition(p: FfmPosition): Promise<void> {
    const { error } = await supabase.rpc('ffm_position_delete', { p_id: p.id, p_site: p.site, p_position: p.position });
    if (!error) return;
    if (error.code === 'PGRST202') throw new ApiError('Máy chủ chưa có chức năng xóa dòng FFM (cần áp migration 0116).', 501, 'NOT_READY');
    if (error.code === 'PT404') throw new ApiError('Dòng này đã được xóa trước đó. Tải lại trang để xem số mới.', 404, 'NOT_FOUND');
    if (error.code === 'PT409') {
      throw new ApiError(error.details === 'has_transfers'
        ? 'Vị trí này đang có ca thuyên chuyển. Xóa ca thuyên chuyển trước rồi xóa dòng.'
        : 'Dòng này vừa được người khác sửa. Tải lại trang rồi thử lại.', 409, 'CONFLICT');
    }
    throw dbError(error, 'Không xóa được dòng FFM.');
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

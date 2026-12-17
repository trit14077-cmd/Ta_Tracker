// Task 38 – tab "Yêu cầu tuyển dụng" (migration 0069). Yêu cầu: đọc/ghi thẳng bảng hiring_requests (RLS: ai đăng nhập
// cũng đọc, chỉ admin ghi). Số phễu: RPC hiring_request_stats (chỉ số đếm). Gắn / gỡ hồ sơ: RPC hiring_request_link
// (chỉ hồ sơ mình xem được). Danh sách hồ sơ đã gắn / gợi ý: đọc recruitment_records theo RLS của người gọi.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import type { HrInput, HrRow, HrStats } from '../../../shared/hiringRequests.ts';

function dbError(error: { code?: string; details?: string } | null, fallback: string): ApiError {
  const code = error?.code || 'ERROR';
  if (code === '42501') return new ApiError(error?.details || 'Bạn không có quyền làm việc này.', 403, 'FORBIDDEN');
  if (code === 'PT404' || code === 'PT400') return new ApiError(error?.details || fallback, 400, code);
  return new ApiError(fallback, 500, code);
}

const COLS = 'id,dept,region,site,position,rank,hc,request_date,need_by,state,remarks';

/** Hồ sơ hiện trong khung gắn hồ sơ (chỉ hồ sơ người dùng xem được). */
export interface HrCandidate {
  id: number;
  candidate_code: string;
  full_name: string;
  pic: string;
  position: string;
  rank: string;
  dept: string;
  site: string;
  r1_status: string;
  r2_status: string;
  ob_status: string;
  ob_date: string | null;
  /** Yêu cầu đang gắn (nếu có). */
  request_id: number | null;
}
const CAND_COLS = 'id,candidate_code,full_name,pic,position,rank,dept,site,r1_status,r2_status,ob_status,ob_date';

const toInput = (v: HrInput) => ({ ...v, need_by: v.need_by || null });

async function withLinks(rows: Omit<HrCandidate, 'request_id'>[]): Promise<HrCandidate[]> {
  if (!rows.length) return [];
  const { data, error } = await supabase.from('hiring_request_links').select('record_id,request_id').in('record_id', rows.map((r) => r.id));
  if (error) throw dbError(error, 'Không tải được liên kết hồ sơ.');
  const map = new Map((data || []).map((l: { record_id: number; request_id: number }) => [l.record_id, l.request_id]));
  return rows.map((r) => ({ ...r, request_id: map.get(r.id) ?? null }));
}

export const hiringRequestService = {
  async list(): Promise<HrRow[]> {
    const { data, error } = await supabase.from('hiring_requests').select(COLS).order('request_date', { ascending: false }).order('id').limit(5000);
    if (error) throw dbError(error, 'Không tải được yêu cầu tuyển dụng.');
    return (data || []) as unknown as HrRow[];
  },

  async stats(): Promise<HrStats[]> {
    const { data, error } = await supabase.rpc('hiring_request_stats');
    if (error) throw dbError(error, 'Không tải được số liệu phễu.');
    return ((data || []) as HrStats[]).map((s) => ({ ...s, joined_dates: s.joined_dates || [] }));
  },

  async add(input: HrInput): Promise<void> {
    const { error } = await supabase.from('hiring_requests').insert(toInput(input));
    if (error) throw dbError(error, 'Không thêm được yêu cầu.');
  },

  async update(id: number, input: HrInput): Promise<void> {
    const { error } = await supabase.from('hiring_requests').update(toInput(input)).eq('id', id);
    if (error) throw dbError(error, 'Không lưu được yêu cầu.');
  },

  async remove(id: number): Promise<void> {
    const { error } = await supabase.from('hiring_requests').delete().eq('id', id);
    if (error) throw dbError(error, 'Không xóa được yêu cầu.');
  },

  /** replace = true: xóa hết yêu cầu (và các hồ sơ đã gắn) rồi nạp lại. Trả về số dòng đã nạp. */
  async importRows(rows: HrInput[], replace: boolean): Promise<number> {
    const { data, error } = await supabase.rpc('hiring_request_import', { p_rows: rows, p_replace: replace });
    if (error) throw dbError(error, 'Không nhập được yêu cầu tuyển dụng.');
    return Number(data ?? 0);
  },

  /** Hồ sơ (mình xem được) đã gắn vào yêu cầu. */
  async linked(requestId: number): Promise<HrCandidate[]> {
    const { data, error } = await supabase.from('hiring_request_links').select('record_id').eq('request_id', requestId).limit(1000);
    if (error) throw dbError(error, 'Không tải được hồ sơ đã gắn.');
    const ids = (data || []).map((l: { record_id: number }) => l.record_id);
    if (!ids.length) return [];
    const { data: recs, error: e2 } = await supabase.from('recruitment_records').select(CAND_COLS).in('id', ids).eq('is_archived', false);
    if (e2) throw dbError(e2, 'Không tải được hồ sơ đã gắn.');
    return ((recs || []) as Omit<HrCandidate, 'request_id'>[]).map((r) => ({ ...r, request_id: requestId }));
  },

  /** Gợi ý hồ sơ cấp 3–5 để gắn: theo vị trí của yêu cầu, hoặc theo chữ người dùng gõ (tên, mã, vị trí). */
  async search(text: string): Promise<HrCandidate[]> {
    const q = text.replace(/[,()*%\\]/g, ' ').trim();
    if (q.length < 2) return [];
    const { data, error } = await supabase
      .from('recruitment_records')
      .select(CAND_COLS)
      .eq('is_archived', false)
      // cấp 3–5: rank '3A'…'5C' (so sánh chuỗi: '3' <= rank < '6')
      .gte('rank', '3')
      .lt('rank', '6')
      .or(`full_name.ilike.*${q}*,candidate_code.ilike.*${q}*,legacy_code.ilike.*${q}*,position.ilike.*${q}*`)
      .order('id', { ascending: false })
      .limit(60);
    if (error) throw dbError(error, 'Không tìm được hồ sơ.');
    return withLinks((data || []) as Omit<HrCandidate, 'request_id'>[]);
  },

  async link(requestId: number, recordIds: number[], on: boolean): Promise<number> {
    const { data, error } = await supabase.rpc('hiring_request_link', { p_request_id: requestId, p_record_ids: recordIds, p_on: on });
    if (error) throw dbError(error, on ? 'Không gắn được hồ sơ.' : 'Không gỡ được hồ sơ.');
    return Number(data ?? 0);
  },
};

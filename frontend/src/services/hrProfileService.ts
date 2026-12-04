// Task 40 – tab "Hồ sơ nhân sự" (migration 0072). Đọc qua RPC hr_profile_list: chỉ người đã Joined, theo quyền của người gọi.
// Không có dữ liệu cá nhân trong kết quả: chỉ tên các trường bắt buộc còn thiếu (missing_keys).
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { HR_FIELDS } from '../../../shared/hrInfoRules.ts';

export interface HrProfileRow {
  record_id: number;
  candidate_code: string;
  full_name: string;
  position: string;
  site: string;
  pic: string;
  ob_date: string | null;
  info_status: 'none' | 'draft' | 'submitted' | 'verified';
  info_updated_at: string | null;
  missing_keys: string[];
  form_sent_count: number;
  form_sent_last: string | null;
  wd_done: number;
  wd_total: number;
}

export const hrProfileService = {
  async list(): Promise<HrProfileRow[]> {
    const required = HR_FIELDS.filter((f) => f.required).map((f) => f.key);
    const { data, error } = await supabase.rpc('hr_profile_list', { p_required: required });
    if (error) throw new ApiError('Không tải được danh sách hồ sơ nhân sự.', 500, error.code || 'ERROR');
    return (data ?? []) as HrProfileRow[];
  },
};

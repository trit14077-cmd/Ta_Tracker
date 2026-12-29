// Tên người giới thiệu của hồ sơ nguồn Referrals (migration 0127). Lưu chung chỗ với Bonus Referral nên admin không phải nhập lại.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';

export const referrerService = {
  async get(recordId: number): Promise<string> {
    const { data, error } = await supabase.rpc('referrer_name_get', { p_record_id: recordId });
    if (error) throw new ApiError('Không tải được tên người giới thiệu.', 500, error.code || 'ERROR');
    return String(data ?? '');
  },

  async save(recordId: number, name: string): Promise<string> {
    const { data, error } = await supabase.rpc('referrer_name_save', { p_record_id: recordId, p_name: name });
    if (error) {
      if (error.details === 'referrer') throw new ApiError('Hồ sơ đã chốt thưởng người giới thiệu, không đổi được tên.', 409, 'LOCKED');
      if (error.message === 'FORBIDDEN') throw new ApiError('Bạn không có quyền sửa hồ sơ này.', 403, 'FORBIDDEN');
      throw new ApiError('Không lưu được tên người giới thiệu.', 500, error.code || 'ERROR');
    }
    return String(data ?? '');
  },
};

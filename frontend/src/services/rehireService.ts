// Task 21 (0064): danh sách ứng viên không nên tuyển lại. Mọi thao tác qua RPC (security definer, ghi audit REHIRE).
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';

export const REHIRE_REASON_GROUPS = [
  'Gian lận hồ sơ / giấy tờ',
  'Bỏ việc không báo',
  'Vi phạm nội quy, kỷ luật',
  'Thái độ không phù hợp',
  'Khác',
] as const;

/** Dòng đang áp dụng khớp SĐT / email / CCCD (rehire_check). candidate_code chỉ có khi người xem quản lý được PIC gốc. */
export interface RehireMatch {
  id: number;
  full_name: string;
  reason_group: string;
  note: string;
  approved_at: string;
  expires_at: string;
  matched_by: string[];
  candidate_code?: string;
}

export type RehireStatus = 'pending' | 'active' | 'rejected' | 'removed' | 'expired';

export interface RehireEntry extends Omit<RehireMatch, 'matched_by'> {
  status: RehireStatus;
  record_id: number | null;
  pic: string;
  phone: string;
  email: string;
  id_number: string;
  proposed_by: string;
  proposed_at: string;
  reviewed_by: string;
  review_note: string;
  removed_by: string;
  removed_at: string;
  remove_note: string;
}

export interface RehireNotices {
  pending: number;
  reviewed: { id: number; record_id: number | null; candidate_code: string; full_name: string; status: 'active' | 'rejected'; review_note: string; reviewed_at: string }[];
}

async function rpc<T>(fn: string, args: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const status = /^PT\d{3}$/.test(error.code || '') ? Number(error.code.slice(2)) : 500;
    throw new ApiError(error.details || fallback, status, error.message || 'ERROR');
  }
  return data as T;
}

export const MATCHED_BY_LABEL: Record<string, string> = { phone: 'SĐT', email: 'Email', cccd: 'CCCD' };

/** "12/03/2027" từ "2027-03-12" / ISO; rỗng => "". */
export function fmtRehireDate(v: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

export const rehireService = {
  /** Kiểm khi rời ô SĐT / email / CCCD. Lỗi mạng => [] (server vẫn kiểm lại khi lưu). */
  async check(keys: { phone?: string; email?: string; idNumber?: string }, excludeId?: number | null): Promise<RehireMatch[]> {
    if (!keys.phone?.trim() && !keys.email?.trim() && !keys.idNumber?.trim()) return [];
    const r = await rpc<{ matches: RehireMatch[] }>('rehire_check', {
      p_phone: keys.phone?.trim() || '', p_email: keys.email?.trim() || '', p_id_number: keys.idNumber?.trim() || '', p_exclude_id: excludeId ?? null,
    }, 'Không kiểm tra được danh sách không tuyển lại.');
    return r.matches || [];
  },
  /** Cờ đỏ cho các hồ sơ đang hiện trong danh sách: id -> nhóm lý do. */
  async flags(ids: number[]): Promise<Record<string, { reason_group: string; matched_by: string[] }>> {
    if (!ids.length) return {};
    return rpc('rehire_flags', { p_ids: ids.slice(0, 1000) }, 'Không tải được cờ không tuyển lại.');
  },
  async forRecord(recordId: number): Promise<RehireEntry | null> {
    return rpc('rehire_for_record', { p_record_id: recordId }, 'Không tải được trạng thái đề xuất.');
  },
  async propose(recordId: number, reasonGroup: string, note: string, permanent = false): Promise<RehireEntry> {
    return rpc('rehire_propose', { p_record_id: recordId, p_reason_group: reasonGroup, p_note: note, p_permanent: permanent }, 'Không gửi được đề xuất.');
  },
  async review(id: number, approve: boolean, note: string, permanent = false): Promise<RehireEntry> {
    return rpc('rehire_review', { p_id: id, p_approve: approve, p_note: note, p_permanent: permanent }, 'Không lưu được kết quả duyệt.');
  },
  async remove(id: number, note: string): Promise<RehireEntry> {
    return rpc('rehire_remove', { p_id: id, p_note: note }, 'Không gỡ được khỏi danh sách.');
  },
  async adminList(tab: 'pending' | 'active' | 'closed', q = ''): Promise<{ counts: Record<string, number>; items: RehireEntry[] }> {
    return rpc('rehire_admin_list', { p_tab: tab, p_q: q }, 'Không tải được danh sách không tuyển lại.');
  },
  async notices(): Promise<RehireNotices> {
    return rpc('rehire_notices', {}, '');
  },
};

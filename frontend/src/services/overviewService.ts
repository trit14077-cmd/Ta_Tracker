// Tổng quan theo vai trò và Nhắc việc (migration 0103). Phạm vi do server quyết: Admin mọi PIC, quản lý nhóm PIC của nhóm, TA/Intern của mình.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import type { StuckItem, StuckState } from '../../../shared/stuckRules.ts';

export interface TeamTask {
  id: number; owner_pic: string; title: string; due: string; due_time: string; owner: string;
  candidate_id: number; candidate_code: string; full_name: string; can_edit: boolean;
}
export interface MissingItem { candidate_id: number; candidate_code: string; full_name: string; pic: string; cv: boolean; source: boolean }
export interface OverviewTeam {
  today: string;
  members: { pic: string; name: string }[];
  task_counts: { pic: string; open: number; overdue: number }[];
  tasks: TeamTask[];
  stuck_counts: { pic: string; state: StuckState; n: number }[];
  stuck: StuckItem[];
  missing_counts: { pic: string; n: number }[];
  missing: MissingItem[];
  /** PIC mà tôi đã nhắc trong hôm nay. */
  nudged: string[];
}
export interface Nudge { id: number; from: string; overdue: number; stuck: number; created_at: string }

export const overviewService = {
  async team(): Promise<OverviewTeam> {
    const { data, error } = await supabase.rpc('overview_team', {});
    if (error) throw new ApiError('Không tải được dữ liệu tổng quan.', 500, error.code || 'DB_ERROR');
    return data as OverviewTeam;
  },
  /** false = hôm nay đã nhắc người này rồi. */
  async nudge(pic: string): Promise<boolean> {
    const { data, error } = await supabase.rpc('nudge_send', { p_pic: pic });
    if (error) {
      if (error.code === '42501') throw new ApiError('Bạn chỉ nhắc được người trong nhóm của mình.', 403, 'FORBIDDEN');
      if (/NUDGE_NO_ACCOUNT/.test(error.message)) throw new ApiError('Người này chưa có tài khoản đang hoạt động nên không nhận được nhắc việc.', 422, 'NUDGE_NO_ACCOUNT');
      throw new ApiError('Không gửi được nhắc việc.', 500, error.code || 'DB_ERROR');
    }
    return Boolean(data);
  },
  async myNudges(): Promise<Nudge[]> {
    const { data, error } = await supabase.rpc('nudge_mine', {});
    if (error) throw new ApiError('Không tải được nhắc việc.', 500, error.code || 'DB_ERROR');
    return (data ?? []) as Nudge[];
  },
  async seen(ids: number[]): Promise<void> {
    const { error } = await supabase.rpc('nudge_seen', { p_ids: ids });
    if (error) throw new ApiError('Không cập nhật được nhắc việc.', 500, error.code || 'DB_ERROR');
  },
};

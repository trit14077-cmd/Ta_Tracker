// Task 28 (0065): hồ sơ kẹt ở một bước quá lâu. Tổng hợp qua RPC stuck_summary; ngưỡng ở app_settings 'stuck_rules'
// (Admin sửa, mọi người đọc); lọc / cột kẹt của bảng ứng viên đi qua list_candidates.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';

import {
  normalizeStuckRules,
  stuckRulesError,
  type StuckRules,
  type StuckSummary,
} from '../../../shared/stuckRules.ts';
export * from '../../../shared/stuckRules.ts';

// chuông: ngày gần nhất đã mở chuông khi có hồ sơ kẹt (máy này)
const SEEN_KEY = 'ta_stuck_seen';

export function stuckSeenDay(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

export function markStuckSeen(today: string): void {
  try {
    localStorage.setItem(SEEN_KEY, today);
  } catch {
    // trình duyệt chặn lưu trữ: chuông nhắc lại lần sau
  }
}

let lastSummary: StuckSummary | null = null;

export const stuckService = {
  peek(): StuckSummary | null {
    return lastSummary;
  },
  async summary(): Promise<StuckSummary> {
    const { data, error } = await supabase.rpc('stuck_summary', {});
    if (error) throw new ApiError('Không tải được danh sách hồ sơ kẹt.', 500, error.code || 'STUCK_FAILED');
    const d = data as StuckSummary;
    lastSummary = { ...d, rules: normalizeStuckRules(d.rules), by_pic: d.by_pic || [], items: d.items || [], by_state: d.by_state || {} };
    return lastSummary;
  },
  async getRules(): Promise<StuckRules> {
    const { data } = await supabase.from('app_settings').select('value').eq('key', 'stuck_rules').maybeSingle();
    return normalizeStuckRules(data?.value);
  },
  /** Chỉ Admin (RLS as_admin_write). */
  async setRules(rules: StuckRules): Promise<void> {
    const err = stuckRulesError(rules);
    if (err) throw new ApiError(err, 400, 'VALIDATION');
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key: 'stuck_rules', value: rules, sensitive: false, updated_at: new Date().toISOString() });
    if (error) throw new ApiError('Không lưu được ngưỡng.', 500, error.code || 'SAVE_FAILED');
  },
};

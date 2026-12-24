// Tab "Help / Góp ý" (0074): mọi thao tác qua RPC (security definer). TA gửi và xem phản hồi của mình; admin xem tất cả và xử lý.
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import type { FeedbackItem, FeedbackKind, FeedbackSeverity, FeedbackStatus } from '../../../shared/feedback.ts';

function dbError(error: { code?: string; details?: string } | null, fallback: string): ApiError {
  const code = error?.code || 'ERROR';
  if (code === '42501') return new ApiError(error?.details || 'Bạn không có quyền làm việc này.', 403, 'FORBIDDEN');
  if (code === 'PT404' || code === 'PT400') return new ApiError(error?.details || fallback, 400, code);
  return new ApiError(fallback, 500, code);
}

export interface FeedbackInput {
  kind: FeedbackKind;
  severity: FeedbackSeverity;
  title: string;
  body: string;
  page: string;
}

export const feedbackService = {
  async submit(input: FeedbackInput): Promise<number> {
    const { data, error } = await supabase.rpc('feedback_submit', {
      p_kind: input.kind,
      p_severity: input.severity,
      p_title: input.title,
      p_body: input.body,
      p_page: input.page,
    });
    if (error) throw dbError(error, 'Không gửi được phản hồi.');
    return Number(data);
  },

  async listMine(): Promise<FeedbackItem[]> {
    const { data, error } = await supabase.rpc('feedback_list_mine');
    if (error) throw dbError(error, 'Không tải được phản hồi của bạn.');
    return (data ?? []) as FeedbackItem[];
  },

  /** Chỉ admin. */
  async listAll(): Promise<{ items: FeedbackItem[]; total: number }> {
    const { data, error } = await supabase.rpc('feedback_list_all');
    if (error) throw dbError(error, 'Không tải được danh sách phản hồi.');
    const d = (data ?? { items: [], total: 0 }) as { items: FeedbackItem[]; total: number };
    return { items: d.items ?? [], total: Number(d.total ?? 0) };
  },

  /** Chỉ admin. */
  async update(id: number, status: FeedbackStatus, note: string): Promise<void> {
    const { error } = await supabase.rpc('feedback_update', { p_id: id, p_status: status, p_note: note });
    if (error) throw dbError(error, 'Không lưu được xử lý phản hồi.');
  },

  /** Chỉ admin. Xóa mềm (0106): ẩn với mọi người, bản ghi vẫn còn trong database. */
  async remove(id: number): Promise<void> {
    const { error } = await supabase.rpc('feedback_delete', { p_id: id });
    if (error) throw dbError(error, 'Không xóa được phản hồi.');
  },
};

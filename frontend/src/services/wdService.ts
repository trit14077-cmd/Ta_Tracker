// Checklist quy trình Workday của ứng viên (migration 0051). Đọc/ghi thẳng bảng candidate_wd_steps qua PostgREST;
// RLS: ai thấy hồ sơ thì xem được, chỉ TA chủ hồ sơ ghi được. Các cột WD cũ do trigger tự tính lại.
import { supabase } from '../lib/supabase.ts';
import { currentPayPeriod, inPayPeriod } from '../../../shared/wdTracking.ts';
import { ApiError } from './candidateService.ts';
import { WD_STEP_BY_KEY, WD_STEP_STATUSES, type WdStepRow, type WdStepStatus } from '../../../shared/wdFlow.ts';

export interface WdProgress {
  record_id: number;
  done: number;
  in_progress: number;
  cut_off: number;
  cur_stage: number | null;
}

/** Một bước đang làm (In-Progress) của một hồ sơ: dùng cho tab Tổng quan và Nhắc việc của Follow WD. */
export interface WdOpenStep {
  record_id: number;
  step_key: string;
  pending_at: string;
  started_at: string | null;
}

function dbError(error: { code?: string; message?: string } | null, fallback: string): ApiError {
  const code = error?.code || 'ERROR';
  if (code === '42501') return new ApiError('Bạn không có quyền thực hiện thao tác này.', 403, 'FORBIDDEN');
  return new ApiError(fallback, 500, code);
}

const COLS = 'step_key,status,pending_at,note,started_at,done_at,updated_at';

export const wdService = {
  async listSteps(recordId: number): Promise<WdStepRow[]> {
    const { data, error } = await supabase.from('candidate_wd_steps').select(COLS).eq('record_id', recordId);
    if (error) throw dbError(error, 'Không tải được checklist WD.');
    return (data || []) as WdStepRow[];
  },

  /** Đặt trạng thái / người chờ / ghi chú của một bước (tạo dòng nếu chưa có). */
  async saveStep(
    recordId: number,
    stepKey: string,
    patch: { status: WdStepStatus; pending_at?: string; note?: string },
  ): Promise<WdStepRow> {
    if (!WD_STEP_BY_KEY[stepKey]) throw new ApiError('Bước WD không hợp lệ.', 400, 'INVALID_INPUT');
    if (!WD_STEP_STATUSES.includes(patch.status)) throw new ApiError('Trạng thái WD không hợp lệ.', 400, 'INVALID_INPUT');
    const row: Record<string, unknown> = { record_id: recordId, step_key: stepKey, status: patch.status };
    if (patch.pending_at !== undefined) row.pending_at = patch.pending_at.trim().slice(0, 200);
    if (patch.note !== undefined) row.note = patch.note.trim().slice(0, 1000);
    const { data, error } = await supabase.from('candidate_wd_steps').upsert(row, { onConflict: 'record_id,step_key' }).select(COLS).maybeSingle();
    if (error) throw dbError(error, 'Không lưu được bước WD.');
    if (!data) throw new ApiError('Không lưu được bước WD (không có quyền sửa hồ sơ này).', 403, 'FORBIDDEN');
    return data as WdStepRow;
  },

  /** Đặt nhiều bước của một hồ sơ cùng một trạng thái trong một lần ghi (giữ nguyên "Chờ ai" và ghi chú đã có). */
  async saveSteps(recordId: number, stepKeys: string[], status: WdStepStatus): Promise<WdStepRow[]> {
    if (stepKeys.some((k) => !WD_STEP_BY_KEY[k])) throw new ApiError('Bước WD không hợp lệ.', 400, 'INVALID_INPUT');
    if (!WD_STEP_STATUSES.includes(status)) throw new ApiError('Trạng thái WD không hợp lệ.', 400, 'INVALID_INPUT');
    if (!stepKeys.length) return [];
    const rows = stepKeys.map((step_key) => ({ record_id: recordId, step_key, status }));
    const { data, error } = await supabase.from('candidate_wd_steps').upsert(rows, { onConflict: 'record_id,step_key' }).select(COLS);
    if (error) throw dbError(error, 'Không lưu được bước WD.');
    if (!data || data.length < stepKeys.length) throw new ApiError('Không lưu được bước WD (không có quyền sửa hồ sơ này).', 403, 'FORBIDDEN');
    return data as WdStepRow[];
  },

  /**
   * Đặt Done mọi bước của một giai đoạn cho nhiều hồ sơ (chỉ hồ sơ của chính TA, do RLS). Bước đã Done hoặc Cut-off giữ nguyên.
   * Trả về số hồ sơ có thay đổi và số bước đã ghi.
   */
  async markStageDone(recordIds: number[], stageKeys: string[]): Promise<{ records: number; steps: number }> {
    if (stageKeys.some((k) => !WD_STEP_BY_KEY[k])) throw new ApiError('Bước WD không hợp lệ.', 400, 'INVALID_INPUT');
    const touched = new Set<number>();
    let steps = 0;
    for (let i = 0; i < recordIds.length; i += 200) {
      const ids = recordIds.slice(i, i + 200);
      const { data: fin, error: e1 } = await supabase
        .from('candidate_wd_steps')
        .select('record_id,step_key')
        .in('record_id', ids)
        .in('step_key', stageKeys)
        .in('status', ['Done', 'Cut-off']);
      if (e1) throw dbError(e1, 'Không tải được checklist WD.');
      const skip = new Set((fin || []).map((r: { record_id: number | string; step_key: string }) => `${Number(r.record_id)}|${r.step_key}`));
      const rows = ids.flatMap((id) => stageKeys.filter((k) => !skip.has(`${id}|${k}`)).map((k) => ({ record_id: id, step_key: k, status: 'Done' as WdStepStatus })));
      if (!rows.length) continue;
      const { data, error } = await supabase.from('candidate_wd_steps').upsert(rows, { onConflict: 'record_id,step_key' }).select('record_id');
      if (error) throw dbError(error, 'Không lưu được bước WD.');
      if (!data || data.length < rows.length) throw new ApiError('Không lưu được bước WD (không có quyền sửa hồ sơ này).', 403, 'FORBIDDEN');
      steps += data.length;
      for (const r of data as { record_id: number | string }[]) touched.add(Number(r.record_id));
    }
    return { records: touched.size, steps };
  },

  /** Đưa bước về "chưa bắt đầu" (xoá dòng). */
  async clearStep(recordId: number, stepKey: string): Promise<void> {
    const { error } = await supabase.from('candidate_wd_steps').delete().eq('record_id', recordId).eq('step_key', stepKey);
    if (error) throw dbError(error, 'Không xoá được bước WD.');
  },

  /** Mọi bước đang In-Progress mà người gọi xem được (RLS), lấy từng trang 1000 dòng. */
  async openSteps(opts: { currentPeriodOnly?: boolean } = {}): Promise<WdOpenStep[]> {
    const out: WdOpenStep[] = [];
    const period = opts.currentPeriodOnly ? currentPayPeriod() : '';
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from('candidate_wd_steps')
        .select(period ? 'record_id,step_key,pending_at,started_at,recruitment_records!inner(ob_date)' : 'record_id,step_key,pending_at,started_at')
        .eq('status', 'In-Progress')
        .order('record_id')
        .order('step_key')
        .range(from, from + 999);
      if (error) throw dbError(error, 'Không tải được tiến độ WD.');
      const page = (data || []) as unknown as (WdOpenStep & { recruitment_records?: { ob_date: string | null } })[];
      for (const { recruitment_records: rec, ...r } of page) {
        if (period && !inPayPeriod(rec?.ob_date || '', period, period)) continue;
        out.push({ ...r, record_id: Number(r.record_id) });
      }
      if (page.length < 1000) break;
    }
    return out;
  },

  /** Mọi dòng bước (mọi trạng thái) mà người gọi xem được, lấy từng trang 1000 dòng: dùng thống kê giai đoạn ở tab Tổng quan. */
  async allSteps(recordIds?: number[]): Promise<{ record_id: number; step_key: string; status: string }[]> {
    const out: { record_id: number; step_key: string; status: string }[] = [];
    if (recordIds) {
      // Chỉ các hồ sơ cần xem. 25 hồ sơ × 37 bước < 1000 dòng nên mỗi lô gọn trong một trang.
      const chunks: number[][] = [];
      for (let i = 0; i < recordIds.length; i += 25) chunks.push(recordIds.slice(i, i + 25));
      for (let i = 0; i < chunks.length; i += 6) {
        const res = await Promise.all(chunks.slice(i, i + 6).map((ids) => supabase.from('candidate_wd_steps').select('record_id,step_key,status').in('record_id', ids)));
        for (const { data, error } of res) {
          if (error) throw dbError(error, 'Không tải được tiến độ WD.');
          for (const r of data || []) out.push({ record_id: Number(r.record_id), step_key: String(r.step_key), status: String(r.status) });
        }
      }
      return out;
    }
    for (let from = 0; from < 100000; from += 1000) {
      const { data, error } = await supabase
        .from('candidate_wd_steps')
        .select('record_id,step_key,status')
        .order('record_id')
        .order('step_key')
        .range(from, from + 999);
      if (error) throw dbError(error, 'Không tải được tiến độ WD.');
      const page = (data || []) as { record_id: number | string; step_key: string; status: string }[];
      for (const r of page) out.push({ ...r, record_id: Number(r.record_id) });
      if (page.length < 1000) break;
    }
    return out;
  },

  /** Tên người đã được gõ ở "Chờ ai?" (hồ sơ người gọi xem được), bỏ trùng không phân biệt hoa thường: dùng làm gợi ý khi nhập. */
  async pendingNames(): Promise<string[]> {
    const seen = new Map<string, string>();
    for (let from = 0; from < 5000; from += 1000) {
      const { data, error } = await supabase.from('candidate_wd_steps').select('pending_at').neq('pending_at', '').order('pending_at').range(from, from + 999);
      if (error) throw dbError(error, 'Không tải được gợi ý tên.');
      const page = (data || []) as { pending_at: string }[];
      for (const r of page) {
        const name = r.pending_at.replace(/\s+/g, ' ').trim();
        if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
      }
      if (page.length < 1000) break;
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, 'vi'));
  },

  /** Tiến độ của nhiều hồ sơ (màn Follow WD). Hồ sơ chưa có bước nào không có trong kết quả. */
  async progress(recordIds: number[]): Promise<Map<number, WdProgress>> {
    const out = new Map<number, WdProgress>();
    for (let i = 0; i < recordIds.length; i += 500) {
      const { data, error } = await supabase.rpc('wd_progress', { p_record_ids: recordIds.slice(i, i + 500) });
      if (error) throw dbError(error, 'Không tải được tiến độ WD.');
      for (const r of (data || []) as WdProgress[]) out.set(Number(r.record_id), { ...r, record_id: Number(r.record_id) });
    }
    return out;
  },
};

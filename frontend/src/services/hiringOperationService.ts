// Tab Hiring Operation (migration 0053). Đọc/ghi thẳng bảng hiring_operation qua PostgREST; RLS: ai đăng nhập cũng đọc,
// chỉ admin ghi. Nhập hàng loạt qua RPC hiring_operation_import (một giao dịch).
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { HO_COLUMNS, type HoInput, type HoRow } from '../../../shared/hiringOperation.ts';

function dbError(error: { code?: string } | null, fallback: string): ApiError {
  const code = error?.code || 'ERROR';
  if (code === '42501') return new ApiError('Chỉ admin được sửa nội dung này.', 403, 'FORBIDDEN');
  return new ApiError(fallback, 500, code);
}

const COLS = `id,${HO_COLUMNS.join(',')},active`;

export const hiringOperationService = {
  async list(): Promise<HoRow[]> {
    const { data, error } = await supabase.from('hiring_operation').select(COLS).order('id').limit(5000);
    if (error) throw dbError(error, 'Không tải được Hiring Operation.');
    return (data || []) as unknown as HoRow[];
  },

  async add(input: HoInput): Promise<void> {
    const { error } = await supabase.from('hiring_operation').insert(input);
    if (error) throw dbError(error, 'Không thêm được dòng Hiring Operation.');
  },

  async update(id: number, patch: Partial<HoInput & { active: boolean }>): Promise<void> {
    const { error } = await supabase.from('hiring_operation').update(patch).eq('id', id);
    if (error) throw dbError(error, 'Không lưu được dòng Hiring Operation.');
  },

  async remove(id: number): Promise<void> {
    const { error } = await supabase.from('hiring_operation').delete().eq('id', id);
    if (error) throw dbError(error, 'Không xóa được dòng Hiring Operation.');
  },

  /** replace = true: xóa toàn bộ rồi nạp lại; false: thêm vào cuối. Trả về số dòng đã nạp. */
  async importRows(rows: HoInput[], replace: boolean): Promise<number> {
    const { data, error } = await supabase.rpc('hiring_operation_import', { p_rows: rows, p_replace: replace });
    if (error) throw dbError(error, 'Không nhập được Hiring Operation.');
    return Number(data ?? 0);
  },
};

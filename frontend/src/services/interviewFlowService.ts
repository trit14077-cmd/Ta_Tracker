// Tab Interview Flow (migration 0052). Đọc/ghi thẳng bảng interview_flow_steps và interview_matrix qua PostgREST.
// RLS: mọi tài khoản đăng nhập được đọc, chỉ admin ghi. Nhập hàng loạt ma trận qua RPC interview_matrix_import (một giao dịch).
import { supabase } from '../lib/supabase.ts';
import { ApiError } from './candidateService.ts';
import { MATRIX_COLUMNS, type FlowEdge, type FlowStep, type MatrixInput, type MatrixRow } from '../../../shared/interviewFlow.ts';

function dbError(error: { code?: string; message?: string } | null, fallback: string): ApiError {
  const code = error?.code || 'ERROR';
  if (code === '42501') return new ApiError('Chỉ admin được sửa nội dung này.', 403, 'FORBIDDEN');
  return new ApiError(fallback, 500, code);
}

const STEP_COLS = 'id,flow,step_no,name,short_name,owner,detail,sla,forms,note,lane,phase,metric,attach_count,active';
const EDGE_COLS = 'id,from_id,to_id,label,kind';
const MATRIX_COLS = `id,${MATRIX_COLUMNS.join(',')},active`;

export type FlowStepInput = Omit<FlowStep, 'id' | 'active'>;

export const interviewFlowService = {
  /** Mọi bước của cả hai luồng (khoảng 40 dòng); giao diện lọc theo flow. */
  async listSteps(): Promise<FlowStep[]> {
    const { data, error } = await supabase.from('interview_flow_steps').select(STEP_COLS).order('flow').order('step_no').order('id');
    if (error) throw dbError(error, 'Không tải được luồng phỏng vấn.');
    return (data || []) as unknown as FlowStep[];
  },

  async listEdges(): Promise<FlowEdge[]> {
    const { data, error } = await supabase.from('interview_flow_edges').select(EDGE_COLS).order('id');
    if (error) throw dbError(error, 'Không tải được các nhánh của sơ đồ.');
    return (data || []) as unknown as FlowEdge[];
  },

  async addStep(input: FlowStepInput): Promise<void> {
    const { error } = await supabase.from('interview_flow_steps').insert(input);
    if (error) throw dbError(error, 'Không thêm được bước.');
  },

  async updateStep(id: number, patch: Partial<FlowStepInput & { active: boolean }>): Promise<void> {
    const { error } = await supabase.from('interview_flow_steps').update(patch).eq('id', id);
    if (error) throw dbError(error, 'Không lưu được bước.');
  },

  async removeStep(id: number): Promise<void> {
    const { error } = await supabase.from('interview_flow_steps').delete().eq('id', id);
    if (error) throw dbError(error, 'Không xóa được bước.');
  },

  /** Hoán đổi số thứ tự của hai bước liền kề. */
  async swapSteps(a: FlowStep, b: FlowStep): Promise<void> {
    const r1 = await supabase.from('interview_flow_steps').update({ step_no: b.step_no }).eq('id', a.id);
    if (r1.error) throw dbError(r1.error, 'Không đổi được thứ tự.');
    const r2 = await supabase.from('interview_flow_steps').update({ step_no: a.step_no }).eq('id', b.id);
    if (r2.error) throw dbError(r2.error, 'Không đổi được thứ tự.');
  },

  async listMatrix(): Promise<MatrixRow[]> {
    const { data, error } = await supabase.from('interview_matrix').select(MATRIX_COLS).order('id').limit(5000);
    if (error) throw dbError(error, 'Không tải được ma trận phỏng vấn.');
    return (data || []) as unknown as MatrixRow[];
  },

  async addMatrix(input: MatrixInput): Promise<void> {
    const { error } = await supabase.from('interview_matrix').insert(input);
    if (error) throw dbError(error, 'Không thêm được dòng ma trận.');
  },

  async updateMatrix(id: number, patch: Partial<MatrixInput & { active: boolean }>): Promise<void> {
    const { error } = await supabase.from('interview_matrix').update(patch).eq('id', id);
    if (error) throw dbError(error, 'Không lưu được dòng ma trận.');
  },

  async removeMatrix(id: number): Promise<void> {
    const { error } = await supabase.from('interview_matrix').delete().eq('id', id);
    if (error) throw dbError(error, 'Không xóa được dòng ma trận.');
  },

  /** replace = true: xóa toàn bộ ma trận rồi nạp lại; false: thêm vào cuối. Trả về số dòng đã nạp. */
  async importMatrix(rows: MatrixInput[], replace: boolean): Promise<number> {
    const { data, error } = await supabase.rpc('interview_matrix_import', { p_rows: rows, p_replace: replace });
    if (error) throw dbError(error, 'Không nhập được ma trận.');
    return Number(data ?? 0);
  },
};

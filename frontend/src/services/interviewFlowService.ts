// Tab Interview Flow (migration 0052). Đọc/ghi thẳng bảng interview_flow_steps và interview_matrix qua PostgREST.
// RLS: mọi tài khoản đăng nhập được đọc, chỉ admin ghi. Nhập hàng loạt ma trận qua RPC interview_matrix_import (một giao dịch).
import { supabase } from '../lib/supabase.ts';
import { fileStorage } from '../lib/fileStorage.ts';
import { ApiError } from './candidateService.ts';
import { FILE_BUCKET, storagePath, validateFile, type FlowFile } from '../../../shared/interviewFiles.ts';
import { normalizeUrl, validateLinkUrl, type FlowLink } from '../../../shared/interviewLinks.ts';
import {
  ASSESSOR_KEYS,
  MATRIX_COLUMNS,
  type AssessorReplacePlan,
  type FlowEdge,
  type FlowStep,
  type MatrixInput,
  type MatrixRow,
} from '../../../shared/interviewFlow.ts';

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

  /**
   * Đổi tên người đánh giá hàng loạt theo kế hoạch của planAssessorReplace (mỗi ô R2 / R3 / R4 một lệnh update).
   * Trả về số ô đã đổi. Nếu một lệnh lỗi, các ô của lệnh trước đã đổi; chạy lại sẽ đổi nốt phần còn lại.
   */
  async replaceAssessor(plan: AssessorReplacePlan): Promise<number> {
    let n = 0;
    for (const k of ASSESSOR_KEYS) {
      const ids = plan.ids[k];
      if (ids.length === 0) continue;
      const { data, error } = await supabase.from('interview_matrix').update({ [k]: plan.to }).in('id', ids).select('id');
      if (error) throw dbError(error, 'Không đổi được người đánh giá.');
      n += (data || []).length;
    }
    if (n === 0 && plan.cells > 0) throw new ApiError('Chỉ admin được sửa nội dung này.', 403, 'FORBIDDEN');
    return n;
  },

  /** replace = true: xóa toàn bộ ma trận rồi nạp lại; false: thêm vào cuối. Trả về số dòng đã nạp. */
  async importMatrix(rows: MatrixInput[], replace: boolean): Promise<number> {
    const { data, error } = await supabase.rpc('interview_matrix_import', { p_rows: rows, p_replace: replace });
    if (error) throw dbError(error, 'Không nhập được ma trận.');
    return Number(data ?? 0);
  },

  /** File đính kèm (migration 0055). Lỗi (VD chưa áp migration) thì coi như chưa có file, không làm hỏng cả tab. */
  async listFiles(): Promise<FlowFile[]> {
    const { data, error } = await supabase.from('interview_flow_files').select('id,step_id,name,path,size,mime').order('id');
    if (error) return [];
    return (data || []) as unknown as FlowFile[];
  },

  async uploadFile(stepId: number, file: File): Promise<void> {
    const bad = validateFile(file);
    if (bad) throw new ApiError(bad, 400, 'BAD_FILE');
    const path = storagePath(stepId, crypto.randomUUID().slice(0, 8), file.name);
    const up = await fileStorage.from(FILE_BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (up.error) throw new ApiError('Không tải được file lên.', 500, 'UPLOAD');
    const { error } = await supabase.from('interview_flow_files').insert({ step_id: stepId, name: file.name, path, size: file.size, mime: file.type });
    if (error) {
      await fileStorage.from(FILE_BUCKET).remove([path]);
      throw dbError(error, 'Không lưu được file.');
    }
  },

  async renameFile(id: number, name: string): Promise<void> {
    const { error } = await supabase.from('interview_flow_files').update({ name }).eq('id', id);
    if (error) throw dbError(error, 'Không đổi được tên file.');
  },

  async removeFile(f: FlowFile): Promise<void> {
    const { error } = await supabase.from('interview_flow_files').delete().eq('id', f.id);
    if (error) throw dbError(error, 'Không xóa được file.');
    await fileStorage.from(FILE_BUCKET).remove([f.path]);
  },

  /** Link ngoài của bước (migration 0056). Lỗi (VD chưa áp migration) thì coi như chưa có link. */
  async listLinks(): Promise<FlowLink[]> {
    const { data, error } = await supabase.from('interview_flow_links').select('id,step_id,title,url').order('id');
    if (error) return [];
    return (data || []) as unknown as FlowLink[];
  },

  async addLink(stepId: number, title: string, url: string): Promise<void> {
    const bad = validateLinkUrl(url);
    if (bad) throw new ApiError(bad, 400, 'BAD_LINK');
    const { error } = await supabase.from('interview_flow_links').insert({ step_id: stepId, title: title.trim(), url: normalizeUrl(url) });
    if (error) throw dbError(error, 'Không lưu được link.');
  },

  async updateLink(id: number, title: string, url: string): Promise<void> {
    const bad = validateLinkUrl(url);
    if (bad) throw new ApiError(bad, 400, 'BAD_LINK');
    const { error } = await supabase.from('interview_flow_links').update({ title: title.trim(), url: normalizeUrl(url) }).eq('id', id);
    if (error) throw dbError(error, 'Không sửa được link.');
  },

  async removeLink(id: number): Promise<void> {
    const { error } = await supabase.from('interview_flow_links').delete().eq('id', id);
    if (error) throw dbError(error, 'Không xóa được link.');
  },

  /** Link tải có hạn 2 phút (bucket private). */
  async fileUrl(f: FlowFile): Promise<string> {
    const { data, error } = await fileStorage.from(FILE_BUCKET).createSignedUrl(f.path, 120, { download: f.name });
    if (error || !data) throw new ApiError('Không mở được file.', 500, 'SIGN');
    return data.signedUrl;
  },
};

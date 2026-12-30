// Tab CTV (migration 0058). Danh sách CTV dùng chung bảng bonus_freelancers với Bonus Freelancer (0049).
// RLS: admin thấy tất cả, TA chỉ thấy CTV có pic = PIC của mình. Ghi CTV qua RPC ctv_save, ghi trả tiền qua ctv_payment_save (admin).
import { supabase } from '../lib/supabase.ts';
import { fileStorage } from '../lib/fileStorage.ts';
import { ApiError } from './candidateService.ts';
import { bonusService } from './bonusService.ts';
import { cleanFreelancerFlag } from '../../../shared/bonus/freelancer.ts';
import { CTV_BUCKET, ctvStoragePath, type CtvFile } from '../../../shared/ctvFiles.ts';
import { validateFile } from '../../../shared/interviewFiles.ts';
import type { Ctv, CtvCandidate, CtvInput, CtvPayment, CtvRecord } from '../../../shared/ctv.ts';

function dbError(error: { code?: string; message?: string; details?: string } | null, fallback: string): ApiError {
  const code = error?.code || 'ERROR';
  if (error?.message === 'FORBIDDEN' || code === '42501') return new ApiError('Bạn không có quyền với CTV này.', 403, 'FORBIDDEN');
  if (error?.details === 'duplicate') return new ApiError('Đã có CTV cùng tên và số điện thoại.', 422, 'DUPLICATE');
  return new ApiError(fallback, 500, code);
}

const s = (v: unknown) => (v == null ? '' : String(v));
const CTV_COLS = 'id, name, phone, region, note, active, pic, bank_name, bank_account, tax_code';

export const ctvService = {
  async list(): Promise<Ctv[]> {
    const { data, error } = await supabase.from('bonus_freelancers').select(CTV_COLS).order('name').limit(5000);
    if (error) throw dbError(error, 'Không tải được danh sách CTV.');
    return ((data ?? []) as Record<string, unknown>[]).map((f) => ({
      id: Number(f.id), name: s(f.name), phone: s(f.phone), region: s(f.region) as Ctv['region'], note: s(f.note), active: f.active !== false,
      pic: s(f.pic), bank_name: s(f.bank_name), bank_account: s(f.bank_account), tax_code: s(f.tax_code),
    }));
  },

  /** Mã PIC đang hoạt động (admin chọn TA phụ trách). */
  async pics(): Promise<string[]> {
    const { data, error } = await supabase.from('pics').select('code').eq('active', true).order('sort_order').order('code');
    if (error) throw dbError(error, 'Không tải được danh sách TA.');
    return ((data ?? []) as { code: string }[]).map((r) => r.code);
  },

  async save(c: CtvInput): Promise<number> {
    const { data, error } = await supabase.rpc('ctv_save', { p: c });
    if (error) throw dbError(error, 'Không lưu được CTV.');
    return Number((data as { id: number }).id);
  },

  /** Hồ sơ đã gán CTV (RLS lọc theo CTV được xem), kèm trạng thái hồ sơ để tính hiệu quả. */
  async records(): Promise<CtvRecord[]> {
    const { data: links, error } = await supabase.from('bonus_freelancer_records')
      .select('record_id, freelancer_id, flag').not('freelancer_id', 'is', null).limit(20000);
    if (error) throw dbError(error, 'Không tải được hồ sơ của CTV.');
    const ls = (links ?? []) as Record<string, unknown>[];
    const byId = new Map<number, Record<string, unknown>>();
    const ids = ls.map((l) => Number(l.record_id));
    for (let i = 0; i < ids.length; i += 500) {
      const { data, error: e2 } = await supabase.from('recruitment_records')
        .select('id, candidate_code, full_name, position, ob_status, ob_date, attrition_date').eq('is_archived', false).in('id', ids.slice(i, i + 500));
      if (e2) throw dbError(e2, 'Không tải được hồ sơ của CTV.');
      for (const r of (data ?? []) as Record<string, unknown>[]) byId.set(Number(r.id), r);
    }
    return ls.flatMap((l) => {
      const r = byId.get(Number(l.record_id));
      if (!r) return [];
      return [{
        record_id: Number(l.record_id), freelancer_id: Number(l.freelancer_id), candidate_code: s(r.candidate_code), full_name: s(r.full_name),
        position: s(r.position), ob_status: s(r.ob_status), ob_date: (r.ob_date as string) ?? null, attrition_date: (r.attrition_date as string) ?? null,
        flag: cleanFreelancerFlag(l.flag),
      }];
    });
  },

  /** Ứng viên nguồn Freelancer (RLS lọc theo hồ sơ được xem) kèm CTV đang gán. */
  async candidates(): Promise<CtvCandidate[]> {
    const out: CtvCandidate[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('recruitment_records')
        .select('id, candidate_code, full_name, position, site, pic, ob_status, ob_date')
        .eq('is_archived', false).eq('sub_source', 'Freelancer').order('id', { ascending: false }).range(from, from + 999);
      if (error) throw dbError(error, 'Không tải được ứng viên nguồn CTV.');
      const rs = (data ?? []) as Record<string, unknown>[];
      for (const r of rs) {
        out.push({ record_id: Number(r.id), candidate_code: s(r.candidate_code), full_name: s(r.full_name), position: s(r.position), site: s(r.site),
          pic: s(r.pic), ob_status: s(r.ob_status), ob_date: (r.ob_date as string) ?? null, freelancer_id: null });
      }
      if (rs.length < 1000) break;
    }
    const link = new Map<number, number>();
    for (let i = 0; i < out.length; i += 300) {
      const { data, error } = await supabase.from('bonus_freelancer_records').select('record_id, freelancer_id')
        .in('record_id', out.slice(i, i + 300).map((r) => r.record_id)).not('freelancer_id', 'is', null);
      if (error) throw dbError(error, 'Không tải được CTV của ứng viên.');
      for (const l of (data ?? []) as { record_id: number; freelancer_id: number }[]) link.set(Number(l.record_id), Number(l.freelancer_id));
    }
    return out.map((r) => ({ ...r, freelancer_id: link.get(r.record_id) ?? null }));
  },

  /** CTV đang gán cho hồ sơ (null = chưa gán, hoặc CTV của TA khác nên không thấy). */
  async linkOf(recordId: number): Promise<number | null> {
    const { data, error } = await supabase.from('bonus_freelancer_records').select('freelancer_id').eq('record_id', recordId).maybeSingle();
    if (error) throw dbError(error, 'Không tải được CTV của hồ sơ.');
    const id = (data as { freelancer_id: number | null } | null)?.freelancer_id;
    return id == null ? null : Number(id);
  },

  /** Gán CTV giới thiệu cho hồ sơ (null = bỏ gán). TA chỉ gán được hồ sơ và CTV của mình. */
  async linkRecord(recordId: number, freelancerId: number | null): Promise<void> {
    const { error } = await supabase.rpc('ctv_link_record', { p_record_id: recordId, p_freelancer_id: freelancerId });
    if (error) {
      if (error.details === 'freelancer') throw new ApiError('Hồ sơ đã chốt thưởng CTV, không đổi được CTV.', 409, 'LOCKED');
      throw dbError(error, 'Không lưu được CTV giới thiệu.');
    }
  },

  // ---- file hồ sơ ----
  async listFiles(freelancerId: number): Promise<CtvFile[]> {
    const { data, error } = await supabase.from('ctv_files').select('id, freelancer_id, name, path, size, mime').eq('freelancer_id', freelancerId).order('id');
    if (error) throw dbError(error, 'Không tải được file của CTV.');
    return (data ?? []) as unknown as CtvFile[];
  },

  async uploadFile(freelancerId: number, file: File): Promise<void> {
    const bad = validateFile(file);
    if (bad) throw new ApiError(bad, 400, 'BAD_FILE');
    const path = ctvStoragePath(freelancerId, crypto.randomUUID().slice(0, 8), file.name);
    const up = await fileStorage.from(CTV_BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (up.error) throw new ApiError('Không tải được file lên.', 500, 'UPLOAD');
    const { error } = await supabase.from('ctv_files').insert({ freelancer_id: freelancerId, name: file.name, path, size: file.size, mime: file.type });
    if (error) {
      await fileStorage.from(CTV_BUCKET).remove([path]);
      throw dbError(error, 'Không lưu được file.');
    }
  },

  async removeFile(f: CtvFile): Promise<void> {
    const { error } = await supabase.from('ctv_files').delete().eq('id', f.id);
    if (error) throw dbError(error, 'Không xóa được file.');
    await fileStorage.from(CTV_BUCKET).remove([f.path]);
  },

  async fileUrl(f: CtvFile): Promise<string> {
    const { data, error } = await fileStorage.from(CTV_BUCKET).createSignedUrl(f.path, 120, { download: f.name });
    if (error || !data) throw new ApiError('Không mở được file.', 500, 'SIGN');
    return data.signedUrl;
  },

  // ---- trả tiền ----
  async payments(freelancerId: number): Promise<CtvPayment[]> {
    const { data, error } = await supabase.from('ctv_payments')
      .select('id, freelancer_id, period_key, amount, paid, paid_date, note').eq('freelancer_id', freelancerId).order('period_key', { ascending: false });
    if (error) throw dbError(error, 'Không tải được lịch sử trả tiền.');
    return (data ?? []) as unknown as CtvPayment[];
  },

  async savePayment(freelancerId: number, periodKey: string, patch: { amount?: number; paid?: boolean; paid_date?: string | null; note?: string }): Promise<void> {
    const { error } = await supabase.rpc('ctv_payment_save', { p_freelancer_id: freelancerId, p_period_key: periodKey, p: patch });
    if (error) throw dbError(error, 'Không lưu được khoản trả tiền.');
  },

  /** Số tiền thực nhận (sau thuế) của CTV ở các kỳ Freelancer đã chốt: period_key → net. Chỉ admin xem được bonus_lines Freelancer. */
  async dueByPeriod(freelancerId: number): Promise<Map<string, number>> {
    const periods = (await bonusService.periods('freelancer')).filter((p) => p.status === 'da_chot');
    const lines = await bonusService.lines(periods.map((p) => p.id));
    const key = new Map(periods.map((p) => [p.id, p.period_key]));
    const m = new Map<string, number>();
    for (const l of lines) {
      const k = key.get(l.period_id);
      if (k && l.payee_key === `FL-${freelancerId}`) m.set(k, (m.get(k) ?? 0) + l.net);
    }
    return m;
  },
};

// Task 31: AI (Gemini) viết brief từ CV. Đọc chữ CV ngay trên trình duyệt (PDF: pdfjs-dist, Word .docx: SheetJS CFB),
// che thông tin cá nhân (shared/briefAi.ts), rồi mới gửi Edge `brief-ai`. Cài đặt ở app_settings 'brief_ai' (Admin ghi).
import * as XLSX from 'xlsx';
import { supabase } from '../lib/supabase.ts';
import { ApiError, fnError } from './candidateService.ts';
import { briefAiSettingsError, docxXmlToText, looksScanned, normalizeBriefAi, type BriefAiSettings } from '../../../shared/briefAi.ts';
export * from '../../../shared/briefAi.ts';

export interface BriefAiUsage { configured: boolean; enabled: boolean; limit: number; used: number; remaining: number }

export type CvText =
  | { ok: true; text: string }
  | { ok: false; reason: 'scan' | 'unsupported' | 'error'; message: string };

const CV_FILE_MAX = 10 * 1024 * 1024;

async function pdfText(buf: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, 10); p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    let s = '';
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      s += it.str;
      if (it.hasEOL) s += '\n';
    }
    pages.push(s);
  }
  await doc.cleanup();
  return pages.join('\n');
}

function docxText(buf: ArrayBuffer): string {
  const zip = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
  const entry = XLSX.CFB.find(zip, 'word/document.xml') || XLSX.CFB.find(zip, '/word/document.xml');
  if (!entry?.content) throw new Error('no document.xml');
  return docxXmlToText(new TextDecoder('utf-8').decode(entry.content as Uint8Array));
}

/** Chữ trong CV (chưa che). CV ảnh / .doc cũ / ảnh chụp: không đọc được → TA dùng cách cũ. */
export async function extractCvText(file: Blob, fileName: string): Promise<CvText> {
  const ext = (/\.[a-z0-9]+$/i.exec(fileName || '')?.[0] || '').toLowerCase();
  if (file.size > CV_FILE_MAX) return { ok: false, reason: 'unsupported', message: 'File CV lớn hơn 10 MB.' };
  if (ext !== '.pdf' && ext !== '.docx') {
    return { ok: false, reason: 'unsupported', message: 'Chỉ đọc được CV dạng PDF hoặc Word (.docx). CV ảnh hoặc .doc cũ: dùng cách gõ ý chính / copy lời nhắc.' };
  }
  try {
    const buf = await file.arrayBuffer();
    const text = ext === '.pdf' ? await pdfText(buf) : docxText(buf);
    if (looksScanned(text)) {
      return { ok: false, reason: 'scan', message: 'CV này là ảnh scan, app không đọc được chữ nên không che được thông tin cá nhân. Dùng cách gõ ý chính / copy lời nhắc.' };
    }
    return { ok: true, text };
  } catch {
    return { ok: false, reason: 'error', message: 'Không đọc được file CV.' };
  }
}

async function call<T>(body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke('brief-ai', { body });
  if (error) throw await fnError(error, fallback);
  return data as T;
}

export const briefAiService = {
  async status(): Promise<BriefAiUsage | null> {
    try {
      return await call<BriefAiUsage>({ op: 'status' }, 'Không kiểm tra được AI.');
    } catch {
      return null; // chưa triển khai Edge Function / lỗi mạng: coi như chưa có AI
    }
  },
  /** Gemini viết 2 dòng kinh nghiệm. Lỗi kèm lượt còn lại (nếu server trả). */
  async write(recordId: number, cv: string, notes: string): Promise<{ text: string; usage: BriefAiUsage }> {
    const { data, error } = await supabase.functions.invoke('brief-ai', { body: { op: 'write', record_id: recordId, cv, notes, confirmed: true } });
    if (error) {
      const ctx = (error as { context?: Response }).context;
      let usage: BriefAiUsage | undefined;
      try {
        usage = ctx && typeof ctx.clone === 'function' ? ((await ctx.clone().json()) as { usage?: BriefAiUsage }).usage : undefined;
      } catch {
        usage = undefined;
      }
      const e = await fnError(error, 'Gemini chưa viết được, thử lại sau.');
      throw Object.assign(e, { usage });
    }
    return data as { text: string; usage: BriefAiUsage };
  },
  async cvBlob(recordId: number): Promise<Blob> {
    const { data, error } = await supabase.functions.invoke('files', { body: { op: 'download', record_id: recordId, kind: 'cv' } });
    if (error) throw await fnError(error, 'Không tải được file CV.');
    return data instanceof Blob ? data : new Blob([data as BlobPart]);
  },
  async getSettings(): Promise<BriefAiSettings> {
    const { data } = await supabase.from('app_settings').select('value').eq('key', 'brief_ai').maybeSingle();
    return normalizeBriefAi(data?.value);
  },
  /** Chỉ Admin (RLS). */
  async setSettings(s: BriefAiSettings): Promise<void> {
    const err = briefAiSettingsError(s);
    if (err) throw new ApiError(err, 400, 'VALIDATION');
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key: 'brief_ai', value: { ...s, template: s.template.trim() }, sensitive: false, updated_at: new Date().toISOString() });
    if (error) throw new ApiError('Không lưu được cài đặt AI.', 500, error.code || 'SAVE_FAILED');
  },
};
